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
  MultiplayerMode,
  RealmZeroBlueprint,
  RemotePlayerState,
  RoomSummary,
  SuitColorId,
  WorldId,
} from './src/types.js';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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
  ws: WebSocket;
  shieldActive: boolean;
  lastHitAt: number;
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
  relaysStabilized: number;
  bossHp: number;
  bossMaxHp: number;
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

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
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
    score: p.score,
    lastAbilitySlot: p.lastAbilitySlot,
    lastAbilityTime: p.lastAbilityTime,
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
    out.push({
      code: r.code,
      hostName: r.hostName,
      mode: r.mode,
      world: r.world,
      playerCount: r.players.size,
      maxPlayers: r.maxPlayers,
      createdAt: r.createdAt,
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  // Serve game assets directly in both dev & production
  const assetsDir = path.resolve(process.cwd(), 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir, { maxAge: IS_PROD ? '1d' : 0 }));
  }

  // REST API routes
  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.players.size;
    res.json({
      ok: true,
      rooms: rooms.size,
      players: totalPlayers,
      creatorWorlds: creatorWorlds.length,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  app.get('/api/creator-worlds', (_req, res) => {
    res.json({ worlds: creatorWorlds });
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
      if (creatorWorlds.length > 50) creatorWorlds.pop();
    }
    res.status(201).json({ world: validated });
  });

  // Frontend middleware / static serving
  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
    maxPayload: 32 * 1024,
  });

  wss.on('connection', (ws) => {
    const playerId = `p_${crypto.randomBytes(5).toString('hex')}`;
    let currentRoom: GameRoom | null = null;

    sendJson(ws, { type: 'welcome', playerId });

    const leaveCurrentRoom = () => {
      if (!currentRoom) return;
      const room = currentRoom;
      currentRoom = null;
      const departed = room.players.get(playerId);
      room.players.delete(playerId);
      if (room.players.size === 0) {
        rooms.delete(room.code);
      } else {
        if (room.hostId === playerId) {
          const nextHost = room.players.values().next().value;
          if (nextHost) {
            room.hostId = nextHost.id;
            room.hostName = nextHost.callsign;
          }
        }
        broadcastRoom(room, {
          type: 'player:left',
          playerId,
          callsign: departed?.callsign ?? 'Vanguard',
        });
      }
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
          if (rooms.size >= 40) {
            sendJson(ws, { type: 'error', message: 'Server room capacity reached.' });
            return;
          }
          leaveCurrentRoom();
          const callsign = sanitizeText(msg.callsign, 18, 'KAEL-01');
          const modeRaw = typeof msg.mode === 'string' ? (msg.mode as MultiplayerMode) : 'story_coop';
          const mode: MultiplayerMode = ALLOWED_MODES.has(modeRaw) ? modeRaw : 'story_coop';
          const worldRaw = typeof msg.world === 'string' ? (msg.world as WorldId) : 'impact';
          const world: WorldId = ALLOWED_WORLDS.has(worldRaw) ? worldRaw : 'impact';
          const suitRaw = typeof msg.suitColor === 'string' ? (msg.suitColor as SuitColorId) : 'vanguard_cyan';
          const suitColor: SuitColorId = ALLOWED_SUITS.has(suitRaw) ? suitRaw : 'vanguard_cyan';

          const code = generateRoomCode();
          const initialInf = mode === 'symbiote_infection' ? 100 : 0;
          const player: ServerPlayer = {
            id: playerId,
            callsign,
            suitColor,
            faction: 'vanguard',
            x: 0,
            y: 0,
            z: world === 'haven' ? 22 : 44,
            yaw: Math.PI,
            hp: 100,
            maxHp: 100,
            infection: initialInf,
            infectionStage: computeInfectionStage(initialInf),
            world,
            kills: 0,
            score: 0,
            ws,
            shieldActive: false,
            lastHitAt: 0,
          };

          const room: GameRoom = {
            code,
            hostId: playerId,
            hostName: callsign,
            mode,
            world,
            maxPlayers: 12,
            createdAt: Date.now(),
            players: new Map([[playerId, player]]),
            relaysStabilized: 0,
            bossHp: 0,
            bossMaxHp: 0,
          };
          rooms.set(code, room);
          currentRoom = room;

          sendJson(ws, {
            type: 'room:joined',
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
            self: serializePlayer(player),
            players: Array.from(room.players.values()).map(serializePlayer),
          });
          break;
        }

        case 'room:join': {
          const code = sanitizeText(msg.code, 8, '').toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
            return;
          }
          if (room.players.size >= room.maxPlayers) {
            sendJson(ws, { type: 'error', message: `Room "${code}" is full.` });
            return;
          }
          leaveCurrentRoom();
          const callsign = sanitizeText(msg.callsign, 18, 'VANGUARD');
          const suitRaw = typeof msg.suitColor === 'string' ? (msg.suitColor as SuitColorId) : 'vanguard_cyan';
          const suitColor: SuitColorId = ALLOWED_SUITS.has(suitRaw) ? suitRaw : 'vanguard_cyan';
          const faction =
            room.mode === 'faction_wars' && room.players.size % 2 === 1 ? 'syndicate' : 'vanguard';

          const player: ServerPlayer = {
            id: playerId,
            callsign,
            suitColor,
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
            kills: 0,
            score: 0,
            ws,
            shieldActive: false,
            lastHitAt: 0,
          };
          room.players.set(playerId, player);
          currentRoom = room;

          sendJson(ws, {
            type: 'room:joined',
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
            self: serializePlayer(player),
            players: Array.from(room.players.values()).map(serializePlayer),
          });

          broadcastRoom(
            room,
            {
              type: 'player:joined',
              player: serializePlayer(player),
            },
            playerId
          );
          break;
        }

        case 'room:leave': {
          leaveCurrentRoom();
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
          const num = (v: unknown, fallback: number, min: number, max: number) =>
            typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;

          p.x = num(msg.x, p.x, -120, 120);
          p.y = num(msg.y, p.y, -5, 60);
          p.z = num(msg.z, p.z, -120, 120);
          p.yaw = num(msg.yaw, p.yaw, -Math.PI * 4, Math.PI * 4);
          p.hp = num(msg.hp, p.hp, 0, 200);
          p.infection = num(msg.infection, p.infection, 0, 100);
          p.infectionStage = computeInfectionStage(p.infection);
          if (typeof msg.shieldActive === 'boolean') p.shieldActive = msg.shieldActive;
          if (typeof msg.world === 'string' && ALLOWED_WORLDS.has(msg.world as WorldId)) {
            p.world = msg.world as WorldId;
          }

          // Server-authoritative passive contact infection check in Symbiote Infection mode or Stage 4 players
          const now = Date.now();
          if (p.infectionStage >= 3 && now - p.lastHitAt > 1200) {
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
            },
            playerId
          );
          break;
        }

        case 'combat:hit': {
          if (!currentRoom) return;
          const attacker = currentRoom.players.get(playerId);
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = currentRoom.players.get(targetId);
          if (!attacker || !target || attacker.id === target.id || attacker.world !== target.world) return;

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
            target.hp = Math.max(0, target.hp - clampedDmg);
            if (target.hp <= 0) {
              attacker.kills++;
              attacker.score += 250;
            }
            broadcastRoom(currentRoom, {
              type: 'player:damaged',
              fromId: attacker.id,
              fromCallsign: attacker.callsign,
              targetId: target.id,
              damage: clampedDmg,
              newHp: target.hp,
            });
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

        case 'objective:sync': {
          if (!currentRoom) return;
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
      leaveCurrentRoom();
    });
    ws.on('error', () => {
      leaveCurrentRoom();
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[AFTERZERO] Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

void startServer();
