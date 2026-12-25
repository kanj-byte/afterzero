import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DEFAULT_REALM_ZERO_BLUEPRINT } from './src/core/data.js';
import {
  computeInfectionStage,
  evaluateMultiplayerInfectionTransfer,
  sanitizeText,
  validateRealmZeroBlueprint,
} from './src/core/rules.js';
import type {
  MultiplayerMatchState,
  MultiplayerMode,
  NetworkEnemySnapshot,
  RealmZeroBlueprint,
  RemotePlayerState,
  RoomSummary,
  SuitColorId,
  WorldId,
} from './src/types.js';

const PORT = Number(process.env.PORT) || 3000;
// Desktop packaging (Electron) sets AFTERZERO_HOST=127.0.0.1 so the embedded server is not
// exposed on the LAN; plain web deployments keep the original 0.0.0.0 behaviour.
// '::' listens dual-stack (IPv6 + IPv4), so browsers that resolve `localhost` to ::1 connect
// just like those using 127.0.0.1. Desktop packaging sets AFTERZERO_HOST=127.0.0.1 (loopback only).
const HOST = process.env.AFTERZERO_HOST || '::';
// Writable directory for persisted creator worlds. Packaged desktop builds point this at the
// OS user-data folder because the app bundle itself is read-only.
// Root directory containing dist/ and assets/. Packaged Electron builds pass the app.asar path
// here (process.chdir into an asar archive is not possible), web deployments use cwd.
const APP_ROOT = process.env.AFTERZERO_APP_ROOT ? path.resolve(process.env.AFTERZERO_APP_ROOT) : process.cwd();
const DATA_DIR = process.env.AFTERZERO_DATA_DIR || path.resolve(APP_ROOT, 'data');
const IS_PROD = process.env.NODE_ENV === 'production';
const REJOIN_TTL_MS = 45_000;
const ROUND_RESTART_DELAY_MS = 6_000;

const ALLOWED_MODES = new Set<MultiplayerMode>([
  'story_coop',
  'survival_coop',
  'symbiote_infection',
  'fracture_arena',
  'boss_hunts',
  'faction_wars',
  'expeditions',
  'creator_worlds',
]);

const ALLOWED_WORLDS = new Set<WorldId>([
  'haven',
  'multiverse_hub',
  'impact',
  'whiteout',
  'inferno',
  'drowning',
  'voidfall',
  'extinction',
  'warfront',
  'singularity',
  'realm_zero',
]);

const ALLOWED_SUITS = new Set<SuitColorId>([
  'vanguard_cyan',
  'solar_amber',
  'crimson_apex',
  'obsidian_gold',
  'emerald_warden',
]);

interface ServerPlayer extends RemotePlayerState {
  deaths: number;
  downed: boolean;
  dodging: boolean;
  blocking: boolean;
  ready: boolean;
  ws: WebSocket;
  rejoinToken: string;
  shieldActive: boolean;
  lastHitAt: number;
  lastSupportAt: number;
  lastRevivedAt: number;
  lastSuppressedAt: number;
}

interface DisconnectedPlayerSnapshot {
  callsign: string;
  faction: 'vanguard' | 'syndicate';
  kills: number;
  deaths: number;
  score: number;
  expiresAt: number;
}

interface GameRoom {
  code: string;
  hostId: string;
  hostName: string;
  mode: MultiplayerMode;
  world: WorldId;
  maxPlayers: number;
  createdAt: number;
  players: Map<string, ServerPlayer>;
  disconnectedCache: Map<string, DisconnectedPlayerSnapshot>;
  relaysStabilized: number;
  bossHp: number;
  bossMaxHp: number;
  blueprint: RealmZeroBlueprint | null;
  match: MultiplayerMatchState;
  endedAt: number | null;
  cureSpawnTimerSec: number;
}

const rooms = new Map<string, GameRoom>();

const creatorWorlds: RealmZeroBlueprint[] = [
  structuredClone(DEFAULT_REALM_ZERO_BLUEPRINT),
  {
    id: 'cryo_skybridge',
    name: 'Cryo Skybridge Arena',
    author: 'DR-LYRA',
    biome: 'whiteout',
    gravityScale: 0.9,
    createdAt: 1735086400000,
    pieces: [
      { id: 'c1', kind: 'jumppad', x: 0, y: 0, z: 12, rotY: 0, scale: 1.2 },
      { id: 'c2', kind: 'platform', x: 0, y: 3.5, z: 0, rotY: 0, scale: 1.8 },
      { id: 'c3', kind: 'platform', x: 0, y: 3.5, z: -12, rotY: 0, scale: 1.6 },
      { id: 'c4', kind: 'relay', x: 0, y: 3.85, z: -12, rotY: 0, scale: 1 },
      { id: 'c5', kind: 'tower', x: -15, y: 0, z: -4, rotY: 0.3, scale: 1.3 },
      { id: 'c6', kind: 'tower', x: 15, y: 0, z: -4, rotY: -0.3, scale: 1.3 },
      { id: 'c7', kind: 'purifier', x: -10, y: 0, z: 14, rotY: 0, scale: 1 },
      { id: 'c8', kind: 'spawner', x: 12, y: 0, z: -16, rotY: 0, scale: 1 },
      { id: 'c9', kind: 'crystal', x: -12, y: 0, z: -22, rotY: 0, scale: 1.4 },
    ],
  },
  {
    id: 'magma_gauntlet',
    name: 'Obsidian Spire Gauntlet',
    author: 'VANCE-HQ',
    biome: 'inferno',
    gravityScale: 1.0,
    createdAt: 1735172800000,
    pieces: [
      { id: 'm1', kind: 'hazard', x: 0, y: 0, z: 4, rotY: 0, scale: 1.5 },
      { id: 'm2', kind: 'platform', x: -9, y: 2.0, z: 0, rotY: 0, scale: 1.3 },
      { id: 'm3', kind: 'platform', x: 9, y: 2.0, z: 0, rotY: 0, scale: 1.3 },
      { id: 'm4', kind: 'relay', x: -18, y: 0, z: -16, rotY: 0, scale: 1 },
      { id: 'm5', kind: 'relay', x: 18, y: 0, z: -16, rotY: 0, scale: 1 },
      { id: 'm6', kind: 'spawner', x: 0, y: 0, z: -20, rotY: 0, scale: 1.2 },
      { id: 'm7', kind: 'purifier', x: 0, y: 0, z: 18, rotY: 0, scale: 1.1 },
      { id: 'm8', kind: 'jumppad', x: 0, y: 0, z: -8, rotY: 0, scale: 1.1 },
    ],
  },
];

