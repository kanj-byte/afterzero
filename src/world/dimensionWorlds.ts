import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import {
  createBiomeTerrainMaterial,
  createVolumetricLightMaterial,
  type ArchitecturalMaterials,
  type SkyAtmosphereConfig,
} from '../core/pbrMaterials.js';
import {
  createMoltenLavaMaterial,
  createPlanarWaterReflector,
  createRealisticFireCluster,
  createVolumetricFogLayer,
  enhancePbrMaterial,
  type PlanarWaterHandle,
  type RealisticFireHandle,
} from '../core/advancedShaders.js';
import { buildSculptedTerrainMesh, sampleWorldTerrainHeight } from './terrain.js';
import { buildHumanRig, type HumanRigHandles } from '../entities/humanRig.js';
import { CHAPTER_PLANS, type FieldNpcStoryDef } from '../story/campaignDirector.js';
import {
  OPEN_WORLD_REGIONS,
  WORLD_ZIPLINES,
  type OpenWorldRegionDef,
  type ZiplineRouteDef,
} from './openWorldData.js';
import { OPTIONAL_WORLD_BOSSES, type OptionalWorldBossDef } from '../systems/rpgSystem.js';
import type { ArchitectBlock, PhysicsDebris, PlayableDimensionId } from '../types.js';
import type { ObstacleCylinder } from './havenWorld.js';
import type { ActiveMeteor, FractureRelayNode, ShockwaveRing } from './impactWorld.js';

export interface WorldAtmosphereConfig {
  skyZenith: string;
  skyHorizon: string;
  skyGround: string;
  sky: SkyAtmosphereConfig;
  fogColor: string;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  weather: 'none' | 'snow' | 'embers' | 'bubbles' | 'cosmic' | 'spores' | 'data';
  gravityScale: number;
  hazardKind:
    | 'meteors'
    | 'blizzard'
    | 'volcano'
    | 'oxygen'
    | 'void_rifts'
    | 'spores'
    | 'artillery'
    | 'lasers';
  envLabel: string;
  bossName: string;
  bossTint: number;
  bossScale: number;
  accentHex: number;
}

export interface JumpPadNode {
  pos: THREE.Vector3;
  radius: number;
  boostY: number;
}

export interface LaserSweepHazard {
  pivot: THREE.Group;
  length: number;
  speed: number;
  angle: number;
}

export interface WorldLoreTerminal {
  loreIndex: number;
  pos: THREE.Vector3;
  group: THREE.Group;
  crystal: THREE.Mesh;
  discovered: boolean;
}

export interface WorldSalvageCache {
  id: number;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
  isBio: boolean;
}

export interface WorldPurgeNode {
  id: number;
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  hp: number;
  purged: boolean;
}

export interface WorldDestructibleCrate {
  id: number;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  hp: number;
  broken: boolean;
  rewardKind: 'med' | 'energy' | 'scrap';
}

export interface OpenWorldRegionRuntime {
  def: OpenWorldRegionDef;
  pos: THREE.Vector3;
  detailGroup: THREE.Group;
  sitePos: THREE.Vector3 | null;
  siteActivated: boolean;
  siteBeaconMat?: THREE.MeshStandardMaterial;
  npcPos: THREE.Vector3 | null;
  npcGroup: THREE.Group | null;
  npcRig: HumanRigHandles | null;
  npcHomePos: THREE.Vector3 | null;
  npcPatrolAngle: number;
  lanternLights: THREE.PointLight[];
  lanternMats: THREE.MeshStandardMaterial[];
}

export interface ZiplineRuntime {
  def: ZiplineRouteDef;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
}

export interface DimensionWorldContext {
  worldId: PlayableDimensionId;
  atmosphere: WorldAtmosphereConfig;
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  platforms: ArchitectBlock[];
  debris: PhysicsDebris[];
  relays: FractureRelayNode[];
  purifiers: THREE.Vector3[];
  jumpPads: JumpPadNode[];
  meteors: ActiveMeteor[];
  shockwaves: ShockwaveRing[];
  lasers: LaserSweepHazard[];
  loreTerminals: WorldLoreTerminal[];
  salvageCaches: WorldSalvageCache[];
  purgeNodes: WorldPurgeNode[];
  destructibles: WorldDestructibleCrate[];
  regions: OpenWorldRegionRuntime[];
  ziplines: ZiplineRuntime[];
  worldBossDef: OptionalWorldBossDef;
  worldBossPos: THREE.Vector3;
  worldBossSummoned: boolean;
  storyBeaconPos: THREE.Vector3;
  storyBeaconInspected: boolean;
  fieldNpc: FieldNpcStoryDef;
  fieldNpcPos: THREE.Vector3;
  fieldNpcTalked: boolean;
  fieldNpcVisible: boolean;
  extractionPos: THREE.Vector3;
  extractionActive: boolean;
  cureCratePos: THREE.Vector3 | null;
  arenaHalfSize: number;
  craterCenter: THREE.Vector3;
  spawnPos: THREE.Vector3;
  getGroundY(x: number, z: number): number;
  setStoryBeaconInspected(done: boolean): void;
  setFieldNpcTalked(done: boolean): void;
  setFieldNpcVisible(visible: boolean): void;
  setRegionSiteActivated(regionId: string, done: boolean): void;
  setWorldBossSummoned(done: boolean): void;
  setEncounterMarker(pos: THREE.Vector3 | null): void;
  updateStreamingAndLife(dt: number, elapsed: number, playerPos: THREE.Vector3, nightFactor: number): void;
  setExtractionActive(active: boolean, accentHex?: number): void;
  setCureCratePos(pos: { x: number; z: number } | null): void;
  setReflectionsEnabled(enabled: boolean): void;
  spawnMeteor(target: THREE.Vector3, radius?: number): void;
  spawnShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration?: number): void;
  update(
    dt: number,
    elapsed: number,
    timeSlowPos: THREE.Vector3 | null,
    onMeteorImpact: (pos: THREE.Vector3, radius: number) => void
  ): void;
  dispose(): void;
}

export const DIMENSION_ATMOSPHERES: Record<PlayableDimensionId, WorldAtmosphereConfig> = {
  impact: {
    skyZenith: '#1c1820',
    skyHorizon: '#8a5036',
    skyGround: '#1a1412',
    sky: {
      zenith: '#1c1820',
      horizon: '#8a5036',
      ground: '#1a1412',
      sunDir: [0.55, 0.24, -0.79],
      sunColor: '#ffbe82',
      sunIntensity: 1.05,
      cloudColor: '#8f6c5a',
      cloudDensity: 0.62,
      starIntensity: 0.08,
      riftColor: '#ff7a3a',
      riftIntensity: 0.34,
    },
    fogColor: '#4c3228',
    fogDensity: 0.0072,
    hemiSky: 0xdca88e,
    hemiGround: 0x2d2422,
    hemiIntensity: 1.15,
    sunColor: 0xffcfa0,
    sunIntensity: 2.55,
    rimColor: 0xd96b38,
    weather: 'embers',
    gravityScale: 1.0,
    hazardKind: 'meteors',
    envLabel: 'SUIT INTEGRITY',
    bossName: 'COLOSSAL SYMBIOTE BEHEMOTH',
    bossTint: 0xe62e54,
    bossScale: 1.0,
    accentHex: 0xff8a2b,
  },
  whiteout: {
    skyZenith: '#203c58',
    skyHorizon: '#a8cbe0',
    skyGround: '#32485c',
    sky: {
      zenith: '#203c58',
      horizon: '#a8cbe0',
      ground: '#32485c',
      sunDir: [-0.4, 0.28, -0.87],
      sunColor: '#f2f7ff',
      sunIntensity: 0.85,
      cloudColor: '#d2e2ee',
      cloudDensity: 0.68,
      starIntensity: 0.05,
      riftColor: '#66d6ff',
      riftIntensity: 0.32,
    },
    fogColor: '#8cb3cc',
    fogDensity: 0.0095,
    hemiSky: 0xd6ecfa,
    hemiGround: 0x455c72,
    hemiIntensity: 1.38,
    sunColor: 0xedf6ff,
    sunIntensity: 2.25,
    rimColor: 0x62b8e0,
    weather: 'snow',
    gravityScale: 1.0,
    hazardKind: 'blizzard',
    envLabel: 'THERMAL CORE',
    bossName: 'CRYO-LEVIATHAN WARDEN',
    bossTint: 0x6ce5ff,
    bossScale: 1.08,
    accentHex: 0x7cd8ff,
  },
  inferno: {
    skyZenith: '#1a0e0c',
    skyHorizon: '#8f3618',
    skyGround: '#1a0a06',
    sky: {
      zenith: '#1a0e0c',
      horizon: '#8f3618',
      ground: '#1a0a06',
      sunDir: [0.3, 0.18, -0.93],
      sunColor: '#ff7e38',
      sunIntensity: 0.9,
      cloudColor: '#5c2d20',
      cloudDensity: 0.72,
      starIntensity: 0.02,
      riftColor: '#ff4818',
      riftIntensity: 0.4,
    },
    fogColor: '#4c2014',
    fogDensity: 0.0085,
    hemiSky: 0xde8258,
    hemiGround: 0x33140e,
    hemiIntensity: 1.15,
    sunColor: 0xffa062,
    sunIntensity: 2.65,
    rimColor: 0xff4418,
    weather: 'embers',
    gravityScale: 1.0,
    hazardKind: 'volcano',
    envLabel: 'HEAT SHIELD',
    bossName: 'PYROCLAST TITAN',
    bossTint: 0xff5a18,
    bossScale: 1.15,
    accentHex: 0xff4824,
  },
  drowning: {
    skyZenith: '#072238',
    skyHorizon: '#1c637e',
    skyGround: '#051521',
    sky: {
      zenith: '#072238',
      horizon: '#1c637e',
      ground: '#051521',
      sunDir: [0.15, 0.88, -0.45],
      sunColor: '#88f0ff',
      sunIntensity: 1.1,
      cloudColor: '#2a7b96',
      cloudDensity: 0.42,
      starIntensity: 0.0,
      riftColor: '#36e0d2',
      riftIntensity: 0.25,
    },
    fogColor: '#134962',
    fogDensity: 0.0102,
    hemiSky: 0x6ecbe0,
    hemiGround: 0x102c3d,
    hemiIntensity: 1.25,
    sunColor: 0x8be9ff,
    sunIntensity: 2.1,
    rimColor: 0x26d8c4,
    weather: 'bubbles',
    gravityScale: 0.62,
    hazardKind: 'oxygen',
    envLabel: 'OXYGEN RESERVE',
    bossName: 'ABYSSAL TRENCH KRAKEN',
    bossTint: 0x26c6ff,
    bossScale: 1.18,
    accentHex: 0x26a8ff,
  },
  voidfall: {
    skyZenith: '#090718',
    skyHorizon: '#311d58',
    skyGround: '#070512',
    sky: {
      zenith: '#090718',
      horizon: '#311d58',
      ground: '#070512',
      sunDir: [-0.35, 0.52, -0.78],
      sunColor: '#d4b8ff',
      sunIntensity: 0.72,
      cloudColor: '#3a2264',
      cloudDensity: 0.16,
      starIntensity: 0.92,
      riftColor: '#b64cff',
      riftIntensity: 0.58,
    },
    fogColor: '#21153e',
    fogDensity: 0.0068,
    hemiSky: 0xa886e0,
    hemiGround: 0x1a1230,
    hemiIntensity: 1.2,
    sunColor: 0xe2d0ff,
    sunIntensity: 2.25,
    rimColor: 0xa04cff,
    weather: 'cosmic',
    gravityScale: 0.56,
    hazardKind: 'void_rifts',
    envLabel: 'REALITY ANCHOR',
    bossName: 'NULL ARCHITECT SOVEREIGN',
    bossTint: 0xb64cff,
    bossScale: 1.12,
    accentHex: 0xb64cff,
  },
  extinction: {
    skyZenith: '#10241b',
    skyHorizon: '#3c6e50',
    skyGround: '#0e1a13',
    sky: {
      zenith: '#10241b',
      horizon: '#3c6e50',
      ground: '#0e1a13',
      sunDir: [0.42, 0.48, -0.77],
      sunColor: '#e4f7b8',
      sunIntensity: 0.95,
      cloudColor: '#699476',
      cloudDensity: 0.52,
      starIntensity: 0.06,
      riftColor: '#32f59b',
      riftIntensity: 0.28,
    },
    fogColor: '#224534',
    fogDensity: 0.0082,
    hemiSky: 0x9ce2b4,
    hemiGround: 0x1f3022,
    hemiIntensity: 1.28,
    sunColor: 0xd8f5c8,
    sunIntensity: 2.35,
    rimColor: 0x36d688,
    weather: 'spores',
    gravityScale: 1.0,
    hazardKind: 'spores',
    envLabel: 'BIO-FILTER',
    bossName: 'HIVE MATRIARCH APEX',
    bossTint: 0x32f59b,
    bossScale: 1.16,
    accentHex: 0x32f59b,
  },
  warfront: {
    skyZenith: '#1e2126',
    skyHorizon: '#6e6450',
    skyGround: '#1a1814',
    sky: {
      zenith: '#1e2126',
      horizon: '#6e6450',
      ground: '#1a1814',
      sunDir: [-0.52, 0.25, -0.82],
      sunColor: '#ffdca8',
      sunIntensity: 0.8,
      cloudColor: '#6b6458',
      cloudDensity: 0.72,
      starIntensity: 0.04,
      riftColor: '#d4ae48',
      riftIntensity: 0.16,
    },
    fogColor: '#4a453b',
    fogDensity: 0.008,
    hemiSky: 0xcfc4ac,
    hemiGround: 0x2c2821,
    hemiIntensity: 1.2,
    sunColor: 0xffe0b2,
    sunIntensity: 2.4,
    rimColor: 0xd8b24c,
    weather: 'embers',
    gravityScale: 1.0,
    hazardKind: 'artillery',
    envLabel: 'ARMOR PLATING',
    bossName: 'IRONCLAD SIEGE WALKER',
    bossTint: 0xe8c454,
    bossScale: 1.14,
    accentHex: 0xe8c454,
  },
  singularity: {
    skyZenith: '#0a0b16',
    skyHorizon: '#24193a',
    skyGround: '#080912',
    sky: {
      zenith: '#0a0b16',
      horizon: '#24193a',
      ground: '#080912',
      sunDir: [0.0, 0.32, -0.95],
      sunColor: '#c2d8ff',
      sunIntensity: 0.65,
      cloudColor: '#282042',
      cloudDensity: 0.18,
      starIntensity: 0.85,
      riftColor: '#ff3b7d',
      riftIntensity: 0.45,
    },
    fogColor: '#161329',
    fogDensity: 0.007,
    hemiSky: 0x8ea4dc,
    hemiGround: 0x1a152b,
    hemiIntensity: 1.22,
    sunColor: 0xd0e2ff,
    sunIntensity: 2.35,
    rimColor: 0xe03b72,
    weather: 'data',
    gravityScale: 0.88,
    hazardKind: 'lasers',
    envLabel: 'NEURAL SYNC',
    bossName: 'OMEGA-ZERO CORE',
    bossTint: 0xff3b7d,
    bossScale: 1.25,
    accentHex: 0xff3b7d,
  },
};

