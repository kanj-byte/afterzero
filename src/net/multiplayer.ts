import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { SUIT_COLORS } from '../core/data.js';
import type {
  InfectionStage,
  MultiplayerMatchState,
  MultiplayerMode,
  MultiplayerTransport,
  NetworkEnemySnapshot,
  RealmZeroBlueprint,
  RemotePlayerState,
  RoomSummary,
  SuitColorId,
  WorldId,
} from '../types.js';

export interface PlayerStateBroadcastOptions {
  shieldActive?: boolean;
  downed?: boolean;
  dodging?: boolean;
  blocking?: boolean;
  ready?: boolean;
}

export interface MultiplayerEvents {
  onConnectedChange?: (connected: boolean) => void;
  onRoomJoined?: (room: {
    code: string;
    mode: MultiplayerMode;
    world: WorldId;
    hostId?: string;
    hostName: string;
    relaysStabilized: number;
  }, self: RemotePlayerState) => void;
  onRoomLeft?: () => void;
  onPlayerListChanged?: (players: RemotePlayerState[]) => void;
  onRemoteAbility?: (
    playerId: string,
    callsign: string,
    abilityId: number,
    pos: { x: number; y: number; z: number },
    yaw?: number
  ) => void;
  onLocalDamaged?: (fromCallsign: string, damage: number, newHp: number) => void;
  onLocalInfected?: (fromCallsign: string, delta: number, newInfection: number, newStage: InfectionStage) => void;
  onLocalSuppressed?: (fromCallsign: string, newInfection: number, newStage: InfectionStage, isCure: boolean) => void;
  onLocalRevived?: (fromCallsign: string) => void;
  onHostChanged?: (isHost: boolean, hostName: string) => void;
  onEnemiesSync?: (enemies: NetworkEnemySnapshot[]) => void;
  onEnemyDamageRequest?: (enemyId: number, damage: number, poiseDamage: number, fromCallsign: string) => void;
  onMatchState?: (match: MultiplayerMatchState) => void;
  onFractureEvent?: (eventType: string, duration: number) => void;
  onBlueprintSync?: (bp: RealmZeroBlueprint) => void;
  onSquadAlert?: (msg: string) => void;
  onWorldChanged?: (world: WorldId, by: string) => void;
  onObjectiveSync?: (relaysStabilized: number, bossHp: number, bossMaxHp: number) => void;
  onChatMessage?: (callsign: string, text: string) => void;
  onError?: (message: string) => void;
}

export class WebSocketMultiplayerClient implements MultiplayerTransport {
  public readonly mode = 'websocket' as const;
  private ws: WebSocket | null = null;
  private connected = false;
  private playerId: string | null = null;
  private hostId: string | null = null;
  private roomCode: string | null = null;
  private gameMode: MultiplayerMode = 'story_coop';
  private matchState: MultiplayerMatchState | null = null;
  private rejoinToken: string | null = null;
  private remotePlayers = new Map<string, RemotePlayerState>();
  private lastBroadcastAt = 0;
  private lastEnemySyncAt = 0;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pendingAction: (() => void) | null = null;
  private lastJoinParams: { code: string; callsign: string; suitColor: SuitColorId; rejoinToken?: string } | null =
    null;
  private cb: MultiplayerEvents;

  constructor(cb: MultiplayerEvents = {}) {
    this.cb = cb;
  }

  public isConnected(): boolean {
    return this.connected && this.roomCode !== null;
  }

  public isSocketOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public isHost(): boolean {
    return this.hostId !== null && this.playerId !== null && this.hostId === this.playerId;
  }

