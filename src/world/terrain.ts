import * as THREE from 'three';
import type { PlayableDimensionId } from '../types.js';
import { OPEN_WORLD_REGIONS } from './openWorldData.js';

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += (valueNoise(x * freq, z * freq) * 2 - 1) * amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const KEY_PADS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 44, 9.5],    // Spawn
  [0, 0, 12.5],    // Boss arena core
  [-36, -20, 8.5], // Relay 1
  [0, -42, 8.5],   // Relay 2
  [36, -18, 8.5],  // Relay 3
  [-18, 22, 6.0],  // Purifier 1
  [20, 20, 6.0],   // Purifier 2
  [0, -22, 6.0],   // Purifier 3
  [0, -54, 8.0],   // Extraction portal
];

/** Returns 0 inside flattened gameplay pads & open-world settlements, smoothly blending to 1 outside them. */
function gameplayFlatMask(worldId: PlayableDimensionId, x: number, z: number): number {
  let mask = 1;
  for (const [px, pz, rad] of KEY_PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < rad + 7) {
      mask = Math.min(mask, smoothstep(rad, rad + 7, d));
    }
  }
  const regions = OPEN_WORLD_REGIONS[worldId];
  if (regions) {
    for (const reg of regions) {
      if (reg.x === 0 && reg.z === 0) continue;
      const d = Math.hypot(x - reg.x, z - reg.z);
      const flatR = reg.category === 'settlement' ? 14 : 11;
      if (d < flatR + 9) {
        mask = Math.min(mask, smoothstep(flatR, flatR + 9, d));
      }
    }
  }
  return mask;
}

function ridgedFbm(x: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, z * freq) * 2 - 1);
    sum += n * n * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

function warpedFbm(x: number, z: number, octaves = 4): number {
  const wx = fbm(x + 3.7, z - 2.1, 2) * 1.4;
  const wz = fbm(x - 5.2, z + 4.3, 2) * 1.4;
  return fbm(x + wx, z + wz, octaves);
}

/**
 * Deterministic 3D terrain elevation function for every playable apocalyptic world.
 * Uses multi-octave domain-warped & ridged procedural noise (Technique A) for natural dunes,
 * eroded craters, rock shelves, trenches, and ridges while keeping gameplay zones cleanly playable.
 */
export function sampleWorldTerrainHeight(worldId: PlayableDimensionId, x: number, z: number): number {
  const r = Math.hypot(x, z);
  const padMask = gameplayFlatMask(worldId, x, z);
  const outerRim = smoothstep(144, 186, r);

  switch (worldId) {
    case 'impact': {
      // Shattered crater lip + domain-warped rubble ridges + micro erosion gullies
      const craterRing = Math.exp(-Math.pow((r - 22) / 9, 2)) * 2.25;
      const blastNoise = warpedFbm(x * 0.042, z * 0.042, 4) * 2.1;
      const microRock = (ridgedFbm(x * 0.11, z * 0.11, 3) - 0.5) * 0.48;
      return (craterRing + blastNoise + microRock) * padMask + outerRim * 8.2;
    }
    case 'whiteout': {
      // Wind-carved directional snow dunes & sharp glacial canyon ridges
      const windAxis = x * 0.075 + z * 0.048;
      const dunes = Math.sin(windAxis + fbm(x * 0.03, z * 0.03, 2) * 2.4) * 1.25;
      const drifts = warpedFbm(x * 0.032, z * 0.032, 4) * 2.7;
      return Math.max(-0.4, dunes + drifts) * padMask + outerRim * 11.5;
    }
    case 'inferno': {
      // Jagged ridged basalt crags separated by deeply eroded lava fissure canyons
      const ridge = ridgedFbm(x * 0.048, z * 0.048, 5) * 3.6;
      const lavaChannel = Math.min(Math.abs(x - z), Math.abs(x + z));
      const cut = smoothstep(2.2, 7.8, lavaChannel);
      return (ridge * cut - (1 - cut) * 0.55) * padMask + outerRim * 10.5;
    }
    case 'drowning': {
      // Eroded seabed sand-wave ripples & submerged canyon shelves
      const sandWaves = Math.sin(x * 0.09 + fbm(x * 0.05, z * 0.05, 2) * 1.8) * 0.65;
      const shelves = warpedFbm(x * 0.038, z * 0.038, 4) * 2.3;
      return (sandWaves + shelves) * padMask + outerRim * 9.5;
    }
    case 'voidfall': {
      const raw = warpedFbm(x * 0.045, z * 0.045, 3) * 3.2;
      const stepped = Math.round(raw * 1.4) / 1.4;
      return stepped * padMask + outerRim * 5.2;
    }
    case 'extinction': {
      const mounds = warpedFbm(x * 0.036 + 4.1, z * 0.036 - 2.3, 4) * 3.0;
      const roots = ridgedFbm(x * 0.085, z * 0.085, 3) * 0.72;
      return (mounds + roots) * padMask + outerRim * 8.8;
    }
    case 'warfront': {
      const trench = Math.exp(-Math.pow((Math.abs(z + 8) - 16) / 3.2, 2)) * -1.05;
      const berm = Math.exp(-Math.pow((Math.abs(z + 8) - 21) / 3.0, 2)) * 1.45;
      const craters = warpedFbm(x * 0.06, z * 0.06, 4) * 1.35;
      return (trench + berm + craters) * padMask + outerRim * 6.8;
    }
    case 'singularity': {
      const radialTier = Math.floor(smoothstep(16, 62, r) * 3) * 0.85;
      const gridStep = Math.abs(Math.sin(x * 0.09)) * Math.abs(Math.sin(z * 0.09)) > 0.72 ? 0.55 : 0;
      return (radialTier + gridStep) * padMask + outerRim * 7.2;
    }
  }
}