const CREATOR_WORLDS_FILE = path.resolve(DATA_DIR, 'creator_worlds.json');

function loadPersistedCreatorWorlds(): void {
  try {
    if (!fs.existsSync(CREATOR_WORLDS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(CREATOR_WORLDS_FILE, 'utf8'));
    if (!Array.isArray(raw)) return;
    for (const entry of raw) {
      const valid = validateRealmZeroBlueprint(entry);
      if (valid && !creatorWorlds.some((w) => w.id === valid.id)) {
        creatorWorlds.push(valid);
      }
    }
  } catch {
    // ignore corrupt/missing file
  }
}

function persistCreatorWorlds(): void {
  try {
    const dir = path.dirname(CREATOR_WORLDS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CREATOR_WORLDS_FILE, JSON.stringify(creatorWorlds.slice(0, 60), null, 2), 'utf8');
  } catch {
    // ignore disk errors in read-only hosts
  }
}

loadPersistedCreatorWorlds();

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generateRejoinToken(): string {
  return crypto.randomBytes(12).toString('hex');
}

function defaultDurationForMode(mode: MultiplayerMode): number {
  if (mode === 'symbiote_infection') return 180;
  if (mode === 'fracture_arena' || mode === 'faction_wars') return 240;
  return 0;
}

function createInitialMatchState(mode: MultiplayerMode, round = 1): MultiplayerMatchState {
  return {
    mode,
    status: 'active',
    wave: 1,
    round,
    timeRemainingSec: defaultDurationForMode(mode),
    vanguardScore: 0,
    syndicateScore: 0,
    survivorsAlive: 0,
    infectedCount: 0,
    winnerText: undefined,
    cureCratePos: null,
  };
}

function serializePlayer(p: ServerPlayer): RemotePlayerState {
  return {
    id: p.id,
    callsign: p.callsign,
    suitColor: p.suitColor,
    faction: p.faction,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    hp: p.hp,
    maxHp: p.maxHp,
    infection: p.infection,
    infectionStage: p.infectionStage,
    world: p.world,
    kills: p.kills,
    deaths: p.deaths,
    score: p.score,
    downed: p.downed,
    dodging: p.dodging,
    blocking: p.blocking,
    ready: p.ready,
    lastAbilitySlot: p.lastAbilitySlot,
    lastAbilityTime: p.lastAbilityTime,
  };
}

function toRoomSummary(r: GameRoom): RoomSummary {
  return {
    code: r.code,
    hostName: r.hostName,
    mode: r.mode,
    world: r.world,
    playerCount: r.players.size,
    maxPlayers: r.maxPlayers,
    createdAt: r.createdAt,
  };
}

function broadcastRoom(room: GameRoom, payload: Record<string, unknown>, excludeId?: string): void {
  const data = JSON.stringify(payload);
  for (const [pid, player] of room.players.entries()) {
    if (excludeId && pid === excludeId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getRoomSummaries(): RoomSummary[] {
  const out: RoomSummary[] = [];
  for (const r of rooms.values()) {
    if (r.players.size === 0) continue;
    out.push(toRoomSummary(r));
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

function findOpenRoom(mode?: MultiplayerMode): GameRoom | null {
  let best: GameRoom | null = null;
  for (const r of rooms.values()) {
    if (r.players.size === 0 || r.players.size >= r.maxPlayers) continue;
    if (mode && r.mode !== mode) continue;
    if (
      !best ||
      r.players.size > best.players.size ||
      (r.players.size === best.players.size && r.createdAt > best.createdAt)
    ) {
      best = r;
    }
  }
  return best;
}

function updateInfectionCounts(room: GameRoom): void {
  let survivors = 0;
  let infected = 0;
  for (const p of room.players.values()) {
    if (p.infectionStage === 4) infected++;
    else survivors++;
  }
  room.match.survivorsAlive = survivors;
  room.match.infectedCount = infected;
}

function promoteRandomPatientZero(room: GameRoom): void {
  const list = Array.from(room.players.values());
  if (list.length === 0) return;
  const chosen = list[crypto.randomInt(0, list.length)];
  chosen.infection = 100;
  chosen.infectionStage = 4;
  chosen.lastSuppressedAt = 0;
  updateInfectionCounts(room);
  broadcastRoom(room, {
    type: 'player:infected',
    fromId: 'server',
    fromCallsign: 'PATIENT ZERO',
    targetId: chosen.id,
    targetCallsign: chosen.callsign,
    delta: 100,
    newInfection: 100,
    newStage: 4,
  });
}

function checkFractureArenaWin(room: GameRoom, candidate?: ServerPlayer): boolean {
  if (room.mode !== 'fracture_arena' || room.match.status !== 'active') return false;
  const winner = candidate && candidate.kills >= 10
    ? candidate
    : Array.from(room.players.values()).find((p) => p.kills >= 10);
  if (!winner) return false;
  room.match.status = 'ended';
  room.match.winnerText = `${winner.callsign} WINS FRACTURE ARENA!`;
  room.endedAt = Date.now();
  return true;
}

function checkFactionWarsWin(room: GameRoom): boolean {
  if (room.mode !== 'faction_wars' || room.match.status !== 'active') return false;
  if (room.match.vanguardScore >= 1000) {
    room.match.status = 'ended';
    room.match.winnerText = 'VANGUARD WINS FACTION WARS!';
    room.endedAt = Date.now();
    return true;
  }
  if (room.match.syndicateScore >= 1000) {
    room.match.status = 'ended';
    room.match.winnerText = 'SYNDICATE WINS FACTION WARS!';
    room.endedAt = Date.now();
    return true;
  }
  return false;
}

function buildRoomJoinedPayload(room: GameRoom, player: ServerPlayer): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    type: 'room:joined',
    rejoinToken: player.rejoinToken,
    room: {
      code: room.code,
      mode: room.mode,
      world: room.world,
      hostId: room.hostId,
      hostName: room.hostName,
      relaysStabilized: room.relaysStabilized,
      bossHp: room.bossHp,
      bossMaxHp: room.bossMaxHp,
    },
    match: room.match,
    self: serializePlayer(player),
    players: Array.from(room.players.values()).map(serializePlayer),
  };
  if (room.blueprint) {
    payload.blueprint = room.blueprint;
  }
  return payload;
}

function pruneDisconnectedCache(room: GameRoom, now: number): void {
  for (const [token, snap] of room.disconnectedCache.entries()) {
    if (now >= snap.expiresAt) {
      room.disconnectedCache.delete(token);
    }
  }
}

function pickBalancedFaction(room: GameRoom): 'vanguard' | 'syndicate' {
  if (room.mode !== 'faction_wars') return 'vanguard';
  let v = 0;
  let s = 0;
  for (const p of room.players.values()) {
    if (p.faction === 'syndicate') s++;
    else v++;
  }
  return s < v ? 'syndicate' : 'vanguard';
}

function runMatchTick(): void {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    pruneDisconnectedCache(room, now);

    if (room.players.size === 0) {
      if (room.disconnectedCache.size === 0) {
        rooms.delete(code);
      }
      continue;
    }

    const m = room.match;

    if (room.mode === 'symbiote_infection') {
      updateInfectionCounts(room);

      if (m.status === 'active') {
        room.cureSpawnTimerSec += 1;
        if (room.cureSpawnTimerSec >= 25) {
          room.cureSpawnTimerSec = 0;
          m.cureCratePos = {
            x: Math.round((Math.random() * 64 - 32) * 10) / 10,
            z: Math.round((Math.random() * 64 - 32) * 10) / 10,
          };
        }

        if (room.players.size >= 2) {
          if (m.infectedCount === 0) {
            promoteRandomPatientZero(room);
          }
          m.timeRemainingSec = Math.max(0, m.timeRemainingSec - 1);

          if (m.survivorsAlive === 0) {
            m.status = 'ended';
            m.winnerText = 'THE CHORUS CONSUMED THE SQUAD';
            room.endedAt = now;
          } else if (m.timeRemainingSec <= 0) {
            m.status = 'ended';
            m.winnerText = 'SURVIVORS OUTLASTED THE OUTBREAK';
            room.endedAt = now;
          }
        }
      } else if (m.status === 'ended' && room.endedAt !== null && now - room.endedAt >= ROUND_RESTART_DELAY_MS) {
        m.status = 'active';
        m.round += 1;
        m.timeRemainingSec = defaultDurationForMode('symbiote_infection');
        m.winnerText = undefined;
        m.cureCratePos = null;
        room.endedAt = null;
        room.cureSpawnTimerSec = 0;

        for (const p of room.players.values()) {
          const wasInfected = p.infection > 0;
          p.infection = 0;
          p.infectionStage = 0;
          p.hp = p.maxHp;
          p.downed = false;
          p.lastSuppressedAt = now;
          p.lastRevivedAt = now;
          if (wasInfected) {
            broadcastRoom(room, {
              type: 'player:suppressed',
              fromId: 'server',
              fromCallsign: 'NEW ROUND',
              targetId: p.id,
              targetCallsign: p.callsign,
              newInfection: 0,
              newStage: 0,
              isCure: true,
            });
          }
          broadcastRoom(room, { type: 'player:state', player: serializePlayer(p) }, p.id);
        }

        updateInfectionCounts(room);
        if (room.players.size >= 2) {
          promoteRandomPatientZero(room);
        }
      }
    } else if (room.mode === 'fracture_arena') {
      if (m.status === 'active') {
        if (!checkFractureArenaWin(room) && room.players.size >= 2) {
          m.timeRemainingSec = Math.max(0, m.timeRemainingSec - 1);
          if (m.timeRemainingSec <= 0) {
            let leader: ServerPlayer | null = null;
            for (const p of room.players.values()) {
              if (!leader || p.kills > leader.kills || (p.kills === leader.kills && p.score > leader.score)) {
                leader = p;
              }
            }
            m.status = 'ended';
            m.winnerText = leader && leader.kills > 0
              ? `${leader.callsign} WINS FRACTURE ARENA!`
              : 'FRACTURE ARENA DRAW!';
            room.endedAt = now;
          }
        }
      } else if (m.status === 'ended' && room.endedAt !== null && now - room.endedAt >= ROUND_RESTART_DELAY_MS) {
        m.status = 'active';
        m.round += 1;
        m.timeRemainingSec = defaultDurationForMode('fracture_arena');
        m.winnerText = undefined;
        room.endedAt = null;
        for (const p of room.players.values()) {
          p.kills = 0;
          p.deaths = 0;
          p.hp = p.maxHp;
          p.downed = false;
          p.lastRevivedAt = now;
          broadcastRoom(room, { type: 'player:state', player: serializePlayer(p) }, p.id);
        }
      }
    } else if (room.mode === 'faction_wars') {
      if (m.status === 'active') {
        if (!checkFactionWarsWin(room) && room.players.size >= 2) {
          m.timeRemainingSec = Math.max(0, m.timeRemainingSec - 1);
          if (m.timeRemainingSec <= 0) {
            m.status = 'ended';
            if (m.vanguardScore > m.syndicateScore) {
              m.winnerText = 'VANGUARD WINS FACTION WARS!';
            } else if (m.syndicateScore > m.vanguardScore) {
              m.winnerText = 'SYNDICATE WINS FACTION WARS!';
            } else {
              m.winnerText = 'FACTION WARS DRAW!';
            }
            room.endedAt = now;
          }
        }
      } else if (m.status === 'ended' && room.endedAt !== null && now - room.endedAt >= ROUND_RESTART_DELAY_MS) {
        m.status = 'active';
        m.round += 1;
        m.timeRemainingSec = defaultDurationForMode('faction_wars');
        m.vanguardScore = 0;
        m.syndicateScore = 0;
        m.winnerText = undefined;
        room.relaysStabilized = 0;
        room.endedAt = null;
        for (const p of room.players.values()) {
          p.hp = p.maxHp;
          p.downed = false;
          p.lastRevivedAt = now;
          broadcastRoom(room, { type: 'player:state', player: serializePlayer(p) }, p.id);
        }
      }
    }

    broadcastRoom(room, { type: 'match:state', match: room.match });
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  // Serve game assets directly in both dev & production
  const assetsDir = path.resolve(APP_ROOT, 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir, { maxAge: IS_PROD ? '1d' : 0 }));
  }

  // REST API routes
  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    let activeRooms = 0;
    for (const r of rooms.values()) {
      if (r.players.size > 0) {
        activeRooms++;
        totalPlayers += r.players.size;
      }
    }
    res.json({
      ok: true,
      rooms: activeRooms,
      players: totalPlayers,
      creatorWorlds: creatorWorlds.length,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  app.post('/api/matchmake', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    let modeFilter: MultiplayerMode | undefined;
    if (body.mode !== undefined && body.mode !== null && body.mode !== '') {
      if (typeof body.mode !== 'string' || !ALLOWED_MODES.has(body.mode as MultiplayerMode)) {
        res.json({ room: null });
        return;
      }
      modeFilter = body.mode as MultiplayerMode;
    }
    const candidate = findOpenRoom(modeFilter);
    res.json({ room: candidate ? toRoomSummary(candidate) : null });
  });

  app.get('/api/creator-worlds', (_req, res) => {
    const visible = creatorWorlds.filter((w) => w.story?.privacy !== 'private');
    res.json({ worlds: visible });
  });

  app.post('/api/creator-worlds', (req, res) => {
    const validated = validateRealmZeroBlueprint(req.body);
    if (!validated) {
      res.status(400).json({ error: 'Invalid Realm Zero blueprint payload' });
      return;
    }
    const existingIdx = creatorWorlds.findIndex((w) => w.id === validated.id);
    if (existingIdx >= 0) {
      creatorWorlds[existingIdx] = validated;
    } else {
      creatorWorlds.unshift(validated);
      if (creatorWorlds.length > 60) creatorWorlds.pop();
    }
    persistCreatorWorlds();
    res.status(201).json({ world: validated });
  });

  // Frontend middleware / static serving
  if (IS_PROD) {
    const distDir = path.resolve(APP_ROOT, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024,
  });

  const matchTickInterval = setInterval(runMatchTick, 1000);
  server.on('close', () => {
    clearInterval(matchTickInterval);
  });

  wss.on('connection', (ws) => {
    const playerId = `p_${crypto.randomBytes(5).toString('hex')}`;
    let currentRoom: GameRoom | null = null;

    sendJson(ws, { type: 'welcome', playerId });

    const leaveCurrentRoom = (saveForRejoin: boolean) => {
      if (!currentRoom) return;
      const room = currentRoom;
      currentRoom = null;
      const departed = room.players.get(playerId);
      room.players.delete(playerId);

      if (departed && saveForRejoin) {
        room.disconnectedCache.set(departed.rejoinToken, {
          callsign: departed.callsign,
          faction: departed.faction,
          kills: departed.kills,
          deaths: departed.deaths,
          score: departed.score,
          expiresAt: Date.now() + REJOIN_TTL_MS,
        });
      }

      if (room.players.size === 0) {
        if (!saveForRejoin || room.disconnectedCache.size === 0) {
          rooms.delete(room.code);
        }
        return;
      }

      if (room.hostId === playerId) {
        const nextHost = room.players.values().next().value;
        if (nextHost) {
          room.hostId = nextHost.id;
          room.hostName = nextHost.callsign;
          broadcastRoom(room, {
            type: 'host:changed',
            hostId: room.hostId,
            hostName: room.hostName,
          });
        }
      }

      if (room.mode === 'symbiote_infection') {
        updateInfectionCounts(room);
      }

      broadcastRoom(room, {
        type: 'player:left',
        playerId,
        callsign: departed?.callsign ?? 'Vanguard',
      });
    };

    const createRoomForPlayer = (params: {
      callsign: string;
      mode: MultiplayerMode;
      world: WorldId;
      suitColor: SuitColorId;
    }) => {
      if (rooms.size >= 40) {
        sendJson(ws, { type: 'error', message: 'Server room capacity reached.' });
        return;
      }
      leaveCurrentRoom(false);

      const code = generateRoomCode();
      const initialInf = params.mode === 'symbiote_infection' ? 100 : 0;
      const player: ServerPlayer = {
        id: playerId,
        callsign: params.callsign,
        suitColor: params.suitColor,
        faction: 'vanguard',
        x: 0,
        y: 0,
        z: params.world === 'haven' ? 22 : 44,
        yaw: Math.PI,
        hp: 100,
        maxHp: 100,
        infection: initialInf,
        infectionStage: computeInfectionStage(initialInf),
        world: params.world,
        kills: 0,
        deaths: 0,
        score: 0,
        downed: false,
        dodging: false,
        blocking: false,
        ready: false,
        ws,
        rejoinToken: generateRejoinToken(),
        shieldActive: false,
        lastHitAt: 0,
        lastSupportAt: 0,
        lastRevivedAt: 0,
        lastSuppressedAt: 0,
      };

      const room: GameRoom = {
        code,
        hostId: playerId,
        hostName: params.callsign,
        mode: params.mode,
        world: params.world,
        maxPlayers: 12,
        createdAt: Date.now(),
        players: new Map([[playerId, player]]),
        disconnectedCache: new Map(),
        relaysStabilized: 0,
        bossHp: 0,
        bossMaxHp: 0,
        blueprint: null,
        match: createInitialMatchState(params.mode, 1),
        endedAt: null,
        cureSpawnTimerSec: 0,
      };
      if (room.mode === 'symbiote_infection') {
        updateInfectionCounts(room);
      }
      rooms.set(code, room);
      currentRoom = room;

      sendJson(ws, buildRoomJoinedPayload(room, player));
    };

    const joinExistingRoom = (
      room: GameRoom,
      params: { callsign: string; suitColor: SuitColorId; rejoinToken?: string }
    ) => {
      if (room.players.size >= room.maxPlayers) {
        sendJson(ws, { type: 'error', message: `Room "${room.code}" is full.` });
        return;
      }
      leaveCurrentRoom(false);
      pruneDisconnectedCache(room, Date.now());

      let restored: DisconnectedPlayerSnapshot | undefined;
      if (params.rejoinToken && room.disconnectedCache.has(params.rejoinToken)) {
        const snap = room.disconnectedCache.get(params.rejoinToken);
        if (snap && snap.expiresAt > Date.now()) {
          restored = snap;
        }
        room.disconnectedCache.delete(params.rejoinToken);
      }

      const callsign = params.callsign || restored?.callsign || 'VANGUARD';
      const faction = restored ? restored.faction : pickBalancedFaction(room);

      const player: ServerPlayer = {
        id: playerId,
        callsign,
        suitColor: params.suitColor,
        faction,
        x: (Math.random() - 0.5) * 6,
        y: 0,
        z: room.world === 'haven' ? 22 : 44,
        yaw: Math.PI,
        hp: 100,
        maxHp: 100,
        infection: 0,
        infectionStage: 0,
        world: room.world,
        kills: restored?.kills ?? 0,
        deaths: restored?.deaths ?? 0,
        score: restored?.score ?? 0,
        downed: false,
        dodging: false,
        blocking: false,
        ready: false,
        ws,
        rejoinToken: generateRejoinToken(),
        shieldActive: false,
        lastHitAt: 0,
        lastSupportAt: 0,
        lastRevivedAt: 0,
        lastSuppressedAt: 0,
      };

      const wasEmpty = room.players.size === 0;
      room.players.set(playerId, player);
      if (wasEmpty) {
        room.hostId = playerId;
        room.hostName = player.callsign;
      }
      currentRoom = room;

      if (room.mode === 'symbiote_infection') {
        updateInfectionCounts(room);
      }

      sendJson(ws, buildRoomJoinedPayload(room, player));

      broadcastRoom(
        room,
        {
          type: 'player:joined',
          player: serializePlayer(player),
        },
        playerId
      );
    };

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'room:create': {
          const callsign = sanitizeText(msg.callsign, 18, 'KAEL-01');
          const modeRaw = typeof msg.mode === 'string' ? (msg.mode as MultiplayerMode) : 'story_coop';
          const mode: MultiplayerMode = ALLOWED_MODES.has(modeRaw) ? modeRaw : 'story_coop';
          const worldRaw = typeof msg.world === 'string' ? (msg.world as WorldId) : 'impact';
          const world: WorldId = ALLOWED_WORLDS.has(worldRaw) ? worldRaw : 'impact';
          const suitRaw = typeof msg.suitColor === 'string' ? (msg.suitColor as SuitColorId) : 'vanguard_cyan';
          const suitColor: SuitColorId = ALLOWED_SUITS.has(suitRaw) ? suitRaw : 'vanguard_cyan';

          createRoomForPlayer({ callsign, mode, world, suitColor });
          break;
        }

        case 'room:join': {
          const code = sanitizeText(msg.code, 8, '').toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
            return;
          }
          const callsign = sanitizeText(msg.callsign, 18, '');
          const suitRaw = typeof msg.suitColor === 'string' ? (msg.suitColor as SuitColorId) : 'vanguard_cyan';
          const suitColor: SuitColorId = ALLOWED_SUITS.has(suitRaw) ? suitRaw : 'vanguard_cyan';
          const rejoinToken = typeof msg.rejoinToken === 'string' ? msg.rejoinToken.slice(0, 64) : undefined;

          joinExistingRoom(room, { callsign, suitColor, rejoinToken });
          break;
        }

        case 'room:quickmatch': {
          const callsign = sanitizeText(msg.callsign, 18, 'KAEL-01');
          const modeRaw = typeof msg.mode === 'string' ? (msg.mode as MultiplayerMode) : 'story_coop';
          const mode: MultiplayerMode = ALLOWED_MODES.has(modeRaw) ? modeRaw : 'story_coop';
          const worldRaw = typeof msg.world === 'string' ? (msg.world as WorldId) : 'impact';
          const world: WorldId = ALLOWED_WORLDS.has(worldRaw) ? worldRaw : 'impact';
          const suitRaw = typeof msg.suitColor === 'string' ? (msg.suitColor as SuitColorId) : 'vanguard_cyan';
          const suitColor: SuitColorId = ALLOWED_SUITS.has(suitRaw) ? suitRaw : 'vanguard_cyan';

          leaveCurrentRoom(false);
          const openRoom = findOpenRoom(mode);
          if (openRoom) {
            joinExistingRoom(openRoom, { callsign, suitColor });
          } else {
            createRoomForPlayer({ callsign, mode, world, suitColor });
          }
          break;
        }

        case 'room:leave': {
          leaveCurrentRoom(false);
          sendJson(ws, { type: 'room:left' });
          break;
        }

        case 'world:change': {
          if (!currentRoom) return;
          const worldRaw = typeof msg.world === 'string' ? (msg.world as WorldId) : currentRoom.world;
          if (!ALLOWED_WORLDS.has(worldRaw)) return;
          currentRoom.world = worldRaw;
          currentRoom.relaysStabilized = 0;
          currentRoom.bossHp = 0;
          currentRoom.bossMaxHp = 0;
          for (const p of currentRoom.players.values()) {
            p.world = worldRaw;
          }
          broadcastRoom(currentRoom, {
            type: 'world:changed',
            world: worldRaw,
            by: currentRoom.players.get(playerId)?.callsign ?? 'Host',
          });
          break;
        }

        case 'player:state': {
          if (!currentRoom) return;
          const p = currentRoom.players.get(playerId);
          if (!p) return;

          const now = Date.now();
          p.x = clampNum(msg.x, p.x, -120, 120);
          p.y = clampNum(msg.y, p.y, -5, 60);
          p.z = clampNum(msg.z, p.z, -120, 120);
          p.yaw = clampNum(msg.yaw, p.yaw, -Math.PI * 4, Math.PI * 4);

          if (now - p.lastRevivedAt > 1200) {
            p.hp = clampNum(msg.hp, p.hp, 0, 200);
            if (typeof msg.downed === 'boolean') p.downed = msg.downed;
          } else if (msg.downed === false) {
            p.downed = false;
            p.hp = clampNum(msg.hp, p.hp, 0, 200);
          }

          if (now - p.lastSuppressedAt > 800) {
            p.infection = clampNum(msg.infection, p.infection, 0, 100);
            p.infectionStage = computeInfectionStage(p.infection);
          }

          if (typeof msg.shieldActive === 'boolean') p.shieldActive = msg.shieldActive;
          if (typeof msg.dodging === 'boolean') p.dodging = msg.dodging;
          if (typeof msg.blocking === 'boolean') p.blocking = msg.blocking;
          if (typeof msg.ready === 'boolean') p.ready = msg.ready;
          if (typeof msg.world === 'string' && ALLOWED_WORLDS.has(msg.world as WorldId)) {
            p.world = msg.world as WorldId;
          }

          // Server-authoritative passive contact infection check for Stage 3+ players
          if (p.infectionStage >= 3 && !p.downed && now - p.lastHitAt > 1200) {
            for (const [otherId, target] of currentRoom.players.entries()) {
              if (otherId === playerId || target.world !== p.world) continue;
              const dist = Math.hypot(p.x - target.x, p.z - target.z);
              const res = evaluateMultiplayerInfectionTransfer({
                attackerInfection: p.infection,
                targetInfection: target.infection,
                distance: dist,
                maxContactDistance: 2.6,
                targetShieldActive: target.shieldActive,
              });
              if (res.transferred) {
                p.lastHitAt = now;
                target.infection = res.newTargetInfection;
                target.infectionStage = res.targetStage;
                broadcastRoom(currentRoom, {
                  type: 'player:infected',
                  fromId: p.id,
                  fromCallsign: p.callsign,
                  targetId: target.id,
                  targetCallsign: target.callsign,
                  delta: res.delta,
                  newInfection: target.infection,
                  newStage: target.infectionStage,
                });
              }
            }
          }

          broadcastRoom(
            currentRoom,
            {
              type: 'player:state',
              player: serializePlayer(p),
            },
            playerId
          );
          break;
        }

        case 'player:ability': {
          if (!currentRoom) return;
          const p = currentRoom.players.get(playerId);
          if (!p) return;
          const slot =
            typeof msg.abilityId === 'number' && Number.isInteger(msg.abilityId)
              ? Math.max(1, Math.min(8, msg.abilityId))
              : 1;
          const yaw = clampNum(msg.yaw, p.yaw, -Math.PI * 4, Math.PI * 4);
          p.lastAbilitySlot = slot;
          p.lastAbilityTime = Date.now();
          broadcastRoom(
            currentRoom,
            {
              type: 'player:ability',
              playerId,
              callsign: p.callsign,
              abilityId: slot,
              x: p.x,
              y: p.y,
              z: p.z,
              yaw,
            },
            playerId
          );
          break;
        }

        case 'enemies:sync': {
          if (!currentRoom || currentRoom.hostId !== playerId) return;
          if (!Array.isArray(msg.enemies)) return;
          const sanitized: NetworkEnemySnapshot[] = [];
          const capped = msg.enemies.slice(0, 24);
          for (const raw of capped) {
            if (!raw || typeof raw !== 'object') continue;
            const e = raw as Record<string, unknown>;
            if (typeof e.id !== 'number' || !Number.isFinite(e.id)) continue;
            const snap: NetworkEnemySnapshot = {
              id: Math.trunc(e.id),
              kind: sanitizeText(e.kind, 32, 'drone'),
              x: clampNum(e.x, 0, -200, 200),
              y: clampNum(e.y, 0, -20, 100),
              z: clampNum(e.z, 0, -200, 200),
              yaw: clampNum(e.yaw, 0, -Math.PI * 4, Math.PI * 4),
              hp: clampNum(e.hp, 1, 0, 50000),
              maxHp: clampNum(e.maxHp, 100, 1, 50000),
            };
            if (typeof e.variant === 'string') {
              const v = sanitizeText(e.variant, 32, '');
              if (v) snap.variant = v;
            }
            if (typeof e.bossName === 'string') {
              const b = sanitizeText(e.bossName, 48, '');
              if (b) snap.bossName = b;
            }
            if (typeof e.staggered === 'boolean') snap.staggered = e.staggered;
            if (typeof e.phase2 === 'boolean') snap.phase2 = e.phase2;
            sanitized.push(snap);
          }
          broadcastRoom(currentRoom, { type: 'enemies:sync', enemies: sanitized }, playerId);
          break;
        }

        case 'enemy:damage': {
          if (!currentRoom || currentRoom.hostId === playerId) return;
          const sender = currentRoom.players.get(playerId);
          const host = currentRoom.players.get(currentRoom.hostId);
          if (!sender || !host) return;
          if (typeof msg.enemyId !== 'number' || !Number.isFinite(msg.enemyId)) return;
          const enemyId = Math.trunc(msg.enemyId);
          const damage = clampNum(msg.damage, 10, 1, 500);
          const poiseDamage = clampNum(msg.poiseDamage, 0, 0, 300);
          sendJson(host.ws, {
            type: 'enemy:damage',
            fromId: sender.id,
            fromCallsign: sender.callsign,
            enemyId,
            damage,
            poiseDamage,
          });
          break;
        }

        case 'fracture:event': {
          if (!currentRoom || currentRoom.hostId !== playerId) return;
          const eventType = sanitizeText(msg.eventType, 48, 'rift_surge');
          const duration = clampNum(msg.duration, 8, 0.5, 60);
          broadcastRoom(currentRoom, { type: 'fracture:event', eventType, duration }, playerId);
          break;
        }

        case 'wave:advance': {
          if (!currentRoom || currentRoom.hostId !== playerId || currentRoom.mode !== 'survival_coop') return;
          currentRoom.match.wave = Math.min(999, currentRoom.match.wave + 1);
          broadcastRoom(currentRoom, { type: 'match:state', match: currentRoom.match });
          break;
        }

        case 'blueprint:sync': {
          if (!currentRoom || currentRoom.hostId !== playerId || currentRoom.mode !== 'creator_worlds') return;
          const validated = validateRealmZeroBlueprint(msg.blueprint);
          if (!validated) {
            sendJson(ws, { type: 'error', message: 'Invalid Realm Zero blueprint.' });
            return;
          }
          currentRoom.blueprint = validated;
          broadcastRoom(currentRoom, { type: 'blueprint:sync', blueprint: validated }, playerId);
          break;
        }

        case 'combat:hit': {
          if (!currentRoom) return;
          const attacker = currentRoom.players.get(playerId);
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = currentRoom.players.get(targetId);
          if (!attacker || !target || attacker.id === target.id || attacker.world !== target.world) return;
          if (attacker.downed) return;

          const now = Date.now();
          if (now - attacker.lastHitAt < 240) return;

          const dist = Math.hypot(attacker.x - target.x, attacker.z - target.z);
          if (dist > 8.5) return; // Authoritative proximity check

          attacker.lastHitAt = now;

          // Friendly fire allowed in Fracture Arena, Symbiote Infection, and opposing Faction Wars
          const pvpAllowed =
            currentRoom.mode === 'fracture_arena' ||
            currentRoom.mode === 'symbiote_infection' ||
            (currentRoom.mode === 'faction_wars' && attacker.faction !== target.faction);

          const rawDmg = typeof msg.damage === 'number' && Number.isFinite(msg.damage) ? msg.damage : 15;
          const clampedDmg = Math.max(0, Math.min(45, rawDmg));

          if (pvpAllowed && clampedDmg > 0 && !target.shieldActive) {
            const wasAlive = target.hp > 0;
            target.hp = Math.max(0, target.hp - clampedDmg);
            let matchUpdated = false;

            if (wasAlive && target.hp <= 0) {
              attacker.kills++;
              target.deaths++;
              attacker.score += 250;

              if (currentRoom.mode === 'faction_wars' && currentRoom.match.status === 'active') {
                if (attacker.faction === 'vanguard') currentRoom.match.vanguardScore += 100;
                else currentRoom.match.syndicateScore += 100;
                checkFactionWarsWin(currentRoom);
                matchUpdated = true;
              } else if (currentRoom.mode === 'fracture_arena' && currentRoom.match.status === 'active') {
                if (checkFractureArenaWin(currentRoom, attacker)) {
                  matchUpdated = true;
                }
              }
            }

            broadcastRoom(currentRoom, {
              type: 'player:damaged',
              fromId: attacker.id,
              fromCallsign: attacker.callsign,
              targetId: target.id,
              damage: clampedDmg,
              newHp: target.hp,
            });

            if (matchUpdated) {
              broadcastRoom(currentRoom, { type: 'match:state', match: currentRoom.match });
            }
          }

          // Always check Symbiote infection transmission if attacker is Stage 3+
          const infRes = evaluateMultiplayerInfectionTransfer({
            attackerInfection: attacker.infection,
            targetInfection: target.infection,
            distance: dist,
            maxContactDistance: 4.5,
            targetShieldActive: target.shieldActive,
          });
          if (infRes.transferred) {
            target.infection = infRes.newTargetInfection;
            target.infectionStage = infRes.targetStage;
            if (currentRoom.mode === 'symbiote_infection') {
              updateInfectionCounts(currentRoom);
            }
            broadcastRoom(currentRoom, {
              type: 'player:infected',
              fromId: attacker.id,
              fromCallsign: attacker.callsign,
              targetId: target.id,
              targetCallsign: target.callsign,
              delta: infRes.delta,
              newInfection: target.infection,
              newStage: target.infectionStage,
            });
          }
          break;
        }

        case 'combat:suppress': {
          if (!currentRoom) return;
          const rescuer = currentRoom.players.get(playerId);
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = currentRoom.players.get(targetId);
          if (!rescuer || !target || rescuer.id === target.id || rescuer.world !== target.world) return;
          if (rescuer.downed) return;

          const now = Date.now();
          if (now - rescuer.lastSupportAt < 600) return;

          const dist = Math.hypot(rescuer.x - target.x, rescuer.z - target.z);
          if (dist > 11) return; // Authoritative 11m range check

          rescuer.lastSupportAt = now;
          const isCure = msg.isCure === true;
          const reduction = isCure ? 100 : clampNum(msg.amount, 25, 10, 60);
          target.infection = Math.max(0, target.infection - reduction);
          target.infectionStage = computeInfectionStage(target.infection);
          target.lastSuppressedAt = now;
          rescuer.score += 120;

          if (currentRoom.mode === 'symbiote_infection') {
            updateInfectionCounts(currentRoom);
          }

          broadcastRoom(currentRoom, {
            type: 'player:suppressed',
            fromId: rescuer.id,
            fromCallsign: rescuer.callsign,
            targetId: target.id,
            targetCallsign: target.callsign,
            newInfection: target.infection,
            newStage: target.infectionStage,
            isCure,
          });
          broadcastRoom(currentRoom, { type: 'player:state', player: serializePlayer(rescuer) }, rescuer.id);
          broadcastRoom(currentRoom, { type: 'player:state', player: serializePlayer(target) }, target.id);
          break;
        }

        case 'player:revive': {
          if (!currentRoom) return;
          const rescuer = currentRoom.players.get(playerId);
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = currentRoom.players.get(targetId);
          if (!rescuer || !target || rescuer.id === target.id || rescuer.world !== target.world) return;
          if (rescuer.downed) return;
          if (!target.downed && target.hp > 0) return;

          const dist = Math.hypot(rescuer.x - target.x, rescuer.z - target.z);
          if (dist > 6) return; // Authoritative 6m range check

          target.downed = false;
          target.hp = 65;
          target.lastRevivedAt = Date.now();
          rescuer.score += 150;

          broadcastRoom(currentRoom, {
            type: 'player:revived',
            fromId: rescuer.id,
            fromCallsign: rescuer.callsign,
            targetId: target.id,
            targetCallsign: target.callsign,
          });
          broadcastRoom(currentRoom, { type: 'player:state', player: serializePlayer(rescuer) }, rescuer.id);
          broadcastRoom(currentRoom, { type: 'player:state', player: serializePlayer(target) }, target.id);
          break;
        }

        case 'cure:claim': {
          if (!currentRoom || currentRoom.mode !== 'symbiote_infection') return;
          const crate = currentRoom.match.cureCratePos;
          if (!crate) return;
          const p = currentRoom.players.get(playerId);
          if (!p) return;

          const dist = Math.hypot(p.x - crate.x, p.z - crate.z);
          if (dist > 4.5) return; // Authoritative 4.5m crate proximity check

          p.infection = 0;
          p.infectionStage = 0;
          p.lastSuppressedAt = Date.now();
          currentRoom.match.cureCratePos = null;
          updateInfectionCounts(currentRoom);

          broadcastRoom(currentRoom, {
            type: 'player:suppressed',
            fromId: p.id,
            fromCallsign: 'CURE CRATE',
            targetId: p.id,
            targetCallsign: p.callsign,
            newInfection: 0,
            newStage: 0,
            isCure: true,
          });
          broadcastRoom(currentRoom, { type: 'match:state', match: currentRoom.match });
          break;
        }

        case 'objective:sync': {
          if (!currentRoom) return;
          const prevRelays = currentRoom.relaysStabilized;
          if (typeof msg.relaysStabilized === 'number' && Number.isFinite(msg.relaysStabilized)) {
            currentRoom.relaysStabilized = Math.max(
              currentRoom.relaysStabilized,
              Math.min(3, Math.floor(msg.relaysStabilized))
            );
          }
          if (typeof msg.bossHp === 'number' && Number.isFinite(msg.bossHp)) {
            currentRoom.bossHp = Math.max(0, Math.min(5000, msg.bossHp));
          }
          if (typeof msg.bossMaxHp === 'number' && Number.isFinite(msg.bossMaxHp)) {
            currentRoom.bossMaxHp = Math.max(1, Math.min(5000, msg.bossMaxHp));
          }

          const relaysDelta = currentRoom.relaysStabilized - prevRelays;
          if (relaysDelta > 0 && currentRoom.mode === 'faction_wars' && currentRoom.match.status === 'active') {
            const p = currentRoom.players.get(playerId);
            if (p) {
              const pts = relaysDelta * 150;
              if (p.faction === 'vanguard') currentRoom.match.vanguardScore += pts;
              else currentRoom.match.syndicateScore += pts;
              checkFactionWarsWin(currentRoom);
              broadcastRoom(currentRoom, { type: 'match:state', match: currentRoom.match });
            }
          }

          broadcastRoom(
            currentRoom,
            {
              type: 'objective:sync',
              relaysStabilized: currentRoom.relaysStabilized,
              bossHp: currentRoom.bossHp,
              bossMaxHp: currentRoom.bossMaxHp,
            },
            playerId
          );
          break;
        }

        case 'chat:send': {
          if (!currentRoom) return;
          const p = currentRoom.players.get(playerId);
          if (!p) return;
          const text = sanitizeText(msg.text, 120, '');
          if (!text) return;
          broadcastRoom(currentRoom, {
            type: 'chat:message',
            fromId: p.id,
            callsign: p.callsign,
            text,
            ts: Date.now(),
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(true);
    });
    ws.on('error', () => {
      leaveCurrentRoom(true);
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`[AFTERZERO] Server listening on http://${HOST}:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

void startServer();
