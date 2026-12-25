import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { VisualContextMode } from '../types.js';

export type GradeWorldKey =
  | 'title'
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

export interface GradeProfile {
  lift: [number, number, number];   // subtle shadow tint (-0.05..0.05)
  gamma: [number, number, number];  // midtone multiplier around 1.0
  gain: [number, number, number];   // highlight multiplier around 1.0
  saturation: number;               // 1.0 = neutral
  contrast: number;                 // 1.0 = neutral
  vignette: number;                 // 0..1 base vignette strength
  grain: number;                    // 0..0.08 film grain
}

export const GRADE_PROFILES: Record<GradeWorldKey, GradeProfile> = {
  // Grounded cinematic grading profiles — clean contrast, low grain, zero muddy haze
  title: {
    lift: [-0.006, 0.003, 0.008],
    gamma: [1.0, 1.0, 0.99],
    gain: [1.04, 1.01, 0.96],
    saturation: 1.02,
    contrast: 1.07,
    vignette: 0.24,
    grain: 0.008,
  },
  // Grounded golden-hour daylight with crisp slate shadows (RDR2 / TLOU tone)
  haven: {
    lift: [-0.003, 0.001, 0.005],
    gamma: [1.0, 1.0, 1.0],
    gain: [1.03, 1.01, 0.98],
    saturation: 0.97,
    contrast: 1.05,
    vignette: 0.14,
    grain: 0.006,
  },
  // Monumental dimensional cathedral: clean obsidian shadows, crisp silver-stone highlights
  multiverse_hub: {
    lift: [-0.005, 0.001, 0.01],
    gamma: [0.98, 1.0, 1.03],
    gain: [1.0, 1.02, 1.05],
    saturation: 0.98,
    contrast: 1.08,
    vignette: 0.2,
    grain: 0.007,
  },
  // Ruined city afternoon ash-amber light, crisp dark debris shadows
  impact: {
    lift: [-0.008, 0.002, 0.006],
    gamma: [1.01, 0.99, 0.97],
    gain: [1.06, 1.0, 0.93],
    saturation: 1.0,
    contrast: 1.08,
    vignette: 0.2,
    grain: 0.01,
  },
  // Crisp cold glacial blue daylight, high visibility
  whiteout: {
    lift: [0.004, 0.01, 0.018],
    gamma: [0.98, 1.0, 1.03],
    gain: [0.99, 1.01, 1.04],
    saturation: 0.88,
    contrast: 1.05,
    vignette: 0.16,
    grain: 0.007,
  },
  // Sharp volcanic basalt & amber firelight, clean readability
  inferno: {
    lift: [0.002, -0.008, -0.012],
    gamma: [1.03, 0.97, 0.93],
    gain: [1.08, 0.99, 0.9],
    saturation: 1.06,
    contrast: 1.1,
    vignette: 0.24,
    grain: 0.01,
  },
  // Clear abyssal teal submerged light, crisp architecture silhouettes
  drowning: {
    lift: [-0.01, 0.006, 0.01],
    gamma: [0.94, 1.02, 1.04],
    gain: [0.94, 1.04, 1.06],
    saturation: 1.02,
    contrast: 1.02,
    vignette: 0.24,
    grain: 0.008,
  },
  // Crisp deep twilight slate & controlled cosmic contrast
  voidfall: {
    lift: [0.006, -0.003, 0.014],
    gamma: [0.99, 0.98, 1.04],
    gain: [0.96, 1.03, 1.07],
    saturation: 1.04,
    contrast: 1.08,
    vignette: 0.22,
    grain: 0.008,
  },
  // Natural overgrown daylight forest emerald & dark earth
  extinction: {
    lift: [-0.008, 0.008, 0.002],
    gamma: [0.97, 1.03, 0.96],
    gain: [1.03, 1.05, 0.94],
    saturation: 1.04,
    contrast: 1.06,
    vignette: 0.18,
    grain: 0.009,
  },
  // Gritty desaturated steel-olive battlefield daylight
  warfront: {
    lift: [-0.006, -0.002, -0.008],
    gamma: [1.01, 1.0, 0.95],
    gain: [1.04, 1.02, 0.95],
    saturation: 0.84,
    contrast: 1.09,
    vignette: 0.22,
    grain: 0.014,
  },
  // Clean stark architectural dark-steel & controlled crimson accent
  singularity: {
    lift: [0.006, -0.004, 0.01],
    gamma: [1.01, 0.98, 1.03],
    gain: [1.05, 0.99, 1.06],
    saturation: 1.04,
    contrast: 1.11,
    vignette: 0.22,
    grain: 0.008,
  },
  // Clean architect daylight studio grid
  realm_zero: {
    lift: [0.004, 0.002, 0.01],
    gamma: [0.98, 1.01, 1.03],
    gain: [0.98, 1.03, 1.05],
    saturation: 1.02,
    contrast: 1.06,
    vignette: 0.16,
    grain: 0.005,
  },
};

