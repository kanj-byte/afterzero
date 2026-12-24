import * as THREE from 'three';
import type { LoadedAssets } from './assets.js';
import type { PlayableDimensionId } from '../types.js';
import { enhancePbrMaterial } from './advancedShaders.js';

export interface DerivedPbrMaps {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export interface ArchitecturalMaterials {
  weatheredConcrete: THREE.MeshStandardMaterial;
  darkAsphaltDeck: THREE.MeshStandardMaterial;
  brushedGunmetal: THREE.MeshStandardMaterial;
  structuralSteel: THREE.MeshStandardMaterial;
  corrugatedWall: THREE.MeshStandardMaterial;
  warmPlasterHab: THREE.MeshStandardMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  marketCanopyA: THREE.MeshStandardMaterial;
  marketCanopyB: THREE.MeshStandardMaterial;
  woodCrate: THREE.MeshStandardMaterial;
  architectGlass: THREE.MeshStandardMaterial;
  warmWindowLit: THREE.MeshStandardMaterial;
  coolWindowLit: THREE.MeshStandardMaterial;
  havenFloorPbr: THREE.MeshStandardMaterial;
  facadePbr: THREE.MeshStandardMaterial;
  impactGroundPbr: THREE.MeshStandardMaterial;
  dispose(): void;
}

export interface SkyAtmosphereConfig {
  zenith: string;
  horizon: string;
  ground: string;
  sunDir?: [number, number, number];
  sunColor?: string;
  sunIntensity?: number;
  cloudColor?: string;
  cloudDensity?: number;
  starIntensity?: number;
  riftColor?: string;
  riftIntensity?: number;
}

export interface AtmosphericSkyDome {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setAtmosphere(cfg: SkyAtmosphereConfig): void;
  update(elapsed: number): void;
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

/**
 * Generates tangent-space Normal + Roughness DataTextures from any canvas or image source
 * using a fast 3x3 Sobel filter so every surface catches grazing sunlight and specular highlights.
 */
function buildMapsFromCanvas(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  normalStrength = 2.1,
  minRoughness = 0.25,
  maxRoughness = 0.92,
  invertHeight = false
): DerivedPbrMaps {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const normalData = new Uint8Array(w * h * 4);
  const roughData = new Uint8Array(w * h * 4);
  const aoData = new Uint8Array(w * h * 4);

  if (!ctx) {
    for (let i = 0; i < w * h; i++) {
      normalData[i * 4] = 128;
      normalData[i * 4 + 1] = 128;
      normalData[i * 4 + 2] = 255;
      normalData[i * 4 + 3] = 255;
      const rv = Math.round(((minRoughness + maxRoughness) * 0.5) * 255);
      roughData[i * 4] = rv;
      roughData[i * 4 + 1] = rv;
      roughData[i * 4 + 2] = rv;
      roughData[i * 4 + 3] = 255;
      aoData[i * 4] = 235;
      aoData[i * 4 + 1] = 235;
      aoData[i * 4 + 2] = 235;
      aoData[i * 4 + 3] = 255;
    }
  } else {
    const src = ctx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const v = (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114) / 255;
      lum[i] = invertHeight ? 1 - v : v;
    }

    for (let y = 0; y < h; y++) {
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      const ym2 = (y - 2 + h) % h;
      const yp2 = (y + 2) % h;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w;
        const xp = (x + 1) % w;
        const xm2 = (x - 2 + w) % w;
        const xp2 = (x + 2) % w;

        const tl = lum[ym * w + xm];
        const tc = lum[ym * w + x];
        const tr = lum[ym * w + xp];
        const ml = lum[y * w + xm];
        const mc = lum[y * w + x];
        const mr = lum[y * w + xp];
        const bl = lum[yp * w + xm];
        const bc = lum[yp * w + x];
        const br = lum[yp * w + xp];

        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * normalStrength;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * normalStrength;
        const dz = 1.0;
        const invLen = 1 / Math.hypot(dx, dy, dz);

        const o = (y * w + x) * 4;
        normalData[o] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        normalData[o + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
        normalData[o + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        normalData[o + 3] = 255;

        // Physically calibrated roughness: crevices/corrosion stay rough; raised edges catch crisp specular
        const rough = THREE.MathUtils.clamp(
          maxRoughness - mc * (maxRoughness - minRoughness),
          0.08,
          0.98
        );
        const rv = Math.round(rough * 255);
        roughData[o] = rv;
        roughData[o + 1] = rv;
        roughData[o + 2] = rv;
        roughData[o + 3] = 255;

        // Cavity Ambient Occlusion: darken cracks & mortar seams depressed below surrounding neighborhood
        const ringAvg =
          (tl + tc + tr + ml + mr + bl + bc + br + lum[ym2 * w + x] + lum[yp2 * w + x] + lum[y * w + xm2] + lum[y * w + xp2]) /
          12;
        const cavity = Math.max(0, ringAvg - mc);
        const aoVal = THREE.MathUtils.clamp(1.0 - cavity * 2.15 - (1.0 - mc) * 0.14, 0.36, 1.0);
        const av = Math.round(aoVal * 255);
        aoData[o] = av;
        aoData[o + 1] = av;
        aoData[o + 2] = av;
        aoData[o + 3] = 255;
      }
    }
  }

  const normalMap = new THREE.DataTexture(normalData, w, h, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = 4;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, w, h, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  const aoMap = new THREE.DataTexture(aoData, w, h, THREE.RGBAFormat);
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.repeat.set(repeatX, repeatY);
  aoMap.anisotropy = 4;
  aoMap.needsUpdate = true;

  return { normalMap, roughnessMap, aoMap };
}

/** Derives tangent-space normal & roughness maps directly from an existing loaded PNG texture. */
export function deriveNormalAndRoughnessMaps(
  sourceTex: THREE.Texture,
  opts?: {
    normalStrength?: number;
    minRoughness?: number;
    maxRoughness?: number;
    invertHeight?: boolean;
  }
): DerivedPbrMaps {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = sourceTex.image as CanvasImageSource | undefined;
  if (ctx && img) {
    try {
      ctx.drawImage(img, 0, 0, size, size);
    } catch {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);
    }
  }
  return buildMapsFromCanvas(
    canvas,
    sourceTex.repeat.x,
    sourceTex.repeat.y,
    opts?.normalStrength ?? 2.2,
    opts?.minRoughness ?? 0.28,
    opts?.maxRoughness ?? 0.9,
    opts?.invertHeight ?? false
  );
}

function makeProceduralPbrSet(
  size: number,
  repeatX: number,
  repeatY: number,
  painter: (ctx: CanvasRenderingContext2D, s: number, rand: () => number) => void,
  opts: {
    seed: number;
    roughness: number;
    metalness: number;
    normalStrength?: number;
    minRoughness?: number;
    maxRoughness?: number;
    side?: THREE.Side;
    normalScale?: number;
  }
): { material: THREE.MeshStandardMaterial; disposables: Array<{ dispose: () => void }> } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    painter(ctx, size, makeSeededRand(opts.seed));
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const { normalMap, roughnessMap, aoMap } = buildMapsFromCanvas(
    canvas,
    repeatX,
    repeatY,
    opts.normalStrength ?? 2.0,
    opts.minRoughness ?? 0.35,
    opts.maxRoughness ?? 0.94,
    false
  );

