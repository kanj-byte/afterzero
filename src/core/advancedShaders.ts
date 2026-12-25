import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * Global per-frame uniforms shared across all enhanced PBR materials so every world surface
 * reacts dynamically to sun direction, volumetric height fog, underwater caustics, and time.
 */
export const SHARED_SHADER_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.48, 0.56, 0.67).normalize() },
  uSunColor: { value: new THREE.Color('#ffe4bc') },
  uFogColor: { value: new THREE.Color('#5c7288') },
  uFogDensity: { value: 0.0042 },
  uFogHeightFalloff: { value: 0.085 },
  uFogBaseY: { value: 0.0 },
  uVolFogStrength: { value: 0.42 },
  uCausticsIntensity: { value: 0.0 },
  uCausticsColor: { value: new THREE.Color('#5ce4ff') },
  uRimColor: { value: new THREE.Color('#8bc4e8') },
};

export interface PbrEnhancementOptions {
  /** Break up visible texture tiling via multi-octave world-space procedural noise */
  macroNoise?: {
    scale?: number;
    albedoStrength?: number;
    roughnessStrength?: number;
  };
  /** Physically motivated wrap-diffuse + backlit translucency Subsurface Scattering */
  subsurface?: {
    color: number | string;
    strength?: number;
    power?: number;
    wrap?: number;
  };
  /** Restrained Schlick Fresnel silhouette rim lighting (never neon) */
  fresnel?: {
    color?: number | string;
    strength?: number;
    power?: number;
  };
  /** Project animated 3D world-space underwater sunlight caustics onto upward-facing surfaces */
  caustics?: boolean;
  /** Apply height-stratified Mie-scattered atmospheric volumetric fog */
  volumetricFog?: boolean;
}

/**
 * Safely enhances any Three.js MeshStandardMaterial with a unified combination of:
 * - Anti-tiling world-space procedural noise (Technique A)
 * - Subsurface scattering wrap + backlit translucency (Technique F)
 * - 3D world-space projected animated water caustics (Technique H)
 * - Restrained Schlick Fresnel silhouette rim lighting (Technique I)
 * - Height-stratified Mie-scattering volumetric fog (Technique J)
 */
