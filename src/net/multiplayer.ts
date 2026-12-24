import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { SUIT_COLORS } from '../core/data.js';
import type {
  InfectionStage,
  MultiplayerMode,
  MultiplayerTransport,
  RealmZeroBlueprint,
  RemotePlayerState,
  RoomSummary,
  SuitColorId,
  WorldId,
} from '../types.js';

export interface MultiplayerEvents {
  onConnectedChange?: (connected: boolean) => void;
  onRoomJoined?: (room: {
    code: string;
    mode: MultiplayerMode;
    world: WorldId;
    hostName: string;
    relaysStabilized: number;
  }, self: RemotePlayerState) => void;
  onRoomLeft?: () => void;
  onPlayerListChanged?: (players: RemotePlayerState[]) => void;
  onRemoteAbility?: (playerId: string, callsign: string, abilityId: number, pos: { x: number; y: number; z: number }) => void;
  onLocalDamaged?: (fromCallsign: string, damage: number, newHp: number) => void;
  onLocalInfected?: (fromCallsign: string, delta: number, newInfection: number, newStage: InfectionStage) => void;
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
  private roomCode: string | null = null;
  private gameMode: MultiplayerMode = 'story_coop';
  private remotePlayers = new Map<string, RemotePlayerState>();
  private lastBroadcastAt = 0;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pendingAction: (() => void) | null = null;
  private lastJoinParams: { code: string; callsign: string; suitColor: SuitColorId } | null = null;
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

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getGameMode(): MultiplayerMode {
    return this.gameMode;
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
          // Auto-rejoin previous room after transient drop
          this.send({ type: 'room:join', ...this.lastJoinParams });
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
          hostName: string;
          relaysStabilized: number;
        };
        const self = msg.self as RemotePlayerState;
        const players = (msg.players as RemotePlayerState[]) ?? [];
        this.roomCode = room.code;
        this.gameMode = room.mode;
        this.playerId = self.id;
        this.lastJoinParams = {
          code: room.code,
          callsign: self.callsign,
          suitColor: self.suitColor,
        };
        this.remotePlayers.clear();
        for (const p of players) {
          if (p.id !== this.playerId) this.remotePlayers.set(p.id, p);
        }
        this.cb.onRoomJoined?.(room, self);
        this.cb.onPlayerListChanged?.(this.getRemotePlayers());
        break;
      }

      case 'room:left':
        this.roomCode = null;
        this.lastJoinParams = null;
        this.remotePlayers.clear();
        this.cb.onRoomLeft?.();
        this.cb.onPlayerListChanged?.([]);
        break;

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
          this.cb.onRemoteAbility?.(
            pid,
            String(msg.callsign ?? 'Vanguard'),
            Number(msg.abilityId ?? 1),
            { x: Number(msg.x ?? 0), y: Number(msg.y ?? 0), z: Number(msg.z ?? 0) }
          );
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

  public joinRoom(params: { code: string; callsign: string; suitColor: SuitColorId }): void {
    this.ensureSocket(() => {
      this.send({ type: 'room:join', ...params });
    });
  }

  public leaveRoom(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.lastJoinParams = null;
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
    shieldActive = false
  ): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    if (now - this.lastBroadcastAt < 65) return; // ~15Hz network sync
    this.lastBroadcastAt = now;
    this.send({
      type: 'player:state',
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100,
      hp: Math.round(hp),
      infection: Math.round(infection),
      world,
      shieldActive,
    });
  }

  public broadcastAbilityCast(abilityId: number, origin: { x: number; y: number; z: number }): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'player:ability',
      abilityId,
      x: origin.x,
      y: origin.y,
      z: origin.z,
    });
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
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  lastLabelKey: string;
}

function drawCallsignCanvas(
  canvas: HTMLCanvasElement,
  callsign: string,
  hp: number,
  infectionStage: InfectionStage,
  faction: 'vanguard' | 'syndicate'
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(7, 13, 24, 0.84)';
  ctx.fillRect(6, 6, canvas.width - 12, canvas.height - 12);
  ctx.strokeStyle = infectionStage >= 3 ? '#ff2e5b' : faction === 'syndicate' ? '#e8c454' : '#2de2ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

  ctx.fillStyle = infectionStage >= 3 ? '#ff698e' : '#eef6ff';
  ctx.font = 'bold 22px Chakra Petch, sans-serif';
  ctx.textAlign = 'center';
  const tag = infectionStage >= 3 ? `${callsign} [SYMBIOTE S${infectionStage}]` : callsign;
  ctx.fillText(tag, canvas.width / 2, 34);

  // Compact HP bar
  const pct = Math.max(0, Math.min(1, hp / 100));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(22, 46, canvas.width - 44, 10);
  ctx.fillStyle = infectionStage >= 3 ? '#ff2e5b' : '#32f59b';
  ctx.fillRect(22, 46, (canvas.width - 44) * pct, 10);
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

  public clear(): void {
    for (const rig of this.rigs.values()) {
      this.group.remove(rig.group);
      rig.labelTex.dispose();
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

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 68;
        drawCallsignCanvas(canvas, r.callsign, r.hp, r.infectionStage, r.faction);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sprite = new THREE.Sprite(spMat);
        sprite.position.set(0, 2.75, 0);
        sprite.scale.set(2.8, 0.75, 1);
        g.add(sprite);

        g.position.set(r.x, r.y, r.z);
        this.group.add(g);

        rig = {
          group: g,
          model,
          aura,
          labelSprite: sprite,
          labelTex: tex,
          lastLabelKey: `${r.callsign}:${Math.round(r.hp)}:${r.infectionStage}`,
        };
        this.rigs.set(r.id, rig);
      }

      // Smooth exponential interpolation for 60fps remote movement
      const alpha = 1 - Math.exp(-14 * dt);
      rig.group.position.x = THREE.MathUtils.lerp(rig.group.position.x, r.x, alpha);
      rig.group.position.y = THREE.MathUtils.lerp(rig.group.position.y, r.y, alpha);
      rig.group.position.z = THREE.MathUtils.lerp(rig.group.position.z, r.z, alpha);

      let diff = r.yaw - rig.model.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.model.rotation.y += diff * alpha;

      rig.aura.visible = r.infectionStage >= 3;
      if (rig.aura.visible) {
        rig.aura.rotation.y += dt * 2.2;
      }

      const key = `${r.callsign}:${Math.round(r.hp)}:${r.infectionStage}`;
      if (key !== rig.lastLabelKey) {
        rig.lastLabelKey = key;
        drawCallsignCanvas(
          rig.labelTex.image as HTMLCanvasElement,
          r.callsign,
          r.hp,
          r.infectionStage,
          r.faction
        );
        rig.labelTex.needsUpdate = true;
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(rig.group);
        rig.labelTex.dispose();
        this.rigs.delete(id);
      }
    }
  }
}