  const ns = opts.normalScale ?? 0.85;
  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    roughnessMap,
    aoMap,
    aoMapIntensity: 0.72,
    roughness: opts.roughness,
    metalness: opts.metalness,
    side: opts.side ?? THREE.FrontSide,
  });

  // Apply anti-tiling macro noise, restrained Fresnel, and volumetric height fog
  enhancePbrMaterial(material, {
    macroNoise: { scale: 0.048, albedoStrength: 0.14, roughnessStrength: 0.14 },
    fresnel: { strength: opts.metalness > 0.45 ? 0.2 : 0.1, power: 4.2 },
    volumetricFog: true,
  });

  return { material, disposables: [map, normalMap, roughnessMap, aoMap, material] };
}

/**
 * Creates a reusable, realistic PBR architectural material library for Last Haven,
 * the Multiverse Hub, and world structures.
 */
export function createArchitecturalMaterials(assets: LoadedAssets): ArchitecturalMaterials {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.Material>(built: { material: T; disposables: Array<{ dispose: () => void }> }): T => {
    disposables.push(...built.disposables);
    return built.material;
  };

  // 1. Weathered Poured Brutalist Concrete (formwork seams, rain streaks, subtle aggregate & grime)
  const weatheredConcrete = track(
    makeProceduralPbrSet(
      256,
      2,
      2,
      (ctx, s, rand) => {
        ctx.fillStyle = '#6f7378';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 2400; i++) {
          const v = 92 + Math.floor(rand() * 44);
          ctx.fillStyle = `rgba(${v},${v + 1},${v + 2},0.35)`;
          ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 3, 2 + rand() * 3);
        }
        // Horizontal formwork joints + tie-rod holes
        ctx.strokeStyle = 'rgba(32,35,40,0.58)';
        ctx.lineWidth = 2;
        for (let y = 0; y < s; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s, y);
          ctx.stroke();
          // Vertical weather streaks dripping from seam
          for (let k = 0; k < 14; k++) {
            const sx = rand() * s;
            const len = 10 + rand() * 36;
            const grad = ctx.createLinearGradient(sx, y, sx, y + len);
            grad.addColorStop(0, 'rgba(28,32,35,0.28)');
            grad.addColorStop(1, 'rgba(28,32,35,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(sx, y, 2 + rand() * 4, len);
          }
          for (let x = 32; x < s; x += 64) {
            ctx.fillStyle = 'rgba(24,26,30,0.65)';
            ctx.beginPath();
            ctx.arc(x, y + 32, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.strokeStyle = 'rgba(36,39,44,0.4)';
        ctx.lineWidth = 1.5;
        for (let x = 0; x < s; x += 128) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, s);
          ctx.stroke();
        }
      },
      { seed: 101, roughness: 0.9, metalness: 0.06, normalStrength: 2.2, minRoughness: 0.55, maxRoughness: 0.96 }
    )
  );

  // 2. Dark Heavy Tarmac / Structural Asphalt Decking
  const darkAsphaltDeck = track(
    makeProceduralPbrSet(
      256,
      8,
      8,
      (ctx, s, rand) => {
        ctx.fillStyle = '#2d3138';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 3200; i++) {
          const v = 34 + Math.floor(rand() * 36);
          ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.48)`;
          ctx.fillRect(rand() * s, rand() * s, 2, 2);
        }
        // Subtle expansion joints
        ctx.strokeStyle = 'rgba(14,16,20,0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, s - 2, s - 2);
        ctx.beginPath();
        ctx.moveTo(s / 2, 0);
        ctx.lineTo(s / 2, s);
        ctx.stroke();
        // Scuff marks & subtle oil sheen patches
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = 'rgba(18,22,28,0.22)';
          ctx.beginPath();
          ctx.ellipse(rand() * s, rand() * s, 8 + rand() * 24, 5 + rand() * 14, rand() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { seed: 102, roughness: 0.82, metalness: 0.12, normalStrength: 2.0, minRoughness: 0.42, maxRoughness: 0.92 }
    )
  );

  // 3. Brushed Titanium / Gunmetal Hull Plating with Rivets & Scratches
  const brushedGunmetal = track(
    makeProceduralPbrSet(
      256,
      2,
      2,
      (ctx, s, rand) => {
        ctx.fillStyle = '#3c4552';
        ctx.fillRect(0, 0, s, s);
        // Fine horizontal brushed metal grain
        for (let y = 0; y < s; y++) {
          const v = 54 + Math.floor(rand() * 22);
          ctx.fillStyle = `rgba(${v},${v + 6},${v + 14},0.34)`;
          ctx.fillRect(0, y, s, 1);
        }
        // Machined armor panel bevel seams
        ctx.strokeStyle = 'rgba(16,20,28,0.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, s - 8, s / 2 - 6);
        ctx.strokeRect(4, s / 2 + 2, s - 8, s / 2 - 6);
        ctx.strokeStyle = 'rgba(155,175,198,0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(6, 6, s - 12, s / 2 - 10);
        // Rivets & fine wear scratches
        for (let x = 16; x < s; x += 28) {
          for (const y of [14, s / 2 - 10, s / 2 + 12, s - 12]) {
            ctx.fillStyle = 'rgba(20,24,30,0.7)';
            ctx.fillRect(x, y, 3, 3);
            ctx.fillStyle = 'rgba(180,198,220,0.35)';
            ctx.fillRect(x + 1, y - 1, 2, 1);
          }
        }
        ctx.strokeStyle = 'rgba(195,210,225,0.2)';
        for (let i = 0; i < 28; i++) {
          const x = rand() * s;
          const y = rand() * s;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 8);
          ctx.stroke();
        }
      },
      { seed: 103, roughness: 0.42, metalness: 0.78, normalStrength: 1.8, minRoughness: 0.18, maxRoughness: 0.62 }
    )
  );

  // 4. Heavy Dark Structural Steel / Truss Iron with subtle oxidation
  const structuralSteel = track(
    makeProceduralPbrSet(
      256,
      2,
      2,
      (ctx, s, rand) => {
        ctx.fillStyle = '#252a32';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 900; i++) {
          const rust = rand() < 0.18;
          ctx.fillStyle = rust ? 'rgba(96,52,32,0.28)' : 'rgba(54,60,68,0.28)';
          ctx.fillRect(rand() * s, rand() * s, 3 + rand() * 8, 2 + rand() * 5);
        }
        ctx.strokeStyle = 'rgba(12,14,18,0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, s / 2);
        ctx.lineTo(s, s / 2);
        ctx.stroke();
      },
      { seed: 104, roughness: 0.52, metalness: 0.72, normalStrength: 2.0, minRoughness: 0.28, maxRoughness: 0.78 }
    )
  );

  // 5. Corrugated Industrial Survivor Wall Bulkhead
  const corrugatedWall = track(
    makeProceduralPbrSet(
      256,
      2,
      1,
      (ctx, s, rand) => {
        ctx.fillStyle = '#4f5964';
        ctx.fillRect(0, 0, s, s);
        for (let x = 0; x < s; x += 16) {
          const g = ctx.createLinearGradient(x, 0, x + 16, 0);
          g.addColorStop(0, '#2e353d');
          g.addColorStop(0.35, '#687482');
          g.addColorStop(0.65, '#596470');
          g.addColorStop(1, '#2a3038');
          ctx.fillStyle = g;
          ctx.fillRect(x, 0, 16, s);
        }
        // Subtle grime & chipped rust near bottom
        for (let i = 0; i < 420; i++) {
          ctx.fillStyle = rand() < 0.35 ? 'rgba(92,54,34,0.22)' : 'rgba(26,30,36,0.24)';
          ctx.fillRect(rand() * s, rand() * s, 4 + rand() * 10, 2 + rand() * 12);
        }
      },
      { seed: 105, roughness: 0.58, metalness: 0.54, normalStrength: 2.8, minRoughness: 0.3, maxRoughness: 0.82 }
    )
  );

  // 6. Warm Weathered Modular Survivor Housing Cladding
  const warmPlasterHab = track(
    makeProceduralPbrSet(
      256,
      2,
      2,
      (ctx, s, rand) => {
        ctx.fillStyle = '#7e766b';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 1600; i++) {
          const v = 104 + Math.floor(rand() * 34);
          ctx.fillStyle = `rgba(${v},${v - 5},${v - 13},0.32)`;
          ctx.fillRect(rand() * s, rand() * s, 3, 3);
        }
        ctx.strokeStyle = 'rgba(42,38,34,0.55)';
        ctx.lineWidth = 2;
        for (let y = 0; y < s; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s, y);
          ctx.stroke();
        }
      },
      { seed: 106, roughness: 0.86, metalness: 0.08, normalStrength: 1.9, minRoughness: 0.55, maxRoughness: 0.94 }
    )
  );

  // 7. Worn Yellow-Black Industrial Hazard Striping
  const hazardStripe = track(
    makeProceduralPbrSet(
      256,
      4,
      1,
      (ctx, s, rand) => {
        ctx.fillStyle = '#c49624';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#1d2024';
        for (let i = -s; i < s * 2; i += 48) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 24, 0);
          ctx.lineTo(i + 24 - s, s);
          ctx.lineTo(i - s, s);
          ctx.closePath();
          ctx.fill();
        }
        for (let i = 0; i < 900; i++) {
          ctx.fillStyle = 'rgba(48,46,42,0.34)';
          ctx.fillRect(rand() * s, rand() * s, 3 + rand() * 5, 2 + rand() * 4);
        }
      },
      { seed: 107, roughness: 0.68, metalness: 0.16, normalStrength: 1.4, minRoughness: 0.45, maxRoughness: 0.88 }
    )
  );

  // 8. Market Tarpaulin Canopies (burnt terracotta & muted military sage)
  const makeTarp = (baseHex: string, seed: number) =>
    track(
      makeProceduralPbrSet(
        128,
        2,
        2,
        (ctx, s, rand) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(0,0,0,0.14)';
          ctx.lineWidth = 1;
          for (let i = 0; i < s; i += 4) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, s);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(s, i);
            ctx.stroke();
          }
          for (let i = 0; i < 300; i++) {
            ctx.fillStyle = rand() < 0.5 ? 'rgba(255,245,230,0.08)' : 'rgba(20,16,12,0.14)';
            ctx.fillRect(rand() * s, rand() * s, 5, 5);
          }
        },
        { seed, roughness: 0.92, metalness: 0.0, normalStrength: 1.5, side: THREE.DoubleSide }
      )
    );
  const marketCanopyA = enhancePbrMaterial(makeTarp('#8a4932', 108), {
    subsurface: { color: '#d8764a', strength: 0.42, power: 2.2, wrap: 0.55 },
    volumetricFog: true,
  });
  const marketCanopyB = enhancePbrMaterial(makeTarp('#3f5954', 109), {
    subsurface: { color: '#6ea89c', strength: 0.38, power: 2.2, wrap: 0.55 },
    volumetricFog: true,
  });

  // 9. Rough-Sawn Timber Supply Crates
  const woodCrate = track(
    makeProceduralPbrSet(
      256,
      1,
      1,
      (ctx, s, rand) => {
        ctx.fillStyle = '#6e5238';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 32) {
          const shade = 92 + Math.floor(rand() * 28);
          ctx.fillStyle = `rgb(${shade},${Math.floor(shade * 0.72)},${Math.floor(shade * 0.48)})`;
          ctx.fillRect(0, y + 1, s, 30);
          ctx.fillStyle = 'rgba(28,18,10,0.6)';
          ctx.fillRect(0, y, s, 2);
        }
        // Frame border & diagonal brace
        ctx.strokeStyle = '#4e3926';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, s - 14, s - 14);
        ctx.beginPath();
        ctx.moveTo(14, 14);
        ctx.lineTo(s - 14, s - 14);
        ctx.stroke();
      },
      { seed: 110, roughness: 0.88, metalness: 0.04, normalStrength: 2.2 }
    )
  );

  // 10. Architectural Glass & Subtle Realistic Interior Windows (restrained emissive!)
  const architectGlass = new THREE.MeshStandardMaterial({
    color: 0x7cb4cc,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const warmWindowLit = new THREE.MeshStandardMaterial({
    color: 0xffd7a4,
    emissive: 0xffa654,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.1,
  });
  const coolWindowLit = new THREE.MeshStandardMaterial({
    color: 0xc2e6f7,
    emissive: 0x6ac8eb,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.15,
  });
  disposables.push(architectGlass, warmWindowLit, coolWindowLit);

  // 11. Upgrade the 3 existing 1024px PNG textures with real Sobel Normal + Roughness maps!
  const havenFloorMaps = deriveNormalAndRoughnessMaps(assets.textures.havenFloor, {
    normalStrength: 2.3,
    minRoughness: 0.26,
    maxRoughness: 0.76,
  });
  const havenFloorPbr = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      map: assets.textures.havenFloor,
      normalMap: havenFloorMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: havenFloorMaps.roughnessMap,
      aoMap: havenFloorMaps.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.62,
      metalness: 0.44,
    }),
    {
      macroNoise: { scale: 0.04, albedoStrength: 0.14, roughnessStrength: 0.16 },
      fresnel: { strength: 0.14, power: 4.2 },
      volumetricFog: true,
    }
  );

  const facadeMaps = deriveNormalAndRoughnessMaps(assets.textures.buildingFacade, {
    normalStrength: 2.6,
    minRoughness: 0.36,
    maxRoughness: 0.92,
  });
  const facadePbr = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      map: assets.textures.buildingFacade,
      normalMap: facadeMaps.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: facadeMaps.roughnessMap,
      aoMap: facadeMaps.aoMap,
      aoMapIntensity: 0.75,
      roughness: 0.78,
      metalness: 0.32,
    }),
    {
      macroNoise: { scale: 0.045, albedoStrength: 0.16, roughnessStrength: 0.12 },
      fresnel: { strength: 0.1, power: 4.5 },
      caustics: true,
      volumetricFog: true,
    }
  );

  const impactMaps = deriveNormalAndRoughnessMaps(assets.textures.impactGround, {
    normalStrength: 2.8,
    minRoughness: 0.42,
    maxRoughness: 0.96,
  });
  const impactGroundPbr = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      map: assets.textures.impactGround,
      normalMap: impactMaps.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: impactMaps.roughnessMap,
      aoMap: impactMaps.aoMap,
      aoMapIntensity: 0.74,
      roughness: 0.88,
      metalness: 0.14,
    }),
    {
      macroNoise: { scale: 0.036, albedoStrength: 0.2, roughnessStrength: 0.16 },
      volumetricFog: true,
    }
  );

  disposables.push(
    havenFloorMaps.normalMap,
    havenFloorMaps.roughnessMap,
    havenFloorMaps.aoMap,
    havenFloorPbr,
    facadeMaps.normalMap,
    facadeMaps.roughnessMap,
    facadeMaps.aoMap,
    facadePbr,
    impactMaps.normalMap,
    impactMaps.roughnessMap,
    impactMaps.aoMap,
    impactGroundPbr
  );

  return {
    weatheredConcrete,
    darkAsphaltDeck,
    brushedGunmetal,
    structuralSteel,
    corrugatedWall,
    warmPlasterHab,
    hazardStripe,
    marketCanopyA,
    marketCanopyB,
    woodCrate,
    architectGlass,
    warmWindowLit,
    coolWindowLit,
    havenFloorPbr,
    facadePbr,
    impactGroundPbr,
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

/**
 * Generates high-tactility procedural PBR terrain materials (albedo + normal + roughness)
 * customized per apocalyptic world, supporting baked vertex-color AO.
 */
export function createBiomeTerrainMaterial(
  worldId: PlayableDimensionId,
  assets: LoadedAssets
): { material: THREE.MeshStandardMaterial; disposables: Array<{ dispose: () => void }> } {
  if (worldId === 'impact') {
    const maps = deriveNormalAndRoughnessMaps(assets.textures.impactGround, {
      normalStrength: 3.1,
      minRoughness: 0.46,
      maxRoughness: 0.96,
    });
    const mat = new THREE.MeshStandardMaterial({
      map: assets.textures.impactGround,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: maps.roughnessMap,
      aoMap: maps.aoMap,
      aoMapIntensity: 0.75,
      roughness: 0.88,
      metalness: 0.14,
      vertexColors: true,
    });
    enhancePbrMaterial(mat, {
      macroNoise: { scale: 0.032, albedoStrength: 0.22, roughnessStrength: 0.18 },
      fresnel: { strength: 0.08, power: 4.5 },
      volumetricFog: true,
    });
    return { material: mat, disposables: [maps.normalMap, maps.roughnessMap, maps.aoMap, mat] };
  }

  const repeat = 20;
  const built = makeProceduralPbrSet(
    256,
    repeat,
    repeat,
    (ctx, s, rand) => {
      // Seamless 3x3 periodic stamping eliminates all tile boundary UV seams!
      const wrapDraw = (fn: (ox: number, oy: number) => void) => {
        for (let oy = -s; oy <= s; oy += s) {
          for (let ox = -s; ox <= s; ox += s) {
            fn(ox, oy);
          }
        }
      };

      if (worldId === 'whiteout') {
        ctx.fillStyle = '#c8dae6';
        ctx.fillRect(0, 0, s, s);
        // Seamless wind-blown snow striations + exposed glacial blue ice patches
        for (let i = 0; i < 65; i++) {
          const cx = rand() * s;
          const cy = rand() * s;
          const rx = 24 + rand() * 44;
          const ry = 6 + rand() * 12;
          ctx.fillStyle = rand() < 0.3 ? 'rgba(135,178,208,0.32)' : 'rgba(240,248,255,0.4)';
          wrapDraw((ox, oy) => {
            ctx.beginPath();
            ctx.ellipse(cx + ox, cy + oy, rx, ry, 0.22, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        ctx.strokeStyle = 'rgba(92,138,172,0.42)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 14; i++) {
          const x = rand() * s;
          const y = rand() * s;
          const dx = (rand() - 0.5) * 44;
          const dy = (rand() - 0.5) * 44;
          wrapDraw((ox, oy) => {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + dx + ox, y + dy + oy);
            ctx.stroke();
          });
        }
      } else if (worldId === 'inferno') {
        ctx.fillStyle = '#251c1a';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 2000; i++) {
          const v = 26 + Math.floor(rand() * 34);
          ctx.fillStyle = `rgba(${v + 4},${v},${v - 2},0.48)`;
          ctx.fillRect(rand() * s, rand() * s, 3, 3);
        }
        // Seamless cooled basalt cracks with faint ember core
        ctx.strokeStyle = '#ff5416';
        ctx.lineWidth = 2.0;
        for (let i = 0; i < 12; i++) {
          const x = rand() * s;
          const y = rand() * s;
          const dx = (rand() - 0.5) * 58;
          const dy = (rand() - 0.5) * 58;
          wrapDraw((ox, oy) => {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + dx + ox, y + dy + oy);
            ctx.stroke();
          });
        }
      } else if (worldId === 'drowning') {
        ctx.fillStyle = '#22414e';
        ctx.fillRect(0, 0, s, s);
        // Periodic sinusoidal seabed silt ripples (period = 2*PI over s -> zero seam!)
        const kX = (Math.PI * 2 * 3) / s;
        const kY = (Math.PI * 2 * 2) / s;
        for (let y = 0; y < s; y += 16) {
          ctx.strokeStyle = 'rgba(84,154,174,0.22)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          for (let x = 0; x <= s; x += 8) {
            const wy = y + Math.sin(x * kX + y * kY) * 4;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }
        for (let i = 0; i < 1400; i++) {
          ctx.fillStyle = rand() < 0.25 ? 'rgba(42,96,108,0.4)' : 'rgba(18,38,48,0.45)';
          ctx.fillRect(rand() * s, rand() * s, 3, 2);
        }
      } else if (worldId === 'voidfall') {
        ctx.fillStyle = '#201a30';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#6f42b8';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 14; i++) {
          const x = rand() * s;
          const y = rand() * s;
          const dx = (rand() - 0.5) * 60;
          const dy = (rand() - 0.5) * 60;
          wrapDraw((ox, oy) => {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + dx + ox, y + dy + oy);
            ctx.stroke();
          });
        }
        for (let i = 0; i < 1600; i++) {
          const v = 28 + Math.floor(rand() * 30);
          ctx.fillStyle = `rgba(${v + 6},${v},${v + 18},0.42)`;
          ctx.fillRect(rand() * s, rand() * s, 3, 3);
        }
      } else if (worldId === 'extinction') {
        ctx.fillStyle = '#2a3b29';
        ctx.fillRect(0, 0, s, s);
        // Loamy earth, moss patches, fallen roots, subtle bioluminescent mycelium veins
        for (let i = 0; i < 1800; i++) {
          const moss = rand() < 0.45;
          ctx.fillStyle = moss ? 'rgba(54,96,56,0.42)' : 'rgba(58,48,36,0.45)';
          ctx.fillRect(rand() * s, rand() * s, 3 + rand() * 5, 3 + rand() * 5);
        }
        ctx.strokeStyle = 'rgba(58,196,124,0.28)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 12; i++) {
          const x = rand() * s;
          const y = rand() * s;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 25, y - 18, x + 55, y + 14);
          ctx.stroke();
        }
      } else if (worldId === 'warfront') {
        ctx.fillStyle = '#474238';
        ctx.fillRect(0, 0, s, s);
        // Blasted mud, gravel, tank treads & scorched asphalt
        for (let i = 0; i < 2400; i++) {
          const v = 54 + Math.floor(rand() * 38);
          ctx.fillStyle = `rgba(${v + 4},${v},${v - 8},0.44)`;
          ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 4, 2 + rand() * 4);
        }
        ctx.strokeStyle = 'rgba(26,24,20,0.5)';
        ctx.lineWidth = 2;
        for (let x = 0; x < s; x += 64) {
          ctx.strokeRect(x, 0, 64, s);
        }
      } else {
        // Singularity: precision dark matte basalt-titanium architectural grid with subtle seams
        ctx.fillStyle = '#1b1f2e';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(10,12,18,0.85)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= s; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, s);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(s, i);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255,59,125,0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(6, 6, s - 12, s - 12);
        for (let i = 0; i < 900; i++) {
          const v = 26 + Math.floor(rand() * 18);
          ctx.fillStyle = `rgba(${v},${v + 4},${v + 12},0.3)`;
          ctx.fillRect(rand() * s, rand() * s, 2, 2);
        }
      }
    },
    {
      seed: 200 + worldId.length * 17,
      roughness: worldId === 'whiteout' ? 0.42 : worldId === 'singularity' ? 0.36 : 0.86,
      metalness: worldId === 'singularity' ? 0.5 : worldId === 'drowning' ? 0.22 : 0.1,
      normalStrength: worldId === 'whiteout' ? 1.9 : 2.8,
      minRoughness: worldId === 'whiteout' ? 0.18 : 0.38,
      maxRoughness: 0.96,
      normalScale: 1.1,
    }
  );
  // Enable 3D world-space projected sunlight caustics on Drowning seabed & subtle SSS on Whiteout snow!
  if (worldId === 'drowning') {
    enhancePbrMaterial(built.material, {
      macroNoise: { scale: 0.036, albedoStrength: 0.18, roughnessStrength: 0.15 },
      caustics: true,
      fresnel: { strength: 0.12, power: 4.0 },
      volumetricFog: true,
    });
  } else if (worldId === 'whiteout') {
    enhancePbrMaterial(built.material, {
      macroNoise: { scale: 0.03, albedoStrength: 0.14, roughnessStrength: 0.2 },
      subsurface: { color: '#78bce8', strength: 0.24, power: 3.0, wrap: 0.45 },
      fresnel: { strength: 0.14, power: 4.2 },
      volumetricFog: true,
    });
  }
  return built;
}

/**
 * Custom GLSL volumetric light shaft / god-ray cone material with smooth camera-facing
 * Fresnel edge falloff and vertical gradient attenuation (zero hard polygon edges).
 */
export function createVolumetricLightMaterial(hexColor: number, opacity = 0.2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float fresnel = pow(abs(dot(n, v)), 1.75);
        float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float shimmer = 0.88 + 0.12 * sin(vUv.y * 14.0 - uTime * 1.4 + vUv.x * 6.283);
        float alpha = fresnel * verticalFade * shimmer * uOpacity;
        gl_FragColor = vec4(uColor * alpha * 1.35, alpha);
      }
    `,
  });
}