  public getHostId(): string | null {
    return this.hostId;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getGameMode(): MultiplayerMode {
    return this.gameMode;
  }

  public getMatchState(): MultiplayerMatchState | null {
    return this.matchState;
  }

  public getRemotePlayers(): RemotePlayerState[] {
    return Array.from(this.remotePlayers.values());
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public ensureSocket(onReady?: () => void): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (onReady) onReady();
      return;
    }
    if (onReady) this.pendingAction = onReady;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return;

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.reconnectAttempts = 0;
        this.cb.onConnectedChange?.(true);
        if (this.pendingAction) {
          const act = this.pendingAction;
          this.pendingAction = null;
          act();
        } else if (this.lastJoinParams) {
          // Auto-rejoin previous room after transient drop, passing rejoinToken for score/faction continuity
          this.send({
            type: 'room:join',
            ...this.lastJoinParams,
            ...(this.rejoinToken ? { rejoinToken: this.rejoinToken } : {}),
          });
        }
      });

      ws.addEventListener('message', (ev) => {
        this.handleMessage(String(ev.data));
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.cb.onConnectedChange?.(false);
        if (this.roomCode && this.lastJoinParams && this.reconnectAttempts < 5) {
          const delay = Math.min(8000, 1000 * Math.pow(2, this.reconnectAttempts++));
          this.reconnectTimer = window.setTimeout(() => this.ensureSocket(), delay);
        }
      });

      ws.addEventListener('error', () => {
        // Handled cleanly on close
      });
    } catch {
      this.cb.onError?.('Unable to open live multiplayer WebSocket.');
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'welcome':
        this.playerId = typeof msg.playerId === 'string' ? msg.playerId : null;
        break;

      case 'room:joined': {
        const room = msg.room as {
          code: string;
          mode: MultiplayerMode;
          world: WorldId;
          hostId?: string;
          hostName: string;
          relaysStabilized: number;
        };
        const self = msg.self as RemotePlayerState;
        const players = (msg.players as RemotePlayerState[]) ?? [];
        this.roomCode = room.code;
        this.gameMode = room.mode;
        this.playerId = self.id;
        this.hostId = typeof room.hostId === 'string' ? room.hostId : null;
        this.rejoinToken = typeof msg.rejoinToken === 'string' ? msg.rejoinToken : this.rejoinToken;
        this.matchState = (msg.match as MultiplayerMatchState | undefined) ?? null;
        this.lastJoinParams = {
          code: room.code,
          callsign: self.callsign,
          suitColor: self.suitColor,
          ...(this.rejoinToken ? { rejoinToken: this.rejoinToken } : {}),
        };
        this.remotePlayers.clear();
        for (const p of players) {
          if (p.id !== this.playerId) this.remotePlayers.set(p.id, p);
        }
        this.cb.onRoomJoined?.(room, self);
        this.cb.onPlayerListChanged?.(this.getRemotePlayers());
        if (this.matchState) {
          this.cb.onMatchState?.(this.matchState);
        }
        if (msg.blueprint && typeof msg.blueprint === 'object') {
          this.cb.onBlueprintSync?.(msg.blueprint as RealmZeroBlueprint);
        }
        break;
      }

      case 'room:left':
        this.roomCode = null;
        this.hostId = null;
        this.rejoinToken = null;
        this.matchState = null;
        this.lastJoinParams = null;
        this.remotePlayers.clear();
        this.cb.onRoomLeft?.();
        this.cb.onPlayerListChanged?.([]);
        break;

      case 'host:changed': {
        const newHostId = typeof msg.hostId === 'string' ? msg.hostId : null;
        const hostName = String(msg.hostName ?? 'Host');
        this.hostId = newHostId;
        const nowHost = this.isHost();
        this.cb.onHostChanged?.(nowHost, hostName);
        this.cb.onSquadAlert?.(nowHost ? 'YOU ARE NOW SQUAD HOST' : `${hostName} IS NOW SQUAD HOST`);
        break;
      }

      case 'player:joined': {
        const p = msg.player as RemotePlayerState;
        if (p && p.id !== this.playerId) {
          this.remotePlayers.set(p.id, p);
          this.cb.onSquadAlert?.(`${p.callsign} JOINED THE SQUAD`);
          this.cb.onPlayerListChanged?.(this.getRemotePlayers());
        }
        break;
      }

      case 'player:left': {
        const pid = String(msg.playerId ?? '');
        const cs = String(msg.callsign ?? 'Vanguard');
        if (this.remotePlayers.delete(pid)) {
          this.cb.onSquadAlert?.(`${cs} LEFT THE SQUAD`);
          this.cb.onPlayerListChanged?.(this.getRemotePlayers());
        }
        break;
      }

      case 'player:state': {
        const p = msg.player as RemotePlayerState;
        if (p && p.id !== this.playerId) {
          this.remotePlayers.set(p.id, p);
        }
        break;
      }

      case 'player:ability': {
        const pid = String(msg.playerId ?? '');
        if (pid !== this.playerId) {
          const yaw = typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw : undefined;
          this.cb.onRemoteAbility?.(
            pid,
            String(msg.callsign ?? 'Vanguard'),
            Number(msg.abilityId ?? 1),
            { x: Number(msg.x ?? 0), y: Number(msg.y ?? 0), z: Number(msg.z ?? 0) },
            yaw
          );
        }
        break;
      }

      case 'enemies:sync': {
        if (Array.isArray(msg.enemies)) {
          this.cb.onEnemiesSync?.(msg.enemies as NetworkEnemySnapshot[]);
        }
        break;
      }

      case 'enemy:damage': {
        this.cb.onEnemyDamageRequest?.(
          Number(msg.enemyId ?? 0),
          Number(msg.damage ?? 0),
          Number(msg.poiseDamage ?? 0),
          String(msg.fromCallsign ?? 'Squad')
        );
        break;
      }

      case 'match:state': {
        if (msg.match && typeof msg.match === 'object') {
          this.matchState = msg.match as MultiplayerMatchState;
          this.cb.onMatchState?.(this.matchState);
        }
        break;
      }

      case 'fracture:event': {
        this.cb.onFractureEvent?.(String(msg.eventType ?? 'rift_surge'), Number(msg.duration ?? 8));
        break;
      }

      case 'blueprint:sync': {
        if (msg.blueprint && typeof msg.blueprint === 'object') {
          this.cb.onBlueprintSync?.(msg.blueprint as RealmZeroBlueprint);
        }
        break;
      }

      case 'player:damaged': {
        const tid = String(msg.targetId ?? '');
        if (tid === this.playerId) {
          this.cb.onLocalDamaged?.(
            String(msg.fromCallsign ?? 'Rival'),
            Number(msg.damage ?? 0),
            Number(msg.newHp ?? 100)
          );
        } else {
          const rp = this.remotePlayers.get(tid);
          if (rp) {
            rp.hp = Number(msg.newHp ?? rp.hp);
          }
        }
        break;
      }

      case 'player:infected': {
        const tid = String(msg.targetId ?? '');
        const fromCs = String(msg.fromCallsign ?? 'Symbiote');
        const targetCs = String(msg.targetCallsign ?? 'Vanguard');
        const newStage = Number(msg.newStage ?? 1) as InfectionStage;
        if (tid === this.playerId) {
          this.cb.onLocalInfected?.(fromCs, Number(msg.delta ?? 20), Number(msg.newInfection ?? 20), newStage);
        } else {
          const rp = this.remotePlayers.get(tid);
          if (rp) {
            rp.infection = Number(msg.newInfection ?? rp.infection);
            rp.infectionStage = newStage;
          }
          this.cb.onSquadAlert?.(`SYMBIOTE CONTAGION: ${fromCs} INFECTED ${targetCs} (STAGE ${newStage})!`);
        }
        break;
      }

      case 'player:suppressed': {
        const tid = String(msg.targetId ?? '');
        const fromCs = String(msg.fromCallsign ?? 'Medic');
        const targetCs = String(msg.targetCallsign ?? 'Vanguard');
        const newInfection = Number(msg.newInfection ?? 0);
        const newStage = Number(msg.newStage ?? 0) as InfectionStage;
        const isCure = msg.isCure === true;
        if (tid === this.playerId) {
          this.cb.onLocalSuppressed?.(fromCs, newInfection, newStage, isCure);
        } else {
          const rp = this.remotePlayers.get(tid);
          if (rp) {
            rp.infection = newInfection;
            rp.infectionStage = newStage;
          }
          this.cb.onSquadAlert?.(
            isCure
              ? `${fromCs} CURED ${targetCs} OF SYMBIOTE INFECTION!`
              : `${fromCs} SUPPRESSED ${targetCs}'S INFECTION (STAGE ${newStage})`
          );
        }
        break;
      }

      case 'player:revived': {
        const tid = String(msg.targetId ?? '');
        const fromCs = String(msg.fromCallsign ?? 'Medic');
        const targetCs = String(msg.targetCallsign ?? 'Vanguard');
        if (tid === this.playerId) {
          this.cb.onLocalRevived?.(fromCs);
        } else {
          const rp = this.remotePlayers.get(tid);
          if (rp) {
            rp.downed = false;
            rp.hp = Math.max(rp.hp, 65);
          }
          this.cb.onSquadAlert?.(`${fromCs} REVIVED ${targetCs}!`);
        }
        break;
      }

      case 'world:changed': {
        const w = msg.world as WorldId;
        const by = String(msg.by ?? 'Host');
        this.cb.onWorldChanged?.(w, by);
        break;
      }

      case 'objective:sync': {
        this.cb.onObjectiveSync?.(
          Number(msg.relaysStabilized ?? 0),
          Number(msg.bossHp ?? 0),
          Number(msg.bossMaxHp ?? 0)
        );
        break;
      }

      case 'chat:message': {
        this.cb.onChatMessage?.(String(msg.callsign ?? 'Vanguard'), String(msg.text ?? ''));
        break;
      }

      case 'error': {
        this.cb.onError?.(String(msg.message ?? 'Multiplayer error'));
        break;
      }
    }
  }

  public createRoom(params: {
    callsign: string;
    mode: MultiplayerMode;
    world: WorldId;
    suitColor: SuitColorId;
  }): void {
    this.ensureSocket(() => {
      this.send({ type: 'room:create', ...params });
    });
  }

  public joinRoom(params: { code: string; callsign: string; suitColor: SuitColorId; rejoinToken?: string }): void {
    this.ensureSocket(() => {
      this.send({ type: 'room:join', ...params });
    });
  }

  public quickMatch(params: {
    callsign: string;
    mode: MultiplayerMode;
    world: WorldId;
    suitColor: SuitColorId;
  }): void {
    this.ensureSocket(() => {
      this.send({ type: 'room:quickmatch', ...params });
    });
  }

  public leaveRoom(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.lastJoinParams = null;
    this.rejoinToken = null;
    this.hostId = null;
    this.matchState = null;
    this.roomCode = null;
    this.remotePlayers.clear();
    this.send({ type: 'room:leave' });
    this.cb.onRoomLeft?.();
    this.cb.onPlayerListChanged?.([]);
  }

  public changeWorld(world: WorldId): void {
    if (!this.isConnected()) return;
    this.send({ type: 'world:change', world });
  }

  public sendChat(text: string): void {
    if (!this.isConnected()) return;
    this.send({ type: 'chat:send', text });
  }

  public broadcastPlayerState(
    pos: { x: number; y: number; z: number },
    yaw: number,
    hp: number,
    infection: number,
    world?: WorldId,
    shieldOrOpts: boolean | PlayerStateBroadcastOptions = false
  ): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    if (now - this.lastBroadcastAt < 65) return; // ~15Hz network sync
    this.lastBroadcastAt = now;

    const opts: PlayerStateBroadcastOptions =
      typeof shieldOrOpts === 'boolean' ? { shieldActive: shieldOrOpts } : shieldOrOpts;

    this.send({
      type: 'player:state',
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100,
      hp: Math.round(hp),
      infection: Math.round(infection),
      world,
      shieldActive: opts.shieldActive ?? false,
      ...(opts.downed !== undefined ? { downed: opts.downed } : {}),
      ...(opts.dodging !== undefined ? { dodging: opts.dodging } : {}),
      ...(opts.blocking !== undefined ? { blocking: opts.blocking } : {}),
      ...(opts.ready !== undefined ? { ready: opts.ready } : {}),
    });
  }

  public broadcastAbilityCast(abilityId: number, origin: { x: number; y: number; z: number }, yaw?: number): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'player:ability',
      abilityId,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      ...(yaw !== undefined ? { yaw: Math.round(yaw * 100) / 100 } : {}),
    });
  }

  public broadcastEnemySnapshots(enemies: NetworkEnemySnapshot[]): void {
    if (!this.isConnected() || !this.isHost()) return;
    const now = performance.now();
    if (now - this.lastEnemySyncAt < 100) return; // ~10Hz host enemy sync
    this.lastEnemySyncAt = now;
    const compact: NetworkEnemySnapshot[] = enemies.slice(0, 24).map((e) => ({
      id: e.id,
      kind: e.kind,
      ...(e.variant ? { variant: e.variant } : {}),
      ...(e.bossName ? { bossName: e.bossName } : {}),
      x: Math.round(e.x * 100) / 100,
      y: Math.round(e.y * 100) / 100,
      z: Math.round(e.z * 100) / 100,
      yaw: Math.round(e.yaw * 100) / 100,
      hp: Math.round(e.hp),
      maxHp: Math.round(e.maxHp),
      ...(e.staggered !== undefined ? { staggered: e.staggered } : {}),
      ...(e.phase2 !== undefined ? { phase2: e.phase2 } : {}),
    }));
    this.send({ type: 'enemies:sync', enemies: compact });
  }

  public sendEnemyDamage(enemyId: number, damage: number, poiseDamage = 0): void {
    if (!this.isConnected() || this.isHost()) return;
    this.send({
      type: 'enemy:damage',
      enemyId,
      damage,
      poiseDamage,
    });
  }

  public broadcastFractureEvent(eventType: string, duration: number): void {
    if (!this.isConnected() || !this.isHost()) return;
    this.send({
      type: 'fracture:event',
      eventType,
      duration,
    });
  }

  public advanceWave(): void {
    if (!this.isConnected() || !this.isHost()) return;
    this.send({ type: 'wave:advance' });
  }

  public syncCreatorBlueprint(bp: RealmZeroBlueprint): void {
    if (!this.isConnected() || !this.isHost()) return;
    this.send({ type: 'blueprint:sync', blueprint: bp });
  }

  public sendSuppress(targetId: string, amount: number, isCure: boolean): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'combat:suppress',
      targetId,
      amount,
      isCure,
    });
  }

  public sendRevive(targetId: string): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'player:revive',
      targetId,
    });
  }

  public claimCureCrate(): void {
    if (!this.isConnected()) return;
    this.send({ type: 'cure:claim' });
  }

  public broadcastCombatHit(targetId: string, damage: number, infectionTransfer: number): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'combat:hit',
      targetId,
      damage,
      infectionTransfer,
    });
  }

  public broadcastObjectiveProgress(relaysStabilized: number, bossHp: number, bossMaxHp: number): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'objective:sync',
      relaysStabilized,
      bossHp,
      bossMaxHp,
    });
  }

  public async fetchRooms(): Promise<RoomSummary[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public async matchmake(mode?: MultiplayerMode): Promise<RoomSummary | null> {
    try {
      const res = await fetch('/api/matchmake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode ? { mode } : {}),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { room?: RoomSummary | null };
      return data.room ?? null;
    } catch {
      return null;
    }
  }

  public async fetchCreatorWorlds(): Promise<RealmZeroBlueprint[]> {
    try {
      const res = await fetch('/api/creator-worlds');
      if (!res.ok) return [];
      const data = (await res.json()) as { worlds?: RealmZeroBlueprint[] };
      return Array.isArray(data.worlds) ? data.worlds : [];
    } catch {
      return [];
    }
  }

  public async publishCreatorWorld(bp: RealmZeroBlueprint): Promise<RealmZeroBlueprint | null> {
    try {
      const res = await fetch('/api/creator-worlds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bp),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { world?: RealmZeroBlueprint };
      return data.world ?? null;
    } catch {
      return null;
    }
  }
}

interface AvatarRig {
  group: THREE.Group;
  model: THREE.Group;
  aura: THREE.Mesh;
  spikesGroup: THREE.Group;
  reviveRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  lastLabelKey: string;
  pulseTime: number;
}

function drawCallsignCanvas(
  canvas: HTMLCanvasElement,
  callsign: string,
  hp: number,
  infectionStage: InfectionStage,
  faction: 'vanguard' | 'syndicate',
  downed: boolean
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = downed ? 'rgba(6, 22, 34, 0.9)' : 'rgba(7, 13, 24, 0.84)';
  ctx.fillRect(6, 6, canvas.width - 12, canvas.height - 12);

  let borderColor = faction === 'syndicate' ? '#e8c454' : '#2de2ff';
  let textColor = '#eef6ff';
  let tag = callsign;

  if (downed) {
    borderColor = '#2de2ff';
    textColor = '#6cf0ff';
    tag = `${callsign} [DOWNED - REVIVE]`;
  } else if (infectionStage === 4) {
    borderColor = '#ff1e4d';
    textColor = '#ff5c82';
    tag = `${callsign} [SYMBIOTE S4]`;
  } else if (infectionStage === 3) {
    borderColor = '#ff2e5b';
    textColor = '#ff698e';
    tag = `${callsign} [SYMBIOTE S3]`;
  }

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 20px Chakra Petch, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(tag, canvas.width / 2, 34);

  // Compact HP bar
  const pct = Math.max(0, Math.min(1, hp / 100));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(22, 47, canvas.width - 44, 10);
  ctx.fillStyle = downed ? '#2de2ff' : infectionStage >= 3 ? '#ff2e5b' : '#32f59b';
  ctx.fillRect(22, 47, (canvas.width - 44) * pct, 10);
}

function createSymbioteSpikes(): THREE.Group {
  const spikes = new THREE.Group();
  const spikeGeo = new THREE.ConeGeometry(0.14, 0.85, 5);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xb80f2e,
    emissive: 0xff1e4d,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.2,
  });

  const placements: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
    { pos: [-0.45, 1.55, -0.22], rot: [-0.45, 0, 0.55] },
    { pos: [0.45, 1.55, -0.22], rot: [-0.45, 0, -0.55] },
    { pos: [-0.26, 1.85, -0.32], rot: [-0.7, 0, 0.25] },
    { pos: [0.26, 1.85, -0.32], rot: [-0.7, 0, -0.25] },
    { pos: [0, 2.02, -0.18], rot: [-0.4, 0, 0] },
  ];

  for (const cfg of placements) {
    const mesh = new THREE.Mesh(spikeGeo, spikeMat);
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    spikes.add(mesh);
  }
  spikes.visible = false;
  return spikes;
}