export function enhancePbrMaterial(
  mat: THREE.MeshStandardMaterial,
  opts: PbrEnhancementOptions
): THREE.MeshStandardMaterial {
  const key = JSON.stringify({
    mn: Boolean(opts.macroNoise),
    ss: Boolean(opts.subsurface),
    fr: Boolean(opts.fresnel),
    ca: Boolean(opts.caustics),
    vf: Boolean(opts.volumetricFog),
  });
  mat.customProgramCacheKey = () => `az_pbr_${key}`;

  const sssColor = opts.subsurface ? new THREE.Color(opts.subsurface.color) : new THREE.Color(0xc86442);
  const fresnelColor = opts.fresnel?.color ? new THREE.Color(opts.fresnel.color) : null;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAzTime = SHARED_SHADER_UNIFORMS.uTime;
    shader.uniforms.uAzSunDir = SHARED_SHADER_UNIFORMS.uSunDir;
    shader.uniforms.uAzSunColor = SHARED_SHADER_UNIFORMS.uSunColor;
    shader.uniforms.uAzFogColor = SHARED_SHADER_UNIFORMS.uFogColor;
    shader.uniforms.uAzFogDensity = SHARED_SHADER_UNIFORMS.uFogDensity;
    shader.uniforms.uAzFogHeightFalloff = SHARED_SHADER_UNIFORMS.uFogHeightFalloff;
    shader.uniforms.uAzFogBaseY = SHARED_SHADER_UNIFORMS.uFogBaseY;
    shader.uniforms.uAzVolFogStrength = SHARED_SHADER_UNIFORMS.uVolFogStrength;
    shader.uniforms.uAzCausticsIntensity = SHARED_SHADER_UNIFORMS.uCausticsIntensity;
    shader.uniforms.uAzCausticsColor = SHARED_SHADER_UNIFORMS.uCausticsColor;
    shader.uniforms.uAzRimColor = fresnelColor
      ? { value: fresnelColor }
      : SHARED_SHADER_UNIFORMS.uRimColor;

    shader.uniforms.uAzMacroScale = { value: opts.macroNoise?.scale ?? 0.055 };
    shader.uniforms.uAzMacroAlbedo = { value: opts.macroNoise?.albedoStrength ?? 0.14 };
    shader.uniforms.uAzMacroRough = { value: opts.macroNoise?.roughnessStrength ?? 0.12 };
    shader.uniforms.uAzSssColor = { value: sssColor };
    shader.uniforms.uAzSssStrength = { value: opts.subsurface?.strength ?? 0.34 };
    shader.uniforms.uAzSssPower = { value: opts.subsurface?.power ?? 2.6 };
    shader.uniforms.uAzSssWrap = { value: opts.subsurface?.wrap ?? 0.45 };
    shader.uniforms.uAzFresnelStrength = { value: opts.fresnel?.strength ?? 0.22 };
    shader.uniforms.uAzFresnelPower = { value: opts.fresnel?.power ?? 3.8 };

    // Vertex shader: pass world position and world normal
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAzWorldPos;
        varying vec3 vAzWorldNormal;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vAzWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 azWp = modelMatrix * vec4(transformed, 1.0);
        vAzWorldPos = azWp.xyz;`
      );

    // Fragment shader helper functions
    const helperGlsl = `
      uniform float uAzTime;
      uniform vec3 uAzSunDir;
      uniform vec3 uAzSunColor;
      uniform vec3 uAzFogColor;
      uniform float uAzFogDensity;
      uniform float uAzFogHeightFalloff;
      uniform float uAzFogBaseY;
      uniform float uAzVolFogStrength;
      uniform float uAzCausticsIntensity;
      uniform vec3 uAzCausticsColor;
      uniform vec3 uAzRimColor;
      uniform float uAzMacroScale;
      uniform float uAzMacroAlbedo;
      uniform float uAzMacroRough;
      uniform vec3 uAzSssColor;
      uniform float uAzSssStrength;
      uniform float uAzSssPower;
      uniform float uAzSssWrap;
      uniform float uAzFresnelStrength;
      uniform float uAzFresnelPower;
      varying vec3 vAzWorldPos;
      varying vec3 vAzWorldNormal;

      float azHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float azNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = azHash21(i);
        float b = azHash21(i + vec2(1.0, 0.0));
        float c = azHash21(i + vec2(0.0, 1.0));
        float d = azHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float azFbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * azNoise2(p);
          p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }

      // Dual-layer animated Voronoi/interference water caustics pattern
      float azWaterCaustics(vec2 xz, float t) {
        vec2 uv1 = xz * 0.24 + vec2(t * 0.18, -t * 0.13);
        vec2 uv2 = xz * 0.31 + vec2(-t * 0.15, t * 0.21);
        float w1 = sin(uv1.x * 3.1 + sin(uv1.y * 2.7 + t * 1.1));
        float w2 = cos(uv1.y * 3.3 - cos(uv1.x * 2.5 - t * 0.9));
        float w3 = sin(uv2.x * 2.9 - cos(uv2.y * 3.1 + t * 1.3));
        float c1 = 1.0 - abs(w1 * w2);
        float c2 = 1.0 - abs(w2 * w3);
        return pow(clamp(c1 * 0.62 + c2 * 0.52, 0.0, 1.0), 4.2);
      }
    `;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\n${helperGlsl}`
    );

    if (opts.macroNoise) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float azMacro = azFbm2(vAzWorldPos.xz * uAzMacroScale + vAzWorldPos.y * 0.08);
          float azFine = azNoise2(vAzWorldPos.xz * (uAzMacroScale * 5.2));
          float azVar = (azMacro - 0.5) * 2.0 * uAzMacroAlbedo + (azFine - 0.5) * (uAzMacroAlbedo * 0.45);
          diffuseColor.rgb *= clamp(1.0 + azVar, 0.72, 1.28);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float azRMacro = azFbm2(vAzWorldPos.xz * (uAzMacroScale * 1.35) + vec2(31.7, 19.4));
          roughnessFactor = clamp(roughnessFactor + (azRMacro - 0.5) * 2.0 * uAzMacroRough, 0.06, 0.98);`
        );
    }

    // Build post-lighting injection before opaque_fragment
    const postChunks: string[] = [];
    postChunks.push(`
      vec3 azN = normalize(vAzWorldNormal);
      vec3 azV = normalize(cameraPosition - vAzWorldPos);
      vec3 azL = normalize(uAzSunDir);
    `);

    if (opts.subsurface) {
      postChunks.push(`
        // Technique F: Subsurface Scattering (wrap diffuse + view-dependent backlit transmission)
        float azWrap = max(0.0, (dot(azN, azL) + uAzSssWrap) / (1.0 + uAzSssWrap));
        float azBackDot = pow(clamp(dot(azV, -normalize(azL + azN * 0.42)), 0.0, 1.0), uAzSssPower);
        float azThinRim = pow(1.0 - max(dot(azN, azV), 0.0), 2.4);
        vec3 azSss = uAzSssColor * uAzSunColor * (azWrap * 0.32 + azBackDot * 0.85 + azThinRim * 0.25) * uAzSssStrength;
        outgoingLight += azSss * diffuseColor.rgb;
      `);
    }

    if (opts.caustics) {
      postChunks.push(`
        // Technique H: 3D World-Space Projected Animated Water Caustics
        if (uAzCausticsIntensity > 0.01) {
          float azUpMask = smoothstep(-0.05, 0.68, azN.y);
          float azDepthFade = exp(-max(0.0, -vAzWorldPos.y + 4.0) * 0.025);
          float azC = azWaterCaustics(vAzWorldPos.xz, uAzTime);
          outgoingLight += uAzCausticsColor * azC * azUpMask * azDepthFade * uAzCausticsIntensity * 0.95;
        }
      `);
    }

    if (opts.fresnel) {
      postChunks.push(`
        // Technique I: Physically restrained Schlick Fresnel Rim Lighting
        float azNoV = clamp(dot(azN, azV), 0.0, 1.0);
        float azFres = pow(1.0 - azNoV, uAzFresnelPower);
        float azSkyVis = smoothstep(-0.35, 0.65, azN.y * 0.6 + dot(azN, azL) * 0.4);
        outgoingLight += uAzRimColor * azFres * azSkyVis * uAzFresnelStrength;
      `);
    }

    if (opts.volumetricFog) {
      postChunks.push(`
        // Technique J: Height-Stratified Volumetric Fog with Directional Mie Sun Scattering
        if (uAzVolFogStrength > 0.005) {
          float azDist = length(cameraPosition - vAzWorldPos);
          float azRelY = max(0.0, vAzWorldPos.y - uAzFogBaseY);
          float azHeightFactor = exp(-azRelY * uAzFogHeightFalloff);
          float azOpticalDepth = azDist * uAzFogDensity * (0.45 + 1.15 * azHeightFactor);
          float azFogAmt = (1.0 - exp(-azOpticalDepth * azOpticalDepth * 0.42 - azOpticalDepth * 0.55)) * uAzVolFogStrength;
          float azSunAlign = pow(max(dot(-azV, azL), 0.0), 5.0);
          vec3 azScatterCol = mix(uAzFogColor, uAzSunColor * 1.15, clamp(azSunAlign * 0.55, 0.0, 0.55));
          outgoingLight = mix(outgoingLight, azScatterCol, clamp(azFogAmt, 0.0, 0.84));
        }
      `);
    }

    if (postChunks.length > 1) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `${postChunks.join('\n')}\n#include <opaque_fragment>`
      );
    }
  };

  mat.needsUpdate = true;
  return mat;
}

