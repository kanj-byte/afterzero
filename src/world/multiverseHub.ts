import * as THREE from 'three';
import type { LoadedAssets } from '../core/assets.js';
import { WORLDS } from '../core/data.js';
import {
  createVolumetricLightMaterial,
  type ArchitecturalMaterials,
} from '../core/pbrMaterials.js';
import type { SpatialAmbienceSource } from '../audio/sound.js';
import type {
  ArchitectBlock,
  ObstacleBox,
  PhysicsDebris,
  PlayableDimensionId,
  WorldId,
} from '../types.js';
import type { ObstacleCylinder } from './havenWorld.js';

export interface MultiverseGatewayNode {
  worldId: WorldId;
  name: string;
  subtitle: string;
  catastrophe: string;
  description: string;
  bossName?: string;
  accent: string;
  pos: THREE.Vector3;
  facingDir: THREE.Vector3;
  vortexMat: THREE.ShaderMaterial;
}

export interface MultiverseHubContext {
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  boxObstacles: ObstacleBox[];
  platforms: ArchitectBlock[];
  debris: PhysicsDebris[];
  gateways: MultiverseGatewayNode[];
  returnGatePos: THREE.Vector3;
  spawnPos: THREE.Vector3;
  arenaRadius: number;
  spatialSources: SpatialAmbienceSource[];
  setCompletedWorlds(completed: PlayableDimensionId[], activeCampaignWorld?: WorldId): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

interface OrbitingMonolith {
  mesh: THREE.Object3D;
  radius: number;
  angle: number;
  angularSpeed: number;
  baseY: number;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

interface FloatingChunk {
  mesh: THREE.Object3D;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  baseY: number;
  bobAmp: number;
  phase: number;
  rotX: number;
  rotY: number;
}

interface RisingParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  minY: number;
  maxY: number;
  speed: number;
  swayAmp: number;
  phase: number;
}

interface LevitatingSegment {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  bobAmp: number;
  bobSpeed: number;
  rotAmpX: number;
  rotAmpY: number;
  rotAmpZ: number;
  phase: number;
}

interface GatewayStatusVisual {
  worldId: PlayableDimensionId;
  conduitMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  orreryNodeMat: THREE.MeshStandardMaterial;
  vortexMat: THREE.ShaderMaterial;
  baseColor: THREE.Color;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createGatewayVortexShader(
  primaryHex: string,
  secondaryHex: string,
  distortion = 1.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(primaryHex) },
      uColorB: { value: new THREE.Color(secondaryHex) },
      uCompleted: { value: 0.0 },
      uDistortion: { value: distortion },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uCompleted;
      uniform float uDistortion;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float a = atan(p.y, p.x);
        float warp = noise(vec2(a * 2.4 + uTime * 0.45, r * 4.2 - uTime * 0.9)) * uDistortion;
        float spiralA = sin(a * 5.0 - uTime * 1.9 + r * (7.5 + warp * 2.8)) * 0.5 + 0.5;
        float spiralB = sin(a * 8.0 + uTime * 1.3 - r * 10.5 + warp * 3.4) * 0.5 + 0.5;
        float filaments = smoothstep(0.28, 0.92, spiralA * 0.65 + spiralB * 0.35);

        // Dark gravitational lensing depth in center transitioning to luminous event horizon rim
        float depthCore = smoothstep(0.06, 0.68, r);
        float rimRing = exp(-pow((r - 0.84) * 9.5, 2.0));
        float innerRing = exp(-pow((r - 0.36) * 8.0, 2.0)) * (0.4 + 0.6 * spiralB);
        float edgeFade = 1.0 - smoothstep(0.86, 1.0, r);

        vec3 baseCol = mix(uColorB * 0.42, uColorA, filaments * depthCore * 0.82 + rimRing * 0.45);
        baseCol += mix(uColorB, uColorA, 0.65) * innerRing * 0.35;
        baseCol += (uColorA + vec3(0.32)) * rimRing * 0.55;

        // Stabilized emerald harmonic sheen on rim once world is completed
        vec3 emerald = vec3(0.2, 0.92, 0.62);
        baseCol = mix(baseCol, mix(baseCol, emerald, 0.38 + rimRing * 0.42), uCompleted);

