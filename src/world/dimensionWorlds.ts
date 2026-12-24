import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { ArchitectBlock, PhysicsDebris, PlayableDimensionId } from '../types.js';
import type { ObstacleCylinder } from './havenWorld.js';
import type { ActiveMeteor, FractureRelayNode, ShockwaveRing } from './impactWorld.js';

export interface WorldAtmosphereConfig {
  skyZenith: string;
  skyHorizon: string;
  skyGround: string;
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
  loreIndex: number; // 0..2 within this world's LORE_LOGS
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
  extractionPos: THREE.Vector3;
  extractionActive: boolean;
  cureCratePos: THREE.Vector3 | null;
  arenaHalfSize: number;
  craterCenter: THREE.Vector3;
  spawnPos: THREE.Vector3;
  setExtractionActive(active: boolean): void;
  setCureCratePos(pos: { x: number; z: number } | null): void;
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
    skyZenith: '#1e121e',
    skyHorizon: '#8f3d22',
    skyGround: '#180f12',
    fogColor: '#4c241b',
    fogDensity: 0.0082,
    hemiSky: 0xffb48a,
    hemiGround: 0x2d1f26,
    hemiIntensity: 1.3,
    sunColor: 0xffc99e,
    sunIntensity: 2.55,
    rimColor: 0xff6b2e,
    weather: 'embers',
    gravityScale: 1.0,
    hazardKind: 'meteors',
    envLabel: 'SUIT INTEGRITY',
    bossName: 'COLOSSAL SYMBIOTE BEHEMOTH',
    bossTint: 0xff2e5b,
    bossScale: 1.0,
    accentHex: 0xff8a2b,
  },
  whiteout: {
    skyZenith: '#15314d',
    skyHorizon: '#98cbe8',
    skyGround: '#243c52',
    fogColor: '#6ca0c2',
    fogDensity: 0.0105,
    hemiSky: 0xd9f2ff,
    hemiGround: 0x3b5975,
    hemiIntensity: 1.55,
    sunColor: 0xeaf7ff,
    sunIntensity: 2.2,
    rimColor: 0x62d6ff,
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
    skyZenith: '#200a08',
    skyHorizon: '#a83010',
    skyGround: '#1c0805',
    fogColor: '#591c0e',
    fogDensity: 0.009,
    hemiSky: 0xff8c5a,
    hemiGround: 0x38120c,
    hemiIntensity: 1.35,
    sunColor: 0xffa468,
    sunIntensity: 2.7,
    rimColor: 0xff3b14,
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
    skyZenith: '#051a30',
    skyHorizon: '#16658c',
    skyGround: '#041320',
    fogColor: '#0e4969',
    fogDensity: 0.011,
    hemiSky: 0x5ed4ff,
    hemiGround: 0x0d2b40,
    hemiIntensity: 1.45,
    sunColor: 0x8be9ff,
    sunIntensity: 2.0,
    rimColor: 0x26f7d2,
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
    skyZenith: '#09061a',
    skyHorizon: '#3c1e6e',
    skyGround: '#070412',
    fogColor: '#241447',
    fogDensity: 0.0075,
    hemiSky: 0xc292ff,
    hemiGround: 0x1c1238,
    hemiIntensity: 1.35,
    sunColor: 0xe6d4ff,
    sunIntensity: 2.3,
    rimColor: 0xb64cff,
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
    skyZenith: '#0b211a',
    skyHorizon: '#2a6b4e',
    skyGround: '#0c1c14',
    fogColor: '#1b4736',
    fogDensity: 0.0092,
    hemiSky: 0x7effbf,
    hemiGround: 0x1d3324,
    hemiIntensity: 1.4,
    sunColor: 0xc8ffde,
    sunIntensity: 2.25,
    rimColor: 0x32f59b,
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
    skyZenith: '#1c1f24',
    skyHorizon: '#78694c',
    skyGround: '#1a1814',
    fogColor: '#4f483a',
    fogDensity: 0.0085,
    hemiSky: 0xe6d8b8,
    hemiGround: 0x2e2a22,
    hemiIntensity: 1.35,
    sunColor: 0xffe4b5,
    sunIntensity: 2.5,
    rimColor: 0xe8c454,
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
    skyZenith: '#090914',
    skyHorizon: '#2a1640',
    skyGround: '#080810',
    fogColor: '#161129',
    fogDensity: 0.0078,
    hemiSky: 0x8ca8ff,
    hemiGround: 0x1d142e,
    hemiIntensity: 1.4,
    sunColor: 0xd4e4ff,
    sunIntensity: 2.35,
    rimColor: 0xff3b7d,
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

function makeProceduralGroundTexture(worldId: PlayableDimensionId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<PlayableDimensionId, { bg: string; crack: string; accent: string }> = {
    impact: { bg: '#302420', crack: '#19110f', accent: '#d94c1a' },
    whiteout: { bg: '#c8e4f5', crack: '#7ea8c4', accent: '#eaf8ff' },
    inferno: { bg: '#211514', crack: '#ff4818', accent: '#ff9030' },
    drowning: { bg: '#113a4f', crack: '#0a2533', accent: '#2ee3d4' },
    voidfall: { bg: '#19122e', crack: '#5c2aa8', accent: '#c07aff' },
    extinction: { bg: '#1c3322', crack: '#112116', accent: '#36e08b' },
    warfront: { bg: '#38342d', crack: '#221f1a', accent: '#a89158' },
    singularity: { bg: '#121424', crack: '#24294a', accent: '#ff3b7d' },
  };
  const pal = palettes[worldId];
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 256, 256);

  // Surface noise & tactical tiles
  ctx.strokeStyle = pal.crack;
  ctx.lineWidth = 3;
  if (worldId === 'singularity' || worldId === 'warfront') {
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      const x = (i * 47) % 256;
      const y = (i * 83) % 256;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 28, y + ((i % 3) - 1) * 24);
      ctx.lineTo(x + 54, y + ((i % 2) ? 18 : -16));
      ctx.stroke();
    }
  }

  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 42; i++) {
    const x = (i * 61 + 13) % 256;
    const y = (i * 37 + 29) % 256;
    ctx.fillRect(x, y, 4 + (i % 6), 4 + (i % 4));
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

export function createDimensionWorld(
  worldId: PlayableDimensionId,
  assets: LoadedAssets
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
  const arenaHalfSize = 68;
  const craterCenter = new THREE.Vector3(0, 0, 0);
  const spawnPos = new THREE.Vector3(0, 0, 44);
  const extractionPos = new THREE.Vector3(0, 0, -54);
  let extractionActive = false;
  let cureCratePos: THREE.Vector3 | null = null;
  const disposables: Array<{ dispose: () => void }> = [];

  // Ground Plane
  const groundTex =
    worldId === 'impact' ? assets.textures.impactGround : makeProceduralGroundTexture(worldId);
  if (worldId !== 'impact') disposables.push(groundTex);

  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    color: 0xffffff,
    roughness: worldId === 'whiteout' ? 0.35 : worldId === 'singularity' ? 0.3 : 0.78,
    metalness: worldId === 'singularity' ? 0.55 : 0.16,
  });
  const groundGeo = new THREE.PlaneGeometry(200, 200);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  disposables.push(groundGeo, groundMat);

  // Central Biome Landmark / Boss Arena Focus
  const centerRimMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    roughness: 0.72,
    metalness: 0.35,
  });
  const centerCoreMat = new THREE.MeshStandardMaterial({
    color: atmosphere.accentHex,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 1.75,
    roughness: 0.25,
  });
  const centerRim = new THREE.Mesh(new THREE.TorusGeometry(10.5, 1.25, 10, 32), centerRimMat);
  centerRim.rotation.x = Math.PI / 2;
  centerRim.position.y = 0.18;
  const centerCore = new THREE.Mesh(new THREE.CircleGeometry(9.4, 28), centerCoreMat);
  centerCore.rotation.x = -Math.PI / 2;
  centerCore.position.y = 0.04;
  group.add(centerRim, centerCore);
  disposables.push(centerRimMat, centerCoreMat);

  // Biome-Specific Composite 3D Architecture & Environmental Storytelling
  const bldMat = new THREE.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    color:
      worldId === 'whiteout'
        ? 0xbce6ff
        : worldId === 'inferno'
          ? 0x8f5548
          : worldId === 'drowning'
            ? 0x529cb8
            : worldId === 'voidfall'
              ? 0x7b5aa8
              : worldId === 'extinction'
                ? 0x5c8c68
                : worldId === 'warfront'
                  ? 0xa89b7e
                  : worldId === 'singularity'
                    ? 0x62739e
                    : 0xffffff,
    roughness: worldId === 'whiteout' ? 0.28 : 0.58,
    metalness: worldId === 'singularity' ? 0.72 : 0.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: atmosphere.accentHex,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.22,
  });
  disposables.push(bldMat, trimMat);

  const structureLayouts: Array<{ x: number; z: number; w: number; h: number; d: number; tilt: number; rotY: number }> = [
    { x: -23, z: -6, w: 6.5, h: 18, d: 6.5, tilt: 0.12, rotY: 0.3 },
    { x: 24, z: -4, w: 7, h: 22, d: 6, tilt: -0.1, rotY: -0.4 },
    { x: -18, z: -32, w: 7, h: 24, d: 7, tilt: 0.08, rotY: 0.2 },
    { x: 20, z: -34, w: 6.5, h: 20, d: 6.5, tilt: -0.12, rotY: 0.5 },
    { x: -28, z: 24, w: 7, h: 16, d: 6, tilt: 0.08, rotY: -0.2 },
    { x: 28, z: 26, w: 7, h: 19, d: 6.5, tilt: -0.09, rotY: 0.15 },
    { x: -56, z: -46, w: 12, h: 40, d: 12, tilt: 0.1, rotY: 0.2 },
    { x: -24, z: -62, w: 14, h: 46, d: 11, tilt: 0.12, rotY: 0.1 },
    { x: 18, z: -64, w: 12, h: 42, d: 12, tilt: -0.1, rotY: -0.25 },
    { x: 54, z: -48, w: 13, h: 48, d: 12, tilt: -0.13, rotY: 0.35 },
    { x: -62, z: 2, w: 11, h: 36, d: 13, tilt: 0.07, rotY: -0.15 },
    { x: 62, z: 4, w: 12, h: 44, d: 12, tilt: -0.08, rotY: 0.22 },
    { x: -54, z: 50, w: 12, h: 34, d: 11, tilt: -0.1, rotY: 0.4 },
    { x: 52, z: 52, w: 13, h: 38, d: 12, tilt: 0.09, rotY: -0.3 },
  ];

  for (let idx = 0; idx < structureLayouts.length; idx++) {
    const b = structureLayouts[idx];
    const sGroup = new THREE.Group();
    sGroup.position.set(b.x, 0, b.z);
    sGroup.rotation.y = b.rotY;

    if (worldId === 'whiteout' && idx % 2 === 0) {
      // Composite Glacial Crystal Spire
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x9ce3ff,
        emissive: 0x1a6894,
        emissiveIntensity: 0.45,
        roughness: 0.14,
        metalness: 0.25,
      });
      const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.65, b.h, 6), iceMat);
      mainSpire.position.y = b.h * 0.5;
      const sideShard = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.4, b.h * 0.55, 5), iceMat);
      sideShard.position.set(b.w * 0.35, b.h * 0.28, 0);
      sideShard.rotation.z = -0.35;
      sGroup.add(mainSpire, sideShard);
      disposables.push(iceMat);
    } else if (worldId === 'extinction' && idx % 2 === 0) {
      // Composite Alien Bioluminescent Canopy Tree
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.88, metalness: 0.05 });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0x1c7548,
        emissive: 0x22d682,
        emissiveIntensity: 0.7,
        roughness: 0.4,
      });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, b.h * 0.65, 8), trunkMat);
      trunk.position.y = b.h * 0.32;
      const cap1 = new THREE.Mesh(new THREE.DodecahedronGeometry(b.w * 0.65, 0), canopyMat);
      cap1.position.y = b.h * 0.68;
      cap1.scale.set(1.2, 0.62, 1.2);
      const pod = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), trimMat);
      pod.position.set(1.8, b.h * 0.56, 0);
      sGroup.add(trunk, cap1, pod);
      disposables.push(trunkMat, canopyMat);
    } else if (worldId === 'voidfall') {
      // Floating Inverted Monolith with underside crystal
      const floatY = 3.2 + (idx % 3) * 2.2;
      const block = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h * 0.75, b.d), bldMat);
      block.position.y = floatY + b.h * 0.38;
      block.rotation.set(b.tilt, 0, -b.tilt);
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.45, 4.5, 5), trimMat);
      crystal.rotation.x = Math.PI;
      crystal.position.y = floatY - 1.8;
      sGroup.add(block, crystal);
    } else {
      // Composite Futuristic Structure with Trim & Crown
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bldMat);
      body.position.y = b.h * 0.45;
      body.rotation.set(worldId === 'singularity' || worldId === 'warfront' ? 0 : b.tilt, 0, b.tilt * 0.6);
      body.castShadow = Math.hypot(b.x, b.z) < 42;
      body.receiveShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.35, 0.55, b.d + 0.35), trimMat);
      band.position.y = b.h * 0.72;
      sGroup.add(body, band);
    }

    group.add(sGroup);
    obstacles.push({ x: b.x, z: b.z, radius: Math.max(b.w, b.d) * 0.52, height: b.h });
  }

  // World-Specific Interactive Features
  if (worldId === 'voidfall' || worldId === 'drowning' || worldId === 'singularity') {
    // Elevated Walkable Platforms + Jump Pads!
    const platMat = new THREE.MeshStandardMaterial({
      color: 0x222c44,
      emissive: atmosphere.accentHex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.65,
    });
    const padCoords = [
      { x: -16, z: 10 },
      { x: 16, z: 10 },
      { x: 0, z: 22 },
    ];
    for (const pc of padCoords) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.32, 16), trimMat);
      pad.position.set(pc.x, 0.16, pc.z);
      group.add(pad);
      jumpPads.push({ pos: new THREE.Vector3(pc.x, 0, pc.z), radius: 2.3, boostY: 18.5 });
    }
    const platCoords = [
      { x: -14, y: 4.5, z: -18 },
      { x: 14, y: 4.5, z: -18 },
    ];
    for (const pl of platCoords) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.8, 7.5), platMat);
      mesh.position.set(pl.x, pl.y, pl.z);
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
    disposables.push(platMat);
  }

  if (worldId === 'singularity') {
    // Sweeping AI Firewall Laser Beams rotating around central core
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xff2e6b,
      transparent: true,
      opacity: 0.82,
    });
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.15, 0);
    const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 24, 8);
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

  if (worldId === 'inferno') {
    // Glowing Lava Fissure Strips
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xff420e,
      emissive: 0xff5a14,
      emissiveIntensity: 2.1,
      roughness: 0.25,
    });
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 42), lavaMat);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = (i * Math.PI) / 4;
      strip.position.y = 0.03;
      group.add(strip);
    }
    disposables.push(lavaMat);
  }

  // World-Specific Sky Megastructure Landmark (distinct silhouette per world!)
  const landmarkMat = new THREE.MeshStandardMaterial({
    color: atmosphere.accentHex,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.3,
    metalness: 0.6,
    wireframe: worldId === 'singularity' || worldId === 'voidfall',
  });
  const skyLandmark = new THREE.Group();
  if (worldId === 'impact' || worldId === 'voidfall') {
    const brokenRing = new THREE.Mesh(new THREE.TorusGeometry(48, 1.8, 8, 36, Math.PI * 1.35), landmarkMat);
    brokenRing.position.set(0, 42, -25);
    brokenRing.rotation.set(0.55, 0.3, 0.4);
    skyLandmark.add(brokenRing);
  } else if (worldId === 'whiteout') {
    const iceArch = new THREE.Mesh(new THREE.TorusGeometry(36, 2.2, 6, 20, Math.PI), landmarkMat);
    iceArch.position.set(0, 2, -52);
    skyLandmark.add(iceArch);
  } else if (worldId === 'inferno') {
    const calderaCone = new THREE.Mesh(new THREE.ConeGeometry(28, 36, 7, 1, true), landmarkMat);
    calderaCone.position.set(0, 18, -76);
    skyLandmark.add(calderaCone);
  } else if (worldId === 'drowning') {
    for (let j = 0; j < 4; j++) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), landmarkMat);
      dome.position.set((j - 1.5) * 26, 28 + (j % 2) * 6, -34);
      skyLandmark.add(dome);
    }
  } else if (worldId === 'extinction') {
    for (let j = 0; j < 3; j++) {
      const tendril = new THREE.Mesh(new THREE.TorusGeometry(26 + j * 8, 0.9, 6, 22, Math.PI * 0.85), landmarkMat);
      tendril.position.set((j - 1) * 24, 6, -46);
      tendril.rotation.z = j * 0.3 - 0.3;
      skyLandmark.add(tendril);
    }
  } else if (worldId === 'warfront') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(44, 9, 14), bldMat);
    hull.position.set(-18, 22, -68);
    hull.rotation.set(0.18, 0.35, -0.24);
    skyLandmark.add(hull);
  } else if (worldId === 'singularity') {
    const hyper = new THREE.Mesh(new THREE.OctahedronGeometry(14, 0), landmarkMat);
    hyper.position.set(0, 38, -28);
    skyLandmark.add(hyper);
  }
  group.add(skyLandmark);
  disposables.push(landmarkMat);

  // 3 Lore Data Terminals (environmental storytelling & campaign revelations)
  const loreCoords = [
    new THREE.Vector3(-26, 0, 10),
    new THREE.Vector3(26, 0, 8),
    new THREE.Vector3(0, 0, -28),
  ];
  const lorePedMat = new THREE.MeshStandardMaterial({ color: 0x152232, metalness: 0.75, roughness: 0.3 });
  const loreCrysGeo = new THREE.OctahedronGeometry(0.48, 0);
  loreCoords.forEach((lpos, idx) => {
    const lg = new THREE.Group();
    lg.position.copy(lpos);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.1, 8), lorePedMat);
    base.position.y = 0.55;
    const crysMat = new THREE.MeshStandardMaterial({
      color: 0x2de2ff,
      emissive: 0x2de2ff,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    });
    const crystal = new THREE.Mesh(loreCrysGeo, crysMat);
    crystal.position.y = 1.75;
    lg.add(base, crystal);
    group.add(lg);
    loreTerminals.push({ loreIndex: idx, pos: lpos, group: lg, crystal, discovered: false });
    disposables.push(crysMat);
  });
  disposables.push(lorePedMat, loreCrysGeo);

  // 4 Salvage & Bio-Sample Resource Caches
  const cacheCoords = [
    { pos: new THREE.Vector3(-38, 0, 18), isBio: false },
    { pos: new THREE.Vector3(38, 0, 16), isBio: true },
    { pos: new THREE.Vector3(-34, 0, -40), isBio: true },
    { pos: new THREE.Vector3(34, 0, -38), isBio: false },
  ];
  const scrapMat = new THREE.MeshStandardMaterial({
    color: 0xffa834,
    emissive: 0xff8a2b,
    emissiveIntensity: 1.4,
    metalness: 0.6,
    roughness: 0.25,
  });
  const bioMat = new THREE.MeshStandardMaterial({
    color: 0x32f59b,
    emissive: 0x32f59b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  cacheCoords.forEach((c, idx) => {
    const cg = new THREE.Group();
    cg.position.copy(c.pos);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 1.1), c.isBio ? bioMat : scrapMat);
    box.position.y = 0.48;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.15, 16),
      new THREE.MeshBasicMaterial({
        color: c.isBio ? 0x32f59b : 0xffa834,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    cg.add(box, halo);
    group.add(cg);
    salvageCaches.push({ id: idx + 1, pos: c.pos, mesh: cg, collected: false, isBio: c.isBio });
  });
  disposables.push(scrapMat, bioMat);

  // 3 Destructible Spore / Rift Purge Nodes (for 'purge' side missions)
  const purgeCoords = [
    new THREE.Vector3(-16, 0, -14),
    new THREE.Vector3(16, 0, -12),
    new THREE.Vector3(0, 0, 16),
  ];
  const purgeGeo = new THREE.DodecahedronGeometry(1.15, 0);
  purgeCoords.forEach((pp, idx) => {
    const pMat = new THREE.MeshStandardMaterial({
      color: 0x540a28,
      emissive: 0xff2e5b,
      emissiveIntensity: 1.9,
      roughness: 0.3,
    });
    const pm = new THREE.Mesh(purgeGeo, pMat);
    pm.position.set(pp.x, 1.15, pp.z);
    group.add(pm);
    purgeNodes.push({ id: idx + 1, pos: pp, mesh: pm, hp: 55, purged: false });
    disposables.push(pMat);
  });
  disposables.push(purgeGeo);

  // Emergency Extraction Portal (hidden until World Collapse Escape Sequence triggers!)
  const extractionGroup = new THREE.Group();
  extractionGroup.position.copy(extractionPos);
  const extModel = cloneModel(assets.models.worldPortal);
  extModel.scale.setScalar(1.25);
  extractionGroup.add(extModel);
  const extDiscMat = new THREE.MeshBasicMaterial({
    color: 0x32f59b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const extDisc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 28), extDiscMat);
  extDisc.position.y = 3.5;
  const extBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 1.5, 42, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x32f59b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  extBeacon.position.y = 21;
  extractionGroup.add(extDisc, extBeacon);
  extractionGroup.visible = false;
  group.add(extractionGroup);
  disposables.push(extDiscMat);

  // Multiplayer Symbiote Cure Crate (visible during Symbiote Infection rounds)
  const cureCrateGroup = new THREE.Group();
  const cureBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), bioMat);
  cureBox.position.y = 0.6;
  const cureBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.7, 22, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x32f59b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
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
    { id: 1, name: rNames[0], pos: new THREE.Vector3(-36, 0, -20) },
    { id: 2, name: rNames[1], pos: new THREE.Vector3(0, 0, -42) },
    { id: 3, name: rNames[2], pos: new THREE.Vector3(36, 0, -18) },
  ];

  for (const def of relayDefs) {
    const rGroup = cloneModel(assets.models.relay);
    rGroup.position.copy(def.pos);
    group.add(rGroup);
    obstacles.push({ x: def.pos.x, z: def.pos.z, radius: 1.55, height: 4.0 });

    const beamMat = new THREE.MeshBasicMaterial({
      color: atmosphere.accentHex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.95, 32, 12, 1, true), beamMat);
    beam.position.set(def.pos.x, 16, def.pos.z);
    group.add(beam);

    relays.push({
      id: def.id,
      name: def.name,
      pos: def.pos,
      group: rGroup,
      beam,
      ringOuter: rGroup.getObjectByName('RingOuter') ?? null,
      ringInner: rGroup.getObjectByName('RingInner') ?? null,
      core: rGroup.getObjectByName('CoreCrystal') ?? null,
      progress: 0,
      stabilized: false,
    });
  }

  // 3 Survival / Bio-Purifier / Thermal / Oxygen Pads
  purifiers.push(
    new THREE.Vector3(-18, 0, 22),
    new THREE.Vector3(20, 0, 20),
    new THREE.Vector3(0, 0, -22)
  );
  const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.7, roughness: 0.35 });
  const padColor =
    worldId === 'whiteout' ? 0xff8a2b : worldId === 'drowning' ? 0x2de2ff : 0x32f59b;
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: padColor,
    emissive: padColor,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  for (const p of purifiers) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 0.22, 20), padBaseMat);
    pad.position.set(p.x, 0.11, p.z);
    pad.receiveShadow = true;
    group.add(pad);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.15, 24), padGlowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.24, p.z);
    group.add(ring);
  }
  disposables.push(padBaseMat, padGlowMat);

  // Physics-Interactive Debris Blocks (18 blocks)
  const debrisMat = new THREE.MeshStandardMaterial({
    color: worldId === 'whiteout' ? 0xa9e0ff : worldId === 'singularity' ? 0x263252 : 0x454a54,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 0.28,
    roughness: 0.65,
    metalness: 0.32,
  });
  const debrisGeo = new THREE.DodecahedronGeometry(0.85, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dist = 14 + (i % 3) * 11;
    const dx = Math.cos(a) * dist;
    const dz = Math.sin(a) * dist - 4;
    const mesh = new THREE.Mesh(debrisGeo, debrisMat);
    mesh.position.set(dx, 0.8, dz);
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
  disposables.push(debrisMat, debrisGeo);

  // Shared Hazard Projectile (Meteor / Icicle / Magma Bomb / Artillery Shell) & Shockwave
  const meteorGeo = new THREE.DodecahedronGeometry(1.55, 1);
  const meteorMat = new THREE.MeshStandardMaterial({
    color: 0x2c1b1b,
    emissive: atmosphere.accentHex,
    emissiveIntensity: 2.5,
    roughness: 0.45,
  });
  const warnOuterGeo = new THREE.RingGeometry(0.92, 1.0, 32);
  const warnInnerGeo = new THREE.CircleGeometry(1.0, 28);
  const warnOuterMat = new THREE.MeshBasicMaterial({
    color: atmosphere.accentHex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const warnInnerMat = new THREE.MeshBasicMaterial({
    color: atmosphere.accentHex,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shockGeo = new THREE.RingGeometry(0.75, 1.0, 32);
  disposables.push(meteorGeo, meteorMat, warnOuterGeo, warnInnerGeo, warnOuterMat, warnInnerMat, shockGeo);

  function spawnShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration = 0.55): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(shockGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.08, pos.y + 0.08), pos.z);
    mesh.scale.set(0.5, 0.5, 1);
    group.add(mesh);
    shockwaves.push({ mesh, timer: 0, duration, maxScale: maxRadius });
  }

  function spawnMeteor(target: THREE.Vector3, radius = 5.5): void {
    const tPos = target.clone();
    tPos.y = 0;
    const startPos = new THREE.Vector3(tPos.x + (Math.random() - 0.5) * 16, 46, tPos.z - 14);
    const mesh = new THREE.Mesh(meteorGeo, meteorMat);
    mesh.position.copy(startPos);
    group.add(mesh);

    const ringMesh = new THREE.Mesh(warnOuterGeo, warnOuterMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(tPos.x, 0.07, tPos.z);
    ringMesh.scale.set(radius, radius, 1);
    group.add(ringMesh);

    const innerRingMesh = new THREE.Mesh(warnInnerGeo, warnInnerMat);
    innerRingMesh.rotation.x = -Math.PI / 2;
    innerRingMesh.position.set(tPos.x, 0.06, tPos.z);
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
    setExtractionActive(active: boolean) {
      extractionActive = active;
      extractionGroup.visible = active;
    },
    setCureCratePos(pos: { x: number; z: number } | null) {
      if (pos) {
        cureCratePos = new THREE.Vector3(pos.x, 0, pos.z);
        cureCrateGroup.position.set(pos.x, 0, pos.z);
        cureCrateGroup.visible = true;
      } else {
        cureCratePos = null;
        cureCrateGroup.visible = false;
      }
    },
    spawnMeteor,
    spawnShockwave,
    update(dt, elapsed, timeSlowPos, onMeteorImpact) {
      skyLandmark.rotation.y += dt * (worldId === 'singularity' || worldId === 'voidfall' ? 0.12 : 0.02);

      for (const lt of loreTerminals) {
        lt.crystal.rotation.y += dt * 1.8;
        lt.crystal.position.y = 1.75 + Math.sin(elapsed * 2.5 + lt.loreIndex) * 0.16;
        if (lt.discovered) {
          (lt.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
        }
      }
      for (const sc of salvageCaches) {
        if (!sc.collected) {
          sc.mesh.children[0].rotation.y += dt * 1.4;
          sc.mesh.children[0].position.y = 0.55 + Math.sin(elapsed * 3 + sc.id) * 0.12;
        }
      }
      for (const pn of purgeNodes) {
        if (!pn.purged) {
          const pulse = 1 + Math.sin(elapsed * 4.5 + pn.id) * 0.1;
          pn.mesh.scale.setScalar(pulse);
          pn.mesh.rotation.y += dt * 0.8;
        }
      }
      if (extractionActive) {
        extDisc.rotation.z += dt * 2.8;
      }
      if (cureCrateGroup.visible) {
        cureBox.rotation.y += dt * 1.8;
      }

      for (const r of relays) {
        const speed = r.stabilized ? 2.4 : 0.75 + r.progress * 1.4;
        if (r.ringOuter) r.ringOuter.rotation.z += dt * speed;
        if (r.ringInner) r.ringInner.rotation.x -= dt * speed * 1.3;
        if (r.core) r.core.rotation.y += dt * speed;
        const bm = r.beam.material as THREE.MeshBasicMaterial;
        if (r.stabilized) {
          bm.color.setHex(0x32f59b);
          bm.opacity = 0.22 + Math.sin(elapsed * 3) * 0.05;
        } else {
          bm.color.setHex(r.progress > 0 ? 0x2de2ff : atmosphere.accentHex);
          bm.opacity = 0.2 + r.progress * 0.22 + Math.sin(elapsed * 4) * 0.04;
        }
      }

      centerCoreMat.emissiveIntensity = 1.55 + Math.sin(elapsed * 2.5) * 0.35;

      for (const l of lasers) {
        l.angle += dt * l.speed;
        l.pivot.rotation.y = l.angle;
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        let timeScale = 1.0;
        if (timeSlowPos && m.targetPos.distanceTo(timeSlowPos) < 16) {
          timeScale = 0.25;
        }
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
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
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
    },
  };
}