/** Renders live 3D interpolated avatars for all connected multiplayer squadmates/opponents. */
export class RemotePlayerManager {
  public readonly group = new THREE.Group();
  private assets: LoadedAssets;
  private rigs = new Map<string, AvatarRig>();

  constructor(assets: LoadedAssets) {
    this.assets = assets;
    this.group.name = 'RemotePlayersGroup';
  }

  private disposeRig(rig: AvatarRig): void {
    this.group.remove(rig.group);
    rig.labelTex.dispose();
    (rig.labelSprite.material as THREE.SpriteMaterial).dispose();
    rig.aura.geometry.dispose();
    (rig.aura.material as THREE.Material).dispose();
    rig.reviveRing.geometry.dispose();
    (rig.reviveRing.material as THREE.Material).dispose();
    const disposedGeo = new Set<THREE.BufferGeometry>();
    const disposedMat = new Set<THREE.Material>();
    rig.spikesGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeo.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeo.add(obj.geometry);
        }
        const mat = obj.material;
        if (mat instanceof THREE.Material && !disposedMat.has(mat)) {
          mat.dispose();
          disposedMat.add(mat);
        }
      }
    });
  }

  public clear(): void {
    for (const rig of this.rigs.values()) {
      this.disposeRig(rig);
    }
    this.rigs.clear();
  }

  public sync(dt: number, activeWorld: WorldId, remotes: RemotePlayerState[]): void {
    const activeIds = new Set<string>();

    for (const r of remotes) {
      if (r.world !== activeWorld) continue;
      activeIds.add(r.id);

      let rig = this.rigs.get(r.id);
      if (!rig) {
        const g = new THREE.Group();
        const model = cloneModel(this.assets.models.player);
        const pal = SUIT_COLORS[r.suitColor] ?? SUIT_COLORS.vanguard_cyan;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material = obj.material.clone();
            const em = obj.material.emissive;
            const hasGlow = (em.r + em.g + em.b) * obj.material.emissiveIntensity > 0.15;
            if (hasGlow) {
              obj.material.emissive.setHex(pal.emissive);
              obj.material.color.setHex(pal.emissive);
            } else {
              obj.material.color.setHex(pal.primary);
              obj.material.emissive.setHex(0x000000);
            }
          }
        });
        g.add(model);

        const aura = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.25, 1),
          new THREE.MeshBasicMaterial({
            color: 0xff2e5b,
            transparent: true,
            opacity: 0.28,
            wireframe: true,
            depthWrite: false,
          })
        );
        aura.position.y = 1.05;
        aura.visible = false;
        g.add(aura);

        const spikesGroup = createSymbioteSpikes();
        g.add(spikesGroup);

        const reviveRing = new THREE.Mesh(
          new THREE.RingGeometry(0.88, 1.24, 32),
          new THREE.MeshBasicMaterial({
            color: 0x2de2ff,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        reviveRing.rotation.x = -Math.PI / 2;
        reviveRing.position.y = 0.08;
        reviveRing.visible = false;
        g.add(reviveRing);

        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 72;
        const isDownedInit = r.downed === true;
        drawCallsignCanvas(canvas, r.callsign, r.hp, r.infectionStage, r.faction, isDownedInit);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sprite = new THREE.Sprite(spMat);
        sprite.position.set(0, 2.75, 0);
        sprite.scale.set(3.2, 0.76, 1);
        g.add(sprite);

        g.position.set(r.x, r.y, r.z);
        this.group.add(g);

        rig = {
          group: g,
          model,
          aura,
          spikesGroup,
          reviveRing,
          labelSprite: sprite,
          labelTex: tex,
          lastLabelKey: `${r.callsign}:${Math.round(r.hp)}:${r.infectionStage}:${isDownedInit ? 1 : 0}:${r.faction}`,
          pulseTime: 0,
        };
        this.rigs.set(r.id, rig);
      }

      rig.pulseTime += dt;

      // Smooth exponential interpolation for 60fps remote movement
      const alpha = 1 - Math.exp(-14 * dt);
      rig.group.position.x = THREE.MathUtils.lerp(rig.group.position.x, r.x, alpha);
      rig.group.position.y = THREE.MathUtils.lerp(rig.group.position.y, r.y, alpha);
      rig.group.position.z = THREE.MathUtils.lerp(rig.group.position.z, r.z, alpha);

      let diff = r.yaw - rig.model.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.model.rotation.y += diff * alpha;

      // Stage 4 Symbiote scale (1.22x) + crimson spikes/aura
      const isStage4 = r.infectionStage === 4;
      const targetScale = isStage4 ? 1.22 : 1.0;
      const nextScale = THREE.MathUtils.lerp(rig.model.scale.x, targetScale, alpha);
      rig.model.scale.setScalar(nextScale);

      // Downed tilted kneeling posture + pulsing cyan revive ring
      const isDowned = r.downed === true;
      const targetRotX = isDowned ? 0.62 : 0;
      const targetRotZ = isDowned ? 0.28 : 0;
      const targetModelY = isDowned ? -0.55 : 0;
      rig.model.rotation.x = THREE.MathUtils.lerp(rig.model.rotation.x, targetRotX, alpha);
      rig.model.rotation.z = THREE.MathUtils.lerp(rig.model.rotation.z, targetRotZ, alpha);
      rig.model.position.y = THREE.MathUtils.lerp(rig.model.position.y, targetModelY, alpha);

      rig.reviveRing.visible = isDowned;
      if (isDowned) {
        const pulse = Math.sin(rig.pulseTime * 5.2);
        rig.reviveRing.scale.setScalar(1.0 + pulse * 0.16);
        rig.reviveRing.rotation.z += dt * 1.4;
        (rig.reviveRing.material as THREE.MeshBasicMaterial).opacity = 0.58 + pulse * 0.3;
      }

      // Symbiote aura (Stage 3+) and Stage 4 creature spikes
      rig.aura.visible = r.infectionStage >= 3;
      if (rig.aura.visible) {
        rig.aura.rotation.y += dt * (isStage4 ? 3.0 : 2.2);
        const auraScale = isStage4 ? 1.26 + Math.sin(rig.pulseTime * 4.5) * 0.08 : 1.0;
        rig.aura.scale.setScalar(auraScale);
        (rig.aura.material as THREE.MeshBasicMaterial).opacity = isStage4 ? 0.44 : 0.28;
      }

      rig.spikesGroup.visible = isStage4;
      if (isStage4) {
        rig.spikesGroup.rotation.y = rig.model.rotation.y;
        rig.spikesGroup.position.y = rig.model.position.y;
        rig.spikesGroup.scale.setScalar(1.0 + Math.sin(rig.pulseTime * 5.0) * 0.05);
      }

      // Position nameplate cleanly above downed, standard, or Stage 4 avatars
      const targetLabelY = isDowned ? 2.15 : isStage4 ? 3.2 : 2.75;
      rig.labelSprite.position.y = THREE.MathUtils.lerp(rig.labelSprite.position.y, targetLabelY, alpha);

      const key = `${r.callsign}:${Math.round(r.hp)}:${r.infectionStage}:${isDowned ? 1 : 0}:${r.faction}`;
      if (key !== rig.lastLabelKey) {
        rig.lastLabelKey = key;
        drawCallsignCanvas(
          rig.labelTex.image as HTMLCanvasElement,
          r.callsign,
          r.hp,
          r.infectionStage,
          r.faction,
          isDowned
        );
        rig.labelTex.needsUpdate = true;
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeRig(rig);
        this.rigs.delete(id);
      }
    }
  }
}