        float alpha = edgeFade * (0.58 + 0.32 * filaments + 0.25 * rimRing);
        gl_FragColor = vec4(baseCol, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

function createWaterCurtainShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#2ad4e8') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float streakA = sin(vUv.x * 28.0 + sin(vUv.y * 8.0 + uTime * 2.4) * 1.4) * 0.5 + 0.5;
        float streakB = sin(vUv.x * 52.0 - uTime * 1.2 + vUv.y * 18.0 + uTime * 4.8) * 0.5 + 0.5;
        float flow = pow(streakA * 0.6 + streakB * 0.4, 1.6);
        float horizFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float vertFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float alpha = (0.14 + flow * 0.26) * horizFade * vertFade;
        vec3 col = mix(vec3(0.08, 0.42, 0.55), uColor + vec3(0.25, 0.35, 0.35), flow);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * PART 3 — THE MULTIVERSE HUB
 * Monumental suspended dimensional transit cathedral over an infinite Fracture void.
 * Grounded in dark brutalist steel, weathered poured concrete, volumetric light shafts,
 * a counter-rotating Central Orrery, 8 architecturally distinct bespoke World Gateways,
 * the cantilevered Realm Zero Architect Spire, and the Grand Return Bridge to Last Haven.
 */
export function createMultiverseHub(
  assets: LoadedAssets,
  mats: ArchitecturalMaterials
): MultiverseHubContext {
  const group = new THREE.Group();
  group.name = 'World_MultiverseHub';

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const obstacles: ObstacleCylinder[] = [];
  const boxObstacles: ObstacleBox[] = [];
  const platforms: ArchitectBlock[] = [];
  const debris: PhysicsDebris[] = [];
  const gateways: MultiverseGatewayNode[] = [];
  const spatialSources: SpatialAmbienceSource[] = [];

  const volumetricMats: THREE.ShaderMaterial[] = [];
  const gatewayStatusVisuals: GatewayStatusVisual[] = [];
  const orbitingMonoliths: OrbitingMonolith[] = [];
  const impactDebrisChunks: FloatingChunk[] = [];
  const risingParticles: RisingParticle[] = [];
  const voidfallSegments: LevitatingSegment[] = [];
  const sporePods: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number; baseScale: number }> = [];
  const warfrontTurrets: Array<{ pivot: THREE.Group; baseYaw: number; phase: number }> = [];
  const realmZeroHolos: Array<{ mesh: THREE.Object3D; baseY: number; phase: number; speedX: number; speedY: number }> = [];
  const debrisRings: THREE.Mesh[] = [];

  const spawnPos = new THREE.Vector3(0, 0, 34);
  const returnGatePos = new THREE.Vector3(0, 0, 42);
  const arenaRadius = 47;
  const rand = makeSeededRand(80842);

  // Reusable bespoke hub materials (grounded PBR, restrained emissives)
  const darkChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171d27,
      metalness: 0.92,
      roughness: 0.18,
    })
  );
  const obsidianBasaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d1c22,
      metalness: 0.22,
      roughness: 0.74,
    })
  );
  const voidObsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1728,
      metalness: 0.46,
      roughness: 0.36,
    })
  );
  const glacialIceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaadfff,
      emissive: 0x2a7ea8,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.14,
      transparent: true,
      opacity: 0.84,
    })
  );
  const frostSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c98ad,
      roughness: 0.44,
      metalness: 0.56,
    })
  );
  const magmaVeinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff4210,
      emissiveIntensity: 1.25,
      roughness: 0.32,
      metalness: 0.12,
    })
  );
  const darkVineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e261c,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const bioVeinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2ed886,
      emissive: 0x22c878,
      emissiveIntensity: 0.95,
      roughness: 0.32,
      metalness: 0.1,
    })
  );
  const brassAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f7a52,
      metalness: 0.82,
      roughness: 0.34,
    })
  );
  const orreryCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7adfff,
      emissive: 0x3eb8e8,
      emissiveIntensity: 0.88,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
    })
  );
  const softCyanTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x52c8ff,
      emissive: 0x2d9fd4,
      emissiveIntensity: 0.82,
      roughness: 0.25,
      metalness: 0.45,
    })
  );
  const softAmberTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8a852,
      emissive: 0xd4842c,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.4,
    })
  );
  const warfrontBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc14d,
      emissive: 0xff981a,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.3,
    })
  );
  const cryoMistMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaee8ff,
      emissive: 0x62c8f5,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      roughness: 0.6,
    })
  );
  const thermalShimmerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff7c2e,
      emissive: 0xff4c12,
      emissiveIntensity: 0.78,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.5,
    })
  );
  const crimsonDataMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b7d,
      emissive: 0xe82465,
      emissiveIntensity: 1.15,
      wireframe: true,
    })
  );
  const cyanDataMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3be4ff,
      emissive: 0x24c0e8,
      emissiveIntensity: 1.05,
      wireframe: true,
    })
  );
  const blueprintWireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x62f2ff,
      emissive: 0x38d2f0,
      emissiveIntensity: 1.1,
      wireframe: true,
    })
  );
  const bubbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ef0ff,
      emissive: 0x26a8ff,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.56,
    })
  );
  const emberSparkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffb85c,
      emissive: 0xff7824,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    })
  );
  const iceMoteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8f4ff,
      emissive: 0x7cd8ff,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.75,
    })
  );
  const waterCurtainMat = trackMat(createWaterCurtainShader());

  // Shared helper geometries
  const contactPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const rivetGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 6));
  const stanchionGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 1.18, 8));
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const bubbleGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
  const shardRockGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 0));

  const addContactShadow = (x: number, z: number, sx: number, sz: number, y = 0.025) => {
    const m = new THREE.Mesh(contactPlaneGeo, assets.contactShadowMat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(sx, sz, 1);
    m.position.set(x, y, z);
    group.add(m);
  };

  const addVolumetricShaft = (
    parent: THREE.Object3D,
    hexColor: number,
    opacity: number,
    topR: number,
    botR: number,
    height: number,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh => {
    const vMat = trackMat(createVolumetricLightMaterial(hexColor, opacity));
    volumetricMats.push(vMat);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(topR, botR, height, 24, 1, true)),
      vMat
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const getWorldMeta = (id: WorldId) => {
    const m = WORLDS.find((w) => w.id === id);
    return {
      name: m?.name ?? id.toUpperCase(),
      subtitle: m?.subtitle ?? 'Dimensional Gateway',
      catastrophe: m?.catastrophe ?? 'Fracture Anomaly',
      description: m?.description ?? 'Traverse the Fracture into a divergent reality.',
      bossName: m?.bossName,
      accent: m?.accent ?? '#52f7ff',
    };
  };

  // Helper to convert local gateway coords into world space for cylinder obstacles
  const addLocalObstacle = (
    gx: number,
    gz: number,
    rotY: number,
    localX: number,
    localZ: number,
    radius: number,
    height: number
  ) => {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const wx = gx + localX * cos + localZ * sin;
    const wz = gz - localX * sin + localZ * cos;
    obstacles.push({ x: wx, z: wz, radius, height });
  };

  // =========================================================================
  // 1. MAIN HUB DECK, RECESSED PIT, UNDERCARRIAGE & CATHEDRAL ARCH RIBS
  // =========================================================================
  const deckGroup = new THREE.Group();
  deckGroup.name = 'CathedralDeck';
  group.add(deckGroup);

  // Main annular walkable deck (radius 8m..48m) leaving central r=8m recessed pit physically open!
  const mainDeckGeo = trackGeo(new THREE.RingGeometry(8.0, 48.0, 72, 4));
  const mainDeck = new THREE.Mesh(mainDeckGeo, mats.havenFloorPbr);
  mainDeck.rotation.x = -Math.PI / 2;
  mainDeck.position.y = 0;
  mainDeck.receiveShadow = true;
  deckGroup.add(mainDeck);

  // Tiered concentric architectural deck inlay rings for human-scale precision
  const innerTrimRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(13.2, 14.3, 64)),
    mats.brushedGunmetal
  );
  innerTrimRing.rotation.x = -Math.PI / 2;
  innerTrimRing.position.y = 0.018;
  innerTrimRing.receiveShadow = true;
  deckGroup.add(innerTrimRing);

  const midTrimRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(27.8, 29.4, 72)),
    mats.structuralSteel
  );
  midTrimRing.rotation.x = -Math.PI / 2;
  midTrimRing.position.y = 0.016;
  midTrimRing.receiveShadow = true;
  deckGroup.add(midTrimRing);

  const outerCollarTop = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(45.8, 48.3, 72)),
    mats.weatheredConcrete
  );
  outerCollarTop.rotation.x = -Math.PI / 2;
  outerCollarTop.position.y = 0.02;
  outerCollarTop.receiveShadow = true;
  deckGroup.add(outerCollarTop);

  // Heavy structural outer platform rim skirt & 24 armored perimeter bumper buttresses
  const rimSkirt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(48.3, 46.8, 2.8, 72, 1, true)),
    mats.brushedGunmetal
  );
  rimSkirt.position.y = -1.4;
  deckGroup.add(rimSkirt);

  const rimCapRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(48.15, 0.36, 8, 72)),
    mats.structuralSteel
  );
  rimCapRing.rotation.x = Math.PI / 2;
  rimCapRing.position.y = -0.08;
  deckGroup.add(rimCapRing);

  const bumperGeo = trackGeo(new THREE.BoxGeometry(1.4, 3.2, 1.9));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = new THREE.Mesh(bumperGeo, i % 2 === 0 ? mats.weatheredConcrete : mats.structuralSteel);
    b.position.set(Math.sin(a) * 48.2, -1.5, -Math.cos(a) * 48.2);
    b.rotation.y = a;
    deckGroup.add(b);
  }

  // Grand North-South Ceremonial Spine Promenade (from Return Bridge to Orrery & Orrery to Singularity)
  const addSpinePlate = (zStart: number, zEnd: number) => {
    const len = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) * 0.5;
    const plate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.2, 0.06, len)),
      mats.brushedGunmetal
    );
    plate.position.set(0, 0.015, cz);
    plate.receiveShadow = true;
    deckGroup.add(plate);

    for (const sx of [-3.4, 3.4]) {
      const strip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.12, 0.075, len - 0.8)),
        softCyanTrimMat
      );
      strip.position.set(sx, 0.02, cz);
      deckGroup.add(strip);
    }
  };
  addSpinePlate(9.4, 37.5);
  addSpinePlate(-9.4, -33.2);

  // Deep Recessed Central Energy Pit (r = 8.0m down to y = -7.2m)
  const pitWallGeo = trackGeo(new THREE.BoxGeometry(2.25, 7.2, 0.55));
  const pitRibGeo = trackGeo(new THREE.BoxGeometry(0.38, 7.4, 0.85));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const panel = new THREE.Mesh(pitWallGeo, mats.brushedGunmetal);
    panel.position.set(Math.sin(a) * 8.15, -3.6, Math.cos(a) * 8.15);
    panel.rotation.y = a;
    panel.receiveShadow = true;
    deckGroup.add(panel);

    const rib = new THREE.Mesh(pitRibGeo, mats.structuralSteel);
    const ra = a + Math.PI / 24;
    rib.position.set(Math.sin(ra) * 7.95, -3.6, Math.cos(ra) * 7.95);
    rib.rotation.y = ra;
    deckGroup.add(rib);
  }
  const pitFloor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(8.2, 8.2, 0.6, 32)),
    mats.darkAsphaltDeck
  );
  pitFloor.position.y = -7.2;
  deckGroup.add(pitFloor);

  const pitEmitterLens = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(2.4, 5.8, 36)),
    softCyanTrimMat
  );
  pitEmitterLens.rotation.x = -Math.PI / 2;
  pitEmitterLens.position.y = -6.86;
  deckGroup.add(pitEmitterLens);

  // Recessed Pit Observation Plinth Curb & Heavy Dark-Steel Safety Railing (obstacles r = 8.4m)
  const pitCurb = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(8.35, 0.34, 8, 48)),
    mats.weatheredConcrete
  );
  pitCurb.rotation.x = Math.PI / 2;
  pitCurb.scale.set(1, 1, 0.55);
  pitCurb.position.y = 0.14;
  pitCurb.receiveShadow = true;
  pitCurb.castShadow = true;
  deckGroup.add(pitCurb);

  const pitTopRail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(8.42, 0.06, 8, 64)),
    mats.brushedGunmetal
  );
  pitTopRail.rotation.x = Math.PI / 2;
  pitTopRail.position.y = 1.18;
  deckGroup.add(pitTopRail);

  const pitMidRail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(8.42, 0.04, 8, 64)),
    mats.structuralSteel
  );
  pitMidRail.rotation.x = Math.PI / 2;
  pitMidRail.position.y = 0.66;
  deckGroup.add(pitMidRail);

  const pitGlassGeo = trackGeo(new THREE.BoxGeometry(2.05, 0.72, 0.06));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const post = new THREE.Mesh(stanchionGeo, mats.structuralSteel);
    post.position.set(Math.sin(a) * 8.42, 0.62, Math.cos(a) * 8.42);
    post.castShadow = true;
    deckGroup.add(post);

    const ga = a + Math.PI / 24;
    const glass = new THREE.Mesh(pitGlassGeo, mats.architectGlass);
    glass.position.set(Math.sin(ga) * 8.42, 0.66, Math.cos(ga) * 8.42);
    glass.rotation.y = ga;
    deckGroup.add(glass);
  }
  obstacles.push({ x: 0, z: 0, radius: 8.4, height: 18 });

  // Perimeter Safety Guardrails along non-causeway / non-gateway rim arcs
  const buildArcGuardrail = (degStart: number, degEnd: number, radius = 47.4) => {
    const radStart = THREE.MathUtils.degToRad(degStart);
    const radEnd = THREE.MathUtils.degToRad(degEnd);
    const arcLen = Math.abs(radEnd - radStart) * radius;
    const segs = Math.max(2, Math.round(arcLen / 3.4));
    const segChord = arcLen / segs;
    const railPanelGeo = trackGeo(new THREE.BoxGeometry(segChord - 0.18, 0.68, 0.07));
    const topBarGeo = trackGeo(new THREE.BoxGeometry(segChord + 0.06, 0.08, 0.11));
    const curbBarGeo = trackGeo(new THREE.BoxGeometry(segChord + 0.06, 0.28, 0.34));

    for (let i = 0; i <= segs; i++) {
      const a = THREE.MathUtils.lerp(radStart, radEnd, i / segs);
      const px = Math.sin(a) * radius;
      const pz = -Math.cos(a) * radius;
      const post = new THREE.Mesh(stanchionGeo, mats.structuralSteel);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      deckGroup.add(post);

      if (i < segs) {
        const midA = THREE.MathUtils.lerp(radStart, radEnd, (i + 0.5) / segs);
        const mx = Math.sin(midA) * radius;
        const mz = -Math.cos(midA) * radius;

        const curb = new THREE.Mesh(curbBarGeo, mats.weatheredConcrete);
        curb.position.set(mx, 0.15, mz);
        curb.rotation.y = -midA;
        deckGroup.add(curb);

        const topBar = new THREE.Mesh(topBarGeo, mats.brushedGunmetal);
        topBar.position.set(mx, 1.18, mz);
        topBar.rotation.y = -midA;
        deckGroup.add(topBar);

        const glass = new THREE.Mesh(railPanelGeo, mats.architectGlass);
        glass.position.set(mx, 0.72, mz);
        glass.rotation.y = -midA;
        deckGroup.add(glass);
      }
    }
  };

  // Panoramic SW & SE void overlooks + scenic spans between gateways
  buildArcGuardrail(-170, -124);
  buildArcGuardrail(129, 170);
  buildArcGuardrail(-101, -95);
  buildArcGuardrail(-73, -67);
  buildArcGuardrail(-45, -39);
  buildArcGuardrail(-17, -11);
  buildArcGuardrail(11, 17);
  buildArcGuardrail(39, 45);
  buildArcGuardrail(67, 73);
  buildArcGuardrail(95, 102);

  // =========================================================================
  // 2. 8 TOWERING CURVING CATHEDRAL ARCH RIBS & SKY-OCULUS (~36m HEIGHT)
  // =========================================================================
  const cathedralGroup = new THREE.Group();
  cathedralGroup.name = 'CathedralArchSuperstructure';
  group.add(cathedralGroup);

  const ribAzimuthsDeg = [-152, -98, -42, -15, 15, 42, 98, 152];
  // Shared curve geometry for outer massive arch rib & inner steel compression chord
  const outerRibCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -10.5, 47.6),
    new THREE.Vector3(0, 1.8, 49.4),
    new THREE.Vector3(0, 14.5, 48.2),
    new THREE.Vector3(0, 26.8, 37.5),
    new THREE.Vector3(0, 34.4, 24.0),
    new THREE.Vector3(0, 36.4, 14.6),
  ]);
  const innerChordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -3.5, 45.6),
    new THREE.Vector3(0, 12.2, 45.4),
    new THREE.Vector3(0, 24.0, 35.4),
    new THREE.Vector3(0, 31.8, 22.8),
    new THREE.Vector3(0, 34.2, 14.8),
  ]);
  const outerRibGeo = trackGeo(new THREE.TubeGeometry(outerRibCurve, 34, 1.15, 8, false));
  const innerChordGeo = trackGeo(new THREE.TubeGeometry(innerChordCurve, 28, 0.44, 6, false));
  const ribPierGeo = trackGeo(new THREE.BoxGeometry(3.8, 15.0, 5.2));
  const ribStrutGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.45, 3.1));
  const ribLightStripGeo = trackGeo(new THREE.BoxGeometry(0.26, 7.2, 0.16));

  for (const deg of ribAzimuthsDeg) {
    const rad = THREE.MathUtils.degToRad(deg);
    const ribHolder = new THREE.Group();
    // Curve goes in +Z; rotate so local +Z aligns with (sin(rad), 0, -cos(rad))
    ribHolder.rotation.y = Math.PI - rad;

    const pier = new THREE.Mesh(ribPierGeo, mats.weatheredConcrete);
    pier.position.set(0, -2.2, 49.6);
    pier.castShadow = true;
    pier.receiveShadow = true;

    const outerSpine = new THREE.Mesh(outerRibGeo, mats.brushedGunmetal);
    outerSpine.castShadow = true;

    const innerChord = new THREE.Mesh(innerChordGeo, mats.structuralSteel);
    innerChord.castShadow = true;

    // Cross-brace truss struts tying outer spine & inner chord together
    for (let s = 1; s <= 7; s++) {
      const t = s / 8;
      const pOut = outerRibCurve.getPoint(t);
      const pIn = innerChordCurve.getPoint(t);
      const mid = pOut.clone().add(pIn).multiplyScalar(0.5);
      const strut = new THREE.Mesh(ribStrutGeo, mats.structuralSteel);
      strut.position.copy(mid);
      strut.lookAt(pOut);
      ribHolder.add(strut);
    }

    // Restrained vertical architectural uplight strip on inner buttress face
    const uplight = new THREE.Mesh(ribLightStripGeo, softCyanTrimMat);
    uplight.position.set(0, 4.4, 47.0);
    ribHolder.add(pier, outerSpine, innerChord, uplight);

    cathedralGroup.add(ribHolder);
  }

  // Mid-altitude circumferential steel ring truss tying all 8 arches together
  const midCathedralTruss = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(43.2, 0.55, 8, 64)),
    mats.structuralSteel
  );
  midCathedralTruss.rotation.x = Math.PI / 2;
  midCathedralTruss.position.y = 21.8;
  cathedralGroup.add(midCathedralTruss);

  // Giant Open Sky-Oculus Compression Ring at y = 36.2m
  const oculusOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(15.6, 1.25, 10, 48)),
    mats.brushedGunmetal
  );
  oculusOuter.rotation.x = Math.PI / 2;
  oculusOuter.position.y = 36.2;
  const oculusInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(13.6, 0.52, 8, 48)),
    mats.structuralSteel
  );
  oculusInner.rotation.x = Math.PI / 2;
  oculusInner.position.y = 35.1;
  const oculusTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(13.9, 0.14, 6, 48)),
    softCyanTrimMat
  );
  oculusTrim.rotation.x = Math.PI / 2;
  oculusTrim.position.y = 34.4;
  cathedralGroup.add(oculusOuter, oculusInner, oculusTrim);

  const vaneGeo = trackGeo(new THREE.BoxGeometry(0.65, 2.2, 2.6));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const vane = new THREE.Mesh(vaneGeo, mats.weatheredConcrete);
    vane.position.set(Math.cos(a) * 14.7, 35.6, Math.sin(a) * 14.7);
    vane.rotation.y = -a + Math.PI / 2;
    cathedralGroup.add(vane);
  }

  // =========================================================================
  // 3. DEEP SUSPENDED ABYSSAL UNDERCARRIAGE (y = -8..-26m) & DISTANT VOID MONOLITHS
  // =========================================================================
  const underGroup = new THREE.Group();
  underGroup.name = 'AbyssalUndercarriage';
  group.add(underGroup);

  const subDrumA = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(42, 34, 5.2, 32)),
    mats.weatheredConcrete
  );
  subDrumA.position.y = -4.2;
  const subDrumB = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(28, 18, 6.2, 24)),
    mats.structuralSteel
  );
  subDrumB.position.y = -9.6;
  const subDrumC = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(14, 6.5, 6.8, 16)),
    mats.brushedGunmetal
  );
  subDrumC.position.y = -15.8;
  underGroup.add(subDrumA, subDrumB, subDrumC);

  // Giant Central Downward Power Spire descending down to y = -26.5m
  const centralDownSpire = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(4.2, 13.5, 8)),
    mats.brushedGunmetal
  );
  centralDownSpire.rotation.x = Math.PI;
  centralDownSpire.position.y = -21.5;
  underGroup.add(centralDownSpire);

  const downTipGlow = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(1.15, 0)),
    orreryCrystalMat
  );
  downTipGlow.position.y = -27.4;
  underGroup.add(downTipGlow);

  // 4 Secondary Outer Hanging Power Spires & Radial Under-Deck Support Trusses
  const underFinGeo = trackGeo(new THREE.BoxGeometry(1.4, 14.0, 2.2));
  const downSpireGeo = trackGeo(new THREE.ConeGeometry(2.3, 12.0, 6));
  const underBraceGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.9, 26.0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const brace = new THREE.Mesh(underBraceGeo, mats.structuralSteel);
    brace.position.set(Math.sin(a) * 30, -5.6, Math.cos(a) * 30);
    brace.rotation.y = a;
    brace.rotation.x = 0.24;
    underGroup.add(brace);

    if (i % 2 === 0) {
      const spire = new THREE.Mesh(downSpireGeo, mats.brushedGunmetal);
      spire.rotation.x = Math.PI;
      spire.position.set(Math.sin(a) * 31, -14.5, Math.cos(a) * 31);
      underGroup.add(spire);

      const fin = new THREE.Mesh(underFinGeo, mats.weatheredConcrete);
      fin.position.set(Math.sin(a) * 9.5, -16.5, Math.cos(a) * 9.5);
      fin.rotation.y = a;
      fin.rotation.x = -0.25;
      underGroup.add(fin);
    }
  }

  // Slowly Orbiting Distant Fractured Rock & Steel Monoliths in the Outer Void (r = 65..110m)
  const monolithSlabGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const monolithRockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
  const girderGeo = trackGeo(new THREE.BoxGeometry(0.32, 4.5, 0.32));
  for (let i = 0; i < 24; i++) {
    const mg = new THREE.Group();
    const isSteelSlab = i % 3 !== 0;
    const sx = 2.6 + rand() * 5.8;
    const sy = 5.5 + rand() * 16.0;
    const sz = 2.2 + rand() * 5.2;
    const body = new THREE.Mesh(
      isSteelSlab ? monolithSlabGeo : monolithRockGeo,
      i % 3 === 0 ? obsidianBasaltMat : i % 3 === 1 ? mats.weatheredConcrete : mats.structuralSteel
    );
    body.scale.set(sx, sy, sz);
    mg.add(body);

    // Protruding snapped steel girders on architectural ruins for unmistakable megastructure scale
    if (isSteelSlab) {
      for (let g = 0; g < 2; g++) {
        const gir = new THREE.Mesh(girderGeo, mats.brushedGunmetal);
        gir.position.set((g - 0.5) * sx * 0.45, sy * 0.52, (rand() - 0.5) * sz * 0.4);
        gir.rotation.z = (rand() - 0.5) * 0.35;
        mg.add(gir);
      }
    }

    const r = 66 + rand() * 44;
    const angle = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const baseY = -24 + rand() * 64;
    mg.position.set(Math.cos(angle) * r, baseY, Math.sin(angle) * r);
    mg.rotation.set(rand() * 0.8, rand() * Math.PI * 2, rand() * 0.8);
    group.add(mg);

    orbitingMonoliths.push({
      mesh: mg,
      radius: r,
      angle,
      angularSpeed: (0.008 + rand() * 0.012) * (i % 2 === 0 ? 1 : -1),
      baseY,
      bobAmp: 0.9 + rand() * 1.6,
      bobSpeed: 0.25 + rand() * 0.35,
      phase: rand() * Math.PI * 2,
      rotSpeedX: (rand() - 0.5) * 0.06,
      rotSpeedY: (rand() - 0.5) * 0.09,
    });
  }

  // =========================================================================
  // 4. CENTRAL DIMENSIONAL ORRERY / ASTROLABE (0, 0, 0)
  // =========================================================================
  const orreryGroup = new THREE.Group();
  orreryGroup.name = 'CentralOrrery';
  group.add(orreryGroup);

  const orreryCenterY = 12.2;

  // Lower pit-mounted projection column rising from y = -7.0 to y = -0.8
  const emitterPedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 3.8, 6.4, 12)),
    mats.brushedGunmetal
  );
  emitterPedestal.position.y = -3.8;
  orreryGroup.add(emitterPedestal);

  const emitterCrown = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.75, 0.26, 8, 24)),
    brassAccentMat
  );
  emitterCrown.rotation.x = Math.PI / 2;
  emitterCrown.position.y = -0.65;
  orreryGroup.add(emitterCrown);

  // Restrained Glowing Fracture Singularity Core suspended at (0, 12.2, 0)
  const corePivot = new THREE.Group();
  corePivot.position.y = orreryCenterY;
  orreryGroup.add(corePivot);

  const coreKernel = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.18, 2)),
    darkChromeMat
  );
  const coreShell = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.68, 1)),
    orreryCrystalMat
  );
  const coreCageA = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(2.35, 0)),
    cyanDataMat
  );
  const coreCageBWire = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.2, 0.06, 6, 36)),
    brassAccentMat
  );
  const coreCageCWire = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.45, 0.05, 6, 36)),
    orreryCrystalMat
  );
  coreCageCWire.rotation.x = Math.PI / 2;
  corePivot.add(coreKernel, coreShell, coreCageA, coreCageBWire, coreCageCWire);

  // 3 Enormous Counter-Rotating Precision Metallic-and-Crystal Gyroscopic Rings (r = 6.2, 8.8, 11.4m)
  const makeGyroRing = (
    radius: number,
    tubeR: number,
    tickCount: number,
    crystalCount: number
  ): THREE.Group => {
    const rg = new THREE.Group();
    rg.position.y = orreryCenterY;
    rg.rotation.order = 'YXZ';

    const mainTorus = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius, tubeR, 10, 64)),
      mats.brushedGunmetal
    );
    mainTorus.castShadow = true;
    const brassTrack = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius - tubeR * 1.15, tubeR * 0.34, 8, 64)),
      brassAccentMat
    );
    const crystalTrack = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius + tubeR * 0.9, tubeR * 0.22, 6, 64)),
      orreryCrystalMat
    );
    rg.add(mainTorus, brassTrack, crystalTrack);

    const tickGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.72, 0.28));
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, mats.structuralSteel);
      tick.position.set(Math.cos(a) * (radius - tubeR * 1.7), Math.sin(a) * (radius - tubeR * 1.7), 0);
      tick.rotation.z = a + Math.PI / 2;
      rg.add(tick);
    }

    const prismGeo = trackGeo(new THREE.OctahedronGeometry(tubeR * 1.9, 0));
    for (let i = 0; i < crystalCount; i++) {
      const a = (i / crystalCount) * Math.PI * 2;
      const prism = new THREE.Mesh(prismGeo, orreryCrystalMat);
      prism.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      rg.add(prism);
    }

    orreryGroup.add(rg);
    return rg;
  };

  const gyroRing1 = makeGyroRing(6.2, 0.24, 12, 4);
  const gyroRing2 = makeGyroRing(8.8, 0.28, 16, 4);
  const gyroRing3 = makeGyroRing(11.4, 0.34, 24, 6);

  // Real Volumetric Light Shaft rising through the Orrery center into the cathedral oculus!
  addVolumetricShaft(orreryGroup, 0x52c8ff, 0.16, 2.6, 5.4, 48, 0, 17.0, 0);

  // Localized PointLight #1: Orrery Core (restrained)
  const orreryLight = new THREE.PointLight(0x52c8ff, 18, 38, 1.65);
  orreryLight.position.set(0, orreryCenterY, 0);
  orreryGroup.add(orreryLight);

  // =========================================================================
  // 5. THE 8 BESPOKE, ARCHITECTURALLY DISTINCT WORLD GATEWAYS
  // =========================================================================
  interface PlayableGatewayLayout {
    id: PlayableDimensionId;
    angleDeg: number; // 0 = North (-Z), negative = West, positive = East
    radius: number;
    secondaryColor: string;
    distortion: number;
  }

  const playableLayouts: PlayableGatewayLayout[] = [
    { id: 'impact', angleDeg: -112, radius: 39, secondaryColor: '#481c09', distortion: 1.2 },
    { id: 'whiteout', angleDeg: -84, radius: 39, secondaryColor: '#123959', distortion: 0.85 },
    { id: 'inferno', angleDeg: -56, radius: 39, secondaryColor: '#3a0804', distortion: 1.35 },
    { id: 'drowning', angleDeg: -28, radius: 39, secondaryColor: '#072f42', distortion: 0.95 },
    { id: 'voidfall', angleDeg: 28, radius: 39, secondaryColor: '#140529', distortion: 1.7 },
    { id: 'extinction', angleDeg: 56, radius: 39, secondaryColor: '#082c1a', distortion: 1.1 },
    { id: 'warfront', angleDeg: 84, radius: 39, secondaryColor: '#2d2412', distortion: 0.9 },
    { id: 'singularity', angleDeg: 0, radius: 40, secondaryColor: '#123452', distortion: 2.1 },
  ];

  // Shared floor conduit clamps geometry
  const conduitClampGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.16, 0.55));
  const conduitRailGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.12, 1));
  const conduitCoreGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.09, 1));
  const orreryStatusNodeGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));

  for (const layout of playableLayouts) {
    const meta = getWorldMeta(layout.id);
    const rad = THREE.MathUtils.degToRad(layout.angleDeg);
    const gx = Math.sin(rad) * layout.radius;
    const gz = -Math.cos(rad) * layout.radius;
    const isSingularity = layout.id === 'singularity';

    const gwPos = new THREE.Vector3(gx, 0, gz);
    const facingDir = new THREE.Vector3(-gx, 0, -gz).normalize();
    const rotY = Math.atan2(-gx, -gz); // local +Z faces inward toward (0,0,0)

    const accentColor = new THREE.Color(meta.accent);
    const accentNum = accentColor.getHex();

    // --- A. Physical Armored Floor Energy Conduit from Orrery (r=8.6) to Gateway Dais (r=radius-4.6) ---
    const rStart = 8.6;
    const rEnd = layout.radius - (isSingularity ? 5.6 : 4.6);
    const cLen = rEnd - rStart;
    const rMid = (rStart + rEnd) * 0.5;
    const cx = Math.sin(rad) * rMid;
    const cz = -Math.cos(rad) * rMid;

    const conduitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentColor.clone(),
        emissive: accentColor.clone(),
        emissiveIntensity: 0.92,
        roughness: 0.25,
        metalness: 0.4,
      })
    );

    const conduitG = new THREE.Group();
    conduitG.position.set(cx, 0.04, cz);
    conduitG.rotation.y = -rad;

    const coreStrip = new THREE.Mesh(conduitCoreGeo, conduitMat);
    coreStrip.scale.set(1, 1, cLen);
    conduitG.add(coreStrip);

    for (const sx of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(conduitRailGeo, mats.structuralSteel);
      rail.position.x = sx;
      rail.scale.set(1, 1, cLen);
      rail.receiveShadow = true;
      conduitG.add(rail);
    }
    const clampCount = Math.floor(cLen / 4.8);
    for (let c = 0; c < clampCount; c++) {
      const czLocal = -cLen * 0.5 + 2.4 + c * 4.8;
      const clamp = new THREE.Mesh(conduitClampGeo, mats.brushedGunmetal);
      clamp.position.set(0, 0.04, czLocal);
      clamp.receiveShadow = true;
      conduitG.add(clamp);
    }
    group.add(conduitG);

    // Diegetic Orrery parapet world-completion jewel aligned with each conduit
    const orreryNodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4858,
        emissive: accentColor.clone(),
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.6,
      })
    );
    const orreryNode = new THREE.Mesh(orreryStatusNodeGeo, orreryNodeMat);
    orreryNode.position.set(Math.sin(rad) * 8.42, 1.56, -Math.cos(rad) * 8.42);
    orreryGroup.add(orreryNode);

    // --- B. Elevated Reinforced Gateway Dais & Custom Portal Group ---
    const gwGroup = new THREE.Group();
    gwGroup.name = `Gateway_${layout.id}`;
    gwGroup.position.set(gx, 0, gz);
    gwGroup.rotation.y = rotY;
    group.add(gwGroup);

    const daisH = isSingularity ? 0.48 : 0.36;
    const daisR = isSingularity ? 6.6 : 5.2;
    addContactShadow(gx, gz, daisR * 2.4, daisR * 2.4, 0.025);

    const daisBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(daisR * 0.94, daisR, daisH, 8)),
      isSingularity ? darkChromeMat : mats.weatheredConcrete
    );
    daisBase.position.y = daisH * 0.5;
    daisBase.receiveShadow = true;
    daisBase.castShadow = true;
    gwGroup.add(daisBase);

    const daisTrim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(daisR * 0.78, daisR * 0.84, 0.08, 8)),
      mats.brushedGunmetal
    );
    daisTrim.position.y = daisH + 0.04;
    daisTrim.receiveShadow = true;
    gwGroup.add(daisTrim);

    // Walkable dais platform entry (smooth step-up within player stepTolerance)
    const platHalf = isSingularity ? 4.8 : 3.6;
    platforms.push({
      mesh: daisBase,
      minX: gx - platHalf,
      maxX: gx + platHalf,
      minZ: gz - platHalf,
      maxZ: gz + platHalf,
      topY: daisH,
      ttl: 999999,
    });

    // Dais completion status beacon plate at front threshold
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4858,
        emissive: accentColor.clone(),
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    const thresholdBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(isSingularity ? 5.6 : 4.2, 0.09, 0.32)),
      beaconMat
    );
    thresholdBar.position.set(0, daisH + 0.06, daisR * 0.72);
    gwGroup.add(thresholdBar);

    // Custom Swirling Portal Vortex Disc
    const vortexMat = trackMat(
      createGatewayVortexShader(meta.accent, layout.secondaryColor, layout.distortion)
    );
    const vortexR = isSingularity ? 4.25 : 3.25;
    const vortexY = daisH + (isSingularity ? 5.6 : 4.35);
    const vortexMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(vortexR, 40)), vortexMat);
    vortexMesh.position.set(0, vortexY, 0.08);
    gwGroup.add(vortexMesh);

    // Subtle localized Volumetric Light Cone at each gateway
    addVolumetricShaft(
      gwGroup,
      accentNum,
      isSingularity ? 0.14 : 0.1,
      isSingularity ? 1.6 : 1.15,
      isSingularity ? 4.4 : 3.4,
      isSingularity ? 18 : 13,
      0,
      daisH + (isSingularity ? 9.0 : 6.5),
      0.35
    );

    // --- C. BESPOKE 3D ARCHITECTURE FOR EACH OF THE 8 WORLDS ---
    if (layout.id === 'impact') {
      // 1. IMPACT: Shattered concrete highway-overpass arch with rebar ribs, 5 orbiting debris chunks, unstable amber sparks
      const leftPier = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.1, 7.6, 2.8)),
        mats.weatheredConcrete
      );
      leftPier.position.set(-4.1, daisH + 3.8, 0);
      leftPier.rotation.z = -0.07;
      leftPier.castShadow = true;
      leftPier.receiveShadow = true;

      const rightPier = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.1, 8.2, 2.8)),
        mats.weatheredConcrete
      );
      rightPier.position.set(4.1, daisH + 4.1, 0);
      rightPier.rotation.z = 0.05;
      rightPier.castShadow = true;
      rightPier.receiveShadow = true;

      // Cracked leaning highway overpass deck halves splitting apart at the center apex!
      const deckHalfL = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(4.8, 1.35, 3.3)),
        mats.impactGroundPbr
      );
      deckHalfL.position.set(-2.5, daisH + 8.0, 0);
      deckHalfL.rotation.z = 0.18;
      deckHalfL.castShadow = true;

      const deckHalfR = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(4.6, 1.35, 3.3)),
        mats.impactGroundPbr
      );
      deckHalfR.position.set(2.55, daisH + 8.35, 0);
      deckHalfR.rotation.z = -0.22;
      deckHalfR.castShadow = true;

      // Crushed highway jersey barriers flanking the base
      for (const sx of [-4.6, 4.6]) {
        const jersey = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.1, 1.15, 2.6)),
          mats.hazardStripe
        );
        jersey.position.set(sx, daisH + 0.58, 1.8);
        jersey.rotation.y = sx < 0 ? 0.35 : -0.35;
        jersey.castShadow = true;
        gwGroup.add(jersey);
      }

      // Twisted protruding rebar ribs tearing out of the broken concrete split
      const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6));
      for (let r = 0; r < 14; r++) {
        const isLeft = r % 2 === 0;
        const bar = new THREE.Mesh(rebarGeo, mats.structuralSteel);
        bar.position.set(
          isLeft ? -0.55 - (r % 3) * 0.25 : 0.55 + (r % 3) * 0.25,
          daisH + 7.7 + ((r % 4) - 1.5) * 0.35,
          ((r % 5) - 2) * 0.52
        );
        bar.rotation.z = (isLeft ? -1 : 1) * (1.15 + (r % 3) * 0.22);
        bar.rotation.y = ((r % 3) - 1) * 0.3;
        gwGroup.add(bar);
      }
      gwGroup.add(leftPier, rightPier, deckHalfL, deckHalfR);

      // 5 orbiting suspended concrete debris chunks floating around the frame
      for (let c = 0; c < 5; c++) {
        const chunk = new THREE.Mesh(
          shardRockGeo,
          c % 2 === 0 ? mats.weatheredConcrete : mats.impactGroundPbr
        );
        chunk.scale.set(0.85 + (c % 3) * 0.35, 0.55 + (c % 2) * 0.45, 0.75 + (c % 3) * 0.25);
        chunk.castShadow = true;
        gwGroup.add(chunk);
        impactDebrisChunks.push({
          mesh: chunk,
          orbitRadius: 4.5 + (c % 3) * 0.9,
          orbitAngle: (c / 5) * Math.PI * 2,
          orbitSpeed: 0.28 + c * 0.06,
          baseY: daisH + 3.2 + c * 1.25,
          bobAmp: 0.42 + (c % 2) * 0.25,
          phase: c * 1.3,
          rotX: 0.3 + c * 0.12,
          rotY: 0.45 - c * 0.08,
        });
      }

      // Unstable orange-amber sparks rising through the cracked overpass
      for (let s = 0; s < 14; s++) {
        const sp = new THREE.Mesh(sparkGeo, emberSparkMat);
        sp.scale.setScalar(0.55 + (s % 3) * 0.25);
        gwGroup.add(sp);
        risingParticles.push({
          mesh: sp,
          baseX: (rand() - 0.5) * 6.8,
          baseZ: (rand() - 0.5) * 2.2,
          minY: daisH + 0.5,
          maxY: daisH + 9.2,
          speed: 1.4 + rand() * 1.6,
          swayAmp: 0.35 + rand() * 0.3,
          phase: rand() * Math.PI * 2,
        });
      }

      addLocalObstacle(gx, gz, rotY, -4.1, 0, 1.6, 8.6);
      addLocalObstacle(gx, gz, rotY, 4.1, 0, 1.6, 8.6);
    } else if (layout.id === 'whiteout') {
      // 2. WHITEOUT: Jagged crystalline glacier monoliths piercing a frost-covered cryo bulkhead frame + icicle teeth + cyan mist
      const bulkL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 8.0, 2.2)), frostSteelMat);
      bulkL.position.set(-4.0, daisH + 4.0, 0);
      bulkL.castShadow = true;
      const bulkR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 8.0, 2.2)), frostSteelMat);
      bulkR.position.set(4.0, daisH + 4.0, 0);
      bulkR.castShadow = true;
      const bulkTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 1.45, 2.4)), mats.brushedGunmetal);
      bulkTop.position.set(0, daisH + 8.4, 0);
      bulkTop.castShadow = true;

      // Industrial cryo coolant pipes & valves along outer flanks
      const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 7.2, 10));
      for (const sx of [-5.1, 5.1]) {
        const pipe = new THREE.Mesh(pipeGeo, mats.structuralSteel);
        pipe.position.set(sx, daisH + 3.8, 0.4);
        gwGroup.add(pipe);
      }
      gwGroup.add(bulkL, bulkR, bulkTop);

      // Jagged crystalline glacier monolith spires piercing diagonally through the bulkhead!
      const glacierDefs = [
        { x: -4.8, y: 2.6, z: 0.8, rx: 0.12, rz: -0.28, r: 1.25, h: 6.4 },
        { x: -3.5, y: 7.4, z: -0.3, rx: -0.15, rz: 0.42, r: 1.05, h: 5.2 },
        { x: 4.8, y: 2.9, z: 0.7, rx: 0.1, rz: 0.25, r: 1.3, h: 6.8 },
        { x: 3.6, y: 7.6, z: -0.2, rx: 0.14, rz: -0.38, r: 1.0, h: 5.0 },
        { x: -1.4, y: 9.6, z: 0.2, rx: -0.1, rz: -0.22, r: 0.85, h: 3.8 },
        { x: 1.6, y: 9.8, z: -0.1, rx: 0.12, rz: 0.28, r: 0.92, h: 4.1 },
        { x: -5.4, y: 1.4, z: 1.6, rx: 0.28, rz: -0.45, r: 0.95, h: 3.4 },
        { x: 5.3, y: 1.5, z: 1.5, rx: 0.24, rz: 0.48, r: 0.9, h: 3.2 },
      ];
      for (const gd of glacierDefs) {
        const spire = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(gd.r, gd.h, 5)),
          glacialIceMat
        );
        spire.position.set(gd.x, daisH + gd.y, gd.z);
        spire.rotation.set(gd.rx, gd.x * 0.7, gd.rz);
        spire.castShadow = true;
        gwGroup.add(spire);
      }

      // Frosted icicle teeth hanging beneath the upper cryo lintel
      const icicleGeo = trackGeo(new THREE.ConeGeometry(0.18, 1.35, 5));
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const ix = THREE.MathUtils.lerp(-3.1, 3.1, t);
        const lenScale = 0.65 + Math.abs(Math.sin(i * 2.1)) * 0.85;
        const icicle = new THREE.Mesh(icicleGeo, glacialIceMat);
        icicle.rotation.x = Math.PI;
        icicle.scale.set(0.85, lenScale, 0.85);
        icicle.position.set(ix, daisH + 7.55 - lenScale * 0.45, 0.55 + (i % 2) * 0.35);
        gwGroup.add(icicle);
      }

      // Low hovering pale-cyan cryo mist layer over the frost threshold
      const cryoMist = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(4.3, 24)), cryoMistMat);
      cryoMist.rotation.x = -Math.PI / 2;
      cryoMist.position.set(0, daisH + 0.16, 1.45);
      gwGroup.add(cryoMist);

      // Gentle drifting pale-cyan frost crystal motes
      for (let s = 0; s < 12; s++) {
        const mote = new THREE.Mesh(sparkGeo, iceMoteMat);
        mote.scale.setScalar(0.5 + (s % 3) * 0.2);
        gwGroup.add(mote);
        risingParticles.push({
          mesh: mote,
          baseX: (rand() - 0.5) * 7.2,
          baseZ: 0.4 + rand() * 2.4,
          minY: daisH + 0.6,
          maxY: daisH + 8.6,
          speed: 0.45 + rand() * 0.55,
          swayAmp: 0.55 + rand() * 0.4,
          phase: rand() * Math.PI * 2,
        });
      }

      addLocalObstacle(gx, gz, rotY, -4.1, 0, 1.65, 8.6);
      addLocalObstacle(gx, gz, rotY, 4.1, 0, 1.65, 8.6);
    } else if (layout.id === 'inferno') {
      // 3. INFERNO: Dark jagged basalt obsidian caldera pillars, industrial thermal louver baffles, recessed pulsing magma veins
      const basaltClusterDefs = [
        { x: -4.2, z: 0.0, r: 1.15, h: 8.8, tilt: 0.06 },
        { x: -5.3, z: 0.7, r: 0.85, h: 5.8, tilt: -0.1 },
        { x: -3.5, z: -0.9, r: 0.9, h: 7.4, tilt: 0.08 },
        { x: 4.2, z: 0.0, r: 1.15, h: 9.0, tilt: -0.06 },
        { x: 5.3, z: 0.7, r: 0.85, h: 6.1, tilt: 0.1 },
        { x: 3.5, z: -0.9, r: 0.9, h: 7.5, tilt: -0.08 },
      ];
      for (const bd of basaltClusterDefs) {
        const col = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(bd.r * 0.72, bd.r * 1.12, bd.h, 6)),
          obsidianBasaltMat
        );
        col.position.set(bd.x, daisH + bd.h * 0.5, bd.z);
        col.rotation.z = bd.tilt;
        col.castShadow = true;
        col.receiveShadow = true;
        gwGroup.add(col);
      }

      // Jagged obsidian caldera arch crown + steel exhaust hood
      const hood = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(10.2, 1.7, 2.7)),
        mats.structuralSteel
      );
      hood.position.set(0, daisH + 8.65, 0);
      hood.castShadow = true;
      gwGroup.add(hood);

      // Industrial thermal louver baffles mounted down both outer flanks & across the exhaust crown
      const baffleGeo = trackGeo(new THREE.BoxGeometry(1.45, 0.22, 1.95));
      for (const side of [-1, 1]) {
        for (let b = 0; b < 7; b++) {
          const fin = new THREE.Mesh(baffleGeo, mats.brushedGunmetal);
          fin.position.set(side * 4.95, daisH + 1.4 + b * 1.05, 0.25);
          fin.rotation.z = side * 0.42;
          fin.castShadow = true;
          gwGroup.add(fin);
        }
      }
      const crownLouverGeo = trackGeo(new THREE.BoxGeometry(6.8, 0.18, 0.55));
      for (let b = 0; b < 4; b++) {
        const lvr = new THREE.Mesh(crownLouverGeo, mats.corrugatedWall);
        lvr.position.set(0, daisH + 8.2 + b * 0.36, 1.25);
        lvr.rotation.x = 0.45;
        gwGroup.add(lvr);
      }

      // Recessed molten magma veins pulsing across the threshold & up inner basalt cracks
      const floorVeinGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.08, 3.6));
      for (let v = -2; v <= 2; v++) {
        const vein = new THREE.Mesh(floorVeinGeo, magmaVeinMat);
        vein.position.set(v * 1.15, daisH + 0.05, 1.9);
        vein.rotation.y = v * 0.22;
        gwGroup.add(vein);
      }
      const verticalVeinGeo = trackGeo(new THREE.BoxGeometry(0.18, 6.2, 0.18));
      for (const sx of [-3.35, 3.35]) {
        const vVein = new THREE.Mesh(verticalVeinGeo, magmaVeinMat);
        vVein.position.set(sx, daisH + 3.6, 0.72);
        gwGroup.add(vVein);
      }

      // Subtle rising orange thermal heat-shimmer veil above the caldera threshold
      const shimmerVeil = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(6.0, 2.2)),
        thermalShimmerMat
      );
      shimmerVeil.position.set(0, daisH + 1.15, 1.35);
      gwGroup.add(shimmerVeil);

      // Rising volcanic thermal embers
      for (let s = 0; s < 14; s++) {
        const em = new THREE.Mesh(sparkGeo, emberSparkMat);
        em.scale.setScalar(0.5 + (s % 3) * 0.22);
        gwGroup.add(em);
        risingParticles.push({
          mesh: em,
          baseX: (rand() - 0.5) * 6.5,
          baseZ: 0.2 + (rand() - 0.5) * 2.5,
          minY: daisH + 0.3,
          maxY: daisH + 9.4,
          speed: 1.6 + rand() * 1.8,
          swayAmp: 0.4 + rand() * 0.25,
          phase: rand() * Math.PI * 2,
        });
      }

      addLocalObstacle(gx, gz, rotY, -4.3, 0, 1.8, 9.0);
      addLocalObstacle(gx, gz, rotY, 4.3, 0, 1.8, 9.0);
    } else if (layout.id === 'drowning') {
      // 4. DROWNING: Heavy circular riveted deep-sea pressure bulkhead ring, curved hydro-baffles, turquoise energy curtain, floating bubbles
      const ringCenterY = daisH + 4.35;
      const bulkheadRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.85, 0.68, 12, 36)),
        mats.brushedGunmetal
      );
      bulkheadRing.position.set(0, ringCenterY, 0);
      bulkheadRing.castShadow = true;
      bulkheadRing.receiveShadow = true;
      gwGroup.add(bulkheadRing);

      const innerFlange = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.32, 0.22, 8, 36)),
        mats.structuralSteel
      );
      innerFlange.position.set(0, ringCenterY, 0.32);
      gwGroup.add(innerFlange);

      // Splayed steel drydock cradle feet anchoring the circular bulkhead onto the dais
      for (const sx of [-3.3, 3.3]) {
        const foot = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.75, 2.2, 2.8)),
          mats.weatheredConcrete
        );
        foot.position.set(sx, daisH + 1.1, 0);
        foot.rotation.z = sx < 0 ? -0.22 : 0.22;
        foot.castShadow = true;
        gwGroup.add(foot);
      }

      // 24 machined heavy rivets around the pressure bulkhead ring
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rv = new THREE.Mesh(rivetGeo, brassAccentMat);
        rv.position.set(Math.cos(a) * 3.85, ringCenterY + Math.sin(a) * 3.85, 0.65);
        rv.rotation.x = Math.PI / 2;
        gwGroup.add(rv);
      }

      // Curved marine hydro-baffles flaring around upper 220° arc
      const hydroBaffleGeo = trackGeo(new THREE.BoxGeometry(0.32, 1.35, 1.85));
      for (let i = 0; i < 11; i++) {
        const a = THREE.MathUtils.lerp(-0.18 * Math.PI, 1.18 * Math.PI, i / 10);
        const baffle = new THREE.Mesh(hydroBaffleGeo, i % 3 === 0 ? mats.hazardStripe : mats.structuralSteel);
        baffle.position.set(Math.cos(a) * 4.82, ringCenterY + Math.sin(a) * 4.82, -0.15);
        baffle.rotation.z = a - Math.PI / 2;
        baffle.castShadow = true;
        gwGroup.add(baffle);
      }

      // Cascading translucent turquoise energy curtain
      const curtain = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(6.1, 7.6)),
        waterCurtainMat
      );
      curtain.position.set(0, daisH + 3.9, 0.42);
      gwGroup.add(curtain);

      // 18 floating abyssal bubbles rising smoothly around the pressure ring
      for (let b = 0; b < 18; b++) {
        const bub = new THREE.Mesh(bubbleGeo, bubbleMat);
        bub.scale.setScalar(0.55 + (b % 4) * 0.34);
        gwGroup.add(bub);
        risingParticles.push({
          mesh: bub,
          baseX: (rand() - 0.5) * 7.6,
          baseZ: 0.5 + rand() * 2.4,
          minY: daisH + 0.4,
          maxY: daisH + 9.2,
          speed: 0.75 + rand() * 0.95,
          swayAmp: 0.32 + rand() * 0.35,
          phase: rand() * Math.PI * 2,
        });
      }

      addLocalObstacle(gx, gz, rotY, -3.9, 0, 1.5, 7.5);
      addLocalObstacle(gx, gz, rotY, 3.9, 0, 1.5, 7.5);
    } else if (layout.id === 'voidfall') {
      // 5. VOIDFALL: Broken disconnected obsidian frame segments physically hovering in zero-G around a violet spatial-warp horizon
      // Snapped basal anchor stubs on dais
      for (const sx of [-3.9, 3.9]) {
        const stub = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.8, 1.2, 2.0)),
          voidObsidianMat
        );
        stub.position.set(sx, daisH + 0.6, 0);
        stub.castShadow = true;
        gwGroup.add(stub);
      }

      // 8 disconnected obsidian & titanium frame segments hovering in zero-G!
      const segConfigs = [
        { x: -4.15, y: 2.8, z: 0.15, sx: 1.5, sy: 2.1, sz: 1.7, rz: -0.14 },
        { x: -4.35, y: 5.5, z: -0.2, sx: 1.35, sy: 2.2, sz: 1.5, rz: 0.16 },
        { x: -2.65, y: 8.1, z: 0.25, sx: 2.3, sy: 1.25, sz: 1.6, rz: 0.36 },
        { x: 0.0, y: 9.05, z: -0.15, sx: 2.2, sy: 1.3, sz: 1.8, rz: 0.04 },
        { x: 2.75, y: 8.0, z: 0.2, sx: 2.3, sy: 1.25, sz: 1.6, rz: -0.34 },
        { x: 4.35, y: 5.4, z: -0.25, sx: 1.35, sy: 2.1, sz: 1.5, rz: -0.18 },
        { x: 4.15, y: 2.75, z: 0.15, sx: 1.5, sy: 2.0, sz: 1.7, rz: 0.12 },
        { x: 0.0, y: 1.1, z: -1.1, sx: 2.6, sy: 0.85, sz: 1.2, rz: -0.05 },
      ];
      const segTrimMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xb64cff,
          emissive: 0x8e32e8,
          emissiveIntensity: 0.95,
          roughness: 0.22,
          metalness: 0.4,
        })
      );
      segConfigs.forEach((sc, idx) => {
        const holder = new THREE.Group();
        const block = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(sc.sx, sc.sy, sc.sz)),
          idx % 2 === 0 ? voidObsidianMat : mats.brushedGunmetal
        );
        block.castShadow = true;
        const seam = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(sc.sx * 1.03, 0.1, sc.sz * 1.03)),
          segTrimMat
        );
        holder.add(block, seam);
        holder.position.set(sc.x, daisH + sc.y, sc.z);
        holder.rotation.set(0.08 * ((idx % 3) - 1), 0.12 * ((idx % 2) * 2 - 1), sc.rz);
        gwGroup.add(holder);

        voidfallSegments.push({
          mesh: holder,
          basePos: holder.position.clone(),
          baseRot: holder.rotation.clone(),
          bobAmp: 0.28 + (idx % 3) * 0.14,
          bobSpeed: 0.9 + (idx % 4) * 0.22,
          rotAmpX: 0.09,
          rotAmpY: 0.12,
          rotAmpZ: 0.08,
          phase: idx * 0.95,
        });
      });

      // 6 smaller orbiting zero-G obsidian shards + 2 thin gravitational-lensing distortion halos
      for (let i = 0; i < 6; i++) {
        const shard = new THREE.Mesh(shardRockGeo, voidObsidianMat);
        shard.scale.set(0.42, 0.72, 0.36);
        const a = (i / 6) * Math.PI * 2;
        shard.position.set(Math.cos(a) * 5.2, daisH + 4.5 + Math.sin(a) * 3.1, (i % 2 === 0 ? 1 : -1) * 0.9);
        gwGroup.add(shard);
        voidfallSegments.push({
          mesh: shard,
          basePos: shard.position.clone(),
          baseRot: shard.rotation.clone(),
          bobAmp: 0.45,
          bobSpeed: 1.3 + i * 0.15,
          rotAmpX: 0.45,
          rotAmpY: 0.65,
          rotAmpZ: 0.35,
          phase: i * 1.15,
        });
      }

      const lensRingA = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.65, 0.055, 6, 48)),
        segTrimMat
      );
      lensRingA.position.set(0, vortexY, 0.12);
      lensRingA.rotation.x = 0.28;
      gwGroup.add(lensRingA);
      voidfallSegments.push({
        mesh: lensRingA,
        basePos: lensRingA.position.clone(),
        baseRot: lensRingA.rotation.clone(),
        bobAmp: 0.05,
        bobSpeed: 0.7,
        rotAmpX: 0.25,
        rotAmpY: 0.35,
        rotAmpZ: 0.22,
        phase: 0.4,
      });

      addLocalObstacle(gx, gz, rotY, -4.1, 0, 1.4, 8.2);
      addLocalObstacle(gx, gz, rotY, 4.1, 0, 1.4, 8.2);
    } else if (layout.id === 'extinction') {
      // 6. EXTINCTION: Buckled steel bio-containment frame strangled by thick gnarled dark roots, glowing emerald alien vines & pulsing spore pods
      const colL = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.55, 8.1, 1.95)),
        mats.corrugatedWall
      );
      colL.position.set(-4.05, daisH + 3.9, 0);
      colL.rotation.z = 0.11; // buckled inward by crushing root mass!
      colL.castShadow = true;

      const colR = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.55, 7.9, 1.95)),
        mats.corrugatedWall
      );
      colR.position.set(4.1, daisH + 3.85, 0.15);
      colR.rotation.z = -0.09;
      colR.castShadow = true;

      const header = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(9.6, 1.3, 2.2)),
        mats.hazardStripe
      );
      header.position.set(0.15, daisH + 8.15, 0);
      header.rotation.z = -0.08; // visibly warped quarantine header
      header.castShadow = true;
      gwGroup.add(colL, colR, header);

      // Thick gnarled dark roots & intertwined glowing emerald alien vine tendrils (true 3D CatmullRom tubes!)
      const rootCurves = [
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-5.2, daisH, 1.6),
          new THREE.Vector3(-4.5, daisH + 2.4, 1.1),
          new THREE.Vector3(-3.3, daisH + 4.8, -0.7),
          new THREE.Vector3(-4.2, daisH + 7.2, 0.9),
          new THREE.Vector3(-1.2, daisH + 8.9, 0.6),
          new THREE.Vector3(2.4, daisH + 8.4, -0.4),
        ]),
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(5.3, daisH, 1.5),
          new THREE.Vector3(4.6, daisH + 2.2, -0.9),
          new THREE.Vector3(3.4, daisH + 4.9, 0.95),
          new THREE.Vector3(4.3, daisH + 7.3, -0.5),
          new THREE.Vector3(1.5, daisH + 8.8, 0.8),
          new THREE.Vector3(-2.6, daisH + 7.9, -0.6),
        ]),
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-4.8, daisH + 0.2, -1.8),
          new THREE.Vector3(-3.6, daisH + 2.8, 0.9),
          new THREE.Vector3(-4.7, daisH + 5.8, -0.8),
          new THREE.Vector3(-3.1, daisH + 8.6, 0.4),
        ]),
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(4.7, daisH + 0.2, -1.7),
          new THREE.Vector3(3.7, daisH + 3.1, 0.85),
          new THREE.Vector3(4.8, daisH + 6.0, -0.75),
          new THREE.Vector3(3.0, daisH + 8.5, 0.5),
        ]),
      ];

      rootCurves.forEach((curve, idx) => {
        const thickRoot = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(curve, 26, idx < 2 ? 0.36 : 0.24, 7, false)),
          darkVineMat
        );
        thickRoot.castShadow = true;
        gwGroup.add(thickRoot);

        // Intertwined thin glowing emerald alien tendril hugging each dark root
        const pts = curve.getPoints(16).map((pt, pIdx) =>
          pt.clone().add(
            new THREE.Vector3(
              Math.cos(pIdx * 1.1 + idx) * 0.34,
              Math.sin(pIdx * 0.9) * 0.14,
              Math.sin(pIdx * 1.1 + idx) * 0.34
            )
          )
        );
        const veinCurve = new THREE.CatmullRomCurve3(pts);
        const emeraldTendril = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(veinCurve, 22, 0.085, 6, false)),
          bioVeinMat
        );
        gwGroup.add(emeraldTendril);
      });

      // 10 Pulsing Alien Spore Pods nestled along the gnarled roots & header
      const podGeo = trackGeo(new THREE.SphereGeometry(0.36, 10, 8));
      const podPositions: Array<[number, number, number, number]> = [
        [-4.5, 1.6, 1.2, 1.15],
        [-3.4, 4.4, 0.9, 0.95],
        [-4.3, 6.8, 0.95, 1.05],
        [-1.8, 8.7, 0.85, 1.2],
        [0.4, 8.85, 0.95, 1.1],
        [2.2, 8.5, 0.75, 0.95],
        [4.3, 6.5, 0.9, 1.1],
        [3.5, 4.1, 1.0, 0.9],
        [4.6, 1.8, 1.1, 1.25],
        [-4.8, 0.7, 1.9, 0.85],
      ];
      podPositions.forEach(([px, py, pz, sc], idx) => {
        const pMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x225a3c,
            emissive: 0x32f59b,
            emissiveIntensity: 0.85,
            roughness: 0.36,
          })
        );
        const pod = new THREE.Mesh(podGeo, pMat);
        pod.position.set(px, daisH + py, pz);
        pod.scale.set(sc, sc * 1.25, sc);
        gwGroup.add(pod);
        sporePods.push({ mesh: pod, mat: pMat, phase: idx * 0.78, baseScale: sc });
      });

      // Drifting tiny bioluminescent spores
      for (let s = 0; s < 12; s++) {
        const sp = new THREE.Mesh(sparkGeo, bioVeinMat);
        sp.scale.setScalar(0.45 + (s % 3) * 0.18);
        gwGroup.add(sp);
        risingParticles.push({
          mesh: sp,
          baseX: (rand() - 0.5) * 7.4,
          baseZ: 0.4 + rand() * 2.2,
          minY: daisH + 0.5,
          maxY: daisH + 8.8,
          speed: 0.55 + rand() * 0.65,
          swayAmp: 0.48 + rand() * 0.35,
          phase: rand() * Math.PI * 2,
        });
      }

      addLocalObstacle(gx, gz, rotY, -4.1, 0, 1.65, 8.4);
      addLocalObstacle(gx, gz, rotY, 4.1, 0, 1.65, 8.4);
    } else if (layout.id === 'warfront') {
      // 7. WARFRONT: Heavy angled armored military blast-door frame, hazard-striped concrete buttresses, dual spotlight/turret housings, amber tactical beacon
      for (const side of [-1, 1]) {
        // Sloped brutalist armored concrete bunker buttress
        const buttress = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.4, 8.6, 3.6)),
          mats.weatheredConcrete
        );
        buttress.position.set(side * 4.5, daisH + 4.1, 0);
        buttress.rotation.z = side * 0.14;
        buttress.castShadow = true;
        buttress.receiveShadow = true;

        // Hazard-striped blast bumper cheek
        const hazardPanel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.95, 5.4, 2.4)),
          mats.hazardStripe
        );
        hazardPanel.position.set(side * 3.45, daisH + 2.8, 0.95);
        hazardPanel.rotation.z = side * 0.14;
        hazardPanel.castShadow = true;

        // Partially retracted thick steel blast-door leaf
        const doorLeaf = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.15, 7.2, 0.55)),
          mats.brushedGunmetal
        );
        doorLeaf.position.set(side * 3.15, daisH + 3.8, -0.35);

        // Mounted automated spotlight / turret housing on armored wing sponson
        const sponson = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.6, 0.55, 1.6)),
          mats.structuralSteel
        );
        sponson.position.set(side * 5.2, daisH + 6.9, 1.2);

        const turretPivot = new THREE.Group();
        turretPivot.position.set(side * 5.2, daisH + 7.45, 1.2);
        const housing = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.05, 0.72, 1.35)),
          mats.brushedGunmetal
        );
        const barrelL = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 1.25, 8)),
          mats.structuralSteel
        );
        barrelL.rotation.x = Math.PI / 2;
        barrelL.position.set(-0.26, -0.06, 0.95);
        const barrelR = barrelL.clone();
        barrelR.position.x = 0.26;
        const lens = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12)),
          softAmberTrimMat
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, 0.12, 0.72);
        const beamMat = trackMat(createVolumetricLightMaterial(0xe8c454, 0.1));
        volumetricMats.push(beamMat);
        const searchBeam = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.22, 1.45, 6.2, 14, 1, true)),
          beamMat
        );
        searchBeam.rotation.x = Math.PI / 2 + 0.34;
        searchBeam.position.set(0, -0.95, 3.6);
        turretPivot.add(housing, barrelL, barrelR, lens, searchBeam);

        gwGroup.add(buttress, hazardPanel, doorLeaf, sponson, turretPivot);
        warfrontTurrets.push({
          pivot: turretPivot,
          baseYaw: side * -0.25,
          phase: side < 0 ? 0 : Math.PI * 0.75,
        });
      }

      // Heavy angled armored bunker lintel + tactical amber beacon housing on top
      const lintel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(10.6, 2.1, 3.8)),
        mats.brushedGunmetal
      );
      lintel.position.set(0, daisH + 8.55, 0);
      lintel.castShadow = true;

      const lintelHazard = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(7.6, 0.48, 0.18)),
        mats.hazardStripe
      );
      lintelHazard.position.set(0, daisH + 7.95, 1.92);

      const beaconCage = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.55, 0.68, 0.85, 8)),
        mats.structuralSteel
      );
      beaconCage.position.set(0, daisH + 10.0, 0.8);

      const beaconLens = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.52, 12)),
        warfrontBeaconMat
      );
      beaconLens.position.set(0, daisH + 10.05, 0.8);
      gwGroup.add(lintel, lintelHazard, beaconCage, beaconLens);

      addLocalObstacle(gx, gz, rotY, -4.5, 0, 1.95, 8.8);
      addLocalObstacle(gx, gz, rotY, 4.5, 0, 1.95, 8.8);
    } else {
      // 8. SINGULARITY (Center-North Apex at (0,0,-40)): Monumental 13m dark-chrome brutalist hyper-monolith arch with nested rotating crimson/cyan data lattices
      // Ceremonial stepped front approach on the grand dais
      const frontStep = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(8.6, daisH * 0.5, 2.4)),
        mats.brushedGunmetal
      );
      frontStep.position.set(0, daisH * 0.25, daisR * 0.96);
      frontStep.receiveShadow = true;
      gwGroup.add(frontStep);

      for (const side of [-1, 1]) {
        // Primary towering 13m dark-chrome hyper-monolith spire
        const monoMain = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.3, 12.8, 3.4)),
          darkChromeMat
        );
        monoMain.position.set(side * 5.2, daisH + 6.4, 0);
        monoMain.castShadow = true;
        monoMain.receiveShadow = true;

        // Sharp cantilevered brutalist inner blade fin rising to 13.4m
        const bladeFin = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.85, 13.4, 4.4)),
          mats.brushedGunmetal
        );
        bladeFin.position.set(side * 6.45, daisH + 6.7, -0.3);
        bladeFin.rotation.z = side * 0.08;
        bladeFin.castShadow = true;

        // Precision inward-sweeping monolith shoulder converging into the crown
        const crownArm = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(4.2, 1.65, 2.9)),
          darkChromeMat
        );
        crownArm.position.set(side * 2.8, daisH + 12.2, 0);
        crownArm.rotation.z = side * -0.24;
        crownArm.castShadow = true;

        // Vertical recessed crimson/cyan data rail inset into monolith column face
        const railLine = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.14, 10.6, 0.14)),
          side < 0 ? crimsonDataMat : cyanDataMat
        );
        railLine.position.set(side * 4.02, daisH + 5.8, 1.72);

        gwGroup.add(monoMain, bladeFin, crownArm, railLine);
      }

      // Precision chrome aperture bezel around the Singularity reality-distortion vortex
      const singBezel = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(4.55, 0.24, 10, 48)),
        darkChromeMat
      );
      singBezel.position.set(0, vortexY, 0.08);
      gwGroup.add(singBezel);

      // Axis-aligned solid box collision for Singularity's twin hyper-monolith towers
      boxObstacles.push(
        {
          minX: gx - 6.8,
          maxX: gx - 3.9,
          minZ: gz - 2.3,
          maxZ: gz + 2.3,
          minY: 0,
          maxY: 13.8,
        },
        {
          minX: gx + 3.9,
          maxX: gx + 6.8,
          minZ: gz - 2.3,
          maxZ: gz + 2.3,
          minY: 0,
          maxY: 13.8,
        }
      );
    }

    gatewayStatusVisuals.push({
      worldId: layout.id,
      conduitMat,
      beaconMat,
      orreryNodeMat,
      vortexMat,
      baseColor: accentColor,
    });

    gateways.push({
      worldId: layout.id,
      name: meta.name,
      subtitle: meta.subtitle,
      catastrophe: meta.catastrophe,
      description: meta.description,
      bossName: meta.bossName,
      accent: meta.accent,
      pos: gwPos,
      facingDir,
      vortexMat,
    });

    spatialSources.push({
      x: gx,
      z: gz,
      radius: isSingularity ? 18 : 14,
      kind: 'gateway',
    });
  }

  // Dedicated Singularity nested rotating crimson-and-cyan geometric data lattices + PointLight #3
  const singLatticeGroup = new THREE.Group();
  singLatticeGroup.position.set(0, 11.6, -40);
  group.add(singLatticeGroup);

  const singOuterLattice = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(2.35, 0)),
    crimsonDataMat
  );
  const singInnerLattice = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.55, 0)),
    cyanDataMat
  );
  const singFlankRingL = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.65, 0.07, 6, 6)),
    crimsonDataMat
  );
  singFlankRingL.position.set(-5.2, -5.2, 0);
  singFlankRingL.rotation.x = Math.PI / 2;

  const singFlankRingR = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.65, 0.07, 6, 6)),
    cyanDataMat
  );
  singFlankRingR.position.set(5.2, -5.2, 0);
  singFlankRingR.rotation.x = Math.PI / 2;
  singLatticeGroup.add(singOuterLattice, singInnerLattice, singFlankRingL, singFlankRingR);

  // Localized PointLight #2: Singularity Apex
  const singularityLight = new THREE.PointLight(0xff3b7d, 14, 28, 1.65);
  singularityLight.position.set(0, 8.2, -38.8);
  group.add(singularityLight);

  // =========================================================================
  // 6. REALM ZERO ARCHITECT SPIRE — CANTILEVERED EAST ALCOVE AT (39, 0, 18)
  // =========================================================================
  const rzPos = new THREE.Vector3(39, 0, 18);
  const rzFacing = new THREE.Vector3(-rzPos.x, 0, -rzPos.z).normalize();
  const rzRotY = Math.atan2(-rzPos.x, -rzPos.z);
  const rzMeta = getWorldMeta('realm_zero');

  const rzGroup = new THREE.Group();
  rzGroup.name = 'RealmZeroArchitectSpire';
  rzGroup.position.copy(rzPos);
  rzGroup.rotation.y = rzRotY;
  group.add(rzGroup);

  addContactShadow(rzPos.x, rzPos.z, 13.5, 13.5, 0.025);

  // Cantilevered hexagonal steel-and-concrete alcove terrace projecting boldly over the East abyss
  const rzDeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(6.8, 6.2, 0.85, 6)),
    mats.brushedGunmetal
  );
  rzDeck.position.y = -0.1;
  rzDeck.receiveShadow = true;
  rzDeck.castShadow = true;
  rzGroup.add(rzDeck);

  // Cantilever underside diagonal steel truss struts anchoring into the hub substructure
  for (const sx of [-2.8, 0, 2.8]) {
    const strut = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.65, 0.75, 11.5)),
      mats.structuralSteel
    );
    strut.position.set(sx, -2.6, 3.2);
    strut.rotation.x = 0.42;
    rzGroup.add(strut);
  }

  // Safety glass balustrades along the abyss-facing rear & side edges of the cantilevered East alcove
  const rzRailGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.72, 0.08));
  const rzRailBarGeo = trackGeo(new THREE.BoxGeometry(5.4, 0.09, 0.12));
  for (const edgeAngle of [-2.094, Math.PI, 2.094]) {
    const rx = Math.sin(edgeAngle) * 5.7;
    const rz = Math.cos(edgeAngle) * 5.7;
    const railGlass = new THREE.Mesh(rzRailGeo, mats.architectGlass);
    railGlass.position.set(rx, 0.72, rz);
    railGlass.rotation.y = edgeAngle;
    const railBar = new THREE.Mesh(rzRailBarGeo, mats.brushedGunmetal);
    railBar.position.set(rx, 1.15, rz);
    railBar.rotation.y = edgeAngle;
    rzGroup.add(railGlass, railBar);
  }

  platforms.push({
    mesh: rzDeck,
    minX: rzPos.x - 5.2,
    maxX: rzPos.x + 5.2,
    minZ: rzPos.z - 5.2,
    maxZ: rzPos.z + 5.2,
    topY: 0.32,
    ttl: 999999,
  });

  // Three soaring asymmetrical drafting-compass titanium pylons converging around the blueprint spire
  const rzPylonAngles = [-2.25, -Math.PI, 2.25];
  for (let i = 0; i < 3; i++) {
    const a = rzPylonAngles[i];
    const px = Math.sin(a) * 4.5;
    const pz = Math.cos(a) * 4.5;
    const pylon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.85, 10.6, 1.35)),
      mats.brushedGunmetal
    );
    pylon.position.set(px, 5.1, pz);
    pylon.rotation.y = a;
    pylon.rotation.x = 0.18;
    pylon.castShadow = true;
    rzGroup.add(pylon);

    const glassBlade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 8.2, 1.65)),
      mats.architectGlass
    );
    glassBlade.position.set(px * 0.86, 4.6, pz * 0.86);
    glassBlade.rotation.y = a;
    rzGroup.add(glassBlade);

    addLocalObstacle(rzPos.x, rzPos.z, rzRotY, px, pz, 0.95, 10.5);
  }

  // Holographic Blueprint Projection Pedestal & Swirling Architect Portal Disc
  const rzVortexMat = trackMat(createGatewayVortexShader(rzMeta.accent, '#0c2e48', 0.85));
  const rzVortex = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(2.75, 36)), rzVortexMat);
  rzVortex.position.set(0, 4.1, 0.15);
  rzGroup.add(rzVortex);

  const rzBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.92, 0.14, 8, 36)),
    softCyanTrimMat
  );
  rzBezel.position.set(0, 4.1, 0.15);
  rzGroup.add(rzBezel);

  // Floating holographic blueprint wireframe polyhedra orbiting & hovering above the spire!
  const holoDefs: Array<{ geo: THREE.BufferGeometry; x: number; y: number; z: number; sx: number; sy: number }> = [
    { geo: trackGeo(new THREE.IcosahedronGeometry(1.15, 0)), x: 0, y: 8.6, z: 0, sx: 0.35, sy: 0.55 },
    { geo: trackGeo(new THREE.OctahedronGeometry(0.68, 0)), x: -2.1, y: 7.4, z: 1.1, sx: 0.5, sy: -0.7 },
    { geo: trackGeo(new THREE.DodecahedronGeometry(0.62, 0)), x: 2.1, y: 7.7, z: 1.0, sx: -0.45, sy: 0.65 },
    { geo: trackGeo(new THREE.BoxGeometry(0.85, 0.85, 0.85)), x: 0, y: 10.5, z: -0.4, sx: 0.6, sy: 0.42 },
  ];
  holoDefs.forEach((hd, idx) => {
    const hm = new THREE.Mesh(hd.geo, blueprintWireMat);
    hm.position.set(hd.x, hd.y, hd.z);
    rzGroup.add(hm);
    realmZeroHolos.push({
      mesh: hm,
      baseY: hd.y,
      phase: idx * 1.45,
      speedX: hd.sx,
      speedY: hd.sy,
    });
  });

  addVolumetricShaft(rzGroup, 0x52f7ff, 0.11, 1.1, 3.0, 14, 0, 7.2, 0.2);

  gateways.push({
    worldId: 'realm_zero',
    name: rzMeta.name,
    subtitle: rzMeta.subtitle,
    catastrophe: rzMeta.catastrophe,
    description: rzMeta.description,
    bossName: rzMeta.bossName,
    accent: rzMeta.accent,
    pos: rzPos,
    facingDir: rzFacing,
    vortexMat: rzVortexMat,
  });
  spatialSources.push({ x: rzPos.x, z: rzPos.z, radius: 14, kind: 'gateway' });

  // =========================================================================
  // 7. GRAND RETURN BRIDGE TO LAST HAVEN — SOUTH EDGE (0, 0, 42)
  // =========================================================================
  const havenMeta = getWorldMeta('haven');
  const returnGroup = new THREE.Group();
  returnGroup.name = 'GrandReturnBridgeToHaven';
  returnGroup.position.copy(returnGatePos);
  returnGroup.rotation.y = Math.PI; // local +Z faces North toward (0,0,0)
  group.add(returnGroup);

  addContactShadow(returnGatePos.x, returnGatePos.z, 18, 12, 0.025);

  // Fortified South Bridge Deck Extension & Side Safety Guardrails
  const bridgeDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.5, 0.75, 11.5)),
    mats.weatheredConcrete
  );
  bridgeDeck.position.set(0, -0.2, -1.2);
  bridgeDeck.receiveShadow = true;
  returnGroup.add(bridgeDeck);

  for (const sx of [-7.0, 7.0]) {
    const bRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 1.15, 9.6)),
      mats.structuralSteel
    );
    bRail.position.set(sx, 0.65, -1.0);
    returnGroup.add(bRail);
  }

  // Twin Fortified Airlock Portal Buttresses + Heavy Overhead Airlock Bulkhead Lintel
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.2, 10.2, 4.6)),
      mats.weatheredConcrete
    );
    pylon.position.set(side * 5.8, 5.1, 0);
    pylon.castShadow = true;
    pylon.receiveShadow = true;

    const armorPlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.4, 8.6, 4.9)),
      mats.brushedGunmetal
    );
    armorPlate.position.set(side * 4.35, 4.5, 0);
    armorPlate.castShadow = true;

    const airlockHazard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 7.6, 0.22)),
      mats.hazardStripe
    );
    airlockHazard.position.set(side * 3.9, 4.0, 2.48);

    // Warm sanctuary beacon sconce mounted on inner approach face
    const sconce = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 2.6, 0.25)),
      mats.warmWindowLit
    );
    sconce.position.set(side * 4.85, 5.6, 2.48);

    returnGroup.add(pylon, armorPlate, airlockHazard, sconce);
  }

  const airlockLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16.2, 2.35, 5.2)),
    mats.brushedGunmetal
  );
  airlockLintel.position.set(0, 9.8, 0);
  airlockLintel.castShadow = true;

  const airlockBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.6, 0.48, 0.24)),
    mats.warmWindowLit
  );
  airlockBeam.position.set(0, 8.85, 2.62);
  returnGroup.add(airlockLintel, airlockBeam);

  // Axis-aligned collision boxes for the fortified airlock buttresses
  boxObstacles.push(
    {
      minX: -7.6,
      maxX: -3.7,
      minZ: returnGatePos.z - 2.6,
      maxZ: returnGatePos.z + 2.6,
      minY: 0,
      maxY: 10.5,
    },
    {
      minX: 3.7,
      maxX: 7.6,
      minZ: returnGatePos.z - 2.6,
      maxZ: returnGatePos.z + 2.6,
      minY: 0,
      maxY: 10.5,
    }
  );

  // Warm Golden-Cyan Sanctuary Portal Vortex & Volumetric Shaft
  const returnVortexMat = trackMat(createGatewayVortexShader('#ffc56b', '#2de2ff', 0.8));
  const returnVortex = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(3.45, 40)),
    returnVortexMat
  );
  returnVortex.position.set(0, 4.45, 0.15);
  returnGroup.add(returnVortex);

  addVolumetricShaft(returnGroup, 0xffcf82, 0.14, 1.4, 3.8, 15, 0, 7.6, 0.4);

  // Localized PointLight #3: Return Bridge Warm Sanctuary Beacon
  const returnWarmLight = new THREE.PointLight(0xffb96b, 12, 26, 1.7);
  returnWarmLight.position.set(0, 6.2, returnGatePos.z - 1.2);
  group.add(returnWarmLight);

  gateways.push({
    worldId: 'haven',
    name: havenMeta.name,
    subtitle: 'Return Sanctuary Airlock',
    catastrophe: havenMeta.catastrophe,
    description: havenMeta.description,
    accent: '#ffc56b',
    pos: returnGatePos.clone(),
    facingDir: new THREE.Vector3(0, 0, -1),
    vortexMat: returnVortexMat,
  });

  // =========================================================================
  // 8. INTERACTIVE KINETIC FRACTURE CUBES (SW CALIBRATION ALCOVE DECK)
  // =========================================================================
  const kineticCenter = new THREE.Vector3(-25, 0, 23);
  addContactShadow(kineticCenter.x, kineticCenter.z, 10.5, 10.5, 0.025);

  const kineticPad = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(4.6, 4.9, 0.12, 8)),
    mats.brushedGunmetal
  );
  kineticPad.position.set(kineticCenter.x, 0.06, kineticCenter.z);
  kineticPad.receiveShadow = true;
  group.add(kineticPad);

  const kineticRim = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(4.1, 4.42, 32)),
    softCyanTrimMat
  );
  kineticRim.rotation.x = -Math.PI / 2;
  kineticRim.position.set(kineticCenter.x, 0.13, kineticCenter.z);
  group.add(kineticRim);

  const cubeGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.92, 0.92));
  const cubeRingGeo = trackGeo(new THREE.TorusGeometry(0.68, 0.032, 6, 4));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const dist = i === 0 ? 0 : 2.65;
    const mesh = new THREE.Mesh(cubeGeo, i % 2 === 0 ? mats.brushedGunmetal : darkChromeMat);
    mesh.position.set(
      kineticCenter.x + Math.cos(a) * dist,
      0.66,
      kineticCenter.z + Math.sin(a) * dist
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Subtle floating Fracture resonance ring orbiting each kinetic cube
    const trimRing = new THREE.Mesh(cubeRingGeo, softCyanTrimMat);
    trimRing.rotation.x = Math.PI / 2;
    mesh.add(trimRing);
    debrisRings.push(trimRing);

    group.add(mesh);
    debris.push({
      id: i + 1,
      mesh,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      radius: 0.62,
      mass: 1.0,
      liftedTimer: 0,
      thrownByPlayer: false,
    });
  }

  // Spatial Audio Sources: Central Orrery Core + Return Bridge + Gateways already registered
  spatialSources.push(
    { x: 0, z: 0, radius: 26, kind: 'core' },
    { x: returnGatePos.x, z: returnGatePos.z, radius: 15, kind: 'gateway' }
  );

  const emeraldColor = new THREE.Color(0x32e896);
  const emeraldEmissive = new THREE.Color(0x1fd884);
  const standbyColor = new THREE.Color(0x3b4858);

  return {
    group,
    obstacles,
    boxObstacles,
    platforms,
    debris,
    gateways,
    returnGatePos,
    spawnPos,
    arenaRadius,
    spatialSources,

    setCompletedWorlds(completed: PlayableDimensionId[], activeCampaignWorld?: WorldId) {
      const doneSet = new Set<PlayableDimensionId>(completed);
      const activeGold = new THREE.Color('#ffd24c');
      for (const vis of gatewayStatusVisuals) {
        const isDone = doneSet.has(vis.worldId);
        const isActiveTarget = activeCampaignWorld === vis.worldId;
        if (isDone) {
          vis.conduitMat.color.copy(emeraldColor);
          vis.conduitMat.emissive.copy(emeraldEmissive);
          vis.conduitMat.emissiveIntensity = 0.82;

          vis.beaconMat.color.copy(emeraldColor);
          vis.beaconMat.emissive.copy(emeraldEmissive);
          vis.beaconMat.emissiveIntensity = 0.9;

          vis.orreryNodeMat.color.copy(emeraldColor);
          vis.orreryNodeMat.emissive.copy(emeraldEmissive);
          vis.orreryNodeMat.emissiveIntensity = 1.05;

          vis.vortexMat.uniforms.uCompleted.value = 1.0;
        } else if (isActiveTarget) {
          vis.conduitMat.color.copy(activeGold);
          vis.conduitMat.emissive.copy(activeGold);
          vis.conduitMat.emissiveIntensity = 1.1;

          vis.beaconMat.color.copy(activeGold);
          vis.beaconMat.emissive.copy(activeGold);
          vis.beaconMat.emissiveIntensity = 1.2;

          vis.orreryNodeMat.color.copy(activeGold);
          vis.orreryNodeMat.emissive.copy(activeGold);
          vis.orreryNodeMat.emissiveIntensity = 1.3;

          vis.vortexMat.uniforms.uCompleted.value = 0.0;
        } else {
          vis.conduitMat.color.copy(vis.baseColor);
          vis.conduitMat.emissive.copy(vis.baseColor);
          vis.conduitMat.emissiveIntensity = 0.45;

          vis.beaconMat.color.copy(standbyColor);
          vis.beaconMat.emissive.copy(vis.baseColor);
          vis.beaconMat.emissiveIntensity = 0.28;

          vis.orreryNodeMat.color.copy(standbyColor);
          vis.orreryNodeMat.emissive.copy(vis.baseColor);
          vis.orreryNodeMat.emissiveIntensity = 0.25;

          vis.vortexMat.uniforms.uCompleted.value = 0.0;
        }
      }
    },

    update(dt: number, elapsed: number) {
      // 1. Update all swirling gateway portal shaders & volumetric light shafts
      for (const gw of gateways) {
        gw.vortexMat.uniforms.uTime.value = elapsed;
      }
      for (const vm of volumetricMats) {
        vm.uniforms.uTime.value = elapsed;
      }
      waterCurtainMat.uniforms.uTime.value = elapsed;

      // 2. Central Dimensional Orrery: counter-rotating precision gyroscopic rings + singularity core
      coreKernel.rotation.y += dt * 0.42;
      coreShell.rotation.y -= dt * 0.28;
      coreShell.rotation.x += dt * 0.16;
      coreCageA.rotation.x -= dt * 0.34;
      coreCageA.rotation.z += dt * 0.25;
      coreCageBWire.rotation.y += dt * 0.52;
      coreCageBWire.rotation.x = Math.sin(elapsed * 0.6) * 0.45;
      coreCageCWire.rotation.y -= dt * 0.42;
      coreCageCWire.rotation.z = Math.cos(elapsed * 0.55) * 0.38;
      corePivot.position.y = orreryCenterY + Math.sin(elapsed * 1.15) * 0.28;

      // True YXZ astrolabe precession: outer rings soar safely above the promenade while rotating independently
      gyroRing1.rotation.y = elapsed * 0.34;
      gyroRing1.rotation.x = Math.PI * 0.5 + Math.sin(elapsed * 0.45) * 1.15;
      gyroRing1.rotation.z = elapsed * 0.42;

      gyroRing2.rotation.y = -elapsed * 0.24;
      gyroRing2.rotation.x = Math.PI * 0.5 + 0.62 + Math.sin(elapsed * 0.32) * 0.14;
      gyroRing2.rotation.z = -elapsed * 0.28;

      gyroRing3.rotation.y = elapsed * 0.15;
      gyroRing3.rotation.x = Math.PI * 0.5 - 0.38 + Math.cos(elapsed * 0.24) * 0.1;
      gyroRing3.rotation.z = elapsed * 0.18;

      downTipGlow.rotation.y += dt * 0.8;
      orreryLight.intensity = 17.5 + Math.sin(elapsed * 1.8) * 1.8;

      // 3. Distant orbiting void monoliths
      for (const m of orbitingMonoliths) {
        m.angle += m.angularSpeed * dt;
        m.mesh.position.set(
          Math.cos(m.angle) * m.radius,
          m.baseY + Math.sin(elapsed * m.bobSpeed + m.phase) * m.bobAmp,
          Math.sin(m.angle) * m.radius
        );
        m.mesh.rotation.x += m.rotSpeedX * dt;
        m.mesh.rotation.y += m.rotSpeedY * dt;
      }

      // 4. IMPACT: 5 orbiting suspended concrete debris chunks
      for (const ch of impactDebrisChunks) {
        ch.orbitAngle += ch.orbitSpeed * dt;
        ch.mesh.position.set(
          Math.cos(ch.orbitAngle) * ch.orbitRadius,
          ch.baseY + Math.sin(elapsed * 1.4 + ch.phase) * ch.bobAmp,
          Math.sin(ch.orbitAngle) * 1.65
        );
        ch.mesh.rotation.x += ch.rotX * dt;
        ch.mesh.rotation.y += ch.rotY * dt;
      }

      // 5. INFERNO & WHITEOUT: pulsing molten magma veins, thermal shimmer & frost mist
      magmaVeinMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.6) * 0.32;
      thermalShimmerMat.opacity = 0.14 + 0.09 * Math.sin(elapsed * 4.2);
      cryoMistMat.opacity = 0.18 + 0.08 * Math.sin(elapsed * 1.4);

      // 6. Rising environmental motes (Impact sparks, Whiteout ice, Inferno embers, Drowning bubbles, Extinction spores)
      for (const p of risingParticles) {
        const span = p.maxY - p.minY;
        const progress = ((elapsed * p.speed + p.phase) % span) / span;
        p.mesh.position.set(
          p.baseX + Math.sin(elapsed * 1.8 + p.phase) * p.swayAmp,
          p.minY + progress * span,
          p.baseZ + Math.cos(elapsed * 1.4 + p.phase) * (p.swayAmp * 0.6)
        );
      }

      // 7. VOIDFALL: zero-G levitating & gently rotating disconnected obsidian frame segments
      for (const seg of voidfallSegments) {
        seg.mesh.position.set(
          seg.basePos.x,
          seg.basePos.y + Math.sin(elapsed * seg.bobSpeed + seg.phase) * seg.bobAmp,
          seg.basePos.z
        );
        seg.mesh.rotation.set(
          seg.baseRot.x + Math.sin(elapsed * 0.65 + seg.phase) * seg.rotAmpX,
          seg.baseRot.y + Math.cos(elapsed * 0.52 + seg.phase) * seg.rotAmpY,
          seg.baseRot.z + Math.sin(elapsed * 0.58 + seg.phase * 1.3) * seg.rotAmpZ
        );
      }

      // 8. EXTINCTION: breathing pulsing alien spore pods
      for (const sp of sporePods) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.1 + sp.phase);
        const s = sp.baseScale * (0.94 + pulse * 0.14);
        sp.mesh.scale.set(s, s * 1.24, s);
        sp.mat.emissiveIntensity = 0.65 + pulse * 0.65;
      }

      // 9. WARFRONT: panning automated spotlight/turret housings & tactical beacon pulse
      for (const t of warfrontTurrets) {
        t.pivot.rotation.y = t.baseYaw + Math.sin(elapsed * 0.72 + t.phase) * 0.58;
      }
      warfrontBeaconMat.emissiveIntensity = 0.55 + 0.85 * Math.max(0, Math.sin(elapsed * 3.6));

      // 10. SINGULARITY: nested rotating crimson & cyan geometric data lattices
      singOuterLattice.rotation.y += dt * 0.55;
      singOuterLattice.rotation.x += dt * 0.32;
      singInnerLattice.rotation.y -= dt * 0.78;
      singInnerLattice.rotation.z += dt * 0.44;
      singFlankRingL.rotation.z += dt * 0.62;
      singFlankRingR.rotation.z -= dt * 0.62;
      singularityLight.intensity = 13.0 + Math.sin(elapsed * 2.4) * 2.0;

      // 11. REALM ZERO: floating holographic blueprint wireframe polyhedra
      for (const h of realmZeroHolos) {
        h.mesh.position.y = h.baseY + Math.sin(elapsed * 1.35 + h.phase) * 0.24;
        h.mesh.rotation.x += h.speedX * dt;
        h.mesh.rotation.y += h.speedY * dt;
      }

      // 12. Kinetic Fracture cube subtle accent rings
      for (let i = 0; i < debrisRings.length; i++) {
        debrisRings[i].rotation.z += dt * (0.9 + i * 0.15);
      }
    },

    dispose() {
      for (const g of ownedGeos) {
        try {
          g.dispose();
        } catch {
          // ignore
        }
      }
      for (const m of ownedMats) {
        try {
          m.dispose();
        } catch {
          // ignore
        }
      }
      ownedGeos.length = 0;
      ownedMats.length = 0;
    },
  };
}