/**
 * Physically-inspired atmospheric scattering sky dome with directional Sun/Moon disc,
 * Mie halo, animated procedural volumetric clouds, high-altitude stars, and subtle Fracture sky-rift.
 */
export function createAtmosphericSkyDome(): AtmosphericSkyDome {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#162a48') },
      uHorizon: { value: new THREE.Color('#6b88a8') },
      uGround: { value: new THREE.Color('#151c24') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2b8') },
      uSunIntensity: { value: 1.0 },
      uCloudColor: { value: new THREE.Color('#e8d9c8') },
      uCloudDensity: { value: 0.45 },
      uStarIntensity: { value: 0.15 },
      uRiftColor: { value: new THREE.Color('#2de2ff') },
      uRiftIntensity: { value: 0.22 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uCloudColor;
      uniform float uCloudDensity;
      uniform float uStarIntensity;
      uniform vec3 uRiftColor;
      uniform float uRiftIntensity;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        // Atmospheric horizon-to-zenith gradient
        vec3 sky = h >= 0.0
          ? mix(uHorizon, uZenith, pow(max(h, 0.0001), 0.54))
          : mix(uHorizon, uGround, pow(max(-h, 0.0001), 0.42));

        // Sun disc & Mie atmospheric scattering glow
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float mie = pow(sunDot, 8.0) * 0.28 + pow(sunDot, 48.0) * 0.42;
        float disc = smoothstep(0.9982, 0.9994, sunDot) * 1.4;
        sky += uSunColor * (mie + disc) * uSunIntensity * smoothstep(-0.08, 0.14, h);

        // High-altitude crisp starfield (shines in Multiverse Hub, Voidfall, Singularity)
        if (uStarIntensity > 0.01 && h > 0.02) {
          vec2 stUv = floor(vec2(atan(d.z, d.x) * 95.0, asin(clamp(h, -1.0, 1.0)) * 95.0));
          float st = hash(stUv);
          float star = smoothstep(0.992, 0.999, st) * (0.65 + 0.35 * sin(uTime * 1.6 + st * 40.0));
          sky += vec3(0.85, 0.92, 1.0) * star * uStarIntensity * smoothstep(0.02, 0.28, h);
        }

        // Subtle atmospheric Fracture aurora ribbon across high sky
        if (uRiftIntensity > 0.01 && h > 0.08) {
          float arc = abs(d.x * 0.65 + d.z * 0.35 + sin(d.y * 5.0 + uTime * 0.15) * 0.18);
          float band = exp(-arc * 7.5) * smoothstep(0.08, 0.42, h);
          float wisps = fbm(vec2(atan(d.z, d.x) * 3.0 + uTime * 0.025, h * 4.0));
          sky += uRiftColor * band * wisps * uRiftIntensity * 0.7;
        }

        // Layered procedural clouds projected onto upper sky hemisphere
        if (uCloudDensity > 0.01 && h > 0.03) {
          vec2 cUv = d.xz / (h + 0.18) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
          float c = fbm(cUv);
          float cloudMask = smoothstep(0.56 - uCloudDensity * 0.24, 0.84, c) * smoothstep(0.03, 0.24, h);
          vec3 litCloud = mix(uCloudColor * 0.68, uCloudColor + uSunColor * 0.28, pow(sunDot, 3.0) * 0.7 + 0.3);
          sky = mix(sky, litCloud, cloudMask * 0.68);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 22), material);
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    setAtmosphere(cfg: SkyAtmosphereConfig) {
      material.uniforms.uZenith.value.set(cfg.zenith);
      material.uniforms.uHorizon.value.set(cfg.horizon);
      material.uniforms.uGround.value.set(cfg.ground);
      if (cfg.sunDir) {
        material.uniforms.uSunDir.value.set(cfg.sunDir[0], cfg.sunDir[1], cfg.sunDir[2]).normalize();
      }
      if (cfg.sunColor) material.uniforms.uSunColor.value.set(cfg.sunColor);
      material.uniforms.uSunIntensity.value = cfg.sunIntensity ?? 0.9;
      if (cfg.cloudColor) material.uniforms.uCloudColor.value.set(cfg.cloudColor);
      material.uniforms.uCloudDensity.value = cfg.cloudDensity ?? 0.45;
      material.uniforms.uStarIntensity.value = cfg.starIntensity ?? 0.12;
      if (cfg.riftColor) material.uniforms.uRiftColor.value.set(cfg.riftColor);
      material.uniforms.uRiftIntensity.value = cfg.riftIntensity ?? 0.2;
    },
    update(elapsed: number) {
      material.uniforms.uTime.value = elapsed;
    },
  };
}
