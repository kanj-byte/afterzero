export type WorldId =
  | 'haven'
  | 'impact'
  | 'whiteout'
  | 'inferno'
  | 'drowning'
  | 'voidfall'
  | 'extinction'
  | 'warfront'
  | 'singularity';

export type EvolutionPath = 'human' | 'fractured' | 'symbiote';

export type ScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type MissionPhase =
  | 'haven_explore'
  | 'impact_relays'
  | 'impact_boss'
  | 'impact_victory';

export type InfectionStage = 0 | 1 | 2 | 3 | 4;

export interface WorldMeta {
  id: WorldId;
  index: number;
  name: string;
  subtitle: string;
  catastrophe: string;
  description: string;
  status: 'hub' | 'playable' | 'upcoming';
  accent: string;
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

export interface GameSettings {
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  fov: number;
  bloomEnabled: boolean;
}

export interface SaveData {
  schemaVersion: number;
  level: number;
  xp: number;
  highScore: number;
  evolutionPath: EvolutionPath;
  relaysStabilizedTotal: number;
  bossesDefeated: number;
  unlockedWorlds: WorldId[];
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

/**
 * Modular networking interface prepared for future online co-op / multiplayer expansion.
 * Currently runs locally without claiming live external servers.
 */
export interface MultiplayerTransport {
  readonly mode: 'local_prototype';
  isConnected(): boolean;
  broadcastPlayerState(pos: { x: number; y: number; z: number }, yaw: number, hp: number, infection: number): void;
  broadcastAbilityCast(abilityId: number, origin: { x: number; y: number; z: number }): void;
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
    relaysStabilized: number;
    relaysTotal: number;
    bossActive: boolean;
    bossHp: number;
    bossMaxHp: number;
    enemiesAlive: number;
    player: { x: number; y: number; z: number; yaw: number };
    [key: string]: unknown;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  deployToWorld(world: 'haven' | 'impact'): void;
  warpToObjective(): void;
  castAbility(slot: number): boolean;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
