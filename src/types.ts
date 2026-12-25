export type WorldId =
  | 'haven'
  | 'multiverse_hub'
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
  | 'prologue_training'
  | 'prologue_breach'
  | 'prologue_evidence'
  | 'haven_explore'
  | 'chapter_arrival'
  | 'chapter_explore'
  | 'impact_boss'
  | 'chorus_boss'
  | 'chapter_gateway'
  | 'world_collapse'
  | 'impact_victory'
  | 'creator_build'
  | 'creator_play';

export type DifficultyLevel = 'story' | 'normal' | 'hard' | 'nightmare';
export type SubtitleSize = 'small' | 'medium' | 'large';

export interface DifficultyModifiers {
  id: DifficultyLevel;
  label: string;
  /** Diegetic Vanguard designation shown instead of an abstract "easy/hard" label. */
  protocolCode: string;
  protocolName: string;
  threatLabel: string;
  summary: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemyAggression: number;
  maxSimultaneousAttackers: number;
  recoveryMult: number;
  envDrainMult: number;
  infectionRateMult: number;
  /** Multiplier on enemy/boss attack wind-up = the visible telegraph window before a hit lands. */
  telegraphMult: number;
}

export type CampaignStep = 'arrival' | 'relays' | 'boss' | 'gateway' | 'complete';

export type VisualContextMode = 'exploration' | 'combat' | 'ability' | 'symbiote' | 'cinematic';

export type InfectionStage = 0 | 1 | 2 | 3 | 4;

export type WeaponId = 'rift_carbine' | 'plasma_scatter' | 'rail_lance';

export type ArmorTierId = 'recon_jacket' | 'vanguard_plate' | 'aegis_harness';
export type FightingStyleId = 'balanced' | 'phantom' | 'juggernaut';
export type HomeThemeId = 'haven_steel' | 'warm_timber' | 'helix_clean';
export type HairStyleId = 'short_swept' | 'bob' | 'buzz' | 'braid_bun';
export type WeatherStateId = 'clear' | 'overcast' | 'storm' | 'squall';
export type RealmZeroTerrainStyle = 'flat' | 'hills' | 'canyon' | 'archipelago';
export type RealmZeroPrivacy = 'public' | 'friends' | 'private';
export type SkillBranchId = 'combat' | 'fracture' | 'survival';
export type SkillNodeId =
  | 'combat_precision'
  | 'combat_parry_master'
  | 'combat_breaker'
  | 'combat_apex_strike'
  | 'flight_thrusters'
  | 'fracture_conduit'
  | 'flight_hover_fire'
  | 'fracture_singularity'
  | 'surv_vitality'
  | 'surv_scavenger'
  | 'surv_stealth'
  | 'surv_undying';

export type SymbioteMutationId =
  | 'chitin_plate'
  | 'parasitic_siphon'
  | 'tendril_reach'
  | 'mental_anchor'
  | 'contagion_vector'
  | 'apex_sovereign';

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
  dodge: string;
  block: string;
  ranged: string;
  interact: string;
  purge: string;
  attack: string;
  suppress: string;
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
  dialogueVolume: number;
  mouseSensitivity: number;
  fov: number;
  bloomEnabled: boolean;
  motionBlurEnabled: boolean;
  screenShakeScale: number;
  brightness: number;
  graphicsQuality: GraphicsQuality;
  difficulty: DifficultyLevel;
  subtitlesEnabled: boolean;
  subtitleSize: SubtitleSize;
  voiceOverEnabled: boolean;
  keyBindings: KeyBindings;
}

export interface PlayerCustomization {
  callsign: string;
  suitColor: SuitColorId;
  visorGlow: string;
  hairStyle?: HairStyleId;
  armorTier?: ArmorTierId;
  fightingStyle?: FightingStyleId;
  homeTheme?: HomeThemeId;
}

export interface SaveData {
  schemaVersion: number;
  level: number;
  xp: number;
  fractureShards: number;
  salvageScrap: number;
  bioSamples: number;
  biomass: number;
  cureSerums: number;
  suppressorCharges: number;
  medInjectors: number;
  highScore: number;
  evolutionPath: EvolutionPath;
  relaysStabilizedTotal: number;
  bossesDefeated: number;
  prologueCompleted: boolean;
  /** Sequential campaign chapter: 0 = Prologue, 1..8 = Dimensions 1..8, 9 = Complete */
  campaignChapter: number;
  campaignStep: CampaignStep;
  activeCampaignWorld: WorldId;
  seenGuidedTips: string[];
  completedWorlds: PlayableDimensionId[];
  unlockedWorlds: WorldId[];
  abilityLevels: number[]; // length 8, values 1..3
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponRanks: Record<WeaponId, number>;
  unlockedArmorTiers: ArmorTierId[];
  skillPoints: number;
  unlockedSkills: SkillNodeId[];
  defeatedWorldBosses: string[];
  symbioteMutations: SymbioteMutationId[];
  discoveredLore: string[];
  discoveredRegions: string[];
  completedQuests: string[];
  questStepProgress: Record<string, number>;
  factionStanding: Record<string, number>;
  factionAlliances: Record<string, string>;
  unlockedTrophies: string[];
  worldTimeHours: number;
  completedSideMissions: string[];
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
  /** Optional sloped ramp support: linear height interpolation along X or Z axis. */
  slopeAxis?: 'x' | 'z';
  slopeStartY?: number;
  slopeEndY?: number;
}

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY: number;
}

export type RealmZeroPieceKind =
  | 'platform'
  | 'tower'
  | 'relay'
  | 'jumppad'
  | 'purifier'
  | 'spawner'
  | 'hazard'
  | 'crystal'
  | 'shelter'
  | 'wall'
  | 'road'
  | 'bridge'
  | 'lamp'
  | 'tree'
  | 'story_npc'
  | 'boss_core';

export interface RealmZeroPiece {
  id: string;
  kind: RealmZeroPieceKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  label?: string;
}

export interface RealmZeroStoryConfig {
  title: string;
  briefing: string;
  npcName: string;
  npcDialogue: string[];
  objectiveKind: 'relays' | 'boss' | 'survive_and_talk';
  terrainStyle: RealmZeroTerrainStyle;
  timeOfDay: 'dawn' | 'day' | 'dusk' | 'night' | 'cycle';
  weather: WeatherStateId;
  privacy: RealmZeroPrivacy;
}

export interface RealmZeroBlueprint {
  id: string;
  name: string;
  author: string;
  biome: PlayableDimensionId;
  gravityScale: number;
  pieces: RealmZeroPiece[];
  story?: RealmZeroStoryConfig;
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
  deaths?: number;
  score: number;
  downed?: boolean;
  dodging?: boolean;
  blocking?: boolean;
  ready?: boolean;
  lastAbilitySlot?: number;
  lastAbilityTime?: number;
}

export interface NetworkEnemySnapshot {
  id: number;
  kind: string;
  variant?: string;
  bossName?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  staggered?: boolean;
  phase2?: boolean;
}

export interface MultiplayerMatchState {
  mode: MultiplayerMode;
  status: 'lobby' | 'active' | 'ended';
  wave: number;
  round: number;
  timeRemainingSec: number;
  vanguardScore: number;
  syndicateScore: number;
  survivorsAlive: number;
  infectedCount: number;
  winnerText?: string;
  cureCratePos?: { x: number; z: number } | null;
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
    player: { x: number; y: number; z: number; yaw: number; camYaw: number };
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