/**
 * Technique G: Real Camera-Reactive Planar Reflection Surface (Three.js Reflector)
 * with animated dual-wave water normal distortion, physical Fresnel blend, and deep water tinting.
 */
export interface PlanarWaterHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setEnabled(enabled: boolean): void;
  update(elapsed: number): void;
  dispose(): void;
}

export function createPlanarWaterReflector(
  geometry: THREE.BufferGeometry,
  opts: {
    waterTint: number;
    deepColor: number;
    reflectivity?: number;
    waveStrength?: number;
    waveScale?: number;
    textureSize?: number;
    opacity?: number;
  }
): PlanarWaterHandle {
  const customShader = {
    name: 'AfterzeroPlanarWaterShader',
    uniforms: {
      color: { value: new THREE.Color(opts.waterTint) },
      tDiffuse: { value: null as THREE.Texture | null },
      textureMatrix: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(opts.deepColor) },
      uReflectivity: { value: opts.reflectivity ?? 0.68 },
      uWaveStrength: { value: opts.waveStrength ?? 0.022 },
      uWaveScale: { value: opts.waveScale ?? 0.35 },
      uOpacity: { value: opts.opacity ?? 0.94 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform float uReflectivity;
      uniform float uWaveStrength;
      uniform float uWaveScale;
      uniform float uOpacity;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz * uWaveScale;
        float w1 = sin(p.x * 2.1 + uTime * 1.45 + cos(p.y * 1.8 - uTime * 1.1));
        float w2 = cos(p.y * 2.4 - uTime * 1.2 + sin(p.x * 2.3 + uTime * 0.85));
        vec2 ripple = vec2(w1 + w2 * 0.5, w2 - w1 * 0.5) * uWaveStrength;

        vec4 projUv = vUv;
        projUv.xy += ripple * projUv.w;
        vec3 refl = texture2DProj(tDiffuse, projUv).rgb * color;

        // Physical Fresnel: deeper color straight down, mirror reflection at grazing angles
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float NoV = clamp(abs(viewDir.y), 0.0, 1.0);
        float fresnel = clamp(0.14 + 0.86 * pow(1.0 - NoV, 3.2), 0.0, 1.0);
        float mixAmt = clamp(fresnel * uReflectivity, 0.12, 0.92);

        // Subtle crisp wave crest specular glint
        float crest = pow(clamp(0.5 + 0.5 * w1 * w2, 0.0, 1.0), 6.0) * 0.14;
        vec3 finalCol = mix(uDeepColor, refl, mixAmt) + vec3(crest) * color;

        gl_FragColor = vec4(finalCol, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };

  const texSize = opts.textureSize ?? 512;
  const reflector = new Reflector(geometry, {
    clipBias: 0.004,
    textureWidth: texSize,
    textureHeight: texSize,
    color: opts.waterTint,
    shader: customShader,
  });
  reflector.rotation.x = -Math.PI / 2;

  const mat = reflector.material as THREE.ShaderMaterial;
  mat.transparent = (opts.opacity ?? 0.94) < 0.99;

  return {
    mesh: reflector,
    material: mat,
    setEnabled(enabled: boolean) {
      reflector.visible = enabled;
    },
    update(elapsed: number) {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose() {
      reflector.dispose();
      geometry.dispose();
      mat.dispose();
    },
  };
}

/**
 * Technique K: Realistic Blackbody Volumetric Fire Cluster (Domain-Warped Turbulent Flames + Smoke)
 * Never looks like a plastic orange cone — physical blackbody temperature ramp from soot to white-hot core.
 */
export interface RealisticFireHandle {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  light: THREE.PointLight | null;
  update(elapsed: number): void;
  dispose(): void;
}

export function createRealisticFireCluster(opts: {
  scale?: number;
  withLight?: boolean;
  lightDistance?: number;
}): RealisticFireHandle {
  const s = opts.scale ?? 1.0;
  const group = new THREE.Group();

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: Math.random() * 40 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Organic rising flame sway
        float sway = sin(uTime * 5.2 + uSeed + uv.y * 5.0) * 0.14 * uv.y;
        pos.x += sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float xDist = abs(uv.x - 0.5) * 2.0;
        float taper = mix(0.95, 0.12, pow(uv.y, 0.85));

        // Domain-warped upward turbulent flame tongues
        vec2 flow = vec2(uv.x * 2.8 + uSeed, uv.y * 3.4 - uTime * 2.65);
        float warp = fbm(flow * 1.15);
        float turb = fbm(flow + vec2(warp * 1.4, -uTime * 1.2));

        float shape = (1.0 - xDist / max(0.05, taper)) - uv.y * 0.42 + (turb - 0.45) * 0.95;
        float mask = smoothstep(0.06, 0.65, shape) * smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.68, uv.y);
        if (mask < 0.01) discard;

        // Physical blackbody ramp: deep crimson -> blazing orange -> incandescent yellow-white core
        float temp = clamp(shape * 1.35 + (1.0 - uv.y) * 0.32, 0.0, 1.25);
        vec3 col = mix(vec3(0.45, 0.04, 0.01), vec3(1.15, 0.28, 0.02), smoothstep(0.05, 0.45, temp));
        col = mix(col, vec3(1.85, 0.92, 0.18), smoothstep(0.42, 0.82, temp));
        col = mix(col, vec3(2.4, 2.1, 1.45), smoothstep(0.82, 1.18, temp));

        gl_FragColor = vec4(col, mask * 0.9);
      }
    `,
  });

  // 3 crossed curved flame planes for volumetric 360-degree readability from any angle
  const geo = new THREE.PlaneGeometry(1.55 * s, 2.35 * s, 4, 8);
  geo.translate(0, 1.12 * s, 0);
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.Mesh(geo, material);
    plane.rotation.y = (i * Math.PI) / 3;
    group.add(plane);
  }

  // Rising dark smoke plume above flames
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() * 20 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5, 0.5);
        float r = length(p * vec2(1.4, 1.0));
        float w = sin(vUv.y * 8.0 - uTime * 1.6 + uSeed) * 0.08;
        float alpha = smoothstep(0.55, 0.1, r + w) * smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.35, vUv.y) * 0.24;
        gl_FragColor = vec4(vec3(0.09, 0.08, 0.08), alpha);
      }
    `,
  });
  const smokeGeo = new THREE.PlaneGeometry(2.2 * s, 3.8 * s);
  smokeGeo.translate(0, 2.9 * s, 0);
  for (let i = 0; i < 2; i++) {
    const sm = new THREE.Mesh(smokeGeo, smokeMat);
    sm.rotation.y = (i * Math.PI) / 2 + 0.4;
    group.add(sm);
  }

  let light: THREE.PointLight | null = null;
  const baseIntensity = 9.5 * s;
  if (opts.withLight) {
    light = new THREE.PointLight(0xff7a28, baseIntensity, opts.lightDistance ?? 18 * s, 1.6);
    light.position.set(0, 1.3 * s, 0);
    group.add(light);
  }

  const flickerPhase = Math.random() * 10;
  return {
    group,
    material,
    light,
    update(elapsed: number) {
      material.uniforms.uTime.value = elapsed;
      smokeMat.uniforms.uTime.value = elapsed;
      if (light) {
        const flick =
          0.84 +
          Math.sin(elapsed * 11.3 + flickerPhase) * 0.1 +
          Math.sin(elapsed * 23.7 + flickerPhase * 2) * 0.06;
        light.intensity = baseIntensity * flick;
      }
    },
    dispose() {
      geo.dispose();
      smokeGeo.dispose();
      material.dispose();
      smokeMat.dispose();
    },
  };
}