export function createDimensionWorld(
  worldId: PlayableDimensionId,
  assets: LoadedAssets,
  mats?: ArchitecturalMaterials
): DimensionWorldContext {
  const atmosphere = DIMENSION_ATMOSPHERES[worldId];
  const group = new THREE.Group();
  group.name = `World_${worldId}`;

  const obstacles: ObstacleCylinder[] = [];
  const platforms: ArchitectBlock[] = [];
  const debris: PhysicsDebris[] = [];
  const relays: FractureRelayNode[] = [];
  const purifiers: THREE.Vector3[] = [];
  const jumpPads: JumpPadNode[] = [];
  const meteors: ActiveMeteor[] = [];
  const shockwaves: ShockwaveRing[] = [];
  const lasers: LaserSweepHazard[] = [];
  const loreTerminals: WorldLoreTerminal[] = [];
  const salvageCaches: WorldSalvageCache[] = [];
  const purgeNodes: WorldPurgeNode[] = [];
  const destructibles: WorldDestructibleCrate[] = [];
  const volMaterials: THREE.ShaderMaterial[] = [];
  const planarReflectors: PlanarWaterHandle[] = [];
  const fireClusters: RealisticFireHandle[] = [];
  const lavaMaterials: THREE.ShaderMaterial[] = [];
  const floatingMonoliths: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];

  const getGroundY = (x: number, z: number): number => sampleWorldTerrainHeight(worldId, x, z);

  const arenaHalfSize = 152;
  const craterCenter = new THREE.Vector3(0, getGroundY(0, 0), 0);
  const spawnPos = new THREE.Vector3(0, getGroundY(0, 44), 44);
  const storyBeaconPos = new THREE.Vector3(0, getGroundY(0, 26), 26);
  let storyBeaconInspected = false;
  const extractionPos = new THREE.Vector3(0, getGroundY(0, -54), -54);
  let extractionActive = false;
  let cureCratePos: THREE.Vector3 | null = null;
  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. REAL 3D SCULPTED HEIGHTFIELD TERRAIN WITH PROCEDURAL PBR NORMAL/ROUGHNESS MAPS
  // =========================================================================
  const biomeTerrain = createBiomeTerrainMaterial(worldId, assets);
  disposables.push(...biomeTerrain.disposables);
  const sculpted = buildSculptedTerrainMesh(worldId, biomeTerrain.material);
  group.add(sculpted.mesh);
  disposables.push(sculpted.geometry);

  // Fallback architectural materials when called without shared library
  const concreteMat =
    mats?.weatheredConcrete ??
    new THREE.MeshStandardMaterial({ color: 0x62666c, roughness: 0.88, metalness: 0.08 });
  const steelMat =
    mats?.structuralSteel ??
    new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.72 });
  const gunmetalMat =
    mats?.brushedGunmetal ??
    new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.4, metalness: 0.78 });
  const facadeMat =
    mats?.facadePbr ??
    new THREE.MeshStandardMaterial({ map: assets.textures.buildingFacade, roughness: 0.7, metalness: 0.35 });
  const hazardMat =
    mats?.hazardStripe ??
    new THREE.MeshStandardMaterial({ color: 0xc49624, roughness: 0.65, metalness: 0.2 });
  const glassMat =
    mats?.architectGlass ??
    new THREE.MeshStandardMaterial({ color: 0x7cb4cc, roughness: 0.12, transparent: true, opacity: 0.34 });
  if (!mats) disposables.push(concreteMat, steelMat, gunmetalMat, facadeMat, hazardMat, glassMat);

  // Restrained, grounded emissive accent (no blinding neon!)
  const trimMat = new THREE.MeshStandardMaterial({
    color: atmosphere.accentHex,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 0.42,
    roughness: 0.36,
    metalness: 0.4,
  });
  disposables.push(trimMat);

  // =========================================================================
  // 2. CENTRAL BOSS ARENA FOCUS — GROUNDED PER-WORLD ARCHITECTURE
  // =========================================================================
  const centerY = getGroundY(0, 0);
  const centerRim = new THREE.Mesh(new THREE.TorusGeometry(10.6, 1.15, 10, 36), concreteMat);
  centerRim.rotation.x = Math.PI / 2;
  centerRim.position.y = centerY + 0.18;
  centerRim.receiveShadow = true;
  const centerCoreMat = new THREE.MeshStandardMaterial({
    color: worldId === 'whiteout' ? 0x6ea6c4 : 0x262c34,
    emissive: atmosphere.accentHex,
    emissiveIntensity: worldId === 'inferno' ? 0.95 : 0.28,
    roughness: 0.52,
    metalness: 0.32,
  });
  const centerCore = new THREE.Mesh(new THREE.CircleGeometry(9.5, 32), centerCoreMat);
  centerCore.rotation.x = -Math.PI / 2;
  centerCore.position.y = centerY + 0.06;
  group.add(centerRim, centerCore);
  disposables.push(centerCoreMat);

  // =========================================================================
  // 3. BESPOKE PER-WORLD CIVILIZATION ARCHITECTURE & LANDMARKS (8 UNIQUE WORLDS!)
  // =========================================================================
  const structureLayouts: Array<{ x: number; z: number; w: number; h: number; d: number; tilt: number; rotY: number }> = [
    { x: -24, z: -6, w: 7, h: 19, d: 7, tilt: 0.12, rotY: 0.3 },
    { x: 25, z: -4, w: 7.5, h: 23, d: 6.5, tilt: -0.1, rotY: -0.4 },
    { x: -19, z: -32, w: 7.5, h: 25, d: 7.5, tilt: 0.08, rotY: 0.2 },
    { x: 21, z: -34, w: 7, h: 21, d: 7, tilt: -0.12, rotY: 0.5 },
    { x: -29, z: 24, w: 7.5, h: 17, d: 6.5, tilt: 0.08, rotY: -0.2 },
    { x: 29, z: 26, w: 7.5, h: 20, d: 7, tilt: -0.09, rotY: 0.15 },
    { x: -56, z: -46, w: 13, h: 42, d: 13, tilt: 0.1, rotY: 0.2 },
    { x: -24, z: -62, w: 15, h: 48, d: 12, tilt: 0.12, rotY: 0.1 },
    { x: 18, z: -64, w: 13, h: 44, d: 13, tilt: -0.1, rotY: -0.25 },
    { x: 54, z: -48, w: 14, h: 50, d: 13, tilt: -0.13, rotY: 0.35 },
    { x: -62, z: 2, w: 12, h: 38, d: 14, tilt: 0.07, rotY: -0.15 },
    { x: 62, z: 4, w: 13, h: 46, d: 13, tilt: -0.08, rotY: 0.22 },
    { x: -54, z: 50, w: 13, h: 36, d: 12, tilt: -0.1, rotY: 0.4 },
    { x: 52, z: 52, w: 14, h: 40, d: 13, tilt: 0.09, rotY: -0.3 },
  ];

  // Biome-specific bespoke materials enhanced with Subsurface Scattering (F), Fresnel (I), Caustics (H) & VolFog (J)!
  const iceMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xaeddf5,
      emissive: 0x164464,
      emissiveIntensity: 0.18,
      roughness: 0.12,
      metalness: 0.16,
    }),
    {
      subsurface: { color: '#78d2ff', strength: 0.5, power: 2.6, wrap: 0.55 },
      fresnel: { color: '#cceeff', strength: 0.34, power: 3.2 },
      volumetricFog: true,
    }
  );
  const basaltMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x26201f,
      roughness: 0.88,
      metalness: 0.16,
    }),
    {
      macroNoise: { scale: 0.08, albedoStrength: 0.18, roughnessStrength: 0.14 },
      fresnel: { color: '#ff6c2c', strength: 0.16, power: 4.0 },
      volumetricFog: true,
    }
  );
  const barkMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({ color: 0x30271e, roughness: 0.92, metalness: 0.04 }),
    {
      macroNoise: { scale: 0.12, albedoStrength: 0.2, roughnessStrength: 0.1 },
      volumetricFog: true,
    }
  );
  const canopyMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x286240,
      emissive: 0x145836,
      emissiveIntensity: 0.14,
      roughness: 0.62,
    }),
    {
      subsurface: { color: '#68e282', strength: 0.58, power: 2.2, wrap: 0.65 },
      fresnel: { color: '#88f0a4', strength: 0.22, power: 3.6 },
      volumetricFog: true,
    }
  );
  disposables.push(iceMat, basaltMat, barkMat, canopyMat);

  for (let idx = 0; idx < structureLayouts.length; idx++) {
    const b = structureLayouts[idx];
    const gy = getGroundY(b.x, b.z);
    const sGroup = new THREE.Group();
    sGroup.position.set(b.x, gy - 0.5, b.z);
    sGroup.rotation.y = b.rotY;

    if (worldId === 'impact') {
      // Shattered Brutalist Skyscraper Ruins + Broken Highway Overpass Piers
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), facadeMat);
      body.position.y = b.h * 0.44;
      body.rotation.set(b.tilt * 1.1, 0, b.tilt * 0.8);
      body.castShadow = idx < 6;
      body.receiveShadow = true;
      sGroup.add(body);
      // Exposed jagged rebar girders protruding from top fracture
      for (let g = 0; g < 3; g++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.5, 0.32), steelMat);
        beam.position.set((g - 1) * 1.4, b.h * 0.88, 0);
        beam.rotation.set(0.35, 0, (g - 1) * 0.25);
        sGroup.add(beam);
      }
      if (idx === 0 || idx === 1) {
        // Broken highway viaduct deck jutting out dramatically
        const roadSlab = new THREE.Mesh(new THREE.BoxGeometry(14, 1.1, 6.2), concreteMat);
        roadSlab.position.set(idx === 0 ? 5.5 : -5.5, 5.2, 0);
        roadSlab.rotation.z = idx === 0 ? -0.26 : 0.26;
        roadSlab.castShadow = true;
        sGroup.add(roadSlab);
      }
    } else if (worldId === 'whiteout') {
      if (idx % 2 === 0) {
        // Faceted Glacial Ice Monoliths catching arctic sun
        const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.65, b.h, 6), iceMat);
        mainSpire.position.y = b.h * 0.5;
        mainSpire.castShadow = idx < 6;
        const sideShard = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.42, b.h * 0.58, 5), iceMat);
        sideShard.position.set(b.w * 0.38, b.h * 0.28, 0.8);
        sideShard.rotation.z = -0.32;
        sGroup.add(mainSpire, sideShard);
      } else {
        // Half-buried Arctic Research Outpost Quonset Modules & Comms Masts
        const pod = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.15, b.h * 0.48, b.d), gunmetalMat);
        pod.position.y = b.h * 0.22;
        pod.rotation.z = 0.08;
        pod.castShadow = idx < 6;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, b.h * 0.6, 6), steelMat);
        mast.position.set(0, b.h * 0.58, 0);
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.6, 0.45, 0.45), trimMat);
        beacon.position.set(0, b.h * 0.46, b.d * 0.51);
        sGroup.add(pod, mast, beacon);
      }
    } else if (worldId === 'inferno') {
      // Jagged Basalt Volcanic Spires + Scorched Geothermal Refinery Towers
      if (idx % 2 === 0) {
        const rock = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.68, b.h, 7), basaltMat);
        rock.position.y = b.h * 0.46;
        rock.castShadow = idx < 6;
        const fissure = new THREE.Mesh(new THREE.BoxGeometry(0.42, b.h * 0.72, b.d * 0.75), trimMat);
        fissure.position.y = b.h * 0.36;
        sGroup.add(rock, fissure);
      } else {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(b.w * 0.45, b.w * 0.6, b.h * 0.8, 10), steelMat);
        tower.position.y = b.h * 0.4;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(b.w * 0.52, 0.35, 8, 16), hazardMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = b.h * 0.62;
        sGroup.add(tower, collar);
      }
    } else if (worldId === 'drowning') {
      // Flooded Skyscraper Ruins & Shattered Underwater Bio-Domes
      const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), facadeMat);
      tower.position.y = b.h * 0.45;
      tower.rotation.set(b.tilt * 0.7, 0, -b.tilt * 0.6);
      const coralCollar = new THREE.Mesh(new THREE.DodecahedronGeometry(b.w * 0.52, 0), trimMat);
      coralCollar.position.set(b.w * 0.35, 2.2, b.d * 0.35);
      coralCollar.scale.set(1, 0.55, 1);
      sGroup.add(tower, coralCollar);
      if (idx < 4) {
        // Volumetric turquoise ocean sunbeams filtering from above!
        const shaftMat = createVolumetricLightMaterial(0x4ee6ff, 0.14);
        volMaterials.push(shaftMat);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 6.2, 48, 16, 1, true), shaftMat);
        shaft.position.set(b.x * 0.55, 24, b.z * 0.55);
        shaft.rotation.z = 0.18;
        group.add(shaft);
      }
    } else if (worldId === 'voidfall') {
      // Physically Floating Fractured City Monoliths & Downward Crystal Roots!
      const floatY = 3.8 + (idx % 3) * 2.5;
      const monoG = new THREE.Group();
      const block = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h * 0.7, b.d), gunmetalMat);
      block.position.y = b.h * 0.35;
      block.rotation.set(b.tilt, 0, -b.tilt);
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.45, 5.2, 5), trimMat);
      crystal.rotation.x = Math.PI;
      crystal.position.y = -2.2;
      monoG.add(block, crystal);
      monoG.position.y = floatY;
      sGroup.add(monoG);
      floatingMonoliths.push({ mesh: monoG, baseY: floatY, phase: idx * 0.9 });
    } else if (worldId === 'extinction') {
      if (idx % 2 === 0) {
        // Colossal Bioluminescent Alien Canopy Trees with Gnarled Roots
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.4, b.h * 0.68, 8), barkMat);
        trunk.position.y = b.h * 0.34;
        trunk.castShadow = idx < 6;
        const cap1 = new THREE.Mesh(new THREE.DodecahedronGeometry(b.w * 0.78, 0), canopyMat);
        cap1.position.y = b.h * 0.72;
        cap1.scale.set(1.35, 0.52, 1.35);
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), trimMat);
        pod.position.set(2.0, b.h * 0.56, 0.8);
        sGroup.add(trunk, cap1, pod);
      } else {
        // Overgrown Ruined Bio-Research Glass Lab Pavilion
        const labWall = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h * 0.55, b.d), concreteMat);
        labWall.position.y = b.h * 0.27;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(b.w * 0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
        dome.position.y = b.h * 0.54;
        const vine = new THREE.Mesh(new THREE.TorusGeometry(b.w * 0.55, 0.45, 6, 16, Math.PI * 1.1), canopyMat);
        vine.position.y = b.h * 0.42;
        vine.rotation.y = 0.6;
        sGroup.add(labWall, dome, vine);
      }
    } else if (worldId === 'warfront') {
      // Reinforced Military Concrete Pillbox Bunkers, Watchtowers & Volumetric Searchlights!
      if (idx < 6) {
        const bunker = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.25, 6.2, b.d * 1.1), concreteMat);
        bunker.position.y = 3.1;
        bunker.castShadow = true;
        bunker.receiveShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.28, 0.65, b.d * 1.14), hazardMat);
        stripe.position.y = 5.4;
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.6, 8), gunmetalMat);
        turret.position.y = 7.0;
        sGroup.add(bunker, stripe, turret);
        if (idx < 2) {
          const searchMat = createVolumetricLightMaterial(0xffe0a4, 0.14);
          volMaterials.push(searchMat);
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 4.8, 34, 14, 1, true), searchMat);
          beam.position.set(0, 22, 10);
          beam.rotation.x = 0.55;
          sGroup.add(beam);
        }
      } else {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), facadeMat);
        tower.position.y = b.h * 0.45;
        sGroup.add(tower);
      }
    } else {
      // SINGULARITY: Monumental Dark-Chrome Brutalist Quantum Obelisks with disciplined recessed slits
      const obelisk = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.9, b.h, b.d * 0.9), gunmetalMat);
      obelisk.position.y = b.h * 0.5;
      obelisk.castShadow = idx < 6;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.65, 2.5, b.d * 0.65), steelMat);
      cap.position.y = b.h + 1.25;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, b.h * 0.85, b.d * 0.94), trimMat);
      slit.position.y = b.h * 0.5;
      sGroup.add(obelisk, cap, slit);
    }

    group.add(sGroup);
    obstacles.push({ x: b.x, z: b.z, radius: Math.max(b.w, b.d) * 0.54, height: gy + b.h });
  }

  // World-Specific Sky Megastructure Silhouette
  const landmarkMat = new THREE.MeshStandardMaterial({
    color: worldId === 'singularity' ? 0x36425c : atmosphere.accentHex,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 0.48,
    roughness: 0.35,
    metalness: 0.65,
    wireframe: worldId === 'singularity' || worldId === 'voidfall',
  });
  const skyLandmark = new THREE.Group();
  if (worldId === 'impact' || worldId === 'voidfall') {
    const brokenRing = new THREE.Mesh(new THREE.TorusGeometry(54, 2.1, 8, 36, Math.PI * 1.3), landmarkMat);
    brokenRing.position.set(0, 44, -26);
    brokenRing.rotation.set(0.52, 0.3, 0.38);
    skyLandmark.add(brokenRing);
  } else if (worldId === 'whiteout') {
    const iceArch = new THREE.Mesh(new THREE.TorusGeometry(42, 2.6, 6, 20, Math.PI), iceMat);
    iceArch.position.set(0, 2, -56);
    skyLandmark.add(iceArch);
  } else if (worldId === 'inferno') {
    const calderaCone = new THREE.Mesh(new THREE.ConeGeometry(34, 42, 8, 1, true), basaltMat);
    calderaCone.position.set(0, 18, -82);
    skyLandmark.add(calderaCone);
  } else if (worldId === 'drowning') {
    for (let j = 0; j < 4; j++) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), glassMat);
      dome.position.set((j - 1.5) * 28, 28 + (j % 2) * 6, -38);
      skyLandmark.add(dome);
    }
  } else if (worldId === 'extinction') {
    for (let j = 0; j < 3; j++) {
      const tendril = new THREE.Mesh(new THREE.TorusGeometry(28 + j * 8, 1.1, 6, 22, Math.PI * 0.85), barkMat);
      tendril.position.set((j - 1) * 24, 6, -48);
      tendril.rotation.z = j * 0.3 - 0.3;
      skyLandmark.add(tendril);
    }
  } else if (worldId === 'warfront') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(46, 10, 14), gunmetalMat);
    hull.position.set(-18, 22, -70);
    hull.rotation.set(0.18, 0.35, -0.24);
    skyLandmark.add(hull);
  } else if (worldId === 'singularity') {
    const hyper = new THREE.Mesh(new THREE.OctahedronGeometry(15, 0), landmarkMat);
    hyper.position.set(0, 40, -28);
    skyLandmark.add(hyper);
  }
  group.add(skyLandmark);
  disposables.push(landmarkMat);

  // World-Specific Interactive Features (Elevated Platforms, Jump Pads, Lasers, Lava Channels)
  if (worldId === 'voidfall' || worldId === 'drowning' || worldId === 'singularity') {
    const padCoords = [
      { x: -16, z: 10 },
      { x: 16, z: 10 },
      { x: 0, z: 22 },
    ];
    for (const pc of padCoords) {
      const gy = getGroundY(pc.x, pc.z);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.32, 16), trimMat);
      pad.position.set(pc.x, gy + 0.16, pc.z);
      group.add(pad);
      jumpPads.push({ pos: new THREE.Vector3(pc.x, gy, pc.z), radius: 2.3, boostY: 18.5 });
    }
    const platCoords = [
      { x: -14, y: 4.5, z: -18 },
      { x: 14, y: 4.5, z: -18 },
    ];
    for (const pl of platCoords) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.8, 7.5), gunmetalMat);
      mesh.position.set(pl.x, pl.y, pl.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      platforms.push({
        mesh,
        minX: pl.x - 3.75,
        maxX: pl.x + 3.75,
        minZ: pl.z - 3.75,
        maxZ: pl.z + 3.75,
        topY: pl.y + 0.4,
        ttl: 99999,
      });
    }
  }

  if (worldId === 'singularity') {
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff2e6b, transparent: true, opacity: 0.78 });
    const pivot = new THREE.Group();
    pivot.position.set(0, centerY + 1.15, 0);
    const beamGeo = new THREE.CylinderGeometry(0.13, 0.13, 24, 8);
    beamGeo.rotateZ(Math.PI / 2);
    const b1 = new THREE.Mesh(beamGeo, laserMat);
    b1.position.x = 12;
    const b2 = new THREE.Mesh(beamGeo, laserMat);
    b2.position.x = -12;
    pivot.add(b1, b2);
    group.add(pivot);
    lasers.push({ pivot, length: 24, speed: 0.65, angle: 0 });
    disposables.push(laserMat, beamGeo);
  }

  // Technique G (Planar Reflections), Technique J (Volumetric Fog Banks), & Technique K (Realistic Fire & Lava)
  // Tailored uniquely to every single one of the 8 dimensions!
  if (worldId === 'inferno') {
    const lavaMat = createMoltenLavaMaterial();
    lavaMaterials.push(lavaMat);
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 52), lavaMat);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = (i * Math.PI) / 4;
      strip.position.y = -0.14;
      group.add(strip);
    }
    disposables.push(lavaMat);
    // 4 Realistic Roaring Volcanic Fire Vents with blackbody flame shaders & flickering lights
    for (const [fx, fz, sc] of [
      [-12, 27, 1.35],
      [13, 25, 1.2],
      [-19, -8, 1.45],
      [18, -10, 1.4],
    ] as Array<[number, number, number]>) {
      const f = createRealisticFireCluster({ scale: sc, withLight: true, lightDistance: 22 });
      f.group.position.set(fx, getGroundY(fx, fz), fz);
      group.add(f.group);
      fireClusters.push(f);
    }
  } else if (worldId === 'drowning') {
    // Flooded submerged reflective street water surface responding live to camera & environment!
    const floodMirror = createPlanarWaterReflector(new THREE.CircleGeometry(38, 40), {
      waterTint: 0x4ca8c0,
      deepColor: 0x0b2530,
      reflectivity: 0.78,
      waveStrength: 0.026,
      waveScale: 0.36,
      textureSize: 512,
      opacity: 0.86,
    });
    floodMirror.mesh.position.set(0, -0.18, 12);
    group.add(floodMirror.mesh);
    planarReflectors.push(floodMirror);
  } else if (worldId === 'whiteout') {
    // Mirror-polished frozen glacial ice basin reflecting snowy spires & overcast sky
    const iceLake = createPlanarWaterReflector(new THREE.CircleGeometry(18, 32), {
      waterTint: 0xbce2f8,
      deepColor: 0x2f536e,
      reflectivity: 0.62,
      waveStrength: 0.004,
      waveScale: 0.15,
      textureSize: 512,
      opacity: 0.88,
    });
    iceLake.mesh.position.set(0, -0.05, 15);
    group.add(iceLake.mesh);
    planarReflectors.push(iceLake);
  } else if (worldId === 'impact' || worldId === 'warfront') {
    // Rain-slicked reflective crater puddles + realistic roaring burning vehicle/wreckage fires!
    const puddle = createPlanarWaterReflector(new THREE.CircleGeometry(12, 28), {
      waterTint: worldId === 'impact' ? 0xb49078 : 0x9aa494,
      deepColor: 0x1c1c20,
      reflectivity: 0.66,
      waveStrength: 0.014,
      waveScale: 0.5,
      textureSize: 512,
      opacity: 0.84,
    });
    puddle.mesh.position.set(worldId === 'impact' ? -6 : 6, 0.04, 21);
    group.add(puddle.mesh);
    planarReflectors.push(puddle);

    const fires: Array<[number, number, number]> =
      worldId === 'impact'
        ? [
            [-7.5, 34, 1.05],
            [8.8, 29, 0.95],
            [-13.5, 12, 1.15],
          ]
        : [
            [-13, 22, 1.2],
            [14, 20, 1.15],
            [0, -18, 1.3],
          ];
    for (const [fx, fz, sc] of fires) {
      const f = createRealisticFireCluster({ scale: sc, withLight: true, lightDistance: 20 });
      f.group.position.set(fx, getGroundY(fx, fz) + 0.55, fz);
      group.add(f.group);
      fireClusters.push(f);
    }
  } else if (worldId === 'extinction') {
    // Wet mossy swamp mirror basin reflecting overgrown canopy & volumetric spore haze
    const swampPool = createPlanarWaterReflector(new THREE.CircleGeometry(14, 28), {
      waterTint: 0x528e68,
      deepColor: 0x102218,
      reflectivity: 0.62,
      waveStrength: 0.018,
      waveScale: 0.4,
      textureSize: 512,
      opacity: 0.86,
    });
    swampPool.mesh.position.set(0, -0.06, 16);
    group.add(swampPool.mesh);
    planarReflectors.push(swampPool);
  } else if (worldId === 'voidfall' || worldId === 'singularity') {
    // Obsidian dark-mirror reflective central floor catching sky landmarks & energy arcs
    const mirrorDeck = createPlanarWaterReflector(new THREE.CircleGeometry(15, 32), {
      waterTint: worldId === 'singularity' ? 0x9eb0d0 : 0x9b7ed8,
      deepColor: 0x0c0e18,
      reflectivity: 0.58,
      waveStrength: 0.005,
      waveScale: 0.2,
      textureSize: 512,
      opacity: 0.82,
    });
    mirrorDeck.mesh.position.set(0, centerY + 0.04, 0);
    group.add(mirrorDeck.mesh);
    planarReflectors.push(mirrorDeck);
  }

  // Drifting World-Specific Volumetric Fog / Dust / Blizzard / Smoke / Spore Banks (Technique J)
  const fogBankTint: Record<PlayableDimensionId, { color: number; opacity: number; speed: number }> = {
    impact: { color: 0xb08a72, opacity: 0.22, speed: 0.035 },
    whiteout: { color: 0xd8ecfa, opacity: 0.34, speed: 0.075 },
    inferno: { color: 0x5a3428, opacity: 0.28, speed: 0.045 },
    drowning: { color: 0x266c80, opacity: 0.26, speed: 0.025 },
    voidfall: { color: 0x3c2c64, opacity: 0.22, speed: 0.03 },
    extinction: { color: 0x427c56, opacity: 0.24, speed: 0.03 },
    warfront: { color: 0x6e6a5e, opacity: 0.26, speed: 0.04 },
    singularity: { color: 0x28324e, opacity: 0.2, speed: 0.028 },
  };
  const fCfg = fogBankTint[worldId];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const bank = createVolumetricFogLayer({
      color: fCfg.color,
      opacity: fCfg.opacity,
      width: 52,
      height: 15,
      speed: fCfg.speed,
    });
    const bx = Math.cos(a) * 56;
    const bz = Math.sin(a) * 56;
    bank.position.set(bx, getGroundY(bx, bz) + 6.5, bz);
    bank.lookAt(0, 6.5, 0);
    group.add(bank);
    disposables.push(bank.geometry, bank.material as THREE.Material);
  }

  // =========================================================================
  // 4. LORE TERMINALS, SALVAGE CACHES, PURGE NODES, EXTRACTION PORTAL, RELAYS & PURIFIERS
  //    All accurately seated onto sculpted terrain height getGroundY(x, z)!
  // =========================================================================
  const loreCoords = [
    new THREE.Vector3(-26, 0, 10),
    new THREE.Vector3(26, 0, 8),
    new THREE.Vector3(0, 0, -28),
  ];
  const loreCrysGeo = new THREE.OctahedronGeometry(0.42, 0);
  loreCoords.forEach((raw, idx) => {
    const lpos = new THREE.Vector3(raw.x, getGroundY(raw.x, raw.z), raw.z);
    const lg = new THREE.Group();
    lg.position.copy(lpos);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.78, 1.05, 8), gunmetalMat);
    base.position.y = 0.52;
    const crysMat = new THREE.MeshStandardMaterial({
      color: 0x38d8f5,
      emissive: 0x28b8d8,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    const crystal = new THREE.Mesh(loreCrysGeo, crysMat);
    crystal.position.y = 1.65;
    lg.add(base, crystal);
    group.add(lg);
    loreTerminals.push({ loreIndex: idx, pos: lpos, group: lg, crystal, discovered: false });
    disposables.push(crysMat);
  });
  disposables.push(loreCrysGeo);

  const cacheCoords = [
    { x: -38, z: 18, isBio: false },
    { x: 38, z: 16, isBio: true },
    { x: -34, z: -40, isBio: true },
    { x: 34, z: -38, isBio: false },
  ];
  const scrapMat = new THREE.MeshStandardMaterial({
    color: 0xd98e2b,
    emissive: 0xb8661c,
    emissiveIntensity: 0.9,
    metalness: 0.6,
    roughness: 0.35,
  });
  const bioMat = new THREE.MeshStandardMaterial({
    color: 0x2bd68b,
    emissive: 0x1ea86a,
    emissiveIntensity: 1.0,
    roughness: 0.28,
  });
  cacheCoords.forEach((c, idx) => {
    const gy = getGroundY(c.x, c.z);
    const cpos = new THREE.Vector3(c.x, gy, c.z);
    const cg = new THREE.Group();
    cg.position.copy(cpos);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.76, 1.05), c.isBio ? bioMat : scrapMat);
    box.position.y = 0.48;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.1, 16),
      new THREE.MeshBasicMaterial({
        color: c.isBio ? 0x32f59b : 0xffa834,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    cg.add(box, halo);
    group.add(cg);
    salvageCaches.push({ id: idx + 1, pos: cpos, mesh: cg, collected: false, isBio: c.isBio });
  });
  disposables.push(scrapMat, bioMat);

  const purgeCoords = [
    { x: -16, z: -14 },
    { x: 16, z: -12 },
    { x: 0, z: 16 },
  ];
  const purgeGeo = new THREE.DodecahedronGeometry(1.1, 0);
  purgeCoords.forEach((pp, idx) => {
    const gy = getGroundY(pp.x, pp.z);
    const pos = new THREE.Vector3(pp.x, gy, pp.z);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0x4d0d26,
      emissive: 0xd8204c,
      emissiveIntensity: 1.35,
      roughness: 0.35,
    });
    const pm = new THREE.Mesh(purgeGeo, pMat);
    pm.position.set(pp.x, gy + 1.1, pp.z);
    group.add(pm);
    purgeNodes.push({ id: idx + 1, pos, mesh: pm, hp: 55, purged: false });
    disposables.push(pMat);
  });
  disposables.push(purgeGeo);

  // Emergency Extraction Portal
  const extractionGroup = new THREE.Group();
  extractionGroup.position.copy(extractionPos);
  const extModel = cloneModel(assets.models.worldPortal);
  extModel.scale.setScalar(1.25);
  extractionGroup.add(extModel);
  const extDiscMat = new THREE.MeshBasicMaterial({
    color: 0x32f59b,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const extDisc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 28), extDiscMat);
  extDisc.position.y = 3.5;
  const extVolMat = createVolumetricLightMaterial(0x32f59b, 0.24);
  volMaterials.push(extVolMat);
  const extBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.6, 38, 16, 1, true), extVolMat);
  extBeacon.position.y = 19;
  extractionGroup.add(extDisc, extBeacon);
  extractionGroup.visible = false;
  group.add(extractionGroup);
  disposables.push(extDiscMat);

  // Multiplayer Cure Crate
  const cureCrateGroup = new THREE.Group();
  const cureBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), bioMat);
  cureBox.position.y = 0.6;
  const cureBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.9, 22, 10, 1, true),
    extVolMat
  );
  cureBeacon.position.y = 11;
  cureCrateGroup.add(cureBox, cureBeacon);
  cureCrateGroup.visible = false;
  group.add(cureCrateGroup);

  // 3 Fracture Stabilizer Relays
  const relayNames: Record<PlayableDimensionId, [string, string, string]> = {
    impact: ['WEST OVERPASS RELAY', 'NORTH CRATER RELAY', 'EAST PLAZA RELAY'],
    whiteout: ['GLACIER ALPHA RELAY', 'CRYO STATION RELAY', 'FROST RIDGE RELAY'],
    inferno: ['OBSIDIAN BRIDGE RELAY', 'CALDERA CORE RELAY', 'MAGMA FORGE RELAY'],
    drowning: ['SUNKEN ATRIUM RELAY', 'TRENCH VAULT RELAY', 'REEF TOWER RELAY'],
    voidfall: ['RIFT SHARD WEST', 'NULL NEXUS NORTH', 'ASTRA SPIRE EAST'],
    extinction: ['SPORE GROVE RELAY', 'OVERGROWN LAB RELAY', 'HIVE CANOPY RELAY'],
    warfront: ['WEST BUNKER RELAY', 'CITADEL COMMAND RELAY', 'EAST ARTILLERY RELAY'],
    singularity: ['FIREWALL NODE A', 'OMEGA GATEWAY', 'NEURAL NODE B'],
  };
  const rNames = relayNames[worldId];
  const relayDefs = [
    { id: 1, name: rNames[0], x: -36, z: -20 },
    { id: 2, name: rNames[1], x: 0, z: -42 },
    { id: 3, name: rNames[2], x: 36, z: -18 },
  ];

  for (const def of relayDefs) {
    const gy = getGroundY(def.x, def.z);
    const pos = new THREE.Vector3(def.x, gy, def.z);
    const rGroup = cloneModel(assets.models.relay);
    rGroup.position.copy(pos);
    group.add(rGroup);
    obstacles.push({ x: def.x, z: def.z, radius: 1.55, height: gy + 4.0 });

    const beamMat = new THREE.MeshBasicMaterial({
      color: atmosphere.accentHex,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.85, 28, 12, 1, true), beamMat);
    beam.position.set(def.x, gy + 14, def.z);
    group.add(beam);

    relays.push({
      id: def.id,
      name: def.name,
      pos,
      group: rGroup,
      beam,
      ringOuter: rGroup.getObjectByName('RingOuter') ?? null,
      ringInner: rGroup.getObjectByName('RingInner') ?? null,
      core: rGroup.getObjectByName('CoreCrystal') ?? null,
      progress: 0,
      stabilized: false,
    });
  }

  // 3 Survival / Thermal / Oxygen / Bio-Purifier Pads
  const padCoords = [
    { x: -18, z: 22 },
    { x: 20, z: 20 },
    { x: 0, z: -22 },
  ];
  const padColor = worldId === 'whiteout' ? 0xff8a2b : worldId === 'drowning' ? 0x2de2ff : 0x32f59b;
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: padColor,
    emissive: padColor,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  for (const pc of padCoords) {
    const gy = getGroundY(pc.x, pc.z);
    const p = new THREE.Vector3(pc.x, gy, pc.z);
    purifiers.push(p);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 0.24, 20), gunmetalMat);
    pad.position.set(pc.x, gy + 0.12, pc.z);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.15, 24), padGlowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pc.x, gy + 0.26, pc.z);
    group.add(pad, ring);
  }
  disposables.push(padGlowMat);

  // World-Specific Spawn-Vista Framing Landmarks (so every world's opening frame is unmistakable!)
  if (worldId === 'whiteout') {
    // Dramatic twin leaning crystalline glacial ice arches framing the spawn corridor
    for (const side of [-1, 1]) {
      const gx = side * 11.5;
      const gz = 31;
      const gy = getGroundY(gx, gz);
      const shard = new THREE.Mesh(new THREE.ConeGeometry(2.6, 14, 5), iceMat);
      shard.position.set(gx, gy + 5.8, gz);
      shard.rotation.z = side * 0.34;
      shard.rotation.x = -0.12;
      shard.castShadow = true;
      const frostBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 2.2, 7), concreteMat);
      frostBase.position.set(gx, gy + 0.9, gz);
      group.add(shard, frostBase);
      obstacles.push({ x: gx, z: gz, radius: 3.1, height: gy + 12 });
    }
  } else if (worldId === 'drowning') {
    // Flooded deep-sea pressure tunnel rib arch + glowing hydro-vents flanking spawn
    const archZ = 31;
    const archY = getGroundY(0, archZ);
    const tunnelRing = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.95, 10, 28, Math.PI), gunmetalMat);
    tunnelRing.position.set(0, archY + 0.2, archZ);
    tunnelRing.castShadow = true;
    group.add(tunnelRing);
    for (const side of [-1, 1]) {
      const vx = side * 9.5;
      const vy = getGroundY(vx, archZ);
      const ballast = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 4.2, 10), steelMat);
      ballast.position.set(vx, vy + 2.1, archZ);
      const ventGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.45, 10), trimMat);
      ventGlow.position.set(vx, vy + 4.35, archZ);
      group.add(ballast, ventGlow);
      obstacles.push({ x: vx, z: archZ, radius: 1.85, height: vy + 4.5 });
    }
  } else if (worldId === 'inferno') {
    // Twin jagged basalt caldera obelisks with industrial magma pipeline overhead
    const archZ = 31;
    for (const side of [-1, 1]) {
      const px = side * 10.5;
      const py = getGroundY(px, archZ);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 12.5, 6), basaltMat);
      col.position.set(px, py + 6.2, archZ);
      col.rotation.z = -side * 0.14;
      col.castShadow = true;
      group.add(col);
      obstacles.push({ x: px, z: archZ, radius: 2.3, height: py + 12 });
    }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 22, 10), steelMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, getGroundY(0, archZ) + 10.4, archZ);
    group.add(pipe);
  } else if (worldId === 'extinction') {
    // Overgrown bio-containment arch strangled by giant alien banyan roots
    const archZ = 31;
    for (const side of [-1, 1]) {
      const tx = side * 10.2;
      const ty = getGroundY(tx, archZ);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.1, 13, 8), barkMat);
      trunk.position.set(tx, ty + 6.5, archZ);
      trunk.rotation.z = side * 0.22;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 1), canopyMat);
      crown.position.set(tx - side * 2.2, ty + 12.6, archZ);
      group.add(trunk, crown);
      obstacles.push({ x: tx, z: archZ, radius: 2.1, height: ty + 13 });
    }
  } else if (worldId === 'warfront') {
    // Fortified concrete anti-armor checkpoint barriers + angled tank traps ahead of spawn
    for (const side of [-1, 1]) {
      const bx = side * 9.2;
      const bz = 32;
      const by = getGroundY(bx, bz);
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.6, 1.8), concreteMat);
      barrier.position.set(bx, by + 1.3, bz);
      barrier.rotation.y = side * 0.28;
      barrier.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.45, 1.86), hazardMat);
      stripe.position.set(bx, by + 2.35, bz);
      stripe.rotation.y = side * 0.28;
      group.add(barrier, stripe);
      obstacles.push({ x: bx, z: bz, radius: 2.6, height: by + 2.6 });
    }
  } else if (worldId === 'voidfall') {
    // Levitating broken obsidian gateway prisms framing the approach
    for (const side of [-1, 1]) {
      const vx = side * 9.8;
      const vz = 31;
      const vy = getGroundY(vx, vz);
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), gunmetalMat);
      prism.scale.set(0.85, 2.2, 0.85);
      prism.position.set(vx, vy + 7.2, vz);
      group.add(prism);
      floatingMonoliths.push({ mesh: prism, baseY: vy + 7.2, phase: side * 1.4 });
    }
  } else if (worldId === 'singularity') {
    // Precision beveled chrome-obsidian monolith frames + crimson scanner bar
    for (const side of [-1, 1]) {
      const sx = side * 9.5;
      const sz = 31;
      const sy = getGroundY(sx, sz);
      const mono = new THREE.Mesh(new THREE.BoxGeometry(2.2, 14, 2.8), gunmetalMat);
      mono.position.set(sx, sy + 7, sz);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 13.6, 2.9), trimMat);
      edge.position.set(sx - side * 1.12, sy + 7, sz);
      group.add(mono, edge);
      obstacles.push({ x: sx, z: sz, radius: 1.9, height: sy + 14 });
    }
  }

  // =========================================================================
  // 4B. REAL-WORLD ENVIRONMENTAL STORYTELLING PROPS + STORY BEACON + BREAKABLE CRATES
  // =========================================================================
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x52392c, roughness: 0.88, metalness: 0.36 });
  const woodBoxMat =
    mats?.woodCrate ?? new THREE.MeshStandardMaterial({ color: 0x6a5036, roughness: 0.88, metalness: 0.08 });
  disposables.push(rustMat);
  if (!mats) disposables.push(woodBoxMat);

  // Grounded pre-collapse architectural storytelling unique to each dimension
  if (worldId === 'impact') {
    // Cracked urban avenue curbs, rusted abandoned vehicles, and bent streetlamp poles
    const carCoords = [
      { x: -7.5, z: 34, rot: 0.42 },
      { x: 8.8, z: 29, rot: -0.68 },
      { x: -13.5, z: 12, rot: 1.25 },
      { x: 14.2, z: -26, rot: -1.1 },
    ];
    for (const c of carCoords) {
      const cy = getGroundY(c.x, c.z);
      const car = new THREE.Group();
      car.position.set(c.x, cy, c.z);
      car.rotation.y = c.rot;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 4.2), rustMat);
      body.position.y = 0.62;
      body.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.68, 2.1), gunmetalMat);
      cabin.position.set(0, 1.28, -0.2);
      cabin.castShadow = true;
      car.add(body, cabin);
      group.add(car);
      obstacles.push({ x: c.x, z: c.z, radius: 1.9, height: cy + 1.8 });
    }
  } else if (worldId === 'whiteout') {
    // Snow-buried arctic prefab cabins with sloped roofs & communications dishes
    for (const [cx, cz, rot] of [
      [-14, 24, 0.3],
      [15, 22, -0.45],
      [-18, -14, 0.9],
    ] as Array<[number, number, number]>) {
      const cy = getGroundY(cx, cz);
      const cab = new THREE.Group();
      cab.position.set(cx, cy, cz);
      cab.rotation.y = rot;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 4.4), concreteMat);
      walls.position.y = 1.6;
      walls.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.8, 4), iceMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.05;
      cab.add(walls, roof);
      group.add(cab);
      obstacles.push({ x: cx, z: cz, radius: 3.1, height: cy + 4.8 });
    }
  } else if (worldId === 'inferno') {
    // Ruptured industrial refinery storage silos & scorched gantry walkways
    for (const [tx, tz] of [
      [-14, 24],
      [15, 22],
      [17, -14],
    ] as Array<[number, number]>) {
      const ty = getGroundY(tx, tz);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5.2, 14), rustMat);
      tank.position.set(tx, ty + 2.6, tz);
      tank.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.55, 14), hazardMat);
      band.position.set(tx, ty + 3.8, tz);
      group.add(tank, band);
      obstacles.push({ x: tx, z: tz, radius: 2.5, height: ty + 5.2 });
    }
  } else if (worldId === 'drowning') {
    // Sunken metro rail cars resting tilted on the flooded concourse
    for (const [mx, mz, rot] of [
      [-13, 22, 0.55],
      [14, 18, -0.75],
    ] as Array<[number, number, number]>) {
      const my = getGroundY(mx, mz);
      const car = new THREE.Group();
      car.position.set(mx, my, mz);
      car.rotation.set(0.08, rot, -0.14);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.4, 7.6), gunmetalMat);
      hull.position.y = 1.25;
      hull.castShadow = true;
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.72, 5.8), glassMat);
      win.position.y = 1.6;
      car.add(hull, win);
      group.add(car);
      obstacles.push({ x: mx, z: mz, radius: 2.8, height: my + 2.8 });
    }
  } else if (worldId === 'warfront') {
    // Wrecked armored personnel carriers & tactical field radar trailers
    for (const [ax, az, rot] of [
      [-13, 22, 0.45],
      [14, 20, -0.55],
    ] as Array<[number, number, number]>) {
      const ay = getGroundY(ax, az);
      const apc = new THREE.Group();
      apc.position.set(ax, ay, az);
      apc.rotation.y = rot;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 5.2), steelMat);
      chassis.position.y = 0.95;
      chassis.castShadow = true;
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 0.65, 8), gunmetalMat);
      turret.position.set(0, 1.95, 0.3);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.4, 8), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 2.0, 1.65);
      apc.add(chassis, turret, barrel);
      group.add(apc);
      obstacles.push({ x: ax, z: az, radius: 2.5, height: ay + 2.4 });
    }
  }

  // Interactive Chapter Story Investigation Beacon (Stage A Arrival Landmark at z = 26)
  const storyBeaconGroup = new THREE.Group();
  storyBeaconGroup.position.copy(storyBeaconPos);
  const sbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 0.45, 10), gunmetalMat);
  sbBase.position.y = 0.22;
  const sbPylon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 0.55), steelMat);
  sbPylon.position.y = 1.25;
  sbPylon.castShadow = true;
  const sbScreenMat = new THREE.MeshStandardMaterial({
    color: 0xffb84c,
    emissive: 0xff9a28,
    emissiveIntensity: 1.1,
    roughness: 0.22,
  });
  const sbScreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.08), sbScreenMat);
  sbScreen.position.set(0, 1.65, 0.28);
  const sbBeamMat = createVolumetricLightMaterial(0xffb84c, 0.16);
  volMaterials.push(sbBeamMat);
  const sbBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.75, 16, 12, 1, true), sbBeamMat);
  sbBeam.position.y = 8.4;
  storyBeaconGroup.add(sbBase, sbPylon, sbScreen, sbBeam);
  group.add(storyBeaconGroup);
  obstacles.push({ x: storyBeaconPos.x, z: storyBeaconPos.z, radius: 0.95, height: storyBeaconPos.y + 2.2 });
  disposables.push(sbScreenMat);

  // Interactive Chapter Field NPC / Hologram / Villain Appearance (connected story cast!)
  const fieldNpcDef = CHAPTER_PLANS[worldId].fieldNpc;
  const [fnx, fnz] = fieldNpcDef.posOffset;
  const fny = getGroundY(fnx, fnz);
  const fieldNpcPos = new THREE.Vector3(fnx, fny, fnz);
  let fieldNpcTalked = false;
  let fieldNpcVisible = true;
  const fieldNpcRig = buildHumanRig({
    jacketColor: fieldNpcDef.jacketColor,
    armorColor: fieldNpcDef.armorColor,
    pantsColor: fieldNpcDef.pantsColor,
    skinColor: fieldNpcDef.skinColor,
    hairColor: fieldNpcDef.hairColor,
    hairStyle: fieldNpcDef.hairStyle,
    scarfColor: fieldNpcDef.isVillain ? 0x6b1d30 : atmosphere.accentHex,
    accentColor: fieldNpcDef.isVillain ? 0xff3b7d : atmosphere.accentHex,
    tacticalGear: Boolean(fieldNpcDef.isVillain || worldId === 'impact' || worldId === 'warfront'),
    scale: fieldNpcDef.isVillain ? 1.06 : 1.0,
  });
  const fieldNpcGroup = new THREE.Group();
  fieldNpcGroup.position.copy(fieldNpcPos);
  fieldNpcGroup.rotation.y = Math.atan2(spawnPos.x - fnx, spawnPos.z - fnz);
  fieldNpcGroup.add(fieldNpcRig.root);

  if (fieldNpcDef.isHologram) {
    const holoTint = fieldNpcDef.isVillain ? 0x86c8ff : 0x56e4ff;
    fieldNpcRig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        const m = obj.material.clone();
        m.color.setHex(holoTint);
        m.emissive.setHex(holoTint);
        m.emissiveIntensity = 0.85;
        m.transparent = true;
        m.opacity = 0.62;
        m.roughness = 0.25;
        m.depthWrite = false;
        obj.material = m;
        obj.castShadow = false;
        disposables.push(m);
      }
    });
    const holoBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.86, 0.16, 16), gunmetalMat);
    holoBase.position.y = 0.08;
    const holoScanMat = createVolumetricLightMaterial(holoTint, 0.22);
    volMaterials.push(holoScanMat);
    const holoCone = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.2, 2.2, 16, 1, true), holoScanMat);
    holoCone.position.y = 1.15;
    fieldNpcGroup.add(holoBase, holoCone);
  } else {
    const npcShadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    npcShadowGeo.rotateX(-Math.PI / 2);
    const npcShadow = new THREE.Mesh(npcShadowGeo, assets.contactShadowMat);
    npcShadow.position.y = 0.03;
    fieldNpcGroup.add(npcShadow);
    disposables.push(npcShadowGeo);
  }

  const npcRingMat = new THREE.MeshBasicMaterial({
    color: fieldNpcDef.isVillain ? 0xff4c84 : 0xffd27a,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const npcRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 28), npcRingMat);
  npcRing.rotation.x = -Math.PI / 2;
  npcRing.position.y = 0.08;
  fieldNpcGroup.add(npcRing);
  group.add(fieldNpcGroup);
  disposables.push(npcRingMat);

  // =========================================================================
  // OPEN-WORLD EXPANSION: 5 AUTHORED REGIONS (SETTLEMENTS, VAULTS, RUINS, RIDGES),
  // LIVING PATROLLING NPCs, NIGHT LANTERNS, ZIPLINES & DYNAMIC ENCOUNTER BEACON
  // =========================================================================
  const regions: OpenWorldRegionRuntime[] = [];
  const ziplines: ZiplineRuntime[] = [];
  const regionDefs = OPEN_WORLD_REGIONS[worldId] ?? [];

  for (let rIdx = 0; rIdx < regionDefs.length; rIdx++) {
    const def = regionDefs[rIdx];
    const ry = getGroundY(def.x, def.z);
    const rPos = new THREE.Vector3(def.x, ry, def.z);
    const detailGroup = new THREE.Group();
    detailGroup.position.copy(rPos);
    const lanternLights: THREE.PointLight[] = [];
    const lanternMats: THREE.MeshStandardMaterial[] = [];
    let sitePos: THREE.Vector3 | null = null;
    let siteBeaconMat: THREE.MeshStandardMaterial | undefined;
    let npcPos: THREE.Vector3 | null = null;
    let npcGroup: THREE.Group | null = null;
    let npcRig: HumanRigHandles | null = null;
    let npcHomePos: THREE.Vector3 | null = null;

    if (def.category !== 'citadel') {
      const regAccent = new THREE.Color(def.accent).getHex();
      const bannerMat = new THREE.MeshStandardMaterial({
        color: regAccent,
        emissive: regAccent,
        emissiveIntensity: 0.32,
        roughness: 0.65,
      });
      disposables.push(bannerMat);

      if (def.category === 'settlement') {
        // Accessible modular survivor shelter + pitched roof + glowing campfire/lantern hearth + faction flag!
        const floorPad = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 0.35, 20), concreteMat);
        floorPad.position.y = 0.16;
        floorPad.receiveShadow = true;
        detailGroup.add(floorPad);

        // Two angled modular settlement cabins flanking the central hearth
        for (const side of [-1, 1]) {
          const cabin = new THREE.Group();
          cabin.position.set(side * 6.8, 0.2, -3.2);
          cabin.rotation.y = side * -0.35;
          const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.4, 0.42), facadeMat);
          backWall.position.set(0, 1.7, -2.2);
          backWall.castShadow = true;
          const sideWallA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 4.4), concreteMat);
          sideWallA.position.set(-2.6, 1.7, 0);
          const sideWallB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 4.4), concreteMat);
          sideWallB.position.set(2.6, 1.7, 0);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.36, 5.2), steelMat);
          roof.position.set(0, 3.55, 0);
          roof.castShadow = true;
          cabin.add(backWall, sideWallA, sideWallB, roof);
          detailGroup.add(cabin);
          obstacles.push({
            x: def.x + side * 6.8,
            z: def.z - 3.2,
            radius: 3.1,
            height: ry + 3.8,
          });
        }

        // Central Campfire / Thermal Hearth + Night Lanterns (brighten warmly at dusk/night!)
        const hearthRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.24, 8, 16), basaltMat);
        hearthRing.rotation.x = Math.PI / 2;
        hearthRing.position.y = 0.35;
        const lanternMat = new THREE.MeshStandardMaterial({
          color: 0xffb85c,
          emissive: 0xff8c2b,
          emissiveIntensity: 1.35,
          roughness: 0.25,
        });
        lanternMats.push(lanternMat);
        disposables.push(lanternMat);
        const emberCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), lanternMat);
        emberCore.position.y = 0.58;
        const campLight = new THREE.PointLight(0xff9c48, 4.2, 26, 1.6);
        campLight.position.set(0, 2.2, 0);
        lanternLights.push(campLight);
        detailGroup.add(hearthRing, emberCore, campLight);

        // Tall Faction Banner Mast visible from across the open world
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 12.5, 8), steelMat);
        mast.position.set(-4.2, 6.25, 4.2);
        const flag = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.12), bannerMat);
        flag.position.set(-2.6, 11.1, 4.2);
        detailGroup.add(mast, flag);

        // Settlement purifier/rest hearth heals & warms player!
        purifiers.push(rPos.clone());
      } else if (def.category === 'underground') {
        // Accessible Recessed Sub-Level Underground Vault / Blast-Door Bunker!
        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.2, 5.4), concreteMat);
        frameTop.position.set(0, 4.4, -2.5);
        frameTop.castShadow = true;
        const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.6, 5.4), concreteMat);
        pillarL.position.set(-3.4, 2.3, -2.5);
        const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.6, 5.4), concreteMat);
        pillarR.position.set(3.4, 2.3, -2.5);
        const backChamber = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.8, 0.7), gunmetalMat);
        backChamber.position.set(0, 2.4, -5.2);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.45, 0.3), hazardMat);
        stripe.position.set(0, 3.65, 0.28);
        const vaultLanternMat = new THREE.MeshStandardMaterial({
          color: regAccent,
          emissive: regAccent,
          emissiveIntensity: 1.25,
        });
        lanternMats.push(vaultLanternMat);
        disposables.push(vaultLanternMat);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.25), vaultLanternMat);
        lamp.position.set(0, 3.2, -1.5);
        const vLight = new THREE.PointLight(regAccent, 3.6, 20, 1.8);
        vLight.position.set(0, 2.8, -1.8);
        lanternLights.push(vLight);
        detailGroup.add(frameTop, pillarL, pillarR, backChamber, stripe, lamp, vLight);
        obstacles.push({ x: def.x - 3.4, z: def.z - 2.5, radius: 1.6, height: ry + 5 });
        obstacles.push({ x: def.x + 3.4, z: def.z - 2.5, radius: 1.6, height: ry + 5 });
        obstacles.push({ x: def.x, z: def.z - 5.2, radius: 2.5, height: ry + 5 });
      } else {
        // Industrial / Ruins / Wilderness Landmark Complex with Recon Beacon Tower
        const base = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8.8, 0.5, 14), concreteMat);
        base.position.y = 0.25;
        base.receiveShadow = true;
        const spire = new THREE.Mesh(new THREE.BoxGeometry(3.8, 11.5, 3.8), def.category === 'industrial' ? gunmetalMat : facadeMat);
        spire.position.set(-3.2, 5.75, -3.2);
        spire.castShadow = true;
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 8.5, 8), steelMat);
        antenna.position.set(-3.2, 15.2, -3.2);
        const topLampMat = new THREE.MeshStandardMaterial({
          color: regAccent,
          emissive: regAccent,
          emissiveIntensity: 1.4,
        });
        lanternMats.push(topLampMat);
        disposables.push(topLampMat);
        const topOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), topLampMat);
        topOrb.position.set(-3.2, 19.6, -3.2);
        detailGroup.add(base, spire, antenna, topOrb);
        obstacles.push({ x: def.x - 3.2, z: def.z - 3.2, radius: 2.6, height: ry + 12 });
      }

      // Interactive Regional Story / Sabotage / Puzzle Console Site
      if (def.siteTitle) {
        const sx = def.x + (def.category === 'underground' ? 0 : 2.8);
        const sz = def.z + (def.category === 'underground' ? -2.2 : 2.6);
        const sy = getGroundY(sx, sz);
        sitePos = new THREE.Vector3(sx, sy, sz);
        const cons = new THREE.Group();
        cons.position.set(sx - def.x, sy - ry, sz - def.z);
        const cBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.8), gunmetalMat);
        cBase.position.y = 0.68;
        cBase.castShadow = true;
        siteBeaconMat = new THREE.MeshStandardMaterial({
          color: regAccent,
          emissive: regAccent,
          emissiveIntensity: 1.25,
          roughness: 0.2,
        });
        disposables.push(siteBeaconMat);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.1), siteBeaconMat);
        screen.position.set(0, 1.32, 0.42);
        cons.add(cBase, screen);
        detailGroup.add(cons);
      }

      // Living Region NPC with Daily Routine Patrol & Settlement Idle Behavior!
      if (def.npcName) {
        const nx = def.x + 2.2;
        const nz = def.z + 4.4;
        const ny = getGroundY(nx, nz);
        npcPos = new THREE.Vector3(nx, ny, nz);
        npcHomePos = npcPos.clone();
        npcRig = buildHumanRig({
          jacketColor: rIdx % 2 === 0 ? 0x384654 : 0x4c3a32,
          armorColor: 0x262e38,
          pantsColor: 0x1d2229,
          skinColor: rIdx % 2 === 0 ? 0xd2a484 : 0x8e5e44,
          hairColor: rIdx % 2 === 0 ? 0x221b17 : 0x5c4c40,
          scarfColor: regAccent,
          accentColor: regAccent,
          hairStyle: rIdx % 2 === 0 ? 'bob' : 'short_swept',
          tacticalGear: def.category !== 'settlement',
        });
        npcGroup = new THREE.Group();
        npcGroup.position.copy(npcPos);
        npcGroup.add(npcRig.root);
        const nRing = new THREE.Mesh(
          new THREE.RingGeometry(0.85, 1.02, 24),
          new THREE.MeshBasicMaterial({
            color: regAccent,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        nRing.rotation.x = -Math.PI / 2;
        nRing.position.y = 0.08;
        npcGroup.add(nRing);
        group.add(npcGroup);
      }

      group.add(detailGroup);
    }

    regions.push({
      def,
      pos: rPos,
      detailGroup,
      sitePos,
      siteActivated: false,
      siteBeaconMat,
      npcPos,
      npcGroup,
      npcRig,
      npcHomePos,
      npcPatrolAngle: rIdx * 1.4,
      lanternLights,
      lanternMats,
    });
  }

  // Physical Overhead Zipline Routes connecting outer settlements/ridges to the central basin!
  const zipDefs = WORLD_ZIPLINES[worldId] ?? [];
  const cableMat = new THREE.MeshBasicMaterial({ color: 0xb8d4e8 });
  disposables.push(cableMat);
  for (const zd of zipDefs) {
    const sy = getGroundY(zd.startX, zd.startZ);
    const ey = getGroundY(zd.endX, zd.endZ);
    const startPos = new THREE.Vector3(zd.startX, sy, zd.startZ);
    const endPos = new THREE.Vector3(zd.endX, ey, zd.endZ);

    for (const [px, py, pz, topH] of [
      [zd.startX, sy, zd.startZ, 6.2],
      [zd.endX, ey, zd.endZ, 4.2],
    ] as Array<[number, number, number, number]>) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, topH, 8), steelMat);
      pylon.position.set(px, py + topH * 0.5, pz);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 16), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(px, py + topH - 0.3, pz);
      group.add(pylon, collar);
    }

    const pA = new THREE.Vector3(zd.startX, sy + 5.9, zd.startZ);
    const pB = new THREE.Vector3(zd.endX, ey + 3.9, zd.endZ);
    const cableLen = pA.distanceTo(pB);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, cableLen, 6), cableMat);
    cable.position.copy(pA).lerp(pB, 0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
    group.add(cable);
    ziplines.push({ def: zd, startPos, endPos });
  }

  // Dynamic Random World Encounter Beacon (repositioned on demand by WorldSimulationEngine)
  const encounterGroup = new THREE.Group();
  encounterGroup.visible = false;
  const encVolMat = createVolumetricLightMaterial(0xffb84c, 0.24);
  volMaterials.push(encVolMat);
  const encBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.4, 24, 12, 1, true), encVolMat);
  encBeam.position.y = 12;
  const encRingMat = new THREE.MeshBasicMaterial({
    color: 0xffb84c,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const encRing = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.25, 28), encRingMat);
  encRing.rotation.x = -Math.PI / 2;
  encRing.position.y = 0.12;
  encounterGroup.add(encBeam, encRing);
  group.add(encounterGroup);
  disposables.push(encRingMat);

  // Optional Elden Ring-style World Boss / Dungeon Warden Summon Altar in the outer frontier!
  const worldBossDef = OPTIONAL_WORLD_BOSSES[worldId];
  const wby = getGroundY(worldBossDef.x, worldBossDef.z);
  const worldBossPos = new THREE.Vector3(worldBossDef.x, wby, worldBossDef.z);
  let worldBossSummoned = false;
  const wbAltarGroup = new THREE.Group();
  wbAltarGroup.position.copy(worldBossPos);
  const wbPlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 0.55, 12), basaltMat);
  wbPlinth.position.y = 0.28;
  const wbRingMat = new THREE.MeshBasicMaterial({
    color: worldBossDef.tint,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wbRing = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.35, 32), wbRingMat);
  wbRing.rotation.x = -Math.PI / 2;
  wbRing.position.y = 0.1;
  const wbObeliskMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e28,
    emissive: worldBossDef.tint,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const wbObelisk = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), wbObeliskMat);
  wbObelisk.position.y = 2.1;
  wbAltarGroup.add(wbPlinth, wbRing, wbObelisk);
  group.add(wbAltarGroup);
  disposables.push(wbRingMat, wbObeliskMat);

  // 8 Breakable Supply Crates (smash with Melee/Ranged/Abilities for HP, Energy & Scrap!)
  const crateCoords: Array<{ x: number; z: number; reward: 'med' | 'energy' | 'scrap' }> = [
    { x: -6.5, z: 36, reward: 'scrap' },
    { x: 6.5, z: 35, reward: 'med' },
    { x: -15, z: 16, reward: 'energy' },
    { x: 16, z: 14, reward: 'scrap' },
    { x: -24, z: -14, reward: 'med' },
    { x: 24, z: -12, reward: 'energy' },
    { x: -12, z: -32, reward: 'scrap' },
    { x: 12, z: -30, reward: 'med' },
  ];
  const crateGeo = new THREE.BoxGeometry(1.15, 1.05, 1.15);
  const strapGeo = new THREE.BoxGeometry(1.2, 0.14, 1.2);
  crateCoords.forEach((cc, idx) => {
    const gy = getGroundY(cc.x, cc.z);
    const cg = new THREE.Group();
    cg.position.set(cc.x, gy, cc.z);
    cg.rotation.y = idx * 0.45;
    const body = new THREE.Mesh(crateGeo, woodBoxMat);
    body.position.y = 0.54;
    body.castShadow = true;
    body.receiveShadow = true;
    const band = new THREE.Mesh(strapGeo, cc.reward === 'med' ? bioMat : cc.reward === 'energy' ? gunmetalMat : hazardMat);
    band.position.y = 0.54;
    cg.add(body, band);
    group.add(cg);
    destructibles.push({
      id: idx + 1,
      pos: new THREE.Vector3(cc.x, gy, cc.z),
      mesh: cg,
      hp: 22,
      broken: false,
      rewardKind: cc.reward,
    });
  });
  disposables.push(crateGeo, strapGeo);

  // World-Specific Physics-Interactive Debris seated cleanly onto terrain
  const debrisMat =
    worldId === 'whiteout'
      ? iceMat
      : worldId === 'inferno'
        ? basaltMat
        : worldId === 'drowning' || worldId === 'warfront' || worldId === 'singularity'
          ? gunmetalMat
          : concreteMat;
  const debrisGeo =
    worldId === 'whiteout'
      ? new THREE.OctahedronGeometry(0.88, 0)
      : worldId === 'drowning'
        ? new THREE.CylinderGeometry(0.58, 0.58, 1.35, 10)
        : worldId === 'warfront' || worldId === 'singularity'
          ? new THREE.BoxGeometry(1.25, 0.95, 1.25)
          : worldId === 'voidfall'
            ? new THREE.ConeGeometry(0.75, 1.65, 5)
            : new THREE.DodecahedronGeometry(0.85, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + worldId.length * 0.37;
    const dist = 14 + (i % 3) * 11;
    const dx = Math.cos(a) * dist;
    const dz = Math.sin(a) * dist - 4;
    const gy = getGroundY(dx, dz);
    const mesh = new THREE.Mesh(debrisGeo, debrisMat);
    mesh.position.set(dx, gy + 0.85, dz);
    mesh.scale.set(0.9 + (i % 3) * 0.22, 0.8 + (i % 2) * 0.3, 0.95);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    debris.push({
      id: 100 + i,
      mesh,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      radius: 0.9,
      mass: 1.2,
      liftedTimer: 0,
      thrownByPlayer: false,
    });
  }
  disposables.push(debrisGeo);

  // Shared Hazard Meteor & Shockwave Geometries
  const meteorGeo = new THREE.DodecahedronGeometry(1.55, 1);
  const meteorMat = new THREE.MeshStandardMaterial({
    color: 0x2a1b19,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 2.0,
    roughness: 0.55,
  });
  const warnOuterGeo = new THREE.RingGeometry(0.92, 1.0, 32);
  const warnInnerGeo = new THREE.CircleGeometry(1.0, 28);
  const warnOuterMat = new THREE.MeshBasicMaterial({
    color: atmosphere.accentHex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const warnInnerMat = new THREE.MeshBasicMaterial({
    color: atmosphere.accentHex,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shockGeo = new THREE.RingGeometry(0.75, 1.0, 32);
  disposables.push(meteorGeo, meteorMat, warnOuterGeo, warnInnerGeo, warnOuterMat, warnInnerMat, shockGeo);

  function spawnShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration = 0.55): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(shockGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    const gy = Math.max(pos.y, getGroundY(pos.x, pos.z));
    mesh.position.set(pos.x, gy + 0.1, pos.z);
    mesh.scale.set(0.5, 0.5, 1);
    group.add(mesh);
    shockwaves.push({ mesh, timer: 0, duration, maxScale: maxRadius });
  }

  function spawnMeteor(target: THREE.Vector3, radius = 5.5): void {
    const gy = getGroundY(target.x, target.z);
    const tPos = new THREE.Vector3(target.x, gy, target.z);
    const startPos = new THREE.Vector3(tPos.x + (Math.random() - 0.5) * 16, gy + 46, tPos.z - 14);
    const mesh = new THREE.Mesh(meteorGeo, meteorMat);
    mesh.position.copy(startPos);
    group.add(mesh);

    const ringMesh = new THREE.Mesh(warnOuterGeo, warnOuterMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(tPos.x, gy + 0.09, tPos.z);
    ringMesh.scale.set(radius, radius, 1);
    group.add(ringMesh);

    const innerRingMesh = new THREE.Mesh(warnInnerGeo, warnInnerMat);
    innerRingMesh.rotation.x = -Math.PI / 2;
    innerRingMesh.position.set(tPos.x, gy + 0.08, tPos.z);
    innerRingMesh.scale.set(0.1, 0.1, 1);
    group.add(innerRingMesh);

    meteors.push({
      targetPos: tPos,
      mesh,
      ringMesh,
      innerRingMesh,
      startPos,
      timer: 0,
      duration: 2.1,
      radius,
      impacted: false,
    });
  }

  return {
    worldId,
    atmosphere,
    group,
    obstacles,
    platforms,
    debris,
    relays,
    purifiers,
    jumpPads,
    meteors,
    shockwaves,
    lasers,
    loreTerminals,
    salvageCaches,
    purgeNodes,
    destructibles,
    regions,
    ziplines,
    worldBossDef,
    worldBossPos,
    get worldBossSummoned() {
      return worldBossSummoned;
    },
    storyBeaconPos,
    get storyBeaconInspected() {
      return storyBeaconInspected;
    },
    fieldNpc: fieldNpcDef,
    fieldNpcPos,
    get fieldNpcTalked() {
      return fieldNpcTalked;
    },
    get fieldNpcVisible() {
      return fieldNpcVisible;
    },
    extractionPos,
    get extractionActive() {
      return extractionActive;
    },
    get cureCratePos() {
      return cureCratePos;
    },
    arenaHalfSize,
    craterCenter,
    spawnPos,
    getGroundY,
    setStoryBeaconInspected(done: boolean) {
      storyBeaconInspected = done;
      sbBeam.visible = !done;
      sbScreenMat.color.setHex(done ? 0x32d68a : 0xffb84c);
      sbScreenMat.emissive.setHex(done ? 0x1ea86a : 0xff9a28);
      sbScreenMat.emissiveIntensity = done ? 0.35 : 1.1;
    },
    setFieldNpcTalked(done: boolean) {
      fieldNpcTalked = done;
      npcRing.visible = !done;
    },
    setFieldNpcVisible(visible: boolean) {
      fieldNpcVisible = visible;
      fieldNpcGroup.visible = visible;
    },
    setRegionSiteActivated(regionId: string, done: boolean) {
      const reg = regions.find((r) => r.def.id === regionId);
      if (!reg) return;
      reg.siteActivated = done;
      if (reg.siteBeaconMat) {
        reg.siteBeaconMat.color.setHex(done ? 0x32f59b : new THREE.Color(reg.def.accent).getHex());
        reg.siteBeaconMat.emissive.setHex(done ? 0x1ea86a : new THREE.Color(reg.def.accent).getHex());
        reg.siteBeaconMat.emissiveIntensity = done ? 0.45 : 1.25;
      }
    },
    setWorldBossSummoned(done: boolean) {
      worldBossSummoned = done;
      wbObelisk.visible = !done;
      wbRing.visible = !done;
    },
    setEncounterMarker(pos: THREE.Vector3 | null) {
      if (pos) {
        encounterGroup.position.copy(pos);
        encounterGroup.visible = true;
      } else {
        encounterGroup.visible = false;
      }
    },
    updateStreamingAndLife(dt: number, elapsed: number, playerPos: THREE.Vector3, nightFactor: number) {
      for (const reg of regions) {
        if (reg.def.category !== 'citadel') {
          const dist = Math.hypot(playerPos.x - reg.pos.x, playerPos.z - reg.pos.z);
          // Distance-based Open-World Region LOD Streaming
          reg.detailGroup.visible = dist < 168;
          const lMult = 0.45 + nightFactor * 1.45;
          for (const pl of reg.lanternLights) {
            pl.intensity = (reg.def.category === 'settlement' ? 4.0 : 3.2) * lMult;
          }
          for (const lm of reg.lanternMats) {
            lm.emissiveIntensity = 0.8 + nightFactor * 1.1;
          }
        }
        // Living Settlement NPC Daily Routine: patrol camp loop during day, warm by campfire at night!
        if (reg.npcGroup && reg.npcRig && reg.npcHomePos && reg.npcPos) {
          const distNpc = Math.hypot(playerPos.x - reg.npcPos.x, playerPos.z - reg.npcPos.z);
          reg.npcGroup.visible = distNpc < 145;
          if (reg.npcGroup.visible) {
            if (distNpc < 5.5) {
              // Turn naturally toward Kael when player approaches to speak
              const faceYaw = Math.atan2(playerPos.x - reg.npcPos.x, playerPos.z - reg.npcPos.z);
              reg.npcGroup.rotation.y = THREE.MathUtils.lerp(reg.npcGroup.rotation.y, faceYaw, Math.min(1, dt * 6));
              reg.npcRig.legL.rotation.x = 0;
              reg.npcRig.legR.rotation.x = 0;
              reg.npcRig.chest.position.y = 0.24 + Math.sin(elapsed * 2.1) * 0.009;
            } else {
              // Daily routine: gentle patrol radius shrinks toward hearth/campfire at night
              const patrolRadius = nightFactor > 0.5 ? 1.8 : 4.2;
              reg.npcPatrolAngle += dt * (nightFactor > 0.5 ? 0.22 : 0.38);
              const tx = reg.pos.x + Math.cos(reg.npcPatrolAngle) * patrolRadius;
              const tz = reg.pos.z + Math.sin(reg.npcPatrolAngle) * patrolRadius;
              const dx = tx - reg.npcPos.x;
              const dz = tz - reg.npcPos.z;
              const stepDist = Math.hypot(dx, dz);
              if (stepDist > 0.15) {
                const moveSpd = Math.min(stepDist, dt * 1.55);
                reg.npcPos.x += (dx / stepDist) * moveSpd;
                reg.npcPos.z += (dz / stepDist) * moveSpd;
                reg.npcPos.y = getGroundY(reg.npcPos.x, reg.npcPos.z);
                reg.npcGroup.position.copy(reg.npcPos);
                reg.npcGroup.rotation.y = Math.atan2(dx, dz);
                const stride = Math.sin(elapsed * 5.2 + reg.npcPatrolAngle) * 0.42;
                reg.npcRig.legL.rotation.x = stride;
                reg.npcRig.legR.rotation.x = -stride;
                reg.npcRig.armL.rotation.x = -stride * 0.6;
                reg.npcRig.armR.rotation.x = stride * 0.6;
              }
            }
          }
        }
      }
      if (encounterGroup.visible) {
        const s = 1 + Math.sin(elapsed * 4.5) * 0.1;
        encRing.scale.set(s, s, 1);
      }
    },
    setExtractionActive(active: boolean, accentHex?: number) {
      extractionActive = active;
      extractionGroup.visible = active;
      if (accentHex !== undefined) {
        extDiscMat.color.setHex(accentHex);
        extVolMat.uniforms.uColor.value.setHex(accentHex);
      }
    },
    setCureCratePos(pos: { x: number; z: number } | null) {
      if (pos) {
        const gy = getGroundY(pos.x, pos.z);
        cureCratePos = new THREE.Vector3(pos.x, gy, pos.z);
        cureCrateGroup.position.set(pos.x, gy, pos.z);
        cureCrateGroup.visible = true;
      } else {
        cureCratePos = null;
        cureCrateGroup.visible = false;
      }
    },
    setReflectionsEnabled(enabled: boolean) {
      for (const r of planarReflectors) r.setEnabled(enabled);
    },
    spawnMeteor,
    spawnShockwave,
    update(dt, elapsed, timeSlowPos, onMeteorImpact) {
      skyLandmark.rotation.y += dt * (worldId === 'singularity' || worldId === 'voidfall' ? 0.1 : 0.015);

      for (const vm of volMaterials) {
        vm.uniforms.uTime.value = elapsed;
      }
      for (const pr of planarReflectors) {
        pr.update(elapsed);
      }
      for (const fc of fireClusters) {
        fc.update(elapsed);
      }
      for (const lm of lavaMaterials) {
        lm.uniforms.uTime.value = elapsed;
      }
      for (const fm of floatingMonoliths) {
        fm.mesh.position.y = fm.baseY + Math.sin(elapsed * 0.9 + fm.phase) * 0.85;
      }

      if (fieldNpcVisible) {
        fieldNpcRig.chest.position.y = 0.24 + Math.sin(elapsed * 1.9) * 0.008;
        fieldNpcRig.head.rotation.y = Math.sin(elapsed * 0.75) * 0.14;
        fieldNpcRig.armL.rotation.z = 0.07 + Math.sin(elapsed * 1.3) * 0.02;
        fieldNpcRig.armR.rotation.z = -0.07 - Math.sin(elapsed * 1.3) * 0.02;
        if (fieldNpcDef.isHologram) {
          fieldNpcRig.root.position.y = 0.16 + Math.sin(elapsed * 2.2) * 0.04;
        }
        if (npcRing.visible) {
          const pulse = 1 + Math.sin(elapsed * 3.4) * 0.08;
          npcRing.scale.set(pulse, pulse, 1);
        }
      }

      for (const lt of loreTerminals) {
        lt.crystal.rotation.y += dt * 1.6;
        lt.crystal.position.y = 1.65 + Math.sin(elapsed * 2.4 + lt.loreIndex) * 0.14;
        if (lt.discovered) {
          (lt.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.22;
        }
      }
      for (const sc of salvageCaches) {
        if (!sc.collected) {
          sc.mesh.children[0].rotation.y += dt * 1.3;
          sc.mesh.children[0].position.y = 0.52 + Math.sin(elapsed * 2.8 + sc.id) * 0.1;
        }
      }
      for (const pn of purgeNodes) {
        if (!pn.purged) {
          const pulse = 1 + Math.sin(elapsed * 4.2 + pn.id) * 0.09;
          pn.mesh.scale.setScalar(pulse);
          pn.mesh.rotation.y += dt * 0.7;
        }
      }
      if (extractionActive) extDisc.rotation.z += dt * 2.6;
      if (cureCrateGroup.visible) cureBox.rotation.y += dt * 1.6;

      for (const r of relays) {
        const speed = r.stabilized ? 2.2 : 0.7 + r.progress * 1.3;
        if (r.ringOuter) r.ringOuter.rotation.z += dt * speed;
        if (r.ringInner) r.ringInner.rotation.x -= dt * speed * 1.25;
        if (r.core) r.core.rotation.y += dt * speed;
        const bm = r.beam.material as THREE.MeshBasicMaterial;
        if (r.stabilized) {
          bm.color.setHex(0x32f59b);
          bm.opacity = 0.16 + Math.sin(elapsed * 3) * 0.04;
        } else {
          bm.color.setHex(r.progress > 0 ? 0x2de2ff : atmosphere.accentHex);
          bm.opacity = 0.14 + r.progress * 0.18 + Math.sin(elapsed * 4) * 0.03;
        }
      }

      centerCoreMat.emissiveIntensity =
        (worldId === 'inferno' ? 1.45 : 0.8) + Math.sin(elapsed * 2.3) * 0.22;

      for (const l of lasers) {
        l.angle += dt * l.speed;
        l.pivot.rotation.y = l.angle;
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        let timeScale = 1.0;
        if (timeSlowPos && m.targetPos.distanceTo(timeSlowPos) < 16) timeScale = 0.25;
        m.timer += dt * timeScale;
        const t = Math.min(1, m.timer / m.duration);
        m.mesh.position.lerpVectors(m.startPos, m.targetPos, t * t);
        m.mesh.rotation.x += dt * 4.2;
        m.mesh.rotation.z += dt * 3.1;
        const innerScale = Math.max(0.1, t * m.radius);
        m.innerRingMesh.scale.set(innerScale, innerScale, 1);

        if (t >= 1 && !m.impacted) {
          m.impacted = true;
          group.remove(m.mesh, m.ringMesh, m.innerRingMesh);
          meteors.splice(i, 1);
          spawnShockwave(m.targetPos, atmosphere.accentHex, m.radius * 1.35, 0.55);
          onMeteorImpact(m.targetPos, m.radius);
        }
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.timer += dt;
        const t = Math.min(1, sw.timer / sw.duration);
        const s = 0.5 + (sw.maxScale - 0.5) * (1 - Math.pow(1 - t, 2));
        sw.mesh.scale.set(s, s, 1);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.82;
        if (t >= 1) {
          group.remove(sw.mesh);
          (sw.mesh.material as THREE.Material).dispose();
          shockwaves.splice(i, 1);
        }
      }
    },
    dispose() {
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      for (const vm of volMaterials) {
        try {
          vm.dispose();
        } catch {
          // ignore
        }
      }
      for (const pr of planarReflectors) {
        try {
          pr.dispose();
        } catch {
          // ignore
        }
      }
      for (const fc of fireClusters) {
        try {
          fc.dispose();
        } catch {
          // ignore
        }
      }
    },
  };
}