interface MutableGradeState {
  lift: [number, number, number];
  gamma: [number, number, number];
  gain: [number, number, number];
  saturation: number;
  contrast: number;
  vignette: number;
  grain: number;
}

function cloneProfile(profile: GradeProfile): MutableGradeState {
  return {
    lift: [profile.lift[0], profile.lift[1], profile.lift[2]],
    gamma: [profile.gamma[0], profile.gamma[1], profile.gamma[2]],
    gain: [profile.gain[0], profile.gain[1], profile.gain[2]],
    saturation: profile.saturation,
    contrast: profile.contrast,
    vignette: profile.vignette,
    grain: profile.grain,
  };
}

function copyProfileInto(dst: MutableGradeState, src: GradeProfile): void {
  dst.lift[0] = src.lift[0];
  dst.lift[1] = src.lift[1];
  dst.lift[2] = src.lift[2];
  dst.gamma[0] = src.gamma[0];
  dst.gamma[1] = src.gamma[1];
  dst.gamma[2] = src.gamma[2];
  dst.gain[0] = src.gain[0];
  dst.gain[1] = src.gain[1];
  dst.gain[2] = src.gain[2];
  dst.saturation = src.saturation;
  dst.contrast = src.contrast;
  dst.vignette = src.vignette;
  dst.grain = src.grain;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const CINEMATIC_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CINEMATIC_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uAspect;
uniform float uTime;

// World color grade (linear HDR space, pre-AgX OutputPass)
uniform vec3 uLift;
uniform vec3 uGamma;
uniform vec3 uGain;
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;
uniform float uGrain;

// Gameplay-reactive states
uniform float uInfectionStage;
uniform float uInfectionAmount;
uniform float uDamagePulse;
uniform float uFractureWarp;
uniform float uFractureAge;
uniform float uTimeSlow;
uniform float uSurge;
uniform float uLetterbox;
uniform float uUnderwater;
uniform float uPortalTransit;
uniform float uSharpness;
uniform float uClarityContrast;
uniform float uMotionBlur;

varying vec2 vUv;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// Lightweight sin-free hash for isotropic animated film grain
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 centered = vUv - 0.5;
  vec2 edgeCoord = centered * 2.0;
  float edgeR = length(edgeCoord);

  vec2 aspectCentered = vec2(centered.x * uAspect, centered.y);
  float aspectLen = length(aspectCentered);
  float aspectR = aspectLen * 2.0;
  vec2 aspectDir = aspectLen > 1e-5 ? (aspectCentered / aspectLen) : vec2(0.0);
  vec2 uvRadialDir = vec2(aspectDir.x / max(uAspect, 0.01), aspectDir.y);

  // Infection stage masks (smooth across stage transitions)
  float infActive = smoothstep(0.15, 0.9, uInfectionStage)
    * clamp(max(uInfectionAmount, smoothstep(0.5, 1.0, uInfectionStage) * 0.18), 0.0, 1.0);
  float stage3Plus = smoothstep(2.15, 3.0, uInfectionStage);
  float stage4 = smoothstep(3.15, 4.0, uInfectionStage);

  // Double-beat "lub-dub" organic heartbeat for infection veins & stage-4 pulse
  float beatRate = mix(1.15, 1.85, stage4);
  float beatPhase = fract(uTime * beatRate);
  float dLub = (beatPhase - 0.16) * 11.0;
  float dDub = (beatPhase - 0.34) * 13.0;
  float lub = exp(-(dLub * dLub));
  float dub = 0.65 * exp(-(dDub * dDub));
  float heartbeat = 0.45 + 0.55 * clamp(lub + dub, 0.0, 1.0);

  vec2 sampleUv = vUv;

  // 1) Subtle underwater gentle UV shimmer (very restrained to preserve razor sharpness)
  if (uUnderwater > 0.001) {
    float borderFade = smoothstep(0.0, 0.05, sampleUv.x)
      * smoothstep(0.0, 0.05, 1.0 - sampleUv.x)
      * smoothstep(0.0, 0.05, sampleUv.y)
      * smoothstep(0.0, 0.05, 1.0 - sampleUv.y);
    vec2 wobble = vec2(
      sin(sampleUv.y * 12.0 + uTime * 2.0) * 0.0011,
      cos(sampleUv.x * 10.0 + uTime * 1.6) * 0.0008
    );
    sampleUv += wobble * uUnderwater * borderFade;
  }

  // 2) Infection stage 4 subtle peripheral pulse only (never blurs center gameplay area)
  if (stage4 > 0.001) {
    float angInf = atan(aspectCentered.y, aspectCentered.x + 1e-6);
    float edgeWarpMask = smoothstep(0.72, 1.4, edgeR);
    float warpWave = sin(angInf * 5.0 + uTime * 2.4) * 0.65 + cos(angInf * 9.0 - uTime * 1.9) * 0.35;
    sampleUv += uvRadialDir * (warpWave * 0.0022 * stage4 * edgeWarpMask);
  }

  // 3) FractureWarp controlled refractive ripple ring (only during Fracture ability cast)
  float fractureRing = 0.0;
  if (uFractureWarp > 0.001) {
    float waveRadius = uFractureAge * 3.1;
    float ringDist = aspectR - waveRadius;
    float ringEnv = exp(-ringDist * ringDist * 18.0);
    fractureRing = clamp(ringEnv, 0.0, 1.0);
    float displace = ringDist * ringEnv * 0.024 * uFractureWarp;
    sampleUv -= uvRadialDir * displace;
  }

  sampleUv = clamp(sampleUv, vec2(0.001), vec2(0.999));

  // 4) Sharp scene sample — Chromatic Aberration strictly restrained to outer edges during heavy impacts/warps
  float caStrength = uDamagePulse * 0.0032
    + fractureRing * uFractureWarp * 0.0065;

  vec3 col;
  float alpha;
  if (caStrength > 0.0002) {
    vec2 caOffset = centered * (caStrength * smoothstep(0.35, 1.2, edgeR));
    vec2 uvR = clamp(sampleUv + caOffset, vec2(0.001), vec2(0.999));
    vec2 uvB = clamp(sampleUv - caOffset, vec2(0.001), vec2(0.999));
    vec4 centerTap = texture2D(tDiffuse, sampleUv);
    col = vec3(
      texture2D(tDiffuse, uvR).r,
      centerTap.g,
      texture2D(tDiffuse, uvB).b
    );
    alpha = centerTap.a;
  } else {
    vec4 centerTap = texture2D(tDiffuse, sampleUv);
    col = centerTap.rgb;
    alpha = centerTap.a;
  }

  // 5) Contrast-Adaptive Sharpening (CAS) — crisp characters, faces, fabrics & textures without halos
  if (uSharpness > 0.005 && uPortalTransit < 0.15) {
    vec2 px = 1.0 / max(uResolution, vec2(1.0));
    vec3 n = texture2D(tDiffuse, clamp(sampleUv + vec2(0.0, px.y), vec2(0.001), vec2(0.999))).rgb;
    vec3 s = texture2D(tDiffuse, clamp(sampleUv - vec2(0.0, px.y), vec2(0.001), vec2(0.999))).rgb;
    vec3 e = texture2D(tDiffuse, clamp(sampleUv + vec2(px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
    vec3 w = texture2D(tDiffuse, clamp(sampleUv - vec2(px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
    vec3 avg = (n + s + e + w) * 0.25;
    vec3 diff = col - avg;
    // Clamp high-contrast spikes so edges sharpen cleanly without ringing
    vec3 clampedDiff = clamp(diff, vec3(-0.18), vec3(0.18));
    col = max(col + clampedDiff * uSharpness, vec3(0.0));
  }

  // 5b) Optional peripheral sprint/dash radial motion blur (OFF by default, player-controlled in Settings)
  if (uMotionBlur > 0.005 && uPortalTransit < 0.15) {
    float edgeMask = smoothstep(0.42, 1.25, edgeR);
    vec2 blurStep = centered * (uMotionBlur * 0.012 * edgeMask);
    vec3 b1 = texture2D(tDiffuse, clamp(sampleUv - blurStep, vec2(0.001), vec2(0.999))).rgb;
    vec3 b2 = texture2D(tDiffuse, clamp(sampleUv - blurStep * 2.0, vec2(0.001), vec2(0.999))).rgb;
    col = mix(col, (col + b1 + b2) * 0.333333, 0.55 * edgeMask);
  }

  col = max(col, vec3(0.0));

  // 6) Linear HDR Color Grading: Gain -> Gamma -> Shadow-Weighted Lift -> Contrast -> Saturation
  col *= uGain;
  col = pow(max(col, vec3(1e-6)), 1.0 / max(uGamma, vec3(0.1)));

  float lumaPreLift = dot(col, LUMA);
  float shadowMask = exp(-lumaPreLift * 4.5);
  col = max(col + uLift * 0.25 * shadowMask, vec3(0.0));

  // Linear mid-grey pivot (0.18) preserves HDR headroom for AgX tone mapping
  col = 0.18 * pow(max(col / 0.18, vec3(1e-6)), vec3(uContrast * uClarityContrast));

  float finalSat = uSaturation * mix(1.0, 0.34, uTimeSlow) * (1.0 + uSurge * 0.12);
  float luma = dot(col, LUMA);
  col = max(mix(vec3(luma), col, finalSat), vec3(0.0));

  // 7) TimeSlow warm golden-sepia tint + subtle focus vignette
  if (uTimeSlow > 0.01) {
    float tsLuma = dot(col, LUMA);
    vec3 sepiaTint = vec3(tsLuma * 1.16, tsLuma * 0.95, tsLuma * 0.64);
    vec3 goldGrade = col * vec3(1.12, 0.98, 0.75);
    col = mix(col, mix(goldGrade, sepiaTint, 0.42), uTimeSlow * 0.78);
    float tsVig = smoothstep(0.45, 1.45, edgeR) * uTimeSlow;
    col *= 1.0 - tsVig * 0.22;
  }

  // 8) Underwater teal absorption + shimmering procedural caustics
  if (uUnderwater > 0.001) {
    col *= mix(vec3(1.0), vec3(0.68, 1.04, 1.12), uUnderwater * 0.72);
    vec2 cUv = vUv * vec2(uAspect * 4.2, 4.2);
    float c1 = sin(cUv.x * 2.1 + uTime * 1.4 + sin(cUv.y * 1.9 - uTime * 1.1));
    float c2 = cos(cUv.y * 2.5 - uTime * 1.2 + cos(cUv.x * 2.3 + uTime * 0.9));
    float cBase = clamp(0.5 + 0.5 * c1 * c2, 0.0, 1.0);
    float cSq = cBase * cBase;
    float caustic = cSq * cSq;
    float surfaceBias = 0.35 + 0.65 * smoothstep(0.05, 0.88, vUv.y);
    col += vec3(0.06, 0.38, 0.44) * caustic * surfaceBias * uUnderwater * 0.45;
  }

  // 9) FractureWarp electric cyan refractive rim fringe + Portal Transit dimensional convergence
  if (uFractureWarp > 0.001) {
    col += vec3(0.08, 0.82, 1.28) * fractureRing * uFractureWarp * 0.34;
  }
  if (uPortalTransit > 0.001) {
    float pt = clamp(uPortalTransit, 0.0, 1.0);
    float radial = smoothstep(0.1, 1.15, edgeR);
    vec3 portalCol = mix(vec3(0.18, 0.72, 1.15), vec3(0.96, 0.99, 1.05), pt * pt);
    col = mix(col, portalCol * 1.45, clamp(pt * pt * 0.92 + radial * pt * 0.5, 0.0, 1.0));
  }

  // 10) Infection bio-vein vignette (stage 1+) & deep crimson-violet shift (stage 4)
  if (infActive > 0.001 || stage4 > 0.001) {
    if (stage4 > 0.001) {
      float s4Shadow = exp(-dot(col, LUMA) * 4.0);
      col *= mix(vec3(1.0), vec3(1.16, 0.72, 0.98), stage4 * 0.62);
      col += vec3(0.032, 0.004, 0.028) * stage4 * s4Shadow;
    }

    float angVein = atan(aspectCentered.y, aspectCentered.x + 1e-6);
    float veinEdgeStart = mix(0.76, 0.44, clamp(infActive * 0.65 + stage4 * 0.45, 0.0, 1.0));
    float veinMask = smoothstep(veinEdgeStart, 1.4, edgeR);

    float warpA = sin(angVein * 5.0 + uTime * 0.75) * 0.35
      + cos(angVein * 11.0 - uTime * 1.15) * 0.2;
    float ridge1 = abs(sin(angVein * 7.0 + edgeR * 6.5 + warpA));
    float ridge2 = abs(sin(angVein * 13.0 - edgeR * 8.5 - warpA * 1.25 + 1.7));
    float veins = pow(max(1.0 - min(ridge1, ridge2), 1e-5), 3.6);

    float veinIntensity = (infActive * 0.62 + stage4 * 0.55) * heartbeat;
    float veinVis = veinMask * veinIntensity;

    vec3 bioDarkTint = mix(vec3(0.32, 0.08, 0.26), vec3(0.45, 0.04, 0.16), stage4);
    vec3 bioGlowCol = mix(vec3(0.58, 0.08, 0.46), vec3(1.15, 0.08, 0.32), stage4);

    // Organic dark edge tendrils + pulsing vascular ridge glow
    col = mix(col, col * bioDarkTint, clamp(veinVis * (0.45 + 0.55 * veins), 0.0, 0.85));
    col += bioGlowCol * veins * veinVis * (0.28 + 0.34 * stage4);
  }

  // 11) Surge vibrant amber-orange energy rim glow
  if (uSurge > 0.001) {
    float angSurge = atan(aspectCentered.y, aspectCentered.x + 1e-6);
    float surgeRim = smoothstep(0.52, 1.42, edgeR);
    float surgeShimmer = 0.8 + 0.2 * sin(angSurge * 6.0 + uTime * 5.2) * cos(edgeR * 8.0 - uTime * 6.4);
    col *= mix(vec3(1.0), vec3(1.05, 1.01, 0.94), uSurge * 0.45);
    col += vec3(1.38, 0.52, 0.08) * surgeRim * surgeRim * surgeShimmer * uSurge * 0.48;
  }

  // 12) DamagePulse instant crimson edge flash
  if (uDamagePulse > 0.001) {
    float dmgEdge = smoothstep(0.45, 1.38, edgeR) * uDamagePulse;
    col = mix(col, col * vec3(1.15, 0.24, 0.2), clamp(dmgEdge * 0.55, 0.0, 0.75));
    col += vec3(0.95, 0.08, 0.06) * dmgEdge * dmgEdge * 0.72;
  }

  // 13) Base cinematic vignette
  float vigEdge = smoothstep(0.45, 1.48, edgeR);
  float vigFactor = 1.0 - vigEdge * vigEdge * uVignette * 0.82;
  col *= max(vigFactor, 0.0);

  // 14) Perceptually uniform animated film grain in linear HDR space
  if (uGrain > 0.0005) {
    float frameSeed = mod(floor(uTime * 24.0), 256.0);
    vec2 grainCoord = floor(vUv * uResolution) + vec2(frameSeed * 17.0, frameSeed * 31.0);
    float grainNoise = hash12(grainCoord) - hash12(grainCoord + vec2(127.1, 311.7));
    float postLuma = max(dot(col, LUMA), 0.0);
    // sqrt(luma) approximates d(linear)/d(sRGB) so grain reads evenly across shadows and midtones
    float perceptualScale = sqrt(postLuma + 0.002) * (1.0 - 0.5 * smoothstep(1.0, 3.0, postLuma));
    col = max(col + vec3(grainNoise * uGrain * perceptualScale), vec3(0.0));
  }

  // 15) Smooth animated cinematic letterbox bars (~11.5% top & bottom at v=1), applied last
  if (uLetterbox > 0.0005) {
    float barHeight = uLetterbox * 0.115;
    float pixelY = 1.0 / max(uResolution.y, 1.0);
    float distFromEdge = min(vUv.y, 1.0 - vUv.y);
    float barMask = smoothstep(barHeight - pixelY, barHeight + pixelY, distFromEdge);
    col *= barMask;
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
}
`;

const CINEMATIC_SHADER = {
  name: 'AfterzeroCinematicShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uAspect: { value: 1280 / 720 },
    uTime: { value: 0 },

    uLift: { value: new THREE.Vector3() },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0.35 },
    uGrain: { value: 0.02 },

    uInfectionStage: { value: 0 },
    uInfectionAmount: { value: 0 },
    uDamagePulse: { value: 0 },
    uFractureWarp: { value: 0 },
    uFractureAge: { value: 0 },
    uTimeSlow: { value: 0 },
    uSurge: { value: 0 },
    uLetterbox: { value: 0 },
    uUnderwater: { value: 0 },
    uPortalTransit: { value: 0 },
    uSharpness: { value: 0.42 },
    uClarityContrast: { value: 1.0 },
    uMotionBlur: { value: 0.0 },
  },
  vertexShader: CINEMATIC_VERTEX_SHADER,
  fragmentShader: CINEMATIC_FRAGMENT_SHADER,
};

export class CinematicPass {
  public readonly pass: ShaderPass;

  private readonly uResolution: THREE.Vector2;
  private readonly uLift: THREE.Vector3;
  private readonly uGamma: THREE.Vector3;
  private readonly uGain: THREE.Vector3;

  private readonly currentProfile: MutableGradeState;
  private readonly targetProfile: MutableGradeState;
  private profileBlendRate = 3.5;

  // Smoothed continuous gameplay states
  private infectionStageCurrent = 0;
  private infectionStageTarget = 0;
  private infectionAmountCurrent = 0;
  private infectionAmountTarget = 0;

  private timeSlowCurrent = 0;
  private timeSlowTarget = 0;

  private surgeCurrent = 0;
  private surgeTarget = 0;

  private letterboxCurrent = 0;
  private letterboxTarget = 0;
  private portalTransit = 0;
  private visualMode: VisualContextMode = 'exploration';
  private sharpnessTarget = 0.42;
  private sharpnessCurrent = 0.42;
  private clarityContrastTarget = 1.0;
  private clarityContrastCurrent = 1.0;
  private motionBlurTarget = 0.0;
  private motionBlurCurrent = 0.0;

  private underwaterCurrent = 0;
  private underwaterTarget = 0;

  // Self-decaying pulse states
  private damagePulse = 0;
  private fractureWarp = 0;
  private fractureAge = 0;

  constructor() {
    this.pass = new ShaderPass(CINEMATIC_SHADER);

    this.uResolution = this.pass.uniforms.uResolution.value as THREE.Vector2;
    this.uLift = this.pass.uniforms.uLift.value as THREE.Vector3;
    this.uGamma = this.pass.uniforms.uGamma.value as THREE.Vector3;
    this.uGain = this.pass.uniforms.uGain.value as THREE.Vector3;

    const initial = GRADE_PROFILES.title;
    this.currentProfile = cloneProfile(initial);
    this.targetProfile = cloneProfile(initial);

    if (typeof window !== 'undefined') {
      this.setSize(window.innerWidth || 1280, window.innerHeight || 720);
    }

    this.syncUniforms(0);
  }

  public setProfile(key: GradeWorldKey, blendSeconds = 0.85): void {
    const profile = GRADE_PROFILES[key];
    copyProfileInto(this.targetProfile, profile);

    if (blendSeconds <= 0 || !Number.isFinite(blendSeconds)) {
      copyProfileInto(this.currentProfile, profile);
      this.profileBlendRate = 6.0;
      this.syncProfileUniforms();
      return;
    }

    // Reach ~95% convergence over blendSeconds: 1 - exp(-3) ~= 0.950
    this.profileBlendRate = 3.0 / Math.max(0.05, blendSeconds);
  }

  public setInfection(stage: number, amount01: number): void {
    this.infectionStageTarget = clamp(stage, 0, 4);
    this.infectionAmountTarget = clamp(amount01, 0, 1);
  }

  public setDamagePulse(v: number): void {
    if (!Number.isFinite(v) || v <= 0) {
      this.damagePulse = 0;
      return;
    }
    this.damagePulse = Math.max(this.damagePulse, clamp(v, 0, 1));
  }

  public setFractureWarp(v: number): void {
    if (!Number.isFinite(v) || v <= 0) {
      this.fractureWarp = 0;
      this.fractureAge = 0;
      return;
    }
    const clamped = clamp(v, 0, 1);
    // Restart the outward ripple wave on fresh triggers or stronger re-triggers
    if (this.fractureWarp < 0.25 || clamped > this.fractureWarp + 0.12) {
      this.fractureAge = 0;
    }
    this.fractureWarp = Math.max(this.fractureWarp, clamped);
  }

  public setTimeSlow(v: number): void {
    this.timeSlowTarget = clamp(v, 0, 1);
  }

  public setSurge(v: number): void {
    this.surgeTarget = clamp(v, 0, 1);
  }

  public setLetterbox(v: number): void {
    this.letterboxTarget = clamp(v, 0, 1);
  }

  public setUnderwater(v: number): void {
    this.underwaterTarget = clamp(v, 0, 1);
  }

  public setPortalTransit(v: number): void {
    this.portalTransit = clamp(v, 0, 1);
  }

  public setMotionBlur(v: number): void {
    this.motionBlurTarget = clamp(v, 0, 1);
  }

  /**
   * Separate visual clarity settings for Exploration, Combat, Fracture Abilities,
   * Symbiote Transformation, and Cinematic Sequences.
   */
  public setVisualMode(mode: VisualContextMode): void {
    if (this.visualMode === mode) return;
    this.visualMode = mode;
    switch (mode) {
      case 'combat':
        this.sharpnessTarget = 0.52;
        this.clarityContrastTarget = 1.04;
        break;
      case 'ability':
        this.sharpnessTarget = 0.36;
        this.clarityContrastTarget = 1.03;
        break;
      case 'symbiote':
        this.sharpnessTarget = 0.44;
        this.clarityContrastTarget = 1.06;
        break;
      case 'cinematic':
        this.sharpnessTarget = 0.32;
        this.clarityContrastTarget = 1.05;
        break;
      default: // exploration
        this.sharpnessTarget = 0.42;
        this.clarityContrastTarget = 1.0;
        break;
    }
  }

  public setEnabled(enabled: boolean): void {
    this.pass.enabled = enabled;
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = clamp(dt, 0, 0.25);
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;

    if (safeDt > 0) {
      // Frame-rate independent exponential smoothing: alpha = 1 - exp(-k * dt)
      const gradeAlpha = 1 - Math.exp(-this.profileBlendRate * safeDt);
      const cur = this.currentProfile;
      const tgt = this.targetProfile;

      cur.lift[0] = lerp(cur.lift[0], tgt.lift[0], gradeAlpha);
      cur.lift[1] = lerp(cur.lift[1], tgt.lift[1], gradeAlpha);
      cur.lift[2] = lerp(cur.lift[2], tgt.lift[2], gradeAlpha);

      cur.gamma[0] = lerp(cur.gamma[0], tgt.gamma[0], gradeAlpha);
      cur.gamma[1] = lerp(cur.gamma[1], tgt.gamma[1], gradeAlpha);
      cur.gamma[2] = lerp(cur.gamma[2], tgt.gamma[2], gradeAlpha);

      cur.gain[0] = lerp(cur.gain[0], tgt.gain[0], gradeAlpha);
      cur.gain[1] = lerp(cur.gain[1], tgt.gain[1], gradeAlpha);
      cur.gain[2] = lerp(cur.gain[2], tgt.gain[2], gradeAlpha);

      cur.saturation = lerp(cur.saturation, tgt.saturation, gradeAlpha);
      cur.contrast = lerp(cur.contrast, tgt.contrast, gradeAlpha);
      cur.vignette = lerp(cur.vignette, tgt.vignette, gradeAlpha);
      cur.grain = lerp(cur.grain, tgt.grain, gradeAlpha);

      // Continuous gameplay-reactive states
      this.infectionStageCurrent = lerp(
        this.infectionStageCurrent,
        this.infectionStageTarget,
        1 - Math.exp(-4.5 * safeDt)
      );
      this.infectionAmountCurrent = lerp(
        this.infectionAmountCurrent,
        this.infectionAmountTarget,
        1 - Math.exp(-5.0 * safeDt)
      );
      this.timeSlowCurrent = lerp(
        this.timeSlowCurrent,
        this.timeSlowTarget,
        1 - Math.exp(-7.5 * safeDt)
      );
      this.surgeCurrent = lerp(
        this.surgeCurrent,
        this.surgeTarget,
        1 - Math.exp(-6.0 * safeDt)
      );
      this.letterboxCurrent = lerp(
        this.letterboxCurrent,
        this.letterboxTarget,
        1 - Math.exp(-5.5 * safeDt)
      );
      this.underwaterCurrent = lerp(
        this.underwaterCurrent,
        this.underwaterTarget,
        1 - Math.exp(-4.5 * safeDt)
      );
      this.sharpnessCurrent = lerp(
        this.sharpnessCurrent,
        this.sharpnessTarget,
        1 - Math.exp(-6.0 * safeDt)
      );
      this.clarityContrastCurrent = lerp(
        this.clarityContrastCurrent,
        this.clarityContrastTarget,
        1 - Math.exp(-6.0 * safeDt)
      );
      this.motionBlurCurrent = lerp(
        this.motionBlurCurrent,
        this.motionBlurTarget,
        1 - Math.exp(-9.0 * safeDt)
      );
      if (this.motionBlurTarget === 0 && this.motionBlurCurrent < 0.001) {
        this.motionBlurCurrent = 0;
      }

      // Snap tiny residual tails cleanly to 0
      if (this.infectionStageTarget === 0 && this.infectionStageCurrent < 0.001) {
        this.infectionStageCurrent = 0;
      }
      if (this.infectionAmountTarget === 0 && this.infectionAmountCurrent < 0.001) {
        this.infectionAmountCurrent = 0;
      }
      if (this.timeSlowTarget === 0 && this.timeSlowCurrent < 0.001) {
        this.timeSlowCurrent = 0;
      }
      if (this.surgeTarget === 0 && this.surgeCurrent < 0.001) {
        this.surgeCurrent = 0;
      }
      if (this.letterboxTarget === 0 && this.letterboxCurrent < 0.0004) {
        this.letterboxCurrent = 0;
      }
      if (this.underwaterTarget === 0 && this.underwaterCurrent < 0.001) {
        this.underwaterCurrent = 0;
      }

      // Automatic exponential decay for one-shot pulses
      if (this.damagePulse > 0) {
        this.damagePulse *= Math.exp(-5.5 * safeDt);
        if (this.damagePulse < 0.0005) {
          this.damagePulse = 0;
        }
      }

      if (this.fractureWarp > 0) {
        this.fractureAge += safeDt;
        // Decays to ~5% over ~0.65s: exp(-4.6 * 0.65) ~= 0.050
        this.fractureWarp *= Math.exp(-4.6 * safeDt);
        if (this.fractureWarp < 0.0005) {
          this.fractureWarp = 0;
          this.fractureAge = 0;
        }
      }
    }

    this.syncUniforms(safeElapsed);
  }

  public setSize(w: number, h: number): void {
    const safeW = Math.max(1, Math.floor(Number.isFinite(w) ? w : 1));
    const safeH = Math.max(1, Math.floor(Number.isFinite(h) ? h : 1));
    this.uResolution.set(safeW, safeH);
    this.pass.uniforms.uAspect.value = safeW / safeH;
    this.pass.setSize(safeW, safeH);
  }

  public dispose(): void {
    this.pass.dispose();
  }

  private syncProfileUniforms(): void {
    const cur = this.currentProfile;
    this.uLift.set(cur.lift[0], cur.lift[1], cur.lift[2]);
    this.uGamma.set(cur.gamma[0], cur.gamma[1], cur.gamma[2]);
    this.uGain.set(cur.gain[0], cur.gain[1], cur.gain[2]);
    this.pass.uniforms.uSaturation.value = cur.saturation;
    this.pass.uniforms.uContrast.value = cur.contrast;
    this.pass.uniforms.uVignette.value = cur.vignette;
    this.pass.uniforms.uGrain.value = cur.grain;
  }

  private syncUniforms(elapsed: number): void {
    this.syncProfileUniforms();

    const u = this.pass.uniforms;
    u.uTime.value = elapsed;
    u.uInfectionStage.value = this.infectionStageCurrent;
    u.uInfectionAmount.value = this.infectionAmountCurrent;
    u.uDamagePulse.value = this.damagePulse;
    u.uFractureWarp.value = this.fractureWarp;
    u.uFractureAge.value = this.fractureAge;
    u.uTimeSlow.value = this.timeSlowCurrent;
    u.uSurge.value = this.surgeCurrent;
    u.uLetterbox.value = this.letterboxCurrent;
    u.uUnderwater.value = this.underwaterCurrent;
    u.uPortalTransit.value = this.portalTransit;
    u.uSharpness.value = this.sharpnessCurrent;
    u.uClarityContrast.value = this.clarityContrastCurrent;
    u.uMotionBlur.value = this.motionBlurCurrent;
  }
}