/**
 * Builds a subdivided 3D sculpted terrain mesh with smooth vertex normals and
 * baked vertex-color Ambient Occlusion + altitude tinting.
 */
export function buildSculptedTerrainMesh(
  worldId: PlayableDimensionId,
  material: THREE.MeshStandardMaterial
): { mesh: THREE.Mesh; geometry: THREE.BufferGeometry } {
  const size = 380;
  const segs = 112;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const lowTint = new THREE.Color();
  const highTint = new THREE.Color();
  switch (worldId) {
    case 'impact':
      lowTint.setHex(0x6e5a52);
      highTint.setHex(0xcab6a8);
      break;
    case 'whiteout':
      lowTint.setHex(0x88a9c4);
      highTint.setHex(0xf2f8ff);
      break;
    case 'inferno':
      lowTint.setHex(0x683c30);
      highTint.setHex(0xc09b88);
      break;
    case 'drowning':
      lowTint.setHex(0x4b7485);
      highTint.setHex(0x98cdd6);
      break;
    case 'voidfall':
      lowTint.setHex(0x695a8a);
      highTint.setHex(0xc2b2e6);
      break;
    case 'extinction':
      lowTint.setHex(0x526e58);
      highTint.setHex(0xb4cfa8);
      break;
    case 'warfront':
      lowTint.setHex(0x6b6456);
      highTint.setHex(0xc8beaa);
      break;
    case 'singularity':
      lowTint.setHex(0x68728a);
      highTint.setHex(0xbcc6de);
      break;
  }

  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleWorldTerrainHeight(worldId, x, z);
    pos.setY(i, y);

    // Technique D: Curvature-based Cavity Ambient Occlusion (compare vertex elevation vs neighbors)
    const step = 2.6;
    const avgN =
      (sampleWorldTerrainHeight(worldId, x + step, z) +
        sampleWorldTerrainHeight(worldId, x - step, z) +
        sampleWorldTerrainHeight(worldId, x, z + step) +
        sampleWorldTerrainHeight(worldId, x, z - step)) *
      0.25;
    const concavity = Math.max(0, avgN - y);
    const cavityAo = THREE.MathUtils.clamp(1.0 - concavity * 0.48, 0.54, 1.0);

    const hNorm = THREE.MathUtils.clamp((y + 1.2) / 5.5, 0, 1);
    const micro = 0.92 + fbm(x * 0.14, z * 0.14, 2) * 0.1;
    tmpCol.copy(lowTint).lerp(highTint, hNorm).multiplyScalar(micro * cavityAo);

    const dist = Math.hypot(x, z);
    if (dist < 13) {
      tmpCol.multiplyScalar(0.84 + 0.16 * (dist / 13));
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Provide uv2 so Three.js PBR aoMap binds cleanly onto sculpted terrain!
  const uvAttr = geo.attributes.uv;
  if (uvAttr) {
    geo.setAttribute('uv2', uvAttr.clone());
  }
  geo.computeVertexNormals();

  material.vertexColors = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = `Terrain_${worldId}`;
  return { mesh, geometry: geo };
}
