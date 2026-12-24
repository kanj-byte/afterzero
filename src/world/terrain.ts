import * as THREE from 'three';
import type { PlayableDimensionId } from '../types.js';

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

/** Returns 0 inside flattened gameplay pads, smoothly blending to 1 outside them. */
function gameplayFlatMask(x: number, z: number): number {
  let mask = 1;
  for (const [px, pz, rad] of KEY_PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < rad + 7) {
      mask = Math.min(mask, smoothstep(rad, rad + 7, d));
    }
  }
  return mask;
}

/**
 * Deterministic 3D terrain elevation function for every playable apocalyptic world.
 * Guarantees smooth, believable ground topology while keeping relays, pads, and boss zones cleanly playable.
 */
export function sampleWorldTerrainHeight(worldId: PlayableDimensionId, x: number, z: number): number {
  const r = Math.hypot(x, z);
  const padMask = gameplayFlatMask(x, z);
  const outerRim = smoothstep(56, 86, r);

  switch (worldId) {
    case 'impact': {
      // Shattered bowl-shaped Ground Zero crater + radial blast ridges + outer rubble escarpment
      const craterRing = Math.exp(-Math.pow((r - 22) / 9, 2)) * 2.15;
      const blastNoise = fbm(x * 0.045, z * 0.045, 3) * 1.9;
      return (craterRing + blastNoise) * padMask + outerRim * 7.5;
    }
    case 'whiteout': {
      // Wind-carved diagonal snowdrifts & glacial canyon walls on the perimeter
      const drifts = Math.sin(x * 0.08 + z * 0.05) * 1.1 + fbm(x * 0.035, z * 0.035, 3) * 2.6;
      return Math.max(-0.4, drifts) * padMask + outerRim * 11.0;
    }
    case 'inferno': {
      // Raised rugged volcanic basalt shelves separated by recessed lava fissure channels
      const ridge = Math.abs(fbm(x * 0.05, z * 0.05, 3)) * 3.1;
      const lavaChannel = Math.min(Math.abs(x - z), Math.abs(x + z));
      const cut = smoothstep(2.2, 7.5, lavaChannel);
      return (ridge * cut - (1 - cut) * 0.45) * padMask + outerRim * 10.0;
    }
    case 'drowning': {
      // Undulating submerged seabed canyon shelves & deep oceanic ripples
      const waves = Math.sin(x * 0.06) * Math.cos(z * 0.06) * 1.15 + fbm(x * 0.04, z * 0.04, 3) * 2.1;
      return waves * padMask + outerRim * 9.0;
    }
    case 'voidfall': {
      // Quantized fractured tectonic terraces suspended over spatial chasms
      const raw = fbm(x * 0.045, z * 0.045, 2) * 3.0;
      const stepped = Math.round(raw * 1.4) / 1.4;
      return stepped * padMask + outerRim * 5.0;
    }
    case 'extinction': {
      // Rolling root-heaved jungle hills & organic hollows
      const mounds = fbm(x * 0.038 + 4.1, z * 0.038 - 2.3, 3) * 2.8;
      const roots = Math.sin(r * 0.25 + Math.atan2(z, x) * 3) * 0.45;
      return (mounds + roots) * padMask + outerRim * 8.5;
    }
    case 'warfront': {
      // Dug military trench lines, shell craters, and defensive blast berms
      const trench = Math.exp(-Math.pow((Math.abs(z + 8) - 16) / 3.2, 2)) * -0.95;
      const berm = Math.exp(-Math.pow((Math.abs(z + 8) - 21) / 3.0, 2)) * 1.35;
      const craters = fbm(x * 0.06, z * 0.06, 3) * 1.2;
      return (trench + berm + craters) * padMask + outerRim * 6.5;
    }
    case 'singularity': {
      // Disciplined stepped brutalist megastructure plinths & recessed data trenches
      const radialTier = Math.floor(smoothstep(16, 62, r) * 3) * 0.85;
      const gridStep = (Math.abs(Math.sin(x * 0.09)) * Math.abs(Math.sin(z * 0.09)) > 0.72 ? 0.55 : 0);
      return (radialTier + gridStep) * padMask + outerRim * 7.0;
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
  const size = 210;
  const segs = 92;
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

    // Subtle crevice darkening (baked AO) + ridge highlight
    const hNorm = THREE.MathUtils.clamp((y + 1.2) / 5.5, 0, 1);
    const micro = 0.92 + fbm(x * 0.14, z * 0.14, 2) * 0.1;
    tmpCol.copy(lowTint).lerp(highTint, hNorm).multiplyScalar(micro);

    // Slight darkening inside the central boss crater basin for grounded depth
    const dist = Math.hypot(x, z);
    if (dist < 13) {
      tmpCol.multiplyScalar(0.82 + 0.18 * (dist / 13));
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  material.vertexColors = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = `Terrain_${worldId}`;
  return { mesh, geometry: geo };
}