/**
 * Technique K: Animated Domain-Warped Molten Lava Shader (Cooling dark basalt plates over incandescent magma)
 */
export function createMoltenLavaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.3);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.16;
        vec2 flow = vec2(uTime * 0.06, -uTime * 0.045);
        float q = fbm(p + flow);
        float r = fbm(p * 1.4 + vec2(q * 1.6, -q * 1.2) - flow * 0.7);
        // Dark cooled basalt crust with glowing molten fissures
        float crack = smoothstep(0.46, 0.76, r);
        vec3 crust = vec3(0.06, 0.04, 0.04) * (0.7 + 0.5 * q);
        vec3 magma = mix(vec3(0.95, 0.14, 0.01), vec3(2.2, 0.85, 0.12), smoothstep(0.55, 0.85, r));
        vec3 core = mix(magma, vec3(2.8, 2.0, 0.75), smoothstep(0.78, 0.95, r));
        vec3 col = mix(crust, core, crack);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Technique J: Drifting Volumetric Atmospheric Fog / Dust / Snow / Smoke Layer
 */
export function createVolumetricFogLayer(opts: {
  color: number | string;
  opacity: number;
  width: number;
  height: number;
  speed?: number;
}): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_SHADER_UNIFORMS.uTime,
      uColor: { value: new THREE.Color(opts.color) },
      uOpacity: { value: opts.opacity },
      uSpeed: { value: opts.speed ?? 0.05 },
      uSeed: { value: Math.random() * 50 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform float uSeed;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 33.1);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        vec2 p = vUv * vec2(3.2, 2.0) + vec2(uTime * uSpeed + uSeed, uTime * uSpeed * 0.25);
        float n = noise(p) * 0.65 + noise(p * 2.3 + vec2(-uTime * uSpeed * 0.8, 3.1)) * 0.35;
        float edgeX = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float edgeY = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float alpha = smoothstep(0.32, 0.85, n) * edgeX * edgeY * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(opts.width, opts.height), mat);
  mesh.renderOrder = 3;
  return mesh;
}
