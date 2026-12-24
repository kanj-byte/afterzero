export type WorldId =
  | 'haven'
  | 'impact'
  | 'whiteout'
  | 'inferno'
  | 'drowning'
  | 'voidfall'
  | 'extinction'
  | 'warfront'
  | 'singularity'
  | 'realm_zero';

export type PlayableDimensionId =
  | 'impact'
  | 'whiteout'
  | 'inferno'
  | 'drowning'
  | 'voidfall'
  | 'extinction'
  | 'warfront'
  | 'singularity';

export type EvolutionPath = 'human' | 'fractured' | 'symbiote';

export type ScreenState = 'title' | 'playing' | 'paused' | 'gameover' | 'cutscene';

export type MissionPhase =
  | 'haven_explore'
  | 'impact_relays'
  | 'impact_boss'
  | 'impact_victory'
  | 'creator_build'
  | 'creator_play';

export type InfectionStage = 0 | 1 | 2 | 3 | 4;

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type MultiplayerMode =
  | 'story_coop'
  | 'survival_coop'
  | 'symbiote_infection'
  | 'fracture_arena'
  | 'boss_hunts'
  | 'faction_wars'
  | 'expeditions'
  | 'creator_worlds';

export type SuitColorId = 'vanguard_cyan' | 'solar_amber' | 'crimson_apex' | 'obsidian_gold' | 'emerald_warden';

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  sprint: string;
  interact: string;
  purge: string;
  attack: string;
}

export interface WorldMeta {
  id: WorldId;
  index: number;
  name: string;
  subtitle: string;
  catastrophe: string;
  description: string;
  status: 'hub' | 'playable' | 'upcoming' | 'creator';
  accent: string;
  bossName?: string;
  hazardLabel?: string;
  chapterTitle?: string;
}

export interface AbilityConfig {
  id: number;
  code: string;
  name: string;
  shortName: string;
  keyLabel: string;
  altKey?: string;
  icon: string;
  energyCost: number;
  cooldown: number;
  color: string;
  description: string;
}

export interface AbilityComboDef {
  id: string;
  name: string;
  triggerSlots: [number, number];
  bonusMultiplier: number;
  color: string;
  description: string;
}

export interface GameSettings {
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  fov: number;
  bloomEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  voiceOverEnabled: boolean;
  keyBindings: KeyBindings;
}

export interface PlayerCustomization {
  callsign: string;
  suitColor: SuitColorId;
  visorGlow: string;
}

export interface SaveData {
  schemaVersion: number;
  level: number;
  xp: number;
  fractureShards: number;
  highScore: number;
  evolutionPath: EvolutionPath;
  relaysStabilizedTotal: number;
  bossesDefeated: number;
  completedWorlds: PlayableDimensionId[];
  unlockedWorlds: WorldId[];
  abilityLevels: number[]; // length 8, values 1..3
  achievements: string[];
  storyChoices: Record<string, EvolutionPath>;
  customization: PlayerCustomization;
  settings: GameSettings;
}

export interface PhysicsDebris {
  id: number;
  mesh: import('three').Mesh;
  vel: import('three').Vector3;
  rotVel: import('three').Vector3;
  radius: number;
  mass: number;
  liftedTimer: number;
  thrownByPlayer: boolean;
}

export interface ArchitectBlock {
  mesh: import('three').Mesh;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  ttl: number;
}

export type RealmZeroPieceKind =
  | 'platform'
  | 'tower'
  | 'relay'
  | 'jumppad'
  | 'purifier'
  | 'spawner'
  | 'hazard'
  | 'crystal';

export interface RealmZeroPiece {
  id: string;
  kind: RealmZeroPieceKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

export interface RealmZeroBlueprint {
  id: string;
  name: string;
  author: string;
  biome: PlayableDimensionId;
  gravityScale: number;
  pieces: RealmZeroPiece[];
  createdAt: number;
}

export interface RemotePlayerState {
  id: string;
  callsign: string;
  suitColor: SuitColorId;
  faction: 'vanguard' | 'syndicate';
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  infection: number;
  infectionStage: InfectionStage;
  world: WorldId;
  kills: number;
  score: number;
  lastAbilitySlot?: number;
  lastAbilityTime?: number;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  mode: MultiplayerMode;
  world: WorldId;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface MultiplayerTransport {
  readonly mode: 'local_prototype' | 'websocket';
  isConnected(): boolean;
  getRoomCode(): string | null;
  getPlayerId(): string | null;
  getGameMode(): MultiplayerMode;
  getRemotePlayers(): RemotePlayerState[];
  broadcastPlayerState(
    pos: { x: number; y: number; z: number },
    yaw: number,
    hp: number,
    infection: number,
    world?: WorldId
  ): void;
  broadcastAbilityCast(abilityId: number, origin: { x: number; y: number; z: number }): void;
  broadcastCombatHit?(targetId: string, damage: number, infectionTransfer: number): void;
  broadcastObjectiveProgress?(relaysStabilized: number, bossHp: number, bossMaxHp: number): void;
}

export interface GameHandle {
  state: {
    screen: ScreenState;
    world: WorldId;
    missionPhase: MissionPhase;
    score: number;
    lives: number;
    hp: number;
    maxHp: number;
    stamina: number;
    energy: number;
    infection: number;
    infectionStage: InfectionStage;
    envMeter: number;
    envLabel: string;
    relaysStabilized: number;
    relaysTotal: number;
    bossActive: boolean;
    bossName: string;
    bossHp: number;
    bossMaxHp: number;
    enemiesAlive: number;
    multiplayerConnected: boolean;
    multiplayerRoom: string | null;
    remotePlayersCount: number;
    lastCombo: string | null;
    player: { x: number; y: number; z: number; yaw: number };
    [key: string]: unknown;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  deployToWorld(world: WorldId): void;
  warpToObjective(): void;
  castAbility(slot: number): boolean;
  openRealmZero(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
