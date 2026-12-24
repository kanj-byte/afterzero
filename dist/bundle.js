// src/main.ts
import * as THREE8 from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// ../opt/pillowfort/web-kit/platform.ts
var HOST_STORAGE_TIMEOUT_MS = 2e3;
var timedOutStorages = /* @__PURE__ */ new WeakSet();
function getPillowfort() {
  return globalThis.pillowfort;
}
function callHostStorage(storage, fn) {
  if (timedOutStorages.has(storage)) {
    return Promise.reject(new Error("Host storage timed out"));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      timedOutStorages.add(storage);
      console.warn(
        "[web-kit] host storage timed out; falling back to localStorage for this session."
      );
      reject(new Error("Host storage timed out"));
    }, HOST_STORAGE_TIMEOUT_MS);
    Promise.resolve().then(fn).then(
      (value) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(value);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    );
  });
}
function readLocalStorage(key, defaultValue) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw === null || raw === void 0) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}
function writeLocalStorage(key, value) {
  try {
    if (value === void 0) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    if (serialized !== void 0) {
      globalThis.localStorage?.setItem(key, serialized);
    }
  } catch {
  }
}
async function loadState(key, defaultValue) {
  const storage = getPillowfort()?.storage;
  if (storage?.get) {
    try {
      const value = await callHostStorage(
        storage,
        () => storage.get(key, defaultValue)
      );
      return value === null || value === void 0 ? defaultValue : value;
    } catch {
    }
  }
  return readLocalStorage(key, defaultValue);
}
async function saveState(key, value) {
  const storage = getPillowfort()?.storage;
  if (storage?.set) {
    try {
      return await callHostStorage(storage, () => storage.set(key, value));
    } catch {
    }
  }
  writeLocalStorage(key, value);
  return value;
}
async function deleteState(key) {
  const storage = getPillowfort()?.storage;
  if (storage?.delete) {
    try {
      await callHostStorage(storage, () => storage.delete(key));
      return;
    } catch {
    }
  }
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
  }
}
function mirrorAutoSaveToLocalStorage(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    writeLocalStorage(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    for (const [k, v] of Object.entries(data)) {
      if (v !== void 0) writeLocalStorage(k, v);
    }
  }
}
async function persistAutoSaveResult(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    await saveState(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    await Promise.all(
      Object.entries(data).filter(([, v]) => v !== void 0).map(([k, v]) => saveState(k, v))
    );
  }
}
function registerAutoSave(callback, options = {}) {
  const storage = getPillowfort()?.storage;
  if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
    return storage.onAutoSave(async (reason) => {
      const data = await callback(reason);
      if (timedOutStorages.has(storage)) {
        await persistAutoSaveResult(data, options);
        return void 0;
      }
      mirrorAutoSaveToLocalStorage(data, options);
      return data;
    }, options);
  }
  let disposed = false;
  const run = async (reason) => {
    if (disposed) return;
    try {
      const data = await callback(reason);
      await persistAutoSaveResult(data, options);
    } catch (error) {
      console.error("[web-kit] auto-save:", error);
    }
  };
  const abort = new AbortController();
  const listenerOpts = { signal: abort.signal };
  const doc = globalThis.document;
  const win = globalThis.window;
  doc?.addEventListener(
    "visibilitychange",
    () => {
      if (doc?.visibilityState === "hidden") void run("visibilitychange");
    },
    listenerOpts
  );
  win?.addEventListener("pagehide", () => void run("pagehide"), listenerOpts);
  const rawInterval = options.intervalMs ?? 1e4;
  let timer = null;
  if (Number.isFinite(rawInterval) && rawInterval > 0) {
    const clampedMs = Math.max(1e3, rawInterval);
    timer = setInterval(() => void run("interval"), clampedMs);
  }
  return () => {
    disposed = true;
    abort.abort();
    if (timer !== null) clearInterval(timer);
  };
}
function setTouchControls(controls) {
  try {
    globalThis.pillowfort?.gamepad?.setControls(controls);
  } catch {
  }
}

// src/core/data.ts
var WORLDS = [
  {
    id: "haven",
    index: 0,
    name: "THE LAST HAVEN",
    subtitle: "Central Sanctuary Hub",
    catastrophe: "Fracture Nexus",
    description: "Humanity\u2019s futuristic bastion built around the Central Fracture Spire. Speak with Commander Vance, test abilities, or step through the World Portal.",
    status: "hub",
    accent: "#2de2ff"
  },
  {
    id: "impact",
    index: 1,
    name: "WORLD 1: IMPACT",
    subtitle: "Meteor Apocalypse",
    catastrophe: "Orbital Bombardment",
    description: "A shattered futuristic megacity battered by orbital meteors and Symbiote incursions. Stabilize 3 Fracture Relays and defeat the Colossal Symbiote Behemoth.",
    status: "playable",
    accent: "#ff8a2b"
  },
  {
    id: "whiteout",
    index: 2,
    name: "WORLD 2: WHITEOUT",
    subtitle: "Ice Apocalypse",
    catastrophe: "Cryo Collapse",
    description: "Frozen megacities, shattering glacial seas, and lethal blizzards. Manage thermal cores and traverse unstable ice shelves.",
    status: "upcoming",
    accent: "#7cd8ff"
  },
  {
    id: "inferno",
    index: 3,
    name: "WORLD 3: INFERNO",
    subtitle: "Volcanic Apocalypse",
    catastrophe: "Tectonic Eruption",
    description: "Lava-choked industrial megastructures and ash-choked calderas. Navigate magma fissures and pyroclastic surges.",
    status: "upcoming",
    accent: "#ff4824"
  },
  {
    id: "drowning",
    index: 4,
    name: "WORLD 4: DROWNING",
    subtitle: "Flood Apocalypse",
    catastrophe: "Abyssal Deluge",
    description: "Submerged skylines, floating survivor arks, and pressurized trench labs. Dive deep while managing oxygen and currents.",
    status: "upcoming",
    accent: "#26a8ff"
  },
  {
    id: "voidfall",
    index: 5,
    name: "WORLD 5: VOIDFALL",
    subtitle: "Cosmic Apocalypse",
    catastrophe: "Dimensional Tear",
    description: "Fractured islands suspended in zero-gravity space with inverted architecture and cosmic rifts.",
    status: "upcoming",
    accent: "#b64cff"
  },
  {
    id: "extinction",
    index: 6,
    name: "WORLD 6: EXTINCTION",
    subtitle: "Biological Apocalypse",
    catastrophe: "Symbiote Bloom",
    description: "Overgrown bioluminescent ruins and mutated apex ecosystems where the Symbiote hive spreads unchecked.",
    status: "upcoming",
    accent: "#32f59b"
  },
  {
    id: "warfront",
    index: 7,
    name: "WORLD 7: WARFRONT",
    subtitle: "Political Apocalypse",
    catastrophe: "Faction Collapse",
    description: "Contested ruined capitals torn between rival survivor coalitions. Forge alliances and defend strongholds.",
    status: "upcoming",
    accent: "#e8c454"
  },
  {
    id: "singularity",
    index: 8,
    name: "WORLD 8: SINGULARITY",
    subtitle: "AI & Tech Apocalypse",
    catastrophe: "Machine Awakening",
    description: "Autonomous mega-factories ruled by rogue synthetic intelligences. Hack relays and uncover the origin of the First Fracture.",
    status: "upcoming",
    accent: "#ff3b7d"
  }
];
var ABILITIES = [
  {
    id: 1,
    code: "gravity_shift",
    name: "Gravity Shift",
    shortName: "GRAVITY",
    keyLabel: "1/Q",
    altKey: "KeyQ",
    icon: "\u25CE",
    energyCost: 22,
    cooldown: 7,
    color: "#9b6bff",
    description: "Lifts nearby enemies and debris into zero-G, then slams them down."
  },
  {
    id: 2,
    code: "rift_portal",
    name: "Rift Portal",
    shortName: "PORTAL",
    keyLabel: "2",
    icon: "\u2B21",
    energyCost: 20,
    cooldown: 9,
    color: "#2de2ff",
    description: "Opens linked entry & exit dimensional portals for instant traversal."
  },
  {
    id: 3,
    code: "energy_pulse",
    name: "Energy Pulse",
    shortName: "PULSE",
    keyLabel: "3/E",
    icon: "\u2726",
    energyCost: 18,
    cooldown: 5,
    color: "#3be8ff",
    description: "Radial Fracture shockwave that blasts enemies and launches debris."
  },
  {
    id: 4,
    code: "time_echo",
    name: "Time Echo",
    shortName: "TIME",
    keyLabel: "4/R",
    altKey: "KeyR",
    icon: "\u21BA",
    energyCost: 26,
    cooldown: 11,
    color: "#ffd24c",
    description: "Slows nearby enemies & meteors while rewinding your position and health."
  },
  {
    id: 5,
    code: "phase_dash",
    name: "Phase Dash",
    shortName: "DASH",
    keyLabel: "5/F",
    altKey: "KeyF",
    icon: "\xBB",
    energyCost: 14,
    cooldown: 3.5,
    color: "#52f7ff",
    description: "Rapid dimensional blink forward with brief invulnerability."
  },
  {
    id: 6,
    code: "energy_shield",
    name: "Energy Shield",
    shortName: "SHIELD",
    keyLabel: "6",
    icon: "\u25C8",
    energyCost: 24,
    cooldown: 12,
    color: "#32f59b",
    description: "Deploys a protective Fracture barrier that blocks damage and infection."
  },
  {
    id: 7,
    code: "architect",
    name: "Architect",
    shortName: "BUILD",
    keyLabel: "7",
    icon: "\u25A6",
    energyCost: 16,
    cooldown: 6,
    color: "#63b8ff",
    description: "Materializes a solid hard-light platform ahead for elevation or cover."
  },
  {
    id: 8,
    code: "fracture_surge",
    name: "Fracture Surge",
    shortName: "SURGE",
    keyLabel: "8/T",
    altKey: "KeyT",
    icon: "\u26A1",
    energyCost: 35,
    cooldown: 18,
    color: "#ff8a2b",
    description: "Overcharges speed, damage, and Fracture regeneration for 8 seconds."
  }
];
var EVOLUTION_PATHS = {
  human: {
    name: "HUMAN VANGUARD",
    title: "Tactical Exo-Engineering",
    bonus: "+25 Max Health & +35% Infection Resistance",
    color: "#32f59b"
  },
  fractured: {
    name: "FRACTURED CONDUIT",
    title: "Dimensional Resonance",
    bonus: "+30% Energy Regen & -20% Ability Cooldowns",
    color: "#2de2ff"
  },
  symbiote: {
    name: "SYMBIOTE HYBRID",
    title: "Adaptive Bio-Mutation",
    bonus: "+25% Melee Damage & Life-Steal on Corruption",
    color: "#ff2e5b"
  }
};
var COMMANDER_DIALOGUE = [
  "Vanguard, welcome to The Last Haven. Eight fractured realities are collapsing into our nexus\u2014and World 1: IMPACT is tearing apart first.",
  "Orbital meteors are levelling the megacity, and the Symbiote hive has surfaced beneath the central crater. If the three Fracture Relays fail, the rift will consume Haven.",
  "Use your Fracture abilities creatively: lift debris with Gravity Shift [1/Q], blast it with Energy Pulse [3], or bend time with Time Echo [4/R]. If the Symbiote infects you, press [C] to purge with Fracture Energy.",
  "Step through the amber IMPACT Portal behind the Spire whenever you are ready. Stabilize all 3 Relays and bring down the Colossal Symbiote Behemoth."
];
var STORY_CHAPTERS = [
  { id: "P", title: "Prologue \u2014 The First Fracture", status: "COMPLETED" },
  { id: "1", title: "Chapter 1 \u2014 The Falling World (IMPACT)", status: "ACTIVE MISSION" },
  { id: "2", title: "Chapter 2 \u2014 The Frozen Silence (WHITEOUT)", status: "UPCOMING" },
  { id: "3", title: "Chapter 3 \u2014 Into The Inferno (INFERNO)", status: "UPCOMING" },
  { id: "4", title: "Chapter 4 \u2014 The Drowned Kingdom (DROWNING)", status: "UPCOMING" },
  { id: "5", title: "Chapter 5 \u2014 The Void (VOIDFALL)", status: "UPCOMING" },
  { id: "6", title: "Chapter 6 \u2014 The Infected (EXTINCTION)", status: "UPCOMING" },
  { id: "7", title: "Chapter 7 \u2014 The Last War (WARFRONT)", status: "UPCOMING" },
  { id: "8", title: "Chapter 8 \u2014 The Machine God (SINGULARITY)", status: "UPCOMING" }
];
var DEFAULT_SAVE = {
  schemaVersion: 1,
  level: 1,
  xp: 0,
  highScore: 0,
  evolutionPath: "fractured",
  relaysStabilizedTotal: 0,
  bossesDefeated: 0,
  unlockedWorlds: ["haven", "impact"],
  settings: {
    muted: false,
    bgmVolume: 0.42,
    sfxVolume: 0.72,
    mouseSensitivity: 1,
    fov: 62,
    bloomEnabled: true
  }
};

// src/core/assets.ts
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
function loadGlb(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-4) {
          root.position.y -= box.min.y;
        }
        const wrapper = new THREE.Group();
        wrapper.add(root);
        resolve(wrapper);
      },
      void 0,
      (err) => reject(err)
    );
  });
}
function loadTileTexture(loader, url, repeatX, repeatY) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 4;
        resolve(tex);
      },
      void 0,
      (err) => reject(err)
    );
  });
}
function createContactShadowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { uOpacity: { value: 0.5 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float alpha = (1.0 - smoothstep(0.15, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(0.02, 0.03, 0.06, alpha);
      }
    `
  });
}
function createSkyDome(zenith, horizon, ground) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenith) },
      uHorizon: { value: new THREE.Color(horizon) },
      uGround: { value: new THREE.Color(ground) }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(mat3(modelMatrix) * position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, -1.0, 1.0);
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(max(h, 1e-4), 0.52))
          : mix(uHorizon, uGround, pow(max(-h, 1e-4), 0.45));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(240, 28, 18), material);
  mesh.frustumCulled = false;
  return { mesh, material };
}
function cloneModel(source) {
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return clone;
}
async function loadAllAssets() {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const [
    player,
    npcCommander,
    stalker,
    brute,
    behemoth,
    relay,
    havenSpire,
    worldPortal,
    havenFloor,
    impactGround,
    buildingFacade
  ] = await Promise.all([
    loadGlb(gltfLoader, "assets/models/player.glb"),
    loadGlb(gltfLoader, "assets/models/npc_commander.glb"),
    loadGlb(gltfLoader, "assets/models/symbiote_stalker.glb"),
    loadGlb(gltfLoader, "assets/models/symbiote_brute.glb"),
    loadGlb(gltfLoader, "assets/models/symbiote_behemoth.glb"),
    loadGlb(gltfLoader, "assets/models/fracture_relay.glb"),
    loadGlb(gltfLoader, "assets/models/haven_spire.glb"),
    loadGlb(gltfLoader, "assets/models/world_portal.glb"),
    loadTileTexture(texLoader, "assets/textures/haven_floor.png", 16, 16),
    loadTileTexture(texLoader, "assets/textures/impact_ground.png", 24, 24),
    loadTileTexture(texLoader, "assets/textures/building_facade.png", 2, 5)
  ]);
  return {
    models: {
      player,
      npcCommander,
      stalker,
      brute,
      behemoth,
      relay,
      havenSpire,
      worldPortal
    },
    textures: {
      havenFloor,
      impactGround,
      buildingFacade
    },
    contactShadowMat: createContactShadowMaterial()
  };
}

// src/core/shaderWarmup.ts
import * as THREE2 from "three";
async function warmupShaders({
  renderer,
  scene,
  camera,
  composer,
  deferredObjects = [],
  textures = []
}) {
  const savedState = [];
  const liveVisibleLights = /* @__PURE__ */ new Set();
  scene.traverseVisible((obj) => {
    if (obj instanceof THREE2.Light) liveVisibleLights.add(obj);
  });
  const stagingGroup = new THREE2.Group();
  stagingGroup.name = "_ShaderWarmupStaging";
  for (const obj of deferredObjects) {
    if (!obj.parent) stagingGroup.add(obj);
  }
  if (stagingGroup.children.length > 0) scene.add(stagingGroup);
  const prevTarget = renderer.getRenderTarget();
  const usesOffscreenPass = composer !== void 0 && composer.passes.filter((pass) => pass.enabled).length > 1;
  try {
    scene.traverse((obj) => {
      if (obj instanceof THREE2.Light) {
        if (obj.visible && !liveVisibleLights.has(obj)) {
          savedState.push({
            obj,
            visible: obj.visible,
            frustumCulled: obj.frustumCulled
          });
          obj.visible = false;
        }
        return;
      }
      if (obj instanceof THREE2.Camera) return;
      if (!obj.visible || obj.frustumCulled) {
        savedState.push({
          obj,
          visible: obj.visible,
          frustumCulled: obj.frustumCulled
        });
        obj.visible = true;
        obj.frustumCulled = false;
      }
    });
    for (const tex of textures) renderer.initTexture(tex);
    if (usesOffscreenPass && composer) {
      renderer.setRenderTarget(composer.readBuffer);
    }
    await renderer.compileAsync(scene, camera);
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  } finally {
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    for (const entry of savedState) {
      entry.obj.visible = entry.visible;
      entry.obj.frustumCulled = entry.frustumCulled;
    }
    if (stagingGroup.parent) {
      for (const child of [...stagingGroup.children]) stagingGroup.remove(child);
      scene.remove(stagingGroup);
    }
  }
}

// ../opt/pillowfort/web-kit/audio.ts
function clamp01(v) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}
async function readSavedMute(key) {
  const val = await loadState(key, null);
  return typeof val === "boolean" ? val : null;
}
function writeSavedMute(key, muted) {
  void saveState(key, muted);
}
function createAudio(options = {}) {
  let bgmVolume = clamp01(options.bgmVolume ?? 0.5);
  let sfxVolume = clamp01(options.sfxVolume ?? 0.8);
  let muted = Boolean(options.muted ?? false);
  const muteStorageKey = options.muteStorageKey;
  const defaultSfxMinGapMs = Math.max(0, options.defaultSfxMinGapMs ?? 40);
  const now = options.now ?? (() => performance.now());
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;
  let disposed = false;
  let muteExplicitlySet = false;
  const rawBytes = /* @__PURE__ */ new Map();
  const decoded = /* @__PURE__ */ new Map();
  const pendingLoads = /* @__PURE__ */ new Map();
  const registeredKeys = /* @__PURE__ */ new Set();
  const pendingDecodes = /* @__PURE__ */ new Map();
  const lastSfxAt = /* @__PURE__ */ new Map();
  let currentBgm = null;
  let pendingBgm = null;
  let loadingBgmKey = null;
  let bgmGeneration = 0;
  if (muteStorageKey) {
    void readSavedMute(muteStorageKey).then((saved) => {
      if (!disposed && !muteExplicitlySet && saved !== null) {
        muted = saved;
        syncGains();
      }
    });
  }
  function syncGains() {
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    if (bgmGain) bgmGain.gain.value = bgmVolume;
    if (sfxGain) sfxGain.gain.value = sfxVolume;
  }
  function ensureContext() {
    if (disposed) return null;
    if (ctx) return ctx;
    const ctor = options.createContext ?? (() => {
      const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioCtx) throw new Error("AudioContext unavailable");
      return new AudioCtx();
    });
    try {
      ctx = ctor();
      masterGain = ctx.createGain();
      bgmGain = ctx.createGain();
      sfxGain = ctx.createGain();
      bgmGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      syncGains();
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  }
  async function fetchBytes(url) {
    try {
      const res = await fetch(String(url));
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  }
  async function resolveBuffer(keyOrUrl) {
    if (disposed) return null;
    const cached = decoded.get(keyOrUrl);
    if (cached) return cached;
    const inflight = pendingDecodes.get(keyOrUrl);
    if (inflight) return inflight;
    const task = (async () => {
      try {
        const pendingLoad = pendingLoads.get(keyOrUrl);
        if (pendingLoad) {
          await pendingLoad;
          if (disposed) return null;
          const afterLoad = decoded.get(keyOrUrl);
          if (afterLoad) return afterLoad;
        }
        const audioCtx = ensureContext();
        if (!audioCtx) return null;
        let bytes = rawBytes.get(keyOrUrl);
        if (!bytes) {
          if (registeredKeys.has(keyOrUrl)) return null;
          const fetched = await fetchBytes(keyOrUrl);
          if (!fetched || disposed) return null;
          bytes = fetched;
        }
        const buf = await audioCtx.decodeAudioData(bytes.slice(0));
        if (disposed) return null;
        rawBytes.delete(keyOrUrl);
        decoded.set(keyOrUrl, buf);
        return buf;
      } catch {
        rawBytes.delete(keyOrUrl);
        return null;
      } finally {
        pendingDecodes.delete(keyOrUrl);
      }
    })();
    pendingDecodes.set(keyOrUrl, task);
    return task;
  }
  function stopBgm(fadeMs = 0) {
    bgmGeneration++;
    pendingBgm = null;
    loadingBgmKey = null;
    if (!currentBgm) return;
    const active = currentBgm;
    currentBgm = null;
    try {
      if (fadeMs > 0 && ctx && active.gain.gain.linearRampToValueAtTime) {
        const t = ctx.currentTime;
        active.gain.gain.cancelScheduledValues?.(t);
        active.gain.gain.setValueAtTime?.(active.gain.gain.value, t);
        active.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1e3);
        active.source.stop(t + fadeMs / 1e3);
      } else {
        active.source.stop();
      }
    } catch {
    }
  }
  function startBgmNow(key, opts, gen) {
    loadingBgmKey = key;
    void resolveBuffer(key).then((buffer) => {
      if (gen === bgmGeneration && loadingBgmKey === key) {
        loadingBgmKey = null;
      }
      if (disposed || gen !== bgmGeneration || !buffer || !ctx || !bgmGain) {
        return;
      }
      if (ctx.state === "suspended") {
        pendingBgm = { key, opts };
        return;
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const targetVol = clamp01(opts.volume ?? 1);
      source.buffer = buffer;
      source.loop = opts.loop ?? true;
      source.connect(gain);
      gain.connect(bgmGain);
      const fadeMs = Math.max(0, opts.fadeMs ?? 0);
      if (fadeMs > 0 && gain.gain.linearRampToValueAtTime) {
        const t = ctx.currentTime;
        gain.gain.setValueAtTime?.(0, t);
        gain.gain.linearRampToValueAtTime(targetVol, t + fadeMs / 1e3);
      } else {
        gain.gain.value = targetVol;
      }
      source.onended = () => {
        if (currentBgm?.source === source) {
          currentBgm = null;
        }
      };
      source.start();
      currentBgm = { key, source, gain };
    });
  }
  function playBgm(keyOrUrl, opts = {}) {
    if (disposed) return;
    if (currentBgm?.key === keyOrUrl || loadingBgmKey === keyOrUrl) return;
    stopBgm(opts.fadeMs ?? 0);
    const gen = ++bgmGeneration;
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state === "suspended") {
      pendingBgm = { key: keyOrUrl, opts };
      return;
    }
    startBgmNow(keyOrUrl, opts, gen);
  }
  async function unlock() {
    if (disposed) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") {
      try {
        await audioCtx.resume();
      } catch {
        return;
      }
    }
    if (audioCtx.state === "running") {
      abort.abort();
      if (pendingBgm && !disposed) {
        const { key, opts } = pendingBgm;
        pendingBgm = null;
        startBgmNow(key, opts, bgmGeneration);
      }
    }
  }
  const abort = new AbortController();
  const win = globalThis.window;
  if (win?.addEventListener) {
    const onGesture = () => {
      void unlock();
    };
    win.addEventListener("pointerdown", onGesture, { signal: abort.signal });
    win.addEventListener("keydown", onGesture, { signal: abort.signal });
  }
  return {
    get context() {
      return ctx;
    },
    get bgmGain() {
      return bgmGain;
    },
    get sfxGain() {
      return sfxGain;
    },
    unlock,
    async load(tracks) {
      if (disposed) return { loaded: [], failed: Object.keys(tracks) };
      const loaded = [];
      const failed = [];
      await Promise.all(
        Object.entries(tracks).map(([key, url]) => {
          registeredKeys.add(key);
          const task = (async () => {
            const bytes = await fetchBytes(url);
            if (!bytes || disposed) {
              failed.push(key);
              return;
            }
            if (ctx) {
              try {
                const buf = await ctx.decodeAudioData(bytes.slice(0));
                if (disposed) {
                  failed.push(key);
                  return;
                }
                decoded.set(key, buf);
                loaded.push(key);
                return;
              } catch {
                failed.push(key);
                return;
              }
            }
            rawBytes.set(key, bytes);
            loaded.push(key);
          })();
          const tracked = task.finally(() => {
            if (pendingLoads.get(key) === tracked) {
              pendingLoads.delete(key);
            }
          });
          pendingLoads.set(key, tracked);
          return tracked;
        })
      );
      return { loaded, failed };
    },
    playBgm,
    stopBgm,
    playSfx(keyOrUrl, opts = {}) {
      if (disposed || muted) return;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state === "suspended" || !sfxGain) return;
      const minGap = opts.minGapMs ?? defaultSfxMinGapMs;
      const t = now();
      const prev = lastSfxAt.get(keyOrUrl);
      if (minGap > 0 && prev !== void 0 && t - prev < minGap) return;
      lastSfxAt.set(keyOrUrl, t);
      void resolveBuffer(keyOrUrl).then((buffer) => {
        if (disposed || muted || !buffer || !ctx || !sfxGain) return;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        const baseRate = opts.rate ?? 1;
        const jitter = opts.jitter ?? 0;
        if (source.playbackRate) {
          source.playbackRate.value = jitter > 0 ? Math.max(0.25, baseRate + (Math.random() * 2 - 1) * jitter) : baseRate;
        }
        gain.gain.value = clamp01(opts.volume ?? 1);
        source.connect(gain);
        gain.connect(sfxGain);
        source.start();
      });
    },
    setMuted(next) {
      muteExplicitlySet = true;
      muted = Boolean(next);
      syncGains();
      if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
    },
    toggleMute() {
      muteExplicitlySet = true;
      muted = !muted;
      syncGains();
      if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
      return muted;
    },
    isMuted: () => muted,
    setBgmVolume(volume) {
      bgmVolume = clamp01(volume);
      syncGains();
    },
    setSfxVolume(volume) {
      sfxVolume = clamp01(volume);
      syncGains();
    },
    dispose() {
      disposed = true;
      stopBgm();
      abort.abort();
      const toClose = ctx;
      ctx = null;
      masterGain = null;
      bgmGain = null;
      sfxGain = null;
      void toClose?.close?.().catch(() => {
      });
    }
  };
}

// src/audio/sound.ts
var SoundSystem = class {
  audio;
  loaded = false;
  currentBgm = null;
  noiseBuffer = null;
  lastStepTime = 0;
  constructor() {
    this.audio = createAudio({
      bgmVolume: 0.42,
      sfxVolume: 0.72,
      muteStorageKey: "afterzero_muted",
      defaultSfxMinGapMs: 40
    });
  }
  async preload() {
    if (this.loaded) return;
    this.loaded = true;
    await this.audio.load({
      bgm_haven: "assets/audio/bgm_haven.mp3",
      bgm_impact: "assets/audio/bgm_impact.mp3"
    });
  }
  unlock() {
    this.audio.unlock();
    if (this.audio.context && !this.noiseBuffer) {
      const ctx = this.audio.context;
      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
  }
  playBgm(track) {
    if (this.currentBgm === track) return;
    this.currentBgm = track;
    this.audio.playBgm(track, { loop: true, fadeMs: 600 });
  }
  stopBgm() {
    this.currentBgm = null;
    this.audio.stopBgm(400);
  }
  setMuted(muted) {
    this.audio.setMuted(muted);
  }
  toggleMute() {
    return this.audio.toggleMute();
  }
  isMuted() {
    return this.audio.isMuted();
  }
  setVolumes(bgm, sfx) {
    this.audio.setBgmVolume(bgm);
    this.audio.setSfxVolume(sfx);
  }
  getCtx() {
    if (this.audio.isMuted() || !this.audio.context || !this.audio.sfxGain) {
      return null;
    }
    return { ctx: this.audio.context, out: this.audio.sfxGain };
  }
  playTone(freqStart, freqEnd, duration, type = "sawtooth", gainPeak = 0.25) {
    const c = this.getCtx();
    if (!c) return;
    const now = c.ctx.currentTime;
    const osc = c.ctx.createOscillator();
    const gain = c.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    gain.gain.setValueAtTime(1e-3, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(1e-3, now + duration);
    osc.connect(gain);
    gain.connect(c.out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
  playNoise(duration, filterFreq, gainPeak = 0.25, q = 1.2) {
    const c = this.getCtx();
    if (!c || !this.noiseBuffer) return;
    const now = c.ctx.currentTime;
    const src = c.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = c.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = c.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.out);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
  playUiClick() {
    this.playTone(680, 960, 0.07, "triangle", 0.16);
  }
  playFootstep(sprinting) {
    const now = performance.now();
    const gap = sprinting ? 260 : 390;
    if (now - this.lastStepTime < gap) return;
    this.lastStepTime = now;
    this.playNoise(0.06, sprinting ? 320 : 220, sprinting ? 0.11 : 0.07, 1.8);
  }
  playJump() {
    this.playTone(170, 420, 0.16, "sine", 0.18);
  }
  playAttack(comboIndex) {
    const base = 360 + comboIndex * 90;
    this.playTone(base, base * 0.38, 0.16, "sawtooth", 0.22);
    this.playNoise(0.11, 1400 + comboIndex * 250, 0.14, 2.2);
  }
  playHit(critical = false) {
    this.playTone(critical ? 520 : 240, 75, 0.14, "square", critical ? 0.28 : 0.18);
    this.playNoise(0.1, critical ? 1600 : 750, critical ? 0.24 : 0.15, 1.5);
  }
  playPlayerHurt() {
    this.playTone(190, 58, 0.24, "sawtooth", 0.28);
    this.playNoise(0.16, 420, 0.2, 1);
  }
  playAbility(slot) {
    switch (slot) {
      case 1:
        this.playTone(110, 460, 0.48, "sine", 0.26);
        this.playTone(220, 680, 0.42, "triangle", 0.16);
        break;
      case 2:
        this.playTone(540, 260, 0.34, "sine", 0.22);
        this.playTone(810, 1220, 0.38, "triangle", 0.18);
        break;
      case 3:
        this.playTone(320, 52, 0.36, "sawtooth", 0.3);
        this.playNoise(0.28, 920, 0.24, 1.2);
        break;
      case 4:
        this.playTone(880, 240, 0.44, "triangle", 0.22);
        this.playTone(440, 920, 0.44, "sine", 0.16);
        break;
      case 5:
        this.playNoise(0.16, 2200, 0.24, 2.4);
        this.playTone(420, 1180, 0.14, "sine", 0.2);
        break;
      case 6:
        this.playTone(260, 620, 0.32, "triangle", 0.24);
        this.playTone(520, 780, 0.28, "sine", 0.14);
        break;
      case 7:
        this.playTone(210, 420, 0.22, "square", 0.16);
        this.playTone(420, 630, 0.22, "triangle", 0.16);
        break;
      case 8:
        this.playTone(140, 840, 0.65, "sawtooth", 0.26);
        this.playNoise(0.45, 1100, 0.2, 1.3);
        break;
    }
  }
  playMeteorWhistle() {
    this.playTone(980, 280, 0.72, "sine", 0.14);
  }
  playMeteorImpact() {
    this.playTone(125, 28, 0.68, "sawtooth", 0.34);
    this.playNoise(0.62, 240, 0.34, 0.7);
  }
  playSymbioteRoar(isBoss = false) {
    this.playTone(isBoss ? 120 : 210, isBoss ? 42 : 76, isBoss ? 0.85 : 0.38, "sawtooth", isBoss ? 0.34 : 0.22);
    this.playNoise(isBoss ? 0.72 : 0.3, isBoss ? 380 : 620, isBoss ? 0.26 : 0.16, 1.4);
  }
  playRelayStabilized() {
    this.playTone(440, 660, 0.24, "triangle", 0.22);
    setTimeout(() => this.playTone(660, 880, 0.34, "sine", 0.24), 140);
  }
  playPurge() {
    this.playTone(320, 960, 0.38, "sine", 0.24);
    this.playNoise(0.22, 1800, 0.14, 2);
  }
  playVictory() {
    const notes = [440, 554, 659, 880];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.42, "triangle", 0.22), i * 130);
    });
  }
};

// src/world/havenWorld.ts
import * as THREE3 from "three";
function createHavenWorld(assets) {
  const group = new THREE3.Group();
  group.name = "World_LastHaven";
  const obstacles = [];
  const debris = [];
  const arenaRadius = 46;
  const floorGeo = new THREE3.CylinderGeometry(arenaRadius + 4, arenaRadius + 6, 1.2, 48);
  const floorMat = new THREE3.MeshStandardMaterial({
    map: assets.textures.havenFloor,
    roughness: 0.45,
    metalness: 0.35
  });
  const floor = new THREE3.Mesh(floorGeo, floorMat);
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  group.add(floor);
  const ringMat = new THREE3.MeshStandardMaterial({
    color: 1623272,
    emissive: 3007231,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.5
  });
  for (const r of [7.5, 19, 34]) {
    const ring = new THREE3.Mesh(new THREE3.RingGeometry(r - 0.14, r + 0.14, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);
  }
  const spire = cloneModel(assets.models.havenSpire);
  spire.position.set(0, 0, 0);
  group.add(spire);
  obstacles.push({ x: 0, z: 0, radius: 4.3, height: 14 });
  const spireCore = spire.getObjectByName("SpireCore");
  const halo1 = spire.getObjectByName("HaloRing1");
  const halo2 = spire.getObjectByName("HaloRing2");
  const portalPos = new THREE3.Vector3(0, 0, -24);
  const portal = cloneModel(assets.models.worldPortal);
  portal.position.copy(portalPos);
  group.add(portal);
  const portalRing = portal.getObjectByName("PortalRing");
  const vortexMat = new THREE3.ShaderMaterial({
    transparent: true,
    side: THREE3.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE3.Color("#ff6a1a") },
      uColorB: { value: new THREE3.Color("#2de2ff") }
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
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float swirl = sin(a * 5.0 - uTime * 3.5 + r * 6.0) * 0.5 + 0.5;
        float edge = 1.0 - smoothstep(0.68, 1.0, r);
        vec3 col = mix(uColorB, uColorA, swirl * 0.75 + r * 0.25);
        float alpha = edge * (0.45 + 0.4 * swirl);
        gl_FragColor = vec4(col * 1.4, alpha);
      }
    `
  });
  const vortex = new THREE3.Mesh(new THREE3.CircleGeometry(2.05, 32), vortexMat);
  vortex.position.set(portalPos.x, 3, portalPos.z);
  group.add(vortex);
  const commanderPos = new THREE3.Vector3(-14, 0, -10);
  const commander = cloneModel(assets.models.npcCommander);
  commander.position.copy(commanderPos);
  commander.rotation.y = Math.PI * 0.22;
  group.add(commander);
  obstacles.push({ x: commanderPos.x, z: commanderPos.z, radius: 0.7, height: 2 });
  const hqBaseMat = new THREE3.MeshStandardMaterial({ color: 1778996, metalness: 0.7, roughness: 0.35 });
  const hqGlowMat = new THREE3.MeshStandardMaterial({
    color: 16754740,
    emissive: 16747051,
    emissiveIntensity: 1.8,
    roughness: 0.2
  });
  const hqDesk = new THREE3.Mesh(new THREE3.CylinderGeometry(1.6, 1.9, 1, 8), hqBaseMat);
  hqDesk.position.set(commanderPos.x + 2.2, 0.5, commanderPos.z + 1.2);
  hqDesk.castShadow = true;
  hqDesk.receiveShadow = true;
  group.add(hqDesk);
  obstacles.push({ x: hqDesk.position.x, z: hqDesk.position.z, radius: 1.85, height: 1.2 });
  const hqHolo = new THREE3.Mesh(new THREE3.OctahedronGeometry(0.55, 0), hqGlowMat);
  hqHolo.position.set(hqDesk.position.x, 1.75, hqDesk.position.z);
  group.add(hqHolo);
  const purifierPos = new THREE3.Vector3(0, 0, 13);
  const purMat = new THREE3.MeshStandardMaterial({
    color: 2152073,
    emissive: 3339675,
    emissiveIntensity: 1.6,
    roughness: 0.2
  });
  const purPad = new THREE3.Mesh(new THREE3.CylinderGeometry(2.2, 2.5, 0.22, 20), hqBaseMat);
  purPad.position.set(purifierPos.x, 0.11, purifierPos.z);
  purPad.receiveShadow = true;
  group.add(purPad);
  const purRing = new THREE3.Mesh(new THREE3.RingGeometry(1.7, 2.05, 24), purMat);
  purRing.rotation.x = -Math.PI / 2;
  purRing.position.set(purifierPos.x, 0.24, purifierPos.z);
  group.add(purRing);
  const cubeMat = new THREE3.MeshStandardMaterial({
    color: 2704478,
    emissive: 1474744,
    emissiveIntensity: 0.55,
    metalness: 0.6,
    roughness: 0.3
  });
  for (let i = 0; i < 6; i++) {
    const angle = i / 6 * Math.PI * 2;
    const bx = 16 + Math.cos(angle) * 3.8;
    const bz = -7 + Math.sin(angle) * 3.8;
    const mesh = new THREE3.Mesh(new THREE3.BoxGeometry(1.15, 1.15, 1.15), cubeMat);
    mesh.position.set(bx, 0.6, bz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    debris.push({
      id: i + 1,
      mesh,
      vel: new THREE3.Vector3(),
      rotVel: new THREE3.Vector3(),
      radius: 0.72,
      mass: 1,
      liftedTimer: 0,
      thrownByPlayer: false
    });
  }
  const towerMat = new THREE3.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    color: 9417423,
    roughness: 0.42,
    metalness: 0.55
  });
  const trimMat = new THREE3.MeshStandardMaterial({
    color: 3007231,
    emissive: 3007231,
    emissiveIntensity: 1.3,
    roughness: 0.2
  });
  const towerCount = 12;
  for (let i = 0; i < towerCount; i++) {
    const a = i / towerCount * Math.PI * 2 + 0.14;
    const dist = arenaRadius + 2.5;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    const h = 14 + i % 3 * 8;
    const w = 5.5 + i % 2 * 2.2;
    const tower = new THREE3.Mesh(new THREE3.BoxGeometry(w, h, 4.2), towerMat);
    tower.position.set(tx, h * 0.5, tz);
    tower.lookAt(0, h * 0.5, 0);
    tower.castShadow = false;
    tower.receiveShadow = true;
    group.add(tower);
    const strip = new THREE3.Mesh(new THREE3.BoxGeometry(0.28, h * 0.78, 0.28), trimMat);
    strip.position.set(Math.cos(a) * (dist - 2.25), h * 0.5, Math.sin(a) * (dist - 2.25));
    group.add(strip);
  }
  return {
    group,
    obstacles,
    debris,
    portalPos,
    commanderPos,
    purifierPos,
    arenaRadius,
    update(dt, elapsed) {
      vortexMat.uniforms.uTime.value = elapsed;
      if (spireCore) {
        spireCore.rotation.y += dt * 0.65;
        spireCore.position.y = 7.6 + Math.sin(elapsed * 1.8) * 0.35;
      }
      if (halo1) halo1.rotation.z += dt * 0.45;
      if (halo2) halo2.rotation.x -= dt * 0.6;
      if (portalRing) portalRing.rotation.y += dt * 0.9;
      hqHolo.rotation.y += dt * 1.1;
      hqHolo.position.y = 1.75 + Math.sin(elapsed * 2.4) * 0.14;
    }
  };
}

// src/world/impactWorld.ts
import * as THREE4 from "three";
function createImpactWorld(assets) {
  const group = new THREE4.Group();
  group.name = "World_Impact";
  const obstacles = [];
  const debris = [];
  const relays = [];
  const meteors = [];
  const shockwaves = [];
  const arenaHalfSize = 68;
  const craterCenter = new THREE4.Vector3(0, 0, 0);
  const groundMat = new THREE4.MeshStandardMaterial({
    map: assets.textures.impactGround,
    roughness: 0.78,
    metalness: 0.15
  });
  const ground = new THREE4.Mesh(new THREE4.PlaneGeometry(180, 180), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  const craterMat = new THREE4.MeshStandardMaterial({
    color: 2497048,
    roughness: 0.85,
    metalness: 0.1
  });
  const craterRim = new THREE4.Mesh(new THREE4.TorusGeometry(10.5, 1.35, 10, 32), craterMat);
  craterRim.rotation.x = Math.PI / 2;
  craterRim.position.set(0, 0.15, 0);
  craterRim.receiveShadow = true;
  group.add(craterRim);
  const magmaMat = new THREE4.MeshStandardMaterial({
    color: 16729364,
    emissive: 16731154,
    emissiveIntensity: 1.85,
    roughness: 0.35
  });
  const craterCore = new THREE4.Mesh(new THREE4.CircleGeometry(9.4, 28), magmaMat);
  craterCore.rotation.x = -Math.PI / 2;
  craterCore.position.set(0, 0.04, 0);
  group.add(craterCore);
  const bldMat = new THREE4.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    roughness: 0.62,
    metalness: 0.42
  });
  const accentMat = new THREE4.MeshStandardMaterial({
    color: 16736798,
    emissive: 16732692,
    emissiveIntensity: 1.4,
    roughness: 0.3
  });
  const buildings = [
    // Inner cover ruins
    { x: -22, z: -6, w: 6.5, h: 18, d: 6.5, tiltX: 0.14, tiltZ: -0.1, rotY: 0.3 },
    { x: 24, z: -4, w: 7, h: 22, d: 6, tiltX: -0.12, tiltZ: 0.15, rotY: -0.4 },
    { x: -18, z: -32, w: 7, h: 24, d: 7, tiltX: 0.1, tiltZ: 0.12, rotY: 0.2 },
    { x: 20, z: -34, w: 6.5, h: 20, d: 6.5, tiltX: -0.14, tiltZ: -0.08, rotY: 0.5 },
    { x: -28, z: 24, w: 7, h: 16, d: 6, tiltX: 0.08, tiltZ: -0.14, rotY: -0.2 },
    { x: 28, z: 26, w: 7, h: 19, d: 6.5, tiltX: -0.1, tiltZ: 0.1, rotY: 0.15 },
    // Outer skyline ring
    { x: -56, z: -46, w: 12, h: 42, d: 12, tiltX: 0.12, tiltZ: -0.08, rotY: 0.2 },
    { x: -24, z: -62, w: 14, h: 48, d: 11, tiltX: 0.16, tiltZ: 0.05, rotY: 0.1 },
    { x: 18, z: -64, w: 12, h: 44, d: 12, tiltX: -0.1, tiltZ: -0.12, rotY: -0.25 },
    { x: 54, z: -48, w: 13, h: 52, d: 12, tiltX: -0.15, tiltZ: 0.1, rotY: 0.35 },
    { x: -62, z: 2, w: 11, h: 38, d: 13, tiltX: 0.08, tiltZ: 0.14, rotY: -0.15 },
    { x: 62, z: 4, w: 12, h: 46, d: 12, tiltX: -0.09, tiltZ: -0.14, rotY: 0.22 },
    { x: -54, z: 50, w: 12, h: 36, d: 11, tiltX: -0.12, tiltZ: 0.09, rotY: 0.4 },
    { x: 52, z: 52, w: 13, h: 40, d: 12, tiltX: 0.11, tiltZ: -0.12, rotY: -0.3 },
    { x: 0, z: 64, w: 15, h: 34, d: 10, tiltX: -0.1, tiltZ: 0.04, rotY: 0 }
  ];
  for (const b of buildings) {
    const mesh = new THREE4.Mesh(new THREE4.BoxGeometry(b.w, b.h, b.d), bldMat);
    mesh.position.set(b.x, b.h * 0.44, b.z);
    mesh.rotation.set(b.tiltX, b.rotY, b.tiltZ);
    mesh.castShadow = Math.hypot(b.x, b.z) < 42;
    mesh.receiveShadow = true;
    group.add(mesh);
    obstacles.push({ x: b.x, z: b.z, radius: Math.max(b.w, b.d) * 0.52, height: b.h });
  }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.4;
    const r = 13.5 + i % 2 * 3;
    const shard = new THREE4.Mesh(new THREE4.ConeGeometry(1.1, 3.2, 5), accentMat);
    shard.position.set(Math.cos(a) * r, 0.9, Math.sin(a) * r);
    shard.rotation.set(0.55, a, 0.35);
    group.add(shard);
  }
  const relayDefs = [
    { id: 1, name: "WEST OVERPASS RELAY", pos: new THREE4.Vector3(-36, 0, -20) },
    { id: 2, name: "NORTH CRATER RELAY", pos: new THREE4.Vector3(0, 0, -42) },
    { id: 3, name: "EAST PLAZA RELAY", pos: new THREE4.Vector3(36, 0, -18) }
  ];
  for (const def of relayDefs) {
    const rGroup = cloneModel(assets.models.relay);
    rGroup.position.copy(def.pos);
    group.add(rGroup);
    obstacles.push({ x: def.pos.x, z: def.pos.z, radius: 1.55, height: 4 });
    const beamMat = new THREE4.MeshBasicMaterial({
      color: 16747051,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE4.DoubleSide
    });
    const beam = new THREE4.Mesh(new THREE4.CylinderGeometry(0.42, 0.95, 32, 12, 1, true), beamMat);
    beam.position.set(def.pos.x, 16, def.pos.z);
    group.add(beam);
    relays.push({
      id: def.id,
      name: def.name,
      pos: def.pos,
      group: rGroup,
      beam,
      ringOuter: rGroup.getObjectByName("RingOuter") ?? null,
      ringInner: rGroup.getObjectByName("RingInner") ?? null,
      core: rGroup.getObjectByName("CoreCrystal") ?? null,
      progress: 0,
      stabilized: false
    });
  }
  const purifiers = [new THREE4.Vector3(-18, 0, 22), new THREE4.Vector3(20, 0, 20)];
  const padBaseMat = new THREE4.MeshStandardMaterial({ color: 1713716, metalness: 0.7, roughness: 0.35 });
  const padGlowMat = new THREE4.MeshStandardMaterial({
    color: 2549910,
    emissive: 3339675,
    emissiveIntensity: 1.6,
    roughness: 0.2
  });
  for (const p of purifiers) {
    const pad = new THREE4.Mesh(new THREE4.CylinderGeometry(2.3, 2.6, 0.22, 20), padBaseMat);
    pad.position.set(p.x, 0.11, p.z);
    pad.receiveShadow = true;
    group.add(pad);
    const ring = new THREE4.Mesh(new THREE4.RingGeometry(1.75, 2.15, 24), padGlowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.24, p.z);
    group.add(ring);
  }
  const debrisMat = new THREE4.MeshStandardMaterial({
    color: 4541012,
    emissive: 3676428,
    emissiveIntensity: 0.35,
    roughness: 0.72,
    metalness: 0.28
  });
  const debrisGeo = new THREE4.DodecahedronGeometry(0.85, 0);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    const dist = 14 + i % 3 * 11;
    const dx = Math.cos(a) * dist;
    const dz = Math.sin(a) * dist - 4;
    const mesh = new THREE4.Mesh(debrisGeo, debrisMat);
    mesh.position.set(dx, 0.8, dz);
    mesh.scale.set(0.9 + i % 3 * 0.22, 0.8 + i % 2 * 0.3, 0.95);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    debris.push({
      id: 100 + i,
      mesh,
      vel: new THREE4.Vector3(),
      rotVel: new THREE4.Vector3(),
      radius: 0.9,
      mass: 1.2,
      liftedTimer: 0,
      thrownByPlayer: false
    });
  }
  const meteorGeo = new THREE4.DodecahedronGeometry(1.65, 1);
  const meteorMat = new THREE4.MeshStandardMaterial({
    color: 3807250,
    emissive: 16734744,
    emissiveIntensity: 2.6,
    roughness: 0.5
  });
  const warnOuterGeo = new THREE4.RingGeometry(0.92, 1, 32);
  const warnInnerGeo = new THREE4.CircleGeometry(1, 28);
  const warnOuterMat = new THREE4.MeshBasicMaterial({
    color: 16726820,
    transparent: true,
    opacity: 0.85,
    side: THREE4.DoubleSide,
    depthWrite: false
  });
  const warnInnerMat = new THREE4.MeshBasicMaterial({
    color: 16743204,
    transparent: true,
    opacity: 0.26,
    side: THREE4.DoubleSide,
    depthWrite: false
  });
  const shockGeo = new THREE4.RingGeometry(0.75, 1, 32);
  function spawnShockwave(pos, color, maxRadius, duration = 0.55) {
    const mat = new THREE4.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE4.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE4.Mesh(shockGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.08, pos.y + 0.08), pos.z);
    mesh.scale.set(0.5, 0.5, 1);
    group.add(mesh);
    shockwaves.push({ mesh, timer: 0, duration, maxScale: maxRadius });
  }
  function spawnMeteor(target, radius = 5.5) {
    const tPos = target.clone();
    tPos.y = 0;
    const startPos = new THREE4.Vector3(tPos.x + (Math.random() - 0.5) * 18, 48, tPos.z - 16);
    const mesh = new THREE4.Mesh(meteorGeo, meteorMat);
    mesh.position.copy(startPos);
    group.add(mesh);
    const ringMesh = new THREE4.Mesh(warnOuterGeo, warnOuterMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(tPos.x, 0.07, tPos.z);
    ringMesh.scale.set(radius, radius, 1);
    group.add(ringMesh);
    const innerRingMesh = new THREE4.Mesh(warnInnerGeo, warnInnerMat);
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
      duration: 2.15,
      radius,
      impacted: false
    });
  }
  return {
    group,
    obstacles,
    debris,
    relays,
    purifiers,
    meteors,
    shockwaves,
    arenaHalfSize,
    craterCenter,
    spawnMeteor,
    spawnShockwave,
    update(dt, elapsed, timeSlowPos, onMeteorImpact) {
      for (const r of relays) {
        const speed = r.stabilized ? 2.4 : 0.75 + r.progress * 1.4;
        if (r.ringOuter) r.ringOuter.rotation.z += dt * speed;
        if (r.ringInner) r.ringInner.rotation.x -= dt * speed * 1.3;
        if (r.core) r.core.rotation.y += dt * speed;
        const bm = r.beam.material;
        if (r.stabilized) {
          bm.color.setHex(3339675);
          bm.opacity = 0.22 + Math.sin(elapsed * 3) * 0.05;
        } else {
          bm.color.setHex(r.progress > 0 ? 3007231 : 16747051);
          bm.opacity = 0.2 + r.progress * 0.22 + Math.sin(elapsed * 4) * 0.04;
        }
      }
      magmaMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.6) * 0.35;
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        let timeScale = 1;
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
          group.remove(m.mesh);
          group.remove(m.ringMesh);
          group.remove(m.innerRingMesh);
          meteors.splice(i, 1);
          spawnShockwave(m.targetPos, 16734744, m.radius * 1.35, 0.55);
          onMeteorImpact(m.targetPos, m.radius);
        }
      }
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.timer += dt;
        const t = Math.min(1, sw.timer / sw.duration);
        const s = 0.5 + (sw.maxScale - 0.5) * (1 - Math.pow(1 - t, 2));
        sw.mesh.scale.set(s, s, 1);
        sw.mesh.material.opacity = (1 - t) * 0.85;
        if (t >= 1) {
          group.remove(sw.mesh);
          sw.mesh.material.dispose();
          shockwaves.splice(i, 1);
        }
      }
    }
  };
}

// src/entities/player.ts
import * as THREE5 from "three";
var PlayerController = class {
  group;
  model;
  pos = new THREE5.Vector3(0, 0, 22);
  vel = new THREE5.Vector3();
  // Camera orbit angles
  camYaw = 0;
  // 0 looks toward -Z
  camPitch = 0.24;
  facingYaw = Math.PI;
  // model faces -Z initially
  // Vitals
  hp = 100;
  maxHp = 100;
  stamina = 100;
  energy = 100;
  infection = 0;
  // 0..100
  shieldHp = 0;
  shieldTimer = 0;
  surgeTimer = 0;
  invulnTimer = 0;
  grounded = true;
  // Combat state
  attackTimer = 0;
  attackCooldown = 0;
  comboStep = 0;
  walkCycle = 0;
  // Time Echo history ring
  history = [];
  historyAccum = 0;
  // Articulated pivots
  armL;
  armR;
  legL;
  legR;
  torso;
  shieldMesh;
  symAuraMesh;
  slashMesh;
  constructor(assets) {
    this.group = new THREE5.Group();
    this.model = cloneModel(assets.models.player);
    this.group.add(this.model);
    const shadowGeo = new THREE5.PlaneGeometry(1.35, 1.35);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE5.Mesh(shadowGeo, assets.contactShadowMat);
    shadow.position.y = 0.03;
    this.group.add(shadow);
    this.armL = this.model.getObjectByName("ArmL") ?? null;
    this.armR = this.model.getObjectByName("ArmR") ?? null;
    this.legL = this.model.getObjectByName("LegL") ?? null;
    this.legR = this.model.getObjectByName("LegR") ?? null;
    this.torso = this.model.getObjectByName("Torso") ?? null;
    const shieldMat = new THREE5.MeshStandardMaterial({
      color: 3339675,
      emissive: 3007231,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
      side: THREE5.DoubleSide
    });
    this.shieldMesh = new THREE5.Mesh(new THREE5.IcosahedronGeometry(1.45, 1), shieldMat);
    this.shieldMesh.position.y = 1.05;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);
    const auraMat = new THREE5.MeshBasicMaterial({
      color: 16719446,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
      depthWrite: false
    });
    this.symAuraMesh = new THREE5.Mesh(new THREE5.IcosahedronGeometry(1.2, 1), auraMat);
    this.symAuraMesh.position.y = 1.05;
    this.symAuraMesh.visible = false;
    this.group.add(this.symAuraMesh);
    const slashMat = new THREE5.MeshBasicMaterial({
      color: 3007231,
      transparent: true,
      opacity: 0.85,
      side: THREE5.DoubleSide,
      depthWrite: false
    });
    this.slashMesh = new THREE5.Mesh(
      new THREE5.RingGeometry(1.1, 2.35, 20, 1, -Math.PI * 0.45, Math.PI * 0.9),
      slashMat
    );
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 1.12, 0);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);
  }
  getInfectionStage() {
    if (this.infection >= 90) return 4;
    if (this.infection >= 55) return 3;
    if (this.infection >= 25) return 2;
    if (this.infection > 1) return 1;
    return 0;
  }
  applyPathStats(path) {
    this.maxHp = path === "human" ? 125 : 100;
    this.hp = Math.min(this.hp, this.maxHp);
  }
  resetForWorld(spawn, path, fullHeal = true) {
    this.applyPathStats(path);
    this.pos.copy(spawn);
    this.vel.set(0, 0, 0);
    this.camYaw = 0;
    this.camPitch = 0.24;
    this.facingYaw = Math.PI;
    this.grounded = true;
    this.shieldHp = 0;
    this.shieldTimer = 0;
    this.surgeTimer = 0;
    this.invulnTimer = 0.5;
    this.history = [];
    if (fullHeal) {
      this.hp = this.maxHp;
      this.stamina = 100;
      this.energy = 100;
      this.infection = 0;
    }
    this.syncTransform();
  }
  getForwardDirection() {
    return new THREE5.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
  }
  getDamageMultiplier(path) {
    let mult = 1;
    if (path === "symbiote") mult += 0.25;
    if (this.surgeTimer > 0) mult += 0.8;
    const stage = this.getInfectionStage();
    if (stage === 2) mult += 0.12;
    else if (stage === 3) mult += 0.35;
    else if (stage === 4) mult += 0.65;
    return mult;
  }
  takeDamage(amount, infectionGain, path) {
    if (this.invulnTimer > 0) return false;
    let remaining = amount;
    if (this.shieldHp > 0 && this.shieldTimer > 0) {
      const absorbed = Math.min(this.shieldHp, remaining);
      this.shieldHp -= absorbed;
      remaining -= absorbed;
      if (this.shieldHp <= 0) this.shieldTimer = 0;
      if (remaining <= 0) return false;
    } else if (infectionGain > 0) {
      const resist = path === "human" ? 0.65 : 1;
      this.infection = Math.min(100, this.infection + infectionGain * resist);
    }
    this.hp = Math.max(0, this.hp - remaining);
    this.invulnTimer = 0.32;
    return true;
  }
  triggerPrimaryAttack() {
    if (this.attackCooldown > 0) return false;
    this.comboStep = (this.comboStep + 1) % 3;
    this.attackTimer = 0.24;
    this.attackCooldown = this.surgeTimer > 0 ? 0.24 : 0.34;
    this.slashMesh.visible = true;
    const stage = this.getInfectionStage();
    this.slashMesh.material.color.setHex(
      stage >= 3 ? 16723547 : this.surgeTimer > 0 ? 16747051 : 3007231
    );
    return true;
  }
  update(dt, elapsed, input, path, obstacles, architectBlocks, bounds, onFootstep, onJump) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      this.slashMesh.rotation.z = this.facingYaw + Math.PI * 0.5 + (0.24 - this.attackTimer) * 7.5;
      if (this.attackTimer <= 0) this.slashMesh.visible = false;
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.shieldHp = 0;
    }
    this.shieldMesh.visible = this.shieldTimer > 0 && this.shieldHp > 0;
    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
    }
    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    }
    const stage = this.getInfectionStage();
    this.symAuraMesh.visible = stage >= 4;
    if (stage >= 4) {
      this.symAuraMesh.rotation.y -= dt * 2.2;
      this.symAuraMesh.rotation.x += dt * 1.3;
    }
    if (stage === 3) {
      this.hp = Math.max(1, this.hp - 1.2 * dt);
    } else if (stage === 4) {
      this.hp = Math.max(1, this.hp - 2.6 * dt);
    }
    const energyRegen = (path === "fractured" ? 11.5 : 8.5) * (this.surgeTimer > 0 ? 2.4 : 1);
    this.energy = Math.min(100, this.energy + energyRegen * dt);
    const isMoving = Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05;
    const canSprint = input.sprint && isMoving && this.stamina > 4;
    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      const stamRegen = this.surgeTimer > 0 ? 36 : 20;
      this.stamina = Math.min(100, this.stamina + stamRegen * dt);
    }
    const forward = new THREE5.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE5.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const moveDir = new THREE5.Vector3().addScaledVector(forward, -input.moveZ).addScaledVector(right, input.moveX);
    let baseSpeed = canSprint ? 12.2 : 7.6;
    if (this.surgeTimer > 0) baseSpeed *= 1.32;
    if (stage === 3) baseSpeed *= 1.22;
    else if (stage === 4) baseSpeed *= 1.38;
    if (moveDir.lengthSq() > 1e-3) {
      moveDir.normalize();
      this.vel.x = THREE5.MathUtils.lerp(this.vel.x, moveDir.x * baseSpeed, Math.min(1, dt * 12));
      this.vel.z = THREE5.MathUtils.lerp(this.vel.z, moveDir.z * baseSpeed, Math.min(1, dt * 12));
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 13);
      if (this.grounded) {
        this.walkCycle += dt * (canSprint ? 13 : 8.5);
        onFootstep(canSprint);
      }
    } else {
      this.vel.x = THREE5.MathUtils.lerp(this.vel.x, 0, Math.min(1, dt * 11));
      this.vel.z = THREE5.MathUtils.lerp(this.vel.z, 0, Math.min(1, dt * 11));
    }
    if (input.jump && this.grounded) {
      this.vel.y = stage >= 4 ? 12.4 : 10.4;
      this.grounded = false;
      onJump();
    }
    this.vel.y -= 26 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;
    let supportY = 0;
    for (const blk of architectBlocks) {
      if (this.pos.x >= blk.minX - 0.35 && this.pos.x <= blk.maxX + 0.35 && this.pos.z >= blk.minZ - 0.35 && this.pos.z <= blk.maxZ + 0.35 && this.pos.y >= blk.topY - 0.6 && this.vel.y <= 0) {
        supportY = Math.max(supportY, blk.topY);
      }
    }
    if (this.pos.y <= supportY) {
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    const playerRad = 0.55;
    for (const obs of obstacles) {
      if (this.pos.y > obs.height) continue;
      const dx = this.pos.x - obs.x;
      const dz = this.pos.z - obs.z;
      const minDist = obs.radius + playerRad;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        this.pos.x = obs.x + nx * minDist;
        this.pos.z = obs.z + nz * minDist;
      }
    }
    if (bounds.type === "circle") {
      const r = Math.hypot(this.pos.x, this.pos.z);
      if (r > bounds.radius) {
        this.pos.x = this.pos.x / r * bounds.radius;
        this.pos.z = this.pos.z / r * bounds.radius;
      }
    } else {
      this.pos.x = THREE5.MathUtils.clamp(this.pos.x, -bounds.half, bounds.half);
      this.pos.z = THREE5.MathUtils.clamp(this.pos.z, -bounds.half, bounds.half);
    }
    this.historyAccum += dt;
    if (this.historyAccum >= 0.1) {
      this.historyAccum = 0;
      this.history.push({ time: elapsed, pos: this.pos.clone(), hp: this.hp });
      if (this.history.length > 42) this.history.shift();
    }
    const speedRatio = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 10);
    const swing = Math.sin(this.walkCycle) * 0.68 * speedRatio;
    if (this.legL) this.legL.rotation.x = swing;
    if (this.legR) this.legR.rotation.x = -swing;
    if (this.armL) this.armL.rotation.x = -swing * 0.85;
    if (this.armR) {
      if (this.attackTimer > 0) {
        const t = 1 - this.attackTimer / 0.24;
        this.armR.rotation.x = -1.6 + t * 2.5;
        this.armR.rotation.z = this.comboStep === 1 ? 0.55 : -0.35;
      } else {
        this.armR.rotation.x = swing * 0.85;
        this.armR.rotation.z = 0;
      }
    }
    if (this.torso) {
      this.torso.position.y = 1.05 + Math.abs(Math.sin(this.walkCycle)) * 0.05 * speedRatio;
    }
    this.syncTransform();
  }
  syncTransform() {
    this.group.position.copy(this.pos);
    this.model.rotation.y = this.facingYaw;
  }
};

// src/entities/enemies.ts
import * as THREE6 from "three";
var EnemyManager = class {
  group = new THREE6.Group();
  enemies = [];
  pools = [];
  nextId = 1;
  assets;
  poolGeo = new THREE6.CircleGeometry(1, 22);
  telegraphGeo = new THREE6.RingGeometry(0.84, 1, 28);
  constructor(assets) {
    this.assets = assets;
    this.group.name = "EnemyManagerGroup";
  }
  clear() {
    for (const e of this.enemies) {
      this.group.remove(e.group);
      if (e.telegraphRing) this.group.remove(e.telegraphRing);
    }
    this.enemies = [];
    for (const p of this.pools) {
      this.group.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.pools = [];
  }
  spawn(kind, pos) {
    const g = new THREE6.Group();
    const src = kind === "stalker" ? this.assets.models.stalker : kind === "brute" ? this.assets.models.brute : this.assets.models.behemoth;
    const model = cloneModel(src);
    g.add(model);
    const shSize = kind === "behemoth" ? 6.4 : kind === "brute" ? 2.4 : 1.3;
    const shGeo = new THREE6.PlaneGeometry(shSize, shSize);
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE6.Mesh(shGeo, this.assets.contactShadowMat);
    sh.position.y = 0.03;
    g.add(sh);
    g.position.copy(pos);
    this.group.add(g);
    const maxHp = kind === "behemoth" ? 680 : kind === "brute" ? 140 : 62;
    let telegraphRing = null;
    if (kind !== "stalker") {
      const tMat = new THREE6.MeshBasicMaterial({
        color: 16723547,
        transparent: true,
        opacity: 0.72,
        side: THREE6.DoubleSide,
        depthWrite: false
      });
      telegraphRing = new THREE6.Mesh(this.telegraphGeo, tMat);
      telegraphRing.rotation.x = -Math.PI / 2;
      telegraphRing.visible = false;
      this.group.add(telegraphRing);
    }
    const unit = {
      id: this.nextId++,
      kind,
      group: g,
      model,
      pos: pos.clone(),
      vel: new THREE6.Vector3(),
      hp: maxHp,
      maxHp,
      radius: kind === "behemoth" ? 2.8 : kind === "brute" ? 1.2 : 0.72,
      speed: kind === "behemoth" ? 4.3 : kind === "brute" ? 4.8 : 7.6,
      damage: kind === "behemoth" ? 26 : kind === "brute" ? 18 : 11,
      infectionGain: kind === "behemoth" ? 20 : kind === "brute" ? 14 : 11,
      attackCooldown: 1 + Math.random() * 0.8,
      attackWindup: 0,
      liftedTimer: 0,
      hitFlashTimer: 0,
      phase2Triggered: false,
      dead: false,
      armL: model.getObjectByName("ArmL") ?? null,
      armR: model.getObjectByName("ArmR") ?? null,
      legL: model.getObjectByName("LegL") ?? null,
      legR: model.getObjectByName("LegR") ?? null,
      walkPhase: Math.random() * Math.PI * 2,
      telegraphRing
    };
    this.enemies.push(unit);
    return unit;
  }
  spawnCorruptionPool(pos, radius = 3.6, ttl = 7.5) {
    const mat = new THREE6.MeshBasicMaterial({
      color: 10489922,
      transparent: true,
      opacity: 0.52,
      side: THREE6.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE6.Mesh(this.poolGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    mesh.scale.set(radius, radius, 1);
    this.group.add(mesh);
    this.pools.push({ mesh, pos: pos.clone(), radius, ttl });
  }
  damageEnemy(unit, amount, knockbackDir, knockbackForce = 0) {
    if (unit.dead) return false;
    unit.hp = Math.max(0, unit.hp - amount);
    unit.hitFlashTimer = 0.14;
    if (knockbackDir && knockbackForce > 0) {
      const resist = unit.kind === "behemoth" ? 0.15 : unit.kind === "brute" ? 0.45 : 1;
      unit.vel.addScaledVector(knockbackDir, knockbackForce * resist);
    }
    if (unit.hp <= 0) {
      unit.dead = true;
      this.group.remove(unit.group);
      if (unit.telegraphRing) this.group.remove(unit.telegraphRing);
      return true;
    }
    return false;
  }
  getBoss() {
    return this.enemies.find((e) => e.kind === "behemoth" && !e.dead) ?? null;
  }
  update(dt, playerPos, timeSlowPos, obstacles, arenaHalf, callbacks) {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.ttl -= dt;
      const dist = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
      if (dist < p.radius && playerPos.y < 1) {
        callbacks.onPlayerHit(7 * dt, 16 * dt, false);
      }
      if (p.ttl <= 0) {
        this.group.remove(p.mesh);
        p.mesh.material.dispose();
        this.pools.splice(i, 1);
      } else if (p.ttl < 1.2) {
        p.mesh.material.opacity = p.ttl / 1.2 * 0.52;
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        continue;
      }
      let timeScale = 1;
      if (timeSlowPos && e.pos.distanceTo(timeSlowPos) < 15) {
        timeScale = 0.25;
      }
      const edt = dt * timeScale;
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const s = 1 + e.hitFlashTimer / 0.14 * 0.08;
        e.model.scale.set(s, s, s);
      } else {
        e.model.scale.set(1, 1, 1);
      }
      if (e.liftedTimer > 0) {
        e.liftedTimer -= dt;
        const targetY = e.kind === "behemoth" ? 1.8 : 4.2;
        e.pos.y = THREE6.MathUtils.lerp(e.pos.y, targetY, Math.min(1, dt * 5));
        e.model.rotation.x = Math.sin(e.liftedTimer * 7) * 0.25;
        if (e.liftedTimer <= 0) {
          e.vel.y = -20;
          e.model.rotation.x = 0;
        }
        e.group.position.copy(e.pos);
        continue;
      }
      if (e.pos.y > 0 || e.vel.y !== 0) {
        e.vel.y -= 28 * dt;
        e.pos.y += e.vel.y * dt;
        if (e.pos.y <= 0) {
          if (e.vel.y < -12) {
            this.damageEnemy(e, e.kind === "behemoth" ? 45 : 32);
            if (e.dead) continue;
          }
          e.pos.y = 0;
          e.vel.y = 0;
        }
      }
      if (e.kind === "behemoth" && !e.phase2Triggered && e.hp < e.maxHp * 0.5) {
        e.phase2Triggered = true;
        e.speed = 5.4;
        callbacks.onBossPhase2(e.pos.clone());
      }
      const toPlayer = new THREE6.Vector3(playerPos.x - e.pos.x, 0, playerPos.z - e.pos.z);
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE6.Vector3(0, 0, 1);
      const targetYaw = Math.atan2(dir.x, dir.z);
      let yawDiff = targetYaw - e.model.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      e.model.rotation.y += yawDiff * Math.min(1, edt * 7);
      e.attackCooldown = Math.max(0, e.attackCooldown - edt);
      const attackRange = e.kind === "behemoth" ? 8.5 : e.kind === "brute" ? 3.8 : 2.3;
      if (e.attackWindup > 0) {
        e.attackWindup -= edt;
        if (e.telegraphRing) {
          e.telegraphRing.visible = true;
          const slamRadius = e.kind === "behemoth" ? 11.5 : 5;
          e.telegraphRing.position.set(e.pos.x, 0.08, e.pos.z);
          e.telegraphRing.scale.set(slamRadius, slamRadius, 1);
        }
        if (e.armL) e.armL.rotation.x = -2.1;
        if (e.armR) e.armR.rotation.x = -2.1;
        if (e.attackWindup <= 0) {
          if (e.telegraphRing) e.telegraphRing.visible = false;
          if (e.kind === "behemoth") {
            const slamRad = 11.5;
            callbacks.onBossSlam(e.pos.clone(), slamRad);
            const poolPos = e.pos.clone().addScaledVector(dir, Math.min(dist, 9));
            this.spawnCorruptionPool(poolPos, 3.6, 7.5);
            if (dist < slamRad && playerPos.y < 1.8) {
              callbacks.onPlayerHit(e.damage, e.infectionGain, true);
            }
            e.attackCooldown = e.phase2Triggered ? 2.2 : 3;
          } else if (e.kind === "brute") {
            callbacks.onBossSlam(e.pos.clone(), 5);
            if (dist < 5 && playerPos.y < 1.4) {
              callbacks.onPlayerHit(e.damage, e.infectionGain, true);
            }
            e.attackCooldown = 2.2;
          }
        }
      } else {
        if (e.telegraphRing) e.telegraphRing.visible = false;
        if (dist > attackRange * 0.85) {
          e.pos.x += dir.x * e.speed * edt;
          e.pos.z += dir.z * e.speed * edt;
          e.walkPhase += edt * (e.kind === "stalker" ? 12 : 6.5);
          const sw = Math.sin(e.walkPhase) * 0.55;
          if (e.legL) e.legL.rotation.x = sw;
          if (e.legR) e.legR.rotation.x = -sw;
          if (e.armL) e.armL.rotation.x = -sw * 0.7;
          if (e.armR) e.armR.rotation.x = sw * 0.7;
        }
        if (dist <= attackRange && e.attackCooldown <= 0) {
          if (e.kind === "stalker") {
            callbacks.onPlayerHit(e.damage, e.infectionGain, false);
            callbacks.onEnemyRoar(false);
            e.attackCooldown = 1.25;
            if (e.armR) e.armR.rotation.x = -1.6;
          } else {
            e.attackWindup = e.kind === "behemoth" ? 0.95 : 0.7;
            callbacks.onEnemyRoar(e.kind === "behemoth");
          }
        }
      }
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      e.vel.x *= Math.max(0, 1 - dt * 5.5);
      e.vel.z *= Math.max(0, 1 - dt * 5.5);
      for (const obs of obstacles) {
        const dx = e.pos.x - obs.x;
        const dz = e.pos.z - obs.z;
        const minD = obs.radius + e.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          e.pos.x = obs.x + dx / d * minD;
          e.pos.z = obs.z + dz / d * minD;
        }
      }
      e.pos.x = THREE6.MathUtils.clamp(e.pos.x, -arenaHalf, arenaHalf);
      e.pos.z = THREE6.MathUtils.clamp(e.pos.z, -arenaHalf, arenaHalf);
      e.group.position.copy(e.pos);
    }
  }
};

// src/abilities/fractureAbilities.ts
import * as THREE7 from "three";
var FractureAbilitySystem = class {
  group = new THREE7.Group();
  cooldowns = new Array(8).fill(0);
  architectBlocks = [];
  activePortal = null;
  activeTimeDome = null;
  gravityVfx = [];
  constructor() {
    this.group.name = "FractureAbilitiesGroup";
  }
  clearWorldEffects() {
    for (const b of this.architectBlocks) {
      this.group.remove(b.mesh);
    }
    this.architectBlocks = [];
    if (this.activePortal) {
      this.group.remove(this.activePortal.entryMesh);
      this.group.remove(this.activePortal.exitMesh);
      this.activePortal = null;
    }
    if (this.activeTimeDome) {
      this.group.remove(this.activeTimeDome.mesh);
      this.activeTimeDome = null;
    }
    for (const gv of this.gravityVfx) {
      this.group.remove(gv.mesh);
    }
    this.gravityVfx = [];
    this.cooldowns.fill(0);
  }
  getTimeSlowPos() {
    return this.activeTimeDome ? this.activeTimeDome.pos : null;
  }
  cast(slot, player, path, debris, enemies, callbacks) {
    const idx = slot - 1;
    if (idx < 0 || idx >= ABILITIES.length) return false;
    const cfg = ABILITIES[idx];
    if (this.cooldowns[idx] > 0) return false;
    if (player.energy < cfg.energyCost) return false;
    player.energy -= cfg.energyCost;
    const cdMult = (path === "fractured" ? 0.8 : 1) * (player.surgeTimer > 0 ? 0.55 : 1);
    this.cooldowns[idx] = cfg.cooldown * cdMult;
    callbacks.onSound(slot);
    const fwd = player.getForwardDirection();
    const dmgMult = player.getDamageMultiplier(path);
    switch (slot) {
      case 1: {
        const fieldCenter = player.pos.clone().addScaledVector(fwd, 5.5);
        const radius = 11.5;
        for (const d of debris) {
          if (d.mesh.position.distanceTo(fieldCenter) < radius) {
            d.liftedTimer = 2.6;
            d.vel.y = 6.5;
            d.rotVel.set(2.5, 3.2, 1.8);
            d.thrownByPlayer = true;
          }
        }
        if (enemies) {
          for (const e of enemies.enemies) {
            if (!e.dead && e.pos.distanceTo(fieldCenter) < radius) {
              e.liftedTimer = e.kind === "behemoth" ? 1.5 : 2.6;
              const killed = enemies.damageEnemy(e, 22 * dmgMult);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        const gMat = new THREE7.MeshBasicMaterial({
          color: 10185727,
          transparent: true,
          opacity: 0.24,
          wireframe: true,
          depthWrite: false
        });
        const gMesh = new THREE7.Mesh(new THREE7.SphereGeometry(radius * 0.55, 16, 12), gMat);
        gMesh.position.set(fieldCenter.x, 2.5, fieldCenter.z);
        this.group.add(gMesh);
        this.gravityVfx.push({ mesh: gMesh, ttl: 2.6 });
        callbacks.onShockwave(fieldCenter, 10185727, radius);
        break;
      }
      case 2: {
        if (this.activePortal) {
          this.group.remove(this.activePortal.entryMesh);
          this.group.remove(this.activePortal.exitMesh);
        }
        const entryPos = player.pos.clone().addScaledVector(fwd, 2.4);
        entryPos.y = 0;
        const exitPos = player.pos.clone().addScaledVector(fwd, 17.5);
        exitPos.y = 0;
        const pGeo = new THREE7.TorusGeometry(1.35, 0.14, 10, 24);
        const entryMat = new THREE7.MeshStandardMaterial({
          color: 3007231,
          emissive: 3007231,
          emissiveIntensity: 2.6
        });
        const exitMat = new THREE7.MeshStandardMaterial({
          color: 16747051,
          emissive: 16747051,
          emissiveIntensity: 2.6
        });
        const entryMesh = new THREE7.Mesh(pGeo, entryMat);
        entryMesh.position.set(entryPos.x, 1.55, entryPos.z);
        entryMesh.rotation.y = player.camYaw;
        const exitMesh = new THREE7.Mesh(pGeo, exitMat);
        exitMesh.position.set(exitPos.x, 1.55, exitPos.z);
        exitMesh.rotation.y = player.camYaw;
        this.group.add(entryMesh, exitMesh);
        this.activePortal = {
          entryPos,
          exitPos,
          entryMesh,
          exitMesh,
          ttl: 11,
          teleportCooldown: 0.2
        };
        callbacks.onShockwave(entryPos, 3007231, 4.2);
        callbacks.onShockwave(exitPos, 16747051, 4.2);
        break;
      }
      case 3: {
        const radius = 12.5;
        for (const d of debris) {
          const delta = d.mesh.position.clone().sub(player.pos);
          const dist = delta.length();
          if (dist < radius && dist > 0.05) {
            delta.normalize();
            const boost = d.liftedTimer > 0 ? 34 : 22;
            d.liftedTimer = 0;
            d.vel.set(delta.x * boost, 7.5, delta.z * boost);
            d.rotVel.set(5, 6, 4);
            d.thrownByPlayer = true;
          }
        }
        if (enemies) {
          for (const e of enemies.enemies) {
            if (e.dead) continue;
            const delta = e.pos.clone().sub(player.pos);
            delta.y = 0;
            const dist = delta.length();
            if (dist < radius) {
              const dir = dist > 0.05 ? delta.normalize() : fwd;
              const comboDmg = e.liftedTimer > 0 ? 55 : 34;
              const killed = enemies.damageEnemy(e, comboDmg * dmgMult, dir, 18);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        callbacks.onShockwave(player.pos, 3007231, radius);
        callbacks.onCameraShake(0.35);
        break;
      }
      case 4: {
        if (this.activeTimeDome) {
          this.group.remove(this.activeTimeDome.mesh);
        }
        const domePos = player.pos.clone();
        const domeMat = new THREE7.MeshBasicMaterial({
          color: 16765516,
          transparent: true,
          opacity: 0.16,
          wireframe: true,
          depthWrite: false
        });
        const domeMesh = new THREE7.Mesh(new THREE7.SphereGeometry(14, 18, 12), domeMat);
        domeMesh.position.copy(domePos);
        this.group.add(domeMesh);
        this.activeTimeDome = { pos: domePos, mesh: domeMesh, ttl: 4.8 };
        if (player.history.length > 0) {
          const idxBack = Math.max(0, player.history.length - 24);
          const sample = player.history[idxBack];
          player.pos.copy(sample.pos);
          player.hp = Math.min(player.maxHp, Math.max(player.hp, sample.hp));
          player.syncTransform();
        }
        callbacks.onShockwave(player.pos, 16765516, 12);
        break;
      }
      case 5: {
        const startPos = player.pos.clone();
        const dashDist = 11;
        const target = player.pos.clone().addScaledVector(fwd, dashDist);
        player.pos.x = target.x;
        player.pos.z = target.z;
        player.invulnTimer = Math.max(player.invulnTimer, 0.55);
        player.syncTransform();
        if (enemies) {
          for (const e of enemies.enemies) {
            if (e.dead) continue;
            const mid = startPos.clone().lerp(player.pos, 0.5);
            if (e.pos.distanceTo(mid) < 6.2) {
              const killed = enemies.damageEnemy(e, 26 * dmgMult, fwd, 9);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        callbacks.onShockwave(startPos, 5437439, 3.2);
        callbacks.onShockwave(player.pos, 5437439, 4.4);
        break;
      }
      case 6: {
        player.shieldHp = 85;
        player.shieldTimer = 6.5;
        callbacks.onShockwave(player.pos, 3339675, 4.5);
        break;
      }
      case 7: {
        const pPos = player.pos.clone().addScaledVector(fwd, 4.2);
        const py = Math.max(1.2, player.pos.y + 1.2);
        const w = 4.4;
        const h = 0.55;
        const d = 4.4;
        const mat = new THREE7.MeshStandardMaterial({
          color: 3778815,
          emissive: 3007231,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.2,
          metalness: 0.4
        });
        const mesh = new THREE7.Mesh(new THREE7.BoxGeometry(w, h, d), mat);
        mesh.position.set(pPos.x, py, pPos.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.architectBlocks.push({
          mesh,
          minX: pPos.x - w * 0.5,
          maxX: pPos.x + w * 0.5,
          minZ: pPos.z - d * 0.5,
          maxZ: pPos.z + d * 0.5,
          topY: py + h * 0.5,
          ttl: 14
        });
        if (this.architectBlocks.length > 4) {
          const old = this.architectBlocks.shift();
          this.group.remove(old.mesh);
        }
        callbacks.onShockwave(new THREE7.Vector3(pPos.x, py, pPos.z), 6535423, 4.5);
        break;
      }
      case 8: {
        player.surgeTimer = 8;
        player.stamina = 100;
        callbacks.onShockwave(player.pos, 16747051, 9.5);
        callbacks.onCameraShake(0.42);
        break;
      }
    }
    return true;
  }
  update(dt, player, debris, enemies, onEnemyKilled, onPortalTeleport) {
    for (let i = 0; i < this.cooldowns.length; i++) {
      if (this.cooldowns[i] > 0) {
        this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
      }
    }
    for (let i = this.architectBlocks.length - 1; i >= 0; i--) {
      const b = this.architectBlocks[i];
      b.ttl -= dt;
      if (b.ttl <= 0) {
        this.group.remove(b.mesh);
        b.mesh.material.dispose();
        this.architectBlocks.splice(i, 1);
      } else if (b.ttl < 2) {
        b.mesh.material.opacity = b.ttl / 2 * 0.72;
      }
    }
    if (this.activePortal) {
      const p = this.activePortal;
      p.ttl -= dt;
      p.teleportCooldown = Math.max(0, p.teleportCooldown - dt);
      p.entryMesh.rotation.z += dt * 3.2;
      p.exitMesh.rotation.z -= dt * 3.2;
      if (p.teleportCooldown <= 0) {
        const dEntry = Math.hypot(player.pos.x - p.entryPos.x, player.pos.z - p.entryPos.z);
        const dExit = Math.hypot(player.pos.x - p.exitPos.x, player.pos.z - p.exitPos.z);
        if (dEntry < 1.65) {
          player.pos.x = p.exitPos.x;
          player.pos.z = p.exitPos.z;
          player.syncTransform();
          p.teleportCooldown = 1.1;
          onPortalTeleport();
        } else if (dExit < 1.65) {
          player.pos.x = p.entryPos.x;
          player.pos.z = p.entryPos.z;
          player.syncTransform();
          p.teleportCooldown = 1.1;
          onPortalTeleport();
        }
      }
      for (const d of debris) {
        if (d.vel.lengthSq() > 4) {
          const dEntry = Math.hypot(d.mesh.position.x - p.entryPos.x, d.mesh.position.z - p.entryPos.z);
          if (dEntry < 2) {
            d.mesh.position.set(p.exitPos.x, Math.max(1.2, d.mesh.position.y), p.exitPos.z);
            d.thrownByPlayer = true;
          }
        }
      }
      if (p.ttl <= 0) {
        this.group.remove(p.entryMesh);
        this.group.remove(p.exitMesh);
        this.activePortal = null;
      }
    }
    if (this.activeTimeDome) {
      this.activeTimeDome.ttl -= dt;
      this.activeTimeDome.mesh.rotation.y += dt * 0.65;
      if (this.activeTimeDome.ttl <= 0) {
        this.group.remove(this.activeTimeDome.mesh);
        this.activeTimeDome.mesh.material.dispose();
        this.activeTimeDome = null;
      }
    }
    for (let i = this.gravityVfx.length - 1; i >= 0; i--) {
      const gv = this.gravityVfx[i];
      gv.ttl -= dt;
      gv.mesh.rotation.y += dt * 1.4;
      gv.mesh.rotation.x -= dt * 0.9;
      if (gv.ttl <= 0) {
        this.group.remove(gv.mesh);
        gv.mesh.material.dispose();
        this.gravityVfx.splice(i, 1);
      }
    }
    for (const d of debris) {
      if (d.liftedTimer > 0) {
        d.liftedTimer -= dt;
        d.mesh.position.y = THREE7.MathUtils.lerp(d.mesh.position.y, 4.4, Math.min(1, dt * 4));
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        if (d.liftedTimer <= 0) {
          d.vel.y = -18;
        }
        continue;
      }
      d.vel.y -= 24 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      if (d.mesh.position.y < d.radius) {
        d.mesh.position.y = d.radius;
        if (Math.abs(d.vel.y) > 3.5) {
          d.vel.y = -d.vel.y * 0.32;
        } else {
          d.vel.y = 0;
        }
        d.vel.x *= Math.max(0, 1 - dt * 4.5);
        d.vel.z *= Math.max(0, 1 - dt * 4.5);
        d.rotVel.multiplyScalar(Math.max(0, 1 - dt * 4.5));
        if (d.vel.lengthSq() < 1.5) d.thrownByPlayer = false;
      }
      if (enemies && d.thrownByPlayer && d.vel.lengthSq() > 16) {
        for (const e of enemies.enemies) {
          if (e.dead) continue;
          const dist = Math.hypot(d.mesh.position.x - e.pos.x, d.mesh.position.z - e.pos.z);
          if (dist < e.radius + d.radius + 0.5 && d.mesh.position.y < (e.kind === "behemoth" ? 7 : 3)) {
            const killed = enemies.damageEnemy(e, e.kind === "behemoth" ? 68 : 48, d.vel.clone().normalize(), 12);
            d.vel.multiplyScalar(-0.35);
            d.thrownByPlayer = false;
            if (killed) onEnemyKilled(e.kind, e.pos);
            break;
          }
        }
      }
    }
  }
};

// src/ui/hud.ts
var HudManager = class {
  loadingGate = document.getElementById("loading-gate");
  mainMenu = document.getElementById("main-menu");
  hud = document.getElementById("hud");
  modalBackdrop = document.getElementById("modal-backdrop");
  modalContent = document.getElementById("modal-content");
  dialogueBox = document.getElementById("dialogue-box");
  infVignette = document.getElementById("infection-vignette");
  damageFlash = document.getElementById("damage-flash");
  surgeVignette = document.getElementById("surge-vignette");
  crosshair = document.getElementById("crosshair");
  alertBanner = document.getElementById("alert-banner");
  interactPrompt = document.getElementById("interact-prompt");
  relayWrap = document.getElementById("relay-progress-wrap");
  relayFill = document.getElementById("relay-fill");
  bossBarWrap = document.getElementById("boss-bar-wrap");
  bossBarFill = document.getElementById("boss-bar-fill");
  bossHpText = document.getElementById("boss-hp-text");
  hpFill = document.getElementById("hp-fill");
  hpVal = document.getElementById("hp-val");
  stamFill = document.getElementById("stam-fill");
  stamVal = document.getElementById("stam-val");
  energyFill = document.getElementById("energy-fill");
  energyVal = document.getElementById("energy-val");
  infFill = document.getElementById("inf-fill");
  infVal = document.getElementById("inf-val");
  infStageLabel = document.getElementById("inf-stage-label");
  worldLabel = document.getElementById("hud-world-label");
  objTitle = document.getElementById("hud-obj-title");
  objSub = document.getElementById("hud-obj-sub");
  compassHeading = document.getElementById("compass-heading");
  compassTarget = document.getElementById("compass-target");
  waveTag = document.getElementById("hud-wave-tag");
  scoreEl = document.getElementById("hud-score");
  levelEl = document.getElementById("hud-level");
  muteBtn = document.getElementById("hud-btn-mute");
  abilitySlots = [];
  abilityCdMasks = [];
  dialogueIndex = 0;
  alertTimer = 0;
  cb;
  constructor(cb) {
    this.cb = cb;
    this.buildAbilityBar();
    this.bindStaticButtons();
    this.adaptCopyForPointer();
  }
  adaptCopyForPointer() {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse) {
      const tip = document.getElementById("menu-controls-tip");
      if (tip) {
        tip.textContent = "Virtual Pad Move \u2022 Drag Look \u2022 Tap Ability Slots \u2022 Tap Interact Prompt";
      }
      const hint = document.getElementById("hud-controls-hint");
      if (hint) hint.classList.add("hidden");
    }
  }
  buildAbilityBar() {
    const bar = document.getElementById("abilities-bar");
    bar.innerHTML = "";
    this.abilitySlots = [];
    this.abilityCdMasks = [];
    for (const ab of ABILITIES) {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "ability-slot";
      slot.title = `${ab.name} (${ab.energyCost} Energy): ${ab.description}`;
      slot.innerHTML = `
        <span class="ab-key">${ab.keyLabel}</span>
        <span class="ab-icon" style="color:${ab.color}">${ab.icon}</span>
        <span class="ab-name">${ab.shortName}</span>
        <span class="ab-cd-mask hidden"></span>
      `;
      slot.addEventListener("click", (e) => {
        e.stopPropagation();
        this.cb.onCastAbility(ab.id);
      });
      bar.appendChild(slot);
      this.abilitySlots.push(slot);
      this.abilityCdMasks.push(slot.querySelector(".ab-cd-mask"));
    }
  }
  bindStaticButtons() {
    document.getElementById("btn-play").addEventListener("click", () => {
      this.cb.onUiClick();
      this.cb.onPlayHaven();
    });
    document.getElementById("btn-quick-impact").addEventListener("click", () => {
      this.cb.onUiClick();
      this.cb.onDeployImpact();
    });
    document.getElementById("btn-story").addEventListener("click", () => {
      this.cb.onUiClick();
      this.openStoryModal();
    });
    document.getElementById("btn-worlds").addEventListener("click", () => {
      this.cb.onUiClick();
      this.openWorldsModal();
    });
    document.getElementById("btn-character").addEventListener("click", () => {
      this.cb.onUiClick();
      this.openCharacterModal(this.lastSave);
    });
    document.getElementById("btn-settings").addEventListener("click", () => {
      this.cb.onUiClick();
      this.openSettingsModal(this.lastSave.settings);
    });
    this.muteBtn.addEventListener("click", () => {
      const muted = this.cb.onToggleMute();
      this.muteBtn.textContent = muted ? "SFX: OFF" : "SFX: ON";
    });
    document.getElementById("hud-btn-pause").addEventListener("click", () => {
      this.cb.onUiClick();
      this.cb.onPause();
    });
    this.interactPrompt.addEventListener("click", () => {
      this.cb.onInteractClick();
    });
    document.getElementById("dlg-next").addEventListener("click", () => {
      this.cb.onUiClick();
      this.advanceDialogue();
    });
    document.getElementById("dlg-deploy").addEventListener("click", () => {
      this.cb.onUiClick();
      this.closeDialogue();
      this.cb.onDeployImpact();
    });
    document.getElementById("dlg-close").addEventListener("click", () => {
      this.cb.onUiClick();
      this.closeDialogue();
    });
  }
  lastSave;
  setSaveData(save) {
    this.lastSave = save;
    const ml = document.getElementById("menu-level");
    if (ml) ml.textContent = String(save.level);
    const mh = document.getElementById("menu-highscore");
    if (mh) mh.textContent = String(save.highScore);
    this.levelEl.textContent = String(save.level);
    this.muteBtn.textContent = save.settings.muted ? "SFX: OFF" : "SFX: ON";
  }
  setReady() {
    this.loadingGate.setAttribute("data-gate", "ready");
    this.loadingGate.classList.add("hidden");
  }
  menuVisible = false;
  showMainMenu() {
    this.menuVisible = true;
    this.modalBackdrop.classList.add("hidden");
    this.closeDialogue();
    this.hud.classList.add("hidden");
    this.crosshair.classList.add("hidden");
    this.mainMenu.classList.remove("hidden");
  }
  showGameplayHud() {
    this.menuVisible = false;
    this.modalBackdrop.classList.add("hidden");
    this.mainMenu.classList.add("hidden");
    this.hud.classList.remove("hidden");
    this.crosshair.classList.remove("hidden");
  }
  isModalOpen() {
    return !this.modalBackdrop.classList.contains("hidden");
  }
  isDialogueOpen() {
    return !this.dialogueBox.classList.contains("hidden");
  }
  closeModal() {
    this.modalBackdrop.classList.add("hidden");
    if (this.menuVisible) {
      this.mainMenu.classList.remove("hidden");
    }
  }
  showModal() {
    if (this.menuVisible) {
      this.mainMenu.classList.add("hidden");
    }
    this.modalBackdrop.classList.remove("hidden");
  }
  openDialogue() {
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove("hidden");
    this.renderDialogueLine();
  }
  renderDialogueLine() {
    const textEl = document.getElementById("dlg-text");
    const nextBtn = document.getElementById("dlg-next");
    const deployBtn = document.getElementById("dlg-deploy");
    textEl.textContent = COMMANDER_DIALOGUE[this.dialogueIndex];
    const isLast = this.dialogueIndex >= COMMANDER_DIALOGUE.length - 1;
    nextBtn.classList.toggle("hidden", isLast);
    deployBtn.classList.toggle("hidden", !isLast);
  }
  advanceDialogue() {
    if (this.dialogueIndex < COMMANDER_DIALOGUE.length - 1) {
      this.dialogueIndex++;
      this.renderDialogueLine();
    } else {
      this.closeDialogue();
    }
  }
  closeDialogue() {
    this.dialogueBox.classList.add("hidden");
  }
  flashDamage() {
    this.damageFlash.style.opacity = "1";
    setTimeout(() => {
      this.damageFlash.style.opacity = "0";
    }, 150);
  }
  showAlert(message, duration = 3) {
    this.alertBanner.textContent = message;
    this.alertBanner.classList.remove("hidden");
    this.alertTimer = duration;
  }
  openStoryModal() {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">THE AFTERZERO CHRONICLES</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="background: rgba(255,138,43,0.12); border: 1px solid var(--border-amber); padding: 14px;">
        <div style="font-size: 12px; letter-spacing: 0.16em; color: var(--amber);">ACTIVE MISSION // WORLD 1: IMPACT</div>
        <h3 style="margin: 6px 0 8px; font-size: 20px;">CHAPTER 1: THE FALLING WORLD</h3>
        <p style="margin: 0 0 12px; font-size: 14px; color: var(--muted); line-height: 1.5;">
          Orbital debris and Symbiote spores have torn open World 1: IMPACT. Deploy from The Last Haven, stabilize the three Fracture Relays across the ruined megacity while surviving dynamic meteor showers, and eliminate the Colossal Symbiote Behemoth emerging from the central crater.
        </p>
        <button id="m-launch-ch1" class="btn btn-amber" type="button"><span>LAUNCH CHAPTER 1: IMPACT</span><span>&#9889;</span></button>
      </div>
      <div style="display:grid; gap:8px;">
        ${STORY_CHAPTERS.map(
      (c) => `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:rgba(16,24,38,0.8); border:1px solid rgba(255,255,255,0.1);">
            <span style="font-size:14px; font-weight:700;">${c.title}</span>
            <span class="world-tag ${c.status === "ACTIVE MISSION" ? "tag-live" : "tag-soon"}">${c.status}</span>
          </div>`
    ).join("")}
      </div>
    `;
    this.showModal();
    document.getElementById("m-close").addEventListener("click", () => this.closeModal());
    document.getElementById("m-launch-ch1").addEventListener("click", () => {
      this.closeModal();
      this.cb.onDeployImpact();
    });
  }
  openWorldsModal() {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">FRACTURE DIMENSIONS</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div class="world-grid">
        ${WORLDS.map(
      (w) => `
          <div class="world-card ${w.status !== "upcoming" ? "playable" : ""}">
            <div class="world-card-top">
              <span class="world-name" style="color:${w.accent}">${w.name}</span>
              <span class="world-tag ${w.status !== "upcoming" ? "tag-live" : "tag-soon"}">
                ${w.status === "hub" ? "HUB" : w.status === "playable" ? "PLAYABLE" : "UPCOMING"}
              </span>
            </div>
            <div style="font-size:12px; color:#d8e6f8;">${w.subtitle} &bull; ${w.catastrophe}</div>
            <p class="world-desc">${w.description}</p>
            ${w.id === "haven" ? `<button class="btn btn-small btn-primary w-go" data-world="haven" type="button">ENTER HUB</button>` : w.id === "impact" ? `<button class="btn btn-small btn-amber w-go" data-world="impact" type="button">DEPLOY</button>` : `<button class="btn btn-small" disabled style="opacity:0.45; cursor:not-allowed;" type="button">LOCKED DIMENSION</button>`}
          </div>`
    ).join("")}
      </div>
    `;
    this.showModal();
    document.getElementById("m-close").addEventListener("click", () => this.closeModal());
    this.modalContent.querySelectorAll(".w-go").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.world;
        this.closeModal();
        if (wid === "haven") this.cb.onPlayHaven();
        else if (wid === "impact") this.cb.onDeployImpact();
      });
    });
  }
  openCharacterModal(save) {
    const xpNext = save.level * 500;
    const xpPct = Math.min(100, Math.round(save.xp / xpNext * 100));
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">VANGUARD PROGRESSION</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:14px; justify-content:space-between; background:rgba(14,22,36,0.85); padding:14px; border:1px solid rgba(255,255,255,0.12);">
        <div>
          <div style="font-size:12px; color:var(--cyan); letter-spacing:0.12em;">LEVEL ${save.level} VANGUARD</div>
          <div style="font-size:14px; color:var(--muted); margin-top:4px;">XP: ${save.xp} / ${xpNext} (${xpPct}%)</div>
        </div>
        <div style="font-size:13px; color:var(--muted);">
          Relays Stabilized: <b style="color:var(--text)">${save.relaysStabilizedTotal}</b> &bull;
          Behemoths Defeated: <b style="color:var(--text)">${save.bossesDefeated}</b> &bull;
          Best Score: <b style="color:var(--amber)">${save.highScore}</b>
        </div>
      </div>
      <div style="font-size:13px; letter-spacing:0.12em; color:var(--cyan);">SELECT EVOLUTION PATH</div>
      <div class="path-grid">
        ${["human", "fractured", "symbiote"].map((key) => {
      const p = EVOLUTION_PATHS[key];
      return `
            <div class="path-card ${save.evolutionPath === key ? "active" : ""}" data-path="${key}">
              <div style="font-weight:700; color:${p.color}; font-size:15px;">${p.name}</div>
              <div style="font-size:12px; color:var(--text);">${p.title}</div>
              <div style="font-size:12px; color:var(--muted); margin-top:4px;">${p.bonus}</div>
            </div>`;
    }).join("")}
      </div>
    `;
    this.showModal();
    document.getElementById("m-close").addEventListener("click", () => this.closeModal());
    this.modalContent.querySelectorAll(".path-card").forEach((card) => {
      card.addEventListener("click", () => {
        const p = card.dataset.path;
        this.cb.onSelectPath(p);
        this.openCharacterModal({ ...this.lastSave, evolutionPath: p });
      });
    });
  }
  openSettingsModal(settings) {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">SYSTEM SETTINGS</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div class="setting-row">
        <span>Music Volume</span>
        <input id="s-bgm" type="range" min="0" max="1" step="0.05" value="${settings.bgmVolume}" />
      </div>
      <div class="setting-row">
        <span>SFX Volume</span>
        <input id="s-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" />
      </div>
      <div class="setting-row">
        <span>Mouse Sensitivity</span>
        <input id="s-sens" type="range" min="0.4" max="2.2" step="0.1" value="${settings.mouseSensitivity}" />
      </div>
      <div class="setting-row">
        <span>Camera FOV (${settings.fov}\xB0)</span>
        <input id="s-fov" type="range" min="52" max="82" step="2" value="${settings.fov}" />
      </div>
      <div class="setting-row">
        <span>Bloom Post-Processing</span>
        <button id="s-bloom" class="btn btn-small" type="button">${settings.bloomEnabled ? "ENABLED" : "OFF"}</button>
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:8px;">
        <button id="s-reset" class="btn btn-small" style="border-color:var(--crimson); color:#ff7a99;" type="button">RESET SAVE DATA</button>
        <button id="s-done" class="btn btn-small btn-primary" type="button">SAVE &amp; CLOSE</button>
      </div>
    `;
    this.showModal();
    document.getElementById("m-close").addEventListener("click", () => this.closeModal());
    document.getElementById("s-done").addEventListener("click", () => this.closeModal());
    document.getElementById("s-bgm").addEventListener("input", (e) => {
      this.cb.onUpdateSettings({ bgmVolume: Number(e.target.value) });
    });
    document.getElementById("s-sfx").addEventListener("input", (e) => {
      this.cb.onUpdateSettings({ sfxVolume: Number(e.target.value) });
    });
    document.getElementById("s-sens").addEventListener("input", (e) => {
      this.cb.onUpdateSettings({ mouseSensitivity: Number(e.target.value) });
    });
    document.getElementById("s-fov").addEventListener("input", (e) => {
      this.cb.onUpdateSettings({ fov: Number(e.target.value) });
    });
    document.getElementById("s-bloom").addEventListener("click", (e) => {
      const next = !this.lastSave.settings.bloomEnabled;
      this.cb.onUpdateSettings({ bloomEnabled: next });
      e.target.textContent = next ? "ENABLED" : "OFF";
    });
    document.getElementById("s-reset").addEventListener("click", () => {
      this.cb.onResetSave();
      this.closeModal();
    });
  }
  openPauseModal(world) {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">PAUSED \u2014 ${world === "haven" ? "THE LAST HAVEN" : "WORLD 1: IMPACT"}</h2>
      </div>
      <div style="display:grid; gap:10px; max-width:340px; margin:0 auto; width:100%;">
        <button id="p-resume" class="btn btn-primary" type="button"><span>RESUME</span><span>&#9654;</span></button>
        ${world === "haven" ? `<button id="p-deploy" class="btn btn-amber" type="button"><span>DEPLOY TO IMPACT</span><span>&#9889;</span></button>` : `<button id="p-haven" class="btn" type="button"><span>RETURN TO LAST HAVEN</span><span>&#8962;</span></button>`}
        <button id="p-char" class="btn" type="button"><span>CHARACTER &amp; PATH</span><span>LVL</span></button>
        <button id="p-settings" class="btn" type="button"><span>SETTINGS</span><span>&#9881;</span></button>
        <button id="p-menu" class="btn" type="button"><span>MAIN MENU</span><span>&#10005;</span></button>
      </div>
    `;
    this.modalBackdrop.classList.remove("hidden");
    document.getElementById("p-resume").addEventListener("click", () => this.cb.onResume());
    document.getElementById("p-deploy")?.addEventListener("click", () => {
      this.closeModal();
      this.cb.onDeployImpact();
    });
    document.getElementById("p-haven")?.addEventListener("click", () => {
      this.closeModal();
      this.cb.onPlayHaven();
    });
    document.getElementById("p-char").addEventListener("click", () => this.openCharacterModal(this.lastSave));
    document.getElementById("p-settings").addEventListener("click", () => this.openSettingsModal(this.lastSave.settings));
    document.getElementById("p-menu").addEventListener("click", () => this.cb.onReturnToMenu());
  }
  openEndModal(victory, score, relays) {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title" style="color:${victory ? "var(--green)" : "var(--crimson)"}">
          ${victory ? "CHAPTER 1 COMPLETE \u2014 IMPACT STABILIZED" : "VANGUARD FALLEN"}
        </h2>
      </div>
      <p style="font-size:15px; color:var(--muted); margin:0; line-height:1.5;">
        ${victory ? "The Colossal Symbiote Behemoth has been shattered and the Fracture Relays are locked in resonance. The Last Haven stands secure\u2014for now." : "The Symbiote hive and orbital bombardment overwhelmed your exo-rig. Recalibrate your Fracture conduits and redeploy."}
      </p>
      <div style="display:flex; gap:16px; flex-wrap:wrap; background:rgba(14,22,36,0.9); padding:14px; border:1px solid rgba(255,255,255,0.12);">
        <div>MISSION SCORE: <b style="color:var(--amber)">${score}</b></div>
        <div>RELAYS STABILIZED: <b style="color:var(--cyan)">${relays} / 3</b></div>
      </div>
      <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content:flex-end;">
        <button id="end-retry" class="btn btn-amber" type="button">${victory ? "REPLAY IMPACT" : "RETRY MISSION"}</button>
        <button id="end-haven" class="btn btn-primary" type="button">RETURN TO LAST HAVEN</button>
      </div>
    `;
    this.modalBackdrop.classList.remove("hidden");
    document.getElementById("end-retry").addEventListener("click", () => {
      this.closeModal();
      this.cb.onRetryImpact();
    });
    document.getElementById("end-haven").addEventListener("click", () => {
      this.closeModal();
      this.cb.onPlayHaven();
    });
  }
  updateHud(data) {
    if (this.alertTimer > 0) {
      this.alertTimer -= data.dt;
      if (this.alertTimer <= 0) this.alertBanner.classList.add("hidden");
    }
    const hpPct = Math.max(0, Math.min(100, data.hp / data.maxHp * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpVal.textContent = `${Math.ceil(data.hp)} / ${data.maxHp}`;
    this.stamFill.style.width = `${Math.max(0, Math.min(100, data.stamina))}%`;
    this.stamVal.textContent = `${Math.round(data.stamina)}`;
    this.energyFill.style.width = `${Math.max(0, Math.min(100, data.energy))}%`;
    this.energyVal.textContent = `${Math.round(data.energy)}`;
    this.infFill.style.width = `${Math.max(0, Math.min(100, data.infection))}%`;
    const stageNames = ["CLEAN", "STAGE 1: CONTACT", "STAGE 2: SPREAD", "STAGE 3: CORRUPTION", "STAGE 4: SYMBIOTE FORM"];
    this.infStageLabel.textContent = `INFECTION: ${stageNames[data.infectionStage]}`;
    this.infStageLabel.style.color = data.infectionStage >= 3 ? "#ff4772" : data.infectionStage >= 1 ? "#d07aff" : "#93a9c4";
    this.infVal.textContent = `${Math.round(data.infection)}% [C PURGE]`;
    const infOpacity = data.infectionStage === 4 ? 0.92 : data.infectionStage === 3 ? 0.62 : data.infectionStage === 2 ? 0.28 : 0;
    this.infVignette.style.opacity = String(infOpacity);
    this.surgeVignette.style.opacity = data.surgeActive ? "0.85" : "0";
    if (data.world === "haven") {
      this.worldLabel.textContent = "THE LAST HAVEN // HUB";
      this.objTitle.textContent = "Prepare for Chapter 1: The Falling World";
      this.objSub.textContent = "Talk to Commander Vance [E], test abilities, or step into the IMPACT Portal";
      this.waveTag.textContent = "SANCTUARY";
    } else {
      this.worldLabel.textContent = "WORLD 1: IMPACT // METEOR APOCALYPSE";
      if (data.missionPhase === "impact_relays") {
        this.objTitle.textContent = `Stabilize Fracture Relays (${data.relaysStabilized} / 3)`;
        this.objSub.textContent = "Follow the glowing beacons & survive incoming meteors";
        this.waveTag.textContent = `RELAYS ${data.relaysStabilized}/3`;
      } else if (data.missionPhase === "impact_boss") {
        this.objTitle.textContent = "Defeat the Colossal Symbiote Behemoth";
        this.objSub.textContent = "Combo Gravity Shift + Energy Pulse & dodge seismic slams!";
        this.waveTag.textContent = "BOSS ENCOUNTER";
      } else {
        this.objTitle.textContent = "IMPACT Stabilized!";
        this.objSub.textContent = "Return to The Last Haven";
        this.waveTag.textContent = "VICTORY";
      }
    }
    this.compassHeading.textContent = data.compassDir;
    this.compassTarget.textContent = data.compassTargetText;
    this.scoreEl.textContent = String(Math.floor(data.score));
    this.bossBarWrap.classList.toggle("hidden", !data.bossActive);
    if (data.bossActive && data.bossMaxHp > 0) {
      const bp = Math.max(0, Math.min(100, data.bossHp / data.bossMaxHp * 100));
      this.bossBarFill.style.width = `${bp}%`;
      this.bossHpText.textContent = `${Math.ceil(bp)}%`;
    }
    if (data.interactText) {
      this.interactPrompt.textContent = data.interactText;
      this.interactPrompt.classList.remove("hidden");
    } else {
      this.interactPrompt.classList.add("hidden");
    }
    if (data.relayProgress !== null) {
      this.relayWrap.classList.remove("hidden");
      this.relayFill.style.width = `${Math.round(data.relayProgress * 100)}%`;
    } else {
      this.relayWrap.classList.add("hidden");
    }
    for (let i = 0; i < this.abilitySlots.length; i++) {
      const cd = data.cooldowns[i] ?? 0;
      const slot = this.abilitySlots[i];
      const mask = this.abilityCdMasks[i];
      const noEnergy = data.energy < ABILITIES[i].energyCost;
      slot.classList.toggle("on-cd", cd > 0 || noEnergy);
      slot.classList.toggle(
        "active-buff",
        i === 5 && data.shieldActive || i === 7 && data.surgeActive
      );
      if (cd > 0.05) {
        mask.textContent = `${cd.toFixed(1)}s`;
        mask.classList.remove("hidden");
      } else {
        mask.classList.add("hidden");
      }
    }
  }
};

// src/main.ts
var SAVE_KEY = "afterzero_save_v1";
var LocalMultiplayerPrototype = class {
  mode = "local_prototype";
  isConnected() {
    return false;
  }
  broadcastPlayerState() {
  }
  broadcastAbilityCast() {
  }
};
var AfterzeroGame = class {
  canvas;
  renderer;
  scene;
  camera;
  composer;
  bloomPass;
  hemiLight;
  sunLight;
  rimLight;
  sky;
  fog;
  assets;
  sound = new SoundSystem();
  hud;
  player;
  abilities = new FractureAbilitySystem();
  enemies;
  havenWorld;
  impactWorld;
  multiplayer = new LocalMultiplayerPrototype();
  save = structuredClone(DEFAULT_SAVE);
  screen = "title";
  activeWorld = "haven";
  missionPhase = "haven_explore";
  score = 0;
  elapsed = 0;
  camShake = 0;
  meteorTimer = 4;
  waveSpawnTimer = 5;
  timer = new THREE8.Timer();
  // Input state
  keys = /* @__PURE__ */ new Set();
  pointerLocked = false;
  draggingLook = false;
  lastPointerX = 0;
  lastPointerY = 0;
  jumpPressed = false;
  currentInteractAction = null;
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.renderer = new THREE8.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE8.SRGBColorSpace;
    this.renderer.toneMapping = THREE8.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE8.PCFShadowMap;
    this.scene = new THREE8.Scene();
    this.fog = new THREE8.FogExp2("#1c2a3e", 68e-4);
    this.scene.fog = this.fog;
    this.camera = new THREE8.PerspectiveCamera(
      62,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      360
    );
    this.hemiLight = new THREE8.HemisphereLight(9160959, 2765637, 1.35);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE8.DirectionalLight(16773596, 2.4);
    this.sunLight.position.set(28, 46, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 130;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -5e-4;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.rimLight = new THREE8.DirectionalLight(5227519, 0.72);
    this.rimLight.position.set(-28, 22, -26);
    this.scene.add(this.rimLight);
    this.sky = createSkyDome("#0f2242", "#355c7d", "#111824");
    this.scene.add(this.sky.mesh);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE8.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.34,
      0.42,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }
  async init() {
    this.hud = new HudManager({
      onPlayHaven: () => this.enterWorld("haven"),
      onDeployImpact: () => this.enterWorld("impact"),
      onSelectPath: (path) => this.selectEvolutionPath(path),
      onUpdateSettings: (patch) => this.updateSettings(patch),
      onResetSave: () => void this.resetSave(),
      onToggleMute: () => {
        const muted = this.sound.toggleMute();
        this.save.settings.muted = muted;
        void this.persistSave();
        return muted;
      },
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onReturnToMenu: () => this.returnToTitle(),
      onRetryImpact: () => this.enterWorld("impact"),
      onCastAbility: (slot) => {
        if (this.screen === "playing") this.castAbility(slot);
      },
      onInteractClick: () => {
        if (this.currentInteractAction) this.currentInteractAction();
      },
      onUiClick: () => {
        this.sound.unlock();
        this.sound.playUiClick();
      }
    });
    await this.hydrateSave();
    const [loadedAssets] = await Promise.all([loadAllAssets(), this.sound.preload()]);
    this.assets = loadedAssets;
    this.player = new PlayerController(this.assets);
    this.enemies = new EnemyManager(this.assets);
    this.havenWorld = createHavenWorld(this.assets);
    this.impactWorld = createImpactWorld(this.assets);
    this.scene.add(this.player.group);
    this.scene.add(this.abilities.group);
    this.scene.add(this.enemies.group);
    this.scene.add(this.havenWorld.group);
    this.scene.add(this.impactWorld.group);
    this.impactWorld.group.visible = false;
    this.player.resetForWorld(new THREE8.Vector3(0, 0, 22), this.save.evolutionPath, true);
    this.applyWorldAtmosphere("haven");
    this.updateCamera(0.016);
    await warmupShaders({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      composer: this.composer,
      textures: [
        this.assets.textures.havenFloor,
        this.assets.textures.impactGround,
        this.assets.textures.buildingFacade
      ]
    });
    this.bindEvents();
    this.registerWindowHandle();
    registerAutoSave(() => ({ [SAVE_KEY]: this.save }), { intervalMs: 12e3 });
    this.hud.setSaveData(this.save);
    this.hud.setReady();
    this.hud.showMainMenu();
    this.syncWindowState();
    this.timer.reset();
    requestAnimationFrame((t) => this.loop(t));
  }
  async hydrateSave() {
    try {
      const raw = await loadState(SAVE_KEY, null);
      if (raw && typeof raw === "object") {
        this.save = {
          ...structuredClone(DEFAULT_SAVE),
          ...raw,
          level: Number.isFinite(raw.level) && raw.level >= 1 ? raw.level : 1,
          xp: Number.isFinite(raw.xp) && raw.xp >= 0 ? raw.xp : 0,
          highScore: Number.isFinite(raw.highScore) ? raw.highScore : 0,
          relaysStabilizedTotal: Number.isFinite(raw.relaysStabilizedTotal) ? raw.relaysStabilizedTotal : 0,
          bossesDefeated: Number.isFinite(raw.bossesDefeated) ? raw.bossesDefeated : 0,
          settings: {
            ...DEFAULT_SAVE.settings,
            ...raw.settings && typeof raw.settings === "object" ? raw.settings : {}
          }
        };
      }
    } catch {
      this.save = structuredClone(DEFAULT_SAVE);
    }
    this.applySettings(this.save.settings);
  }
  async persistSave() {
    try {
      await saveState(SAVE_KEY, this.save);
    } catch {
    }
  }
  async resetSave() {
    this.save = structuredClone(DEFAULT_SAVE);
    this.applySettings(this.save.settings);
    this.hud.setSaveData(this.save);
    try {
      await deleteState(SAVE_KEY);
    } catch {
    }
  }
  applySettings(s) {
    this.sound.setMuted(s.muted);
    this.sound.setVolumes(s.bgmVolume, s.sfxVolume);
    this.camera.fov = THREE8.MathUtils.clamp(s.fov, 50, 85);
    this.camera.updateProjectionMatrix();
    this.bloomPass.strength = s.bloomEnabled ? 0.34 : 0;
  }
  updateSettings(patch) {
    this.save.settings = { ...this.save.settings, ...patch };
    this.applySettings(this.save.settings);
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }
  selectEvolutionPath(path) {
    this.save.evolutionPath = path;
    this.player.applyPathStats(path);
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }
  awardXpAndScore(xpGain, scoreGain) {
    this.score += scoreGain;
    this.save.xp += xpGain;
    while (this.save.xp >= this.save.level * 500) {
      this.save.xp -= this.save.level * 500;
      this.save.level++;
      this.hud.showAlert(`LEVEL UP! VANGUARD LEVEL ${this.save.level}`, 2.6);
    }
    if (this.score > this.save.highScore) {
      this.save.highScore = Math.floor(this.score);
    }
    this.hud.setSaveData(this.save);
  }
  applyWorldAtmosphere(world) {
    if (world === "haven") {
      this.sky.material.uniforms.uZenith.value.set("#0e2244");
      this.sky.material.uniforms.uHorizon.value.set("#386285");
      this.sky.material.uniforms.uGround.value.set("#101824");
      this.fog.color.set("#20344c");
      this.fog.density = 65e-4;
      this.hemiLight.color.setHex(9753343);
      this.hemiLight.groundColor.setHex(2634823);
      this.hemiLight.intensity = 1.4;
      this.sunLight.color.setHex(16773339);
      this.sunLight.intensity = 2.4;
      this.rimLight.color.setHex(3007231);
    } else {
      this.sky.material.uniforms.uZenith.value.set("#1e121e");
      this.sky.material.uniforms.uHorizon.value.set("#8f3d22");
      this.sky.material.uniforms.uGround.value.set("#180f12");
      this.fog.color.set("#4c241b");
      this.fog.density = 85e-4;
      this.hemiLight.color.setHex(16757898);
      this.hemiLight.groundColor.setHex(2957094);
      this.hemiLight.intensity = 1.3;
      this.sunLight.color.setHex(16763294);
      this.sunLight.intensity = 2.55;
      this.rimLight.color.setHex(16739118);
    }
  }
  enterWorld(world) {
    this.sound.unlock();
    this.activeWorld = world;
    this.screen = "playing";
    this.abilities.clearWorldEffects();
    this.enemies.clear();
    if (world === "haven") {
      this.havenWorld.group.visible = true;
      this.impactWorld.group.visible = false;
      this.missionPhase = "haven_explore";
      this.player.resetForWorld(new THREE8.Vector3(0, 0, 22), this.save.evolutionPath, true);
      this.applyWorldAtmosphere("haven");
      this.sound.playBgm("bgm_haven");
      this.hud.showAlert("THE LAST HAVEN // CENTRAL SANCTUARY", 2.4);
    } else {
      this.scene.remove(this.impactWorld.group);
      this.impactWorld = createImpactWorld(this.assets);
      this.scene.add(this.impactWorld.group);
      this.havenWorld.group.visible = false;
      this.impactWorld.group.visible = true;
      this.missionPhase = "impact_relays";
      this.score = 0;
      this.meteorTimer = 3.5;
      this.waveSpawnTimer = 4;
      this.player.resetForWorld(new THREE8.Vector3(0, 0, 44), this.save.evolutionPath, true);
      this.applyWorldAtmosphere("impact");
      this.sound.playBgm("bgm_impact");
      this.hud.showAlert("CHAPTER 1: THE FALLING WORLD \u2014 STABILIZE 3 RELAYS", 3.4);
      this.enemies.spawn("stalker", new THREE8.Vector3(-28, 0, -14));
      this.enemies.spawn("stalker", new THREE8.Vector3(-34, 0, -24));
      this.enemies.spawn("brute", new THREE8.Vector3(0, 0, -34));
      this.enemies.spawn("stalker", new THREE8.Vector3(28, 0, -14));
    }
    this.hud.showGameplayHud();
    this.enableTouchControls(true);
    this.syncWindowState();
  }
  enableTouchControls(active) {
    if (!active) {
      setTouchControls(null);
      return;
    }
    setTouchControls({
      dpad: "wasd",
      a: { label: "ATK", key: "KeyJ" },
      b: { label: "JUMP", key: "Space" },
      x: { label: "DASH", key: "Digit5" },
      y: { label: "PULSE", key: "Digit3" },
      look: (dx, dy) => {
        if (this.screen !== "playing") return;
        const sens = 45e-4 * this.save.settings.mouseSensitivity;
        this.player.camYaw -= dx * sens;
        this.player.camPitch = THREE8.MathUtils.clamp(this.player.camPitch + dy * sens, -0.25, 0.95);
      }
    });
  }
  pauseGame() {
    if (this.screen !== "playing") return;
    this.screen = "paused";
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.hud.openPauseModal(this.activeWorld);
    this.syncWindowState();
  }
  resumeGame() {
    if (this.screen !== "paused") return;
    this.screen = "playing";
    this.hud.closeModal();
    this.enableTouchControls(true);
    this.syncWindowState();
  }
  returnToTitle() {
    this.screen = "title";
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.havenWorld.group.visible = true;
    this.impactWorld.group.visible = false;
    this.activeWorld = "haven";
    this.applyWorldAtmosphere("haven");
    this.hud.showMainMenu();
    this.syncWindowState();
  }
  releasePointerLock() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }
  performPrimaryAttack() {
    if (this.screen !== "playing" || this.hud.isDialogueOpen()) return;
    if (!this.player.triggerPrimaryAttack()) return;
    this.sound.playAttack(this.player.comboStep);
    const dmgMult = this.player.getDamageMultiplier(this.save.evolutionPath);
    const baseDmg = 24 * dmgMult;
    const fwd = this.player.getForwardDirection();
    const attackCenter = this.player.pos.clone().addScaledVector(fwd, 2.2);
    const debris = this.activeWorld === "haven" ? this.havenWorld.debris : this.impactWorld.debris;
    for (const d of debris) {
      if (d.mesh.position.distanceTo(attackCenter) < 3.4) {
        d.vel.addScaledVector(fwd, 14);
        d.vel.y = Math.max(d.vel.y, 4.5);
        d.rotVel.set(3, 4, 2);
        d.thrownByPlayer = true;
      }
    }
    if (this.activeWorld === "impact") {
      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.pos.x - attackCenter.x, e.pos.z - attackCenter.z);
        if (dist < e.radius + 3) {
          const isBossCrit = e.kind === "behemoth" && (this.player.pos.y > 0.7 || e.liftedTimer > 0);
          const dmg = isBossCrit ? baseDmg * 1.85 : baseDmg;
          const killed = this.enemies.damageEnemy(e, dmg, fwd, 9);
          this.sound.playHit(isBossCrit);
          this.camShake = Math.max(this.camShake, isBossCrit ? 0.25 : 0.12);
          if (this.save.evolutionPath === "symbiote" || this.player.getInfectionStage() >= 4) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
          }
          if (killed) this.handleEnemyKilled(e.kind, e.pos);
        }
      }
    }
  }
  castAbility(slot) {
    if (this.screen !== "playing" || this.hud.isDialogueOpen()) return false;
    const debris = this.activeWorld === "haven" ? this.havenWorld.debris : this.impactWorld.debris;
    const ok = this.abilities.cast(
      slot,
      this.player,
      this.save.evolutionPath,
      debris,
      this.activeWorld === "impact" ? this.enemies : null,
      {
        onSound: (s) => this.sound.playAbility(s),
        onShockwave: (pos, color, maxRadius) => {
          if (this.activeWorld === "impact") {
            this.impactWorld.spawnShockwave(pos, color, maxRadius);
          }
        },
        onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
        onCameraShake: (amt) => {
          this.camShake = Math.max(this.camShake, amt);
        }
      }
    );
    if (ok) {
      this.multiplayer.broadcastAbilityCast(slot, {
        x: this.player.pos.x,
        y: this.player.pos.y,
        z: this.player.pos.z
      });
    }
    return ok;
  }
  purgeInfection() {
    if (this.screen !== "playing") return;
    if (this.player.infection <= 1 || this.player.energy < 30) return;
    this.player.energy -= 30;
    this.player.infection = Math.max(0, this.player.infection - 45);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
    this.sound.playPurge();
    if (this.activeWorld === "impact") {
      this.impactWorld.spawnShockwave(this.player.pos, 3339675, 6);
    }
    this.hud.showAlert("FRACTURE PURGE \u2014 SYMBIOTE SUPPRESSED", 1.8);
  }
  handleEnemyKilled(kind, pos) {
    if (kind === "behemoth") {
      this.missionPhase = "impact_victory";
      this.save.bossesDefeated++;
      this.awardXpAndScore(650, 2500);
      this.sound.playVictory();
      this.impactWorld.spawnShockwave(pos, 3339675, 22, 1);
      this.camShake = 0.7;
      void this.persistSave();
      this.screen = "gameover";
      this.releasePointerLock();
      this.enableTouchControls(false);
      this.hud.openEndModal(true, Math.floor(this.score), 3);
      this.syncWindowState();
    } else if (kind === "brute") {
      this.awardXpAndScore(90, 250);
    } else {
      this.awardXpAndScore(40, 100);
    }
  }
  triggerBossEncounter() {
    this.missionPhase = "impact_boss";
    const bossPos = this.impactWorld.craterCenter.clone();
    this.enemies.spawn("behemoth", bossPos);
    this.impactWorld.spawnShockwave(bossPos, 16723547, 20, 0.9);
    this.sound.playSymbioteRoar(true);
    this.camShake = 0.65;
    this.hud.showAlert("WARNING: COLOSSAL SYMBIOTE BEHEMOTH EMERGED!", 4.2);
  }
  bindEvents() {
    window.addEventListener("resize", () => this.onResize());
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.screen === "playing") {
        this.pauseGame();
      }
    });
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    this.canvas.addEventListener("mousedown", (e) => {
      if (this.screen !== "playing" || this.hud.isDialogueOpen()) return;
      this.sound.unlock();
      if (e.button === 0) {
        if (!this.pointerLocked && !window.matchMedia?.("(pointer: coarse)").matches) {
          this.canvas.requestPointerLock?.();
        }
        this.performPrimaryAttack();
      } else if (e.button === 2) {
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });
    window.addEventListener("mouseup", () => {
      this.draggingLook = false;
    });
    window.addEventListener("mousemove", (e) => {
      if (this.screen !== "playing" || this.hud.isDialogueOpen()) return;
      const sens = 24e-4 * this.save.settings.mouseSensitivity;
      if (this.pointerLocked) {
        this.player.camYaw -= e.movementX * sens;
        this.player.camPitch = THREE8.MathUtils.clamp(
          this.player.camPitch + e.movementY * sens,
          -0.25,
          0.95
        );
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.player.camYaw -= dx * sens * 1.4;
        this.player.camPitch = THREE8.MathUtils.clamp(
          this.player.camPitch + dy * sens * 1.4,
          -0.25,
          0.95
        );
      }
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "Escape" || e.code === "KeyP") {
        if (this.hud.isDialogueOpen()) {
          this.hud.closeDialogue();
        } else if (this.screen === "playing") {
          this.pauseGame();
        } else if (this.screen === "paused") {
          this.resumeGame();
        }
        return;
      }
      if (this.screen !== "playing") return;
      if (this.hud.isDialogueOpen()) {
        if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") {
          this.hud.advanceDialogue();
        }
        return;
      }
      if (e.code === "Space") this.jumpPressed = true;
      if (e.code === "KeyJ") this.performPrimaryAttack();
      if (e.code === "KeyC") this.purgeInfection();
      if (e.code === "KeyE") {
        if (this.currentInteractAction) {
          this.currentInteractAction();
        } else {
          this.castAbility(3);
        }
        return;
      }
      if (e.code === "Digit1" || e.code === "KeyQ") this.castAbility(1);
      else if (e.code === "Digit2") this.castAbility(2);
      else if (e.code === "Digit3") this.castAbility(3);
      else if (e.code === "Digit4" || e.code === "KeyR") this.castAbility(4);
      else if (e.code === "Digit5" || e.code === "KeyF") this.castAbility(5);
      else if (e.code === "Digit6") this.castAbility(6);
      else if (e.code === "Digit7") this.castAbility(7);
      else if (e.code === "Digit8" || e.code === "KeyT") this.castAbility(8);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
  }
  onResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  }
  pollGamepad(dt) {
    let moveX = 0;
    let moveZ = 0;
    let sprint = false;
    let jump = false;
    const pads = navigator.getGamepads?.() ?? [];
    const gp = pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0] ?? 0) > 0.18) moveX += gp.axes[0];
      if (Math.abs(gp.axes[1] ?? 0) > 0.18) moveZ += gp.axes[1];
      if (Math.abs(gp.axes[2] ?? 0) > 0.18) this.player.camYaw -= gp.axes[2] * dt * 2.4;
      if (Math.abs(gp.axes[3] ?? 0) > 0.18) {
        this.player.camPitch = THREE8.MathUtils.clamp(
          this.player.camPitch + gp.axes[3] * dt * 1.8,
          -0.25,
          0.95
        );
      }
      if (gp.buttons[0]?.pressed) jump = true;
      if (gp.buttons[10]?.pressed || gp.buttons[6]?.pressed) sprint = true;
      if (gp.buttons[2]?.pressed || gp.buttons[7]?.pressed) this.performPrimaryAttack();
    }
    return { moveX, moveZ, sprint, jump };
  }
  stepSimulation(dt) {
    this.elapsed += dt;
    if (this.screen === "title") {
      this.havenWorld.update(dt, this.elapsed);
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 29, 11.5, Math.cos(ang) * 29);
      this.camera.lookAt(0, 5.2, -3);
      return;
    }
    if (this.screen !== "playing") return;
    const gp = this.pollGamepad(dt);
    let moveX = gp.moveX;
    let moveZ = gp.moveZ;
    if (!this.hud.isDialogueOpen()) {
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) moveX -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) moveX += 1;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) moveZ -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) moveZ += 1;
    }
    const sprint = gp.sprint || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const jump = gp.jump || this.jumpPressed;
    this.jumpPressed = false;
    const obstacles = this.activeWorld === "haven" ? this.havenWorld.obstacles : this.impactWorld.obstacles;
    const debris = this.activeWorld === "haven" ? this.havenWorld.debris : this.impactWorld.debris;
    const bounds = this.activeWorld === "haven" ? { type: "circle", radius: this.havenWorld.arenaRadius } : { type: "box", half: this.impactWorld.arenaHalfSize };
    this.player.update(
      dt,
      this.elapsed,
      { moveX, moveZ, sprint, jump },
      this.save.evolutionPath,
      obstacles,
      this.abilities.architectBlocks,
      bounds,
      (isSprinting) => this.sound.playFootstep(isSprinting),
      () => this.sound.playJump()
    );
    this.abilities.update(
      dt,
      this.player,
      debris,
      this.activeWorld === "impact" ? this.enemies : null,
      (kind, pos) => this.handleEnemyKilled(kind, pos),
      () => this.sound.playAbility(2)
    );
    let interactText = null;
    this.currentInteractAction = null;
    let relayProgress = null;
    let compassTargetPos = new THREE8.Vector3(0, 0, -24);
    let compassLabel = "IMPACT PORTAL";
    if (this.activeWorld === "haven") {
      this.havenWorld.update(dt, this.elapsed);
      if (this.player.pos.distanceTo(this.havenWorld.purifierPos) < 2.8) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30 * dt);
        this.player.infection = Math.max(0, this.player.infection - 40 * dt);
      }
      const distCmd = this.player.pos.distanceTo(this.havenWorld.commanderPos);
      const distPortal = this.player.pos.distanceTo(this.havenWorld.portalPos);
      if (distCmd < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = "[E] TALK TO COMMANDER VANCE (CHAPTER 1 BRIEFING)";
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue();
        };
      } else if (distPortal < 4.5) {
        interactText = "[E] ENTER WORLD 1: IMPACT PORTAL";
        this.currentInteractAction = () => this.enterWorld("impact");
        if (distPortal < 2) {
          this.enterWorld("impact");
          return;
        }
      }
      compassTargetPos = this.havenWorld.portalPos;
      compassLabel = "IMPACT PORTAL";
    } else {
      this.impactWorld.update(dt, this.elapsed, this.abilities.getTimeSlowPos(), (pos, radius) => {
        this.sound.playMeteorImpact();
        const pDist = Math.hypot(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
        if (pDist < 26) {
          this.camShake = Math.max(this.camShake, (1 - pDist / 26) * 0.65);
        }
        if (pDist < radius && this.player.pos.y < 3.5) {
          const hit = this.player.takeDamage(28, 6, this.save.evolutionPath);
          if (hit) {
            this.sound.playPlayerHurt();
            this.hud.flashDamage();
          }
        }
        for (const d of this.impactWorld.debris) {
          const delta = d.mesh.position.clone().sub(pos);
          const dist = delta.length();
          if (dist < radius * 2.1 && dist > 0.05) {
            delta.normalize();
            d.vel.addScaledVector(delta, 18);
            d.vel.y += 9;
            d.rotVel.set(4, 5, 3);
          }
        }
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.pos.distanceTo(pos) < radius * 1.15) {
            const killed = this.enemies.damageEnemy(e, 38);
            if (killed) this.handleEnemyKilled(e.kind, e.pos);
          }
        }
      });
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = this.missionPhase === "impact_boss" ? 4.4 : 6.2;
        const count = this.missionPhase === "impact_boss" ? 2 : 1;
        this.sound.playMeteorWhistle();
        for (let i = 0; i < count; i++) {
          const offsetAngle = Math.random() * Math.PI * 2;
          const offsetR = 3.5 + Math.random() * 14;
          const tx = THREE8.MathUtils.clamp(
            this.player.pos.x + Math.cos(offsetAngle) * offsetR,
            -56,
            56
          );
          const tz = THREE8.MathUtils.clamp(
            this.player.pos.z + Math.sin(offsetAngle) * offsetR,
            -56,
            56
          );
          this.impactWorld.spawnMeteor(new THREE8.Vector3(tx, 0, tz), 5.6);
        }
      }
      for (const pad of this.impactWorld.purifiers) {
        if (this.player.pos.distanceTo(pad) < 3) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
        }
      }
      let stabilizedCount2 = 0;
      let nearestUnstable = null;
      for (const r of this.impactWorld.relays) {
        if (r.stabilized) {
          stabilizedCount2++;
          continue;
        }
        const d = this.player.pos.distanceTo(r.pos);
        if (!nearestUnstable || d < nearestUnstable.dist) {
          nearestUnstable = { pos: r.pos, name: r.name, dist: d };
        }
        if (d < 5.2) {
          r.progress = Math.min(1, r.progress + dt * 0.28);
          relayProgress = r.progress;
          if (r.progress >= 1) {
            r.stabilized = true;
            stabilizedCount2++;
            this.save.relaysStabilizedTotal++;
            this.awardXpAndScore(180, 500);
            this.sound.playRelayStabilized();
            this.impactWorld.spawnShockwave(r.pos, 3339675, 14, 0.8);
            this.hud.showAlert(`${r.name} STABILIZED (${stabilizedCount2}/3)`, 2.8);
            void this.persistSave();
            if (stabilizedCount2 < 3) {
              this.enemies.spawn("stalker", r.pos.clone().add(new THREE8.Vector3(8, 0, 6)));
              this.enemies.spawn("stalker", r.pos.clone().add(new THREE8.Vector3(-8, 0, 6)));
            }
          }
        }
      }
      if (this.missionPhase === "impact_relays" && stabilizedCount2 >= 3) {
        this.triggerBossEncounter();
      }
      if (this.missionPhase === "impact_relays") {
        this.waveSpawnTimer -= dt;
        if (this.waveSpawnTimer <= 0 && this.enemies.enemies.length < 5) {
          this.waveSpawnTimer = 11;
          const a = Math.random() * Math.PI * 2;
          const sp = new THREE8.Vector3(
            THREE8.MathUtils.clamp(this.player.pos.x + Math.cos(a) * 24, -55, 55),
            0,
            THREE8.MathUtils.clamp(this.player.pos.z + Math.sin(a) * 24, -55, 55)
          );
          this.enemies.spawn(Math.random() < 0.28 ? "brute" : "stalker", sp);
        }
      }
      this.enemies.update(
        dt,
        this.player.pos,
        this.abilities.getTimeSlowPos(),
        this.impactWorld.obstacles,
        this.impactWorld.arenaHalfSize,
        {
          onPlayerHit: (dmg, inf, heavy) => {
            const took = this.player.takeDamage(dmg, inf, this.save.evolutionPath);
            if (took) {
              this.sound.playPlayerHurt();
              this.hud.flashDamage();
              if (heavy) this.camShake = Math.max(this.camShake, 0.4);
            }
          },
          onBossSlam: (pos, radius) => {
            this.impactWorld.spawnShockwave(pos, 16723547, radius, 0.6);
            this.sound.playMeteorImpact();
            this.camShake = Math.max(this.camShake, 0.45);
          },
          onBossPhase2: (bossPos) => {
            this.hud.showAlert("BEHEMOTH ENRAGED \u2014 SYMBIOTE SWARM INCOMING!", 3.6);
            this.sound.playSymbioteRoar(true);
            this.enemies.spawn("stalker", bossPos.clone().add(new THREE8.Vector3(7, 0, 5)));
            this.enemies.spawn("stalker", bossPos.clone().add(new THREE8.Vector3(-7, 0, 5)));
          },
          onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss)
        }
      );
      const boss2 = this.enemies.getBoss();
      if (boss2) {
        compassTargetPos = boss2.pos;
        compassLabel = "BEHEMOTH";
      } else if (nearestUnstable) {
        compassTargetPos = nearestUnstable.pos;
        compassLabel = "RELAY";
      }
      if (this.player.hp <= 0) {
        this.screen = "gameover";
        this.releasePointerLock();
        this.enableTouchControls(false);
        this.hud.openEndModal(false, Math.floor(this.score), stabilizedCount2);
        this.syncWindowState();
        return;
      }
    }
    this.sunLight.position.set(this.player.pos.x + 28, 46, this.player.pos.z + 24);
    this.sunLight.target.position.copy(this.player.pos);
    this.sunLight.target.updateMatrixWorld();
    this.updateCamera(dt);
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const deg = (-this.player.camYaw * 180 / Math.PI + 360) % 360;
    const compassDir = dirs[Math.round(deg / 45) % 8];
    const distTarget = Math.round(this.player.pos.distanceTo(compassTargetPos));
    const boss = this.activeWorld === "impact" ? this.enemies.getBoss() : null;
    const stabilizedCount = this.activeWorld === "impact" ? this.impactWorld.relays.filter((r) => r.stabilized).length : 0;
    this.hud.updateHud({
      dt,
      world: this.activeWorld,
      missionPhase: this.missionPhase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stamina: this.player.stamina,
      energy: this.player.energy,
      infection: this.player.infection,
      infectionStage: this.player.getInfectionStage(),
      surgeActive: this.player.surgeTimer > 0,
      shieldActive: this.player.shieldTimer > 0 && this.player.shieldHp > 0,
      score: this.score,
      relaysStabilized: stabilizedCount,
      cooldowns: this.abilities.cooldowns,
      compassDir,
      compassTargetText: `${compassLabel} ${distTarget}m`,
      interactText,
      relayProgress,
      bossActive: Boolean(boss),
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1
    });
    this.multiplayer.broadcastPlayerState(
      { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
      this.player.facingYaw,
      this.player.hp,
      this.player.infection
    );
    this.syncWindowState();
  }
  updateCamera(dt) {
    const dist = 7.4;
    const target = new THREE8.Vector3(this.player.pos.x, this.player.pos.y + 1.85, this.player.pos.z);
    const horiz = Math.cos(this.player.camPitch) * dist;
    const vert = Math.sin(this.player.camPitch) * dist;
    const desiredPos = new THREE8.Vector3(
      target.x + Math.sin(this.player.camYaw) * horiz,
      Math.max(0.65, target.y + vert),
      target.z + Math.cos(this.player.camYaw) * horiz
    );
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.9);
      desiredPos.x += (Math.random() - 0.5) * this.camShake * 1.1;
      desiredPos.y += (Math.random() - 0.5) * this.camShake * 0.9;
    }
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 14));
    this.camera.lookAt(target);
  }
  loop(now) {
    this.timer.update(now);
    const dt = Math.min(0.05, Math.max(1e-3, this.timer.getDelta()));
    this.stepSimulation(dt);
    this.composer.render();
    requestAnimationFrame((t) => this.loop(t));
  }
  syncWindowState() {
    if (!window.game) return;
    const boss = this.activeWorld === "impact" ? this.enemies.getBoss() : null;
    const stabilizedCount = this.activeWorld === "impact" ? this.impactWorld.relays.filter((r) => r.stabilized).length : 0;
    window.game.state = {
      screen: this.screen,
      world: this.activeWorld,
      missionPhase: this.missionPhase,
      score: Math.floor(this.score),
      lives: this.player.hp > 0 ? 1 : 0,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      energy: Math.round(this.player.energy),
      infection: Math.round(this.player.infection),
      infectionStage: this.player.getInfectionStage(),
      relaysStabilized: stabilizedCount,
      relaysTotal: 3,
      bossActive: Boolean(boss),
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      enemiesAlive: this.activeWorld === "impact" ? this.enemies.enemies.length : 0,
      player: {
        x: Math.round(this.player.pos.x * 100) / 100,
        y: Math.round(this.player.pos.y * 100) / 100,
        z: Math.round(this.player.pos.z * 100) / 100,
        yaw: Math.round(this.player.facingYaw * 100) / 100
      }
    };
  }
  registerWindowHandle() {
    window.game = {
      state: {
        screen: "title",
        world: "haven",
        missionPhase: "haven_explore",
        score: 0,
        lives: 1,
        hp: 100,
        maxHp: 100,
        stamina: 100,
        energy: 100,
        infection: 0,
        infectionStage: 0,
        relaysStabilized: 0,
        relaysTotal: 3,
        bossActive: false,
        bossHp: 0,
        bossMaxHp: 0,
        enemiesAlive: 0,
        player: { x: 0, y: 0, z: 22, yaw: Math.PI }
      },
      sim: (seconds) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        const fixedDt = 1 / 60;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(fixedDt);
        }
        this.composer.render();
      },
      pause: () => this.pauseGame(),
      resume: () => this.resumeGame(),
      deployToWorld: (w) => this.enterWorld(w),
      warpToObjective: () => {
        if (this.activeWorld === "haven") {
          this.player.pos.set(0, 0, -21);
          this.player.syncTransform();
        } else {
          const nextRelay = this.impactWorld.relays.find((r) => !r.stabilized);
          if (nextRelay) {
            this.player.pos.set(nextRelay.pos.x, 0, nextRelay.pos.z + 3.2);
            this.player.syncTransform();
          } else {
            const boss = this.enemies.getBoss();
            if (boss) {
              this.player.pos.set(boss.pos.x, 0, boss.pos.z + 7);
              this.player.syncTransform();
            }
          }
        }
        this.syncWindowState();
      },
      castAbility: (slot) => this.castAbility(slot)
    };
  }
};
var game = new AfterzeroGame();
void game.init();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL21haW4udHMiLCAiLi4vLi4vb3B0L3BpbGxvd2ZvcnQvd2ViLWtpdC9wbGF0Zm9ybS50cyIsICIuLi9zcmMvY29yZS9kYXRhLnRzIiwgIi4uL3NyYy9jb3JlL2Fzc2V0cy50cyIsICIuLi9zcmMvY29yZS9zaGFkZXJXYXJtdXAudHMiLCAiLi4vLi4vb3B0L3BpbGxvd2ZvcnQvd2ViLWtpdC9hdWRpby50cyIsICIuLi9zcmMvYXVkaW8vc291bmQudHMiLCAiLi4vc3JjL3dvcmxkL2hhdmVuV29ybGQudHMiLCAiLi4vc3JjL3dvcmxkL2ltcGFjdFdvcmxkLnRzIiwgIi4uL3NyYy9lbnRpdGllcy9wbGF5ZXIudHMiLCAiLi4vc3JjL2VudGl0aWVzL2VuZW1pZXMudHMiLCAiLi4vc3JjL2FiaWxpdGllcy9mcmFjdHVyZUFiaWxpdGllcy50cyIsICIuLi9zcmMvdWkvaHVkLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBFZmZlY3RDb21wb3NlciB9IGZyb20gJ3RocmVlL2FkZG9ucy9wb3N0cHJvY2Vzc2luZy9FZmZlY3RDb21wb3Nlci5qcyc7XG5pbXBvcnQgeyBSZW5kZXJQYXNzIH0gZnJvbSAndGhyZWUvYWRkb25zL3Bvc3Rwcm9jZXNzaW5nL1JlbmRlclBhc3MuanMnO1xuaW1wb3J0IHsgVW5yZWFsQmxvb21QYXNzIH0gZnJvbSAndGhyZWUvYWRkb25zL3Bvc3Rwcm9jZXNzaW5nL1VucmVhbEJsb29tUGFzcy5qcyc7XG5pbXBvcnQgeyBPdXRwdXRQYXNzIH0gZnJvbSAndGhyZWUvYWRkb25zL3Bvc3Rwcm9jZXNzaW5nL091dHB1dFBhc3MuanMnO1xuaW1wb3J0IHtcbiAgZGVsZXRlU3RhdGUsXG4gIGxvYWRTdGF0ZSxcbiAgcmVnaXN0ZXJBdXRvU2F2ZSxcbiAgc2F2ZVN0YXRlLFxuICBzZXRUb3VjaENvbnRyb2xzLFxufSBmcm9tICdAcGlsbG93Zm9ydC93ZWIta2l0L3BsYXRmb3JtJztcblxuaW1wb3J0IHsgREVGQVVMVF9TQVZFIH0gZnJvbSAnLi9jb3JlL2RhdGEuanMnO1xuaW1wb3J0IHsgY3JlYXRlU2t5RG9tZSwgbG9hZEFsbEFzc2V0cywgdHlwZSBMb2FkZWRBc3NldHMgfSBmcm9tICcuL2NvcmUvYXNzZXRzLmpzJztcbmltcG9ydCB7IHdhcm11cFNoYWRlcnMgfSBmcm9tICcuL2NvcmUvc2hhZGVyV2FybXVwLmpzJztcbmltcG9ydCB7IFNvdW5kU3lzdGVtIH0gZnJvbSAnLi9hdWRpby9zb3VuZC5qcyc7XG5pbXBvcnQgeyBjcmVhdGVIYXZlbldvcmxkLCB0eXBlIEhhdmVuV29ybGRDb250ZXh0IH0gZnJvbSAnLi93b3JsZC9oYXZlbldvcmxkLmpzJztcbmltcG9ydCB7IGNyZWF0ZUltcGFjdFdvcmxkLCB0eXBlIEltcGFjdFdvcmxkQ29udGV4dCB9IGZyb20gJy4vd29ybGQvaW1wYWN0V29ybGQuanMnO1xuaW1wb3J0IHsgUGxheWVyQ29udHJvbGxlciB9IGZyb20gJy4vZW50aXRpZXMvcGxheWVyLmpzJztcbmltcG9ydCB7IEVuZW15TWFuYWdlciB9IGZyb20gJy4vZW50aXRpZXMvZW5lbWllcy5qcyc7XG5pbXBvcnQgeyBGcmFjdHVyZUFiaWxpdHlTeXN0ZW0gfSBmcm9tICcuL2FiaWxpdGllcy9mcmFjdHVyZUFiaWxpdGllcy5qcyc7XG5pbXBvcnQgeyBIdWRNYW5hZ2VyIH0gZnJvbSAnLi91aS9odWQuanMnO1xuaW1wb3J0IHR5cGUge1xuICBFdm9sdXRpb25QYXRoLFxuICBHYW1lU2V0dGluZ3MsXG4gIE1pc3Npb25QaGFzZSxcbiAgTXVsdGlwbGF5ZXJUcmFuc3BvcnQsXG4gIFNhdmVEYXRhLFxuICBTY3JlZW5TdGF0ZSxcbiAgV29ybGRJZCxcbn0gZnJvbSAnLi90eXBlcy5qcyc7XG5cbmNvbnN0IFNBVkVfS0VZID0gJ2FmdGVyemVyb19zYXZlX3YxJztcblxuLyoqIExvY2FsIHByb3RvdHlwZSBpbXBsZW1lbnRhdGlvbiBvZiB0aGUgbW9kdWxhciBtdWx0aXBsYXllciBpbnRlcmZhY2UuICovXG5jbGFzcyBMb2NhbE11bHRpcGxheWVyUHJvdG90eXBlIGltcGxlbWVudHMgTXVsdGlwbGF5ZXJUcmFuc3BvcnQge1xuICBwdWJsaWMgcmVhZG9ubHkgbW9kZSA9ICdsb2NhbF9wcm90b3R5cGUnIGFzIGNvbnN0O1xuICBwdWJsaWMgaXNDb25uZWN0ZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG4gIHB1YmxpYyBicm9hZGNhc3RQbGF5ZXJTdGF0ZSgpOiB2b2lkIHtcbiAgICAvLyBSZWFkeSBmb3IgZnV0dXJlIFdlYlNvY2tldCAvIFdlYlJUQyB0cmFuc3BvcnQgYmluZGluZ1xuICB9XG4gIHB1YmxpYyBicm9hZGNhc3RBYmlsaXR5Q2FzdCgpOiB2b2lkIHtcbiAgICAvLyBSZWFkeSBmb3IgZnV0dXJlIGNvb3BlcmF0aXZlIGFiaWxpdHktY29tYm8gc3luY1xuICB9XG59XG5cbmNsYXNzIEFmdGVyemVyb0dhbWUge1xuICBwcml2YXRlIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHByaXZhdGUgcmVuZGVyZXI6IFRIUkVFLldlYkdMUmVuZGVyZXI7XG4gIHByaXZhdGUgc2NlbmU6IFRIUkVFLlNjZW5lO1xuICBwcml2YXRlIGNhbWVyYTogVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmE7XG4gIHByaXZhdGUgY29tcG9zZXI6IEVmZmVjdENvbXBvc2VyO1xuICBwcml2YXRlIGJsb29tUGFzczogVW5yZWFsQmxvb21QYXNzO1xuXG4gIHByaXZhdGUgaGVtaUxpZ2h0OiBUSFJFRS5IZW1pc3BoZXJlTGlnaHQ7XG4gIHByaXZhdGUgc3VuTGlnaHQ6IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQ7XG4gIHByaXZhdGUgcmltTGlnaHQ6IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQ7XG4gIHByaXZhdGUgc2t5OiB7IG1lc2g6IFRIUkVFLk1lc2g7IG1hdGVyaWFsOiBUSFJFRS5TaGFkZXJNYXRlcmlhbCB9O1xuICBwcml2YXRlIGZvZzogVEhSRUUuRm9nRXhwMjtcblxuICBwcml2YXRlIGFzc2V0cyE6IExvYWRlZEFzc2V0cztcbiAgcHJpdmF0ZSBzb3VuZCA9IG5ldyBTb3VuZFN5c3RlbSgpO1xuICBwcml2YXRlIGh1ZCE6IEh1ZE1hbmFnZXI7XG4gIHByaXZhdGUgcGxheWVyITogUGxheWVyQ29udHJvbGxlcjtcbiAgcHJpdmF0ZSBhYmlsaXRpZXMgPSBuZXcgRnJhY3R1cmVBYmlsaXR5U3lzdGVtKCk7XG4gIHByaXZhdGUgZW5lbWllcyE6IEVuZW15TWFuYWdlcjtcblxuICBwcml2YXRlIGhhdmVuV29ybGQhOiBIYXZlbldvcmxkQ29udGV4dDtcbiAgcHJpdmF0ZSBpbXBhY3RXb3JsZCE6IEltcGFjdFdvcmxkQ29udGV4dDtcbiAgcHJpdmF0ZSBtdWx0aXBsYXllcjogTXVsdGlwbGF5ZXJUcmFuc3BvcnQgPSBuZXcgTG9jYWxNdWx0aXBsYXllclByb3RvdHlwZSgpO1xuXG4gIHByaXZhdGUgc2F2ZTogU2F2ZURhdGEgPSBzdHJ1Y3R1cmVkQ2xvbmUoREVGQVVMVF9TQVZFKTtcbiAgcHJpdmF0ZSBzY3JlZW46IFNjcmVlblN0YXRlID0gJ3RpdGxlJztcbiAgcHJpdmF0ZSBhY3RpdmVXb3JsZDogV29ybGRJZCA9ICdoYXZlbic7XG4gIHByaXZhdGUgbWlzc2lvblBoYXNlOiBNaXNzaW9uUGhhc2UgPSAnaGF2ZW5fZXhwbG9yZSc7XG5cbiAgcHJpdmF0ZSBzY29yZSA9IDA7XG4gIHByaXZhdGUgZWxhcHNlZCA9IDA7XG4gIHByaXZhdGUgY2FtU2hha2UgPSAwO1xuICBwcml2YXRlIG1ldGVvclRpbWVyID0gNC4wO1xuICBwcml2YXRlIHdhdmVTcGF3blRpbWVyID0gNS4wO1xuICBwcml2YXRlIHRpbWVyID0gbmV3IFRIUkVFLlRpbWVyKCk7XG5cbiAgLy8gSW5wdXQgc3RhdGVcbiAgcHJpdmF0ZSBrZXlzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIHByaXZhdGUgcG9pbnRlckxvY2tlZCA9IGZhbHNlO1xuICBwcml2YXRlIGRyYWdnaW5nTG9vayA9IGZhbHNlO1xuICBwcml2YXRlIGxhc3RQb2ludGVyWCA9IDA7XG4gIHByaXZhdGUgbGFzdFBvaW50ZXJZID0gMDtcbiAgcHJpdmF0ZSBqdW1wUHJlc3NlZCA9IGZhbHNlO1xuICBwcml2YXRlIGN1cnJlbnRJbnRlcmFjdEFjdGlvbjogKCgpID0+IHZvaWQpIHwgbnVsbCA9IG51bGw7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5jYW52YXMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FtZS1jYW52YXMnKSBhcyBIVE1MQ2FudmFzRWxlbWVudDtcblxuICAgIHRoaXMucmVuZGVyZXIgPSBuZXcgVEhSRUUuV2ViR0xSZW5kZXJlcih7XG4gICAgICBjYW52YXM6IHRoaXMuY2FudmFzLFxuICAgICAgYW50aWFsaWFzOiB0cnVlLFxuICAgICAgcG93ZXJQcmVmZXJlbmNlOiAnaGlnaC1wZXJmb3JtYW5jZScsXG4gICAgfSk7XG4gICAgdGhpcy5yZW5kZXJlci5zZXRQaXhlbFJhdGlvKE1hdGgubWluKHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDEuNSkpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3aW5kb3cuaW5uZXJXaWR0aCwgd2luZG93LmlubmVySGVpZ2h0LCBmYWxzZSk7XG4gICAgdGhpcy5yZW5kZXJlci5vdXRwdXRDb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgdGhpcy5yZW5kZXJlci50b25lTWFwcGluZyA9IFRIUkVFLkFnWFRvbmVNYXBwaW5nO1xuICAgIHRoaXMucmVuZGVyZXIudG9uZU1hcHBpbmdFeHBvc3VyZSA9IDEuMDg7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAuZW5hYmxlZCA9IHRydWU7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAudHlwZSA9IFRIUkVFLlBDRlNoYWRvd01hcDtcblxuICAgIHRoaXMuc2NlbmUgPSBuZXcgVEhSRUUuU2NlbmUoKTtcbiAgICB0aGlzLmZvZyA9IG5ldyBUSFJFRS5Gb2dFeHAyKCcjMWMyYTNlJywgMC4wMDY4KTtcbiAgICB0aGlzLnNjZW5lLmZvZyA9IHRoaXMuZm9nO1xuXG4gICAgdGhpcy5jYW1lcmEgPSBuZXcgVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmEoXG4gICAgICA2MixcbiAgICAgIHdpbmRvdy5pbm5lcldpZHRoIC8gTWF0aC5tYXgoMSwgd2luZG93LmlubmVySGVpZ2h0KSxcbiAgICAgIDAuMTUsXG4gICAgICAzNjBcbiAgICApO1xuXG4gICAgLy8gQmFsYW5jZWQgMy1wb2ludCB3b3JsZCBsaWdodGluZyAoa2VwdCBjb25zdGFudCB0byBwcmV2ZW50IHNoYWRlciByZWNvbXBpbGVzKVxuICAgIHRoaXMuaGVtaUxpZ2h0ID0gbmV3IFRIUkVFLkhlbWlzcGhlcmVMaWdodCgweDhiYzhmZiwgMHgyYTMzNDUsIDEuMzUpO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuaGVtaUxpZ2h0KTtcblxuICAgIHRoaXMuc3VuTGlnaHQgPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmZjFkYywgMi40KTtcbiAgICB0aGlzLnN1bkxpZ2h0LnBvc2l0aW9uLnNldCgyOCwgNDYsIDI0KTtcbiAgICB0aGlzLnN1bkxpZ2h0LmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIHRoaXMuc3VuTGlnaHQuc2hhZG93Lm1hcFNpemUuc2V0KDEwMjQsIDEwMjQpO1xuICAgIHRoaXMuc3VuTGlnaHQuc2hhZG93LmNhbWVyYS5uZWFyID0gMjtcbiAgICB0aGlzLnN1bkxpZ2h0LnNoYWRvdy5jYW1lcmEuZmFyID0gMTMwO1xuICAgIGNvbnN0IGQgPSAzNDtcbiAgICB0aGlzLnN1bkxpZ2h0LnNoYWRvdy5jYW1lcmEubGVmdCA9IC1kO1xuICAgIHRoaXMuc3VuTGlnaHQuc2hhZG93LmNhbWVyYS5yaWdodCA9IGQ7XG4gICAgdGhpcy5zdW5MaWdodC5zaGFkb3cuY2FtZXJhLnRvcCA9IGQ7XG4gICAgdGhpcy5zdW5MaWdodC5zaGFkb3cuY2FtZXJhLmJvdHRvbSA9IC1kO1xuICAgIHRoaXMuc3VuTGlnaHQuc2hhZG93LmJpYXMgPSAtMC4wMDA1O1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuc3VuTGlnaHQpO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuc3VuTGlnaHQudGFyZ2V0KTtcblxuICAgIHRoaXMucmltTGlnaHQgPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweDRmYzNmZiwgMC43Mik7XG4gICAgdGhpcy5yaW1MaWdodC5wb3NpdGlvbi5zZXQoLTI4LCAyMiwgLTI2KTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLnJpbUxpZ2h0KTtcblxuICAgIC8vIEF0bW9zcGhlcmljIEdyYWRpZW50IFNreSBEb21lXG4gICAgdGhpcy5za3kgPSBjcmVhdGVTa3lEb21lKCcjMGYyMjQyJywgJyMzNTVjN2QnLCAnIzExMTgyNCcpO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuc2t5Lm1lc2gpO1xuXG4gICAgLy8gU2luZ2xlIEVmZmVjdENvbXBvc2VyIHBpcGVsaW5lIHdpdGggZGlzY2lwbGluZWQgc2VsZWN0aXZlIGJsb29tXG4gICAgdGhpcy5jb21wb3NlciA9IG5ldyBFZmZlY3RDb21wb3Nlcih0aGlzLnJlbmRlcmVyKTtcbiAgICB0aGlzLmNvbXBvc2VyLmFkZFBhc3MobmV3IFJlbmRlclBhc3ModGhpcy5zY2VuZSwgdGhpcy5jYW1lcmEpKTtcbiAgICB0aGlzLmJsb29tUGFzcyA9IG5ldyBVbnJlYWxCbG9vbVBhc3MoXG4gICAgICBuZXcgVEhSRUUuVmVjdG9yMihNYXRoLmZsb29yKHdpbmRvdy5pbm5lcldpZHRoICogMC41KSwgTWF0aC5mbG9vcih3aW5kb3cuaW5uZXJIZWlnaHQgKiAwLjUpKSxcbiAgICAgIDAuMzQsXG4gICAgICAwLjQyLFxuICAgICAgMC44OFxuICAgICk7XG4gICAgdGhpcy5jb21wb3Nlci5hZGRQYXNzKHRoaXMuYmxvb21QYXNzKTtcbiAgICB0aGlzLmNvbXBvc2VyLmFkZFBhc3MobmV3IE91dHB1dFBhc3MoKSk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgaW5pdCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLmh1ZCA9IG5ldyBIdWRNYW5hZ2VyKHtcbiAgICAgIG9uUGxheUhhdmVuOiAoKSA9PiB0aGlzLmVudGVyV29ybGQoJ2hhdmVuJyksXG4gICAgICBvbkRlcGxveUltcGFjdDogKCkgPT4gdGhpcy5lbnRlcldvcmxkKCdpbXBhY3QnKSxcbiAgICAgIG9uU2VsZWN0UGF0aDogKHBhdGgpID0+IHRoaXMuc2VsZWN0RXZvbHV0aW9uUGF0aChwYXRoKSxcbiAgICAgIG9uVXBkYXRlU2V0dGluZ3M6IChwYXRjaCkgPT4gdGhpcy51cGRhdGVTZXR0aW5ncyhwYXRjaCksXG4gICAgICBvblJlc2V0U2F2ZTogKCkgPT4gdm9pZCB0aGlzLnJlc2V0U2F2ZSgpLFxuICAgICAgb25Ub2dnbGVNdXRlOiAoKSA9PiB7XG4gICAgICAgIGNvbnN0IG11dGVkID0gdGhpcy5zb3VuZC50b2dnbGVNdXRlKCk7XG4gICAgICAgIHRoaXMuc2F2ZS5zZXR0aW5ncy5tdXRlZCA9IG11dGVkO1xuICAgICAgICB2b2lkIHRoaXMucGVyc2lzdFNhdmUoKTtcbiAgICAgICAgcmV0dXJuIG11dGVkO1xuICAgICAgfSxcbiAgICAgIG9uUGF1c2U6ICgpID0+IHRoaXMucGF1c2VHYW1lKCksXG4gICAgICBvblJlc3VtZTogKCkgPT4gdGhpcy5yZXN1bWVHYW1lKCksXG4gICAgICBvblJldHVyblRvTWVudTogKCkgPT4gdGhpcy5yZXR1cm5Ub1RpdGxlKCksXG4gICAgICBvblJldHJ5SW1wYWN0OiAoKSA9PiB0aGlzLmVudGVyV29ybGQoJ2ltcGFjdCcpLFxuICAgICAgb25DYXN0QWJpbGl0eTogKHNsb3QpID0+IHtcbiAgICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAncGxheWluZycpIHRoaXMuY2FzdEFiaWxpdHkoc2xvdCk7XG4gICAgICB9LFxuICAgICAgb25JbnRlcmFjdENsaWNrOiAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLmN1cnJlbnRJbnRlcmFjdEFjdGlvbikgdGhpcy5jdXJyZW50SW50ZXJhY3RBY3Rpb24oKTtcbiAgICAgIH0sXG4gICAgICBvblVpQ2xpY2s6ICgpID0+IHtcbiAgICAgICAgdGhpcy5zb3VuZC51bmxvY2soKTtcbiAgICAgICAgdGhpcy5zb3VuZC5wbGF5VWlDbGljaygpO1xuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIEh5ZHJhdGUgc2F2ZWQgcHJvZ3Jlc3Npb24gZGVmZW5zaXZlbHlcbiAgICBhd2FpdCB0aGlzLmh5ZHJhdGVTYXZlKCk7XG5cbiAgICAvLyBMb2FkIDNEIGFzc2V0cyBhbmQgQkdNIGluIHBhcmFsbGVsXG4gICAgY29uc3QgW2xvYWRlZEFzc2V0c10gPSBhd2FpdCBQcm9taXNlLmFsbChbbG9hZEFsbEFzc2V0cygpLCB0aGlzLnNvdW5kLnByZWxvYWQoKV0pO1xuICAgIHRoaXMuYXNzZXRzID0gbG9hZGVkQXNzZXRzO1xuXG4gICAgdGhpcy5wbGF5ZXIgPSBuZXcgUGxheWVyQ29udHJvbGxlcih0aGlzLmFzc2V0cyk7XG4gICAgdGhpcy5lbmVtaWVzID0gbmV3IEVuZW15TWFuYWdlcih0aGlzLmFzc2V0cyk7XG4gICAgdGhpcy5oYXZlbldvcmxkID0gY3JlYXRlSGF2ZW5Xb3JsZCh0aGlzLmFzc2V0cyk7XG4gICAgdGhpcy5pbXBhY3RXb3JsZCA9IGNyZWF0ZUltcGFjdFdvcmxkKHRoaXMuYXNzZXRzKTtcblxuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMucGxheWVyLmdyb3VwKTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmFiaWxpdGllcy5ncm91cCk7XG4gICAgdGhpcy5zY2VuZS5hZGQodGhpcy5lbmVtaWVzLmdyb3VwKTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmhhdmVuV29ybGQuZ3JvdXApO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuaW1wYWN0V29ybGQuZ3JvdXApO1xuICAgIHRoaXMuaW1wYWN0V29ybGQuZ3JvdXAudmlzaWJsZSA9IGZhbHNlO1xuXG4gICAgdGhpcy5wbGF5ZXIucmVzZXRGb3JXb3JsZChuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAyMiksIHRoaXMuc2F2ZS5ldm9sdXRpb25QYXRoLCB0cnVlKTtcbiAgICB0aGlzLmFwcGx5V29ybGRBdG1vc3BoZXJlKCdoYXZlbicpO1xuICAgIHRoaXMudXBkYXRlQ2FtZXJhKDAuMDE2KTtcblxuICAgIC8vIEFzeW5jIFdlYkdMMiBzaGFkZXIgd2FybS11cCBiZWhpbmQgdGhlIGxvYWRpbmcgZ2F0ZVxuICAgIGF3YWl0IHdhcm11cFNoYWRlcnMoe1xuICAgICAgcmVuZGVyZXI6IHRoaXMucmVuZGVyZXIsXG4gICAgICBzY2VuZTogdGhpcy5zY2VuZSxcbiAgICAgIGNhbWVyYTogdGhpcy5jYW1lcmEsXG4gICAgICBjb21wb3NlcjogdGhpcy5jb21wb3NlcixcbiAgICAgIHRleHR1cmVzOiBbXG4gICAgICAgIHRoaXMuYXNzZXRzLnRleHR1cmVzLmhhdmVuRmxvb3IsXG4gICAgICAgIHRoaXMuYXNzZXRzLnRleHR1cmVzLmltcGFjdEdyb3VuZCxcbiAgICAgICAgdGhpcy5hc3NldHMudGV4dHVyZXMuYnVpbGRpbmdGYWNhZGUsXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgdGhpcy5iaW5kRXZlbnRzKCk7XG4gICAgdGhpcy5yZWdpc3RlcldpbmRvd0hhbmRsZSgpO1xuICAgIHJlZ2lzdGVyQXV0b1NhdmUoKCkgPT4gKHsgW1NBVkVfS0VZXTogdGhpcy5zYXZlIH0pLCB7IGludGVydmFsTXM6IDEyMDAwIH0pO1xuXG4gICAgdGhpcy5odWQuc2V0U2F2ZURhdGEodGhpcy5zYXZlKTtcbiAgICB0aGlzLmh1ZC5zZXRSZWFkeSgpO1xuICAgIHRoaXMuaHVkLnNob3dNYWluTWVudSgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG5cbiAgICB0aGlzLnRpbWVyLnJlc2V0KCk7XG4gICAgcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCh0KSA9PiB0aGlzLmxvb3AodCkpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBoeWRyYXRlU2F2ZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmF3ID0gYXdhaXQgbG9hZFN0YXRlPFBhcnRpYWw8U2F2ZURhdGE+IHwgbnVsbD4oU0FWRV9LRVksIG51bGwpO1xuICAgICAgaWYgKHJhdyAmJiB0eXBlb2YgcmF3ID09PSAnb2JqZWN0Jykge1xuICAgICAgICB0aGlzLnNhdmUgPSB7XG4gICAgICAgICAgLi4uc3RydWN0dXJlZENsb25lKERFRkFVTFRfU0FWRSksXG4gICAgICAgICAgLi4ucmF3LFxuICAgICAgICAgIGxldmVsOiBOdW1iZXIuaXNGaW5pdGUocmF3LmxldmVsKSAmJiAocmF3LmxldmVsIGFzIG51bWJlcikgPj0gMSA/IChyYXcubGV2ZWwgYXMgbnVtYmVyKSA6IDEsXG4gICAgICAgICAgeHA6IE51bWJlci5pc0Zpbml0ZShyYXcueHApICYmIChyYXcueHAgYXMgbnVtYmVyKSA+PSAwID8gKHJhdy54cCBhcyBudW1iZXIpIDogMCxcbiAgICAgICAgICBoaWdoU2NvcmU6IE51bWJlci5pc0Zpbml0ZShyYXcuaGlnaFNjb3JlKSA/IChyYXcuaGlnaFNjb3JlIGFzIG51bWJlcikgOiAwLFxuICAgICAgICAgIHJlbGF5c1N0YWJpbGl6ZWRUb3RhbDogTnVtYmVyLmlzRmluaXRlKHJhdy5yZWxheXNTdGFiaWxpemVkVG90YWwpXG4gICAgICAgICAgICA/IChyYXcucmVsYXlzU3RhYmlsaXplZFRvdGFsIGFzIG51bWJlcilcbiAgICAgICAgICAgIDogMCxcbiAgICAgICAgICBib3NzZXNEZWZlYXRlZDogTnVtYmVyLmlzRmluaXRlKHJhdy5ib3NzZXNEZWZlYXRlZCkgPyAocmF3LmJvc3Nlc0RlZmVhdGVkIGFzIG51bWJlcikgOiAwLFxuICAgICAgICAgIHNldHRpbmdzOiB7XG4gICAgICAgICAgICAuLi5ERUZBVUxUX1NBVkUuc2V0dGluZ3MsXG4gICAgICAgICAgICAuLi4ocmF3LnNldHRpbmdzICYmIHR5cGVvZiByYXcuc2V0dGluZ3MgPT09ICdvYmplY3QnID8gcmF3LnNldHRpbmdzIDoge30pLFxuICAgICAgICAgIH0sXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfSBjYXRjaCB7XG4gICAgICB0aGlzLnNhdmUgPSBzdHJ1Y3R1cmVkQ2xvbmUoREVGQVVMVF9TQVZFKTtcbiAgICB9XG4gICAgdGhpcy5hcHBseVNldHRpbmdzKHRoaXMuc2F2ZS5zZXR0aW5ncyk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHBlcnNpc3RTYXZlKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCBzYXZlU3RhdGUoU0FWRV9LRVksIHRoaXMuc2F2ZSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBpZ25vcmUgc3RvcmFnZSBlcnJvcnNcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHJlc2V0U2F2ZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLnNhdmUgPSBzdHJ1Y3R1cmVkQ2xvbmUoREVGQVVMVF9TQVZFKTtcbiAgICB0aGlzLmFwcGx5U2V0dGluZ3ModGhpcy5zYXZlLnNldHRpbmdzKTtcbiAgICB0aGlzLmh1ZC5zZXRTYXZlRGF0YSh0aGlzLnNhdmUpO1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCBkZWxldGVTdGF0ZShTQVZFX0tFWSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBpZ25vcmVcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFwcGx5U2V0dGluZ3MoczogR2FtZVNldHRpbmdzKTogdm9pZCB7XG4gICAgdGhpcy5zb3VuZC5zZXRNdXRlZChzLm11dGVkKTtcbiAgICB0aGlzLnNvdW5kLnNldFZvbHVtZXMocy5iZ21Wb2x1bWUsIHMuc2Z4Vm9sdW1lKTtcbiAgICB0aGlzLmNhbWVyYS5mb3YgPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAocy5mb3YsIDUwLCA4NSk7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMuYmxvb21QYXNzLnN0cmVuZ3RoID0gcy5ibG9vbUVuYWJsZWQgPyAwLjM0IDogMC4wO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVTZXR0aW5ncyhwYXRjaDogUGFydGlhbDxHYW1lU2V0dGluZ3M+KTogdm9pZCB7XG4gICAgdGhpcy5zYXZlLnNldHRpbmdzID0geyAuLi50aGlzLnNhdmUuc2V0dGluZ3MsIC4uLnBhdGNoIH07XG4gICAgdGhpcy5hcHBseVNldHRpbmdzKHRoaXMuc2F2ZS5zZXR0aW5ncyk7XG4gICAgdGhpcy5odWQuc2V0U2F2ZURhdGEodGhpcy5zYXZlKTtcbiAgICB2b2lkIHRoaXMucGVyc2lzdFNhdmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgc2VsZWN0RXZvbHV0aW9uUGF0aChwYXRoOiBFdm9sdXRpb25QYXRoKTogdm9pZCB7XG4gICAgdGhpcy5zYXZlLmV2b2x1dGlvblBhdGggPSBwYXRoO1xuICAgIHRoaXMucGxheWVyLmFwcGx5UGF0aFN0YXRzKHBhdGgpO1xuICAgIHRoaXMuaHVkLnNldFNhdmVEYXRhKHRoaXMuc2F2ZSk7XG4gICAgdm9pZCB0aGlzLnBlcnNpc3RTYXZlKCk7XG4gIH1cblxuICBwcml2YXRlIGF3YXJkWHBBbmRTY29yZSh4cEdhaW46IG51bWJlciwgc2NvcmVHYWluOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLnNjb3JlICs9IHNjb3JlR2FpbjtcbiAgICB0aGlzLnNhdmUueHAgKz0geHBHYWluO1xuICAgIHdoaWxlICh0aGlzLnNhdmUueHAgPj0gdGhpcy5zYXZlLmxldmVsICogNTAwKSB7XG4gICAgICB0aGlzLnNhdmUueHAgLT0gdGhpcy5zYXZlLmxldmVsICogNTAwO1xuICAgICAgdGhpcy5zYXZlLmxldmVsKys7XG4gICAgICB0aGlzLmh1ZC5zaG93QWxlcnQoYExFVkVMIFVQISBWQU5HVUFSRCBMRVZFTCAke3RoaXMuc2F2ZS5sZXZlbH1gLCAyLjYpO1xuICAgIH1cbiAgICBpZiAodGhpcy5zY29yZSA+IHRoaXMuc2F2ZS5oaWdoU2NvcmUpIHtcbiAgICAgIHRoaXMuc2F2ZS5oaWdoU2NvcmUgPSBNYXRoLmZsb29yKHRoaXMuc2NvcmUpO1xuICAgIH1cbiAgICB0aGlzLmh1ZC5zZXRTYXZlRGF0YSh0aGlzLnNhdmUpO1xuICB9XG5cbiAgcHJpdmF0ZSBhcHBseVdvcmxkQXRtb3NwaGVyZSh3b3JsZDogJ2hhdmVuJyB8ICdpbXBhY3QnKTogdm9pZCB7XG4gICAgaWYgKHdvcmxkID09PSAnaGF2ZW4nKSB7XG4gICAgICB0aGlzLnNreS5tYXRlcmlhbC51bmlmb3Jtcy51WmVuaXRoLnZhbHVlLnNldCgnIzBlMjI0NCcpO1xuICAgICAgdGhpcy5za3kubWF0ZXJpYWwudW5pZm9ybXMudUhvcml6b24udmFsdWUuc2V0KCcjMzg2Mjg1Jyk7XG4gICAgICB0aGlzLnNreS5tYXRlcmlhbC51bmlmb3Jtcy51R3JvdW5kLnZhbHVlLnNldCgnIzEwMTgyNCcpO1xuICAgICAgdGhpcy5mb2cuY29sb3Iuc2V0KCcjMjAzNDRjJyk7XG4gICAgICB0aGlzLmZvZy5kZW5zaXR5ID0gMC4wMDY1O1xuICAgICAgdGhpcy5oZW1pTGlnaHQuY29sb3Iuc2V0SGV4KDB4OTRkMmZmKTtcbiAgICAgIHRoaXMuaGVtaUxpZ2h0Lmdyb3VuZENvbG9yLnNldEhleCgweDI4MzQ0Nyk7XG4gICAgICB0aGlzLmhlbWlMaWdodC5pbnRlbnNpdHkgPSAxLjQ7XG4gICAgICB0aGlzLnN1bkxpZ2h0LmNvbG9yLnNldEhleCgweGZmZjBkYik7XG4gICAgICB0aGlzLnN1bkxpZ2h0LmludGVuc2l0eSA9IDIuNDtcbiAgICAgIHRoaXMucmltTGlnaHQuY29sb3Iuc2V0SGV4KDB4MmRlMmZmKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5za3kubWF0ZXJpYWwudW5pZm9ybXMudVplbml0aC52YWx1ZS5zZXQoJyMxZTEyMWUnKTtcbiAgICAgIHRoaXMuc2t5Lm1hdGVyaWFsLnVuaWZvcm1zLnVIb3Jpem9uLnZhbHVlLnNldCgnIzhmM2QyMicpO1xuICAgICAgdGhpcy5za3kubWF0ZXJpYWwudW5pZm9ybXMudUdyb3VuZC52YWx1ZS5zZXQoJyMxODBmMTInKTtcbiAgICAgIHRoaXMuZm9nLmNvbG9yLnNldCgnIzRjMjQxYicpO1xuICAgICAgdGhpcy5mb2cuZGVuc2l0eSA9IDAuMDA4NTtcbiAgICAgIHRoaXMuaGVtaUxpZ2h0LmNvbG9yLnNldEhleCgweGZmYjQ4YSk7XG4gICAgICB0aGlzLmhlbWlMaWdodC5ncm91bmRDb2xvci5zZXRIZXgoMHgyZDFmMjYpO1xuICAgICAgdGhpcy5oZW1pTGlnaHQuaW50ZW5zaXR5ID0gMS4zO1xuICAgICAgdGhpcy5zdW5MaWdodC5jb2xvci5zZXRIZXgoMHhmZmM5OWUpO1xuICAgICAgdGhpcy5zdW5MaWdodC5pbnRlbnNpdHkgPSAyLjU1O1xuICAgICAgdGhpcy5yaW1MaWdodC5jb2xvci5zZXRIZXgoMHhmZjZiMmUpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBlbnRlcldvcmxkKHdvcmxkOiAnaGF2ZW4nIHwgJ2ltcGFjdCcpOiB2b2lkIHtcbiAgICB0aGlzLnNvdW5kLnVubG9jaygpO1xuICAgIHRoaXMuYWN0aXZlV29ybGQgPSB3b3JsZDtcbiAgICB0aGlzLnNjcmVlbiA9ICdwbGF5aW5nJztcbiAgICB0aGlzLmFiaWxpdGllcy5jbGVhcldvcmxkRWZmZWN0cygpO1xuICAgIHRoaXMuZW5lbWllcy5jbGVhcigpO1xuXG4gICAgaWYgKHdvcmxkID09PSAnaGF2ZW4nKSB7XG4gICAgICB0aGlzLmhhdmVuV29ybGQuZ3JvdXAudmlzaWJsZSA9IHRydWU7XG4gICAgICB0aGlzLmltcGFjdFdvcmxkLmdyb3VwLnZpc2libGUgPSBmYWxzZTtcbiAgICAgIHRoaXMubWlzc2lvblBoYXNlID0gJ2hhdmVuX2V4cGxvcmUnO1xuICAgICAgdGhpcy5wbGF5ZXIucmVzZXRGb3JXb3JsZChuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAyMiksIHRoaXMuc2F2ZS5ldm9sdXRpb25QYXRoLCB0cnVlKTtcbiAgICAgIHRoaXMuYXBwbHlXb3JsZEF0bW9zcGhlcmUoJ2hhdmVuJyk7XG4gICAgICB0aGlzLnNvdW5kLnBsYXlCZ20oJ2JnbV9oYXZlbicpO1xuICAgICAgdGhpcy5odWQuc2hvd0FsZXJ0KCdUSEUgTEFTVCBIQVZFTiAvLyBDRU5UUkFMIFNBTkNUVUFSWScsIDIuNCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIFJlYnVpbGQgZnJlc2ggSW1wYWN0IHdvcmxkIHN0YXRlIGNsZWFubHlcbiAgICAgIHRoaXMuc2NlbmUucmVtb3ZlKHRoaXMuaW1wYWN0V29ybGQuZ3JvdXApO1xuICAgICAgdGhpcy5pbXBhY3RXb3JsZCA9IGNyZWF0ZUltcGFjdFdvcmxkKHRoaXMuYXNzZXRzKTtcbiAgICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuaW1wYWN0V29ybGQuZ3JvdXApO1xuICAgICAgdGhpcy5oYXZlbldvcmxkLmdyb3VwLnZpc2libGUgPSBmYWxzZTtcbiAgICAgIHRoaXMuaW1wYWN0V29ybGQuZ3JvdXAudmlzaWJsZSA9IHRydWU7XG5cbiAgICAgIHRoaXMubWlzc2lvblBoYXNlID0gJ2ltcGFjdF9yZWxheXMnO1xuICAgICAgdGhpcy5zY29yZSA9IDA7XG4gICAgICB0aGlzLm1ldGVvclRpbWVyID0gMy41O1xuICAgICAgdGhpcy53YXZlU3Bhd25UaW1lciA9IDQuMDtcbiAgICAgIHRoaXMucGxheWVyLnJlc2V0Rm9yV29ybGQobmV3IFRIUkVFLlZlY3RvcjMoMCwgMCwgNDQpLCB0aGlzLnNhdmUuZXZvbHV0aW9uUGF0aCwgdHJ1ZSk7XG4gICAgICB0aGlzLmFwcGx5V29ybGRBdG1vc3BoZXJlKCdpbXBhY3QnKTtcbiAgICAgIHRoaXMuc291bmQucGxheUJnbSgnYmdtX2ltcGFjdCcpO1xuICAgICAgdGhpcy5odWQuc2hvd0FsZXJ0KCdDSEFQVEVSIDE6IFRIRSBGQUxMSU5HIFdPUkxEIFx1MjAxNCBTVEFCSUxJWkUgMyBSRUxBWVMnLCAzLjQpO1xuXG4gICAgICAvLyBTcGF3biBpbml0aWFsIFN5bWJpb3RlIGRlZmVuZGVycyBuZWFyIHJlbGF5c1xuICAgICAgdGhpcy5lbmVtaWVzLnNwYXduKCdzdGFsa2VyJywgbmV3IFRIUkVFLlZlY3RvcjMoLTI4LCAwLCAtMTQpKTtcbiAgICAgIHRoaXMuZW5lbWllcy5zcGF3bignc3RhbGtlcicsIG5ldyBUSFJFRS5WZWN0b3IzKC0zNCwgMCwgLTI0KSk7XG4gICAgICB0aGlzLmVuZW1pZXMuc3Bhd24oJ2JydXRlJywgbmV3IFRIUkVFLlZlY3RvcjMoMCwgMCwgLTM0KSk7XG4gICAgICB0aGlzLmVuZW1pZXMuc3Bhd24oJ3N0YWxrZXInLCBuZXcgVEhSRUUuVmVjdG9yMygyOCwgMCwgLTE0KSk7XG4gICAgfVxuXG4gICAgdGhpcy5odWQuc2hvd0dhbWVwbGF5SHVkKCk7XG4gICAgdGhpcy5lbmFibGVUb3VjaENvbnRyb2xzKHRydWUpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIGVuYWJsZVRvdWNoQ29udHJvbHMoYWN0aXZlOiBib29sZWFuKTogdm9pZCB7XG4gICAgaWYgKCFhY3RpdmUpIHtcbiAgICAgIHNldFRvdWNoQ29udHJvbHMobnVsbCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHNldFRvdWNoQ29udHJvbHMoe1xuICAgICAgZHBhZDogJ3dhc2QnLFxuICAgICAgYTogeyBsYWJlbDogJ0FUSycsIGtleTogJ0tleUonIH0sXG4gICAgICBiOiB7IGxhYmVsOiAnSlVNUCcsIGtleTogJ1NwYWNlJyB9LFxuICAgICAgeDogeyBsYWJlbDogJ0RBU0gnLCBrZXk6ICdEaWdpdDUnIH0sXG4gICAgICB5OiB7IGxhYmVsOiAnUFVMU0UnLCBrZXk6ICdEaWdpdDMnIH0sXG4gICAgICBsb29rOiAoZHgsIGR5KSA9PiB7XG4gICAgICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG4gICAgICAgIGNvbnN0IHNlbnMgPSAwLjAwNDUgKiB0aGlzLnNhdmUuc2V0dGluZ3MubW91c2VTZW5zaXRpdml0eTtcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2FtWWF3IC09IGR4ICogc2VucztcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2FtUGl0Y2ggPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAodGhpcy5wbGF5ZXIuY2FtUGl0Y2ggKyBkeSAqIHNlbnMsIC0wLjI1LCAwLjk1KTtcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHBhdXNlR2FtZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJykgcmV0dXJuO1xuICAgIHRoaXMuc2NyZWVuID0gJ3BhdXNlZCc7XG4gICAgdGhpcy5yZWxlYXNlUG9pbnRlckxvY2soKTtcbiAgICB0aGlzLmVuYWJsZVRvdWNoQ29udHJvbHMoZmFsc2UpO1xuICAgIHRoaXMuaHVkLm9wZW5QYXVzZU1vZGFsKHRoaXMuYWN0aXZlV29ybGQpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIHJlc3VtZUdhbWUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGF1c2VkJykgcmV0dXJuO1xuICAgIHRoaXMuc2NyZWVuID0gJ3BsYXlpbmcnO1xuICAgIHRoaXMuaHVkLmNsb3NlTW9kYWwoKTtcbiAgICB0aGlzLmVuYWJsZVRvdWNoQ29udHJvbHModHJ1ZSk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmV0dXJuVG9UaXRsZSgpOiB2b2lkIHtcbiAgICB0aGlzLnNjcmVlbiA9ICd0aXRsZSc7XG4gICAgdGhpcy5yZWxlYXNlUG9pbnRlckxvY2soKTtcbiAgICB0aGlzLmVuYWJsZVRvdWNoQ29udHJvbHMoZmFsc2UpO1xuICAgIHRoaXMuaGF2ZW5Xb3JsZC5ncm91cC52aXNpYmxlID0gdHJ1ZTtcbiAgICB0aGlzLmltcGFjdFdvcmxkLmdyb3VwLnZpc2libGUgPSBmYWxzZTtcbiAgICB0aGlzLmFjdGl2ZVdvcmxkID0gJ2hhdmVuJztcbiAgICB0aGlzLmFwcGx5V29ybGRBdG1vc3BoZXJlKCdoYXZlbicpO1xuICAgIHRoaXMuaHVkLnNob3dNYWluTWVudSgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIHJlbGVhc2VQb2ludGVyTG9jaygpOiB2b2lkIHtcbiAgICBpZiAoZG9jdW1lbnQucG9pbnRlckxvY2tFbGVtZW50ID09PSB0aGlzLmNhbnZhcykge1xuICAgICAgZG9jdW1lbnQuZXhpdFBvaW50ZXJMb2NrPy4oKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHBlcmZvcm1QcmltYXJ5QXR0YWNrKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMuaHVkLmlzRGlhbG9ndWVPcGVuKCkpIHJldHVybjtcbiAgICBpZiAoIXRoaXMucGxheWVyLnRyaWdnZXJQcmltYXJ5QXR0YWNrKCkpIHJldHVybjtcblxuICAgIHRoaXMuc291bmQucGxheUF0dGFjayh0aGlzLnBsYXllci5jb21ib1N0ZXApO1xuICAgIGNvbnN0IGRtZ011bHQgPSB0aGlzLnBsYXllci5nZXREYW1hZ2VNdWx0aXBsaWVyKHRoaXMuc2F2ZS5ldm9sdXRpb25QYXRoKTtcbiAgICBjb25zdCBiYXNlRG1nID0gMjQgKiBkbWdNdWx0O1xuICAgIGNvbnN0IGZ3ZCA9IHRoaXMucGxheWVyLmdldEZvcndhcmREaXJlY3Rpb24oKTtcbiAgICBjb25zdCBhdHRhY2tDZW50ZXIgPSB0aGlzLnBsYXllci5wb3MuY2xvbmUoKS5hZGRTY2FsZWRWZWN0b3IoZndkLCAyLjIpO1xuXG4gICAgLy8gSGl0IG5lYXJieSBwaHlzaWNzIGRlYnJpc1xuICAgIGNvbnN0IGRlYnJpcyA9IHRoaXMuYWN0aXZlV29ybGQgPT09ICdoYXZlbicgPyB0aGlzLmhhdmVuV29ybGQuZGVicmlzIDogdGhpcy5pbXBhY3RXb3JsZC5kZWJyaXM7XG4gICAgZm9yIChjb25zdCBkIG9mIGRlYnJpcykge1xuICAgICAgaWYgKGQubWVzaC5wb3NpdGlvbi5kaXN0YW5jZVRvKGF0dGFja0NlbnRlcikgPCAzLjQpIHtcbiAgICAgICAgZC52ZWwuYWRkU2NhbGVkVmVjdG9yKGZ3ZCwgMTQpO1xuICAgICAgICBkLnZlbC55ID0gTWF0aC5tYXgoZC52ZWwueSwgNC41KTtcbiAgICAgICAgZC5yb3RWZWwuc2V0KDMsIDQsIDIpO1xuICAgICAgICBkLnRocm93bkJ5UGxheWVyID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBIaXQgZW5lbWllcyBpbiBhcmNcbiAgICBpZiAodGhpcy5hY3RpdmVXb3JsZCA9PT0gJ2ltcGFjdCcpIHtcbiAgICAgIGZvciAoY29uc3QgZSBvZiB0aGlzLmVuZW1pZXMuZW5lbWllcykge1xuICAgICAgICBpZiAoZS5kZWFkKSBjb250aW51ZTtcbiAgICAgICAgY29uc3QgZGlzdCA9IE1hdGguaHlwb3QoZS5wb3MueCAtIGF0dGFja0NlbnRlci54LCBlLnBvcy56IC0gYXR0YWNrQ2VudGVyLnopO1xuICAgICAgICBpZiAoZGlzdCA8IGUucmFkaXVzICsgMy4wKSB7XG4gICAgICAgICAgLy8gV2Vhay1wb2ludCBjcml0IGJvbnVzIG9uIEJvc3Mgd2hlbiBhaXJib3JuZSBvciBoaXR0aW5nIGZyb250IGNvcmVcbiAgICAgICAgICBjb25zdCBpc0Jvc3NDcml0ID0gZS5raW5kID09PSAnYmVoZW1vdGgnICYmICh0aGlzLnBsYXllci5wb3MueSA+IDAuNyB8fCBlLmxpZnRlZFRpbWVyID4gMCk7XG4gICAgICAgICAgY29uc3QgZG1nID0gaXNCb3NzQ3JpdCA/IGJhc2VEbWcgKiAxLjg1IDogYmFzZURtZztcbiAgICAgICAgICBjb25zdCBraWxsZWQgPSB0aGlzLmVuZW1pZXMuZGFtYWdlRW5lbXkoZSwgZG1nLCBmd2QsIDkpO1xuICAgICAgICAgIHRoaXMuc291bmQucGxheUhpdChpc0Jvc3NDcml0KTtcbiAgICAgICAgICB0aGlzLmNhbVNoYWtlID0gTWF0aC5tYXgodGhpcy5jYW1TaGFrZSwgaXNCb3NzQ3JpdCA/IDAuMjUgOiAwLjEyKTtcblxuICAgICAgICAgIC8vIFN5bWJpb3RlIGxpZmUtc3RlYWwgd2hlbiBjb3JydXB0ZWQgb3IgU3ltYmlvdGUgcGF0aFxuICAgICAgICAgIGlmICh0aGlzLnNhdmUuZXZvbHV0aW9uUGF0aCA9PT0gJ3N5bWJpb3RlJyB8fCB0aGlzLnBsYXllci5nZXRJbmZlY3Rpb25TdGFnZSgpID49IDQpIHtcbiAgICAgICAgICAgIHRoaXMucGxheWVyLmhwID0gTWF0aC5taW4odGhpcy5wbGF5ZXIubWF4SHAsIHRoaXMucGxheWVyLmhwICsgNCk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgaWYgKGtpbGxlZCkgdGhpcy5oYW5kbGVFbmVteUtpbGxlZChlLmtpbmQsIGUucG9zKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBjYXN0QWJpbGl0eShzbG90OiBudW1iZXIpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJyB8fCB0aGlzLmh1ZC5pc0RpYWxvZ3VlT3BlbigpKSByZXR1cm4gZmFsc2U7XG4gICAgY29uc3QgZGVicmlzID0gdGhpcy5hY3RpdmVXb3JsZCA9PT0gJ2hhdmVuJyA/IHRoaXMuaGF2ZW5Xb3JsZC5kZWJyaXMgOiB0aGlzLmltcGFjdFdvcmxkLmRlYnJpcztcbiAgICBjb25zdCBvayA9IHRoaXMuYWJpbGl0aWVzLmNhc3QoXG4gICAgICBzbG90LFxuICAgICAgdGhpcy5wbGF5ZXIsXG4gICAgICB0aGlzLnNhdmUuZXZvbHV0aW9uUGF0aCxcbiAgICAgIGRlYnJpcyxcbiAgICAgIHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnID8gdGhpcy5lbmVtaWVzIDogbnVsbCxcbiAgICAgIHtcbiAgICAgICAgb25Tb3VuZDogKHMpID0+IHRoaXMuc291bmQucGxheUFiaWxpdHkocyksXG4gICAgICAgIG9uU2hvY2t3YXZlOiAocG9zLCBjb2xvciwgbWF4UmFkaXVzKSA9PiB7XG4gICAgICAgICAgaWYgKHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnKSB7XG4gICAgICAgICAgICB0aGlzLmltcGFjdFdvcmxkLnNwYXduU2hvY2t3YXZlKHBvcywgY29sb3IsIG1heFJhZGl1cyk7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBvbkVuZW15S2lsbGVkOiAoa2luZCwgcG9zKSA9PiB0aGlzLmhhbmRsZUVuZW15S2lsbGVkKGtpbmQsIHBvcyksXG4gICAgICAgIG9uQ2FtZXJhU2hha2U6IChhbXQpID0+IHtcbiAgICAgICAgICB0aGlzLmNhbVNoYWtlID0gTWF0aC5tYXgodGhpcy5jYW1TaGFrZSwgYW10KTtcbiAgICAgICAgfSxcbiAgICAgIH1cbiAgICApO1xuICAgIGlmIChvaykge1xuICAgICAgdGhpcy5tdWx0aXBsYXllci5icm9hZGNhc3RBYmlsaXR5Q2FzdChzbG90LCB7XG4gICAgICAgIHg6IHRoaXMucGxheWVyLnBvcy54LFxuICAgICAgICB5OiB0aGlzLnBsYXllci5wb3MueSxcbiAgICAgICAgejogdGhpcy5wbGF5ZXIucG9zLnosXG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIG9rO1xuICB9XG5cbiAgcHJpdmF0ZSBwdXJnZUluZmVjdGlvbigpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJykgcmV0dXJuO1xuICAgIGlmICh0aGlzLnBsYXllci5pbmZlY3Rpb24gPD0gMSB8fCB0aGlzLnBsYXllci5lbmVyZ3kgPCAzMCkgcmV0dXJuO1xuICAgIHRoaXMucGxheWVyLmVuZXJneSAtPSAzMDtcbiAgICB0aGlzLnBsYXllci5pbmZlY3Rpb24gPSBNYXRoLm1heCgwLCB0aGlzLnBsYXllci5pbmZlY3Rpb24gLSA0NSk7XG4gICAgdGhpcy5wbGF5ZXIuaHAgPSBNYXRoLm1pbih0aGlzLnBsYXllci5tYXhIcCwgdGhpcy5wbGF5ZXIuaHAgKyAxNSk7XG4gICAgdGhpcy5zb3VuZC5wbGF5UHVyZ2UoKTtcbiAgICBpZiAodGhpcy5hY3RpdmVXb3JsZCA9PT0gJ2ltcGFjdCcpIHtcbiAgICAgIHRoaXMuaW1wYWN0V29ybGQuc3Bhd25TaG9ja3dhdmUodGhpcy5wbGF5ZXIucG9zLCAweDMyZjU5YiwgNi4wKTtcbiAgICB9XG4gICAgdGhpcy5odWQuc2hvd0FsZXJ0KCdGUkFDVFVSRSBQVVJHRSBcdTIwMTQgU1lNQklPVEUgU1VQUFJFU1NFRCcsIDEuOCk7XG4gIH1cblxuICBwcml2YXRlIGhhbmRsZUVuZW15S2lsbGVkKGtpbmQ6IHN0cmluZywgcG9zOiBUSFJFRS5WZWN0b3IzKTogdm9pZCB7XG4gICAgaWYgKGtpbmQgPT09ICdiZWhlbW90aCcpIHtcbiAgICAgIHRoaXMubWlzc2lvblBoYXNlID0gJ2ltcGFjdF92aWN0b3J5JztcbiAgICAgIHRoaXMuc2F2ZS5ib3NzZXNEZWZlYXRlZCsrO1xuICAgICAgdGhpcy5hd2FyZFhwQW5kU2NvcmUoNjUwLCAyNTAwKTtcbiAgICAgIHRoaXMuc291bmQucGxheVZpY3RvcnkoKTtcbiAgICAgIHRoaXMuaW1wYWN0V29ybGQuc3Bhd25TaG9ja3dhdmUocG9zLCAweDMyZjU5YiwgMjIsIDEuMCk7XG4gICAgICB0aGlzLmNhbVNoYWtlID0gMC43O1xuICAgICAgdm9pZCB0aGlzLnBlcnNpc3RTYXZlKCk7XG4gICAgICB0aGlzLnNjcmVlbiA9ICdnYW1lb3Zlcic7XG4gICAgICB0aGlzLnJlbGVhc2VQb2ludGVyTG9jaygpO1xuICAgICAgdGhpcy5lbmFibGVUb3VjaENvbnRyb2xzKGZhbHNlKTtcbiAgICAgIHRoaXMuaHVkLm9wZW5FbmRNb2RhbCh0cnVlLCBNYXRoLmZsb29yKHRoaXMuc2NvcmUpLCAzKTtcbiAgICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gICAgfSBlbHNlIGlmIChraW5kID09PSAnYnJ1dGUnKSB7XG4gICAgICB0aGlzLmF3YXJkWHBBbmRTY29yZSg5MCwgMjUwKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5hd2FyZFhwQW5kU2NvcmUoNDAsIDEwMCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyQm9zc0VuY291bnRlcigpOiB2b2lkIHtcbiAgICB0aGlzLm1pc3Npb25QaGFzZSA9ICdpbXBhY3RfYm9zcyc7XG4gICAgY29uc3QgYm9zc1BvcyA9IHRoaXMuaW1wYWN0V29ybGQuY3JhdGVyQ2VudGVyLmNsb25lKCk7XG4gICAgdGhpcy5lbmVtaWVzLnNwYXduKCdiZWhlbW90aCcsIGJvc3NQb3MpO1xuICAgIHRoaXMuaW1wYWN0V29ybGQuc3Bhd25TaG9ja3dhdmUoYm9zc1BvcywgMHhmZjJlNWIsIDIwLCAwLjkpO1xuICAgIHRoaXMuc291bmQucGxheVN5bWJpb3RlUm9hcih0cnVlKTtcbiAgICB0aGlzLmNhbVNoYWtlID0gMC42NTtcbiAgICB0aGlzLmh1ZC5zaG93QWxlcnQoJ1dBUk5JTkc6IENPTE9TU0FMIFNZTUJJT1RFIEJFSEVNT1RIIEVNRVJHRUQhJywgNC4yKTtcbiAgfVxuXG4gIHByaXZhdGUgYmluZEV2ZW50cygpOiB2b2lkIHtcbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigncmVzaXplJywgKCkgPT4gdGhpcy5vblJlc2l6ZSgpKTtcblxuICAgIHRoaXMuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dGxvc3QnLCAoZSkgPT4ge1xuICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigndmlzaWJpbGl0eWNoYW5nZScsICgpID0+IHtcbiAgICAgIGlmIChkb2N1bWVudC5oaWRkZW4gJiYgdGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICB0aGlzLnBhdXNlR2FtZSgpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmxvY2tjaGFuZ2UnLCAoKSA9PiB7XG4gICAgICB0aGlzLnBvaW50ZXJMb2NrZWQgPSBkb2N1bWVudC5wb2ludGVyTG9ja0VsZW1lbnQgPT09IHRoaXMuY2FudmFzO1xuICAgIH0pO1xuXG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignbW91c2Vkb3duJywgKGUpID0+IHtcbiAgICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMuaHVkLmlzRGlhbG9ndWVPcGVuKCkpIHJldHVybjtcbiAgICAgIHRoaXMuc291bmQudW5sb2NrKCk7XG4gICAgICBpZiAoZS5idXR0b24gPT09IDApIHtcbiAgICAgICAgaWYgKCF0aGlzLnBvaW50ZXJMb2NrZWQgJiYgIXdpbmRvdy5tYXRjaE1lZGlhPy4oJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcykge1xuICAgICAgICAgIHRoaXMuY2FudmFzLnJlcXVlc3RQb2ludGVyTG9jaz8uKCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5wZXJmb3JtUHJpbWFyeUF0dGFjaygpO1xuICAgICAgfSBlbHNlIGlmIChlLmJ1dHRvbiA9PT0gMikge1xuICAgICAgICB0aGlzLmRyYWdnaW5nTG9vayA9IHRydWU7XG4gICAgICAgIHRoaXMubGFzdFBvaW50ZXJYID0gZS5jbGllbnRYO1xuICAgICAgICB0aGlzLmxhc3RQb2ludGVyWSA9IGUuY2xpZW50WTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdtb3VzZXVwJywgKCkgPT4ge1xuICAgICAgdGhpcy5kcmFnZ2luZ0xvb2sgPSBmYWxzZTtcbiAgICB9KTtcblxuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdtb3VzZW1vdmUnLCAoZSkgPT4ge1xuICAgICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5odWQuaXNEaWFsb2d1ZU9wZW4oKSkgcmV0dXJuO1xuICAgICAgY29uc3Qgc2VucyA9IDAuMDAyNCAqIHRoaXMuc2F2ZS5zZXR0aW5ncy5tb3VzZVNlbnNpdGl2aXR5O1xuICAgICAgaWYgKHRoaXMucG9pbnRlckxvY2tlZCkge1xuICAgICAgICB0aGlzLnBsYXllci5jYW1ZYXcgLT0gZS5tb3ZlbWVudFggKiBzZW5zO1xuICAgICAgICB0aGlzLnBsYXllci5jYW1QaXRjaCA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcChcbiAgICAgICAgICB0aGlzLnBsYXllci5jYW1QaXRjaCArIGUubW92ZW1lbnRZICogc2VucyxcbiAgICAgICAgICAtMC4yNSxcbiAgICAgICAgICAwLjk1XG4gICAgICAgICk7XG4gICAgICB9IGVsc2UgaWYgKHRoaXMuZHJhZ2dpbmdMb29rKSB7XG4gICAgICAgIGNvbnN0IGR4ID0gZS5jbGllbnRYIC0gdGhpcy5sYXN0UG9pbnRlclg7XG4gICAgICAgIGNvbnN0IGR5ID0gZS5jbGllbnRZIC0gdGhpcy5sYXN0UG9pbnRlclk7XG4gICAgICAgIHRoaXMubGFzdFBvaW50ZXJYID0gZS5jbGllbnRYO1xuICAgICAgICB0aGlzLmxhc3RQb2ludGVyWSA9IGUuY2xpZW50WTtcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2FtWWF3IC09IGR4ICogc2VucyAqIDEuNDtcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2FtUGl0Y2ggPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAoXG4gICAgICAgICAgdGhpcy5wbGF5ZXIuY2FtUGl0Y2ggKyBkeSAqIHNlbnMgKiAxLjQsXG4gICAgICAgICAgLTAuMjUsXG4gICAgICAgICAgMC45NVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignY29udGV4dG1lbnUnLCAoZSkgPT4gZS5wcmV2ZW50RGVmYXVsdCgpKTtcblxuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnJlcGVhdCkgcmV0dXJuO1xuICAgICAgdGhpcy5rZXlzLmFkZChlLmNvZGUpO1xuXG4gICAgICBpZiAoZS5jb2RlID09PSAnRXNjYXBlJyB8fCBlLmNvZGUgPT09ICdLZXlQJykge1xuICAgICAgICBpZiAodGhpcy5odWQuaXNEaWFsb2d1ZU9wZW4oKSkge1xuICAgICAgICAgIHRoaXMuaHVkLmNsb3NlRGlhbG9ndWUoKTtcbiAgICAgICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnKSB7XG4gICAgICAgICAgdGhpcy5wYXVzZUdhbWUoKTtcbiAgICAgICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BhdXNlZCcpIHtcbiAgICAgICAgICB0aGlzLnJlc3VtZUdhbWUoKTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG5cbiAgICAgIGlmICh0aGlzLmh1ZC5pc0RpYWxvZ3VlT3BlbigpKSB7XG4gICAgICAgIGlmIChlLmNvZGUgPT09ICdLZXlFJyB8fCBlLmNvZGUgPT09ICdTcGFjZScgfHwgZS5jb2RlID09PSAnRW50ZXInKSB7XG4gICAgICAgICAgdGhpcy5odWQuYWR2YW5jZURpYWxvZ3VlKCk7XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuXG4gICAgICBpZiAoZS5jb2RlID09PSAnU3BhY2UnKSB0aGlzLmp1bXBQcmVzc2VkID0gdHJ1ZTtcbiAgICAgIGlmIChlLmNvZGUgPT09ICdLZXlKJykgdGhpcy5wZXJmb3JtUHJpbWFyeUF0dGFjaygpO1xuICAgICAgaWYgKGUuY29kZSA9PT0gJ0tleUMnKSB0aGlzLnB1cmdlSW5mZWN0aW9uKCk7XG5cbiAgICAgIC8vIENvbnRleHQgaW50ZXJhY3Rpb24gW0VdIHRha2VzIHByaW9yaXR5IG92ZXIgRW5lcmd5IFB1bHNlIFtFXVxuICAgICAgaWYgKGUuY29kZSA9PT0gJ0tleUUnKSB7XG4gICAgICAgIGlmICh0aGlzLmN1cnJlbnRJbnRlcmFjdEFjdGlvbikge1xuICAgICAgICAgIHRoaXMuY3VycmVudEludGVyYWN0QWN0aW9uKCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgdGhpcy5jYXN0QWJpbGl0eSgzKTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIC8vIDggRnJhY3R1cmUgQWJpbGl0aWVzXG4gICAgICBpZiAoZS5jb2RlID09PSAnRGlnaXQxJyB8fCBlLmNvZGUgPT09ICdLZXlRJykgdGhpcy5jYXN0QWJpbGl0eSgxKTtcbiAgICAgIGVsc2UgaWYgKGUuY29kZSA9PT0gJ0RpZ2l0MicpIHRoaXMuY2FzdEFiaWxpdHkoMik7XG4gICAgICBlbHNlIGlmIChlLmNvZGUgPT09ICdEaWdpdDMnKSB0aGlzLmNhc3RBYmlsaXR5KDMpO1xuICAgICAgZWxzZSBpZiAoZS5jb2RlID09PSAnRGlnaXQ0JyB8fCBlLmNvZGUgPT09ICdLZXlSJykgdGhpcy5jYXN0QWJpbGl0eSg0KTtcbiAgICAgIGVsc2UgaWYgKGUuY29kZSA9PT0gJ0RpZ2l0NScgfHwgZS5jb2RlID09PSAnS2V5RicpIHRoaXMuY2FzdEFiaWxpdHkoNSk7XG4gICAgICBlbHNlIGlmIChlLmNvZGUgPT09ICdEaWdpdDYnKSB0aGlzLmNhc3RBYmlsaXR5KDYpO1xuICAgICAgZWxzZSBpZiAoZS5jb2RlID09PSAnRGlnaXQ3JykgdGhpcy5jYXN0QWJpbGl0eSg3KTtcbiAgICAgIGVsc2UgaWYgKGUuY29kZSA9PT0gJ0RpZ2l0OCcgfHwgZS5jb2RlID09PSAnS2V5VCcpIHRoaXMuY2FzdEFiaWxpdHkoOCk7XG4gICAgfSk7XG5cbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigna2V5dXAnLCAoZSkgPT4ge1xuICAgICAgdGhpcy5rZXlzLmRlbGV0ZShlLmNvZGUpO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBvblJlc2l6ZSgpOiB2b2lkIHtcbiAgICBjb25zdCB3ID0gd2luZG93LmlubmVyV2lkdGg7XG4gICAgY29uc3QgaCA9IE1hdGgubWF4KDEsIHdpbmRvdy5pbm5lckhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gICAgdGhpcy5jb21wb3Nlci5zZXRTaXplKHcsIGgpO1xuICAgIHRoaXMuYmxvb21QYXNzLnNldFNpemUoTWF0aC5mbG9vcih3ICogMC41KSwgTWF0aC5mbG9vcihoICogMC41KSk7XG4gIH1cblxuICBwcml2YXRlIHBvbGxHYW1lcGFkKGR0OiBudW1iZXIpOiB7IG1vdmVYOiBudW1iZXI7IG1vdmVaOiBudW1iZXI7IHNwcmludDogYm9vbGVhbjsganVtcDogYm9vbGVhbiB9IHtcbiAgICBsZXQgbW92ZVggPSAwO1xuICAgIGxldCBtb3ZlWiA9IDA7XG4gICAgbGV0IHNwcmludCA9IGZhbHNlO1xuICAgIGxldCBqdW1wID0gZmFsc2U7XG5cbiAgICBjb25zdCBwYWRzID0gbmF2aWdhdG9yLmdldEdhbWVwYWRzPy4oKSA/PyBbXTtcbiAgICBjb25zdCBncCA9IHBhZHNbMF07XG4gICAgaWYgKGdwKSB7XG4gICAgICBpZiAoTWF0aC5hYnMoZ3AuYXhlc1swXSA/PyAwKSA+IDAuMTgpIG1vdmVYICs9IGdwLmF4ZXNbMF07XG4gICAgICBpZiAoTWF0aC5hYnMoZ3AuYXhlc1sxXSA/PyAwKSA+IDAuMTgpIG1vdmVaICs9IGdwLmF4ZXNbMV07XG4gICAgICBpZiAoTWF0aC5hYnMoZ3AuYXhlc1syXSA/PyAwKSA+IDAuMTgpIHRoaXMucGxheWVyLmNhbVlhdyAtPSBncC5heGVzWzJdICogZHQgKiAyLjQ7XG4gICAgICBpZiAoTWF0aC5hYnMoZ3AuYXhlc1szXSA/PyAwKSA+IDAuMTgpIHtcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2FtUGl0Y2ggPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAoXG4gICAgICAgICAgdGhpcy5wbGF5ZXIuY2FtUGl0Y2ggKyBncC5heGVzWzNdICogZHQgKiAxLjgsXG4gICAgICAgICAgLTAuMjUsXG4gICAgICAgICAgMC45NVxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgaWYgKGdwLmJ1dHRvbnNbMF0/LnByZXNzZWQpIGp1bXAgPSB0cnVlO1xuICAgICAgaWYgKGdwLmJ1dHRvbnNbMTBdPy5wcmVzc2VkIHx8IGdwLmJ1dHRvbnNbNl0/LnByZXNzZWQpIHNwcmludCA9IHRydWU7XG4gICAgICBpZiAoZ3AuYnV0dG9uc1syXT8ucHJlc3NlZCB8fCBncC5idXR0b25zWzddPy5wcmVzc2VkKSB0aGlzLnBlcmZvcm1QcmltYXJ5QXR0YWNrKCk7XG4gICAgfVxuICAgIHJldHVybiB7IG1vdmVYLCBtb3ZlWiwgc3ByaW50LCBqdW1wIH07XG4gIH1cblxuICBwcml2YXRlIHN0ZXBTaW11bGF0aW9uKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmVsYXBzZWQgKz0gZHQ7XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICd0aXRsZScpIHtcbiAgICAgIC8vIExpdmUgYW5pbWF0ZWQgY2FtZXJhIG9yYml0IGFyb3VuZCBUaGUgTGFzdCBIYXZlbiBTcGlyZSBvbiB0aXRsZSBzY3JlZW5cbiAgICAgIHRoaXMuaGF2ZW5Xb3JsZC51cGRhdGUoZHQsIHRoaXMuZWxhcHNlZCk7XG4gICAgICBjb25zdCBhbmcgPSB0aGlzLmVsYXBzZWQgKiAwLjE0O1xuICAgICAgdGhpcy5jYW1lcmEucG9zaXRpb24uc2V0KE1hdGguc2luKGFuZykgKiAyOSwgMTEuNSwgTWF0aC5jb3MoYW5nKSAqIDI5KTtcbiAgICAgIHRoaXMuY2FtZXJhLmxvb2tBdCgwLCA1LjIsIC0zKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJykgcmV0dXJuO1xuXG4gICAgY29uc3QgZ3AgPSB0aGlzLnBvbGxHYW1lcGFkKGR0KTtcbiAgICBsZXQgbW92ZVggPSBncC5tb3ZlWDtcbiAgICBsZXQgbW92ZVogPSBncC5tb3ZlWjtcbiAgICBpZiAoIXRoaXMuaHVkLmlzRGlhbG9ndWVPcGVuKCkpIHtcbiAgICAgIGlmICh0aGlzLmtleXMuaGFzKCdLZXlBJykgfHwgdGhpcy5rZXlzLmhhcygnQXJyb3dMZWZ0JykpIG1vdmVYIC09IDE7XG4gICAgICBpZiAodGhpcy5rZXlzLmhhcygnS2V5RCcpIHx8IHRoaXMua2V5cy5oYXMoJ0Fycm93UmlnaHQnKSkgbW92ZVggKz0gMTtcbiAgICAgIGlmICh0aGlzLmtleXMuaGFzKCdLZXlXJykgfHwgdGhpcy5rZXlzLmhhcygnQXJyb3dVcCcpKSBtb3ZlWiAtPSAxO1xuICAgICAgaWYgKHRoaXMua2V5cy5oYXMoJ0tleVMnKSB8fCB0aGlzLmtleXMuaGFzKCdBcnJvd0Rvd24nKSkgbW92ZVogKz0gMTtcbiAgICB9XG4gICAgY29uc3Qgc3ByaW50ID0gZ3Auc3ByaW50IHx8IHRoaXMua2V5cy5oYXMoJ1NoaWZ0TGVmdCcpIHx8IHRoaXMua2V5cy5oYXMoJ1NoaWZ0UmlnaHQnKTtcbiAgICBjb25zdCBqdW1wID0gZ3AuanVtcCB8fCB0aGlzLmp1bXBQcmVzc2VkO1xuICAgIHRoaXMuanVtcFByZXNzZWQgPSBmYWxzZTtcblxuICAgIGNvbnN0IG9ic3RhY2xlcyA9XG4gICAgICB0aGlzLmFjdGl2ZVdvcmxkID09PSAnaGF2ZW4nID8gdGhpcy5oYXZlbldvcmxkLm9ic3RhY2xlcyA6IHRoaXMuaW1wYWN0V29ybGQub2JzdGFjbGVzO1xuICAgIGNvbnN0IGRlYnJpcyA9XG4gICAgICB0aGlzLmFjdGl2ZVdvcmxkID09PSAnaGF2ZW4nID8gdGhpcy5oYXZlbldvcmxkLmRlYnJpcyA6IHRoaXMuaW1wYWN0V29ybGQuZGVicmlzO1xuICAgIGNvbnN0IGJvdW5kcyA9XG4gICAgICB0aGlzLmFjdGl2ZVdvcmxkID09PSAnaGF2ZW4nXG4gICAgICAgID8gKHsgdHlwZTogJ2NpcmNsZScsIHJhZGl1czogdGhpcy5oYXZlbldvcmxkLmFyZW5hUmFkaXVzIH0gYXMgY29uc3QpXG4gICAgICAgIDogKHsgdHlwZTogJ2JveCcsIGhhbGY6IHRoaXMuaW1wYWN0V29ybGQuYXJlbmFIYWxmU2l6ZSB9IGFzIGNvbnN0KTtcblxuICAgIHRoaXMucGxheWVyLnVwZGF0ZShcbiAgICAgIGR0LFxuICAgICAgdGhpcy5lbGFwc2VkLFxuICAgICAgeyBtb3ZlWCwgbW92ZVosIHNwcmludCwganVtcCB9LFxuICAgICAgdGhpcy5zYXZlLmV2b2x1dGlvblBhdGgsXG4gICAgICBvYnN0YWNsZXMsXG4gICAgICB0aGlzLmFiaWxpdGllcy5hcmNoaXRlY3RCbG9ja3MsXG4gICAgICBib3VuZHMsXG4gICAgICAoaXNTcHJpbnRpbmcpID0+IHRoaXMuc291bmQucGxheUZvb3RzdGVwKGlzU3ByaW50aW5nKSxcbiAgICAgICgpID0+IHRoaXMuc291bmQucGxheUp1bXAoKVxuICAgICk7XG5cbiAgICAvLyBVcGRhdGUgRnJhY3R1cmUgYWJpbGl0aWVzICYgZGVicmlzIHBoeXNpY3NcbiAgICB0aGlzLmFiaWxpdGllcy51cGRhdGUoXG4gICAgICBkdCxcbiAgICAgIHRoaXMucGxheWVyLFxuICAgICAgZGVicmlzLFxuICAgICAgdGhpcy5hY3RpdmVXb3JsZCA9PT0gJ2ltcGFjdCcgPyB0aGlzLmVuZW1pZXMgOiBudWxsLFxuICAgICAgKGtpbmQsIHBvcykgPT4gdGhpcy5oYW5kbGVFbmVteUtpbGxlZChraW5kLCBwb3MpLFxuICAgICAgKCkgPT4gdGhpcy5zb3VuZC5wbGF5QWJpbGl0eSgyKVxuICAgICk7XG5cbiAgICAvLyBXb3JsZC1zcGVjaWZpYyBzaW11bGF0aW9uXG4gICAgbGV0IGludGVyYWN0VGV4dDogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gICAgdGhpcy5jdXJyZW50SW50ZXJhY3RBY3Rpb24gPSBudWxsO1xuICAgIGxldCByZWxheVByb2dyZXNzOiBudW1iZXIgfCBudWxsID0gbnVsbDtcbiAgICBsZXQgY29tcGFzc1RhcmdldFBvcyA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDAsIC0yNCk7XG4gICAgbGV0IGNvbXBhc3NMYWJlbCA9ICdJTVBBQ1QgUE9SVEFMJztcblxuICAgIGlmICh0aGlzLmFjdGl2ZVdvcmxkID09PSAnaGF2ZW4nKSB7XG4gICAgICB0aGlzLmhhdmVuV29ybGQudXBkYXRlKGR0LCB0aGlzLmVsYXBzZWQpO1xuXG4gICAgICAvLyBQdXJpZmllciBzdGF0aW9uIGhlYWxcbiAgICAgIGlmICh0aGlzLnBsYXllci5wb3MuZGlzdGFuY2VUbyh0aGlzLmhhdmVuV29ybGQucHVyaWZpZXJQb3MpIDwgMi44KSB7XG4gICAgICAgIHRoaXMucGxheWVyLmhwID0gTWF0aC5taW4odGhpcy5wbGF5ZXIubWF4SHAsIHRoaXMucGxheWVyLmhwICsgMzAgKiBkdCk7XG4gICAgICAgIHRoaXMucGxheWVyLmluZmVjdGlvbiA9IE1hdGgubWF4KDAsIHRoaXMucGxheWVyLmluZmVjdGlvbiAtIDQwICogZHQpO1xuICAgICAgfVxuXG4gICAgICAvLyBDb21tYW5kZXIgVmFuY2UgaW50ZXJhY3Rpb25cbiAgICAgIGNvbnN0IGRpc3RDbWQgPSB0aGlzLnBsYXllci5wb3MuZGlzdGFuY2VUbyh0aGlzLmhhdmVuV29ybGQuY29tbWFuZGVyUG9zKTtcbiAgICAgIGNvbnN0IGRpc3RQb3J0YWwgPSB0aGlzLnBsYXllci5wb3MuZGlzdGFuY2VUbyh0aGlzLmhhdmVuV29ybGQucG9ydGFsUG9zKTtcbiAgICAgIGlmIChkaXN0Q21kIDwgNC4yICYmICF0aGlzLmh1ZC5pc0RpYWxvZ3VlT3BlbigpKSB7XG4gICAgICAgIGludGVyYWN0VGV4dCA9ICdbRV0gVEFMSyBUTyBDT01NQU5ERVIgVkFOQ0UgKENIQVBURVIgMSBCUklFRklORyknO1xuICAgICAgICB0aGlzLmN1cnJlbnRJbnRlcmFjdEFjdGlvbiA9ICgpID0+IHtcbiAgICAgICAgICB0aGlzLnJlbGVhc2VQb2ludGVyTG9jaygpO1xuICAgICAgICAgIHRoaXMuaHVkLm9wZW5EaWFsb2d1ZSgpO1xuICAgICAgICB9O1xuICAgICAgfSBlbHNlIGlmIChkaXN0UG9ydGFsIDwgNC41KSB7XG4gICAgICAgIGludGVyYWN0VGV4dCA9ICdbRV0gRU5URVIgV09STEQgMTogSU1QQUNUIFBPUlRBTCc7XG4gICAgICAgIHRoaXMuY3VycmVudEludGVyYWN0QWN0aW9uID0gKCkgPT4gdGhpcy5lbnRlcldvcmxkKCdpbXBhY3QnKTtcbiAgICAgICAgLy8gQWxzbyBhdXRvLWVudGVyIGlmIHdhbGtpbmcgcmlnaHQgaW50byB0aGUgcG9ydGFsIHZvcnRleFxuICAgICAgICBpZiAoZGlzdFBvcnRhbCA8IDIuMCkge1xuICAgICAgICAgIHRoaXMuZW50ZXJXb3JsZCgnaW1wYWN0Jyk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbXBhc3NUYXJnZXRQb3MgPSB0aGlzLmhhdmVuV29ybGQucG9ydGFsUG9zO1xuICAgICAgY29tcGFzc0xhYmVsID0gJ0lNUEFDVCBQT1JUQUwnO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBXT1JMRCAxOiBJTVBBQ1RcbiAgICAgIHRoaXMuaW1wYWN0V29ybGQudXBkYXRlKGR0LCB0aGlzLmVsYXBzZWQsIHRoaXMuYWJpbGl0aWVzLmdldFRpbWVTbG93UG9zKCksIChwb3MsIHJhZGl1cykgPT4ge1xuICAgICAgICB0aGlzLnNvdW5kLnBsYXlNZXRlb3JJbXBhY3QoKTtcbiAgICAgICAgY29uc3QgcERpc3QgPSBNYXRoLmh5cG90KHRoaXMucGxheWVyLnBvcy54IC0gcG9zLngsIHRoaXMucGxheWVyLnBvcy56IC0gcG9zLnopO1xuICAgICAgICBpZiAocERpc3QgPCAyNikge1xuICAgICAgICAgIHRoaXMuY2FtU2hha2UgPSBNYXRoLm1heCh0aGlzLmNhbVNoYWtlLCAoMSAtIHBEaXN0IC8gMjYpICogMC42NSk7XG4gICAgICAgIH1cbiAgICAgICAgLy8gRGFtYWdlIHBsYXllciBpZiBjYXVnaHQgaW4gbWV0ZW9yIGJsYXN0XG4gICAgICAgIGlmIChwRGlzdCA8IHJhZGl1cyAmJiB0aGlzLnBsYXllci5wb3MueSA8IDMuNSkge1xuICAgICAgICAgIGNvbnN0IGhpdCA9IHRoaXMucGxheWVyLnRha2VEYW1hZ2UoMjgsIDYsIHRoaXMuc2F2ZS5ldm9sdXRpb25QYXRoKTtcbiAgICAgICAgICBpZiAoaGl0KSB7XG4gICAgICAgICAgICB0aGlzLnNvdW5kLnBsYXlQbGF5ZXJIdXJ0KCk7XG4gICAgICAgICAgICB0aGlzLmh1ZC5mbGFzaERhbWFnZSgpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICAvLyBMYXVuY2ggbmVhcmJ5IHBoeXNpY3MgZGVicmlzICYgZGFtYWdlIGVuZW1pZXNcbiAgICAgICAgZm9yIChjb25zdCBkIG9mIHRoaXMuaW1wYWN0V29ybGQuZGVicmlzKSB7XG4gICAgICAgICAgY29uc3QgZGVsdGEgPSBkLm1lc2gucG9zaXRpb24uY2xvbmUoKS5zdWIocG9zKTtcbiAgICAgICAgICBjb25zdCBkaXN0ID0gZGVsdGEubGVuZ3RoKCk7XG4gICAgICAgICAgaWYgKGRpc3QgPCByYWRpdXMgKiAyLjEgJiYgZGlzdCA+IDAuMDUpIHtcbiAgICAgICAgICAgIGRlbHRhLm5vcm1hbGl6ZSgpO1xuICAgICAgICAgICAgZC52ZWwuYWRkU2NhbGVkVmVjdG9yKGRlbHRhLCAxOCk7XG4gICAgICAgICAgICBkLnZlbC55ICs9IDk7XG4gICAgICAgICAgICBkLnJvdFZlbC5zZXQoNCwgNSwgMyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGZvciAoY29uc3QgZSBvZiB0aGlzLmVuZW1pZXMuZW5lbWllcykge1xuICAgICAgICAgIGlmICghZS5kZWFkICYmIGUucG9zLmRpc3RhbmNlVG8ocG9zKSA8IHJhZGl1cyAqIDEuMTUpIHtcbiAgICAgICAgICAgIGNvbnN0IGtpbGxlZCA9IHRoaXMuZW5lbWllcy5kYW1hZ2VFbmVteShlLCAzOCk7XG4gICAgICAgICAgICBpZiAoa2lsbGVkKSB0aGlzLmhhbmRsZUVuZW15S2lsbGVkKGUua2luZCwgZS5wb3MpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIC8vIER5bmFtaWMgTWV0ZW9yIFNob3dlciBzY2hlZHVsZXJcbiAgICAgIHRoaXMubWV0ZW9yVGltZXIgLT0gZHQ7XG4gICAgICBpZiAodGhpcy5tZXRlb3JUaW1lciA8PSAwKSB7XG4gICAgICAgIHRoaXMubWV0ZW9yVGltZXIgPSB0aGlzLm1pc3Npb25QaGFzZSA9PT0gJ2ltcGFjdF9ib3NzJyA/IDQuNCA6IDYuMjtcbiAgICAgICAgY29uc3QgY291bnQgPSB0aGlzLm1pc3Npb25QaGFzZSA9PT0gJ2ltcGFjdF9ib3NzJyA/IDIgOiAxO1xuICAgICAgICB0aGlzLnNvdW5kLnBsYXlNZXRlb3JXaGlzdGxlKCk7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgICAgIGNvbnN0IG9mZnNldEFuZ2xlID0gTWF0aC5yYW5kb20oKSAqIE1hdGguUEkgKiAyO1xuICAgICAgICAgIGNvbnN0IG9mZnNldFIgPSAzLjUgKyBNYXRoLnJhbmRvbSgpICogMTQ7XG4gICAgICAgICAgY29uc3QgdHggPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAoXG4gICAgICAgICAgICB0aGlzLnBsYXllci5wb3MueCArIE1hdGguY29zKG9mZnNldEFuZ2xlKSAqIG9mZnNldFIsXG4gICAgICAgICAgICAtNTYsXG4gICAgICAgICAgICA1NlxuICAgICAgICAgICk7XG4gICAgICAgICAgY29uc3QgdHogPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAoXG4gICAgICAgICAgICB0aGlzLnBsYXllci5wb3MueiArIE1hdGguc2luKG9mZnNldEFuZ2xlKSAqIG9mZnNldFIsXG4gICAgICAgICAgICAtNTYsXG4gICAgICAgICAgICA1NlxuICAgICAgICAgICk7XG4gICAgICAgICAgdGhpcy5pbXBhY3RXb3JsZC5zcGF3bk1ldGVvcihuZXcgVEhSRUUuVmVjdG9yMyh0eCwgMCwgdHopLCA1LjYpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIEJpby1QdXJpZmllciBoZWFsaW5nIHBhZHNcbiAgICAgIGZvciAoY29uc3QgcGFkIG9mIHRoaXMuaW1wYWN0V29ybGQucHVyaWZpZXJzKSB7XG4gICAgICAgIGlmICh0aGlzLnBsYXllci5wb3MuZGlzdGFuY2VUbyhwYWQpIDwgMy4wKSB7XG4gICAgICAgICAgdGhpcy5wbGF5ZXIuaHAgPSBNYXRoLm1pbih0aGlzLnBsYXllci5tYXhIcCwgdGhpcy5wbGF5ZXIuaHAgKyAyNiAqIGR0KTtcbiAgICAgICAgICB0aGlzLnBsYXllci5pbmZlY3Rpb24gPSBNYXRoLm1heCgwLCB0aGlzLnBsYXllci5pbmZlY3Rpb24gLSAzOCAqIGR0KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBTdGFiaWxpemUgRnJhY3R1cmUgUmVsYXlzXG4gICAgICBsZXQgc3RhYmlsaXplZENvdW50ID0gMDtcbiAgICAgIGxldCBuZWFyZXN0VW5zdGFibGU6IHsgcG9zOiBUSFJFRS5WZWN0b3IzOyBuYW1lOiBzdHJpbmc7IGRpc3Q6IG51bWJlciB9IHwgbnVsbCA9IG51bGw7XG4gICAgICBmb3IgKGNvbnN0IHIgb2YgdGhpcy5pbXBhY3RXb3JsZC5yZWxheXMpIHtcbiAgICAgICAgaWYgKHIuc3RhYmlsaXplZCkge1xuICAgICAgICAgIHN0YWJpbGl6ZWRDb3VudCsrO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGQgPSB0aGlzLnBsYXllci5wb3MuZGlzdGFuY2VUbyhyLnBvcyk7XG4gICAgICAgIGlmICghbmVhcmVzdFVuc3RhYmxlIHx8IGQgPCBuZWFyZXN0VW5zdGFibGUuZGlzdCkge1xuICAgICAgICAgIG5lYXJlc3RVbnN0YWJsZSA9IHsgcG9zOiByLnBvcywgbmFtZTogci5uYW1lLCBkaXN0OiBkIH07XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGQgPCA1LjIpIHtcbiAgICAgICAgICByLnByb2dyZXNzID0gTWF0aC5taW4oMSwgci5wcm9ncmVzcyArIGR0ICogMC4yOCk7XG4gICAgICAgICAgcmVsYXlQcm9ncmVzcyA9IHIucHJvZ3Jlc3M7XG4gICAgICAgICAgaWYgKHIucHJvZ3Jlc3MgPj0gMSkge1xuICAgICAgICAgICAgci5zdGFiaWxpemVkID0gdHJ1ZTtcbiAgICAgICAgICAgIHN0YWJpbGl6ZWRDb3VudCsrO1xuICAgICAgICAgICAgdGhpcy5zYXZlLnJlbGF5c1N0YWJpbGl6ZWRUb3RhbCsrO1xuICAgICAgICAgICAgdGhpcy5hd2FyZFhwQW5kU2NvcmUoMTgwLCA1MDApO1xuICAgICAgICAgICAgdGhpcy5zb3VuZC5wbGF5UmVsYXlTdGFiaWxpemVkKCk7XG4gICAgICAgICAgICB0aGlzLmltcGFjdFdvcmxkLnNwYXduU2hvY2t3YXZlKHIucG9zLCAweDMyZjU5YiwgMTQsIDAuOCk7XG4gICAgICAgICAgICB0aGlzLmh1ZC5zaG93QWxlcnQoYCR7ci5uYW1lfSBTVEFCSUxJWkVEICgke3N0YWJpbGl6ZWRDb3VudH0vMylgLCAyLjgpO1xuICAgICAgICAgICAgdm9pZCB0aGlzLnBlcnNpc3RTYXZlKCk7XG4gICAgICAgICAgICBpZiAoc3RhYmlsaXplZENvdW50IDwgMykge1xuICAgICAgICAgICAgICAvLyBSZWluZm9yY2Ugd2l0aCAyIHN0YWxrZXJzXG4gICAgICAgICAgICAgIHRoaXMuZW5lbWllcy5zcGF3bignc3RhbGtlcicsIHIucG9zLmNsb25lKCkuYWRkKG5ldyBUSFJFRS5WZWN0b3IzKDgsIDAsIDYpKSk7XG4gICAgICAgICAgICAgIHRoaXMuZW5lbWllcy5zcGF3bignc3RhbGtlcicsIHIucG9zLmNsb25lKCkuYWRkKG5ldyBUSFJFRS5WZWN0b3IzKC04LCAwLCA2KSkpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAodGhpcy5taXNzaW9uUGhhc2UgPT09ICdpbXBhY3RfcmVsYXlzJyAmJiBzdGFiaWxpemVkQ291bnQgPj0gMykge1xuICAgICAgICB0aGlzLnRyaWdnZXJCb3NzRW5jb3VudGVyKCk7XG4gICAgICB9XG5cbiAgICAgIC8vIFJlaW5mb3JjZSB3YXZlcyBzb2Z0bHkgaWYgdG9vIGZldyBlbmVtaWVzIGR1cmluZyByZWxheSBwaGFzZVxuICAgICAgaWYgKHRoaXMubWlzc2lvblBoYXNlID09PSAnaW1wYWN0X3JlbGF5cycpIHtcbiAgICAgICAgdGhpcy53YXZlU3Bhd25UaW1lciAtPSBkdDtcbiAgICAgICAgaWYgKHRoaXMud2F2ZVNwYXduVGltZXIgPD0gMCAmJiB0aGlzLmVuZW1pZXMuZW5lbWllcy5sZW5ndGggPCA1KSB7XG4gICAgICAgICAgdGhpcy53YXZlU3Bhd25UaW1lciA9IDExO1xuICAgICAgICAgIGNvbnN0IGEgPSBNYXRoLnJhbmRvbSgpICogTWF0aC5QSSAqIDI7XG4gICAgICAgICAgY29uc3Qgc3AgPSBuZXcgVEhSRUUuVmVjdG9yMyhcbiAgICAgICAgICAgIFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLnBsYXllci5wb3MueCArIE1hdGguY29zKGEpICogMjQsIC01NSwgNTUpLFxuICAgICAgICAgICAgMCxcbiAgICAgICAgICAgIFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLnBsYXllci5wb3MueiArIE1hdGguc2luKGEpICogMjQsIC01NSwgNTUpXG4gICAgICAgICAgKTtcbiAgICAgICAgICB0aGlzLmVuZW1pZXMuc3Bhd24oTWF0aC5yYW5kb20oKSA8IDAuMjggPyAnYnJ1dGUnIDogJ3N0YWxrZXInLCBzcCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gVXBkYXRlIFN5bWJpb3RlIEVuZW1pZXMgJiBCb3NzXG4gICAgICB0aGlzLmVuZW1pZXMudXBkYXRlKFxuICAgICAgICBkdCxcbiAgICAgICAgdGhpcy5wbGF5ZXIucG9zLFxuICAgICAgICB0aGlzLmFiaWxpdGllcy5nZXRUaW1lU2xvd1BvcygpLFxuICAgICAgICB0aGlzLmltcGFjdFdvcmxkLm9ic3RhY2xlcyxcbiAgICAgICAgdGhpcy5pbXBhY3RXb3JsZC5hcmVuYUhhbGZTaXplLFxuICAgICAgICB7XG4gICAgICAgICAgb25QbGF5ZXJIaXQ6IChkbWcsIGluZiwgaGVhdnkpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHRvb2sgPSB0aGlzLnBsYXllci50YWtlRGFtYWdlKGRtZywgaW5mLCB0aGlzLnNhdmUuZXZvbHV0aW9uUGF0aCk7XG4gICAgICAgICAgICBpZiAodG9vaykge1xuICAgICAgICAgICAgICB0aGlzLnNvdW5kLnBsYXlQbGF5ZXJIdXJ0KCk7XG4gICAgICAgICAgICAgIHRoaXMuaHVkLmZsYXNoRGFtYWdlKCk7XG4gICAgICAgICAgICAgIGlmIChoZWF2eSkgdGhpcy5jYW1TaGFrZSA9IE1hdGgubWF4KHRoaXMuY2FtU2hha2UsIDAuNCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSxcbiAgICAgICAgICBvbkJvc3NTbGFtOiAocG9zLCByYWRpdXMpID0+IHtcbiAgICAgICAgICAgIHRoaXMuaW1wYWN0V29ybGQuc3Bhd25TaG9ja3dhdmUocG9zLCAweGZmMmU1YiwgcmFkaXVzLCAwLjYpO1xuICAgICAgICAgICAgdGhpcy5zb3VuZC5wbGF5TWV0ZW9ySW1wYWN0KCk7XG4gICAgICAgICAgICB0aGlzLmNhbVNoYWtlID0gTWF0aC5tYXgodGhpcy5jYW1TaGFrZSwgMC40NSk7XG4gICAgICAgICAgfSxcbiAgICAgICAgICBvbkJvc3NQaGFzZTI6IChib3NzUG9zKSA9PiB7XG4gICAgICAgICAgICB0aGlzLmh1ZC5zaG93QWxlcnQoJ0JFSEVNT1RIIEVOUkFHRUQgXHUyMDE0IFNZTUJJT1RFIFNXQVJNIElOQ09NSU5HIScsIDMuNik7XG4gICAgICAgICAgICB0aGlzLnNvdW5kLnBsYXlTeW1iaW90ZVJvYXIodHJ1ZSk7XG4gICAgICAgICAgICB0aGlzLmVuZW1pZXMuc3Bhd24oJ3N0YWxrZXInLCBib3NzUG9zLmNsb25lKCkuYWRkKG5ldyBUSFJFRS5WZWN0b3IzKDcsIDAsIDUpKSk7XG4gICAgICAgICAgICB0aGlzLmVuZW1pZXMuc3Bhd24oJ3N0YWxrZXInLCBib3NzUG9zLmNsb25lKCkuYWRkKG5ldyBUSFJFRS5WZWN0b3IzKC03LCAwLCA1KSkpO1xuICAgICAgICAgIH0sXG4gICAgICAgICAgb25FbmVteVJvYXI6IChpc0Jvc3MpID0+IHRoaXMuc291bmQucGxheVN5bWJpb3RlUm9hcihpc0Jvc3MpLFxuICAgICAgICB9XG4gICAgICApO1xuXG4gICAgICAvLyBDb21wYXNzIHRhcmdldFxuICAgICAgY29uc3QgYm9zcyA9IHRoaXMuZW5lbWllcy5nZXRCb3NzKCk7XG4gICAgICBpZiAoYm9zcykge1xuICAgICAgICBjb21wYXNzVGFyZ2V0UG9zID0gYm9zcy5wb3M7XG4gICAgICAgIGNvbXBhc3NMYWJlbCA9ICdCRUhFTU9USCc7XG4gICAgICB9IGVsc2UgaWYgKG5lYXJlc3RVbnN0YWJsZSkge1xuICAgICAgICBjb21wYXNzVGFyZ2V0UG9zID0gbmVhcmVzdFVuc3RhYmxlLnBvcztcbiAgICAgICAgY29tcGFzc0xhYmVsID0gJ1JFTEFZJztcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgUGxheWVyIERlYXRoXG4gICAgICBpZiAodGhpcy5wbGF5ZXIuaHAgPD0gMCkge1xuICAgICAgICB0aGlzLnNjcmVlbiA9ICdnYW1lb3Zlcic7XG4gICAgICAgIHRoaXMucmVsZWFzZVBvaW50ZXJMb2NrKCk7XG4gICAgICAgIHRoaXMuZW5hYmxlVG91Y2hDb250cm9scyhmYWxzZSk7XG4gICAgICAgIHRoaXMuaHVkLm9wZW5FbmRNb2RhbChmYWxzZSwgTWF0aC5mbG9vcih0aGlzLnNjb3JlKSwgc3RhYmlsaXplZENvdW50KTtcbiAgICAgICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEtlZXAgc2hhZG93IGZydXN0dW0gY2VudGVyZWQgb24gcGxheWVyXG4gICAgdGhpcy5zdW5MaWdodC5wb3NpdGlvbi5zZXQodGhpcy5wbGF5ZXIucG9zLnggKyAyOCwgNDYsIHRoaXMucGxheWVyLnBvcy56ICsgMjQpO1xuICAgIHRoaXMuc3VuTGlnaHQudGFyZ2V0LnBvc2l0aW9uLmNvcHkodGhpcy5wbGF5ZXIucG9zKTtcbiAgICB0aGlzLnN1bkxpZ2h0LnRhcmdldC51cGRhdGVNYXRyaXhXb3JsZCgpO1xuXG4gICAgdGhpcy51cGRhdGVDYW1lcmEoZHQpO1xuXG4gICAgLy8gQ29tcGFzcyBoZWFkaW5nICYgZGlzdGFuY2VcbiAgICBjb25zdCBkaXJzID0gWydOJywgJ05FJywgJ0UnLCAnU0UnLCAnUycsICdTVycsICdXJywgJ05XJ107XG4gICAgY29uc3QgZGVnID0gKCgtdGhpcy5wbGF5ZXIuY2FtWWF3ICogMTgwKSAvIE1hdGguUEkgKyAzNjApICUgMzYwO1xuICAgIGNvbnN0IGNvbXBhc3NEaXIgPSBkaXJzW01hdGgucm91bmQoZGVnIC8gNDUpICUgOF07XG4gICAgY29uc3QgZGlzdFRhcmdldCA9IE1hdGgucm91bmQodGhpcy5wbGF5ZXIucG9zLmRpc3RhbmNlVG8oY29tcGFzc1RhcmdldFBvcykpO1xuXG4gICAgY29uc3QgYm9zcyA9IHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnID8gdGhpcy5lbmVtaWVzLmdldEJvc3MoKSA6IG51bGw7XG4gICAgY29uc3Qgc3RhYmlsaXplZENvdW50ID1cbiAgICAgIHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnXG4gICAgICAgID8gdGhpcy5pbXBhY3RXb3JsZC5yZWxheXMuZmlsdGVyKChyKSA9PiByLnN0YWJpbGl6ZWQpLmxlbmd0aFxuICAgICAgICA6IDA7XG5cbiAgICB0aGlzLmh1ZC51cGRhdGVIdWQoe1xuICAgICAgZHQsXG4gICAgICB3b3JsZDogdGhpcy5hY3RpdmVXb3JsZCxcbiAgICAgIG1pc3Npb25QaGFzZTogdGhpcy5taXNzaW9uUGhhc2UsXG4gICAgICBocDogdGhpcy5wbGF5ZXIuaHAsXG4gICAgICBtYXhIcDogdGhpcy5wbGF5ZXIubWF4SHAsXG4gICAgICBzdGFtaW5hOiB0aGlzLnBsYXllci5zdGFtaW5hLFxuICAgICAgZW5lcmd5OiB0aGlzLnBsYXllci5lbmVyZ3ksXG4gICAgICBpbmZlY3Rpb246IHRoaXMucGxheWVyLmluZmVjdGlvbixcbiAgICAgIGluZmVjdGlvblN0YWdlOiB0aGlzLnBsYXllci5nZXRJbmZlY3Rpb25TdGFnZSgpLFxuICAgICAgc3VyZ2VBY3RpdmU6IHRoaXMucGxheWVyLnN1cmdlVGltZXIgPiAwLFxuICAgICAgc2hpZWxkQWN0aXZlOiB0aGlzLnBsYXllci5zaGllbGRUaW1lciA+IDAgJiYgdGhpcy5wbGF5ZXIuc2hpZWxkSHAgPiAwLFxuICAgICAgc2NvcmU6IHRoaXMuc2NvcmUsXG4gICAgICByZWxheXNTdGFiaWxpemVkOiBzdGFiaWxpemVkQ291bnQsXG4gICAgICBjb29sZG93bnM6IHRoaXMuYWJpbGl0aWVzLmNvb2xkb3ducyxcbiAgICAgIGNvbXBhc3NEaXIsXG4gICAgICBjb21wYXNzVGFyZ2V0VGV4dDogYCR7Y29tcGFzc0xhYmVsfSAke2Rpc3RUYXJnZXR9bWAsXG4gICAgICBpbnRlcmFjdFRleHQsXG4gICAgICByZWxheVByb2dyZXNzLFxuICAgICAgYm9zc0FjdGl2ZTogQm9vbGVhbihib3NzKSxcbiAgICAgIGJvc3NIcDogYm9zcyA/IGJvc3MuaHAgOiAwLFxuICAgICAgYm9zc01heEhwOiBib3NzID8gYm9zcy5tYXhIcCA6IDEsXG4gICAgfSk7XG5cbiAgICB0aGlzLm11bHRpcGxheWVyLmJyb2FkY2FzdFBsYXllclN0YXRlKFxuICAgICAgeyB4OiB0aGlzLnBsYXllci5wb3MueCwgeTogdGhpcy5wbGF5ZXIucG9zLnksIHo6IHRoaXMucGxheWVyLnBvcy56IH0sXG4gICAgICB0aGlzLnBsYXllci5mYWNpbmdZYXcsXG4gICAgICB0aGlzLnBsYXllci5ocCxcbiAgICAgIHRoaXMucGxheWVyLmluZmVjdGlvblxuICAgICk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlQ2FtZXJhKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBkaXN0ID0gNy40O1xuICAgIGNvbnN0IHRhcmdldCA9IG5ldyBUSFJFRS5WZWN0b3IzKHRoaXMucGxheWVyLnBvcy54LCB0aGlzLnBsYXllci5wb3MueSArIDEuODUsIHRoaXMucGxheWVyLnBvcy56KTtcbiAgICBjb25zdCBob3JpeiA9IE1hdGguY29zKHRoaXMucGxheWVyLmNhbVBpdGNoKSAqIGRpc3Q7XG4gICAgY29uc3QgdmVydCA9IE1hdGguc2luKHRoaXMucGxheWVyLmNhbVBpdGNoKSAqIGRpc3Q7XG5cbiAgICBjb25zdCBkZXNpcmVkUG9zID0gbmV3IFRIUkVFLlZlY3RvcjMoXG4gICAgICB0YXJnZXQueCArIE1hdGguc2luKHRoaXMucGxheWVyLmNhbVlhdykgKiBob3JpeixcbiAgICAgIE1hdGgubWF4KDAuNjUsIHRhcmdldC55ICsgdmVydCksXG4gICAgICB0YXJnZXQueiArIE1hdGguY29zKHRoaXMucGxheWVyLmNhbVlhdykgKiBob3JpelxuICAgICk7XG5cbiAgICBpZiAodGhpcy5jYW1TaGFrZSA+IDApIHtcbiAgICAgIHRoaXMuY2FtU2hha2UgPSBNYXRoLm1heCgwLCB0aGlzLmNhbVNoYWtlIC0gZHQgKiAxLjkpO1xuICAgICAgZGVzaXJlZFBvcy54ICs9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIHRoaXMuY2FtU2hha2UgKiAxLjE7XG4gICAgICBkZXNpcmVkUG9zLnkgKz0gKE1hdGgucmFuZG9tKCkgLSAwLjUpICogdGhpcy5jYW1TaGFrZSAqIDAuOTtcbiAgICB9XG5cbiAgICB0aGlzLmNhbWVyYS5wb3NpdGlvbi5sZXJwKGRlc2lyZWRQb3MsIE1hdGgubWluKDEsIGR0ICogMTQpKTtcbiAgICB0aGlzLmNhbWVyYS5sb29rQXQodGFyZ2V0KTtcbiAgfVxuXG4gIHByaXZhdGUgbG9vcChub3c6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMudGltZXIudXBkYXRlKG5vdyk7XG4gICAgY29uc3QgZHQgPSBNYXRoLm1pbigwLjA1LCBNYXRoLm1heCgwLjAwMSwgdGhpcy50aW1lci5nZXREZWx0YSgpKSk7XG4gICAgdGhpcy5zdGVwU2ltdWxhdGlvbihkdCk7XG4gICAgdGhpcy5jb21wb3Nlci5yZW5kZXIoKTtcbiAgICByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKHQpID0+IHRoaXMubG9vcCh0KSk7XG4gIH1cblxuICBwcml2YXRlIHN5bmNXaW5kb3dTdGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAoIXdpbmRvdy5nYW1lKSByZXR1cm47XG4gICAgY29uc3QgYm9zcyA9IHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnID8gdGhpcy5lbmVtaWVzLmdldEJvc3MoKSA6IG51bGw7XG4gICAgY29uc3Qgc3RhYmlsaXplZENvdW50ID1cbiAgICAgIHRoaXMuYWN0aXZlV29ybGQgPT09ICdpbXBhY3QnXG4gICAgICAgID8gdGhpcy5pbXBhY3RXb3JsZC5yZWxheXMuZmlsdGVyKChyKSA9PiByLnN0YWJpbGl6ZWQpLmxlbmd0aFxuICAgICAgICA6IDA7XG5cbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZSA9IHtcbiAgICAgIHNjcmVlbjogdGhpcy5zY3JlZW4sXG4gICAgICB3b3JsZDogdGhpcy5hY3RpdmVXb3JsZCxcbiAgICAgIG1pc3Npb25QaGFzZTogdGhpcy5taXNzaW9uUGhhc2UsXG4gICAgICBzY29yZTogTWF0aC5mbG9vcih0aGlzLnNjb3JlKSxcbiAgICAgIGxpdmVzOiB0aGlzLnBsYXllci5ocCA+IDAgPyAxIDogMCxcbiAgICAgIGhwOiBNYXRoLnJvdW5kKHRoaXMucGxheWVyLmhwKSxcbiAgICAgIG1heEhwOiB0aGlzLnBsYXllci5tYXhIcCxcbiAgICAgIHN0YW1pbmE6IE1hdGgucm91bmQodGhpcy5wbGF5ZXIuc3RhbWluYSksXG4gICAgICBlbmVyZ3k6IE1hdGgucm91bmQodGhpcy5wbGF5ZXIuZW5lcmd5KSxcbiAgICAgIGluZmVjdGlvbjogTWF0aC5yb3VuZCh0aGlzLnBsYXllci5pbmZlY3Rpb24pLFxuICAgICAgaW5mZWN0aW9uU3RhZ2U6IHRoaXMucGxheWVyLmdldEluZmVjdGlvblN0YWdlKCksXG4gICAgICByZWxheXNTdGFiaWxpemVkOiBzdGFiaWxpemVkQ291bnQsXG4gICAgICByZWxheXNUb3RhbDogMyxcbiAgICAgIGJvc3NBY3RpdmU6IEJvb2xlYW4oYm9zcyksXG4gICAgICBib3NzSHA6IGJvc3MgPyBNYXRoLnJvdW5kKGJvc3MuaHApIDogMCxcbiAgICAgIGJvc3NNYXhIcDogYm9zcyA/IGJvc3MubWF4SHAgOiAwLFxuICAgICAgZW5lbWllc0FsaXZlOiB0aGlzLmFjdGl2ZVdvcmxkID09PSAnaW1wYWN0JyA/IHRoaXMuZW5lbWllcy5lbmVtaWVzLmxlbmd0aCA6IDAsXG4gICAgICBwbGF5ZXI6IHtcbiAgICAgICAgeDogTWF0aC5yb3VuZCh0aGlzLnBsYXllci5wb3MueCAqIDEwMCkgLyAxMDAsXG4gICAgICAgIHk6IE1hdGgucm91bmQodGhpcy5wbGF5ZXIucG9zLnkgKiAxMDApIC8gMTAwLFxuICAgICAgICB6OiBNYXRoLnJvdW5kKHRoaXMucGxheWVyLnBvcy56ICogMTAwKSAvIDEwMCxcbiAgICAgICAgeWF3OiBNYXRoLnJvdW5kKHRoaXMucGxheWVyLmZhY2luZ1lhdyAqIDEwMCkgLyAxMDAsXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHJlZ2lzdGVyV2luZG93SGFuZGxlKCk6IHZvaWQge1xuICAgIHdpbmRvdy5nYW1lID0ge1xuICAgICAgc3RhdGU6IHtcbiAgICAgICAgc2NyZWVuOiAndGl0bGUnLFxuICAgICAgICB3b3JsZDogJ2hhdmVuJyxcbiAgICAgICAgbWlzc2lvblBoYXNlOiAnaGF2ZW5fZXhwbG9yZScsXG4gICAgICAgIHNjb3JlOiAwLFxuICAgICAgICBsaXZlczogMSxcbiAgICAgICAgaHA6IDEwMCxcbiAgICAgICAgbWF4SHA6IDEwMCxcbiAgICAgICAgc3RhbWluYTogMTAwLFxuICAgICAgICBlbmVyZ3k6IDEwMCxcbiAgICAgICAgaW5mZWN0aW9uOiAwLFxuICAgICAgICBpbmZlY3Rpb25TdGFnZTogMCxcbiAgICAgICAgcmVsYXlzU3RhYmlsaXplZDogMCxcbiAgICAgICAgcmVsYXlzVG90YWw6IDMsXG4gICAgICAgIGJvc3NBY3RpdmU6IGZhbHNlLFxuICAgICAgICBib3NzSHA6IDAsXG4gICAgICAgIGJvc3NNYXhIcDogMCxcbiAgICAgICAgZW5lbWllc0FsaXZlOiAwLFxuICAgICAgICBwbGF5ZXI6IHsgeDogMCwgeTogMCwgejogMjIsIHlhdzogTWF0aC5QSSB9LFxuICAgICAgfSxcbiAgICAgIHNpbTogKHNlY29uZHM6IG51bWJlcikgPT4ge1xuICAgICAgICBjb25zdCBzdGVwcyA9IE1hdGgubWF4KDEsIE1hdGgucm91bmQoc2Vjb25kcyAqIDYwKSk7XG4gICAgICAgIGNvbnN0IGZpeGVkRHQgPSAxIC8gNjA7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3RlcHM7IGkrKykge1xuICAgICAgICAgIHRoaXMuc3RlcFNpbXVsYXRpb24oZml4ZWREdCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5jb21wb3Nlci5yZW5kZXIoKTtcbiAgICAgIH0sXG4gICAgICBwYXVzZTogKCkgPT4gdGhpcy5wYXVzZUdhbWUoKSxcbiAgICAgIHJlc3VtZTogKCkgPT4gdGhpcy5yZXN1bWVHYW1lKCksXG4gICAgICBkZXBsb3lUb1dvcmxkOiAodykgPT4gdGhpcy5lbnRlcldvcmxkKHcpLFxuICAgICAgd2FycFRvT2JqZWN0aXZlOiAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLmFjdGl2ZVdvcmxkID09PSAnaGF2ZW4nKSB7XG4gICAgICAgICAgdGhpcy5wbGF5ZXIucG9zLnNldCgwLCAwLCAtMjEpO1xuICAgICAgICAgIHRoaXMucGxheWVyLnN5bmNUcmFuc2Zvcm0oKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBuZXh0UmVsYXkgPSB0aGlzLmltcGFjdFdvcmxkLnJlbGF5cy5maW5kKChyKSA9PiAhci5zdGFiaWxpemVkKTtcbiAgICAgICAgICBpZiAobmV4dFJlbGF5KSB7XG4gICAgICAgICAgICB0aGlzLnBsYXllci5wb3Muc2V0KG5leHRSZWxheS5wb3MueCwgMCwgbmV4dFJlbGF5LnBvcy56ICsgMy4yKTtcbiAgICAgICAgICAgIHRoaXMucGxheWVyLnN5bmNUcmFuc2Zvcm0oKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgY29uc3QgYm9zcyA9IHRoaXMuZW5lbWllcy5nZXRCb3NzKCk7XG4gICAgICAgICAgICBpZiAoYm9zcykge1xuICAgICAgICAgICAgICB0aGlzLnBsYXllci5wb3Muc2V0KGJvc3MucG9zLngsIDAsIGJvc3MucG9zLnogKyA3KTtcbiAgICAgICAgICAgICAgdGhpcy5wbGF5ZXIuc3luY1RyYW5zZm9ybSgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICAgICAgfSxcbiAgICAgIGNhc3RBYmlsaXR5OiAoc2xvdDogbnVtYmVyKSA9PiB0aGlzLmNhc3RBYmlsaXR5KHNsb3QpLFxuICAgIH07XG4gIH1cbn1cblxuY29uc3QgZ2FtZSA9IG5ldyBBZnRlcnplcm9HYW1lKCk7XG52b2lkIGdhbWUuaW5pdCgpO1xuIiwgIi8qKlxuICogQGZpbGVvdmVydmlldyBQbGF0Zm9ybSBzdG9yYWdlLCBhdXRvLXNhdmUsIGFuZCB0b3VjaC1nYW1lcGFkIGhlbHBlcnMgZm9yXG4gKiBQaWxsb3dmb3J0IFdlYiBnYW1lcy5cbiAqXG4gKiBXcmFwcyBgd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2VgICh3aXRoIGEgc2FmZSBgbG9jYWxTdG9yYWdlYCBmYWxsYmFjayBmb3JcbiAqIGxvY2FsIHBsYXl0ZXN0cyBhbmQgc3RhbmRhbG9uZSBwcmV2aWV3cykgYW5kIGB3aW5kb3cucGlsbG93Zm9ydD8uZ2FtZXBhZGBcbiAqIHNvIGdhbWVzIGRvIG5vdCBuZWVkIHRvIHJlLWltcGxlbWVudCBwZXJzaXN0ZW5jZSBwbHVtYmluZyBvciByZWFkIFNESyBgLmQudHNgXG4gKiBmaWxlcyBvbiBldmVyeSBidWlsZC5cbiAqL1xuXG4vKiogQSB0b3VjaC1nYW1lcGFkIGJ1dHRvbiBzcGVjIG1hdGNoaW5nIGBwaWxsb3dmb3J0L2dhbWVwYWQuZC50c2AuICovXG5leHBvcnQgdHlwZSBHYW1lcGFkQnV0dG9uID0gdHJ1ZSB8IHN0cmluZyB8IHtsYWJlbDogc3RyaW5nOyBrZXk6IHN0cmluZ307XG5cbi8qKiBUb3VjaC1nYW1lcGFkIGNvbnRyb2wgbGF5b3V0IG1hdGNoaW5nIGBwaWxsb3dmb3J0L2dhbWVwYWQuZC50c2AuICovXG5leHBvcnQgaW50ZXJmYWNlIEdhbWVwYWRDb250cm9scyB7XG4gIGRwYWQ/OiB0cnVlIHwgJ2Fycm93cycgfCAnd2FzZCc7XG4gIGE/OiBHYW1lcGFkQnV0dG9uO1xuICBiPzogR2FtZXBhZEJ1dHRvbjtcbiAgeD86IEdhbWVwYWRCdXR0b247XG4gIHk/OiBHYW1lcGFkQnV0dG9uO1xuICBsb29rPzogKGR4OiBudW1iZXIsIGR5OiBudW1iZXIpID0+IHZvaWQ7XG4gIHpvb20/OiB0cnVlO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcmVnaXN0ZXJBdXRvU2F2ZSgpLCBtYXRjaGluZyBgcGlsbG93Zm9ydC9zdG9yYWdlLmQudHNgLiAqL1xuZXhwb3J0IGludGVyZmFjZSBBdXRvU2F2ZU9wdGlvbnMge1xuICAvKiogUGVyaW9kaWMgc2F2ZSBpbnRlcnZhbCBpbiBtcyAoZGVmYXVsdCAxMDAwMCwgbWluIDEwMDA7IDAgZGlzYWJsZXMpLiAqL1xuICBpbnRlcnZhbE1zPzogbnVtYmVyO1xuICAvKiogV2hlbiBzZXQsIHBlcnNpc3RzIHRoZSBjYWxsYmFjaydzIHJldHVybiB2YWx1ZSB1bmRlciB0aGlzIHNpbmdsZSBrZXkuICovXG4gIGtleT86IHN0cmluZztcbn1cblxuLyoqIENhbGxiYWNrIHBhc3NlZCB0byByZWdpc3RlckF1dG9TYXZlKCkuICovXG5leHBvcnQgdHlwZSBBdXRvU2F2ZUNhbGxiYWNrID0gKFxuICByZWFzb246IHN0cmluZyxcbikgPT5cbiAgfCBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPlxuICB8IHVua25vd25cbiAgfCB2b2lkXG4gIHwgUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IHVua25vd24gfCB2b2lkPjtcblxuaW50ZXJmYWNlIFBpbGxvd2ZvcnRTdG9yYWdlIHtcbiAgZ2V0PFQgPSB1bmtub3duPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlPzogVCk6IFByb21pc2U8VCB8IG51bGw+O1xuICBzZXQ8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBUKTogUHJvbWlzZTxUPjtcbiAgZGVsZXRlKGtleTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPjtcbiAgb25BdXRvU2F2ZShjYWxsYmFjazogQXV0b1NhdmVDYWxsYmFjaywgb3B0aW9ucz86IEF1dG9TYXZlT3B0aW9ucyk6ICgpID0+IHZvaWQ7XG59XG5cbmludGVyZmFjZSBQaWxsb3dmb3J0R2xvYmFsIHtcbiAgc3RvcmFnZT86IFBpbGxvd2ZvcnRTdG9yYWdlO1xuICBnYW1lcGFkPzoge1xuICAgIHNldENvbnRyb2xzKGNvbnRyb2xzOiBHYW1lcGFkQ29udHJvbHMgfCBudWxsKTogdm9pZDtcbiAgfTtcbn1cblxuLyoqXG4gKiBNYXggdGltZSAobXMpIHRvIHdhaXQgZm9yIHRoZSBwYXJlbnQtZnJhbWUgc3RvcmFnZSBicmlkZ2UgYmVmb3JlIGZhbGxpbmcgYmFja1xuICogdG8gYGxvY2FsU3RvcmFnZWAuIFByZXZlbnRzIDE1cyBmcmVlemVzIHdoZW4gYSBnYW1lIGlzIGVtYmVkZGVkIGluIGFuIGlmcmFtZVxuICogd2l0aG91dCBQaWxsb3dmb3J0J3Mgc3RvcmFnZSBob3N0IChlLmcuIFppcGxpbmUgU3hTIG9yIENyb3dkUGl4KS5cbiAqL1xuY29uc3QgSE9TVF9TVE9SQUdFX1RJTUVPVVRfTVMgPSAyMDAwO1xuXG4vKiogU3RvcmFnZSBpbnN0YW5jZXMgdGhhdCB0aW1lZCBvdXQgd2l0aCBubyBob3N0IHJlc3BvbmRlciAoY2lyY3VpdCBicmVha2VyKS4gKi9cbmNvbnN0IHRpbWVkT3V0U3RvcmFnZXMgPSBuZXcgV2Vha1NldDxQaWxsb3dmb3J0U3RvcmFnZT4oKTtcblxuZnVuY3Rpb24gZ2V0UGlsbG93Zm9ydCgpOiBQaWxsb3dmb3J0R2xvYmFsIHwgdW5kZWZpbmVkIHtcbiAgcmV0dXJuIChnbG9iYWxUaGlzIGFzIHtwaWxsb3dmb3J0PzogUGlsbG93Zm9ydEdsb2JhbH0pLnBpbGxvd2ZvcnQ7XG59XG5cbmZ1bmN0aW9uIGNhbGxIb3N0U3RvcmFnZTxUPihcbiAgc3RvcmFnZTogUGlsbG93Zm9ydFN0b3JhZ2UsXG4gIGZuOiAoKSA9PiBQcm9taXNlPFQ+LFxuKTogUHJvbWlzZTxUPiB7XG4gIGlmICh0aW1lZE91dFN0b3JhZ2VzLmhhcyhzdG9yYWdlKSkge1xuICAgIHJldHVybiBQcm9taXNlLnJlamVjdChuZXcgRXJyb3IoJ0hvc3Qgc3RvcmFnZSB0aW1lZCBvdXQnKSk7XG4gIH1cbiAgcmV0dXJuIG5ldyBQcm9taXNlPFQ+KChyZXNvbHZlLCByZWplY3QpID0+IHtcbiAgICBsZXQgc2V0dGxlZCA9IGZhbHNlO1xuICAgIGNvbnN0IHRpbWVyID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBpZiAoc2V0dGxlZCkgcmV0dXJuO1xuICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICB0aW1lZE91dFN0b3JhZ2VzLmFkZChzdG9yYWdlKTtcbiAgICAgIGNvbnNvbGUud2FybihcbiAgICAgICAgJ1t3ZWIta2l0XSBob3N0IHN0b3JhZ2UgdGltZWQgb3V0OyBmYWxsaW5nIGJhY2sgdG8gbG9jYWxTdG9yYWdlIGZvciB0aGlzIHNlc3Npb24uJyxcbiAgICAgICk7XG4gICAgICByZWplY3QobmV3IEVycm9yKCdIb3N0IHN0b3JhZ2UgdGltZWQgb3V0JykpO1xuICAgIH0sIEhPU1RfU1RPUkFHRV9USU1FT1VUX01TKTtcblxuICAgIFByb21pc2UucmVzb2x2ZSgpXG4gICAgICAudGhlbihmbilcbiAgICAgIC50aGVuKFxuICAgICAgICAodmFsdWUpID0+IHtcbiAgICAgICAgICBjbGVhclRpbWVvdXQodGltZXIpO1xuICAgICAgICAgIGlmICghc2V0dGxlZCkge1xuICAgICAgICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICAgICAgICByZXNvbHZlKHZhbHVlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIChlcnIpID0+IHtcbiAgICAgICAgICBjbGVhclRpbWVvdXQodGltZXIpO1xuICAgICAgICAgIGlmICghc2V0dGxlZCkge1xuICAgICAgICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICAgICAgICByZWplY3QoZXJyKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICApO1xuICB9KTtcbn1cblxuZnVuY3Rpb24gcmVhZExvY2FsU3RvcmFnZTxUPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlOiBUKTogVCB7XG4gIHRyeSB7XG4gICAgY29uc3QgcmF3ID0gZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LmdldEl0ZW0oa2V5KTtcbiAgICBpZiAocmF3ID09PSBudWxsIHx8IHJhdyA9PT0gdW5kZWZpbmVkKSByZXR1cm4gZGVmYXVsdFZhbHVlO1xuICAgIHJldHVybiBKU09OLnBhcnNlKHJhdykgYXMgVDtcbiAgfSBjYXRjaCB7XG4gICAgcmV0dXJuIGRlZmF1bHRWYWx1ZTtcbiAgfVxufVxuXG5mdW5jdGlvbiB3cml0ZUxvY2FsU3RvcmFnZShrZXk6IHN0cmluZywgdmFsdWU6IHVua25vd24pOiB2b2lkIHtcbiAgdHJ5IHtcbiAgICBpZiAodmFsdWUgPT09IHVuZGVmaW5lZCkge1xuICAgICAgZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LnJlbW92ZUl0ZW0oa2V5KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2VyaWFsaXplZCA9IEpTT04uc3RyaW5naWZ5KHZhbHVlKTtcbiAgICBpZiAoc2VyaWFsaXplZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBnbG9iYWxUaGlzLmxvY2FsU3RvcmFnZT8uc2V0SXRlbShrZXksIHNlcmlhbGl6ZWQpO1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gT3BhcXVlIGJsb2I6IGlmcmFtZXMgYW5kIHF1b3RhIGVycm9ycyB0aHJvdzsgaWdub3JlIHNhZmVseS5cbiAgfVxufVxuXG4vKipcbiAqIFJlYWRzIHBlcnNpc3RlZCBKU09OIGZvciBga2V5YCwgZmFsbGluZyBiYWNrIHRvIGBsb2NhbFN0b3JhZ2VgIGFuZCB0aGVuXG4gKiBgZGVmYXVsdFZhbHVlYCB3aGVuIG1pc3Npbmcgb3IgdW5yZWFkYWJsZS5cbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGxvYWRTdGF0ZTxUPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlOiBUKTogUHJvbWlzZTxUPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5nZXQpIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdmFsdWUgPSBhd2FpdCBjYWxsSG9zdFN0b3JhZ2Uoc3RvcmFnZSwgKCkgPT5cbiAgICAgICAgc3RvcmFnZS5nZXQ8VD4oa2V5LCBkZWZhdWx0VmFsdWUpLFxuICAgICAgKTtcbiAgICAgIHJldHVybiB2YWx1ZSA9PT0gbnVsbCB8fCB2YWx1ZSA9PT0gdW5kZWZpbmVkID8gZGVmYXVsdFZhbHVlIDogdmFsdWU7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggdG8gbG9jYWxTdG9yYWdlIGZhbGxiYWNrLlxuICAgIH1cbiAgfVxuICByZXR1cm4gcmVhZExvY2FsU3RvcmFnZShrZXksIGRlZmF1bHRWYWx1ZSk7XG59XG5cbi8qKlxuICogUGVyc2lzdHMgSlNPTi1zZXJpYWxpemFibGUgYHZhbHVlYCB1bmRlciBga2V5YCB2aWEgcGxhdGZvcm0gc3RvcmFnZSwgZmFsbGluZ1xuICogYmFjayB0byBgbG9jYWxTdG9yYWdlYC4gTmV2ZXIgdGhyb3dzIG9uIHN0b3JhZ2UgdW5hdmFpbGFiaWxpdHkuXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzYXZlU3RhdGU8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBUKTogUHJvbWlzZTxUPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5zZXQpIHtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIGF3YWl0IGNhbGxIb3N0U3RvcmFnZShzdG9yYWdlLCAoKSA9PiBzdG9yYWdlLnNldChrZXksIHZhbHVlKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggdG8gbG9jYWxTdG9yYWdlIGZhbGxiYWNrLlxuICAgIH1cbiAgfVxuICB3cml0ZUxvY2FsU3RvcmFnZShrZXksIHZhbHVlKTtcbiAgcmV0dXJuIHZhbHVlO1xufVxuXG4vKiogRGVsZXRlcyBga2V5YCBmcm9tIHBsYXRmb3JtIHN0b3JhZ2UgKG9yIGBsb2NhbFN0b3JhZ2VgIGZhbGxiYWNrKS4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBkZWxldGVTdGF0ZShrZXk6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8uZGVsZXRlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IGNhbGxIb3N0U3RvcmFnZShzdG9yYWdlLCAoKSA9PiBzdG9yYWdlLmRlbGV0ZShrZXkpKTtcbiAgICAgIHJldHVybjtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIEZhbGwgdGhyb3VnaCB0byBsb2NhbFN0b3JhZ2UgZmFsbGJhY2suXG4gICAgfVxuICB9XG4gIHRyeSB7XG4gICAgZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LnJlbW92ZUl0ZW0oa2V5KTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIGluIG9wYXF1ZSBpZnJhbWVzLlxuICB9XG59XG5cbmZ1bmN0aW9uIG1pcnJvckF1dG9TYXZlVG9Mb2NhbFN0b3JhZ2UoXG4gIGRhdGE6IHVua25vd24sXG4gIG9wdGlvbnM6IEF1dG9TYXZlT3B0aW9ucyxcbik6IHZvaWQge1xuICBpZiAoZGF0YSA9PT0gdW5kZWZpbmVkIHx8IGRhdGEgPT09IG51bGwpIHJldHVybjtcbiAgaWYgKG9wdGlvbnMua2V5KSB7XG4gICAgd3JpdGVMb2NhbFN0b3JhZ2Uob3B0aW9ucy5rZXksIGRhdGEpO1xuICB9IGVsc2UgaWYgKHR5cGVvZiBkYXRhID09PSAnb2JqZWN0JyAmJiAhQXJyYXkuaXNBcnJheShkYXRhKSkge1xuICAgIGZvciAoY29uc3QgW2ssIHZdIG9mIE9iamVjdC5lbnRyaWVzKGRhdGEgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pKSB7XG4gICAgICBpZiAodiAhPT0gdW5kZWZpbmVkKSB3cml0ZUxvY2FsU3RvcmFnZShrLCB2KTtcbiAgICB9XG4gIH1cbn1cblxuYXN5bmMgZnVuY3Rpb24gcGVyc2lzdEF1dG9TYXZlUmVzdWx0KFxuICBkYXRhOiB1bmtub3duLFxuICBvcHRpb25zOiBBdXRvU2F2ZU9wdGlvbnMsXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgaWYgKGRhdGEgPT09IHVuZGVmaW5lZCB8fCBkYXRhID09PSBudWxsKSByZXR1cm47XG4gIGlmIChvcHRpb25zLmtleSkge1xuICAgIGF3YWl0IHNhdmVTdGF0ZShvcHRpb25zLmtleSwgZGF0YSk7XG4gIH0gZWxzZSBpZiAodHlwZW9mIGRhdGEgPT09ICdvYmplY3QnICYmICFBcnJheS5pc0FycmF5KGRhdGEpKSB7XG4gICAgYXdhaXQgUHJvbWlzZS5hbGwoXG4gICAgICBPYmplY3QuZW50cmllcyhkYXRhIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KVxuICAgICAgICAuZmlsdGVyKChbLCB2XSkgPT4gdiAhPT0gdW5kZWZpbmVkKVxuICAgICAgICAubWFwKChbaywgdl0pID0+IHNhdmVTdGF0ZShrLCB2KSksXG4gICAgKTtcbiAgfVxufVxuXG4vKipcbiAqIFJlZ2lzdGVycyBhbiBhdXRvLXNhdmUgY2FsbGJhY2sgdXNpbmcgYHBpbGxvd2ZvcnQuc3RvcmFnZS5vbkF1dG9TYXZlYCB3aGVuXG4gKiBhdmFpbGFibGUsIG9yIGZhbGxzIGJhY2sgdG8gYHZpc2liaWxpdHljaGFuZ2VgLCBgcGFnZWhpZGVgLCBhbmQgYSBwZXJpb2RpY1xuICogdGltZXIgd3JpdGluZyB0aHJvdWdoIGBzYXZlU3RhdGVgLiBSZXR1cm5zIGB1bnN1YnNjcmliZSgpYC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHJlZ2lzdGVyQXV0b1NhdmUoXG4gIGNhbGxiYWNrOiBBdXRvU2F2ZUNhbGxiYWNrLFxuICBvcHRpb25zOiBBdXRvU2F2ZU9wdGlvbnMgPSB7fSxcbik6ICgpID0+IHZvaWQge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8ub25BdXRvU2F2ZSAmJiAhdGltZWRPdXRTdG9yYWdlcy5oYXMoc3RvcmFnZSkpIHtcbiAgICByZXR1cm4gc3RvcmFnZS5vbkF1dG9TYXZlKGFzeW5jIChyZWFzb24pID0+IHtcbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCBjYWxsYmFjayhyZWFzb24pO1xuICAgICAgaWYgKHRpbWVkT3V0U3RvcmFnZXMuaGFzKHN0b3JhZ2UpKSB7XG4gICAgICAgIGF3YWl0IHBlcnNpc3RBdXRvU2F2ZVJlc3VsdChkYXRhLCBvcHRpb25zKTtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIC8vIE1pcnJvciB0byBsb2NhbFN0b3JhZ2UgKGNhdWdodCBuby1vcCBpbiByZWFsIFBpbGxvd2ZvcnQgZ2FtZSBpZnJhbWVzKVxuICAgICAgLy8gc28gaG9zdGxlc3MgaWZyYW1lcyBzdGlsbCBwZXJzaXN0IGlmIG5vIGVhcmxpZXIgcmVhZCB0aW1lZCBvdXQsIHdoaWxlXG4gICAgICAvLyByZXR1cm5pbmcgYGRhdGFgIHByZXNlcnZlcyBzdG9yYWdlLmpzJ3Mgc2V0QmF0Y2ggKyBmbHVzaEltbWVkaWF0ZS5cbiAgICAgIG1pcnJvckF1dG9TYXZlVG9Mb2NhbFN0b3JhZ2UoZGF0YSwgb3B0aW9ucyk7XG4gICAgICByZXR1cm4gZGF0YTtcbiAgICB9LCBvcHRpb25zKTtcbiAgfVxuXG4gIGxldCBkaXNwb3NlZCA9IGZhbHNlO1xuICBjb25zdCBydW4gPSBhc3luYyAocmVhc29uOiBzdHJpbmcpID0+IHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICB0cnkge1xuICAgICAgY29uc3QgZGF0YSA9IGF3YWl0IGNhbGxiYWNrKHJlYXNvbik7XG4gICAgICBhd2FpdCBwZXJzaXN0QXV0b1NhdmVSZXN1bHQoZGF0YSwgb3B0aW9ucyk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ1t3ZWIta2l0XSBhdXRvLXNhdmU6JywgZXJyb3IpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBhYm9ydCA9IG5ldyBBYm9ydENvbnRyb2xsZXIoKTtcbiAgY29uc3QgbGlzdGVuZXJPcHRzID0ge3NpZ25hbDogYWJvcnQuc2lnbmFsfTtcbiAgY29uc3QgZG9jID0gKGdsb2JhbFRoaXMgYXMge2RvY3VtZW50PzogRG9jdW1lbnR9KS5kb2N1bWVudDtcbiAgY29uc3Qgd2luID0gKGdsb2JhbFRoaXMgYXMge3dpbmRvdz86IFdpbmRvd30pLndpbmRvdztcbiAgZG9jPy5hZGRFdmVudExpc3RlbmVyKFxuICAgICd2aXNpYmlsaXR5Y2hhbmdlJyxcbiAgICAoKSA9PiB7XG4gICAgICBpZiAoZG9jPy52aXNpYmlsaXR5U3RhdGUgPT09ICdoaWRkZW4nKSB2b2lkIHJ1bigndmlzaWJpbGl0eWNoYW5nZScpO1xuICAgIH0sXG4gICAgbGlzdGVuZXJPcHRzLFxuICApO1xuICB3aW4/LmFkZEV2ZW50TGlzdGVuZXIoJ3BhZ2VoaWRlJywgKCkgPT4gdm9pZCBydW4oJ3BhZ2VoaWRlJyksIGxpc3RlbmVyT3B0cyk7XG5cbiAgY29uc3QgcmF3SW50ZXJ2YWwgPSBvcHRpb25zLmludGVydmFsTXMgPz8gMTAwMDA7XG4gIGxldCB0aW1lcjogUmV0dXJuVHlwZTx0eXBlb2Ygc2V0SW50ZXJ2YWw+IHwgbnVsbCA9IG51bGw7XG4gIGlmIChOdW1iZXIuaXNGaW5pdGUocmF3SW50ZXJ2YWwpICYmIHJhd0ludGVydmFsID4gMCkge1xuICAgIGNvbnN0IGNsYW1wZWRNcyA9IE1hdGgubWF4KDEwMDAsIHJhd0ludGVydmFsKTtcbiAgICB0aW1lciA9IHNldEludGVydmFsKCgpID0+IHZvaWQgcnVuKCdpbnRlcnZhbCcpLCBjbGFtcGVkTXMpO1xuICB9XG5cbiAgcmV0dXJuICgpID0+IHtcbiAgICBkaXNwb3NlZCA9IHRydWU7XG4gICAgYWJvcnQuYWJvcnQoKTtcbiAgICBpZiAodGltZXIgIT09IG51bGwpIGNsZWFySW50ZXJ2YWwodGltZXIpO1xuICB9O1xufVxuXG4vKipcbiAqIFNob3dzIG9yIHVwZGF0ZXMgdG91Y2ggY29udHJvbHMgb24gcGhvbmVzLCBvciBoaWRlcyB0aGVtIHdoZW4gYG51bGxgLlxuICogU2FmZSBuby1vcCB3aGVuIHRoZSB0b3VjaC1nYW1lcGFkIHNjcmlwdCBpcyBub3QgbG9hZGVkLlxuICovXG5leHBvcnQgZnVuY3Rpb24gc2V0VG91Y2hDb250cm9scyhjb250cm9sczogR2FtZXBhZENvbnRyb2xzIHwgbnVsbCk6IHZvaWQge1xuICB0cnkge1xuICAgIChcbiAgICAgIGdsb2JhbFRoaXMgYXMge3BpbGxvd2ZvcnQ/OiBQaWxsb3dmb3J0R2xvYmFsfVxuICAgICkucGlsbG93Zm9ydD8uZ2FtZXBhZD8uc2V0Q29udHJvbHMoY29udHJvbHMpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgaWYgdG91Y2gtZ2FtZXBhZCBob3N0IHNjcmlwdCBpcyB1bmF2YWlsYWJsZS5cbiAgfVxufVxuIiwgImltcG9ydCB0eXBlIHsgQWJpbGl0eUNvbmZpZywgRXZvbHV0aW9uUGF0aCwgU2F2ZURhdGEsIFdvcmxkTWV0YSB9IGZyb20gJy4uL3R5cGVzLmpzJztcblxuZXhwb3J0IGNvbnN0IFdPUkxEUzogV29ybGRNZXRhW10gPSBbXG4gIHtcbiAgICBpZDogJ2hhdmVuJyxcbiAgICBpbmRleDogMCxcbiAgICBuYW1lOiAnVEhFIExBU1QgSEFWRU4nLFxuICAgIHN1YnRpdGxlOiAnQ2VudHJhbCBTYW5jdHVhcnkgSHViJyxcbiAgICBjYXRhc3Ryb3BoZTogJ0ZyYWN0dXJlIE5leHVzJyxcbiAgICBkZXNjcmlwdGlvbjpcbiAgICAgICdIdW1hbml0eVx1MjAxOXMgZnV0dXJpc3RpYyBiYXN0aW9uIGJ1aWx0IGFyb3VuZCB0aGUgQ2VudHJhbCBGcmFjdHVyZSBTcGlyZS4gU3BlYWsgd2l0aCBDb21tYW5kZXIgVmFuY2UsIHRlc3QgYWJpbGl0aWVzLCBvciBzdGVwIHRocm91Z2ggdGhlIFdvcmxkIFBvcnRhbC4nLFxuICAgIHN0YXR1czogJ2h1YicsXG4gICAgYWNjZW50OiAnIzJkZTJmZicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2ltcGFjdCcsXG4gICAgaW5kZXg6IDEsXG4gICAgbmFtZTogJ1dPUkxEIDE6IElNUEFDVCcsXG4gICAgc3VidGl0bGU6ICdNZXRlb3IgQXBvY2FseXBzZScsXG4gICAgY2F0YXN0cm9waGU6ICdPcmJpdGFsIEJvbWJhcmRtZW50JyxcbiAgICBkZXNjcmlwdGlvbjpcbiAgICAgICdBIHNoYXR0ZXJlZCBmdXR1cmlzdGljIG1lZ2FjaXR5IGJhdHRlcmVkIGJ5IG9yYml0YWwgbWV0ZW9ycyBhbmQgU3ltYmlvdGUgaW5jdXJzaW9ucy4gU3RhYmlsaXplIDMgRnJhY3R1cmUgUmVsYXlzIGFuZCBkZWZlYXQgdGhlIENvbG9zc2FsIFN5bWJpb3RlIEJlaGVtb3RoLicsXG4gICAgc3RhdHVzOiAncGxheWFibGUnLFxuICAgIGFjY2VudDogJyNmZjhhMmInLFxuICB9LFxuICB7XG4gICAgaWQ6ICd3aGl0ZW91dCcsXG4gICAgaW5kZXg6IDIsXG4gICAgbmFtZTogJ1dPUkxEIDI6IFdISVRFT1VUJyxcbiAgICBzdWJ0aXRsZTogJ0ljZSBBcG9jYWx5cHNlJyxcbiAgICBjYXRhc3Ryb3BoZTogJ0NyeW8gQ29sbGFwc2UnLFxuICAgIGRlc2NyaXB0aW9uOlxuICAgICAgJ0Zyb3plbiBtZWdhY2l0aWVzLCBzaGF0dGVyaW5nIGdsYWNpYWwgc2VhcywgYW5kIGxldGhhbCBibGl6emFyZHMuIE1hbmFnZSB0aGVybWFsIGNvcmVzIGFuZCB0cmF2ZXJzZSB1bnN0YWJsZSBpY2Ugc2hlbHZlcy4nLFxuICAgIHN0YXR1czogJ3VwY29taW5nJyxcbiAgICBhY2NlbnQ6ICcjN2NkOGZmJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnaW5mZXJubycsXG4gICAgaW5kZXg6IDMsXG4gICAgbmFtZTogJ1dPUkxEIDM6IElORkVSTk8nLFxuICAgIHN1YnRpdGxlOiAnVm9sY2FuaWMgQXBvY2FseXBzZScsXG4gICAgY2F0YXN0cm9waGU6ICdUZWN0b25pYyBFcnVwdGlvbicsXG4gICAgZGVzY3JpcHRpb246XG4gICAgICAnTGF2YS1jaG9rZWQgaW5kdXN0cmlhbCBtZWdhc3RydWN0dXJlcyBhbmQgYXNoLWNob2tlZCBjYWxkZXJhcy4gTmF2aWdhdGUgbWFnbWEgZmlzc3VyZXMgYW5kIHB5cm9jbGFzdGljIHN1cmdlcy4nLFxuICAgIHN0YXR1czogJ3VwY29taW5nJyxcbiAgICBhY2NlbnQ6ICcjZmY0ODI0JyxcbiAgfSxcbiAge1xuICAgIGlkOiAnZHJvd25pbmcnLFxuICAgIGluZGV4OiA0LFxuICAgIG5hbWU6ICdXT1JMRCA0OiBEUk9XTklORycsXG4gICAgc3VidGl0bGU6ICdGbG9vZCBBcG9jYWx5cHNlJyxcbiAgICBjYXRhc3Ryb3BoZTogJ0FieXNzYWwgRGVsdWdlJyxcbiAgICBkZXNjcmlwdGlvbjpcbiAgICAgICdTdWJtZXJnZWQgc2t5bGluZXMsIGZsb2F0aW5nIHN1cnZpdm9yIGFya3MsIGFuZCBwcmVzc3VyaXplZCB0cmVuY2ggbGFicy4gRGl2ZSBkZWVwIHdoaWxlIG1hbmFnaW5nIG94eWdlbiBhbmQgY3VycmVudHMuJyxcbiAgICBzdGF0dXM6ICd1cGNvbWluZycsXG4gICAgYWNjZW50OiAnIzI2YThmZicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3ZvaWRmYWxsJyxcbiAgICBpbmRleDogNSxcbiAgICBuYW1lOiAnV09STEQgNTogVk9JREZBTEwnLFxuICAgIHN1YnRpdGxlOiAnQ29zbWljIEFwb2NhbHlwc2UnLFxuICAgIGNhdGFzdHJvcGhlOiAnRGltZW5zaW9uYWwgVGVhcicsXG4gICAgZGVzY3JpcHRpb246XG4gICAgICAnRnJhY3R1cmVkIGlzbGFuZHMgc3VzcGVuZGVkIGluIHplcm8tZ3Jhdml0eSBzcGFjZSB3aXRoIGludmVydGVkIGFyY2hpdGVjdHVyZSBhbmQgY29zbWljIHJpZnRzLicsXG4gICAgc3RhdHVzOiAndXBjb21pbmcnLFxuICAgIGFjY2VudDogJyNiNjRjZmYnLFxuICB9LFxuICB7XG4gICAgaWQ6ICdleHRpbmN0aW9uJyxcbiAgICBpbmRleDogNixcbiAgICBuYW1lOiAnV09STEQgNjogRVhUSU5DVElPTicsXG4gICAgc3VidGl0bGU6ICdCaW9sb2dpY2FsIEFwb2NhbHlwc2UnLFxuICAgIGNhdGFzdHJvcGhlOiAnU3ltYmlvdGUgQmxvb20nLFxuICAgIGRlc2NyaXB0aW9uOlxuICAgICAgJ092ZXJncm93biBiaW9sdW1pbmVzY2VudCBydWlucyBhbmQgbXV0YXRlZCBhcGV4IGVjb3N5c3RlbXMgd2hlcmUgdGhlIFN5bWJpb3RlIGhpdmUgc3ByZWFkcyB1bmNoZWNrZWQuJyxcbiAgICBzdGF0dXM6ICd1cGNvbWluZycsXG4gICAgYWNjZW50OiAnIzMyZjU5YicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3dhcmZyb250JyxcbiAgICBpbmRleDogNyxcbiAgICBuYW1lOiAnV09STEQgNzogV0FSRlJPTlQnLFxuICAgIHN1YnRpdGxlOiAnUG9saXRpY2FsIEFwb2NhbHlwc2UnLFxuICAgIGNhdGFzdHJvcGhlOiAnRmFjdGlvbiBDb2xsYXBzZScsXG4gICAgZGVzY3JpcHRpb246XG4gICAgICAnQ29udGVzdGVkIHJ1aW5lZCBjYXBpdGFscyB0b3JuIGJldHdlZW4gcml2YWwgc3Vydml2b3IgY29hbGl0aW9ucy4gRm9yZ2UgYWxsaWFuY2VzIGFuZCBkZWZlbmQgc3Ryb25naG9sZHMuJyxcbiAgICBzdGF0dXM6ICd1cGNvbWluZycsXG4gICAgYWNjZW50OiAnI2U4YzQ1NCcsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3Npbmd1bGFyaXR5JyxcbiAgICBpbmRleDogOCxcbiAgICBuYW1lOiAnV09STEQgODogU0lOR1VMQVJJVFknLFxuICAgIHN1YnRpdGxlOiAnQUkgJiBUZWNoIEFwb2NhbHlwc2UnLFxuICAgIGNhdGFzdHJvcGhlOiAnTWFjaGluZSBBd2FrZW5pbmcnLFxuICAgIGRlc2NyaXB0aW9uOlxuICAgICAgJ0F1dG9ub21vdXMgbWVnYS1mYWN0b3JpZXMgcnVsZWQgYnkgcm9ndWUgc3ludGhldGljIGludGVsbGlnZW5jZXMuIEhhY2sgcmVsYXlzIGFuZCB1bmNvdmVyIHRoZSBvcmlnaW4gb2YgdGhlIEZpcnN0IEZyYWN0dXJlLicsXG4gICAgc3RhdHVzOiAndXBjb21pbmcnLFxuICAgIGFjY2VudDogJyNmZjNiN2QnLFxuICB9LFxuXTtcblxuZXhwb3J0IGNvbnN0IEFCSUxJVElFUzogQWJpbGl0eUNvbmZpZ1tdID0gW1xuICB7XG4gICAgaWQ6IDEsXG4gICAgY29kZTogJ2dyYXZpdHlfc2hpZnQnLFxuICAgIG5hbWU6ICdHcmF2aXR5IFNoaWZ0JyxcbiAgICBzaG9ydE5hbWU6ICdHUkFWSVRZJyxcbiAgICBrZXlMYWJlbDogJzEvUScsXG4gICAgYWx0S2V5OiAnS2V5UScsXG4gICAgaWNvbjogJ1x1MjVDRScsXG4gICAgZW5lcmd5Q29zdDogMjIsXG4gICAgY29vbGRvd246IDcsXG4gICAgY29sb3I6ICcjOWI2YmZmJyxcbiAgICBkZXNjcmlwdGlvbjogJ0xpZnRzIG5lYXJieSBlbmVtaWVzIGFuZCBkZWJyaXMgaW50byB6ZXJvLUcsIHRoZW4gc2xhbXMgdGhlbSBkb3duLicsXG4gIH0sXG4gIHtcbiAgICBpZDogMixcbiAgICBjb2RlOiAncmlmdF9wb3J0YWwnLFxuICAgIG5hbWU6ICdSaWZ0IFBvcnRhbCcsXG4gICAgc2hvcnROYW1lOiAnUE9SVEFMJyxcbiAgICBrZXlMYWJlbDogJzInLFxuICAgIGljb246ICdcdTJCMjEnLFxuICAgIGVuZXJneUNvc3Q6IDIwLFxuICAgIGNvb2xkb3duOiA5LFxuICAgIGNvbG9yOiAnIzJkZTJmZicsXG4gICAgZGVzY3JpcHRpb246ICdPcGVucyBsaW5rZWQgZW50cnkgJiBleGl0IGRpbWVuc2lvbmFsIHBvcnRhbHMgZm9yIGluc3RhbnQgdHJhdmVyc2FsLicsXG4gIH0sXG4gIHtcbiAgICBpZDogMyxcbiAgICBjb2RlOiAnZW5lcmd5X3B1bHNlJyxcbiAgICBuYW1lOiAnRW5lcmd5IFB1bHNlJyxcbiAgICBzaG9ydE5hbWU6ICdQVUxTRScsXG4gICAga2V5TGFiZWw6ICczL0UnLFxuICAgIGljb246ICdcdTI3MjYnLFxuICAgIGVuZXJneUNvc3Q6IDE4LFxuICAgIGNvb2xkb3duOiA1LFxuICAgIGNvbG9yOiAnIzNiZThmZicsXG4gICAgZGVzY3JpcHRpb246ICdSYWRpYWwgRnJhY3R1cmUgc2hvY2t3YXZlIHRoYXQgYmxhc3RzIGVuZW1pZXMgYW5kIGxhdW5jaGVzIGRlYnJpcy4nLFxuICB9LFxuICB7XG4gICAgaWQ6IDQsXG4gICAgY29kZTogJ3RpbWVfZWNobycsXG4gICAgbmFtZTogJ1RpbWUgRWNobycsXG4gICAgc2hvcnROYW1lOiAnVElNRScsXG4gICAga2V5TGFiZWw6ICc0L1InLFxuICAgIGFsdEtleTogJ0tleVInLFxuICAgIGljb246ICdcdTIxQkEnLFxuICAgIGVuZXJneUNvc3Q6IDI2LFxuICAgIGNvb2xkb3duOiAxMSxcbiAgICBjb2xvcjogJyNmZmQyNGMnLFxuICAgIGRlc2NyaXB0aW9uOiAnU2xvd3MgbmVhcmJ5IGVuZW1pZXMgJiBtZXRlb3JzIHdoaWxlIHJld2luZGluZyB5b3VyIHBvc2l0aW9uIGFuZCBoZWFsdGguJyxcbiAgfSxcbiAge1xuICAgIGlkOiA1LFxuICAgIGNvZGU6ICdwaGFzZV9kYXNoJyxcbiAgICBuYW1lOiAnUGhhc2UgRGFzaCcsXG4gICAgc2hvcnROYW1lOiAnREFTSCcsXG4gICAga2V5TGFiZWw6ICc1L0YnLFxuICAgIGFsdEtleTogJ0tleUYnLFxuICAgIGljb246ICdcdTAwQkInLFxuICAgIGVuZXJneUNvc3Q6IDE0LFxuICAgIGNvb2xkb3duOiAzLjUsXG4gICAgY29sb3I6ICcjNTJmN2ZmJyxcbiAgICBkZXNjcmlwdGlvbjogJ1JhcGlkIGRpbWVuc2lvbmFsIGJsaW5rIGZvcndhcmQgd2l0aCBicmllZiBpbnZ1bG5lcmFiaWxpdHkuJyxcbiAgfSxcbiAge1xuICAgIGlkOiA2LFxuICAgIGNvZGU6ICdlbmVyZ3lfc2hpZWxkJyxcbiAgICBuYW1lOiAnRW5lcmd5IFNoaWVsZCcsXG4gICAgc2hvcnROYW1lOiAnU0hJRUxEJyxcbiAgICBrZXlMYWJlbDogJzYnLFxuICAgIGljb246ICdcdTI1QzgnLFxuICAgIGVuZXJneUNvc3Q6IDI0LFxuICAgIGNvb2xkb3duOiAxMixcbiAgICBjb2xvcjogJyMzMmY1OWInLFxuICAgIGRlc2NyaXB0aW9uOiAnRGVwbG95cyBhIHByb3RlY3RpdmUgRnJhY3R1cmUgYmFycmllciB0aGF0IGJsb2NrcyBkYW1hZ2UgYW5kIGluZmVjdGlvbi4nLFxuICB9LFxuICB7XG4gICAgaWQ6IDcsXG4gICAgY29kZTogJ2FyY2hpdGVjdCcsXG4gICAgbmFtZTogJ0FyY2hpdGVjdCcsXG4gICAgc2hvcnROYW1lOiAnQlVJTEQnLFxuICAgIGtleUxhYmVsOiAnNycsXG4gICAgaWNvbjogJ1x1MjVBNicsXG4gICAgZW5lcmd5Q29zdDogMTYsXG4gICAgY29vbGRvd246IDYsXG4gICAgY29sb3I6ICcjNjNiOGZmJyxcbiAgICBkZXNjcmlwdGlvbjogJ01hdGVyaWFsaXplcyBhIHNvbGlkIGhhcmQtbGlnaHQgcGxhdGZvcm0gYWhlYWQgZm9yIGVsZXZhdGlvbiBvciBjb3Zlci4nLFxuICB9LFxuICB7XG4gICAgaWQ6IDgsXG4gICAgY29kZTogJ2ZyYWN0dXJlX3N1cmdlJyxcbiAgICBuYW1lOiAnRnJhY3R1cmUgU3VyZ2UnLFxuICAgIHNob3J0TmFtZTogJ1NVUkdFJyxcbiAgICBrZXlMYWJlbDogJzgvVCcsXG4gICAgYWx0S2V5OiAnS2V5VCcsXG4gICAgaWNvbjogJ1x1MjZBMScsXG4gICAgZW5lcmd5Q29zdDogMzUsXG4gICAgY29vbGRvd246IDE4LFxuICAgIGNvbG9yOiAnI2ZmOGEyYicsXG4gICAgZGVzY3JpcHRpb246ICdPdmVyY2hhcmdlcyBzcGVlZCwgZGFtYWdlLCBhbmQgRnJhY3R1cmUgcmVnZW5lcmF0aW9uIGZvciA4IHNlY29uZHMuJyxcbiAgfSxcbl07XG5cbmV4cG9ydCBjb25zdCBFVk9MVVRJT05fUEFUSFM6IFJlY29yZDxcbiAgRXZvbHV0aW9uUGF0aCxcbiAgeyBuYW1lOiBzdHJpbmc7IHRpdGxlOiBzdHJpbmc7IGJvbnVzOiBzdHJpbmc7IGNvbG9yOiBzdHJpbmcgfVxuPiA9IHtcbiAgaHVtYW46IHtcbiAgICBuYW1lOiAnSFVNQU4gVkFOR1VBUkQnLFxuICAgIHRpdGxlOiAnVGFjdGljYWwgRXhvLUVuZ2luZWVyaW5nJyxcbiAgICBib251czogJysyNSBNYXggSGVhbHRoICYgKzM1JSBJbmZlY3Rpb24gUmVzaXN0YW5jZScsXG4gICAgY29sb3I6ICcjMzJmNTliJyxcbiAgfSxcbiAgZnJhY3R1cmVkOiB7XG4gICAgbmFtZTogJ0ZSQUNUVVJFRCBDT05EVUlUJyxcbiAgICB0aXRsZTogJ0RpbWVuc2lvbmFsIFJlc29uYW5jZScsXG4gICAgYm9udXM6ICcrMzAlIEVuZXJneSBSZWdlbiAmIC0yMCUgQWJpbGl0eSBDb29sZG93bnMnLFxuICAgIGNvbG9yOiAnIzJkZTJmZicsXG4gIH0sXG4gIHN5bWJpb3RlOiB7XG4gICAgbmFtZTogJ1NZTUJJT1RFIEhZQlJJRCcsXG4gICAgdGl0bGU6ICdBZGFwdGl2ZSBCaW8tTXV0YXRpb24nLFxuICAgIGJvbnVzOiAnKzI1JSBNZWxlZSBEYW1hZ2UgJiBMaWZlLVN0ZWFsIG9uIENvcnJ1cHRpb24nLFxuICAgIGNvbG9yOiAnI2ZmMmU1YicsXG4gIH0sXG59O1xuXG5leHBvcnQgY29uc3QgQ09NTUFOREVSX0RJQUxPR1VFOiBzdHJpbmdbXSA9IFtcbiAgJ1Zhbmd1YXJkLCB3ZWxjb21lIHRvIFRoZSBMYXN0IEhhdmVuLiBFaWdodCBmcmFjdHVyZWQgcmVhbGl0aWVzIGFyZSBjb2xsYXBzaW5nIGludG8gb3VyIG5leHVzXHUyMDE0YW5kIFdvcmxkIDE6IElNUEFDVCBpcyB0ZWFyaW5nIGFwYXJ0IGZpcnN0LicsXG4gICdPcmJpdGFsIG1ldGVvcnMgYXJlIGxldmVsbGluZyB0aGUgbWVnYWNpdHksIGFuZCB0aGUgU3ltYmlvdGUgaGl2ZSBoYXMgc3VyZmFjZWQgYmVuZWF0aCB0aGUgY2VudHJhbCBjcmF0ZXIuIElmIHRoZSB0aHJlZSBGcmFjdHVyZSBSZWxheXMgZmFpbCwgdGhlIHJpZnQgd2lsbCBjb25zdW1lIEhhdmVuLicsXG4gICdVc2UgeW91ciBGcmFjdHVyZSBhYmlsaXRpZXMgY3JlYXRpdmVseTogbGlmdCBkZWJyaXMgd2l0aCBHcmF2aXR5IFNoaWZ0IFsxL1FdLCBibGFzdCBpdCB3aXRoIEVuZXJneSBQdWxzZSBbM10sIG9yIGJlbmQgdGltZSB3aXRoIFRpbWUgRWNobyBbNC9SXS4gSWYgdGhlIFN5bWJpb3RlIGluZmVjdHMgeW91LCBwcmVzcyBbQ10gdG8gcHVyZ2Ugd2l0aCBGcmFjdHVyZSBFbmVyZ3kuJyxcbiAgJ1N0ZXAgdGhyb3VnaCB0aGUgYW1iZXIgSU1QQUNUIFBvcnRhbCBiZWhpbmQgdGhlIFNwaXJlIHdoZW5ldmVyIHlvdSBhcmUgcmVhZHkuIFN0YWJpbGl6ZSBhbGwgMyBSZWxheXMgYW5kIGJyaW5nIGRvd24gdGhlIENvbG9zc2FsIFN5bWJpb3RlIEJlaGVtb3RoLicsXG5dO1xuXG5leHBvcnQgY29uc3QgU1RPUllfQ0hBUFRFUlMgPSBbXG4gIHsgaWQ6ICdQJywgdGl0bGU6ICdQcm9sb2d1ZSBcdTIwMTQgVGhlIEZpcnN0IEZyYWN0dXJlJywgc3RhdHVzOiAnQ09NUExFVEVEJyB9LFxuICB7IGlkOiAnMScsIHRpdGxlOiAnQ2hhcHRlciAxIFx1MjAxNCBUaGUgRmFsbGluZyBXb3JsZCAoSU1QQUNUKScsIHN0YXR1czogJ0FDVElWRSBNSVNTSU9OJyB9LFxuICB7IGlkOiAnMicsIHRpdGxlOiAnQ2hhcHRlciAyIFx1MjAxNCBUaGUgRnJvemVuIFNpbGVuY2UgKFdISVRFT1VUKScsIHN0YXR1czogJ1VQQ09NSU5HJyB9LFxuICB7IGlkOiAnMycsIHRpdGxlOiAnQ2hhcHRlciAzIFx1MjAxNCBJbnRvIFRoZSBJbmZlcm5vIChJTkZFUk5PKScsIHN0YXR1czogJ1VQQ09NSU5HJyB9LFxuICB7IGlkOiAnNCcsIHRpdGxlOiAnQ2hhcHRlciA0IFx1MjAxNCBUaGUgRHJvd25lZCBLaW5nZG9tIChEUk9XTklORyknLCBzdGF0dXM6ICdVUENPTUlORycgfSxcbiAgeyBpZDogJzUnLCB0aXRsZTogJ0NoYXB0ZXIgNSBcdTIwMTQgVGhlIFZvaWQgKFZPSURGQUxMKScsIHN0YXR1czogJ1VQQ09NSU5HJyB9LFxuICB7IGlkOiAnNicsIHRpdGxlOiAnQ2hhcHRlciA2IFx1MjAxNCBUaGUgSW5mZWN0ZWQgKEVYVElOQ1RJT04pJywgc3RhdHVzOiAnVVBDT01JTkcnIH0sXG4gIHsgaWQ6ICc3JywgdGl0bGU6ICdDaGFwdGVyIDcgXHUyMDE0IFRoZSBMYXN0IFdhciAoV0FSRlJPTlQpJywgc3RhdHVzOiAnVVBDT01JTkcnIH0sXG4gIHsgaWQ6ICc4JywgdGl0bGU6ICdDaGFwdGVyIDggXHUyMDE0IFRoZSBNYWNoaW5lIEdvZCAoU0lOR1VMQVJJVFkpJywgc3RhdHVzOiAnVVBDT01JTkcnIH0sXG5dO1xuXG5leHBvcnQgY29uc3QgREVGQVVMVF9TQVZFOiBTYXZlRGF0YSA9IHtcbiAgc2NoZW1hVmVyc2lvbjogMSxcbiAgbGV2ZWw6IDEsXG4gIHhwOiAwLFxuICBoaWdoU2NvcmU6IDAsXG4gIGV2b2x1dGlvblBhdGg6ICdmcmFjdHVyZWQnLFxuICByZWxheXNTdGFiaWxpemVkVG90YWw6IDAsXG4gIGJvc3Nlc0RlZmVhdGVkOiAwLFxuICB1bmxvY2tlZFdvcmxkczogWydoYXZlbicsICdpbXBhY3QnXSxcbiAgc2V0dGluZ3M6IHtcbiAgICBtdXRlZDogZmFsc2UsXG4gICAgYmdtVm9sdW1lOiAwLjQyLFxuICAgIHNmeFZvbHVtZTogMC43MixcbiAgICBtb3VzZVNlbnNpdGl2aXR5OiAxLjAsXG4gICAgZm92OiA2MixcbiAgICBibG9vbUVuYWJsZWQ6IHRydWUsXG4gIH0sXG59O1xuIiwgImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCB7IEdMVEZMb2FkZXIgfSBmcm9tICd0aHJlZS9hZGRvbnMvbG9hZGVycy9HTFRGTG9hZGVyLmpzJztcblxuZXhwb3J0IGludGVyZmFjZSBMb2FkZWRBc3NldHMge1xuICBtb2RlbHM6IHtcbiAgICBwbGF5ZXI6IFRIUkVFLkdyb3VwO1xuICAgIG5wY0NvbW1hbmRlcjogVEhSRUUuR3JvdXA7XG4gICAgc3RhbGtlcjogVEhSRUUuR3JvdXA7XG4gICAgYnJ1dGU6IFRIUkVFLkdyb3VwO1xuICAgIGJlaGVtb3RoOiBUSFJFRS5Hcm91cDtcbiAgICByZWxheTogVEhSRUUuR3JvdXA7XG4gICAgaGF2ZW5TcGlyZTogVEhSRUUuR3JvdXA7XG4gICAgd29ybGRQb3J0YWw6IFRIUkVFLkdyb3VwO1xuICB9O1xuICB0ZXh0dXJlczoge1xuICAgIGhhdmVuRmxvb3I6IFRIUkVFLlRleHR1cmU7XG4gICAgaW1wYWN0R3JvdW5kOiBUSFJFRS5UZXh0dXJlO1xuICAgIGJ1aWxkaW5nRmFjYWRlOiBUSFJFRS5UZXh0dXJlO1xuICB9O1xuICBjb250YWN0U2hhZG93TWF0OiBUSFJFRS5TaGFkZXJNYXRlcmlhbDtcbn1cblxuZnVuY3Rpb24gbG9hZEdsYihsb2FkZXI6IEdMVEZMb2FkZXIsIHVybDogc3RyaW5nKTogUHJvbWlzZTxUSFJFRS5Hcm91cD4ge1xuICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUsIHJlamVjdCkgPT4ge1xuICAgIGxvYWRlci5sb2FkKFxuICAgICAgdXJsLFxuICAgICAgKGdsdGYpID0+IHtcbiAgICAgICAgY29uc3Qgcm9vdCA9IGdsdGYuc2NlbmU7XG4gICAgICAgIHJvb3QudHJhdmVyc2UoKG9iaikgPT4ge1xuICAgICAgICAgIGlmIChvYmogaW5zdGFuY2VvZiBUSFJFRS5NZXNoKSB7XG4gICAgICAgICAgICBvYmouY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICAgICAgICBvYmoucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgLy8gR3JvdW5kIG1pblkgdG8gMCBjbGVhbmx5XG4gICAgICAgIGNvbnN0IGJveCA9IG5ldyBUSFJFRS5Cb3gzKCkuc2V0RnJvbU9iamVjdChyb290KTtcbiAgICAgICAgaWYgKE51bWJlci5pc0Zpbml0ZShib3gubWluLnkpICYmIE1hdGguYWJzKGJveC5taW4ueSkgPiAxZS00KSB7XG4gICAgICAgICAgcm9vdC5wb3NpdGlvbi55IC09IGJveC5taW4ueTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCB3cmFwcGVyID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgICAgIHdyYXBwZXIuYWRkKHJvb3QpO1xuICAgICAgICByZXNvbHZlKHdyYXBwZXIpO1xuICAgICAgfSxcbiAgICAgIHVuZGVmaW5lZCxcbiAgICAgIChlcnIpID0+IHJlamVjdChlcnIpXG4gICAgKTtcbiAgfSk7XG59XG5cbmZ1bmN0aW9uIGxvYWRUaWxlVGV4dHVyZShcbiAgbG9hZGVyOiBUSFJFRS5UZXh0dXJlTG9hZGVyLFxuICB1cmw6IHN0cmluZyxcbiAgcmVwZWF0WDogbnVtYmVyLFxuICByZXBlYXRZOiBudW1iZXJcbik6IFByb21pc2U8VEhSRUUuVGV4dHVyZT4ge1xuICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUsIHJlamVjdCkgPT4ge1xuICAgIGxvYWRlci5sb2FkKFxuICAgICAgdXJsLFxuICAgICAgKHRleCkgPT4ge1xuICAgICAgICB0ZXguY29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICAgICAgICB0ZXgud3JhcFMgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgICAgICAgdGV4LndyYXBUID0gVEhSRUUuUmVwZWF0V3JhcHBpbmc7XG4gICAgICAgIHRleC5yZXBlYXQuc2V0KHJlcGVhdFgsIHJlcGVhdFkpO1xuICAgICAgICB0ZXguYW5pc290cm9weSA9IDQ7XG4gICAgICAgIHJlc29sdmUodGV4KTtcbiAgICAgIH0sXG4gICAgICB1bmRlZmluZWQsXG4gICAgICAoZXJyKSA9PiByZWplY3QoZXJyKVxuICAgICk7XG4gIH0pO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlQ29udGFjdFNoYWRvd01hdGVyaWFsKCk6IFRIUkVFLlNoYWRlck1hdGVyaWFsIHtcbiAgcmV0dXJuIG5ldyBUSFJFRS5TaGFkZXJNYXRlcmlhbCh7XG4gICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgZGVwdGhXcml0ZTogZmFsc2UsXG4gICAgcG9seWdvbk9mZnNldDogdHJ1ZSxcbiAgICBwb2x5Z29uT2Zmc2V0RmFjdG9yOiAtMSxcbiAgICB1bmlmb3JtczogeyB1T3BhY2l0eTogeyB2YWx1ZTogMC41IH0gfSxcbiAgICB2ZXJ0ZXhTaGFkZXI6IGBcbiAgICAgIHZhcnlpbmcgdmVjMiB2VXY7XG4gICAgICB2b2lkIG1haW4oKSB7XG4gICAgICAgIHZVdiA9IHV2O1xuICAgICAgICBnbF9Qb3NpdGlvbiA9IHByb2plY3Rpb25NYXRyaXggKiBtb2RlbFZpZXdNYXRyaXggKiB2ZWM0KHBvc2l0aW9uLCAxLjApO1xuICAgICAgfVxuICAgIGAsXG4gICAgZnJhZ21lbnRTaGFkZXI6IGBcbiAgICAgIHVuaWZvcm0gZmxvYXQgdU9wYWNpdHk7XG4gICAgICB2YXJ5aW5nIHZlYzIgdlV2O1xuICAgICAgdm9pZCBtYWluKCkge1xuICAgICAgICBmbG9hdCBkID0gbGVuZ3RoKHZVdiAtIDAuNSkgKiAyLjA7XG4gICAgICAgIGZsb2F0IGFscGhhID0gKDEuMCAtIHNtb290aHN0ZXAoMC4xNSwgMS4wLCBkKSkgKiB1T3BhY2l0eTtcbiAgICAgICAgZ2xfRnJhZ0NvbG9yID0gdmVjNCgwLjAyLCAwLjAzLCAwLjA2LCBhbHBoYSk7XG4gICAgICB9XG4gICAgYCxcbiAgfSk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVTa3lEb21lKHplbml0aDogc3RyaW5nLCBob3Jpem9uOiBzdHJpbmcsIGdyb3VuZDogc3RyaW5nKToge1xuICBtZXNoOiBUSFJFRS5NZXNoO1xuICBtYXRlcmlhbDogVEhSRUUuU2hhZGVyTWF0ZXJpYWw7XG59IHtcbiAgY29uc3QgbWF0ZXJpYWwgPSBuZXcgVEhSRUUuU2hhZGVyTWF0ZXJpYWwoe1xuICAgIHNpZGU6IFRIUkVFLkJhY2tTaWRlLFxuICAgIGRlcHRoV3JpdGU6IGZhbHNlLFxuICAgIHVuaWZvcm1zOiB7XG4gICAgICB1WmVuaXRoOiB7IHZhbHVlOiBuZXcgVEhSRUUuQ29sb3IoemVuaXRoKSB9LFxuICAgICAgdUhvcml6b246IHsgdmFsdWU6IG5ldyBUSFJFRS5Db2xvcihob3Jpem9uKSB9LFxuICAgICAgdUdyb3VuZDogeyB2YWx1ZTogbmV3IFRIUkVFLkNvbG9yKGdyb3VuZCkgfSxcbiAgICB9LFxuICAgIHZlcnRleFNoYWRlcjogYFxuICAgICAgdmFyeWluZyB2ZWMzIHZXb3JsZERpcjtcbiAgICAgIHZvaWQgbWFpbigpIHtcbiAgICAgICAgdmVjNCB3cCA9IG1vZGVsTWF0cml4ICogdmVjNChwb3NpdGlvbiwgMS4wKTtcbiAgICAgICAgdldvcmxkRGlyID0gbm9ybWFsaXplKG1hdDMobW9kZWxNYXRyaXgpICogcG9zaXRpb24pO1xuICAgICAgICBnbF9Qb3NpdGlvbiA9IHByb2plY3Rpb25NYXRyaXggKiB2aWV3TWF0cml4ICogd3A7XG4gICAgICB9XG4gICAgYCxcbiAgICBmcmFnbWVudFNoYWRlcjogYFxuICAgICAgdW5pZm9ybSB2ZWMzIHVaZW5pdGg7XG4gICAgICB1bmlmb3JtIHZlYzMgdUhvcml6b247XG4gICAgICB1bmlmb3JtIHZlYzMgdUdyb3VuZDtcbiAgICAgIHZhcnlpbmcgdmVjMyB2V29ybGREaXI7XG4gICAgICB2b2lkIG1haW4oKSB7XG4gICAgICAgIGZsb2F0IGggPSBjbGFtcCh2V29ybGREaXIueSwgLTEuMCwgMS4wKTtcbiAgICAgICAgdmVjMyBjb2wgPSBoID49IDAuMFxuICAgICAgICAgID8gbWl4KHVIb3Jpem9uLCB1WmVuaXRoLCBwb3cobWF4KGgsIDFlLTQpLCAwLjUyKSlcbiAgICAgICAgICA6IG1peCh1SG9yaXpvbiwgdUdyb3VuZCwgcG93KG1heCgtaCwgMWUtNCksIDAuNDUpKTtcbiAgICAgICAgZ2xfRnJhZ0NvbG9yID0gdmVjNChjb2wsIDEuMCk7XG4gICAgICAgICNpbmNsdWRlIDx0b25lbWFwcGluZ19mcmFnbWVudD5cbiAgICAgICAgI2luY2x1ZGUgPGNvbG9yc3BhY2VfZnJhZ21lbnQ+XG4gICAgICB9XG4gICAgYCxcbiAgfSk7XG4gIGNvbnN0IG1lc2ggPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMjQwLCAyOCwgMTgpLCBtYXRlcmlhbCk7XG4gIG1lc2guZnJ1c3R1bUN1bGxlZCA9IGZhbHNlO1xuICByZXR1cm4geyBtZXNoLCBtYXRlcmlhbCB9O1xufVxuXG5leHBvcnQgZnVuY3Rpb24gY2xvbmVNb2RlbChzb3VyY2U6IFRIUkVFLkdyb3VwKTogVEhSRUUuR3JvdXAge1xuICBjb25zdCBjbG9uZSA9IHNvdXJjZS5jbG9uZSh0cnVlKTtcbiAgY2xvbmUudHJhdmVyc2UoKG9iaikgPT4ge1xuICAgIGlmIChvYmogaW5zdGFuY2VvZiBUSFJFRS5NZXNoKSB7XG4gICAgICBvYmouY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICBvYmoucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgfVxuICB9KTtcbiAgcmV0dXJuIGNsb25lO1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9hZEFsbEFzc2V0cygpOiBQcm9taXNlPExvYWRlZEFzc2V0cz4ge1xuICBjb25zdCBnbHRmTG9hZGVyID0gbmV3IEdMVEZMb2FkZXIoKTtcbiAgY29uc3QgdGV4TG9hZGVyID0gbmV3IFRIUkVFLlRleHR1cmVMb2FkZXIoKTtcblxuICBjb25zdCBbXG4gICAgcGxheWVyLFxuICAgIG5wY0NvbW1hbmRlcixcbiAgICBzdGFsa2VyLFxuICAgIGJydXRlLFxuICAgIGJlaGVtb3RoLFxuICAgIHJlbGF5LFxuICAgIGhhdmVuU3BpcmUsXG4gICAgd29ybGRQb3J0YWwsXG4gICAgaGF2ZW5GbG9vcixcbiAgICBpbXBhY3RHcm91bmQsXG4gICAgYnVpbGRpbmdGYWNhZGUsXG4gIF0gPSBhd2FpdCBQcm9taXNlLmFsbChbXG4gICAgbG9hZEdsYihnbHRmTG9hZGVyLCAnYXNzZXRzL21vZGVscy9wbGF5ZXIuZ2xiJyksXG4gICAgbG9hZEdsYihnbHRmTG9hZGVyLCAnYXNzZXRzL21vZGVscy9ucGNfY29tbWFuZGVyLmdsYicpLFxuICAgIGxvYWRHbGIoZ2x0ZkxvYWRlciwgJ2Fzc2V0cy9tb2RlbHMvc3ltYmlvdGVfc3RhbGtlci5nbGInKSxcbiAgICBsb2FkR2xiKGdsdGZMb2FkZXIsICdhc3NldHMvbW9kZWxzL3N5bWJpb3RlX2JydXRlLmdsYicpLFxuICAgIGxvYWRHbGIoZ2x0ZkxvYWRlciwgJ2Fzc2V0cy9tb2RlbHMvc3ltYmlvdGVfYmVoZW1vdGguZ2xiJyksXG4gICAgbG9hZEdsYihnbHRmTG9hZGVyLCAnYXNzZXRzL21vZGVscy9mcmFjdHVyZV9yZWxheS5nbGInKSxcbiAgICBsb2FkR2xiKGdsdGZMb2FkZXIsICdhc3NldHMvbW9kZWxzL2hhdmVuX3NwaXJlLmdsYicpLFxuICAgIGxvYWRHbGIoZ2x0ZkxvYWRlciwgJ2Fzc2V0cy9tb2RlbHMvd29ybGRfcG9ydGFsLmdsYicpLFxuICAgIGxvYWRUaWxlVGV4dHVyZSh0ZXhMb2FkZXIsICdhc3NldHMvdGV4dHVyZXMvaGF2ZW5fZmxvb3IucG5nJywgMTYsIDE2KSxcbiAgICBsb2FkVGlsZVRleHR1cmUodGV4TG9hZGVyLCAnYXNzZXRzL3RleHR1cmVzL2ltcGFjdF9ncm91bmQucG5nJywgMjQsIDI0KSxcbiAgICBsb2FkVGlsZVRleHR1cmUodGV4TG9hZGVyLCAnYXNzZXRzL3RleHR1cmVzL2J1aWxkaW5nX2ZhY2FkZS5wbmcnLCAyLCA1KSxcbiAgXSk7XG5cbiAgcmV0dXJuIHtcbiAgICBtb2RlbHM6IHtcbiAgICAgIHBsYXllcixcbiAgICAgIG5wY0NvbW1hbmRlcixcbiAgICAgIHN0YWxrZXIsXG4gICAgICBicnV0ZSxcbiAgICAgIGJlaGVtb3RoLFxuICAgICAgcmVsYXksXG4gICAgICBoYXZlblNwaXJlLFxuICAgICAgd29ybGRQb3J0YWwsXG4gICAgfSxcbiAgICB0ZXh0dXJlczoge1xuICAgICAgaGF2ZW5GbG9vcixcbiAgICAgIGltcGFjdEdyb3VuZCxcbiAgICAgIGJ1aWxkaW5nRmFjYWRlLFxuICAgIH0sXG4gICAgY29udGFjdFNoYWRvd01hdDogY3JlYXRlQ29udGFjdFNoYWRvd01hdGVyaWFsKCksXG4gIH07XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHR5cGUgeyBFZmZlY3RDb21wb3NlciB9IGZyb20gJ3RocmVlL2FkZG9ucy9wb3N0cHJvY2Vzc2luZy9FZmZlY3RDb21wb3Nlci5qcyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgV2FybXVwT3B0aW9ucyB7XG4gIHJlbmRlcmVyOiBUSFJFRS5XZWJHTFJlbmRlcmVyO1xuICBzY2VuZTogVEhSRUUuU2NlbmU7XG4gIGNhbWVyYTogVEhSRUUuQ2FtZXJhO1xuICBjb21wb3Nlcj86IEVmZmVjdENvbXBvc2VyO1xuICBkZWZlcnJlZE9iamVjdHM/OiBUSFJFRS5PYmplY3QzRFtdO1xuICB0ZXh0dXJlcz86IFRIUkVFLlRleHR1cmVbXTtcbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHdhcm11cFNoYWRlcnMoe1xuICByZW5kZXJlcixcbiAgc2NlbmUsXG4gIGNhbWVyYSxcbiAgY29tcG9zZXIsXG4gIGRlZmVycmVkT2JqZWN0cyA9IFtdLFxuICB0ZXh0dXJlcyA9IFtdLFxufTogV2FybXVwT3B0aW9ucyk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBzYXZlZFN0YXRlOiBBcnJheTx7XG4gICAgb2JqOiBUSFJFRS5PYmplY3QzRDtcbiAgICB2aXNpYmxlOiBib29sZWFuO1xuICAgIGZydXN0dW1DdWxsZWQ6IGJvb2xlYW47XG4gIH0+ID0gW107XG5cbiAgY29uc3QgbGl2ZVZpc2libGVMaWdodHMgPSBuZXcgU2V0PFRIUkVFLkxpZ2h0PigpO1xuICBzY2VuZS50cmF2ZXJzZVZpc2libGUoKG9iaikgPT4ge1xuICAgIGlmIChvYmogaW5zdGFuY2VvZiBUSFJFRS5MaWdodCkgbGl2ZVZpc2libGVMaWdodHMuYWRkKG9iaik7XG4gIH0pO1xuXG4gIGNvbnN0IHN0YWdpbmdHcm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBzdGFnaW5nR3JvdXAubmFtZSA9ICdfU2hhZGVyV2FybXVwU3RhZ2luZyc7XG4gIGZvciAoY29uc3Qgb2JqIG9mIGRlZmVycmVkT2JqZWN0cykge1xuICAgIGlmICghb2JqLnBhcmVudCkgc3RhZ2luZ0dyb3VwLmFkZChvYmopO1xuICB9XG4gIGlmIChzdGFnaW5nR3JvdXAuY2hpbGRyZW4ubGVuZ3RoID4gMCkgc2NlbmUuYWRkKHN0YWdpbmdHcm91cCk7XG5cbiAgY29uc3QgcHJldlRhcmdldCA9IHJlbmRlcmVyLmdldFJlbmRlclRhcmdldCgpO1xuICBjb25zdCB1c2VzT2Zmc2NyZWVuUGFzcyA9XG4gICAgY29tcG9zZXIgIT09IHVuZGVmaW5lZCAmJlxuICAgIGNvbXBvc2VyLnBhc3Nlcy5maWx0ZXIoKHBhc3MpID0+IHBhc3MuZW5hYmxlZCkubGVuZ3RoID4gMTtcblxuICB0cnkge1xuICAgIHNjZW5lLnRyYXZlcnNlKChvYmopID0+IHtcbiAgICAgIGlmIChvYmogaW5zdGFuY2VvZiBUSFJFRS5MaWdodCkge1xuICAgICAgICBpZiAob2JqLnZpc2libGUgJiYgIWxpdmVWaXNpYmxlTGlnaHRzLmhhcyhvYmopKSB7XG4gICAgICAgICAgc2F2ZWRTdGF0ZS5wdXNoKHtcbiAgICAgICAgICAgIG9iaixcbiAgICAgICAgICAgIHZpc2libGU6IG9iai52aXNpYmxlLFxuICAgICAgICAgICAgZnJ1c3R1bUN1bGxlZDogb2JqLmZydXN0dW1DdWxsZWQsXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgb2JqLnZpc2libGUgPSBmYWxzZTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAob2JqIGluc3RhbmNlb2YgVEhSRUUuQ2FtZXJhKSByZXR1cm47XG4gICAgICBpZiAoIW9iai52aXNpYmxlIHx8IG9iai5mcnVzdHVtQ3VsbGVkKSB7XG4gICAgICAgIHNhdmVkU3RhdGUucHVzaCh7XG4gICAgICAgICAgb2JqLFxuICAgICAgICAgIHZpc2libGU6IG9iai52aXNpYmxlLFxuICAgICAgICAgIGZydXN0dW1DdWxsZWQ6IG9iai5mcnVzdHVtQ3VsbGVkLFxuICAgICAgICB9KTtcbiAgICAgICAgb2JqLnZpc2libGUgPSB0cnVlO1xuICAgICAgICBvYmouZnJ1c3R1bUN1bGxlZCA9IGZhbHNlO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgZm9yIChjb25zdCB0ZXggb2YgdGV4dHVyZXMpIHJlbmRlcmVyLmluaXRUZXh0dXJlKHRleCk7XG5cbiAgICBpZiAodXNlc09mZnNjcmVlblBhc3MgJiYgY29tcG9zZXIpIHtcbiAgICAgIHJlbmRlcmVyLnNldFJlbmRlclRhcmdldChjb21wb3Nlci5yZWFkQnVmZmVyKTtcbiAgICB9XG4gICAgYXdhaXQgcmVuZGVyZXIuY29tcGlsZUFzeW5jKHNjZW5lLCBjYW1lcmEpO1xuICAgIGlmICh1c2VzT2Zmc2NyZWVuUGFzcykgcmVuZGVyZXIuc2V0UmVuZGVyVGFyZ2V0KHByZXZUYXJnZXQpO1xuXG4gICAgaWYgKGNvbXBvc2VyKSBjb21wb3Nlci5yZW5kZXIoKTtcbiAgICBlbHNlIHJlbmRlcmVyLnJlbmRlcihzY2VuZSwgY2FtZXJhKTtcblxuICAgIGF3YWl0IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVzb2x2ZSgpKSk7XG4gIH0gZmluYWxseSB7XG4gICAgaWYgKHVzZXNPZmZzY3JlZW5QYXNzKSByZW5kZXJlci5zZXRSZW5kZXJUYXJnZXQocHJldlRhcmdldCk7XG4gICAgZm9yIChjb25zdCBlbnRyeSBvZiBzYXZlZFN0YXRlKSB7XG4gICAgICBlbnRyeS5vYmoudmlzaWJsZSA9IGVudHJ5LnZpc2libGU7XG4gICAgICBlbnRyeS5vYmouZnJ1c3R1bUN1bGxlZCA9IGVudHJ5LmZydXN0dW1DdWxsZWQ7XG4gICAgfVxuICAgIGlmIChzdGFnaW5nR3JvdXAucGFyZW50KSB7XG4gICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIFsuLi5zdGFnaW5nR3JvdXAuY2hpbGRyZW5dKSBzdGFnaW5nR3JvdXAucmVtb3ZlKGNoaWxkKTtcbiAgICAgIHNjZW5lLnJlbW92ZShzdGFnaW5nR3JvdXApO1xuICAgIH1cbiAgfVxufVxuIiwgIi8qKlxuICogQGZpbGVvdmVydmlldyBFbmdpbmUtYWdub3N0aWMgV2ViIEF1ZGlvIHBsdW1iaW5nIGZvciBQaWxsb3dmb3J0IFdlYiBnYW1lcy5cbiAqXG4gKiBIYW5kbGVzIGZpcnN0LWdlc3R1cmUgQXVkaW9Db250ZXh0IHVubG9jaywgaWZyYW1lLXNhZmUgYGZldGNoKHN0cmluZylgIGF1ZGlvXG4gKiBsb2FkaW5nLCBsb29waW5nIEJHTSB3aXRoIGNyb3NzZmFkZS9zdG9wLCByYXRlLWxpbWl0ZWQgb25lLXNob3QgU0ZYLCB2b2x1bWVcbiAqIGJ1c2VzLCBhbmQgb3B0aW9uYWwgbXV0ZSBwZXJzaXN0ZW5jZS4gQ29udGFpbnMgbm8gcHJlc2V0IHNvdW5kczsgZXhwb3Nlc1xuICogYGNvbnRleHRgIGFuZCBgc2Z4R2FpbmAvYGJnbUdhaW5gIHNvIGdhbWVzIHdpdGggY3VzdG9tIFdlYiBBdWRpbyBzeW50aHMgY2FuXG4gKiBjb25uZWN0IGludG8gdGhlIHNhbWUgdW5sb2NrZWQsIG11dGUtYXdhcmUgYnVzLlxuICovXG5cbmltcG9ydCB7bG9hZFN0YXRlLCBzYXZlU3RhdGV9IGZyb20gJ0BwaWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0nO1xuXG4vKiogT3B0aW9ucyBmb3IgY3JlYXRlQXVkaW8oKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQXVkaW9PcHRpb25zIHtcbiAgLyoqIEluaXRpYWwgQkdNIGJ1cyBnYWluIGluIFswLCAxXS4gRGVmYXVsdCAwLjUuICovXG4gIGJnbVZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEluaXRpYWwgU0ZYIGJ1cyBnYWluIGluIFswLCAxXS4gRGVmYXVsdCAwLjguICovXG4gIHNmeFZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEluaXRpYWwgbXV0ZSBzdGF0ZSAob3ZlcnJpZGRlbiBpZiBgbXV0ZVN0b3JhZ2VLZXlgIGhhcyBhIHNhdmVkIHZhbHVlKS4gKi9cbiAgbXV0ZWQ/OiBib29sZWFuO1xuICAvKiogV2hlbiBzZXQsIGxvYWRzIGFuZCBwZXJzaXN0cyB0aGUgbXV0ZSBib29sZWFuIHVuZGVyIHRoaXMgc3RvcmFnZSBrZXkuICovXG4gIG11dGVTdG9yYWdlS2V5Pzogc3RyaW5nO1xuICAvKiogRGVmYXVsdCBtaW5pbXVtIG1zIGJldHdlZW4gaWRlbnRpY2FsIFNGWCBwbGF5cy4gRGVmYXVsdCA0MC4gKi9cbiAgZGVmYXVsdFNmeE1pbkdhcE1zPzogbnVtYmVyO1xuICAvKiogVGVzdCBob29rIGZvciBzdXBwbHlpbmcgYSBmYWtlIEF1ZGlvQ29udGV4dC4gKi9cbiAgY3JlYXRlQ29udGV4dD86ICgpID0+IEF1ZGlvQ29udGV4dDtcbiAgLyoqIFRlc3QgaG9vayBmb3IgdGhlIG1vbm90b25pYyBjbG9jayAobXMpLiBEZWZhdWx0cyB0byBgcGVyZm9ybWFuY2Uubm93YC4gKi9cbiAgbm93PzogKCkgPT4gbnVtYmVyO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcGxheUJnbSgpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBCZ21QbGF5T3B0aW9ucyB7XG4gIGxvb3A/OiBib29sZWFuO1xuICAvKiogUGVyLXRyYWNrIGdhaW4gbXVsdGlwbGllciBpbiBbMCwgMV0uIERlZmF1bHQgMS4gKi9cbiAgdm9sdW1lPzogbnVtYmVyO1xuICAvKiogT3B0aW9uYWwgZmFkZS1pbi9vdXQgZHVyYXRpb24gaW4gbXMuIERlZmF1bHQgMC4gKi9cbiAgZmFkZU1zPzogbnVtYmVyO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcGxheVNmeCgpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBTZnhQbGF5T3B0aW9ucyB7XG4gIC8qKiBQZXItcGxheSBnYWluIG11bHRpcGxpZXIgaW4gWzAsIDFdLiBEZWZhdWx0IDEuICovXG4gIHZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEJhc2UgcGxheWJhY2sgcmF0ZS4gRGVmYXVsdCAxLiAqL1xuICByYXRlPzogbnVtYmVyO1xuICAvKiogUmFuZG9tIFx1MDBCMSBwbGF5YmFjayByYXRlIHNwcmVhZCAoZS5nLiAwLjA4IFx1MjE5MiBbcmF0ZS0wLjA4LCByYXRlKzAuMDhdKS4gKi9cbiAgaml0dGVyPzogbnVtYmVyO1xuICAvKiogTWluaW11bSBtcyBiZXR3ZWVuIHBsYXlzIG9mIHRoZSBzYW1lIGtleS4gRGVmYXVsdHMgdG8gYGRlZmF1bHRTZnhNaW5HYXBNc2AuICovXG4gIG1pbkdhcE1zPzogbnVtYmVyO1xufVxuXG4vKiogSGFuZGxlIHJldHVybmVkIGJ5IGNyZWF0ZUF1ZGlvKCkuICovXG5leHBvcnQgaW50ZXJmYWNlIEF1ZGlvTWFuYWdlciB7XG4gIC8qKiBVbmxvY2tlZCBBdWRpb0NvbnRleHQgKG51bGwgYmVmb3JlIGZpcnN0IHVubG9jayBvciB3aGVuIHVuc3VwcG9ydGVkKS4gKi9cbiAgcmVhZG9ubHkgY29udGV4dDogQXVkaW9Db250ZXh0IHwgbnVsbDtcbiAgLyoqIEJHTSBnYWluIGJ1cyBmb3IgY3VzdG9tIHJvdXRpbmcuICovXG4gIHJlYWRvbmx5IGJnbUdhaW46IEdhaW5Ob2RlIHwgbnVsbDtcbiAgLyoqIFNGWCBnYWluIGJ1cyBmb3IgY3VzdG9tIFdlYiBBdWRpbyBzeW50aHMuICovXG4gIHJlYWRvbmx5IHNmeEdhaW46IEdhaW5Ob2RlIHwgbnVsbDtcbiAgLyoqIExhemlseSBjcmVhdGVzIGFuZCByZXN1bWVzIHRoZSBBdWRpb0NvbnRleHQ7IHNhZmUgdG8gY2FsbCByZXBlYXRlZGx5LiAqL1xuICB1bmxvY2soKTogUHJvbWlzZTx2b2lkPjtcbiAgLyoqIFByZWxvYWRzIG5hbWVkIGF1ZGlvIFVSTHMgaW4gcGFyYWxsZWw7IG5ldmVyIHJlamVjdHMgb24gbWlzc2luZyBmaWxlcy4gKi9cbiAgbG9hZChcbiAgICB0cmFja3M6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IFVSTD4sXG4gICk6IFByb21pc2U8e2xvYWRlZDogc3RyaW5nW107IGZhaWxlZDogc3RyaW5nW119PjtcbiAgLyoqIFBsYXlzIGEgcHJlbG9hZGVkIGtleSBvciBVUkwgYXMgbG9vcGluZyBCR00uICovXG4gIHBsYXlCZ20oa2V5T3JVcmw6IHN0cmluZywgb3B0aW9ucz86IEJnbVBsYXlPcHRpb25zKTogdm9pZDtcbiAgLyoqIFN0b3BzIGFjdGl2ZSBCR00gKHdpdGggb3B0aW9uYWwgZmFkZS1vdXQgaW4gbXMpLiAqL1xuICBzdG9wQmdtKGZhZGVNcz86IG51bWJlcik6IHZvaWQ7XG4gIC8qKiBQbGF5cyBhIHByZWxvYWRlZCBrZXkgb3IgVVJMIGFzIGEgb25lLXNob3QgU0ZYLiAqL1xuICBwbGF5U2Z4KGtleU9yVXJsOiBzdHJpbmcsIG9wdGlvbnM/OiBTZnhQbGF5T3B0aW9ucyk6IHZvaWQ7XG4gIHNldE11dGVkKG11dGVkOiBib29sZWFuKTogdm9pZDtcbiAgdG9nZ2xlTXV0ZSgpOiBib29sZWFuO1xuICBpc011dGVkKCk6IGJvb2xlYW47XG4gIHNldEJnbVZvbHVtZSh2b2x1bWU6IG51bWJlcik6IHZvaWQ7XG4gIHNldFNmeFZvbHVtZSh2b2x1bWU6IG51bWJlcik6IHZvaWQ7XG4gIC8qKiBTdG9wcyBhdWRpbywgcmVtb3ZlcyBnZXN0dXJlIGxpc3RlbmVycywgYW5kIGNsb3NlcyB0aGUgQXVkaW9Db250ZXh0LiAqL1xuICBkaXNwb3NlKCk6IHZvaWQ7XG59XG5cbmZ1bmN0aW9uIGNsYW1wMDEodjogbnVtYmVyKTogbnVtYmVyIHtcbiAgcmV0dXJuIE51bWJlci5pc0Zpbml0ZSh2KSA/IE1hdGgubWluKDEsIE1hdGgubWF4KDAsIHYpKSA6IDA7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHJlYWRTYXZlZE11dGUoa2V5OiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4gfCBudWxsPiB7XG4gIGNvbnN0IHZhbCA9IGF3YWl0IGxvYWRTdGF0ZTxib29sZWFuIHwgbnVsbD4oa2V5LCBudWxsKTtcbiAgcmV0dXJuIHR5cGVvZiB2YWwgPT09ICdib29sZWFuJyA/IHZhbCA6IG51bGw7XG59XG5cbmZ1bmN0aW9uIHdyaXRlU2F2ZWRNdXRlKGtleTogc3RyaW5nLCBtdXRlZDogYm9vbGVhbik6IHZvaWQge1xuICB2b2lkIHNhdmVTdGF0ZShrZXksIG11dGVkKTtcbn1cblxuLyoqIENyZWF0ZXMgYW4gZW5naW5lLWFnbm9zdGljIFdlYiBBdWRpbyBtYW5hZ2VyIHdpdGggYXV0b21hdGljIGdlc3R1cmUgdW5sb2NrLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUF1ZGlvKG9wdGlvbnM6IEF1ZGlvT3B0aW9ucyA9IHt9KTogQXVkaW9NYW5hZ2VyIHtcbiAgbGV0IGJnbVZvbHVtZSA9IGNsYW1wMDEob3B0aW9ucy5iZ21Wb2x1bWUgPz8gMC41KTtcbiAgbGV0IHNmeFZvbHVtZSA9IGNsYW1wMDEob3B0aW9ucy5zZnhWb2x1bWUgPz8gMC44KTtcbiAgbGV0IG11dGVkID0gQm9vbGVhbihvcHRpb25zLm11dGVkID8/IGZhbHNlKTtcbiAgY29uc3QgbXV0ZVN0b3JhZ2VLZXkgPSBvcHRpb25zLm11dGVTdG9yYWdlS2V5O1xuICBjb25zdCBkZWZhdWx0U2Z4TWluR2FwTXMgPSBNYXRoLm1heCgwLCBvcHRpb25zLmRlZmF1bHRTZnhNaW5HYXBNcyA/PyA0MCk7XG4gIGNvbnN0IG5vdyA9IG9wdGlvbnMubm93ID8/ICgoKSA9PiBwZXJmb3JtYW5jZS5ub3coKSk7XG5cbiAgbGV0IGN0eDogQXVkaW9Db250ZXh0IHwgbnVsbCA9IG51bGw7XG4gIGxldCBtYXN0ZXJHYWluOiBHYWluTm9kZSB8IG51bGwgPSBudWxsO1xuICBsZXQgYmdtR2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgbGV0IHNmeEdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIGxldCBkaXNwb3NlZCA9IGZhbHNlO1xuICBsZXQgbXV0ZUV4cGxpY2l0bHlTZXQgPSBmYWxzZTtcblxuICBjb25zdCByYXdCeXRlcyA9IG5ldyBNYXA8c3RyaW5nLCBBcnJheUJ1ZmZlcj4oKTtcbiAgY29uc3QgZGVjb2RlZCA9IG5ldyBNYXA8c3RyaW5nLCBBdWRpb0J1ZmZlcj4oKTtcbiAgY29uc3QgcGVuZGluZ0xvYWRzID0gbmV3IE1hcDxzdHJpbmcsIFByb21pc2U8dm9pZD4+KCk7XG4gIGNvbnN0IHJlZ2lzdGVyZWRLZXlzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIGNvbnN0IHBlbmRpbmdEZWNvZGVzID0gbmV3IE1hcDxzdHJpbmcsIFByb21pc2U8QXVkaW9CdWZmZXIgfCBudWxsPj4oKTtcbiAgY29uc3QgbGFzdFNmeEF0ID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcblxuICBsZXQgY3VycmVudEJnbToge1xuICAgIGtleTogc3RyaW5nO1xuICAgIHNvdXJjZTogQXVkaW9CdWZmZXJTb3VyY2VOb2RlO1xuICAgIGdhaW46IEdhaW5Ob2RlO1xuICB9IHwgbnVsbCA9IG51bGw7XG4gIGxldCBwZW5kaW5nQmdtOiB7a2V5OiBzdHJpbmc7IG9wdHM6IEJnbVBsYXlPcHRpb25zfSB8IG51bGwgPSBudWxsO1xuICBsZXQgbG9hZGluZ0JnbUtleTogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIGxldCBiZ21HZW5lcmF0aW9uID0gMDtcblxuICBpZiAobXV0ZVN0b3JhZ2VLZXkpIHtcbiAgICB2b2lkIHJlYWRTYXZlZE11dGUobXV0ZVN0b3JhZ2VLZXkpLnRoZW4oKHNhdmVkKSA9PiB7XG4gICAgICBpZiAoIWRpc3Bvc2VkICYmICFtdXRlRXhwbGljaXRseVNldCAmJiBzYXZlZCAhPT0gbnVsbCkge1xuICAgICAgICBtdXRlZCA9IHNhdmVkO1xuICAgICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIGZ1bmN0aW9uIHN5bmNHYWlucygpOiB2b2lkIHtcbiAgICBpZiAobWFzdGVyR2FpbikgbWFzdGVyR2Fpbi5nYWluLnZhbHVlID0gbXV0ZWQgPyAwIDogMTtcbiAgICBpZiAoYmdtR2FpbikgYmdtR2Fpbi5nYWluLnZhbHVlID0gYmdtVm9sdW1lO1xuICAgIGlmIChzZnhHYWluKSBzZnhHYWluLmdhaW4udmFsdWUgPSBzZnhWb2x1bWU7XG4gIH1cblxuICBmdW5jdGlvbiBlbnN1cmVDb250ZXh0KCk6IEF1ZGlvQ29udGV4dCB8IG51bGwge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgaWYgKGN0eCkgcmV0dXJuIGN0eDtcbiAgICBjb25zdCBjdG9yID1cbiAgICAgIG9wdGlvbnMuY3JlYXRlQ29udGV4dCA/P1xuICAgICAgKCgpID0+IHtcbiAgICAgICAgY29uc3QgQXVkaW9DdHggPVxuICAgICAgICAgIGdsb2JhbFRoaXMuQXVkaW9Db250ZXh0ID8/XG4gICAgICAgICAgKGdsb2JhbFRoaXMgYXMge3dlYmtpdEF1ZGlvQ29udGV4dD86IHR5cGVvZiBBdWRpb0NvbnRleHR9KVxuICAgICAgICAgICAgLndlYmtpdEF1ZGlvQ29udGV4dDtcbiAgICAgICAgaWYgKCFBdWRpb0N0eCkgdGhyb3cgbmV3IEVycm9yKCdBdWRpb0NvbnRleHQgdW5hdmFpbGFibGUnKTtcbiAgICAgICAgcmV0dXJuIG5ldyBBdWRpb0N0eCgpO1xuICAgICAgfSk7XG4gICAgdHJ5IHtcbiAgICAgIGN0eCA9IGN0b3IoKTtcbiAgICAgIG1hc3RlckdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgYmdtR2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBzZnhHYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIGJnbUdhaW4uY29ubmVjdChtYXN0ZXJHYWluKTtcbiAgICAgIHNmeEdhaW4uY29ubmVjdChtYXN0ZXJHYWluKTtcbiAgICAgIG1hc3RlckdhaW4uY29ubmVjdChjdHguZGVzdGluYXRpb24pO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgICByZXR1cm4gY3R4O1xuICAgIH0gY2F0Y2gge1xuICAgICAgY3R4ID0gbnVsbDtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIGZldGNoQnl0ZXModXJsOiBzdHJpbmcgfCBVUkwpOiBQcm9taXNlPEFycmF5QnVmZmVyIHwgbnVsbD4ge1xuICAgIHRyeSB7XG4gICAgICAvLyBQbGFpbiBzdHJpbmcgZmV0Y2goKSB3b3JrcyBpbnNpZGUgdGhlIGJsb2I6IHByZXZpZXcgaWZyYW1lIGJyaWRnZS5cbiAgICAgIGNvbnN0IHJlcyA9IGF3YWl0IGZldGNoKFN0cmluZyh1cmwpKTtcbiAgICAgIGlmICghcmVzLm9rKSByZXR1cm4gbnVsbDtcbiAgICAgIHJldHVybiBhd2FpdCByZXMuYXJyYXlCdWZmZXIoKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIHJlc29sdmVCdWZmZXIoa2V5T3JVcmw6IHN0cmluZyk6IFByb21pc2U8QXVkaW9CdWZmZXIgfCBudWxsPiB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCBjYWNoZWQgPSBkZWNvZGVkLmdldChrZXlPclVybCk7XG4gICAgaWYgKGNhY2hlZCkgcmV0dXJuIGNhY2hlZDtcbiAgICBjb25zdCBpbmZsaWdodCA9IHBlbmRpbmdEZWNvZGVzLmdldChrZXlPclVybCk7XG4gICAgaWYgKGluZmxpZ2h0KSByZXR1cm4gaW5mbGlnaHQ7XG5cbiAgICBjb25zdCB0YXNrID0gKGFzeW5jICgpID0+IHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHBlbmRpbmdMb2FkID0gcGVuZGluZ0xvYWRzLmdldChrZXlPclVybCk7XG4gICAgICAgIGlmIChwZW5kaW5nTG9hZCkge1xuICAgICAgICAgIGF3YWl0IHBlbmRpbmdMb2FkO1xuICAgICAgICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgICAgICAgY29uc3QgYWZ0ZXJMb2FkID0gZGVjb2RlZC5nZXQoa2V5T3JVcmwpO1xuICAgICAgICAgIGlmIChhZnRlckxvYWQpIHJldHVybiBhZnRlckxvYWQ7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgYXVkaW9DdHggPSBlbnN1cmVDb250ZXh0KCk7XG4gICAgICAgIGlmICghYXVkaW9DdHgpIHJldHVybiBudWxsO1xuICAgICAgICBsZXQgYnl0ZXMgPSByYXdCeXRlcy5nZXQoa2V5T3JVcmwpO1xuICAgICAgICBpZiAoIWJ5dGVzKSB7XG4gICAgICAgICAgaWYgKHJlZ2lzdGVyZWRLZXlzLmhhcyhrZXlPclVybCkpIHJldHVybiBudWxsO1xuICAgICAgICAgIGNvbnN0IGZldGNoZWQgPSBhd2FpdCBmZXRjaEJ5dGVzKGtleU9yVXJsKTtcbiAgICAgICAgICBpZiAoIWZldGNoZWQgfHwgZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgICAgICAgIGJ5dGVzID0gZmV0Y2hlZDtcbiAgICAgICAgfVxuICAgICAgICAvLyBTbGljZSBzbyBkZWNvZGVBdWRpb0RhdGEgZGV0YWNoaW5nIHRoZSBidWZmZXIgZG9lcyBub3QgY29ycnVwdCBjYWNoZS5cbiAgICAgICAgY29uc3QgYnVmID0gYXdhaXQgYXVkaW9DdHguZGVjb2RlQXVkaW9EYXRhKGJ5dGVzLnNsaWNlKDApKTtcbiAgICAgICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICAgICAgcmF3Qnl0ZXMuZGVsZXRlKGtleU9yVXJsKTtcbiAgICAgICAgZGVjb2RlZC5zZXQoa2V5T3JVcmwsIGJ1Zik7XG4gICAgICAgIHJldHVybiBidWY7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgcmF3Qnl0ZXMuZGVsZXRlKGtleU9yVXJsKTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9IGZpbmFsbHkge1xuICAgICAgICBwZW5kaW5nRGVjb2Rlcy5kZWxldGUoa2V5T3JVcmwpO1xuICAgICAgfVxuICAgIH0pKCk7XG4gICAgcGVuZGluZ0RlY29kZXMuc2V0KGtleU9yVXJsLCB0YXNrKTtcbiAgICByZXR1cm4gdGFzaztcbiAgfVxuXG4gIGZ1bmN0aW9uIHN0b3BCZ20oZmFkZU1zID0gMCk6IHZvaWQge1xuICAgIGJnbUdlbmVyYXRpb24rKztcbiAgICBwZW5kaW5nQmdtID0gbnVsbDtcbiAgICBsb2FkaW5nQmdtS2V5ID0gbnVsbDtcbiAgICBpZiAoIWN1cnJlbnRCZ20pIHJldHVybjtcbiAgICBjb25zdCBhY3RpdmUgPSBjdXJyZW50QmdtO1xuICAgIGN1cnJlbnRCZ20gPSBudWxsO1xuICAgIHRyeSB7XG4gICAgICBpZiAoZmFkZU1zID4gMCAmJiBjdHggJiYgYWN0aXZlLmdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSkge1xuICAgICAgICBjb25zdCB0ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgICAgICBhY3RpdmUuZ2Fpbi5nYWluLmNhbmNlbFNjaGVkdWxlZFZhbHVlcz8uKHQpO1xuICAgICAgICBhY3RpdmUuZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lPy4oYWN0aXZlLmdhaW4uZ2Fpbi52YWx1ZSwgdCk7XG4gICAgICAgIGFjdGl2ZS5nYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMCwgdCArIGZhZGVNcyAvIDEwMDApO1xuICAgICAgICBhY3RpdmUuc291cmNlLnN0b3AodCArIGZhZGVNcyAvIDEwMDApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYWN0aXZlLnNvdXJjZS5zdG9wKCk7XG4gICAgICB9XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBTb3VyY2UgbWF5IGFscmVhZHkgaGF2ZSBlbmRlZC5cbiAgICB9XG4gIH1cblxuICBmdW5jdGlvbiBzdGFydEJnbU5vdyhrZXk6IHN0cmluZywgb3B0czogQmdtUGxheU9wdGlvbnMsIGdlbjogbnVtYmVyKTogdm9pZCB7XG4gICAgbG9hZGluZ0JnbUtleSA9IGtleTtcbiAgICB2b2lkIHJlc29sdmVCdWZmZXIoa2V5KS50aGVuKChidWZmZXIpID0+IHtcbiAgICAgIGlmIChnZW4gPT09IGJnbUdlbmVyYXRpb24gJiYgbG9hZGluZ0JnbUtleSA9PT0ga2V5KSB7XG4gICAgICAgIGxvYWRpbmdCZ21LZXkgPSBudWxsO1xuICAgICAgfVxuICAgICAgaWYgKGRpc3Bvc2VkIHx8IGdlbiAhPT0gYmdtR2VuZXJhdGlvbiB8fCAhYnVmZmVyIHx8ICFjdHggfHwgIWJnbUdhaW4pIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgaWYgKGN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgICAgcGVuZGluZ0JnbSA9IHtrZXksIG9wdHN9O1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBjb25zdCBzb3VyY2UgPSBjdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIGNvbnN0IHRhcmdldFZvbCA9IGNsYW1wMDEob3B0cy52b2x1bWUgPz8gMSk7XG4gICAgICBzb3VyY2UuYnVmZmVyID0gYnVmZmVyO1xuICAgICAgc291cmNlLmxvb3AgPSBvcHRzLmxvb3AgPz8gdHJ1ZTtcbiAgICAgIHNvdXJjZS5jb25uZWN0KGdhaW4pO1xuICAgICAgZ2Fpbi5jb25uZWN0KGJnbUdhaW4pO1xuICAgICAgY29uc3QgZmFkZU1zID0gTWF0aC5tYXgoMCwgb3B0cy5mYWRlTXMgPz8gMCk7XG4gICAgICBpZiAoZmFkZU1zID4gMCAmJiBnYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUpIHtcbiAgICAgICAgY29uc3QgdCA9IGN0eC5jdXJyZW50VGltZTtcbiAgICAgICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lPy4oMCwgdCk7XG4gICAgICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSh0YXJnZXRWb2wsIHQgKyBmYWRlTXMgLyAxMDAwKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdhaW4uZ2Fpbi52YWx1ZSA9IHRhcmdldFZvbDtcbiAgICAgIH1cbiAgICAgIHNvdXJjZS5vbmVuZGVkID0gKCkgPT4ge1xuICAgICAgICBpZiAoY3VycmVudEJnbT8uc291cmNlID09PSBzb3VyY2UpIHtcbiAgICAgICAgICBjdXJyZW50QmdtID0gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfTtcbiAgICAgIHNvdXJjZS5zdGFydCgpO1xuICAgICAgY3VycmVudEJnbSA9IHtrZXksIHNvdXJjZSwgZ2Fpbn07XG4gICAgfSk7XG4gIH1cblxuICBmdW5jdGlvbiBwbGF5QmdtKGtleU9yVXJsOiBzdHJpbmcsIG9wdHM6IEJnbVBsYXlPcHRpb25zID0ge30pOiB2b2lkIHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICBpZiAoY3VycmVudEJnbT8ua2V5ID09PSBrZXlPclVybCB8fCBsb2FkaW5nQmdtS2V5ID09PSBrZXlPclVybCkgcmV0dXJuO1xuICAgIHN0b3BCZ20ob3B0cy5mYWRlTXMgPz8gMCk7XG4gICAgY29uc3QgZ2VuID0gKytiZ21HZW5lcmF0aW9uO1xuICAgIGNvbnN0IGF1ZGlvQ3R4ID0gZW5zdXJlQ29udGV4dCgpO1xuICAgIGlmICghYXVkaW9DdHggfHwgYXVkaW9DdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICBwZW5kaW5nQmdtID0ge2tleToga2V5T3JVcmwsIG9wdHN9O1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzdGFydEJnbU5vdyhrZXlPclVybCwgb3B0cywgZ2VuKTtcbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIHVubG9jaygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICBpZiAoIWF1ZGlvQ3R4KSByZXR1cm47XG4gICAgaWYgKGF1ZGlvQ3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgYXVkaW9DdHgucmVzdW1lKCk7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoYXVkaW9DdHguc3RhdGUgPT09ICdydW5uaW5nJykge1xuICAgICAgYWJvcnQuYWJvcnQoKTtcbiAgICAgIGlmIChwZW5kaW5nQmdtICYmICFkaXNwb3NlZCkge1xuICAgICAgICBjb25zdCB7a2V5LCBvcHRzfSA9IHBlbmRpbmdCZ207XG4gICAgICAgIHBlbmRpbmdCZ20gPSBudWxsO1xuICAgICAgICBzdGFydEJnbU5vdyhrZXksIG9wdHMsIGJnbUdlbmVyYXRpb24pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIGNvbnN0IGFib3J0ID0gbmV3IEFib3J0Q29udHJvbGxlcigpO1xuICBjb25zdCB3aW4gPSAoZ2xvYmFsVGhpcyBhcyB7d2luZG93PzogV2luZG93fSkud2luZG93O1xuICBpZiAod2luPy5hZGRFdmVudExpc3RlbmVyKSB7XG4gICAgY29uc3Qgb25HZXN0dXJlID0gKCkgPT4ge1xuICAgICAgdm9pZCB1bmxvY2soKTtcbiAgICB9O1xuICAgIHdpbi5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIG9uR2VzdHVyZSwge3NpZ25hbDogYWJvcnQuc2lnbmFsfSk7XG4gICAgd2luLmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCBvbkdlc3R1cmUsIHtzaWduYWw6IGFib3J0LnNpZ25hbH0pO1xuICB9XG5cbiAgcmV0dXJuIHtcbiAgICBnZXQgY29udGV4dCgpIHtcbiAgICAgIHJldHVybiBjdHg7XG4gICAgfSxcbiAgICBnZXQgYmdtR2FpbigpIHtcbiAgICAgIHJldHVybiBiZ21HYWluO1xuICAgIH0sXG4gICAgZ2V0IHNmeEdhaW4oKSB7XG4gICAgICByZXR1cm4gc2Z4R2FpbjtcbiAgICB9LFxuICAgIHVubG9jayxcbiAgICBhc3luYyBsb2FkKHRyYWNrcykge1xuICAgICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4ge2xvYWRlZDogW10sIGZhaWxlZDogT2JqZWN0LmtleXModHJhY2tzKX07XG4gICAgICBjb25zdCBsb2FkZWQ6IHN0cmluZ1tdID0gW107XG4gICAgICBjb25zdCBmYWlsZWQ6IHN0cmluZ1tdID0gW107XG4gICAgICBhd2FpdCBQcm9taXNlLmFsbChcbiAgICAgICAgT2JqZWN0LmVudHJpZXModHJhY2tzKS5tYXAoKFtrZXksIHVybF0pID0+IHtcbiAgICAgICAgICByZWdpc3RlcmVkS2V5cy5hZGQoa2V5KTtcbiAgICAgICAgICBjb25zdCB0YXNrID0gKGFzeW5jICgpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGJ5dGVzID0gYXdhaXQgZmV0Y2hCeXRlcyh1cmwpO1xuICAgICAgICAgICAgaWYgKCFieXRlcyB8fCBkaXNwb3NlZCkge1xuICAgICAgICAgICAgICBmYWlsZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpZiAoY3R4KSB7XG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgY29uc3QgYnVmID0gYXdhaXQgY3R4LmRlY29kZUF1ZGlvRGF0YShieXRlcy5zbGljZSgwKSk7XG4gICAgICAgICAgICAgICAgaWYgKGRpc3Bvc2VkKSB7XG4gICAgICAgICAgICAgICAgICBmYWlsZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBkZWNvZGVkLnNldChrZXksIGJ1Zik7XG4gICAgICAgICAgICAgICAgbG9hZGVkLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgIH0gY2F0Y2gge1xuICAgICAgICAgICAgICAgIGZhaWxlZC5wdXNoKGtleSk7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICByYXdCeXRlcy5zZXQoa2V5LCBieXRlcyk7XG4gICAgICAgICAgICBsb2FkZWQucHVzaChrZXkpO1xuICAgICAgICAgIH0pKCk7XG4gICAgICAgICAgY29uc3QgdHJhY2tlZCA9IHRhc2suZmluYWxseSgoKSA9PiB7XG4gICAgICAgICAgICBpZiAocGVuZGluZ0xvYWRzLmdldChrZXkpID09PSB0cmFja2VkKSB7XG4gICAgICAgICAgICAgIHBlbmRpbmdMb2Fkcy5kZWxldGUoa2V5KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9KTtcbiAgICAgICAgICBwZW5kaW5nTG9hZHMuc2V0KGtleSwgdHJhY2tlZCk7XG4gICAgICAgICAgcmV0dXJuIHRyYWNrZWQ7XG4gICAgICAgIH0pLFxuICAgICAgKTtcbiAgICAgIHJldHVybiB7bG9hZGVkLCBmYWlsZWR9O1xuICAgIH0sXG4gICAgcGxheUJnbSxcbiAgICBzdG9wQmdtLFxuICAgIHBsYXlTZngoa2V5T3JVcmwsIG9wdHMgPSB7fSkge1xuICAgICAgaWYgKGRpc3Bvc2VkIHx8IG11dGVkKSByZXR1cm47XG4gICAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICAgIGlmICghYXVkaW9DdHggfHwgYXVkaW9DdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnIHx8ICFzZnhHYWluKSByZXR1cm47XG4gICAgICBjb25zdCBtaW5HYXAgPSBvcHRzLm1pbkdhcE1zID8/IGRlZmF1bHRTZnhNaW5HYXBNcztcbiAgICAgIGNvbnN0IHQgPSBub3coKTtcbiAgICAgIGNvbnN0IHByZXYgPSBsYXN0U2Z4QXQuZ2V0KGtleU9yVXJsKTtcbiAgICAgIGlmIChtaW5HYXAgPiAwICYmIHByZXYgIT09IHVuZGVmaW5lZCAmJiB0IC0gcHJldiA8IG1pbkdhcCkgcmV0dXJuO1xuICAgICAgbGFzdFNmeEF0LnNldChrZXlPclVybCwgdCk7XG5cbiAgICAgIHZvaWQgcmVzb2x2ZUJ1ZmZlcihrZXlPclVybCkudGhlbigoYnVmZmVyKSA9PiB7XG4gICAgICAgIGlmIChkaXNwb3NlZCB8fCBtdXRlZCB8fCAhYnVmZmVyIHx8ICFjdHggfHwgIXNmeEdhaW4pIHJldHVybjtcbiAgICAgICAgY29uc3Qgc291cmNlID0gY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgICAgc291cmNlLmJ1ZmZlciA9IGJ1ZmZlcjtcbiAgICAgICAgY29uc3QgYmFzZVJhdGUgPSBvcHRzLnJhdGUgPz8gMTtcbiAgICAgICAgY29uc3Qgaml0dGVyID0gb3B0cy5qaXR0ZXIgPz8gMDtcbiAgICAgICAgaWYgKHNvdXJjZS5wbGF5YmFja1JhdGUpIHtcbiAgICAgICAgICBzb3VyY2UucGxheWJhY2tSYXRlLnZhbHVlID1cbiAgICAgICAgICAgIGppdHRlciA+IDBcbiAgICAgICAgICAgICAgPyBNYXRoLm1heCgwLjI1LCBiYXNlUmF0ZSArIChNYXRoLnJhbmRvbSgpICogMiAtIDEpICogaml0dGVyKVxuICAgICAgICAgICAgICA6IGJhc2VSYXRlO1xuICAgICAgICB9XG4gICAgICAgIGdhaW4uZ2Fpbi52YWx1ZSA9IGNsYW1wMDEob3B0cy52b2x1bWUgPz8gMSk7XG4gICAgICAgIHNvdXJjZS5jb25uZWN0KGdhaW4pO1xuICAgICAgICBnYWluLmNvbm5lY3Qoc2Z4R2Fpbik7XG4gICAgICAgIHNvdXJjZS5zdGFydCgpO1xuICAgICAgfSk7XG4gICAgfSxcbiAgICBzZXRNdXRlZChuZXh0KSB7XG4gICAgICBtdXRlRXhwbGljaXRseVNldCA9IHRydWU7XG4gICAgICBtdXRlZCA9IEJvb2xlYW4obmV4dCk7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIGlmIChtdXRlU3RvcmFnZUtleSkgd3JpdGVTYXZlZE11dGUobXV0ZVN0b3JhZ2VLZXksIG11dGVkKTtcbiAgICB9LFxuICAgIHRvZ2dsZU11dGUoKSB7XG4gICAgICBtdXRlRXhwbGljaXRseVNldCA9IHRydWU7XG4gICAgICBtdXRlZCA9ICFtdXRlZDtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgICAgaWYgKG11dGVTdG9yYWdlS2V5KSB3cml0ZVNhdmVkTXV0ZShtdXRlU3RvcmFnZUtleSwgbXV0ZWQpO1xuICAgICAgcmV0dXJuIG11dGVkO1xuICAgIH0sXG4gICAgaXNNdXRlZDogKCkgPT4gbXV0ZWQsXG4gICAgc2V0QmdtVm9sdW1lKHZvbHVtZSkge1xuICAgICAgYmdtVm9sdW1lID0gY2xhbXAwMSh2b2x1bWUpO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgfSxcbiAgICBzZXRTZnhWb2x1bWUodm9sdW1lKSB7XG4gICAgICBzZnhWb2x1bWUgPSBjbGFtcDAxKHZvbHVtZSk7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICB9LFxuICAgIGRpc3Bvc2UoKSB7XG4gICAgICBkaXNwb3NlZCA9IHRydWU7XG4gICAgICBzdG9wQmdtKCk7XG4gICAgICBhYm9ydC5hYm9ydCgpO1xuICAgICAgY29uc3QgdG9DbG9zZSA9IGN0eDtcbiAgICAgIGN0eCA9IG51bGw7XG4gICAgICBtYXN0ZXJHYWluID0gbnVsbDtcbiAgICAgIGJnbUdhaW4gPSBudWxsO1xuICAgICAgc2Z4R2FpbiA9IG51bGw7XG4gICAgICB2b2lkIHRvQ2xvc2U/LmNsb3NlPy4oKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfSxcbiAgfTtcbn1cbiIsICJpbXBvcnQgeyBjcmVhdGVBdWRpbywgdHlwZSBBdWRpb01hbmFnZXIgfSBmcm9tICdAcGlsbG93Zm9ydC93ZWIta2l0L2F1ZGlvJztcblxuZXhwb3J0IGNsYXNzIFNvdW5kU3lzdGVtIHtcbiAgcHJpdmF0ZSBhdWRpbzogQXVkaW9NYW5hZ2VyO1xuICBwcml2YXRlIGxvYWRlZCA9IGZhbHNlO1xuICBwcml2YXRlIGN1cnJlbnRCZ206IHN0cmluZyB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIG5vaXNlQnVmZmVyOiBBdWRpb0J1ZmZlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGxhc3RTdGVwVGltZSA9IDA7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5hdWRpbyA9IGNyZWF0ZUF1ZGlvKHtcbiAgICAgIGJnbVZvbHVtZTogMC40MixcbiAgICAgIHNmeFZvbHVtZTogMC43MixcbiAgICAgIG11dGVTdG9yYWdlS2V5OiAnYWZ0ZXJ6ZXJvX211dGVkJyxcbiAgICAgIGRlZmF1bHRTZnhNaW5HYXBNczogNDAsXG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgcHJlbG9hZCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5sb2FkZWQpIHJldHVybjtcbiAgICB0aGlzLmxvYWRlZCA9IHRydWU7XG4gICAgYXdhaXQgdGhpcy5hdWRpby5sb2FkKHtcbiAgICAgIGJnbV9oYXZlbjogJ2Fzc2V0cy9hdWRpby9iZ21faGF2ZW4ubXAzJyxcbiAgICAgIGJnbV9pbXBhY3Q6ICdhc3NldHMvYXVkaW8vYmdtX2ltcGFjdC5tcDMnLFxuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHVubG9jaygpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIGlmICh0aGlzLmF1ZGlvLmNvbnRleHQgJiYgIXRoaXMubm9pc2VCdWZmZXIpIHtcbiAgICAgIGNvbnN0IGN0eCA9IHRoaXMuYXVkaW8uY29udGV4dDtcbiAgICAgIGNvbnN0IGxlbiA9IE1hdGguZmxvb3IoY3R4LnNhbXBsZVJhdGUgKiAxLjIpO1xuICAgICAgY29uc3QgYnVmID0gY3R4LmNyZWF0ZUJ1ZmZlcigxLCBsZW4sIGN0eC5zYW1wbGVSYXRlKTtcbiAgICAgIGNvbnN0IGRhdGEgPSBidWYuZ2V0Q2hhbm5lbERhdGEoMCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxlbjsgaSsrKSB7XG4gICAgICAgIGRhdGFbaV0gPSBNYXRoLnJhbmRvbSgpICogMiAtIDE7XG4gICAgICB9XG4gICAgICB0aGlzLm5vaXNlQnVmZmVyID0gYnVmO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBwbGF5QmdtKHRyYWNrOiAnYmdtX2hhdmVuJyB8ICdiZ21faW1wYWN0Jyk6IHZvaWQge1xuICAgIGlmICh0aGlzLmN1cnJlbnRCZ20gPT09IHRyYWNrKSByZXR1cm47XG4gICAgdGhpcy5jdXJyZW50QmdtID0gdHJhY2s7XG4gICAgdGhpcy5hdWRpby5wbGF5QmdtKHRyYWNrLCB7IGxvb3A6IHRydWUsIGZhZGVNczogNjAwIH0pO1xuICB9XG5cbiAgcHVibGljIHN0b3BCZ20oKTogdm9pZCB7XG4gICAgdGhpcy5jdXJyZW50QmdtID0gbnVsbDtcbiAgICB0aGlzLmF1ZGlvLnN0b3BCZ20oNDAwKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRNdXRlZChtdXRlZDogYm9vbGVhbik6IHZvaWQge1xuICAgIHRoaXMuYXVkaW8uc2V0TXV0ZWQobXV0ZWQpO1xuICB9XG5cbiAgcHVibGljIHRvZ2dsZU11dGUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuYXVkaW8udG9nZ2xlTXV0ZSgpO1xuICB9XG5cbiAgcHVibGljIGlzTXV0ZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuYXVkaW8uaXNNdXRlZCgpO1xuICB9XG5cbiAgcHVibGljIHNldFZvbHVtZXMoYmdtOiBudW1iZXIsIHNmeDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby5zZXRCZ21Wb2x1bWUoYmdtKTtcbiAgICB0aGlzLmF1ZGlvLnNldFNmeFZvbHVtZShzZngpO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRDdHgoKTogeyBjdHg6IEF1ZGlvQ29udGV4dDsgb3V0OiBHYWluTm9kZSB9IHwgbnVsbCB7XG4gICAgaWYgKHRoaXMuYXVkaW8uaXNNdXRlZCgpIHx8ICF0aGlzLmF1ZGlvLmNvbnRleHQgfHwgIXRoaXMuYXVkaW8uc2Z4R2Fpbikge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIHJldHVybiB7IGN0eDogdGhpcy5hdWRpby5jb250ZXh0LCBvdXQ6IHRoaXMuYXVkaW8uc2Z4R2FpbiB9O1xuICB9XG5cbiAgcHJpdmF0ZSBwbGF5VG9uZShcbiAgICBmcmVxU3RhcnQ6IG51bWJlcixcbiAgICBmcmVxRW5kOiBudW1iZXIsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICB0eXBlOiBPc2NpbGxhdG9yVHlwZSA9ICdzYXd0b290aCcsXG4gICAgZ2FpblBlYWsgPSAwLjI1XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGMgPSB0aGlzLmdldEN0eCgpO1xuICAgIGlmICghYykgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IGMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IG9zYyA9IGMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBnYWluID0gYy5jdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gdHlwZTtcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKE1hdGgubWF4KDI1LCBmcmVxU3RhcnQpLCBub3cpO1xuICAgIG9zYy5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZShNYXRoLm1heCgyNSwgZnJlcUVuZCksIG5vdyArIGR1cmF0aW9uKTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4wMDEsIG5vdyk7XG4gICAgZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKGdhaW5QZWFrLCBub3cgKyBNYXRoLm1pbigwLjAyLCBkdXJhdGlvbiAqIDAuMikpO1xuICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyBkdXJhdGlvbik7XG4gICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KGMub3V0KTtcbiAgICBvc2Muc3RhcnQobm93KTtcbiAgICBvc2Muc3RvcChub3cgKyBkdXJhdGlvbiArIDAuMDIpO1xuICB9XG5cbiAgcHJpdmF0ZSBwbGF5Tm9pc2UoZHVyYXRpb246IG51bWJlciwgZmlsdGVyRnJlcTogbnVtYmVyLCBnYWluUGVhayA9IDAuMjUsIHEgPSAxLjIpOiB2b2lkIHtcbiAgICBjb25zdCBjID0gdGhpcy5nZXRDdHgoKTtcbiAgICBpZiAoIWMgfHwgIXRoaXMubm9pc2VCdWZmZXIpIHJldHVybjtcbiAgICBjb25zdCBub3cgPSBjLmN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBzcmMgPSBjLmN0eC5jcmVhdGVCdWZmZXJTb3VyY2UoKTtcbiAgICBzcmMuYnVmZmVyID0gdGhpcy5ub2lzZUJ1ZmZlcjtcbiAgICBjb25zdCBmaWx0ZXIgPSBjLmN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICBmaWx0ZXIudHlwZSA9ICdiYW5kcGFzcyc7XG4gICAgZmlsdGVyLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmaWx0ZXJGcmVxLCBub3cpO1xuICAgIGZpbHRlci5RLnNldFZhbHVlQXRUaW1lKHEsIG5vdyk7XG4gICAgY29uc3QgZ2FpbiA9IGMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoZ2FpblBlYWssIG5vdyk7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIGR1cmF0aW9uKTtcbiAgICBzcmMuY29ubmVjdChmaWx0ZXIpO1xuICAgIGZpbHRlci5jb25uZWN0KGdhaW4pO1xuICAgIGdhaW4uY29ubmVjdChjLm91dCk7XG4gICAgc3JjLnN0YXJ0KG5vdyk7XG4gICAgc3JjLnN0b3Aobm93ICsgZHVyYXRpb24gKyAwLjAyKTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5VWlDbGljaygpOiB2b2lkIHtcbiAgICB0aGlzLnBsYXlUb25lKDY4MCwgOTYwLCAwLjA3LCAndHJpYW5nbGUnLCAwLjE2KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5Rm9vdHN0ZXAoc3ByaW50aW5nOiBib29sZWFuKTogdm9pZCB7XG4gICAgY29uc3Qgbm93ID0gcGVyZm9ybWFuY2Uubm93KCk7XG4gICAgY29uc3QgZ2FwID0gc3ByaW50aW5nID8gMjYwIDogMzkwO1xuICAgIGlmIChub3cgLSB0aGlzLmxhc3RTdGVwVGltZSA8IGdhcCkgcmV0dXJuO1xuICAgIHRoaXMubGFzdFN0ZXBUaW1lID0gbm93O1xuICAgIHRoaXMucGxheU5vaXNlKDAuMDYsIHNwcmludGluZyA/IDMyMCA6IDIyMCwgc3ByaW50aW5nID8gMC4xMSA6IDAuMDcsIDEuOCk7XG4gIH1cblxuICBwdWJsaWMgcGxheUp1bXAoKTogdm9pZCB7XG4gICAgdGhpcy5wbGF5VG9uZSgxNzAsIDQyMCwgMC4xNiwgJ3NpbmUnLCAwLjE4KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5QXR0YWNrKGNvbWJvSW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGJhc2UgPSAzNjAgKyBjb21ib0luZGV4ICogOTA7XG4gICAgdGhpcy5wbGF5VG9uZShiYXNlLCBiYXNlICogMC4zOCwgMC4xNiwgJ3Nhd3Rvb3RoJywgMC4yMik7XG4gICAgdGhpcy5wbGF5Tm9pc2UoMC4xMSwgMTQwMCArIGNvbWJvSW5kZXggKiAyNTAsIDAuMTQsIDIuMik7XG4gIH1cblxuICBwdWJsaWMgcGxheUhpdChjcml0aWNhbCA9IGZhbHNlKTogdm9pZCB7XG4gICAgdGhpcy5wbGF5VG9uZShjcml0aWNhbCA/IDUyMCA6IDI0MCwgNzUsIDAuMTQsICdzcXVhcmUnLCBjcml0aWNhbCA/IDAuMjggOiAwLjE4KTtcbiAgICB0aGlzLnBsYXlOb2lzZSgwLjEsIGNyaXRpY2FsID8gMTYwMCA6IDc1MCwgY3JpdGljYWwgPyAwLjI0IDogMC4xNSwgMS41KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5UGxheWVySHVydCgpOiB2b2lkIHtcbiAgICB0aGlzLnBsYXlUb25lKDE5MCwgNTgsIDAuMjQsICdzYXd0b290aCcsIDAuMjgpO1xuICAgIHRoaXMucGxheU5vaXNlKDAuMTYsIDQyMCwgMC4yLCAxLjApO1xuICB9XG5cbiAgcHVibGljIHBsYXlBYmlsaXR5KHNsb3Q6IG51bWJlcik6IHZvaWQge1xuICAgIHN3aXRjaCAoc2xvdCkge1xuICAgICAgY2FzZSAxOiAvLyBHcmF2aXR5IFNoaWZ0XG4gICAgICAgIHRoaXMucGxheVRvbmUoMTEwLCA0NjAsIDAuNDgsICdzaW5lJywgMC4yNik7XG4gICAgICAgIHRoaXMucGxheVRvbmUoMjIwLCA2ODAsIDAuNDIsICd0cmlhbmdsZScsIDAuMTYpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMjogLy8gUmlmdCBQb3J0YWxcbiAgICAgICAgdGhpcy5wbGF5VG9uZSg1NDAsIDI2MCwgMC4zNCwgJ3NpbmUnLCAwLjIyKTtcbiAgICAgICAgdGhpcy5wbGF5VG9uZSg4MTAsIDEyMjAsIDAuMzgsICd0cmlhbmdsZScsIDAuMTgpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMzogLy8gRW5lcmd5IFB1bHNlXG4gICAgICAgIHRoaXMucGxheVRvbmUoMzIwLCA1MiwgMC4zNiwgJ3Nhd3Rvb3RoJywgMC4zKTtcbiAgICAgICAgdGhpcy5wbGF5Tm9pc2UoMC4yOCwgOTIwLCAwLjI0LCAxLjIpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNDogLy8gVGltZSBFY2hvXG4gICAgICAgIHRoaXMucGxheVRvbmUoODgwLCAyNDAsIDAuNDQsICd0cmlhbmdsZScsIDAuMjIpO1xuICAgICAgICB0aGlzLnBsYXlUb25lKDQ0MCwgOTIwLCAwLjQ0LCAnc2luZScsIDAuMTYpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTogLy8gUGhhc2UgRGFzaFxuICAgICAgICB0aGlzLnBsYXlOb2lzZSgwLjE2LCAyMjAwLCAwLjI0LCAyLjQpO1xuICAgICAgICB0aGlzLnBsYXlUb25lKDQyMCwgMTE4MCwgMC4xNCwgJ3NpbmUnLCAwLjIpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNjogLy8gRW5lcmd5IFNoaWVsZFxuICAgICAgICB0aGlzLnBsYXlUb25lKDI2MCwgNjIwLCAwLjMyLCAndHJpYW5nbGUnLCAwLjI0KTtcbiAgICAgICAgdGhpcy5wbGF5VG9uZSg1MjAsIDc4MCwgMC4yOCwgJ3NpbmUnLCAwLjE0KTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDc6IC8vIEFyY2hpdGVjdFxuICAgICAgICB0aGlzLnBsYXlUb25lKDIxMCwgNDIwLCAwLjIyLCAnc3F1YXJlJywgMC4xNik7XG4gICAgICAgIHRoaXMucGxheVRvbmUoNDIwLCA2MzAsIDAuMjIsICd0cmlhbmdsZScsIDAuMTYpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgODogLy8gRnJhY3R1cmUgU3VyZ2VcbiAgICAgICAgdGhpcy5wbGF5VG9uZSgxNDAsIDg0MCwgMC42NSwgJ3Nhd3Rvb3RoJywgMC4yNik7XG4gICAgICAgIHRoaXMucGxheU5vaXNlKDAuNDUsIDExMDAsIDAuMiwgMS4zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHBsYXlNZXRlb3JXaGlzdGxlKCk6IHZvaWQge1xuICAgIHRoaXMucGxheVRvbmUoOTgwLCAyODAsIDAuNzIsICdzaW5lJywgMC4xNCk7XG4gIH1cblxuICBwdWJsaWMgcGxheU1ldGVvckltcGFjdCgpOiB2b2lkIHtcbiAgICB0aGlzLnBsYXlUb25lKDEyNSwgMjgsIDAuNjgsICdzYXd0b290aCcsIDAuMzQpO1xuICAgIHRoaXMucGxheU5vaXNlKDAuNjIsIDI0MCwgMC4zNCwgMC43KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5U3ltYmlvdGVSb2FyKGlzQm9zcyA9IGZhbHNlKTogdm9pZCB7XG4gICAgdGhpcy5wbGF5VG9uZShpc0Jvc3MgPyAxMjAgOiAyMTAsIGlzQm9zcyA/IDQyIDogNzYsIGlzQm9zcyA/IDAuODUgOiAwLjM4LCAnc2F3dG9vdGgnLCBpc0Jvc3MgPyAwLjM0IDogMC4yMik7XG4gICAgdGhpcy5wbGF5Tm9pc2UoaXNCb3NzID8gMC43MiA6IDAuMywgaXNCb3NzID8gMzgwIDogNjIwLCBpc0Jvc3MgPyAwLjI2IDogMC4xNiwgMS40KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5UmVsYXlTdGFiaWxpemVkKCk6IHZvaWQge1xuICAgIHRoaXMucGxheVRvbmUoNDQwLCA2NjAsIDAuMjQsICd0cmlhbmdsZScsIDAuMjIpO1xuICAgIHNldFRpbWVvdXQoKCkgPT4gdGhpcy5wbGF5VG9uZSg2NjAsIDg4MCwgMC4zNCwgJ3NpbmUnLCAwLjI0KSwgMTQwKTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5UHVyZ2UoKTogdm9pZCB7XG4gICAgdGhpcy5wbGF5VG9uZSgzMjAsIDk2MCwgMC4zOCwgJ3NpbmUnLCAwLjI0KTtcbiAgICB0aGlzLnBsYXlOb2lzZSgwLjIyLCAxODAwLCAwLjE0LCAyLjApO1xuICB9XG5cbiAgcHVibGljIHBsYXlWaWN0b3J5KCk6IHZvaWQge1xuICAgIGNvbnN0IG5vdGVzID0gWzQ0MCwgNTU0LCA2NTksIDg4MF07XG4gICAgbm90ZXMuZm9yRWFjaCgobiwgaSkgPT4ge1xuICAgICAgc2V0VGltZW91dCgoKSA9PiB0aGlzLnBsYXlUb25lKG4sIG4gKiAxLjAyLCAwLjQyLCAndHJpYW5nbGUnLCAwLjIyKSwgaSAqIDEzMCk7XG4gICAgfSk7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBjbG9uZU1vZGVsLCB0eXBlIExvYWRlZEFzc2V0cyB9IGZyb20gJy4uL2NvcmUvYXNzZXRzLmpzJztcbmltcG9ydCB0eXBlIHsgUGh5c2ljc0RlYnJpcyB9IGZyb20gJy4uL3R5cGVzLmpzJztcblxuZXhwb3J0IGludGVyZmFjZSBPYnN0YWNsZUN5bGluZGVyIHtcbiAgeDogbnVtYmVyO1xuICB6OiBudW1iZXI7XG4gIHJhZGl1czogbnVtYmVyO1xuICBoZWlnaHQ6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBIYXZlbldvcmxkQ29udGV4dCB7XG4gIGdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgb2JzdGFjbGVzOiBPYnN0YWNsZUN5bGluZGVyW107XG4gIGRlYnJpczogUGh5c2ljc0RlYnJpc1tdO1xuICBwb3J0YWxQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGNvbW1hbmRlclBvczogVEhSRUUuVmVjdG9yMztcbiAgcHVyaWZpZXJQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGFyZW5hUmFkaXVzOiBudW1iZXI7XG4gIHVwZGF0ZShkdDogbnVtYmVyLCBlbGFwc2VkOiBudW1iZXIpOiB2b2lkO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlSGF2ZW5Xb3JsZChhc3NldHM6IExvYWRlZEFzc2V0cyk6IEhhdmVuV29ybGRDb250ZXh0IHtcbiAgY29uc3QgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgZ3JvdXAubmFtZSA9ICdXb3JsZF9MYXN0SGF2ZW4nO1xuICBjb25zdCBvYnN0YWNsZXM6IE9ic3RhY2xlQ3lsaW5kZXJbXSA9IFtdO1xuICBjb25zdCBkZWJyaXM6IFBoeXNpY3NEZWJyaXNbXSA9IFtdO1xuICBjb25zdCBhcmVuYVJhZGl1cyA9IDQ2O1xuXG4gIC8vIE1haW4gU2FuY3R1YXJ5IFBsYXphIEZsb29yXG4gIGNvbnN0IGZsb29yR2VvID0gbmV3IFRIUkVFLkN5bGluZGVyR2VvbWV0cnkoYXJlbmFSYWRpdXMgKyA0LCBhcmVuYVJhZGl1cyArIDYsIDEuMiwgNDgpO1xuICBjb25zdCBmbG9vck1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgbWFwOiBhc3NldHMudGV4dHVyZXMuaGF2ZW5GbG9vcixcbiAgICByb3VnaG5lc3M6IDAuNDUsXG4gICAgbWV0YWxuZXNzOiAwLjM1LFxuICB9KTtcbiAgY29uc3QgZmxvb3IgPSBuZXcgVEhSRUUuTWVzaChmbG9vckdlbywgZmxvb3JNYXQpO1xuICBmbG9vci5wb3NpdGlvbi55ID0gLTAuNjtcbiAgZmxvb3IucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gIGdyb3VwLmFkZChmbG9vcik7XG5cbiAgLy8gR2xvd2luZyBjeWFuIGNvbmNlbnRyaWMgZmxvb3IgY29uZHVpdHNcbiAgY29uc3QgcmluZ01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4MThjNGU4LFxuICAgIGVtaXNzaXZlOiAweDJkZTJmZixcbiAgICBlbWlzc2l2ZUludGVuc2l0eTogMS41LFxuICAgIHJvdWdobmVzczogMC4yNSxcbiAgICBtZXRhbG5lc3M6IDAuNSxcbiAgfSk7XG4gIGZvciAoY29uc3QgciBvZiBbNy41LCAxOSwgMzRdKSB7XG4gICAgY29uc3QgcmluZyA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5SaW5nR2VvbWV0cnkociAtIDAuMTQsIHIgKyAwLjE0LCA0OCksIHJpbmdNYXQpO1xuICAgIHJpbmcucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICByaW5nLnBvc2l0aW9uLnkgPSAwLjAyNTtcbiAgICBncm91cC5hZGQocmluZyk7XG4gIH1cblxuICAvLyBDZW50cmFsIEZyYWN0dXJlIFNwaXJlXG4gIGNvbnN0IHNwaXJlID0gY2xvbmVNb2RlbChhc3NldHMubW9kZWxzLmhhdmVuU3BpcmUpO1xuICBzcGlyZS5wb3NpdGlvbi5zZXQoMCwgMCwgMCk7XG4gIGdyb3VwLmFkZChzcGlyZSk7XG4gIG9ic3RhY2xlcy5wdXNoKHsgeDogMCwgejogMCwgcmFkaXVzOiA0LjMsIGhlaWdodDogMTQgfSk7XG5cbiAgY29uc3Qgc3BpcmVDb3JlID0gc3BpcmUuZ2V0T2JqZWN0QnlOYW1lKCdTcGlyZUNvcmUnKTtcbiAgY29uc3QgaGFsbzEgPSBzcGlyZS5nZXRPYmplY3RCeU5hbWUoJ0hhbG9SaW5nMScpO1xuICBjb25zdCBoYWxvMiA9IHNwaXJlLmdldE9iamVjdEJ5TmFtZSgnSGFsb1JpbmcyJyk7XG5cbiAgLy8gV29ybGQgMTogSU1QQUNUIFBvcnRhbCBhdCAoMCwgMCwgLTI0KVxuICBjb25zdCBwb3J0YWxQb3MgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAtMjQpO1xuICBjb25zdCBwb3J0YWwgPSBjbG9uZU1vZGVsKGFzc2V0cy5tb2RlbHMud29ybGRQb3J0YWwpO1xuICBwb3J0YWwucG9zaXRpb24uY29weShwb3J0YWxQb3MpO1xuICBncm91cC5hZGQocG9ydGFsKTtcbiAgY29uc3QgcG9ydGFsUmluZyA9IHBvcnRhbC5nZXRPYmplY3RCeU5hbWUoJ1BvcnRhbFJpbmcnKTtcblxuICAvLyBTd2lybGluZyBwb3J0YWwgdm9ydGV4IGRpc2NcbiAgY29uc3Qgdm9ydGV4TWF0ID0gbmV3IFRIUkVFLlNoYWRlck1hdGVyaWFsKHtcbiAgICB0cmFuc3BhcmVudDogdHJ1ZSxcbiAgICBzaWRlOiBUSFJFRS5Eb3VibGVTaWRlLFxuICAgIGRlcHRoV3JpdGU6IGZhbHNlLFxuICAgIHVuaWZvcm1zOiB7XG4gICAgICB1VGltZTogeyB2YWx1ZTogMCB9LFxuICAgICAgdUNvbG9yQTogeyB2YWx1ZTogbmV3IFRIUkVFLkNvbG9yKCcjZmY2YTFhJykgfSxcbiAgICAgIHVDb2xvckI6IHsgdmFsdWU6IG5ldyBUSFJFRS5Db2xvcignIzJkZTJmZicpIH0sXG4gICAgfSxcbiAgICB2ZXJ0ZXhTaGFkZXI6IGBcbiAgICAgIHZhcnlpbmcgdmVjMiB2VXY7XG4gICAgICB2b2lkIG1haW4oKSB7XG4gICAgICAgIHZVdiA9IHV2O1xuICAgICAgICBnbF9Qb3NpdGlvbiA9IHByb2plY3Rpb25NYXRyaXggKiBtb2RlbFZpZXdNYXRyaXggKiB2ZWM0KHBvc2l0aW9uLCAxLjApO1xuICAgICAgfVxuICAgIGAsXG4gICAgZnJhZ21lbnRTaGFkZXI6IGBcbiAgICAgIHVuaWZvcm0gZmxvYXQgdVRpbWU7XG4gICAgICB1bmlmb3JtIHZlYzMgdUNvbG9yQTtcbiAgICAgIHVuaWZvcm0gdmVjMyB1Q29sb3JCO1xuICAgICAgdmFyeWluZyB2ZWMyIHZVdjtcbiAgICAgIHZvaWQgbWFpbigpIHtcbiAgICAgICAgdmVjMiBwID0gKHZVdiAtIDAuNSkgKiAyLjA7XG4gICAgICAgIGZsb2F0IHIgPSBsZW5ndGgocCk7XG4gICAgICAgIGZsb2F0IGEgPSBhdGFuKHAueSwgcC54KTtcbiAgICAgICAgZmxvYXQgc3dpcmwgPSBzaW4oYSAqIDUuMCAtIHVUaW1lICogMy41ICsgciAqIDYuMCkgKiAwLjUgKyAwLjU7XG4gICAgICAgIGZsb2F0IGVkZ2UgPSAxLjAgLSBzbW9vdGhzdGVwKDAuNjgsIDEuMCwgcik7XG4gICAgICAgIHZlYzMgY29sID0gbWl4KHVDb2xvckIsIHVDb2xvckEsIHN3aXJsICogMC43NSArIHIgKiAwLjI1KTtcbiAgICAgICAgZmxvYXQgYWxwaGEgPSBlZGdlICogKDAuNDUgKyAwLjQgKiBzd2lybCk7XG4gICAgICAgIGdsX0ZyYWdDb2xvciA9IHZlYzQoY29sICogMS40LCBhbHBoYSk7XG4gICAgICB9XG4gICAgYCxcbiAgfSk7XG4gIGNvbnN0IHZvcnRleCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DaXJjbGVHZW9tZXRyeSgyLjA1LCAzMiksIHZvcnRleE1hdCk7XG4gIHZvcnRleC5wb3NpdGlvbi5zZXQocG9ydGFsUG9zLngsIDMuMCwgcG9ydGFsUG9zLnopO1xuICBncm91cC5hZGQodm9ydGV4KTtcblxuICAvLyBNaXNzaW9uIEhRIHdpdGggQ29tbWFuZGVyIFZhbmNlIGF0ICgtMTQsIDAsIC0xMClcbiAgY29uc3QgY29tbWFuZGVyUG9zID0gbmV3IFRIUkVFLlZlY3RvcjMoLTE0LCAwLCAtMTApO1xuICBjb25zdCBjb21tYW5kZXIgPSBjbG9uZU1vZGVsKGFzc2V0cy5tb2RlbHMubnBjQ29tbWFuZGVyKTtcbiAgY29tbWFuZGVyLnBvc2l0aW9uLmNvcHkoY29tbWFuZGVyUG9zKTtcbiAgY29tbWFuZGVyLnJvdGF0aW9uLnkgPSBNYXRoLlBJICogMC4yMjtcbiAgZ3JvdXAuYWRkKGNvbW1hbmRlcik7XG4gIG9ic3RhY2xlcy5wdXNoKHsgeDogY29tbWFuZGVyUG9zLngsIHo6IGNvbW1hbmRlclBvcy56LCByYWRpdXM6IDAuNywgaGVpZ2h0OiAyLjAgfSk7XG5cbiAgLy8gTWlzc2lvbiBIUSBIb2xvLUNvbnNvbGVcbiAgY29uc3QgaHFCYXNlTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4MWIyNTM0LCBtZXRhbG5lc3M6IDAuNywgcm91Z2huZXNzOiAwLjM1IH0pO1xuICBjb25zdCBocUdsb3dNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgIGNvbG9yOiAweGZmYTgzNCxcbiAgICBlbWlzc2l2ZTogMHhmZjhhMmIsXG4gICAgZW1pc3NpdmVJbnRlbnNpdHk6IDEuOCxcbiAgICByb3VnaG5lc3M6IDAuMixcbiAgfSk7XG4gIGNvbnN0IGhxRGVzayA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDEuNiwgMS45LCAxLjAsIDgpLCBocUJhc2VNYXQpO1xuICBocURlc2sucG9zaXRpb24uc2V0KGNvbW1hbmRlclBvcy54ICsgMi4yLCAwLjUsIGNvbW1hbmRlclBvcy56ICsgMS4yKTtcbiAgaHFEZXNrLmNhc3RTaGFkb3cgPSB0cnVlO1xuICBocURlc2sucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gIGdyb3VwLmFkZChocURlc2spO1xuICBvYnN0YWNsZXMucHVzaCh7IHg6IGhxRGVzay5wb3NpdGlvbi54LCB6OiBocURlc2sucG9zaXRpb24ueiwgcmFkaXVzOiAxLjg1LCBoZWlnaHQ6IDEuMiB9KTtcblxuICBjb25zdCBocUhvbG8gPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuT2N0YWhlZHJvbkdlb21ldHJ5KDAuNTUsIDApLCBocUdsb3dNYXQpO1xuICBocUhvbG8ucG9zaXRpb24uc2V0KGhxRGVzay5wb3NpdGlvbi54LCAxLjc1LCBocURlc2sucG9zaXRpb24ueik7XG4gIGdyb3VwLmFkZChocUhvbG8pO1xuXG4gIC8vIEJpby1QdXJpZmllciBNZWQtU3RhdGlvbiBhdCAoMCwgMCwgMTMpXG4gIGNvbnN0IHB1cmlmaWVyUG9zID0gbmV3IFRIUkVFLlZlY3RvcjMoMCwgMCwgMTMpO1xuICBjb25zdCBwdXJNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgIGNvbG9yOiAweDIwZDY4OSxcbiAgICBlbWlzc2l2ZTogMHgzMmY1OWIsXG4gICAgZW1pc3NpdmVJbnRlbnNpdHk6IDEuNixcbiAgICByb3VnaG5lc3M6IDAuMixcbiAgfSk7XG4gIGNvbnN0IHB1clBhZCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDIuMiwgMi41LCAwLjIyLCAyMCksIGhxQmFzZU1hdCk7XG4gIHB1clBhZC5wb3NpdGlvbi5zZXQocHVyaWZpZXJQb3MueCwgMC4xMSwgcHVyaWZpZXJQb3Mueik7XG4gIHB1clBhZC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgZ3JvdXAuYWRkKHB1clBhZCk7XG4gIGNvbnN0IHB1clJpbmcgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuUmluZ0dlb21ldHJ5KDEuNywgMi4wNSwgMjQpLCBwdXJNYXQpO1xuICBwdXJSaW5nLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gIHB1clJpbmcucG9zaXRpb24uc2V0KHB1cmlmaWVyUG9zLngsIDAuMjQsIHB1cmlmaWVyUG9zLnopO1xuICBncm91cC5hZGQocHVyUmluZyk7XG5cbiAgLy8gQWJpbGl0eSBUcmFpbmluZyBBcmVhIGF0ICgxNSwgMCwgLTgpIHdpdGggaW50ZXJhY3RpdmUgcGh5c2ljcyBjdWJlc1xuICBjb25zdCBjdWJlTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICBjb2xvcjogMHgyOTQ0NWUsXG4gICAgZW1pc3NpdmU6IDB4MTY4MGI4LFxuICAgIGVtaXNzaXZlSW50ZW5zaXR5OiAwLjU1LFxuICAgIG1ldGFsbmVzczogMC42LFxuICAgIHJvdWdobmVzczogMC4zLFxuICB9KTtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCA2OyBpKyspIHtcbiAgICBjb25zdCBhbmdsZSA9IChpIC8gNikgKiBNYXRoLlBJICogMjtcbiAgICBjb25zdCBieCA9IDE2ICsgTWF0aC5jb3MoYW5nbGUpICogMy44O1xuICAgIGNvbnN0IGJ6ID0gLTcgKyBNYXRoLnNpbihhbmdsZSkgKiAzLjg7XG4gICAgY29uc3QgbWVzaCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5Cb3hHZW9tZXRyeSgxLjE1LCAxLjE1LCAxLjE1KSwgY3ViZU1hdCk7XG4gICAgbWVzaC5wb3NpdGlvbi5zZXQoYngsIDAuNiwgYnopO1xuICAgIG1lc2guY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgbWVzaC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICBncm91cC5hZGQobWVzaCk7XG4gICAgZGVicmlzLnB1c2goe1xuICAgICAgaWQ6IGkgKyAxLFxuICAgICAgbWVzaCxcbiAgICAgIHZlbDogbmV3IFRIUkVFLlZlY3RvcjMoKSxcbiAgICAgIHJvdFZlbDogbmV3IFRIUkVFLlZlY3RvcjMoKSxcbiAgICAgIHJhZGl1czogMC43MixcbiAgICAgIG1hc3M6IDEuMCxcbiAgICAgIGxpZnRlZFRpbWVyOiAwLFxuICAgICAgdGhyb3duQnlQbGF5ZXI6IGZhbHNlLFxuICAgIH0pO1xuICB9XG5cbiAgLy8gUGVyaW1ldGVyIEZ1dHVyaXN0aWMgQmFzdGlvbiBBcmNoaXRlY3R1cmVcbiAgY29uc3QgdG93ZXJNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgIG1hcDogYXNzZXRzLnRleHR1cmVzLmJ1aWxkaW5nRmFjYWRlLFxuICAgIGNvbG9yOiAweDhmYjJjZixcbiAgICByb3VnaG5lc3M6IDAuNDIsXG4gICAgbWV0YWxuZXNzOiAwLjU1LFxuICB9KTtcbiAgY29uc3QgdHJpbU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4MmRlMmZmLFxuICAgIGVtaXNzaXZlOiAweDJkZTJmZixcbiAgICBlbWlzc2l2ZUludGVuc2l0eTogMS4zLFxuICAgIHJvdWdobmVzczogMC4yLFxuICB9KTtcbiAgY29uc3QgdG93ZXJDb3VudCA9IDEyO1xuICBmb3IgKGxldCBpID0gMDsgaSA8IHRvd2VyQ291bnQ7IGkrKykge1xuICAgIGNvbnN0IGEgPSAoaSAvIHRvd2VyQ291bnQpICogTWF0aC5QSSAqIDIgKyAwLjE0O1xuICAgIGNvbnN0IGRpc3QgPSBhcmVuYVJhZGl1cyArIDIuNTtcbiAgICBjb25zdCB0eCA9IE1hdGguY29zKGEpICogZGlzdDtcbiAgICBjb25zdCB0eiA9IE1hdGguc2luKGEpICogZGlzdDtcbiAgICBjb25zdCBoID0gMTQgKyAoaSAlIDMpICogODtcbiAgICBjb25zdCB3ID0gNS41ICsgKGkgJSAyKSAqIDIuMjtcbiAgICBjb25zdCB0b3dlciA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5Cb3hHZW9tZXRyeSh3LCBoLCA0LjIpLCB0b3dlck1hdCk7XG4gICAgdG93ZXIucG9zaXRpb24uc2V0KHR4LCBoICogMC41LCB0eik7XG4gICAgdG93ZXIubG9va0F0KDAsIGggKiAwLjUsIDApO1xuICAgIHRvd2VyLmNhc3RTaGFkb3cgPSBmYWxzZTtcbiAgICB0b3dlci5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICBncm91cC5hZGQodG93ZXIpO1xuXG4gICAgY29uc3Qgc3RyaXAgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQm94R2VvbWV0cnkoMC4yOCwgaCAqIDAuNzgsIDAuMjgpLCB0cmltTWF0KTtcbiAgICBzdHJpcC5wb3NpdGlvbi5zZXQoTWF0aC5jb3MoYSkgKiAoZGlzdCAtIDIuMjUpLCBoICogMC41LCBNYXRoLnNpbihhKSAqIChkaXN0IC0gMi4yNSkpO1xuICAgIGdyb3VwLmFkZChzdHJpcCk7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIGdyb3VwLFxuICAgIG9ic3RhY2xlcyxcbiAgICBkZWJyaXMsXG4gICAgcG9ydGFsUG9zLFxuICAgIGNvbW1hbmRlclBvcyxcbiAgICBwdXJpZmllclBvcyxcbiAgICBhcmVuYVJhZGl1cyxcbiAgICB1cGRhdGUoZHQ6IG51bWJlciwgZWxhcHNlZDogbnVtYmVyKSB7XG4gICAgICB2b3J0ZXhNYXQudW5pZm9ybXMudVRpbWUudmFsdWUgPSBlbGFwc2VkO1xuICAgICAgaWYgKHNwaXJlQ29yZSkge1xuICAgICAgICBzcGlyZUNvcmUucm90YXRpb24ueSArPSBkdCAqIDAuNjU7XG4gICAgICAgIHNwaXJlQ29yZS5wb3NpdGlvbi55ID0gNy42ICsgTWF0aC5zaW4oZWxhcHNlZCAqIDEuOCkgKiAwLjM1O1xuICAgICAgfVxuICAgICAgaWYgKGhhbG8xKSBoYWxvMS5yb3RhdGlvbi56ICs9IGR0ICogMC40NTtcbiAgICAgIGlmIChoYWxvMikgaGFsbzIucm90YXRpb24ueCAtPSBkdCAqIDAuNjtcbiAgICAgIGlmIChwb3J0YWxSaW5nKSBwb3J0YWxSaW5nLnJvdGF0aW9uLnkgKz0gZHQgKiAwLjk7XG4gICAgICBocUhvbG8ucm90YXRpb24ueSArPSBkdCAqIDEuMTtcbiAgICAgIGhxSG9sby5wb3NpdGlvbi55ID0gMS43NSArIE1hdGguc2luKGVsYXBzZWQgKiAyLjQpICogMC4xNDtcbiAgICB9LFxuICB9O1xufVxuIiwgImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCB7IGNsb25lTW9kZWwsIHR5cGUgTG9hZGVkQXNzZXRzIH0gZnJvbSAnLi4vY29yZS9hc3NldHMuanMnO1xuaW1wb3J0IHR5cGUgeyBQaHlzaWNzRGVicmlzIH0gZnJvbSAnLi4vdHlwZXMuanMnO1xuaW1wb3J0IHR5cGUgeyBPYnN0YWNsZUN5bGluZGVyIH0gZnJvbSAnLi9oYXZlbldvcmxkLmpzJztcblxuZXhwb3J0IGludGVyZmFjZSBGcmFjdHVyZVJlbGF5Tm9kZSB7XG4gIGlkOiBudW1iZXI7XG4gIG5hbWU6IHN0cmluZztcbiAgcG9zOiBUSFJFRS5WZWN0b3IzO1xuICBncm91cDogVEhSRUUuR3JvdXA7XG4gIGJlYW06IFRIUkVFLk1lc2g7XG4gIHJpbmdPdXRlcjogVEhSRUUuT2JqZWN0M0QgfCBudWxsO1xuICByaW5nSW5uZXI6IFRIUkVFLk9iamVjdDNEIHwgbnVsbDtcbiAgY29yZTogVEhSRUUuT2JqZWN0M0QgfCBudWxsO1xuICBwcm9ncmVzczogbnVtYmVyOyAvLyAwLi4xXG4gIHN0YWJpbGl6ZWQ6IGJvb2xlYW47XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQWN0aXZlTWV0ZW9yIHtcbiAgdGFyZ2V0UG9zOiBUSFJFRS5WZWN0b3IzO1xuICBtZXNoOiBUSFJFRS5NZXNoO1xuICByaW5nTWVzaDogVEhSRUUuTWVzaDtcbiAgaW5uZXJSaW5nTWVzaDogVEhSRUUuTWVzaDtcbiAgc3RhcnRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHRpbWVyOiBudW1iZXI7XG4gIGR1cmF0aW9uOiBudW1iZXI7XG4gIHJhZGl1czogbnVtYmVyO1xuICBpbXBhY3RlZDogYm9vbGVhbjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBTaG9ja3dhdmVSaW5nIHtcbiAgbWVzaDogVEhSRUUuTWVzaDtcbiAgdGltZXI6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgbWF4U2NhbGU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBJbXBhY3RXb3JsZENvbnRleHQge1xuICBncm91cDogVEhSRUUuR3JvdXA7XG4gIG9ic3RhY2xlczogT2JzdGFjbGVDeWxpbmRlcltdO1xuICBkZWJyaXM6IFBoeXNpY3NEZWJyaXNbXTtcbiAgcmVsYXlzOiBGcmFjdHVyZVJlbGF5Tm9kZVtdO1xuICBwdXJpZmllcnM6IFRIUkVFLlZlY3RvcjNbXTtcbiAgbWV0ZW9yczogQWN0aXZlTWV0ZW9yW107XG4gIHNob2Nrd2F2ZXM6IFNob2Nrd2F2ZVJpbmdbXTtcbiAgYXJlbmFIYWxmU2l6ZTogbnVtYmVyO1xuICBjcmF0ZXJDZW50ZXI6IFRIUkVFLlZlY3RvcjM7XG4gIHNwYXduTWV0ZW9yKHRhcmdldDogVEhSRUUuVmVjdG9yMywgcmFkaXVzPzogbnVtYmVyKTogdm9pZDtcbiAgc3Bhd25TaG9ja3dhdmUocG9zOiBUSFJFRS5WZWN0b3IzLCBjb2xvcjogbnVtYmVyLCBtYXhSYWRpdXM6IG51bWJlciwgZHVyYXRpb24/OiBudW1iZXIpOiB2b2lkO1xuICB1cGRhdGUoXG4gICAgZHQ6IG51bWJlcixcbiAgICBlbGFwc2VkOiBudW1iZXIsXG4gICAgdGltZVNsb3dQb3M6IFRIUkVFLlZlY3RvcjMgfCBudWxsLFxuICAgIG9uTWV0ZW9ySW1wYWN0OiAocG9zOiBUSFJFRS5WZWN0b3IzLCByYWRpdXM6IG51bWJlcikgPT4gdm9pZFxuICApOiB2b2lkO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlSW1wYWN0V29ybGQoYXNzZXRzOiBMb2FkZWRBc3NldHMpOiBJbXBhY3RXb3JsZENvbnRleHQge1xuICBjb25zdCBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBncm91cC5uYW1lID0gJ1dvcmxkX0ltcGFjdCc7XG4gIGNvbnN0IG9ic3RhY2xlczogT2JzdGFjbGVDeWxpbmRlcltdID0gW107XG4gIGNvbnN0IGRlYnJpczogUGh5c2ljc0RlYnJpc1tdID0gW107XG4gIGNvbnN0IHJlbGF5czogRnJhY3R1cmVSZWxheU5vZGVbXSA9IFtdO1xuICBjb25zdCBtZXRlb3JzOiBBY3RpdmVNZXRlb3JbXSA9IFtdO1xuICBjb25zdCBzaG9ja3dhdmVzOiBTaG9ja3dhdmVSaW5nW10gPSBbXTtcbiAgY29uc3QgYXJlbmFIYWxmU2l6ZSA9IDY4O1xuICBjb25zdCBjcmF0ZXJDZW50ZXIgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAwKTtcblxuICAvLyBTY29yY2hlZCBNZWdhY2l0eSBHcm91bmRcbiAgY29uc3QgZ3JvdW5kTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICBtYXA6IGFzc2V0cy50ZXh0dXJlcy5pbXBhY3RHcm91bmQsXG4gICAgcm91Z2huZXNzOiAwLjc4LFxuICAgIG1ldGFsbmVzczogMC4xNSxcbiAgfSk7XG4gIGNvbnN0IGdyb3VuZCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KDE4MCwgMTgwKSwgZ3JvdW5kTWF0KTtcbiAgZ3JvdW5kLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gIGdyb3VuZC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgZ3JvdXAuYWRkKGdyb3VuZCk7XG5cbiAgLy8gQ2VudHJhbCBHbG93aW5nIE1ldGVvciBDcmF0ZXIgUmltXG4gIGNvbnN0IGNyYXRlck1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4MjYxYTE4LFxuICAgIHJvdWdobmVzczogMC44NSxcbiAgICBtZXRhbG5lc3M6IDAuMSxcbiAgfSk7XG4gIGNvbnN0IGNyYXRlclJpbSA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5Ub3J1c0dlb21ldHJ5KDEwLjUsIDEuMzUsIDEwLCAzMiksIGNyYXRlck1hdCk7XG4gIGNyYXRlclJpbS5yb3RhdGlvbi54ID0gTWF0aC5QSSAvIDI7XG4gIGNyYXRlclJpbS5wb3NpdGlvbi5zZXQoMCwgMC4xNSwgMCk7XG4gIGNyYXRlclJpbS5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgZ3JvdXAuYWRkKGNyYXRlclJpbSk7XG5cbiAgY29uc3QgbWFnbWFNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgIGNvbG9yOiAweGZmNDUxNCxcbiAgICBlbWlzc2l2ZTogMHhmZjRjMTIsXG4gICAgZW1pc3NpdmVJbnRlbnNpdHk6IDEuODUsXG4gICAgcm91Z2huZXNzOiAwLjM1LFxuICB9KTtcbiAgY29uc3QgY3JhdGVyQ29yZSA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DaXJjbGVHZW9tZXRyeSg5LjQsIDI4KSwgbWFnbWFNYXQpO1xuICBjcmF0ZXJDb3JlLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gIGNyYXRlckNvcmUucG9zaXRpb24uc2V0KDAsIDAuMDQsIDApO1xuICBncm91cC5hZGQoY3JhdGVyQ29yZSk7XG5cbiAgLy8gQ29sbGFwc2VkICYgVGlsdGVkIEZ1dHVyaXN0aWMgU2t5c2NyYXBlcnNcbiAgY29uc3QgYmxkTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICBtYXA6IGFzc2V0cy50ZXh0dXJlcy5idWlsZGluZ0ZhY2FkZSxcbiAgICByb3VnaG5lc3M6IDAuNjIsXG4gICAgbWV0YWxuZXNzOiAwLjQyLFxuICB9KTtcbiAgY29uc3QgYWNjZW50TWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICBjb2xvcjogMHhmZjYyMWUsXG4gICAgZW1pc3NpdmU6IDB4ZmY1MjE0LFxuICAgIGVtaXNzaXZlSW50ZW5zaXR5OiAxLjQsXG4gICAgcm91Z2huZXNzOiAwLjMsXG4gIH0pO1xuXG4gIGNvbnN0IGJ1aWxkaW5nczogQXJyYXk8eyB4OiBudW1iZXI7IHo6IG51bWJlcjsgdzogbnVtYmVyOyBoOiBudW1iZXI7IGQ6IG51bWJlcjsgdGlsdFg6IG51bWJlcjsgdGlsdFo6IG51bWJlcjsgcm90WTogbnVtYmVyIH0+ID0gW1xuICAgIC8vIElubmVyIGNvdmVyIHJ1aW5zXG4gICAgeyB4OiAtMjIsIHo6IC02LCB3OiA2LjUsIGg6IDE4LCBkOiA2LjUsIHRpbHRYOiAwLjE0LCB0aWx0WjogLTAuMSwgcm90WTogMC4zIH0sXG4gICAgeyB4OiAyNCwgejogLTQsIHc6IDcsIGg6IDIyLCBkOiA2LCB0aWx0WDogLTAuMTIsIHRpbHRaOiAwLjE1LCByb3RZOiAtMC40IH0sXG4gICAgeyB4OiAtMTgsIHo6IC0zMiwgdzogNywgaDogMjQsIGQ6IDcsIHRpbHRYOiAwLjEsIHRpbHRaOiAwLjEyLCByb3RZOiAwLjIgfSxcbiAgICB7IHg6IDIwLCB6OiAtMzQsIHc6IDYuNSwgaDogMjAsIGQ6IDYuNSwgdGlsdFg6IC0wLjE0LCB0aWx0WjogLTAuMDgsIHJvdFk6IDAuNSB9LFxuICAgIHsgeDogLTI4LCB6OiAyNCwgdzogNywgaDogMTYsIGQ6IDYsIHRpbHRYOiAwLjA4LCB0aWx0WjogLTAuMTQsIHJvdFk6IC0wLjIgfSxcbiAgICB7IHg6IDI4LCB6OiAyNiwgdzogNywgaDogMTksIGQ6IDYuNSwgdGlsdFg6IC0wLjEsIHRpbHRaOiAwLjEsIHJvdFk6IDAuMTUgfSxcbiAgICAvLyBPdXRlciBza3lsaW5lIHJpbmdcbiAgICB7IHg6IC01NiwgejogLTQ2LCB3OiAxMiwgaDogNDIsIGQ6IDEyLCB0aWx0WDogMC4xMiwgdGlsdFo6IC0wLjA4LCByb3RZOiAwLjIgfSxcbiAgICB7IHg6IC0yNCwgejogLTYyLCB3OiAxNCwgaDogNDgsIGQ6IDExLCB0aWx0WDogMC4xNiwgdGlsdFo6IDAuMDUsIHJvdFk6IDAuMSB9LFxuICAgIHsgeDogMTgsIHo6IC02NCwgdzogMTIsIGg6IDQ0LCBkOiAxMiwgdGlsdFg6IC0wLjEsIHRpbHRaOiAtMC4xMiwgcm90WTogLTAuMjUgfSxcbiAgICB7IHg6IDU0LCB6OiAtNDgsIHc6IDEzLCBoOiA1MiwgZDogMTIsIHRpbHRYOiAtMC4xNSwgdGlsdFo6IDAuMSwgcm90WTogMC4zNSB9LFxuICAgIHsgeDogLTYyLCB6OiAyLCB3OiAxMSwgaDogMzgsIGQ6IDEzLCB0aWx0WDogMC4wOCwgdGlsdFo6IDAuMTQsIHJvdFk6IC0wLjE1IH0sXG4gICAgeyB4OiA2MiwgejogNCwgdzogMTIsIGg6IDQ2LCBkOiAxMiwgdGlsdFg6IC0wLjA5LCB0aWx0WjogLTAuMTQsIHJvdFk6IDAuMjIgfSxcbiAgICB7IHg6IC01NCwgejogNTAsIHc6IDEyLCBoOiAzNiwgZDogMTEsIHRpbHRYOiAtMC4xMiwgdGlsdFo6IDAuMDksIHJvdFk6IDAuNCB9LFxuICAgIHsgeDogNTIsIHo6IDUyLCB3OiAxMywgaDogNDAsIGQ6IDEyLCB0aWx0WDogMC4xMSwgdGlsdFo6IC0wLjEyLCByb3RZOiAtMC4zIH0sXG4gICAgeyB4OiAwLCB6OiA2NCwgdzogMTUsIGg6IDM0LCBkOiAxMCwgdGlsdFg6IC0wLjEsIHRpbHRaOiAwLjA0LCByb3RZOiAwLjAgfSxcbiAgXTtcblxuICBmb3IgKGNvbnN0IGIgb2YgYnVpbGRpbmdzKSB7XG4gICAgY29uc3QgbWVzaCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5Cb3hHZW9tZXRyeShiLncsIGIuaCwgYi5kKSwgYmxkTWF0KTtcbiAgICBtZXNoLnBvc2l0aW9uLnNldChiLngsIGIuaCAqIDAuNDQsIGIueik7XG4gICAgbWVzaC5yb3RhdGlvbi5zZXQoYi50aWx0WCwgYi5yb3RZLCBiLnRpbHRaKTtcbiAgICBtZXNoLmNhc3RTaGFkb3cgPSBNYXRoLmh5cG90KGIueCwgYi56KSA8IDQyO1xuICAgIG1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgZ3JvdXAuYWRkKG1lc2gpO1xuICAgIG9ic3RhY2xlcy5wdXNoKHsgeDogYi54LCB6OiBiLnosIHJhZGl1czogTWF0aC5tYXgoYi53LCBiLmQpICogMC41MiwgaGVpZ2h0OiBiLmggfSk7XG4gIH1cblxuICAvLyBCdXJuaW5nIHdyZWNrYWdlIGFjY2VudHMgbmVhciBjcmF0ZXJcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCA2OyBpKyspIHtcbiAgICBjb25zdCBhID0gKGkgLyA2KSAqIE1hdGguUEkgKiAyICsgMC40O1xuICAgIGNvbnN0IHIgPSAxMy41ICsgKGkgJSAyKSAqIDM7XG4gICAgY29uc3Qgc2hhcmQgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQ29uZUdlb21ldHJ5KDEuMSwgMy4yLCA1KSwgYWNjZW50TWF0KTtcbiAgICBzaGFyZC5wb3NpdGlvbi5zZXQoTWF0aC5jb3MoYSkgKiByLCAwLjksIE1hdGguc2luKGEpICogcik7XG4gICAgc2hhcmQucm90YXRpb24uc2V0KDAuNTUsIGEsIDAuMzUpO1xuICAgIGdyb3VwLmFkZChzaGFyZCk7XG4gIH1cblxuICAvLyAzIEZyYWN0dXJlIFN0YWJpbGl6ZXIgUmVsYXlzXG4gIGNvbnN0IHJlbGF5RGVmcyA9IFtcbiAgICB7IGlkOiAxLCBuYW1lOiAnV0VTVCBPVkVSUEFTUyBSRUxBWScsIHBvczogbmV3IFRIUkVFLlZlY3RvcjMoLTM2LCAwLCAtMjApIH0sXG4gICAgeyBpZDogMiwgbmFtZTogJ05PUlRIIENSQVRFUiBSRUxBWScsIHBvczogbmV3IFRIUkVFLlZlY3RvcjMoMCwgMCwgLTQyKSB9LFxuICAgIHsgaWQ6IDMsIG5hbWU6ICdFQVNUIFBMQVpBIFJFTEFZJywgcG9zOiBuZXcgVEhSRUUuVmVjdG9yMygzNiwgMCwgLTE4KSB9LFxuICBdO1xuXG4gIGZvciAoY29uc3QgZGVmIG9mIHJlbGF5RGVmcykge1xuICAgIGNvbnN0IHJHcm91cCA9IGNsb25lTW9kZWwoYXNzZXRzLm1vZGVscy5yZWxheSk7XG4gICAgckdyb3VwLnBvc2l0aW9uLmNvcHkoZGVmLnBvcyk7XG4gICAgZ3JvdXAuYWRkKHJHcm91cCk7XG4gICAgb2JzdGFjbGVzLnB1c2goeyB4OiBkZWYucG9zLngsIHo6IGRlZi5wb3MueiwgcmFkaXVzOiAxLjU1LCBoZWlnaHQ6IDQuMCB9KTtcblxuICAgIGNvbnN0IGJlYW1NYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4ZmY4YTJiLFxuICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICBvcGFjaXR5OiAwLjI0LFxuICAgICAgZGVwdGhXcml0ZTogZmFsc2UsXG4gICAgICBzaWRlOiBUSFJFRS5Eb3VibGVTaWRlLFxuICAgIH0pO1xuICAgIGNvbnN0IGJlYW0gPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjQyLCAwLjk1LCAzMiwgMTIsIDEsIHRydWUpLCBiZWFtTWF0KTtcbiAgICBiZWFtLnBvc2l0aW9uLnNldChkZWYucG9zLngsIDE2LCBkZWYucG9zLnopO1xuICAgIGdyb3VwLmFkZChiZWFtKTtcblxuICAgIHJlbGF5cy5wdXNoKHtcbiAgICAgIGlkOiBkZWYuaWQsXG4gICAgICBuYW1lOiBkZWYubmFtZSxcbiAgICAgIHBvczogZGVmLnBvcyxcbiAgICAgIGdyb3VwOiByR3JvdXAsXG4gICAgICBiZWFtLFxuICAgICAgcmluZ091dGVyOiByR3JvdXAuZ2V0T2JqZWN0QnlOYW1lKCdSaW5nT3V0ZXInKSA/PyBudWxsLFxuICAgICAgcmluZ0lubmVyOiByR3JvdXAuZ2V0T2JqZWN0QnlOYW1lKCdSaW5nSW5uZXInKSA/PyBudWxsLFxuICAgICAgY29yZTogckdyb3VwLmdldE9iamVjdEJ5TmFtZSgnQ29yZUNyeXN0YWwnKSA/PyBudWxsLFxuICAgICAgcHJvZ3Jlc3M6IDAsXG4gICAgICBzdGFiaWxpemVkOiBmYWxzZSxcbiAgICB9KTtcbiAgfVxuXG4gIC8vIDIgQmlvLVB1cmlmaWVyIEhlYWxpbmcgLyBDbGVhbnNlIFBhZHNcbiAgY29uc3QgcHVyaWZpZXJzID0gW25ldyBUSFJFRS5WZWN0b3IzKC0xOCwgMCwgMjIpLCBuZXcgVEhSRUUuVmVjdG9yMygyMCwgMCwgMjApXTtcbiAgY29uc3QgcGFkQmFzZU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweDFhMjYzNCwgbWV0YWxuZXNzOiAwLjcsIHJvdWdobmVzczogMC4zNSB9KTtcbiAgY29uc3QgcGFkR2xvd01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4MjZlODk2LFxuICAgIGVtaXNzaXZlOiAweDMyZjU5YixcbiAgICBlbWlzc2l2ZUludGVuc2l0eTogMS42LFxuICAgIHJvdWdobmVzczogMC4yLFxuICB9KTtcbiAgZm9yIChjb25zdCBwIG9mIHB1cmlmaWVycykge1xuICAgIGNvbnN0IHBhZCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDIuMywgMi42LCAwLjIyLCAyMCksIHBhZEJhc2VNYXQpO1xuICAgIHBhZC5wb3NpdGlvbi5zZXQocC54LCAwLjExLCBwLnopO1xuICAgIHBhZC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICBncm91cC5hZGQocGFkKTtcbiAgICBjb25zdCByaW5nID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLlJpbmdHZW9tZXRyeSgxLjc1LCAyLjE1LCAyNCksIHBhZEdsb3dNYXQpO1xuICAgIHJpbmcucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICByaW5nLnBvc2l0aW9uLnNldChwLngsIDAuMjQsIHAueik7XG4gICAgZ3JvdXAuYWRkKHJpbmcpO1xuICB9XG5cbiAgLy8gUGh5c2ljcy1JbnRlcmFjdGl2ZSBEZWJyaXMgQmxvY2tzICgxOCBibG9ja3MpXG4gIGNvbnN0IGRlYnJpc01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4NDU0YTU0LFxuICAgIGVtaXNzaXZlOiAweDM4MTkwYyxcbiAgICBlbWlzc2l2ZUludGVuc2l0eTogMC4zNSxcbiAgICByb3VnaG5lc3M6IDAuNzIsXG4gICAgbWV0YWxuZXNzOiAwLjI4LFxuICB9KTtcbiAgY29uc3QgZGVicmlzR2VvID0gbmV3IFRIUkVFLkRvZGVjYWhlZHJvbkdlb21ldHJ5KDAuODUsIDApO1xuICBmb3IgKGxldCBpID0gMDsgaSA8IDE4OyBpKyspIHtcbiAgICBjb25zdCBhID0gKGkgLyAxOCkgKiBNYXRoLlBJICogMjtcbiAgICBjb25zdCBkaXN0ID0gMTQgKyAoaSAlIDMpICogMTE7XG4gICAgY29uc3QgZHggPSBNYXRoLmNvcyhhKSAqIGRpc3Q7XG4gICAgY29uc3QgZHogPSBNYXRoLnNpbihhKSAqIGRpc3QgLSA0O1xuICAgIGNvbnN0IG1lc2ggPSBuZXcgVEhSRUUuTWVzaChkZWJyaXNHZW8sIGRlYnJpc01hdCk7XG4gICAgbWVzaC5wb3NpdGlvbi5zZXQoZHgsIDAuOCwgZHopO1xuICAgIG1lc2guc2NhbGUuc2V0KDAuOSArIChpICUgMykgKiAwLjIyLCAwLjggKyAoaSAlIDIpICogMC4zLCAwLjk1KTtcbiAgICBtZXNoLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIG1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgZ3JvdXAuYWRkKG1lc2gpO1xuICAgIGRlYnJpcy5wdXNoKHtcbiAgICAgIGlkOiAxMDAgKyBpLFxuICAgICAgbWVzaCxcbiAgICAgIHZlbDogbmV3IFRIUkVFLlZlY3RvcjMoKSxcbiAgICAgIHJvdFZlbDogbmV3IFRIUkVFLlZlY3RvcjMoKSxcbiAgICAgIHJhZGl1czogMC45LFxuICAgICAgbWFzczogMS4yLFxuICAgICAgbGlmdGVkVGltZXI6IDAsXG4gICAgICB0aHJvd25CeVBsYXllcjogZmFsc2UsXG4gICAgfSk7XG4gIH1cblxuICAvLyBTaGFyZWQgTWV0ZW9yICYgU2hvY2t3YXZlIEdlb21ldHJpZXMvTWF0ZXJpYWxzXG4gIGNvbnN0IG1ldGVvckdlbyA9IG5ldyBUSFJFRS5Eb2RlY2FoZWRyb25HZW9tZXRyeSgxLjY1LCAxKTtcbiAgY29uc3QgbWV0ZW9yTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICBjb2xvcjogMHgzYTE4MTIsXG4gICAgZW1pc3NpdmU6IDB4ZmY1YTE4LFxuICAgIGVtaXNzaXZlSW50ZW5zaXR5OiAyLjYsXG4gICAgcm91Z2huZXNzOiAwLjUsXG4gIH0pO1xuICBjb25zdCB3YXJuT3V0ZXJHZW8gPSBuZXcgVEhSRUUuUmluZ0dlb21ldHJ5KDAuOTIsIDEuMCwgMzIpO1xuICBjb25zdCB3YXJuSW5uZXJHZW8gPSBuZXcgVEhSRUUuQ2lyY2xlR2VvbWV0cnkoMS4wLCAyOCk7XG4gIGNvbnN0IHdhcm5PdXRlck1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4ZmYzYjI0LFxuICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgIG9wYWNpdHk6IDAuODUsXG4gICAgc2lkZTogVEhSRUUuRG91YmxlU2lkZSxcbiAgICBkZXB0aFdyaXRlOiBmYWxzZSxcbiAgfSk7XG4gIGNvbnN0IHdhcm5Jbm5lck1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgY29sb3I6IDB4ZmY3YjI0LFxuICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgIG9wYWNpdHk6IDAuMjYsXG4gICAgc2lkZTogVEhSRUUuRG91YmxlU2lkZSxcbiAgICBkZXB0aFdyaXRlOiBmYWxzZSxcbiAgfSk7XG5cbiAgY29uc3Qgc2hvY2tHZW8gPSBuZXcgVEhSRUUuUmluZ0dlb21ldHJ5KDAuNzUsIDEuMCwgMzIpO1xuXG4gIGZ1bmN0aW9uIHNwYXduU2hvY2t3YXZlKHBvczogVEhSRUUuVmVjdG9yMywgY29sb3I6IG51bWJlciwgbWF4UmFkaXVzOiBudW1iZXIsIGR1cmF0aW9uID0gMC41NSk6IHZvaWQge1xuICAgIGNvbnN0IG1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgICBjb2xvcixcbiAgICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgICAgb3BhY2l0eTogMC44NSxcbiAgICAgIHNpZGU6IFRIUkVFLkRvdWJsZVNpZGUsXG4gICAgICBkZXB0aFdyaXRlOiBmYWxzZSxcbiAgICB9KTtcbiAgICBjb25zdCBtZXNoID0gbmV3IFRIUkVFLk1lc2goc2hvY2tHZW8sIG1hdCk7XG4gICAgbWVzaC5yb3RhdGlvbi54ID0gLU1hdGguUEkgLyAyO1xuICAgIG1lc2gucG9zaXRpb24uc2V0KHBvcy54LCBNYXRoLm1heCgwLjA4LCBwb3MueSArIDAuMDgpLCBwb3Mueik7XG4gICAgbWVzaC5zY2FsZS5zZXQoMC41LCAwLjUsIDEpO1xuICAgIGdyb3VwLmFkZChtZXNoKTtcbiAgICBzaG9ja3dhdmVzLnB1c2goeyBtZXNoLCB0aW1lcjogMCwgZHVyYXRpb24sIG1heFNjYWxlOiBtYXhSYWRpdXMgfSk7XG4gIH1cblxuICBmdW5jdGlvbiBzcGF3bk1ldGVvcih0YXJnZXQ6IFRIUkVFLlZlY3RvcjMsIHJhZGl1cyA9IDUuNSk6IHZvaWQge1xuICAgIGNvbnN0IHRQb3MgPSB0YXJnZXQuY2xvbmUoKTtcbiAgICB0UG9zLnkgPSAwO1xuICAgIGNvbnN0IHN0YXJ0UG9zID0gbmV3IFRIUkVFLlZlY3RvcjModFBvcy54ICsgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMTgsIDQ4LCB0UG9zLnogLSAxNik7XG4gICAgY29uc3QgbWVzaCA9IG5ldyBUSFJFRS5NZXNoKG1ldGVvckdlbywgbWV0ZW9yTWF0KTtcbiAgICBtZXNoLnBvc2l0aW9uLmNvcHkoc3RhcnRQb3MpO1xuICAgIGdyb3VwLmFkZChtZXNoKTtcblxuICAgIGNvbnN0IHJpbmdNZXNoID0gbmV3IFRIUkVFLk1lc2god2Fybk91dGVyR2VvLCB3YXJuT3V0ZXJNYXQpO1xuICAgIHJpbmdNZXNoLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgcmluZ01lc2gucG9zaXRpb24uc2V0KHRQb3MueCwgMC4wNywgdFBvcy56KTtcbiAgICByaW5nTWVzaC5zY2FsZS5zZXQocmFkaXVzLCByYWRpdXMsIDEpO1xuICAgIGdyb3VwLmFkZChyaW5nTWVzaCk7XG5cbiAgICBjb25zdCBpbm5lclJpbmdNZXNoID0gbmV3IFRIUkVFLk1lc2god2FybklubmVyR2VvLCB3YXJuSW5uZXJNYXQpO1xuICAgIGlubmVyUmluZ01lc2gucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICBpbm5lclJpbmdNZXNoLnBvc2l0aW9uLnNldCh0UG9zLngsIDAuMDYsIHRQb3Mueik7XG4gICAgaW5uZXJSaW5nTWVzaC5zY2FsZS5zZXQoMC4xLCAwLjEsIDEpO1xuICAgIGdyb3VwLmFkZChpbm5lclJpbmdNZXNoKTtcblxuICAgIG1ldGVvcnMucHVzaCh7XG4gICAgICB0YXJnZXRQb3M6IHRQb3MsXG4gICAgICBtZXNoLFxuICAgICAgcmluZ01lc2gsXG4gICAgICBpbm5lclJpbmdNZXNoLFxuICAgICAgc3RhcnRQb3MsXG4gICAgICB0aW1lcjogMCxcbiAgICAgIGR1cmF0aW9uOiAyLjE1LFxuICAgICAgcmFkaXVzLFxuICAgICAgaW1wYWN0ZWQ6IGZhbHNlLFxuICAgIH0pO1xuICB9XG5cbiAgcmV0dXJuIHtcbiAgICBncm91cCxcbiAgICBvYnN0YWNsZXMsXG4gICAgZGVicmlzLFxuICAgIHJlbGF5cyxcbiAgICBwdXJpZmllcnMsXG4gICAgbWV0ZW9ycyxcbiAgICBzaG9ja3dhdmVzLFxuICAgIGFyZW5hSGFsZlNpemUsXG4gICAgY3JhdGVyQ2VudGVyLFxuICAgIHNwYXduTWV0ZW9yLFxuICAgIHNwYXduU2hvY2t3YXZlLFxuICAgIHVwZGF0ZShkdCwgZWxhcHNlZCwgdGltZVNsb3dQb3MsIG9uTWV0ZW9ySW1wYWN0KSB7XG4gICAgICAvLyBBbmltYXRlIFJlbGF5c1xuICAgICAgZm9yIChjb25zdCByIG9mIHJlbGF5cykge1xuICAgICAgICBjb25zdCBzcGVlZCA9IHIuc3RhYmlsaXplZCA/IDIuNCA6IDAuNzUgKyByLnByb2dyZXNzICogMS40O1xuICAgICAgICBpZiAoci5yaW5nT3V0ZXIpIHIucmluZ091dGVyLnJvdGF0aW9uLnogKz0gZHQgKiBzcGVlZDtcbiAgICAgICAgaWYgKHIucmluZ0lubmVyKSByLnJpbmdJbm5lci5yb3RhdGlvbi54IC09IGR0ICogc3BlZWQgKiAxLjM7XG4gICAgICAgIGlmIChyLmNvcmUpIHIuY29yZS5yb3RhdGlvbi55ICs9IGR0ICogc3BlZWQ7XG4gICAgICAgIGNvbnN0IGJtID0gci5iZWFtLm1hdGVyaWFsIGFzIFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsO1xuICAgICAgICBpZiAoci5zdGFiaWxpemVkKSB7XG4gICAgICAgICAgYm0uY29sb3Iuc2V0SGV4KDB4MzJmNTliKTtcbiAgICAgICAgICBibS5vcGFjaXR5ID0gMC4yMiArIE1hdGguc2luKGVsYXBzZWQgKiAzKSAqIDAuMDU7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgYm0uY29sb3Iuc2V0SGV4KHIucHJvZ3Jlc3MgPiAwID8gMHgyZGUyZmYgOiAweGZmOGEyYik7XG4gICAgICAgICAgYm0ub3BhY2l0eSA9IDAuMiArIHIucHJvZ3Jlc3MgKiAwLjIyICsgTWF0aC5zaW4oZWxhcHNlZCAqIDQpICogMC4wNDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBQdWxzZSBjZW50cmFsIG1hZ21hXG4gICAgICBtYWdtYU1hdC5lbWlzc2l2ZUludGVuc2l0eSA9IDEuNjUgKyBNYXRoLnNpbihlbGFwc2VkICogMi42KSAqIDAuMzU7XG5cbiAgICAgIC8vIFVwZGF0ZSBhY3RpdmUgbWV0ZW9yc1xuICAgICAgZm9yIChsZXQgaSA9IG1ldGVvcnMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgY29uc3QgbSA9IG1ldGVvcnNbaV07XG4gICAgICAgIGxldCB0aW1lU2NhbGUgPSAxLjA7XG4gICAgICAgIGlmICh0aW1lU2xvd1BvcyAmJiBtLnRhcmdldFBvcy5kaXN0YW5jZVRvKHRpbWVTbG93UG9zKSA8IDE2KSB7XG4gICAgICAgICAgdGltZVNjYWxlID0gMC4yNTtcbiAgICAgICAgfVxuICAgICAgICBtLnRpbWVyICs9IGR0ICogdGltZVNjYWxlO1xuICAgICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgbS50aW1lciAvIG0uZHVyYXRpb24pO1xuICAgICAgICBtLm1lc2gucG9zaXRpb24ubGVycFZlY3RvcnMobS5zdGFydFBvcywgbS50YXJnZXRQb3MsIHQgKiB0KTtcbiAgICAgICAgbS5tZXNoLnJvdGF0aW9uLnggKz0gZHQgKiA0LjI7XG4gICAgICAgIG0ubWVzaC5yb3RhdGlvbi56ICs9IGR0ICogMy4xO1xuICAgICAgICBjb25zdCBpbm5lclNjYWxlID0gTWF0aC5tYXgoMC4xLCB0ICogbS5yYWRpdXMpO1xuICAgICAgICBtLmlubmVyUmluZ01lc2guc2NhbGUuc2V0KGlubmVyU2NhbGUsIGlubmVyU2NhbGUsIDEpO1xuXG4gICAgICAgIGlmICh0ID49IDEgJiYgIW0uaW1wYWN0ZWQpIHtcbiAgICAgICAgICBtLmltcGFjdGVkID0gdHJ1ZTtcbiAgICAgICAgICBncm91cC5yZW1vdmUobS5tZXNoKTtcbiAgICAgICAgICBncm91cC5yZW1vdmUobS5yaW5nTWVzaCk7XG4gICAgICAgICAgZ3JvdXAucmVtb3ZlKG0uaW5uZXJSaW5nTWVzaCk7XG4gICAgICAgICAgbWV0ZW9ycy5zcGxpY2UoaSwgMSk7XG4gICAgICAgICAgc3Bhd25TaG9ja3dhdmUobS50YXJnZXRQb3MsIDB4ZmY1YTE4LCBtLnJhZGl1cyAqIDEuMzUsIDAuNTUpO1xuICAgICAgICAgIG9uTWV0ZW9ySW1wYWN0KG0udGFyZ2V0UG9zLCBtLnJhZGl1cyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gVXBkYXRlIHNob2Nrd2F2ZSByaW5nc1xuICAgICAgZm9yIChsZXQgaSA9IHNob2Nrd2F2ZXMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgY29uc3Qgc3cgPSBzaG9ja3dhdmVzW2ldO1xuICAgICAgICBzdy50aW1lciArPSBkdDtcbiAgICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIHN3LnRpbWVyIC8gc3cuZHVyYXRpb24pO1xuICAgICAgICBjb25zdCBzID0gMC41ICsgKHN3Lm1heFNjYWxlIC0gMC41KSAqICgxIC0gTWF0aC5wb3coMSAtIHQsIDIpKTtcbiAgICAgICAgc3cubWVzaC5zY2FsZS5zZXQocywgcywgMSk7XG4gICAgICAgIChzdy5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKS5vcGFjaXR5ID0gKDEgLSB0KSAqIDAuODU7XG4gICAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgICBncm91cC5yZW1vdmUoc3cubWVzaCk7XG4gICAgICAgICAgKHN3Lm1lc2gubWF0ZXJpYWwgYXMgVEhSRUUuTWF0ZXJpYWwpLmRpc3Bvc2UoKTtcbiAgICAgICAgICBzaG9ja3dhdmVzLnNwbGljZShpLCAxKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0sXG4gIH07XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgY2xvbmVNb2RlbCwgdHlwZSBMb2FkZWRBc3NldHMgfSBmcm9tICcuLi9jb3JlL2Fzc2V0cy5qcyc7XG5pbXBvcnQgdHlwZSB7IEFyY2hpdGVjdEJsb2NrLCBFdm9sdXRpb25QYXRoLCBJbmZlY3Rpb25TdGFnZSB9IGZyb20gJy4uL3R5cGVzLmpzJztcbmltcG9ydCB0eXBlIHsgT2JzdGFjbGVDeWxpbmRlciB9IGZyb20gJy4uL3dvcmxkL2hhdmVuV29ybGQuanMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIEhpc3RvcnlTYW1wbGUge1xuICB0aW1lOiBudW1iZXI7XG4gIHBvczogVEhSRUUuVmVjdG9yMztcbiAgaHA6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIFBsYXllckNvbnRyb2xsZXIge1xuICBwdWJsaWMgcmVhZG9ubHkgZ3JvdXA6IFRIUkVFLkdyb3VwO1xuICBwdWJsaWMgcmVhZG9ubHkgbW9kZWw6IFRIUkVFLkdyb3VwO1xuICBwdWJsaWMgcmVhZG9ubHkgcG9zID0gbmV3IFRIUkVFLlZlY3RvcjMoMCwgMCwgMjIpO1xuICBwdWJsaWMgcmVhZG9ubHkgdmVsID0gbmV3IFRIUkVFLlZlY3RvcjMoKTtcblxuICAvLyBDYW1lcmEgb3JiaXQgYW5nbGVzXG4gIHB1YmxpYyBjYW1ZYXcgPSAwOyAvLyAwIGxvb2tzIHRvd2FyZCAtWlxuICBwdWJsaWMgY2FtUGl0Y2ggPSAwLjI0O1xuICBwdWJsaWMgZmFjaW5nWWF3ID0gTWF0aC5QSTsgLy8gbW9kZWwgZmFjZXMgLVogaW5pdGlhbGx5XG5cbiAgLy8gVml0YWxzXG4gIHB1YmxpYyBocCA9IDEwMDtcbiAgcHVibGljIG1heEhwID0gMTAwO1xuICBwdWJsaWMgc3RhbWluYSA9IDEwMDtcbiAgcHVibGljIGVuZXJneSA9IDEwMDtcbiAgcHVibGljIGluZmVjdGlvbiA9IDA7IC8vIDAuLjEwMFxuICBwdWJsaWMgc2hpZWxkSHAgPSAwO1xuICBwdWJsaWMgc2hpZWxkVGltZXIgPSAwO1xuICBwdWJsaWMgc3VyZ2VUaW1lciA9IDA7XG4gIHB1YmxpYyBpbnZ1bG5UaW1lciA9IDA7XG4gIHB1YmxpYyBncm91bmRlZCA9IHRydWU7XG5cbiAgLy8gQ29tYmF0IHN0YXRlXG4gIHB1YmxpYyBhdHRhY2tUaW1lciA9IDA7XG4gIHB1YmxpYyBhdHRhY2tDb29sZG93biA9IDA7XG4gIHB1YmxpYyBjb21ib1N0ZXAgPSAwO1xuICBwcml2YXRlIHdhbGtDeWNsZSA9IDA7XG5cbiAgLy8gVGltZSBFY2hvIGhpc3RvcnkgcmluZ1xuICBwdWJsaWMgaGlzdG9yeTogSGlzdG9yeVNhbXBsZVtdID0gW107XG4gIHByaXZhdGUgaGlzdG9yeUFjY3VtID0gMDtcblxuICAvLyBBcnRpY3VsYXRlZCBwaXZvdHNcbiAgcHJpdmF0ZSBhcm1MOiBUSFJFRS5PYmplY3QzRCB8IG51bGw7XG4gIHByaXZhdGUgYXJtUjogVEhSRUUuT2JqZWN0M0QgfCBudWxsO1xuICBwcml2YXRlIGxlZ0w6IFRIUkVFLk9iamVjdDNEIHwgbnVsbDtcbiAgcHJpdmF0ZSBsZWdSOiBUSFJFRS5PYmplY3QzRCB8IG51bGw7XG4gIHByaXZhdGUgdG9yc286IFRIUkVFLk9iamVjdDNEIHwgbnVsbDtcbiAgcHJpdmF0ZSBzaGllbGRNZXNoOiBUSFJFRS5NZXNoO1xuICBwcml2YXRlIHN5bUF1cmFNZXNoOiBUSFJFRS5NZXNoO1xuICBwcml2YXRlIHNsYXNoTWVzaDogVEhSRUUuTWVzaDtcblxuICBjb25zdHJ1Y3Rvcihhc3NldHM6IExvYWRlZEFzc2V0cykge1xuICAgIHRoaXMuZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICB0aGlzLm1vZGVsID0gY2xvbmVNb2RlbChhc3NldHMubW9kZWxzLnBsYXllcik7XG4gICAgdGhpcy5ncm91cC5hZGQodGhpcy5tb2RlbCk7XG5cbiAgICAvLyBHcm91bmRlZCBjb250YWN0IHNoYWRvdyBkZWNhbFxuICAgIGNvbnN0IHNoYWRvd0dlbyA9IG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KDEuMzUsIDEuMzUpO1xuICAgIHNoYWRvd0dlby5yb3RhdGVYKC1NYXRoLlBJIC8gMik7XG4gICAgY29uc3Qgc2hhZG93ID0gbmV3IFRIUkVFLk1lc2goc2hhZG93R2VvLCBhc3NldHMuY29udGFjdFNoYWRvd01hdCk7XG4gICAgc2hhZG93LnBvc2l0aW9uLnkgPSAwLjAzO1xuICAgIHRoaXMuZ3JvdXAuYWRkKHNoYWRvdyk7XG5cbiAgICB0aGlzLmFybUwgPSB0aGlzLm1vZGVsLmdldE9iamVjdEJ5TmFtZSgnQXJtTCcpID8/IG51bGw7XG4gICAgdGhpcy5hcm1SID0gdGhpcy5tb2RlbC5nZXRPYmplY3RCeU5hbWUoJ0FybVInKSA/PyBudWxsO1xuICAgIHRoaXMubGVnTCA9IHRoaXMubW9kZWwuZ2V0T2JqZWN0QnlOYW1lKCdMZWdMJykgPz8gbnVsbDtcbiAgICB0aGlzLmxlZ1IgPSB0aGlzLm1vZGVsLmdldE9iamVjdEJ5TmFtZSgnTGVnUicpID8/IG51bGw7XG4gICAgdGhpcy50b3JzbyA9IHRoaXMubW9kZWwuZ2V0T2JqZWN0QnlOYW1lKCdUb3JzbycpID8/IG51bGw7XG5cbiAgICAvLyBFbmVyZ3kgU2hpZWxkIHNwaGVyZSBWRlhcbiAgICBjb25zdCBzaGllbGRNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4MzJmNTliLFxuICAgICAgZW1pc3NpdmU6IDB4MmRlMmZmLFxuICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDEuMixcbiAgICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgICAgb3BhY2l0eTogMC4yOCxcbiAgICAgIHdpcmVmcmFtZTogZmFsc2UsXG4gICAgICBkZXB0aFdyaXRlOiBmYWxzZSxcbiAgICAgIHNpZGU6IFRIUkVFLkRvdWJsZVNpZGUsXG4gICAgfSk7XG4gICAgdGhpcy5zaGllbGRNZXNoID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLkljb3NhaGVkcm9uR2VvbWV0cnkoMS40NSwgMSksIHNoaWVsZE1hdCk7XG4gICAgdGhpcy5zaGllbGRNZXNoLnBvc2l0aW9uLnkgPSAxLjA1O1xuICAgIHRoaXMuc2hpZWxkTWVzaC52aXNpYmxlID0gZmFsc2U7XG4gICAgdGhpcy5ncm91cC5hZGQodGhpcy5zaGllbGRNZXNoKTtcblxuICAgIC8vIFN5bWJpb3RlIFN0YWdlIDQgVHJhbnNmb3JtYXRpb24gQXVyYVxuICAgIGNvbnN0IGF1cmFNYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4ZmYxZTU2LFxuICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICBvcGFjaXR5OiAwLjIyLFxuICAgICAgd2lyZWZyYW1lOiB0cnVlLFxuICAgICAgZGVwdGhXcml0ZTogZmFsc2UsXG4gICAgfSk7XG4gICAgdGhpcy5zeW1BdXJhTWVzaCA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5JY29zYWhlZHJvbkdlb21ldHJ5KDEuMiwgMSksIGF1cmFNYXQpO1xuICAgIHRoaXMuc3ltQXVyYU1lc2gucG9zaXRpb24ueSA9IDEuMDU7XG4gICAgdGhpcy5zeW1BdXJhTWVzaC52aXNpYmxlID0gZmFsc2U7XG4gICAgdGhpcy5ncm91cC5hZGQodGhpcy5zeW1BdXJhTWVzaCk7XG5cbiAgICAvLyBQcmltYXJ5IGF0dGFjayBhcmMgc2xhc2ggdmlzdWFsXG4gICAgY29uc3Qgc2xhc2hNYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4MmRlMmZmLFxuICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICBvcGFjaXR5OiAwLjg1LFxuICAgICAgc2lkZTogVEhSRUUuRG91YmxlU2lkZSxcbiAgICAgIGRlcHRoV3JpdGU6IGZhbHNlLFxuICAgIH0pO1xuICAgIHRoaXMuc2xhc2hNZXNoID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuUmluZ0dlb21ldHJ5KDEuMSwgMi4zNSwgMjAsIDEsIC1NYXRoLlBJICogMC40NSwgTWF0aC5QSSAqIDAuOSksXG4gICAgICBzbGFzaE1hdFxuICAgICk7XG4gICAgdGhpcy5zbGFzaE1lc2gucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICB0aGlzLnNsYXNoTWVzaC5wb3NpdGlvbi5zZXQoMCwgMS4xMiwgMCk7XG4gICAgdGhpcy5zbGFzaE1lc2gudmlzaWJsZSA9IGZhbHNlO1xuICAgIHRoaXMuZ3JvdXAuYWRkKHRoaXMuc2xhc2hNZXNoKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRJbmZlY3Rpb25TdGFnZSgpOiBJbmZlY3Rpb25TdGFnZSB7XG4gICAgaWYgKHRoaXMuaW5mZWN0aW9uID49IDkwKSByZXR1cm4gNDtcbiAgICBpZiAodGhpcy5pbmZlY3Rpb24gPj0gNTUpIHJldHVybiAzO1xuICAgIGlmICh0aGlzLmluZmVjdGlvbiA+PSAyNSkgcmV0dXJuIDI7XG4gICAgaWYgKHRoaXMuaW5mZWN0aW9uID4gMSkgcmV0dXJuIDE7XG4gICAgcmV0dXJuIDA7XG4gIH1cblxuICBwdWJsaWMgYXBwbHlQYXRoU3RhdHMocGF0aDogRXZvbHV0aW9uUGF0aCk6IHZvaWQge1xuICAgIHRoaXMubWF4SHAgPSBwYXRoID09PSAnaHVtYW4nID8gMTI1IDogMTAwO1xuICAgIHRoaXMuaHAgPSBNYXRoLm1pbih0aGlzLmhwLCB0aGlzLm1heEhwKTtcbiAgfVxuXG4gIHB1YmxpYyByZXNldEZvcldvcmxkKHNwYXduOiBUSFJFRS5WZWN0b3IzLCBwYXRoOiBFdm9sdXRpb25QYXRoLCBmdWxsSGVhbCA9IHRydWUpOiB2b2lkIHtcbiAgICB0aGlzLmFwcGx5UGF0aFN0YXRzKHBhdGgpO1xuICAgIHRoaXMucG9zLmNvcHkoc3Bhd24pO1xuICAgIHRoaXMudmVsLnNldCgwLCAwLCAwKTtcbiAgICB0aGlzLmNhbVlhdyA9IDA7XG4gICAgdGhpcy5jYW1QaXRjaCA9IDAuMjQ7XG4gICAgdGhpcy5mYWNpbmdZYXcgPSBNYXRoLlBJO1xuICAgIHRoaXMuZ3JvdW5kZWQgPSB0cnVlO1xuICAgIHRoaXMuc2hpZWxkSHAgPSAwO1xuICAgIHRoaXMuc2hpZWxkVGltZXIgPSAwO1xuICAgIHRoaXMuc3VyZ2VUaW1lciA9IDA7XG4gICAgdGhpcy5pbnZ1bG5UaW1lciA9IDAuNTtcbiAgICB0aGlzLmhpc3RvcnkgPSBbXTtcbiAgICBpZiAoZnVsbEhlYWwpIHtcbiAgICAgIHRoaXMuaHAgPSB0aGlzLm1heEhwO1xuICAgICAgdGhpcy5zdGFtaW5hID0gMTAwO1xuICAgICAgdGhpcy5lbmVyZ3kgPSAxMDA7XG4gICAgICB0aGlzLmluZmVjdGlvbiA9IDA7XG4gICAgfVxuICAgIHRoaXMuc3luY1RyYW5zZm9ybSgpO1xuICB9XG5cbiAgcHVibGljIGdldEZvcndhcmREaXJlY3Rpb24oKTogVEhSRUUuVmVjdG9yMyB7XG4gICAgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKC1NYXRoLnNpbih0aGlzLmNhbVlhdyksIDAsIC1NYXRoLmNvcyh0aGlzLmNhbVlhdykpLm5vcm1hbGl6ZSgpO1xuICB9XG5cbiAgcHVibGljIGdldERhbWFnZU11bHRpcGxpZXIocGF0aDogRXZvbHV0aW9uUGF0aCk6IG51bWJlciB7XG4gICAgbGV0IG11bHQgPSAxLjA7XG4gICAgaWYgKHBhdGggPT09ICdzeW1iaW90ZScpIG11bHQgKz0gMC4yNTtcbiAgICBpZiAodGhpcy5zdXJnZVRpbWVyID4gMCkgbXVsdCArPSAwLjg7XG4gICAgY29uc3Qgc3RhZ2UgPSB0aGlzLmdldEluZmVjdGlvblN0YWdlKCk7XG4gICAgaWYgKHN0YWdlID09PSAyKSBtdWx0ICs9IDAuMTI7XG4gICAgZWxzZSBpZiAoc3RhZ2UgPT09IDMpIG11bHQgKz0gMC4zNTtcbiAgICBlbHNlIGlmIChzdGFnZSA9PT0gNCkgbXVsdCArPSAwLjY1O1xuICAgIHJldHVybiBtdWx0O1xuICB9XG5cbiAgcHVibGljIHRha2VEYW1hZ2UoYW1vdW50OiBudW1iZXIsIGluZmVjdGlvbkdhaW46IG51bWJlciwgcGF0aDogRXZvbHV0aW9uUGF0aCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLmludnVsblRpbWVyID4gMCkgcmV0dXJuIGZhbHNlO1xuICAgIGxldCByZW1haW5pbmcgPSBhbW91bnQ7XG5cbiAgICBpZiAodGhpcy5zaGllbGRIcCA+IDAgJiYgdGhpcy5zaGllbGRUaW1lciA+IDApIHtcbiAgICAgIGNvbnN0IGFic29yYmVkID0gTWF0aC5taW4odGhpcy5zaGllbGRIcCwgcmVtYWluaW5nKTtcbiAgICAgIHRoaXMuc2hpZWxkSHAgLT0gYWJzb3JiZWQ7XG4gICAgICByZW1haW5pbmcgLT0gYWJzb3JiZWQ7XG4gICAgICBpZiAodGhpcy5zaGllbGRIcCA8PSAwKSB0aGlzLnNoaWVsZFRpbWVyID0gMDtcbiAgICAgIGlmIChyZW1haW5pbmcgPD0gMCkgcmV0dXJuIGZhbHNlO1xuICAgIH0gZWxzZSBpZiAoaW5mZWN0aW9uR2FpbiA+IDApIHtcbiAgICAgIGNvbnN0IHJlc2lzdCA9IHBhdGggPT09ICdodW1hbicgPyAwLjY1IDogMS4wO1xuICAgICAgdGhpcy5pbmZlY3Rpb24gPSBNYXRoLm1pbigxMDAsIHRoaXMuaW5mZWN0aW9uICsgaW5mZWN0aW9uR2FpbiAqIHJlc2lzdCk7XG4gICAgfVxuXG4gICAgdGhpcy5ocCA9IE1hdGgubWF4KDAsIHRoaXMuaHAgLSByZW1haW5pbmcpO1xuICAgIHRoaXMuaW52dWxuVGltZXIgPSAwLjMyO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHVibGljIHRyaWdnZXJQcmltYXJ5QXR0YWNrKCk6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLmF0dGFja0Nvb2xkb3duID4gMCkgcmV0dXJuIGZhbHNlO1xuICAgIHRoaXMuY29tYm9TdGVwID0gKHRoaXMuY29tYm9TdGVwICsgMSkgJSAzO1xuICAgIHRoaXMuYXR0YWNrVGltZXIgPSAwLjI0O1xuICAgIHRoaXMuYXR0YWNrQ29vbGRvd24gPSB0aGlzLnN1cmdlVGltZXIgPiAwID8gMC4yNCA6IDAuMzQ7XG4gICAgdGhpcy5zbGFzaE1lc2gudmlzaWJsZSA9IHRydWU7XG4gICAgY29uc3Qgc3RhZ2UgPSB0aGlzLmdldEluZmVjdGlvblN0YWdlKCk7XG4gICAgKHRoaXMuc2xhc2hNZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKS5jb2xvci5zZXRIZXgoXG4gICAgICBzdGFnZSA+PSAzID8gMHhmZjJlNWIgOiB0aGlzLnN1cmdlVGltZXIgPiAwID8gMHhmZjhhMmIgOiAweDJkZTJmZlxuICAgICk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKFxuICAgIGR0OiBudW1iZXIsXG4gICAgZWxhcHNlZDogbnVtYmVyLFxuICAgIGlucHV0OiB7IG1vdmVYOiBudW1iZXI7IG1vdmVaOiBudW1iZXI7IHNwcmludDogYm9vbGVhbjsganVtcDogYm9vbGVhbiB9LFxuICAgIHBhdGg6IEV2b2x1dGlvblBhdGgsXG4gICAgb2JzdGFjbGVzOiBPYnN0YWNsZUN5bGluZGVyW10sXG4gICAgYXJjaGl0ZWN0QmxvY2tzOiBBcmNoaXRlY3RCbG9ja1tdLFxuICAgIGJvdW5kczogeyB0eXBlOiAnY2lyY2xlJzsgcmFkaXVzOiBudW1iZXIgfSB8IHsgdHlwZTogJ2JveCc7IGhhbGY6IG51bWJlciB9LFxuICAgIG9uRm9vdHN0ZXA6IChzcHJpbnRpbmc6IGJvb2xlYW4pID0+IHZvaWQsXG4gICAgb25KdW1wOiAoKSA9PiB2b2lkXG4gICk6IHZvaWQge1xuICAgIC8vIFRpbWVyc1xuICAgIGlmICh0aGlzLmludnVsblRpbWVyID4gMCkgdGhpcy5pbnZ1bG5UaW1lciA9IE1hdGgubWF4KDAsIHRoaXMuaW52dWxuVGltZXIgLSBkdCk7XG4gICAgaWYgKHRoaXMuYXR0YWNrQ29vbGRvd24gPiAwKSB0aGlzLmF0dGFja0Nvb2xkb3duID0gTWF0aC5tYXgoMCwgdGhpcy5hdHRhY2tDb29sZG93biAtIGR0KTtcbiAgICBpZiAodGhpcy5hdHRhY2tUaW1lciA+IDApIHtcbiAgICAgIHRoaXMuYXR0YWNrVGltZXIgPSBNYXRoLm1heCgwLCB0aGlzLmF0dGFja1RpbWVyIC0gZHQpO1xuICAgICAgdGhpcy5zbGFzaE1lc2gucm90YXRpb24ueiA9IHRoaXMuZmFjaW5nWWF3ICsgTWF0aC5QSSAqIDAuNSArICgwLjI0IC0gdGhpcy5hdHRhY2tUaW1lcikgKiA3LjU7XG4gICAgICBpZiAodGhpcy5hdHRhY2tUaW1lciA8PSAwKSB0aGlzLnNsYXNoTWVzaC52aXNpYmxlID0gZmFsc2U7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuc2hpZWxkVGltZXIgPiAwKSB7XG4gICAgICB0aGlzLnNoaWVsZFRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5zaGllbGRUaW1lciAtIGR0KTtcbiAgICAgIGlmICh0aGlzLnNoaWVsZFRpbWVyIDw9IDApIHRoaXMuc2hpZWxkSHAgPSAwO1xuICAgIH1cbiAgICB0aGlzLnNoaWVsZE1lc2gudmlzaWJsZSA9IHRoaXMuc2hpZWxkVGltZXIgPiAwICYmIHRoaXMuc2hpZWxkSHAgPiAwO1xuICAgIGlmICh0aGlzLnNoaWVsZE1lc2gudmlzaWJsZSkge1xuICAgICAgdGhpcy5zaGllbGRNZXNoLnJvdGF0aW9uLnkgKz0gZHQgKiAxLjQ7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuc3VyZ2VUaW1lciA+IDApIHtcbiAgICAgIHRoaXMuc3VyZ2VUaW1lciA9IE1hdGgubWF4KDAsIHRoaXMuc3VyZ2VUaW1lciAtIGR0KTtcbiAgICB9XG5cbiAgICAvLyBJbmZlY3Rpb24gc3RhZ2UgZWZmZWN0c1xuICAgIGNvbnN0IHN0YWdlID0gdGhpcy5nZXRJbmZlY3Rpb25TdGFnZSgpO1xuICAgIHRoaXMuc3ltQXVyYU1lc2gudmlzaWJsZSA9IHN0YWdlID49IDQ7XG4gICAgaWYgKHN0YWdlID49IDQpIHtcbiAgICAgIHRoaXMuc3ltQXVyYU1lc2gucm90YXRpb24ueSAtPSBkdCAqIDIuMjtcbiAgICAgIHRoaXMuc3ltQXVyYU1lc2gucm90YXRpb24ueCArPSBkdCAqIDEuMztcbiAgICB9XG4gICAgaWYgKHN0YWdlID09PSAzKSB7XG4gICAgICB0aGlzLmhwID0gTWF0aC5tYXgoMSwgdGhpcy5ocCAtIDEuMiAqIGR0KTtcbiAgICB9IGVsc2UgaWYgKHN0YWdlID09PSA0KSB7XG4gICAgICB0aGlzLmhwID0gTWF0aC5tYXgoMSwgdGhpcy5ocCAtIDIuNiAqIGR0KTtcbiAgICB9XG5cbiAgICAvLyBFbmVyZ3kgJiBTdGFtaW5hIHJlZ2VuZXJhdGlvblxuICAgIGNvbnN0IGVuZXJneVJlZ2VuID0gKHBhdGggPT09ICdmcmFjdHVyZWQnID8gMTEuNSA6IDguNSkgKiAodGhpcy5zdXJnZVRpbWVyID4gMCA/IDIuNCA6IDEuMCk7XG4gICAgdGhpcy5lbmVyZ3kgPSBNYXRoLm1pbigxMDAsIHRoaXMuZW5lcmd5ICsgZW5lcmd5UmVnZW4gKiBkdCk7XG5cbiAgICBjb25zdCBpc01vdmluZyA9IE1hdGguYWJzKGlucHV0Lm1vdmVYKSA+IDAuMDUgfHwgTWF0aC5hYnMoaW5wdXQubW92ZVopID4gMC4wNTtcbiAgICBjb25zdCBjYW5TcHJpbnQgPSBpbnB1dC5zcHJpbnQgJiYgaXNNb3ZpbmcgJiYgdGhpcy5zdGFtaW5hID4gNDtcbiAgICBpZiAoY2FuU3ByaW50KSB7XG4gICAgICB0aGlzLnN0YW1pbmEgPSBNYXRoLm1heCgwLCB0aGlzLnN0YW1pbmEgLSAyMiAqIGR0KTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3Qgc3RhbVJlZ2VuID0gdGhpcy5zdXJnZVRpbWVyID4gMCA/IDM2IDogMjA7XG4gICAgICB0aGlzLnN0YW1pbmEgPSBNYXRoLm1pbigxMDAsIHRoaXMuc3RhbWluYSArIHN0YW1SZWdlbiAqIGR0KTtcbiAgICB9XG5cbiAgICAvLyBNb3ZlbWVudCB2ZWN0b3IgcmVsYXRpdmUgdG8gY2FtZXJhIHlhd1xuICAgIGNvbnN0IGZvcndhcmQgPSBuZXcgVEhSRUUuVmVjdG9yMygtTWF0aC5zaW4odGhpcy5jYW1ZYXcpLCAwLCAtTWF0aC5jb3ModGhpcy5jYW1ZYXcpKTtcbiAgICBjb25zdCByaWdodCA9IG5ldyBUSFJFRS5WZWN0b3IzKE1hdGguY29zKHRoaXMuY2FtWWF3KSwgMCwgLU1hdGguc2luKHRoaXMuY2FtWWF3KSk7XG4gICAgY29uc3QgbW92ZURpciA9IG5ldyBUSFJFRS5WZWN0b3IzKClcbiAgICAgIC5hZGRTY2FsZWRWZWN0b3IoZm9yd2FyZCwgLWlucHV0Lm1vdmVaKVxuICAgICAgLmFkZFNjYWxlZFZlY3RvcihyaWdodCwgaW5wdXQubW92ZVgpO1xuXG4gICAgbGV0IGJhc2VTcGVlZCA9IGNhblNwcmludCA/IDEyLjIgOiA3LjY7XG4gICAgaWYgKHRoaXMuc3VyZ2VUaW1lciA+IDApIGJhc2VTcGVlZCAqPSAxLjMyO1xuICAgIGlmIChzdGFnZSA9PT0gMykgYmFzZVNwZWVkICo9IDEuMjI7XG4gICAgZWxzZSBpZiAoc3RhZ2UgPT09IDQpIGJhc2VTcGVlZCAqPSAxLjM4O1xuXG4gICAgaWYgKG1vdmVEaXIubGVuZ3RoU3EoKSA+IDAuMDAxKSB7XG4gICAgICBtb3ZlRGlyLm5vcm1hbGl6ZSgpO1xuICAgICAgdGhpcy52ZWwueCA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKHRoaXMudmVsLngsIG1vdmVEaXIueCAqIGJhc2VTcGVlZCwgTWF0aC5taW4oMSwgZHQgKiAxMikpO1xuICAgICAgdGhpcy52ZWwueiA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKHRoaXMudmVsLnosIG1vdmVEaXIueiAqIGJhc2VTcGVlZCwgTWF0aC5taW4oMSwgZHQgKiAxMikpO1xuXG4gICAgICBjb25zdCB0YXJnZXRZYXcgPSBNYXRoLmF0YW4yKG1vdmVEaXIueCwgbW92ZURpci56KTtcbiAgICAgIGxldCBkaWZmID0gdGFyZ2V0WWF3IC0gdGhpcy5mYWNpbmdZYXc7XG4gICAgICB3aGlsZSAoZGlmZiA+IE1hdGguUEkpIGRpZmYgLT0gTWF0aC5QSSAqIDI7XG4gICAgICB3aGlsZSAoZGlmZiA8IC1NYXRoLlBJKSBkaWZmICs9IE1hdGguUEkgKiAyO1xuICAgICAgdGhpcy5mYWNpbmdZYXcgKz0gZGlmZiAqIE1hdGgubWluKDEsIGR0ICogMTMpO1xuXG4gICAgICBpZiAodGhpcy5ncm91bmRlZCkge1xuICAgICAgICB0aGlzLndhbGtDeWNsZSArPSBkdCAqIChjYW5TcHJpbnQgPyAxMyA6IDguNSk7XG4gICAgICAgIG9uRm9vdHN0ZXAoY2FuU3ByaW50KTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy52ZWwueCA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKHRoaXMudmVsLngsIDAsIE1hdGgubWluKDEsIGR0ICogMTEpKTtcbiAgICAgIHRoaXMudmVsLnogPSBUSFJFRS5NYXRoVXRpbHMubGVycCh0aGlzLnZlbC56LCAwLCBNYXRoLm1pbigxLCBkdCAqIDExKSk7XG4gICAgfVxuXG4gICAgLy8gSnVtcFxuICAgIGlmIChpbnB1dC5qdW1wICYmIHRoaXMuZ3JvdW5kZWQpIHtcbiAgICAgIHRoaXMudmVsLnkgPSBzdGFnZSA+PSA0ID8gMTIuNCA6IDEwLjQ7XG4gICAgICB0aGlzLmdyb3VuZGVkID0gZmFsc2U7XG4gICAgICBvbkp1bXAoKTtcbiAgICB9XG5cbiAgICAvLyBHcmF2aXR5XG4gICAgdGhpcy52ZWwueSAtPSAyNiAqIGR0O1xuXG4gICAgLy8gSW50ZWdyYXRlIHBvc2l0aW9uXG4gICAgdGhpcy5wb3MueCArPSB0aGlzLnZlbC54ICogZHQ7XG4gICAgdGhpcy5wb3MueSArPSB0aGlzLnZlbC55ICogZHQ7XG4gICAgdGhpcy5wb3MueiArPSB0aGlzLnZlbC56ICogZHQ7XG5cbiAgICAvLyBHcm91bmQgKyBBcmNoaXRlY3QgcGxhdGZvcm0gbGFuZGluZ1xuICAgIGxldCBzdXBwb3J0WSA9IDA7XG4gICAgZm9yIChjb25zdCBibGsgb2YgYXJjaGl0ZWN0QmxvY2tzKSB7XG4gICAgICBpZiAoXG4gICAgICAgIHRoaXMucG9zLnggPj0gYmxrLm1pblggLSAwLjM1ICYmXG4gICAgICAgIHRoaXMucG9zLnggPD0gYmxrLm1heFggKyAwLjM1ICYmXG4gICAgICAgIHRoaXMucG9zLnogPj0gYmxrLm1pblogLSAwLjM1ICYmXG4gICAgICAgIHRoaXMucG9zLnogPD0gYmxrLm1heFogKyAwLjM1ICYmXG4gICAgICAgIHRoaXMucG9zLnkgPj0gYmxrLnRvcFkgLSAwLjYgJiZcbiAgICAgICAgdGhpcy52ZWwueSA8PSAwXG4gICAgICApIHtcbiAgICAgICAgc3VwcG9ydFkgPSBNYXRoLm1heChzdXBwb3J0WSwgYmxrLnRvcFkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICh0aGlzLnBvcy55IDw9IHN1cHBvcnRZKSB7XG4gICAgICB0aGlzLnBvcy55ID0gc3VwcG9ydFk7XG4gICAgICB0aGlzLnZlbC55ID0gMDtcbiAgICAgIHRoaXMuZ3JvdW5kZWQgPSB0cnVlO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmdyb3VuZGVkID0gZmFsc2U7XG4gICAgfVxuXG4gICAgLy8gT2JzdGFjbGUgY29sbGlzaW9uIHB1c2gtb3V0XG4gICAgY29uc3QgcGxheWVyUmFkID0gMC41NTtcbiAgICBmb3IgKGNvbnN0IG9icyBvZiBvYnN0YWNsZXMpIHtcbiAgICAgIGlmICh0aGlzLnBvcy55ID4gb2JzLmhlaWdodCkgY29udGludWU7XG4gICAgICBjb25zdCBkeCA9IHRoaXMucG9zLnggLSBvYnMueDtcbiAgICAgIGNvbnN0IGR6ID0gdGhpcy5wb3MueiAtIG9icy56O1xuICAgICAgY29uc3QgbWluRGlzdCA9IG9icy5yYWRpdXMgKyBwbGF5ZXJSYWQ7XG4gICAgICBjb25zdCBkaXN0U3EgPSBkeCAqIGR4ICsgZHogKiBkejtcbiAgICAgIGlmIChkaXN0U3EgPCBtaW5EaXN0ICogbWluRGlzdCAmJiBkaXN0U3EgPiAxZS02KSB7XG4gICAgICAgIGNvbnN0IGRpc3QgPSBNYXRoLnNxcnQoZGlzdFNxKTtcbiAgICAgICAgY29uc3QgbnggPSBkeCAvIGRpc3Q7XG4gICAgICAgIGNvbnN0IG56ID0gZHogLyBkaXN0O1xuICAgICAgICB0aGlzLnBvcy54ID0gb2JzLnggKyBueCAqIG1pbkRpc3Q7XG4gICAgICAgIHRoaXMucG9zLnogPSBvYnMueiArIG56ICogbWluRGlzdDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBBcmVuYSBib3VuZHNcbiAgICBpZiAoYm91bmRzLnR5cGUgPT09ICdjaXJjbGUnKSB7XG4gICAgICBjb25zdCByID0gTWF0aC5oeXBvdCh0aGlzLnBvcy54LCB0aGlzLnBvcy56KTtcbiAgICAgIGlmIChyID4gYm91bmRzLnJhZGl1cykge1xuICAgICAgICB0aGlzLnBvcy54ID0gKHRoaXMucG9zLnggLyByKSAqIGJvdW5kcy5yYWRpdXM7XG4gICAgICAgIHRoaXMucG9zLnogPSAodGhpcy5wb3MueiAvIHIpICogYm91bmRzLnJhZGl1cztcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5wb3MueCA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLnBvcy54LCAtYm91bmRzLmhhbGYsIGJvdW5kcy5oYWxmKTtcbiAgICAgIHRoaXMucG9zLnogPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAodGhpcy5wb3MueiwgLWJvdW5kcy5oYWxmLCBib3VuZHMuaGFsZik7XG4gICAgfVxuXG4gICAgLy8gUmVjb3JkIFRpbWUgRWNobyBoaXN0b3J5IGV2ZXJ5IDAuMXMgKGtlZXAgNHMpXG4gICAgdGhpcy5oaXN0b3J5QWNjdW0gKz0gZHQ7XG4gICAgaWYgKHRoaXMuaGlzdG9yeUFjY3VtID49IDAuMSkge1xuICAgICAgdGhpcy5oaXN0b3J5QWNjdW0gPSAwO1xuICAgICAgdGhpcy5oaXN0b3J5LnB1c2goeyB0aW1lOiBlbGFwc2VkLCBwb3M6IHRoaXMucG9zLmNsb25lKCksIGhwOiB0aGlzLmhwIH0pO1xuICAgICAgaWYgKHRoaXMuaGlzdG9yeS5sZW5ndGggPiA0MikgdGhpcy5oaXN0b3J5LnNoaWZ0KCk7XG4gICAgfVxuXG4gICAgLy8gUHJvY2VkdXJhbCBsaW1iIGFuaW1hdGlvblxuICAgIGNvbnN0IHNwZWVkUmF0aW8gPSBNYXRoLm1pbigxLCBNYXRoLmh5cG90KHRoaXMudmVsLngsIHRoaXMudmVsLnopIC8gMTApO1xuICAgIGNvbnN0IHN3aW5nID0gTWF0aC5zaW4odGhpcy53YWxrQ3ljbGUpICogMC42OCAqIHNwZWVkUmF0aW87XG4gICAgaWYgKHRoaXMubGVnTCkgdGhpcy5sZWdMLnJvdGF0aW9uLnggPSBzd2luZztcbiAgICBpZiAodGhpcy5sZWdSKSB0aGlzLmxlZ1Iucm90YXRpb24ueCA9IC1zd2luZztcbiAgICBpZiAodGhpcy5hcm1MKSB0aGlzLmFybUwucm90YXRpb24ueCA9IC1zd2luZyAqIDAuODU7XG4gICAgaWYgKHRoaXMuYXJtUikge1xuICAgICAgaWYgKHRoaXMuYXR0YWNrVGltZXIgPiAwKSB7XG4gICAgICAgIGNvbnN0IHQgPSAxIC0gdGhpcy5hdHRhY2tUaW1lciAvIDAuMjQ7XG4gICAgICAgIHRoaXMuYXJtUi5yb3RhdGlvbi54ID0gLTEuNiArIHQgKiAyLjU7XG4gICAgICAgIHRoaXMuYXJtUi5yb3RhdGlvbi56ID0gdGhpcy5jb21ib1N0ZXAgPT09IDEgPyAwLjU1IDogLTAuMzU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLmFybVIucm90YXRpb24ueCA9IHN3aW5nICogMC44NTtcbiAgICAgICAgdGhpcy5hcm1SLnJvdGF0aW9uLnogPSAwO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAodGhpcy50b3Jzbykge1xuICAgICAgdGhpcy50b3Jzby5wb3NpdGlvbi55ID0gMS4wNSArIE1hdGguYWJzKE1hdGguc2luKHRoaXMud2Fsa0N5Y2xlKSkgKiAwLjA1ICogc3BlZWRSYXRpbztcbiAgICB9XG5cbiAgICB0aGlzLnN5bmNUcmFuc2Zvcm0oKTtcbiAgfVxuXG4gIHB1YmxpYyBzeW5jVHJhbnNmb3JtKCk6IHZvaWQge1xuICAgIHRoaXMuZ3JvdXAucG9zaXRpb24uY29weSh0aGlzLnBvcyk7XG4gICAgdGhpcy5tb2RlbC5yb3RhdGlvbi55ID0gdGhpcy5mYWNpbmdZYXc7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBjbG9uZU1vZGVsLCB0eXBlIExvYWRlZEFzc2V0cyB9IGZyb20gJy4uL2NvcmUvYXNzZXRzLmpzJztcbmltcG9ydCB0eXBlIHsgT2JzdGFjbGVDeWxpbmRlciB9IGZyb20gJy4uL3dvcmxkL2hhdmVuV29ybGQuanMnO1xuXG5leHBvcnQgdHlwZSBFbmVteUtpbmQgPSAnc3RhbGtlcicgfCAnYnJ1dGUnIHwgJ2JlaGVtb3RoJztcblxuZXhwb3J0IGludGVyZmFjZSBTeW1iaW90ZVBvb2wge1xuICBtZXNoOiBUSFJFRS5NZXNoO1xuICBwb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHJhZGl1czogbnVtYmVyO1xuICB0dGw6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBFbmVteVVuaXQge1xuICBpZDogbnVtYmVyO1xuICBraW5kOiBFbmVteUtpbmQ7XG4gIGdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgbW9kZWw6IFRIUkVFLkdyb3VwO1xuICBwb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHZlbDogVEhSRUUuVmVjdG9yMztcbiAgaHA6IG51bWJlcjtcbiAgbWF4SHA6IG51bWJlcjtcbiAgcmFkaXVzOiBudW1iZXI7XG4gIHNwZWVkOiBudW1iZXI7XG4gIGRhbWFnZTogbnVtYmVyO1xuICBpbmZlY3Rpb25HYWluOiBudW1iZXI7XG4gIGF0dGFja0Nvb2xkb3duOiBudW1iZXI7XG4gIGF0dGFja1dpbmR1cDogbnVtYmVyO1xuICBsaWZ0ZWRUaW1lcjogbnVtYmVyO1xuICBoaXRGbGFzaFRpbWVyOiBudW1iZXI7XG4gIHBoYXNlMlRyaWdnZXJlZDogYm9vbGVhbjtcbiAgZGVhZDogYm9vbGVhbjtcbiAgYXJtTDogVEhSRUUuT2JqZWN0M0QgfCBudWxsO1xuICBhcm1SOiBUSFJFRS5PYmplY3QzRCB8IG51bGw7XG4gIGxlZ0w6IFRIUkVFLk9iamVjdDNEIHwgbnVsbDtcbiAgbGVnUjogVEhSRUUuT2JqZWN0M0QgfCBudWxsO1xuICB3YWxrUGhhc2U6IG51bWJlcjtcbiAgdGVsZWdyYXBoUmluZzogVEhSRUUuTWVzaCB8IG51bGw7XG59XG5cbmV4cG9ydCBjbGFzcyBFbmVteU1hbmFnZXIge1xuICBwdWJsaWMgcmVhZG9ubHkgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgcHVibGljIGVuZW1pZXM6IEVuZW15VW5pdFtdID0gW107XG4gIHB1YmxpYyBwb29sczogU3ltYmlvdGVQb29sW10gPSBbXTtcbiAgcHJpdmF0ZSBuZXh0SWQgPSAxO1xuICBwcml2YXRlIGFzc2V0czogTG9hZGVkQXNzZXRzO1xuICBwcml2YXRlIHBvb2xHZW8gPSBuZXcgVEhSRUUuQ2lyY2xlR2VvbWV0cnkoMSwgMjIpO1xuICBwcml2YXRlIHRlbGVncmFwaEdlbyA9IG5ldyBUSFJFRS5SaW5nR2VvbWV0cnkoMC44NCwgMS4wLCAyOCk7XG5cbiAgY29uc3RydWN0b3IoYXNzZXRzOiBMb2FkZWRBc3NldHMpIHtcbiAgICB0aGlzLmFzc2V0cyA9IGFzc2V0cztcbiAgICB0aGlzLmdyb3VwLm5hbWUgPSAnRW5lbXlNYW5hZ2VyR3JvdXAnO1xuICB9XG5cbiAgcHVibGljIGNsZWFyKCk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgZSBvZiB0aGlzLmVuZW1pZXMpIHtcbiAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKGUuZ3JvdXApO1xuICAgICAgaWYgKGUudGVsZWdyYXBoUmluZykgdGhpcy5ncm91cC5yZW1vdmUoZS50ZWxlZ3JhcGhSaW5nKTtcbiAgICB9XG4gICAgdGhpcy5lbmVtaWVzID0gW107XG4gICAgZm9yIChjb25zdCBwIG9mIHRoaXMucG9vbHMpIHtcbiAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKHAubWVzaCk7XG4gICAgICAocC5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1hdGVyaWFsKS5kaXNwb3NlKCk7XG4gICAgfVxuICAgIHRoaXMucG9vbHMgPSBbXTtcbiAgfVxuXG4gIHB1YmxpYyBzcGF3bihraW5kOiBFbmVteUtpbmQsIHBvczogVEhSRUUuVmVjdG9yMyk6IEVuZW15VW5pdCB7XG4gICAgY29uc3QgZyA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IHNyYyA9XG4gICAgICBraW5kID09PSAnc3RhbGtlcidcbiAgICAgICAgPyB0aGlzLmFzc2V0cy5tb2RlbHMuc3RhbGtlclxuICAgICAgICA6IGtpbmQgPT09ICdicnV0ZSdcbiAgICAgICAgICA/IHRoaXMuYXNzZXRzLm1vZGVscy5icnV0ZVxuICAgICAgICAgIDogdGhpcy5hc3NldHMubW9kZWxzLmJlaGVtb3RoO1xuICAgIGNvbnN0IG1vZGVsID0gY2xvbmVNb2RlbChzcmMpO1xuICAgIGcuYWRkKG1vZGVsKTtcblxuICAgIC8vIENvbnRhY3Qgc2hhZG93XG4gICAgY29uc3Qgc2hTaXplID0ga2luZCA9PT0gJ2JlaGVtb3RoJyA/IDYuNCA6IGtpbmQgPT09ICdicnV0ZScgPyAyLjQgOiAxLjM7XG4gICAgY29uc3Qgc2hHZW8gPSBuZXcgVEhSRUUuUGxhbmVHZW9tZXRyeShzaFNpemUsIHNoU2l6ZSk7XG4gICAgc2hHZW8ucm90YXRlWCgtTWF0aC5QSSAvIDIpO1xuICAgIGNvbnN0IHNoID0gbmV3IFRIUkVFLk1lc2goc2hHZW8sIHRoaXMuYXNzZXRzLmNvbnRhY3RTaGFkb3dNYXQpO1xuICAgIHNoLnBvc2l0aW9uLnkgPSAwLjAzO1xuICAgIGcuYWRkKHNoKTtcblxuICAgIGcucG9zaXRpb24uY29weShwb3MpO1xuICAgIHRoaXMuZ3JvdXAuYWRkKGcpO1xuXG4gICAgY29uc3QgbWF4SHAgPSBraW5kID09PSAnYmVoZW1vdGgnID8gNjgwIDoga2luZCA9PT0gJ2JydXRlJyA/IDE0MCA6IDYyO1xuICAgIGxldCB0ZWxlZ3JhcGhSaW5nOiBUSFJFRS5NZXNoIHwgbnVsbCA9IG51bGw7XG4gICAgaWYgKGtpbmQgIT09ICdzdGFsa2VyJykge1xuICAgICAgY29uc3QgdE1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgICAgIGNvbG9yOiAweGZmMmU1YixcbiAgICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICAgIG9wYWNpdHk6IDAuNzIsXG4gICAgICAgIHNpZGU6IFRIUkVFLkRvdWJsZVNpZGUsXG4gICAgICAgIGRlcHRoV3JpdGU6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICB0ZWxlZ3JhcGhSaW5nID0gbmV3IFRIUkVFLk1lc2godGhpcy50ZWxlZ3JhcGhHZW8sIHRNYXQpO1xuICAgICAgdGVsZWdyYXBoUmluZy5yb3RhdGlvbi54ID0gLU1hdGguUEkgLyAyO1xuICAgICAgdGVsZWdyYXBoUmluZy52aXNpYmxlID0gZmFsc2U7XG4gICAgICB0aGlzLmdyb3VwLmFkZCh0ZWxlZ3JhcGhSaW5nKTtcbiAgICB9XG5cbiAgICBjb25zdCB1bml0OiBFbmVteVVuaXQgPSB7XG4gICAgICBpZDogdGhpcy5uZXh0SWQrKyxcbiAgICAgIGtpbmQsXG4gICAgICBncm91cDogZyxcbiAgICAgIG1vZGVsLFxuICAgICAgcG9zOiBwb3MuY2xvbmUoKSxcbiAgICAgIHZlbDogbmV3IFRIUkVFLlZlY3RvcjMoKSxcbiAgICAgIGhwOiBtYXhIcCxcbiAgICAgIG1heEhwLFxuICAgICAgcmFkaXVzOiBraW5kID09PSAnYmVoZW1vdGgnID8gMi44IDoga2luZCA9PT0gJ2JydXRlJyA/IDEuMiA6IDAuNzIsXG4gICAgICBzcGVlZDoga2luZCA9PT0gJ2JlaGVtb3RoJyA/IDQuMyA6IGtpbmQgPT09ICdicnV0ZScgPyA0LjggOiA3LjYsXG4gICAgICBkYW1hZ2U6IGtpbmQgPT09ICdiZWhlbW90aCcgPyAyNiA6IGtpbmQgPT09ICdicnV0ZScgPyAxOCA6IDExLFxuICAgICAgaW5mZWN0aW9uR2Fpbjoga2luZCA9PT0gJ2JlaGVtb3RoJyA/IDIwIDoga2luZCA9PT0gJ2JydXRlJyA/IDE0IDogMTEsXG4gICAgICBhdHRhY2tDb29sZG93bjogMS4wICsgTWF0aC5yYW5kb20oKSAqIDAuOCxcbiAgICAgIGF0dGFja1dpbmR1cDogMCxcbiAgICAgIGxpZnRlZFRpbWVyOiAwLFxuICAgICAgaGl0Rmxhc2hUaW1lcjogMCxcbiAgICAgIHBoYXNlMlRyaWdnZXJlZDogZmFsc2UsXG4gICAgICBkZWFkOiBmYWxzZSxcbiAgICAgIGFybUw6IG1vZGVsLmdldE9iamVjdEJ5TmFtZSgnQXJtTCcpID8/IG51bGwsXG4gICAgICBhcm1SOiBtb2RlbC5nZXRPYmplY3RCeU5hbWUoJ0FybVInKSA/PyBudWxsLFxuICAgICAgbGVnTDogbW9kZWwuZ2V0T2JqZWN0QnlOYW1lKCdMZWdMJykgPz8gbnVsbCxcbiAgICAgIGxlZ1I6IG1vZGVsLmdldE9iamVjdEJ5TmFtZSgnTGVnUicpID8/IG51bGwsXG4gICAgICB3YWxrUGhhc2U6IE1hdGgucmFuZG9tKCkgKiBNYXRoLlBJICogMixcbiAgICAgIHRlbGVncmFwaFJpbmcsXG4gICAgfTtcblxuICAgIHRoaXMuZW5lbWllcy5wdXNoKHVuaXQpO1xuICAgIHJldHVybiB1bml0O1xuICB9XG5cbiAgcHVibGljIHNwYXduQ29ycnVwdGlvblBvb2wocG9zOiBUSFJFRS5WZWN0b3IzLCByYWRpdXMgPSAzLjYsIHR0bCA9IDcuNSk6IHZvaWQge1xuICAgIGNvbnN0IG1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHhhMDEwNDIsXG4gICAgICB0cmFuc3BhcmVudDogdHJ1ZSxcbiAgICAgIG9wYWNpdHk6IDAuNTIsXG4gICAgICBzaWRlOiBUSFJFRS5Eb3VibGVTaWRlLFxuICAgICAgZGVwdGhXcml0ZTogZmFsc2UsXG4gICAgfSk7XG4gICAgY29uc3QgbWVzaCA9IG5ldyBUSFJFRS5NZXNoKHRoaXMucG9vbEdlbywgbWF0KTtcbiAgICBtZXNoLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgbWVzaC5wb3NpdGlvbi5zZXQocG9zLngsIDAuMDUsIHBvcy56KTtcbiAgICBtZXNoLnNjYWxlLnNldChyYWRpdXMsIHJhZGl1cywgMSk7XG4gICAgdGhpcy5ncm91cC5hZGQobWVzaCk7XG4gICAgdGhpcy5wb29scy5wdXNoKHsgbWVzaCwgcG9zOiBwb3MuY2xvbmUoKSwgcmFkaXVzLCB0dGwgfSk7XG4gIH1cblxuICBwdWJsaWMgZGFtYWdlRW5lbXkoXG4gICAgdW5pdDogRW5lbXlVbml0LFxuICAgIGFtb3VudDogbnVtYmVyLFxuICAgIGtub2NrYmFja0Rpcj86IFRIUkVFLlZlY3RvcjMsXG4gICAga25vY2tiYWNrRm9yY2UgPSAwXG4gICk6IGJvb2xlYW4ge1xuICAgIGlmICh1bml0LmRlYWQpIHJldHVybiBmYWxzZTtcbiAgICB1bml0LmhwID0gTWF0aC5tYXgoMCwgdW5pdC5ocCAtIGFtb3VudCk7XG4gICAgdW5pdC5oaXRGbGFzaFRpbWVyID0gMC4xNDtcbiAgICBpZiAoa25vY2tiYWNrRGlyICYmIGtub2NrYmFja0ZvcmNlID4gMCkge1xuICAgICAgY29uc3QgcmVzaXN0ID0gdW5pdC5raW5kID09PSAnYmVoZW1vdGgnID8gMC4xNSA6IHVuaXQua2luZCA9PT0gJ2JydXRlJyA/IDAuNDUgOiAxLjA7XG4gICAgICB1bml0LnZlbC5hZGRTY2FsZWRWZWN0b3Ioa25vY2tiYWNrRGlyLCBrbm9ja2JhY2tGb3JjZSAqIHJlc2lzdCk7XG4gICAgfVxuICAgIGlmICh1bml0LmhwIDw9IDApIHtcbiAgICAgIHVuaXQuZGVhZCA9IHRydWU7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZSh1bml0Lmdyb3VwKTtcbiAgICAgIGlmICh1bml0LnRlbGVncmFwaFJpbmcpIHRoaXMuZ3JvdXAucmVtb3ZlKHVuaXQudGVsZWdyYXBoUmluZyk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcHVibGljIGdldEJvc3MoKTogRW5lbXlVbml0IHwgbnVsbCB7XG4gICAgcmV0dXJuIHRoaXMuZW5lbWllcy5maW5kKChlKSA9PiBlLmtpbmQgPT09ICdiZWhlbW90aCcgJiYgIWUuZGVhZCkgPz8gbnVsbDtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGUoXG4gICAgZHQ6IG51bWJlcixcbiAgICBwbGF5ZXJQb3M6IFRIUkVFLlZlY3RvcjMsXG4gICAgdGltZVNsb3dQb3M6IFRIUkVFLlZlY3RvcjMgfCBudWxsLFxuICAgIG9ic3RhY2xlczogT2JzdGFjbGVDeWxpbmRlcltdLFxuICAgIGFyZW5hSGFsZjogbnVtYmVyLFxuICAgIGNhbGxiYWNrczoge1xuICAgICAgb25QbGF5ZXJIaXQ6IChkYW1hZ2U6IG51bWJlciwgaW5mZWN0aW9uOiBudW1iZXIsIGhlYXZ5OiBib29sZWFuKSA9PiB2b2lkO1xuICAgICAgb25Cb3NzU2xhbTogKHBvczogVEhSRUUuVmVjdG9yMywgcmFkaXVzOiBudW1iZXIpID0+IHZvaWQ7XG4gICAgICBvbkJvc3NQaGFzZTI6IChib3NzUG9zOiBUSFJFRS5WZWN0b3IzKSA9PiB2b2lkO1xuICAgICAgb25FbmVteVJvYXI6IChpc0Jvc3M6IGJvb2xlYW4pID0+IHZvaWQ7XG4gICAgfVxuICApOiB2b2lkIHtcbiAgICAvLyBVcGRhdGUgU3ltYmlvdGUgY29ycnVwdGlvbiBwb29sc1xuICAgIGZvciAobGV0IGkgPSB0aGlzLnBvb2xzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy5wb29sc1tpXTtcbiAgICAgIHAudHRsIC09IGR0O1xuICAgICAgY29uc3QgZGlzdCA9IE1hdGguaHlwb3QocGxheWVyUG9zLnggLSBwLnBvcy54LCBwbGF5ZXJQb3MueiAtIHAucG9zLnopO1xuICAgICAgaWYgKGRpc3QgPCBwLnJhZGl1cyAmJiBwbGF5ZXJQb3MueSA8IDEuMCkge1xuICAgICAgICBjYWxsYmFja3Mub25QbGF5ZXJIaXQoNyAqIGR0LCAxNiAqIGR0LCBmYWxzZSk7XG4gICAgICB9XG4gICAgICBpZiAocC50dGwgPD0gMCkge1xuICAgICAgICB0aGlzLmdyb3VwLnJlbW92ZShwLm1lc2gpO1xuICAgICAgICAocC5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1hdGVyaWFsKS5kaXNwb3NlKCk7XG4gICAgICAgIHRoaXMucG9vbHMuc3BsaWNlKGksIDEpO1xuICAgICAgfSBlbHNlIGlmIChwLnR0bCA8IDEuMikge1xuICAgICAgICAocC5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKS5vcGFjaXR5ID0gKHAudHRsIC8gMS4yKSAqIDAuNTI7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gVXBkYXRlIEVuZW1pZXNcbiAgICBmb3IgKGxldCBpID0gdGhpcy5lbmVtaWVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBlID0gdGhpcy5lbmVtaWVzW2ldO1xuICAgICAgaWYgKGUuZGVhZCkge1xuICAgICAgICB0aGlzLmVuZW1pZXMuc3BsaWNlKGksIDEpO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgbGV0IHRpbWVTY2FsZSA9IDEuMDtcbiAgICAgIGlmICh0aW1lU2xvd1BvcyAmJiBlLnBvcy5kaXN0YW5jZVRvKHRpbWVTbG93UG9zKSA8IDE1KSB7XG4gICAgICAgIHRpbWVTY2FsZSA9IDAuMjU7XG4gICAgICB9XG4gICAgICBjb25zdCBlZHQgPSBkdCAqIHRpbWVTY2FsZTtcblxuICAgICAgaWYgKGUuaGl0Rmxhc2hUaW1lciA+IDApIHtcbiAgICAgICAgZS5oaXRGbGFzaFRpbWVyID0gTWF0aC5tYXgoMCwgZS5oaXRGbGFzaFRpbWVyIC0gZHQpO1xuICAgICAgICBjb25zdCBzID0gMSArIChlLmhpdEZsYXNoVGltZXIgLyAwLjE0KSAqIDAuMDg7XG4gICAgICAgIGUubW9kZWwuc2NhbGUuc2V0KHMsIHMsIHMpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZS5tb2RlbC5zY2FsZS5zZXQoMSwgMSwgMSk7XG4gICAgICB9XG5cbiAgICAgIC8vIEdyYXZpdHkgU2hpZnQgbGlmdCBzdGF0ZVxuICAgICAgaWYgKGUubGlmdGVkVGltZXIgPiAwKSB7XG4gICAgICAgIGUubGlmdGVkVGltZXIgLT0gZHQ7XG4gICAgICAgIGNvbnN0IHRhcmdldFkgPSBlLmtpbmQgPT09ICdiZWhlbW90aCcgPyAxLjggOiA0LjI7XG4gICAgICAgIGUucG9zLnkgPSBUSFJFRS5NYXRoVXRpbHMubGVycChlLnBvcy55LCB0YXJnZXRZLCBNYXRoLm1pbigxLCBkdCAqIDUpKTtcbiAgICAgICAgZS5tb2RlbC5yb3RhdGlvbi54ID0gTWF0aC5zaW4oZS5saWZ0ZWRUaW1lciAqIDcpICogMC4yNTtcbiAgICAgICAgaWYgKGUubGlmdGVkVGltZXIgPD0gMCkge1xuICAgICAgICAgIGUudmVsLnkgPSAtMjA7IC8vIFNsYW0gZG93biFcbiAgICAgICAgICBlLm1vZGVsLnJvdGF0aW9uLnggPSAwO1xuICAgICAgICB9XG4gICAgICAgIGUuZ3JvdXAucG9zaXRpb24uY29weShlLnBvcyk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICAvLyBWZXJ0aWNhbCBwaHlzaWNzIChncmF2aXR5IHNsYW0gbGFuZGluZylcbiAgICAgIGlmIChlLnBvcy55ID4gMCB8fCBlLnZlbC55ICE9PSAwKSB7XG4gICAgICAgIGUudmVsLnkgLT0gMjggKiBkdDtcbiAgICAgICAgZS5wb3MueSArPSBlLnZlbC55ICogZHQ7XG4gICAgICAgIGlmIChlLnBvcy55IDw9IDApIHtcbiAgICAgICAgICBpZiAoZS52ZWwueSA8IC0xMikge1xuICAgICAgICAgICAgLy8gU2xhbSBpbXBhY3QgZGFtYWdlIVxuICAgICAgICAgICAgdGhpcy5kYW1hZ2VFbmVteShlLCBlLmtpbmQgPT09ICdiZWhlbW90aCcgPyA0NSA6IDMyKTtcbiAgICAgICAgICAgIGlmIChlLmRlYWQpIGNvbnRpbnVlO1xuICAgICAgICAgIH1cbiAgICAgICAgICBlLnBvcy55ID0gMDtcbiAgICAgICAgICBlLnZlbC55ID0gMDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBCb3NzIFBoYXNlIDIgRW5yYWdlIGF0IDUwJSBIUFxuICAgICAgaWYgKGUua2luZCA9PT0gJ2JlaGVtb3RoJyAmJiAhZS5waGFzZTJUcmlnZ2VyZWQgJiYgZS5ocCA8IGUubWF4SHAgKiAwLjUpIHtcbiAgICAgICAgZS5waGFzZTJUcmlnZ2VyZWQgPSB0cnVlO1xuICAgICAgICBlLnNwZWVkID0gNS40O1xuICAgICAgICBjYWxsYmFja3Mub25Cb3NzUGhhc2UyKGUucG9zLmNsb25lKCkpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB0b1BsYXllciA9IG5ldyBUSFJFRS5WZWN0b3IzKHBsYXllclBvcy54IC0gZS5wb3MueCwgMCwgcGxheWVyUG9zLnogLSBlLnBvcy56KTtcbiAgICAgIGNvbnN0IGRpc3QgPSB0b1BsYXllci5sZW5ndGgoKTtcbiAgICAgIGNvbnN0IGRpciA9IGRpc3QgPiAwLjAxID8gdG9QbGF5ZXIuY2xvbmUoKS5kaXZpZGVTY2FsYXIoZGlzdCkgOiBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAxKTtcblxuICAgICAgLy8gRmFjZSBwbGF5ZXJcbiAgICAgIGNvbnN0IHRhcmdldFlhdyA9IE1hdGguYXRhbjIoZGlyLngsIGRpci56KTtcbiAgICAgIGxldCB5YXdEaWZmID0gdGFyZ2V0WWF3IC0gZS5tb2RlbC5yb3RhdGlvbi55O1xuICAgICAgd2hpbGUgKHlhd0RpZmYgPiBNYXRoLlBJKSB5YXdEaWZmIC09IE1hdGguUEkgKiAyO1xuICAgICAgd2hpbGUgKHlhd0RpZmYgPCAtTWF0aC5QSSkgeWF3RGlmZiArPSBNYXRoLlBJICogMjtcbiAgICAgIGUubW9kZWwucm90YXRpb24ueSArPSB5YXdEaWZmICogTWF0aC5taW4oMSwgZWR0ICogNyk7XG5cbiAgICAgIGUuYXR0YWNrQ29vbGRvd24gPSBNYXRoLm1heCgwLCBlLmF0dGFja0Nvb2xkb3duIC0gZWR0KTtcblxuICAgICAgY29uc3QgYXR0YWNrUmFuZ2UgPSBlLmtpbmQgPT09ICdiZWhlbW90aCcgPyA4LjUgOiBlLmtpbmQgPT09ICdicnV0ZScgPyAzLjggOiAyLjM7XG5cbiAgICAgIGlmIChlLmF0dGFja1dpbmR1cCA+IDApIHtcbiAgICAgICAgZS5hdHRhY2tXaW5kdXAgLT0gZWR0O1xuICAgICAgICBpZiAoZS50ZWxlZ3JhcGhSaW5nKSB7XG4gICAgICAgICAgZS50ZWxlZ3JhcGhSaW5nLnZpc2libGUgPSB0cnVlO1xuICAgICAgICAgIGNvbnN0IHNsYW1SYWRpdXMgPSBlLmtpbmQgPT09ICdiZWhlbW90aCcgPyAxMS41IDogNS4wO1xuICAgICAgICAgIGUudGVsZWdyYXBoUmluZy5wb3NpdGlvbi5zZXQoZS5wb3MueCwgMC4wOCwgZS5wb3Mueik7XG4gICAgICAgICAgZS50ZWxlZ3JhcGhSaW5nLnNjYWxlLnNldChzbGFtUmFkaXVzLCBzbGFtUmFkaXVzLCAxKTtcbiAgICAgICAgfVxuICAgICAgICAvLyBSYWlzZSBhcm1zIGR1cmluZyB3aW5kdXBcbiAgICAgICAgaWYgKGUuYXJtTCkgZS5hcm1MLnJvdGF0aW9uLnggPSAtMi4xO1xuICAgICAgICBpZiAoZS5hcm1SKSBlLmFybVIucm90YXRpb24ueCA9IC0yLjE7XG5cbiAgICAgICAgaWYgKGUuYXR0YWNrV2luZHVwIDw9IDApIHtcbiAgICAgICAgICBpZiAoZS50ZWxlZ3JhcGhSaW5nKSBlLnRlbGVncmFwaFJpbmcudmlzaWJsZSA9IGZhbHNlO1xuICAgICAgICAgIGlmIChlLmtpbmQgPT09ICdiZWhlbW90aCcpIHtcbiAgICAgICAgICAgIGNvbnN0IHNsYW1SYWQgPSAxMS41O1xuICAgICAgICAgICAgY2FsbGJhY2tzLm9uQm9zc1NsYW0oZS5wb3MuY2xvbmUoKSwgc2xhbVJhZCk7XG4gICAgICAgICAgICAvLyBTcGF3biAyIGNvcnJ1cHRpb24gcG9vbHMgdG93YXJkIHBsYXllclxuICAgICAgICAgICAgY29uc3QgcG9vbFBvcyA9IGUucG9zLmNsb25lKCkuYWRkU2NhbGVkVmVjdG9yKGRpciwgTWF0aC5taW4oZGlzdCwgOSkpO1xuICAgICAgICAgICAgdGhpcy5zcGF3bkNvcnJ1cHRpb25Qb29sKHBvb2xQb3MsIDMuNiwgNy41KTtcbiAgICAgICAgICAgIGlmIChkaXN0IDwgc2xhbVJhZCAmJiBwbGF5ZXJQb3MueSA8IDEuOCkge1xuICAgICAgICAgICAgICBjYWxsYmFja3Mub25QbGF5ZXJIaXQoZS5kYW1hZ2UsIGUuaW5mZWN0aW9uR2FpbiwgdHJ1ZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBlLmF0dGFja0Nvb2xkb3duID0gZS5waGFzZTJUcmlnZ2VyZWQgPyAyLjIgOiAzLjA7XG4gICAgICAgICAgfSBlbHNlIGlmIChlLmtpbmQgPT09ICdicnV0ZScpIHtcbiAgICAgICAgICAgIGNhbGxiYWNrcy5vbkJvc3NTbGFtKGUucG9zLmNsb25lKCksIDUuMCk7XG4gICAgICAgICAgICBpZiAoZGlzdCA8IDUuMCAmJiBwbGF5ZXJQb3MueSA8IDEuNCkge1xuICAgICAgICAgICAgICBjYWxsYmFja3Mub25QbGF5ZXJIaXQoZS5kYW1hZ2UsIGUuaW5mZWN0aW9uR2FpbiwgdHJ1ZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBlLmF0dGFja0Nvb2xkb3duID0gMi4yO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaWYgKGUudGVsZWdyYXBoUmluZykgZS50ZWxlZ3JhcGhSaW5nLnZpc2libGUgPSBmYWxzZTtcbiAgICAgICAgaWYgKGRpc3QgPiBhdHRhY2tSYW5nZSAqIDAuODUpIHtcbiAgICAgICAgICBlLnBvcy54ICs9IGRpci54ICogZS5zcGVlZCAqIGVkdDtcbiAgICAgICAgICBlLnBvcy56ICs9IGRpci56ICogZS5zcGVlZCAqIGVkdDtcbiAgICAgICAgICBlLndhbGtQaGFzZSArPSBlZHQgKiAoZS5raW5kID09PSAnc3RhbGtlcicgPyAxMiA6IDYuNSk7XG4gICAgICAgICAgY29uc3Qgc3cgPSBNYXRoLnNpbihlLndhbGtQaGFzZSkgKiAwLjU1O1xuICAgICAgICAgIGlmIChlLmxlZ0wpIGUubGVnTC5yb3RhdGlvbi54ID0gc3c7XG4gICAgICAgICAgaWYgKGUubGVnUikgZS5sZWdSLnJvdGF0aW9uLnggPSAtc3c7XG4gICAgICAgICAgaWYgKGUuYXJtTCkgZS5hcm1MLnJvdGF0aW9uLnggPSAtc3cgKiAwLjc7XG4gICAgICAgICAgaWYgKGUuYXJtUikgZS5hcm1SLnJvdGF0aW9uLnggPSBzdyAqIDAuNztcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChkaXN0IDw9IGF0dGFja1JhbmdlICYmIGUuYXR0YWNrQ29vbGRvd24gPD0gMCkge1xuICAgICAgICAgIGlmIChlLmtpbmQgPT09ICdzdGFsa2VyJykge1xuICAgICAgICAgICAgY2FsbGJhY2tzLm9uUGxheWVySGl0KGUuZGFtYWdlLCBlLmluZmVjdGlvbkdhaW4sIGZhbHNlKTtcbiAgICAgICAgICAgIGNhbGxiYWNrcy5vbkVuZW15Um9hcihmYWxzZSk7XG4gICAgICAgICAgICBlLmF0dGFja0Nvb2xkb3duID0gMS4yNTtcbiAgICAgICAgICAgIGlmIChlLmFybVIpIGUuYXJtUi5yb3RhdGlvbi54ID0gLTEuNjtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gVGVsZWdyYXBoZWQgc2xhbSB3aW5kdXBcbiAgICAgICAgICAgIGUuYXR0YWNrV2luZHVwID0gZS5raW5kID09PSAnYmVoZW1vdGgnID8gMC45NSA6IDAuNztcbiAgICAgICAgICAgIGNhbGxiYWNrcy5vbkVuZW15Um9hcihlLmtpbmQgPT09ICdiZWhlbW90aCcpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBBcHBseSBrbm9ja2JhY2sgdmVsb2NpdHkgZGVjYXlcbiAgICAgIGUucG9zLnggKz0gZS52ZWwueCAqIGR0O1xuICAgICAgZS5wb3MueiArPSBlLnZlbC56ICogZHQ7XG4gICAgICBlLnZlbC54ICo9IE1hdGgubWF4KDAsIDEgLSBkdCAqIDUuNSk7XG4gICAgICBlLnZlbC56ICo9IE1hdGgubWF4KDAsIDEgLSBkdCAqIDUuNSk7XG5cbiAgICAgIC8vIFB1c2ggb3V0IGZyb20gb2JzdGFjbGVzXG4gICAgICBmb3IgKGNvbnN0IG9icyBvZiBvYnN0YWNsZXMpIHtcbiAgICAgICAgY29uc3QgZHggPSBlLnBvcy54IC0gb2JzLng7XG4gICAgICAgIGNvbnN0IGR6ID0gZS5wb3MueiAtIG9icy56O1xuICAgICAgICBjb25zdCBtaW5EID0gb2JzLnJhZGl1cyArIGUucmFkaXVzO1xuICAgICAgICBjb25zdCBkU3EgPSBkeCAqIGR4ICsgZHogKiBkejtcbiAgICAgICAgaWYgKGRTcSA8IG1pbkQgKiBtaW5EICYmIGRTcSA+IDFlLTYpIHtcbiAgICAgICAgICBjb25zdCBkID0gTWF0aC5zcXJ0KGRTcSk7XG4gICAgICAgICAgZS5wb3MueCA9IG9icy54ICsgKGR4IC8gZCkgKiBtaW5EO1xuICAgICAgICAgIGUucG9zLnogPSBvYnMueiArIChkeiAvIGQpICogbWluRDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDbGFtcCB0byBhcmVuYVxuICAgICAgZS5wb3MueCA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcChlLnBvcy54LCAtYXJlbmFIYWxmLCBhcmVuYUhhbGYpO1xuICAgICAgZS5wb3MueiA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcChlLnBvcy56LCAtYXJlbmFIYWxmLCBhcmVuYUhhbGYpO1xuICAgICAgZS5ncm91cC5wb3NpdGlvbi5jb3B5KGUucG9zKTtcbiAgICB9XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBBQklMSVRJRVMgfSBmcm9tICcuLi9jb3JlL2RhdGEuanMnO1xuaW1wb3J0IHR5cGUgeyBBcmNoaXRlY3RCbG9jaywgRXZvbHV0aW9uUGF0aCwgUGh5c2ljc0RlYnJpcyB9IGZyb20gJy4uL3R5cGVzLmpzJztcbmltcG9ydCB0eXBlIHsgUGxheWVyQ29udHJvbGxlciB9IGZyb20gJy4uL2VudGl0aWVzL3BsYXllci5qcyc7XG5pbXBvcnQgdHlwZSB7IEVuZW15TWFuYWdlciB9IGZyb20gJy4uL2VudGl0aWVzL2VuZW1pZXMuanMnO1xuXG5pbnRlcmZhY2UgTGlua2VkUG9ydGFsIHtcbiAgZW50cnlQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGV4aXRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGVudHJ5TWVzaDogVEhSRUUuTWVzaDtcbiAgZXhpdE1lc2g6IFRIUkVFLk1lc2g7XG4gIHR0bDogbnVtYmVyO1xuICB0ZWxlcG9ydENvb2xkb3duOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBUaW1lRG9tZSB7XG4gIHBvczogVEhSRUUuVmVjdG9yMztcbiAgbWVzaDogVEhSRUUuTWVzaDtcbiAgdHRsOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBHcmF2aXR5RmllbGRWZngge1xuICBtZXNoOiBUSFJFRS5NZXNoO1xuICB0dGw6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIEZyYWN0dXJlQWJpbGl0eVN5c3RlbSB7XG4gIHB1YmxpYyByZWFkb25seSBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBwdWJsaWMgY29vbGRvd25zOiBudW1iZXJbXSA9IG5ldyBBcnJheSg4KS5maWxsKDApO1xuICBwdWJsaWMgYXJjaGl0ZWN0QmxvY2tzOiBBcmNoaXRlY3RCbG9ja1tdID0gW107XG4gIHByaXZhdGUgYWN0aXZlUG9ydGFsOiBMaW5rZWRQb3J0YWwgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBhY3RpdmVUaW1lRG9tZTogVGltZURvbWUgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBncmF2aXR5VmZ4OiBHcmF2aXR5RmllbGRWZnhbXSA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuZ3JvdXAubmFtZSA9ICdGcmFjdHVyZUFiaWxpdGllc0dyb3VwJztcbiAgfVxuXG4gIHB1YmxpYyBjbGVhcldvcmxkRWZmZWN0cygpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IGIgb2YgdGhpcy5hcmNoaXRlY3RCbG9ja3MpIHtcbiAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKGIubWVzaCk7XG4gICAgfVxuICAgIHRoaXMuYXJjaGl0ZWN0QmxvY2tzID0gW107XG5cbiAgICBpZiAodGhpcy5hY3RpdmVQb3J0YWwpIHtcbiAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKHRoaXMuYWN0aXZlUG9ydGFsLmVudHJ5TWVzaCk7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmFjdGl2ZVBvcnRhbC5leGl0TWVzaCk7XG4gICAgICB0aGlzLmFjdGl2ZVBvcnRhbCA9IG51bGw7XG4gICAgfVxuICAgIGlmICh0aGlzLmFjdGl2ZVRpbWVEb21lKSB7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmFjdGl2ZVRpbWVEb21lLm1lc2gpO1xuICAgICAgdGhpcy5hY3RpdmVUaW1lRG9tZSA9IG51bGw7XG4gICAgfVxuICAgIGZvciAoY29uc3QgZ3Ygb2YgdGhpcy5ncmF2aXR5VmZ4KSB7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZShndi5tZXNoKTtcbiAgICB9XG4gICAgdGhpcy5ncmF2aXR5VmZ4ID0gW107XG4gICAgdGhpcy5jb29sZG93bnMuZmlsbCgwKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRUaW1lU2xvd1BvcygpOiBUSFJFRS5WZWN0b3IzIHwgbnVsbCB7XG4gICAgcmV0dXJuIHRoaXMuYWN0aXZlVGltZURvbWUgPyB0aGlzLmFjdGl2ZVRpbWVEb21lLnBvcyA6IG51bGw7XG4gIH1cblxuICBwdWJsaWMgY2FzdChcbiAgICBzbG90OiBudW1iZXIsXG4gICAgcGxheWVyOiBQbGF5ZXJDb250cm9sbGVyLFxuICAgIHBhdGg6IEV2b2x1dGlvblBhdGgsXG4gICAgZGVicmlzOiBQaHlzaWNzRGVicmlzW10sXG4gICAgZW5lbWllczogRW5lbXlNYW5hZ2VyIHwgbnVsbCxcbiAgICBjYWxsYmFja3M6IHtcbiAgICAgIG9uU291bmQ6IChzbG90OiBudW1iZXIpID0+IHZvaWQ7XG4gICAgICBvblNob2Nrd2F2ZTogKHBvczogVEhSRUUuVmVjdG9yMywgY29sb3I6IG51bWJlciwgbWF4UmFkaXVzOiBudW1iZXIpID0+IHZvaWQ7XG4gICAgICBvbkVuZW15S2lsbGVkOiAoa2luZDogc3RyaW5nLCBwb3M6IFRIUkVFLlZlY3RvcjMpID0+IHZvaWQ7XG4gICAgICBvbkNhbWVyYVNoYWtlOiAoYW1vdW50OiBudW1iZXIpID0+IHZvaWQ7XG4gICAgfVxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCBpZHggPSBzbG90IC0gMTtcbiAgICBpZiAoaWR4IDwgMCB8fCBpZHggPj0gQUJJTElUSUVTLmxlbmd0aCkgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IGNmZyA9IEFCSUxJVElFU1tpZHhdO1xuICAgIGlmICh0aGlzLmNvb2xkb3duc1tpZHhdID4gMCkgcmV0dXJuIGZhbHNlO1xuICAgIGlmIChwbGF5ZXIuZW5lcmd5IDwgY2ZnLmVuZXJneUNvc3QpIHJldHVybiBmYWxzZTtcblxuICAgIHBsYXllci5lbmVyZ3kgLT0gY2ZnLmVuZXJneUNvc3Q7XG4gICAgY29uc3QgY2RNdWx0ID0gKHBhdGggPT09ICdmcmFjdHVyZWQnID8gMC44IDogMS4wKSAqIChwbGF5ZXIuc3VyZ2VUaW1lciA+IDAgPyAwLjU1IDogMS4wKTtcbiAgICB0aGlzLmNvb2xkb3duc1tpZHhdID0gY2ZnLmNvb2xkb3duICogY2RNdWx0O1xuICAgIGNhbGxiYWNrcy5vblNvdW5kKHNsb3QpO1xuXG4gICAgY29uc3QgZndkID0gcGxheWVyLmdldEZvcndhcmREaXJlY3Rpb24oKTtcbiAgICBjb25zdCBkbWdNdWx0ID0gcGxheWVyLmdldERhbWFnZU11bHRpcGxpZXIocGF0aCk7XG5cbiAgICBzd2l0Y2ggKHNsb3QpIHtcbiAgICAgIGNhc2UgMToge1xuICAgICAgICAvLyBHUkFWSVRZIFNISUZUOiBMaWZ0IG5lYXJieSBkZWJyaXMgJiBlbmVtaWVzIGludG8gemVyby1HLCB0aGVuIHNsYW1cbiAgICAgICAgY29uc3QgZmllbGRDZW50ZXIgPSBwbGF5ZXIucG9zLmNsb25lKCkuYWRkU2NhbGVkVmVjdG9yKGZ3ZCwgNS41KTtcbiAgICAgICAgY29uc3QgcmFkaXVzID0gMTEuNTtcbiAgICAgICAgZm9yIChjb25zdCBkIG9mIGRlYnJpcykge1xuICAgICAgICAgIGlmIChkLm1lc2gucG9zaXRpb24uZGlzdGFuY2VUbyhmaWVsZENlbnRlcikgPCByYWRpdXMpIHtcbiAgICAgICAgICAgIGQubGlmdGVkVGltZXIgPSAyLjY7XG4gICAgICAgICAgICBkLnZlbC55ID0gNi41O1xuICAgICAgICAgICAgZC5yb3RWZWwuc2V0KDIuNSwgMy4yLCAxLjgpO1xuICAgICAgICAgICAgZC50aHJvd25CeVBsYXllciA9IHRydWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmIChlbmVtaWVzKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBlIG9mIGVuZW1pZXMuZW5lbWllcykge1xuICAgICAgICAgICAgaWYgKCFlLmRlYWQgJiYgZS5wb3MuZGlzdGFuY2VUbyhmaWVsZENlbnRlcikgPCByYWRpdXMpIHtcbiAgICAgICAgICAgICAgZS5saWZ0ZWRUaW1lciA9IGUua2luZCA9PT0gJ2JlaGVtb3RoJyA/IDEuNSA6IDIuNjtcbiAgICAgICAgICAgICAgY29uc3Qga2lsbGVkID0gZW5lbWllcy5kYW1hZ2VFbmVteShlLCAyMiAqIGRtZ011bHQpO1xuICAgICAgICAgICAgICBpZiAoa2lsbGVkKSBjYWxsYmFja3Mub25FbmVteUtpbGxlZChlLmtpbmQsIGUucG9zKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgZ01hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgICAgICAgY29sb3I6IDB4OWI2YmZmLFxuICAgICAgICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgICAgICAgIG9wYWNpdHk6IDAuMjQsXG4gICAgICAgICAgd2lyZWZyYW1lOiB0cnVlLFxuICAgICAgICAgIGRlcHRoV3JpdGU6IGZhbHNlLFxuICAgICAgICB9KTtcbiAgICAgICAgY29uc3QgZ01lc2ggPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkocmFkaXVzICogMC41NSwgMTYsIDEyKSwgZ01hdCk7XG4gICAgICAgIGdNZXNoLnBvc2l0aW9uLnNldChmaWVsZENlbnRlci54LCAyLjUsIGZpZWxkQ2VudGVyLnopO1xuICAgICAgICB0aGlzLmdyb3VwLmFkZChnTWVzaCk7XG4gICAgICAgIHRoaXMuZ3Jhdml0eVZmeC5wdXNoKHsgbWVzaDogZ01lc2gsIHR0bDogMi42IH0pO1xuICAgICAgICBjYWxsYmFja3Mub25TaG9ja3dhdmUoZmllbGRDZW50ZXIsIDB4OWI2YmZmLCByYWRpdXMpO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgY2FzZSAyOiB7XG4gICAgICAgIC8vIFJJRlQgUE9SVEFMOiBTcGF3biBsaW5rZWQgZW50cnkgJiBleGl0IHBvcnRhbCByaW5nc1xuICAgICAgICBpZiAodGhpcy5hY3RpdmVQb3J0YWwpIHtcbiAgICAgICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmFjdGl2ZVBvcnRhbC5lbnRyeU1lc2gpO1xuICAgICAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKHRoaXMuYWN0aXZlUG9ydGFsLmV4aXRNZXNoKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBlbnRyeVBvcyA9IHBsYXllci5wb3MuY2xvbmUoKS5hZGRTY2FsZWRWZWN0b3IoZndkLCAyLjQpO1xuICAgICAgICBlbnRyeVBvcy55ID0gMDtcbiAgICAgICAgY29uc3QgZXhpdFBvcyA9IHBsYXllci5wb3MuY2xvbmUoKS5hZGRTY2FsZWRWZWN0b3IoZndkLCAxNy41KTtcbiAgICAgICAgZXhpdFBvcy55ID0gMDtcblxuICAgICAgICBjb25zdCBwR2VvID0gbmV3IFRIUkVFLlRvcnVzR2VvbWV0cnkoMS4zNSwgMC4xNCwgMTAsIDI0KTtcbiAgICAgICAgY29uc3QgZW50cnlNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgICAgIGNvbG9yOiAweDJkZTJmZixcbiAgICAgICAgICBlbWlzc2l2ZTogMHgyZGUyZmYsXG4gICAgICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDIuNixcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IGV4aXRNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgICAgIGNvbG9yOiAweGZmOGEyYixcbiAgICAgICAgICBlbWlzc2l2ZTogMHhmZjhhMmIsXG4gICAgICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDIuNixcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IGVudHJ5TWVzaCA9IG5ldyBUSFJFRS5NZXNoKHBHZW8sIGVudHJ5TWF0KTtcbiAgICAgICAgZW50cnlNZXNoLnBvc2l0aW9uLnNldChlbnRyeVBvcy54LCAxLjU1LCBlbnRyeVBvcy56KTtcbiAgICAgICAgZW50cnlNZXNoLnJvdGF0aW9uLnkgPSBwbGF5ZXIuY2FtWWF3O1xuICAgICAgICBjb25zdCBleGl0TWVzaCA9IG5ldyBUSFJFRS5NZXNoKHBHZW8sIGV4aXRNYXQpO1xuICAgICAgICBleGl0TWVzaC5wb3NpdGlvbi5zZXQoZXhpdFBvcy54LCAxLjU1LCBleGl0UG9zLnopO1xuICAgICAgICBleGl0TWVzaC5yb3RhdGlvbi55ID0gcGxheWVyLmNhbVlhdztcblxuICAgICAgICB0aGlzLmdyb3VwLmFkZChlbnRyeU1lc2gsIGV4aXRNZXNoKTtcbiAgICAgICAgdGhpcy5hY3RpdmVQb3J0YWwgPSB7XG4gICAgICAgICAgZW50cnlQb3MsXG4gICAgICAgICAgZXhpdFBvcyxcbiAgICAgICAgICBlbnRyeU1lc2gsXG4gICAgICAgICAgZXhpdE1lc2gsXG4gICAgICAgICAgdHRsOiAxMSxcbiAgICAgICAgICB0ZWxlcG9ydENvb2xkb3duOiAwLjIsXG4gICAgICAgIH07XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShlbnRyeVBvcywgMHgyZGUyZmYsIDQuMik7XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShleGl0UG9zLCAweGZmOGEyYiwgNC4yKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgMzoge1xuICAgICAgICAvLyBFTkVSR1kgUFVMU0U6IFJhZGlhbCBzaG9ja3dhdmUgcHVzaGluZyBlbmVtaWVzICYgbGF1bmNoaW5nIGRlYnJpc1xuICAgICAgICBjb25zdCByYWRpdXMgPSAxMi41O1xuICAgICAgICBmb3IgKGNvbnN0IGQgb2YgZGVicmlzKSB7XG4gICAgICAgICAgY29uc3QgZGVsdGEgPSBkLm1lc2gucG9zaXRpb24uY2xvbmUoKS5zdWIocGxheWVyLnBvcyk7XG4gICAgICAgICAgY29uc3QgZGlzdCA9IGRlbHRhLmxlbmd0aCgpO1xuICAgICAgICAgIGlmIChkaXN0IDwgcmFkaXVzICYmIGRpc3QgPiAwLjA1KSB7XG4gICAgICAgICAgICBkZWx0YS5ub3JtYWxpemUoKTtcbiAgICAgICAgICAgIGNvbnN0IGJvb3N0ID0gZC5saWZ0ZWRUaW1lciA+IDAgPyAzNCA6IDIyOyAvLyBDb21ibyBib251cyB3aXRoIEdyYXZpdHkgU2hpZnQhXG4gICAgICAgICAgICBkLmxpZnRlZFRpbWVyID0gMDtcbiAgICAgICAgICAgIGQudmVsLnNldChkZWx0YS54ICogYm9vc3QsIDcuNSwgZGVsdGEueiAqIGJvb3N0KTtcbiAgICAgICAgICAgIGQucm90VmVsLnNldCg1LCA2LCA0KTtcbiAgICAgICAgICAgIGQudGhyb3duQnlQbGF5ZXIgPSB0cnVlO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBpZiAoZW5lbWllcykge1xuICAgICAgICAgIGZvciAoY29uc3QgZSBvZiBlbmVtaWVzLmVuZW1pZXMpIHtcbiAgICAgICAgICAgIGlmIChlLmRlYWQpIGNvbnRpbnVlO1xuICAgICAgICAgICAgY29uc3QgZGVsdGEgPSBlLnBvcy5jbG9uZSgpLnN1YihwbGF5ZXIucG9zKTtcbiAgICAgICAgICAgIGRlbHRhLnkgPSAwO1xuICAgICAgICAgICAgY29uc3QgZGlzdCA9IGRlbHRhLmxlbmd0aCgpO1xuICAgICAgICAgICAgaWYgKGRpc3QgPCByYWRpdXMpIHtcbiAgICAgICAgICAgICAgY29uc3QgZGlyID0gZGlzdCA+IDAuMDUgPyBkZWx0YS5ub3JtYWxpemUoKSA6IGZ3ZDtcbiAgICAgICAgICAgICAgY29uc3QgY29tYm9EbWcgPSBlLmxpZnRlZFRpbWVyID4gMCA/IDU1IDogMzQ7XG4gICAgICAgICAgICAgIGNvbnN0IGtpbGxlZCA9IGVuZW1pZXMuZGFtYWdlRW5lbXkoZSwgY29tYm9EbWcgKiBkbWdNdWx0LCBkaXIsIDE4KTtcbiAgICAgICAgICAgICAgaWYgKGtpbGxlZCkgY2FsbGJhY2tzLm9uRW5lbXlLaWxsZWQoZS5raW5kLCBlLnBvcyk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShwbGF5ZXIucG9zLCAweDJkZTJmZiwgcmFkaXVzKTtcbiAgICAgICAgY2FsbGJhY2tzLm9uQ2FtZXJhU2hha2UoMC4zNSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBjYXNlIDQ6IHtcbiAgICAgICAgLy8gVElNRSBFQ0hPOiBDcmVhdGUgc2xvdy10aW1lIGRvbWUgKyByZXdpbmQgcGxheWVyIDIuNXNcbiAgICAgICAgaWYgKHRoaXMuYWN0aXZlVGltZURvbWUpIHtcbiAgICAgICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmFjdGl2ZVRpbWVEb21lLm1lc2gpO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGRvbWVQb3MgPSBwbGF5ZXIucG9zLmNsb25lKCk7XG4gICAgICAgIGNvbnN0IGRvbWVNYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoe1xuICAgICAgICAgIGNvbG9yOiAweGZmZDI0YyxcbiAgICAgICAgICB0cmFuc3BhcmVudDogdHJ1ZSxcbiAgICAgICAgICBvcGFjaXR5OiAwLjE2LFxuICAgICAgICAgIHdpcmVmcmFtZTogdHJ1ZSxcbiAgICAgICAgICBkZXB0aFdyaXRlOiBmYWxzZSxcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IGRvbWVNZXNoID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDE0LCAxOCwgMTIpLCBkb21lTWF0KTtcbiAgICAgICAgZG9tZU1lc2gucG9zaXRpb24uY29weShkb21lUG9zKTtcbiAgICAgICAgdGhpcy5ncm91cC5hZGQoZG9tZU1lc2gpO1xuICAgICAgICB0aGlzLmFjdGl2ZVRpbWVEb21lID0geyBwb3M6IGRvbWVQb3MsIG1lc2g6IGRvbWVNZXNoLCB0dGw6IDQuOCB9O1xuXG4gICAgICAgIC8vIFJld2luZCBwbGF5ZXIgdG8gfjIuNXMgYWdvXG4gICAgICAgIGlmIChwbGF5ZXIuaGlzdG9yeS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgY29uc3QgaWR4QmFjayA9IE1hdGgubWF4KDAsIHBsYXllci5oaXN0b3J5Lmxlbmd0aCAtIDI0KTtcbiAgICAgICAgICBjb25zdCBzYW1wbGUgPSBwbGF5ZXIuaGlzdG9yeVtpZHhCYWNrXTtcbiAgICAgICAgICBwbGF5ZXIucG9zLmNvcHkoc2FtcGxlLnBvcyk7XG4gICAgICAgICAgcGxheWVyLmhwID0gTWF0aC5taW4ocGxheWVyLm1heEhwLCBNYXRoLm1heChwbGF5ZXIuaHAsIHNhbXBsZS5ocCkpO1xuICAgICAgICAgIHBsYXllci5zeW5jVHJhbnNmb3JtKCk7XG4gICAgICAgIH1cbiAgICAgICAgY2FsbGJhY2tzLm9uU2hvY2t3YXZlKHBsYXllci5wb3MsIDB4ZmZkMjRjLCAxMik7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBjYXNlIDU6IHtcbiAgICAgICAgLy8gUEhBU0UgREFTSDogSW5zdGFudCBibGluayBmb3J3YXJkICsgaW52dWxuICsgZGFtYWdlIGFsb25nIHBhdGhcbiAgICAgICAgY29uc3Qgc3RhcnRQb3MgPSBwbGF5ZXIucG9zLmNsb25lKCk7XG4gICAgICAgIGNvbnN0IGRhc2hEaXN0ID0gMTEuMDtcbiAgICAgICAgY29uc3QgdGFyZ2V0ID0gcGxheWVyLnBvcy5jbG9uZSgpLmFkZFNjYWxlZFZlY3Rvcihmd2QsIGRhc2hEaXN0KTtcbiAgICAgICAgcGxheWVyLnBvcy54ID0gdGFyZ2V0Lng7XG4gICAgICAgIHBsYXllci5wb3MueiA9IHRhcmdldC56O1xuICAgICAgICBwbGF5ZXIuaW52dWxuVGltZXIgPSBNYXRoLm1heChwbGF5ZXIuaW52dWxuVGltZXIsIDAuNTUpO1xuICAgICAgICBwbGF5ZXIuc3luY1RyYW5zZm9ybSgpO1xuXG4gICAgICAgIGlmIChlbmVtaWVzKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBlIG9mIGVuZW1pZXMuZW5lbWllcykge1xuICAgICAgICAgICAgaWYgKGUuZGVhZCkgY29udGludWU7XG4gICAgICAgICAgICAvLyBEaXN0YW5jZSB0byBkYXNoIHNlZ21lbnRcbiAgICAgICAgICAgIGNvbnN0IG1pZCA9IHN0YXJ0UG9zLmNsb25lKCkubGVycChwbGF5ZXIucG9zLCAwLjUpO1xuICAgICAgICAgICAgaWYgKGUucG9zLmRpc3RhbmNlVG8obWlkKSA8IDYuMikge1xuICAgICAgICAgICAgICBjb25zdCBraWxsZWQgPSBlbmVtaWVzLmRhbWFnZUVuZW15KGUsIDI2ICogZG1nTXVsdCwgZndkLCA5KTtcbiAgICAgICAgICAgICAgaWYgKGtpbGxlZCkgY2FsbGJhY2tzLm9uRW5lbXlLaWxsZWQoZS5raW5kLCBlLnBvcyk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShzdGFydFBvcywgMHg1MmY3ZmYsIDMuMik7XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShwbGF5ZXIucG9zLCAweDUyZjdmZiwgNC40KTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgNjoge1xuICAgICAgICAvLyBFTkVSR1kgU0hJRUxEOiBQcm90ZWN0aXZlIGJhcnJpZXIgYWJzb3JiaW5nIDgwIGRhbWFnZSAmIGJsb2NraW5nIGluZmVjdGlvblxuICAgICAgICBwbGF5ZXIuc2hpZWxkSHAgPSA4NTtcbiAgICAgICAgcGxheWVyLnNoaWVsZFRpbWVyID0gNi41O1xuICAgICAgICBjYWxsYmFja3Mub25TaG9ja3dhdmUocGxheWVyLnBvcywgMHgzMmY1OWIsIDQuNSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBjYXNlIDc6IHtcbiAgICAgICAgLy8gQVJDSElURUNUOiBTcGF3biBhIHNvbGlkIGhhcmQtbGlnaHQgcGxhdGZvcm0gYWhlYWQgb2YgcGxheWVyXG4gICAgICAgIGNvbnN0IHBQb3MgPSBwbGF5ZXIucG9zLmNsb25lKCkuYWRkU2NhbGVkVmVjdG9yKGZ3ZCwgNC4yKTtcbiAgICAgICAgY29uc3QgcHkgPSBNYXRoLm1heCgxLjIsIHBsYXllci5wb3MueSArIDEuMik7XG4gICAgICAgIGNvbnN0IHcgPSA0LjQ7XG4gICAgICAgIGNvbnN0IGggPSAwLjU1O1xuICAgICAgICBjb25zdCBkID0gNC40O1xuICAgICAgICBjb25zdCBtYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgICAgIGNvbG9yOiAweDM5YThmZixcbiAgICAgICAgICBlbWlzc2l2ZTogMHgyZGUyZmYsXG4gICAgICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDEuMjUsXG4gICAgICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICAgICAgb3BhY2l0eTogMC43MixcbiAgICAgICAgICByb3VnaG5lc3M6IDAuMixcbiAgICAgICAgICBtZXRhbG5lc3M6IDAuNCxcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IG1lc2ggPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQm94R2VvbWV0cnkodywgaCwgZCksIG1hdCk7XG4gICAgICAgIG1lc2gucG9zaXRpb24uc2V0KHBQb3MueCwgcHksIHBQb3Mueik7XG4gICAgICAgIG1lc2guY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICAgIG1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgICAgIHRoaXMuZ3JvdXAuYWRkKG1lc2gpO1xuXG4gICAgICAgIHRoaXMuYXJjaGl0ZWN0QmxvY2tzLnB1c2goe1xuICAgICAgICAgIG1lc2gsXG4gICAgICAgICAgbWluWDogcFBvcy54IC0gdyAqIDAuNSxcbiAgICAgICAgICBtYXhYOiBwUG9zLnggKyB3ICogMC41LFxuICAgICAgICAgIG1pblo6IHBQb3MueiAtIGQgKiAwLjUsXG4gICAgICAgICAgbWF4WjogcFBvcy56ICsgZCAqIDAuNSxcbiAgICAgICAgICB0b3BZOiBweSArIGggKiAwLjUsXG4gICAgICAgICAgdHRsOiAxNCxcbiAgICAgICAgfSk7XG4gICAgICAgIGlmICh0aGlzLmFyY2hpdGVjdEJsb2Nrcy5sZW5ndGggPiA0KSB7XG4gICAgICAgICAgY29uc3Qgb2xkID0gdGhpcy5hcmNoaXRlY3RCbG9ja3Muc2hpZnQoKSE7XG4gICAgICAgICAgdGhpcy5ncm91cC5yZW1vdmUob2xkLm1lc2gpO1xuICAgICAgICB9XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShuZXcgVEhSRUUuVmVjdG9yMyhwUG9zLngsIHB5LCBwUG9zLnopLCAweDYzYjhmZiwgNC41KTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgODoge1xuICAgICAgICAvLyBGUkFDVFVSRSBTVVJHRTogT3ZlcmNoYXJnZSBidWZmIGZvciA4c1xuICAgICAgICBwbGF5ZXIuc3VyZ2VUaW1lciA9IDguMDtcbiAgICAgICAgcGxheWVyLnN0YW1pbmEgPSAxMDA7XG4gICAgICAgIGNhbGxiYWNrcy5vblNob2Nrd2F2ZShwbGF5ZXIucG9zLCAweGZmOGEyYiwgOS41KTtcbiAgICAgICAgY2FsbGJhY2tzLm9uQ2FtZXJhU2hha2UoMC40Mik7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZShcbiAgICBkdDogbnVtYmVyLFxuICAgIHBsYXllcjogUGxheWVyQ29udHJvbGxlcixcbiAgICBkZWJyaXM6IFBoeXNpY3NEZWJyaXNbXSxcbiAgICBlbmVtaWVzOiBFbmVteU1hbmFnZXIgfCBudWxsLFxuICAgIG9uRW5lbXlLaWxsZWQ6IChraW5kOiBzdHJpbmcsIHBvczogVEhSRUUuVmVjdG9yMykgPT4gdm9pZCxcbiAgICBvblBvcnRhbFRlbGVwb3J0OiAoKSA9PiB2b2lkXG4gICk6IHZvaWQge1xuICAgIC8vIFRpY2sgY29vbGRvd25zXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmNvb2xkb3ducy5sZW5ndGg7IGkrKykge1xuICAgICAgaWYgKHRoaXMuY29vbGRvd25zW2ldID4gMCkge1xuICAgICAgICB0aGlzLmNvb2xkb3duc1tpXSA9IE1hdGgubWF4KDAsIHRoaXMuY29vbGRvd25zW2ldIC0gZHQpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBBcmNoaXRlY3QgYmxvY2tzXG4gICAgZm9yIChsZXQgaSA9IHRoaXMuYXJjaGl0ZWN0QmxvY2tzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBiID0gdGhpcy5hcmNoaXRlY3RCbG9ja3NbaV07XG4gICAgICBiLnR0bCAtPSBkdDtcbiAgICAgIGlmIChiLnR0bCA8PSAwKSB7XG4gICAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKGIubWVzaCk7XG4gICAgICAgIChiLm1lc2gubWF0ZXJpYWwgYXMgVEhSRUUuTWF0ZXJpYWwpLmRpc3Bvc2UoKTtcbiAgICAgICAgdGhpcy5hcmNoaXRlY3RCbG9ja3Muc3BsaWNlKGksIDEpO1xuICAgICAgfSBlbHNlIGlmIChiLnR0bCA8IDIuMCkge1xuICAgICAgICAoYi5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKS5vcGFjaXR5ID0gKGIudHRsIC8gMi4wKSAqIDAuNzI7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gVXBkYXRlIFJpZnQgUG9ydGFsICYgVGVsZXBvcnRhdGlvblxuICAgIGlmICh0aGlzLmFjdGl2ZVBvcnRhbCkge1xuICAgICAgY29uc3QgcCA9IHRoaXMuYWN0aXZlUG9ydGFsO1xuICAgICAgcC50dGwgLT0gZHQ7XG4gICAgICBwLnRlbGVwb3J0Q29vbGRvd24gPSBNYXRoLm1heCgwLCBwLnRlbGVwb3J0Q29vbGRvd24gLSBkdCk7XG4gICAgICBwLmVudHJ5TWVzaC5yb3RhdGlvbi56ICs9IGR0ICogMy4yO1xuICAgICAgcC5leGl0TWVzaC5yb3RhdGlvbi56IC09IGR0ICogMy4yO1xuXG4gICAgICBpZiAocC50ZWxlcG9ydENvb2xkb3duIDw9IDApIHtcbiAgICAgICAgY29uc3QgZEVudHJ5ID0gTWF0aC5oeXBvdChwbGF5ZXIucG9zLnggLSBwLmVudHJ5UG9zLngsIHBsYXllci5wb3MueiAtIHAuZW50cnlQb3Mueik7XG4gICAgICAgIGNvbnN0IGRFeGl0ID0gTWF0aC5oeXBvdChwbGF5ZXIucG9zLnggLSBwLmV4aXRQb3MueCwgcGxheWVyLnBvcy56IC0gcC5leGl0UG9zLnopO1xuICAgICAgICBpZiAoZEVudHJ5IDwgMS42NSkge1xuICAgICAgICAgIHBsYXllci5wb3MueCA9IHAuZXhpdFBvcy54O1xuICAgICAgICAgIHBsYXllci5wb3MueiA9IHAuZXhpdFBvcy56O1xuICAgICAgICAgIHBsYXllci5zeW5jVHJhbnNmb3JtKCk7XG4gICAgICAgICAgcC50ZWxlcG9ydENvb2xkb3duID0gMS4xO1xuICAgICAgICAgIG9uUG9ydGFsVGVsZXBvcnQoKTtcbiAgICAgICAgfSBlbHNlIGlmIChkRXhpdCA8IDEuNjUpIHtcbiAgICAgICAgICBwbGF5ZXIucG9zLnggPSBwLmVudHJ5UG9zLng7XG4gICAgICAgICAgcGxheWVyLnBvcy56ID0gcC5lbnRyeVBvcy56O1xuICAgICAgICAgIHBsYXllci5zeW5jVHJhbnNmb3JtKCk7XG4gICAgICAgICAgcC50ZWxlcG9ydENvb2xkb3duID0gMS4xO1xuICAgICAgICAgIG9uUG9ydGFsVGVsZXBvcnQoKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBSZWRpcmVjdCBtb3ZpbmcgZGVicmlzIHRocm91Z2ggUmlmdCBQb3J0YWwhXG4gICAgICBmb3IgKGNvbnN0IGQgb2YgZGVicmlzKSB7XG4gICAgICAgIGlmIChkLnZlbC5sZW5ndGhTcSgpID4gNCkge1xuICAgICAgICAgIGNvbnN0IGRFbnRyeSA9IE1hdGguaHlwb3QoZC5tZXNoLnBvc2l0aW9uLnggLSBwLmVudHJ5UG9zLngsIGQubWVzaC5wb3NpdGlvbi56IC0gcC5lbnRyeVBvcy56KTtcbiAgICAgICAgICBpZiAoZEVudHJ5IDwgMi4wKSB7XG4gICAgICAgICAgICBkLm1lc2gucG9zaXRpb24uc2V0KHAuZXhpdFBvcy54LCBNYXRoLm1heCgxLjIsIGQubWVzaC5wb3NpdGlvbi55KSwgcC5leGl0UG9zLnopO1xuICAgICAgICAgICAgZC50aHJvd25CeVBsYXllciA9IHRydWU7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChwLnR0bCA8PSAwKSB7XG4gICAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKHAuZW50cnlNZXNoKTtcbiAgICAgICAgdGhpcy5ncm91cC5yZW1vdmUocC5leGl0TWVzaCk7XG4gICAgICAgIHRoaXMuYWN0aXZlUG9ydGFsID0gbnVsbDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBVcGRhdGUgVGltZSBFY2hvIGRvbWVcbiAgICBpZiAodGhpcy5hY3RpdmVUaW1lRG9tZSkge1xuICAgICAgdGhpcy5hY3RpdmVUaW1lRG9tZS50dGwgLT0gZHQ7XG4gICAgICB0aGlzLmFjdGl2ZVRpbWVEb21lLm1lc2gucm90YXRpb24ueSArPSBkdCAqIDAuNjU7XG4gICAgICBpZiAodGhpcy5hY3RpdmVUaW1lRG9tZS50dGwgPD0gMCkge1xuICAgICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmFjdGl2ZVRpbWVEb21lLm1lc2gpO1xuICAgICAgICAodGhpcy5hY3RpdmVUaW1lRG9tZS5tZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1hdGVyaWFsKS5kaXNwb3NlKCk7XG4gICAgICAgIHRoaXMuYWN0aXZlVGltZURvbWUgPSBudWxsO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBHcmF2aXR5IFNoaWZ0IFZGWFxuICAgIGZvciAobGV0IGkgPSB0aGlzLmdyYXZpdHlWZngubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IGd2ID0gdGhpcy5ncmF2aXR5VmZ4W2ldO1xuICAgICAgZ3YudHRsIC09IGR0O1xuICAgICAgZ3YubWVzaC5yb3RhdGlvbi55ICs9IGR0ICogMS40O1xuICAgICAgZ3YubWVzaC5yb3RhdGlvbi54IC09IGR0ICogMC45O1xuICAgICAgaWYgKGd2LnR0bCA8PSAwKSB7XG4gICAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKGd2Lm1lc2gpO1xuICAgICAgICAoZ3YubWVzaC5tYXRlcmlhbCBhcyBUSFJFRS5NYXRlcmlhbCkuZGlzcG9zZSgpO1xuICAgICAgICB0aGlzLmdyYXZpdHlWZnguc3BsaWNlKGksIDEpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFBoeXNpY3MgRGVicmlzIFNpbXVsYXRpb24gKyBLaW5ldGljIENvbWJvIERhbWFnZVxuICAgIGZvciAoY29uc3QgZCBvZiBkZWJyaXMpIHtcbiAgICAgIGlmIChkLmxpZnRlZFRpbWVyID4gMCkge1xuICAgICAgICBkLmxpZnRlZFRpbWVyIC09IGR0O1xuICAgICAgICBkLm1lc2gucG9zaXRpb24ueSA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGQubWVzaC5wb3NpdGlvbi55LCA0LjQsIE1hdGgubWluKDEsIGR0ICogNCkpO1xuICAgICAgICBkLm1lc2gucm90YXRpb24ueCArPSBkLnJvdFZlbC54ICogZHQ7XG4gICAgICAgIGQubWVzaC5yb3RhdGlvbi55ICs9IGQucm90VmVsLnkgKiBkdDtcbiAgICAgICAgaWYgKGQubGlmdGVkVGltZXIgPD0gMCkge1xuICAgICAgICAgIGQudmVsLnkgPSAtMTg7IC8vIFNsYW0hXG4gICAgICAgIH1cbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGQudmVsLnkgLT0gMjQgKiBkdDtcbiAgICAgIGQubWVzaC5wb3NpdGlvbi5hZGRTY2FsZWRWZWN0b3IoZC52ZWwsIGR0KTtcbiAgICAgIGQubWVzaC5yb3RhdGlvbi54ICs9IGQucm90VmVsLnggKiBkdDtcbiAgICAgIGQubWVzaC5yb3RhdGlvbi55ICs9IGQucm90VmVsLnkgKiBkdDtcbiAgICAgIGQubWVzaC5yb3RhdGlvbi56ICs9IGQucm90VmVsLnogKiBkdDtcblxuICAgICAgaWYgKGQubWVzaC5wb3NpdGlvbi55IDwgZC5yYWRpdXMpIHtcbiAgICAgICAgZC5tZXNoLnBvc2l0aW9uLnkgPSBkLnJhZGl1cztcbiAgICAgICAgaWYgKE1hdGguYWJzKGQudmVsLnkpID4gMy41KSB7XG4gICAgICAgICAgZC52ZWwueSA9IC1kLnZlbC55ICogMC4zMjtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBkLnZlbC55ID0gMDtcbiAgICAgICAgfVxuICAgICAgICBkLnZlbC54ICo9IE1hdGgubWF4KDAsIDEgLSBkdCAqIDQuNSk7XG4gICAgICAgIGQudmVsLnogKj0gTWF0aC5tYXgoMCwgMSAtIGR0ICogNC41KTtcbiAgICAgICAgZC5yb3RWZWwubXVsdGlwbHlTY2FsYXIoTWF0aC5tYXgoMCwgMSAtIGR0ICogNC41KSk7XG4gICAgICAgIGlmIChkLnZlbC5sZW5ndGhTcSgpIDwgMS41KSBkLnRocm93bkJ5UGxheWVyID0gZmFsc2U7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGtpbmV0aWMgZGVicmlzIGltcGFjdCBvbiBlbmVtaWVzIVxuICAgICAgaWYgKGVuZW1pZXMgJiYgZC50aHJvd25CeVBsYXllciAmJiBkLnZlbC5sZW5ndGhTcSgpID4gMTYpIHtcbiAgICAgICAgZm9yIChjb25zdCBlIG9mIGVuZW1pZXMuZW5lbWllcykge1xuICAgICAgICAgIGlmIChlLmRlYWQpIGNvbnRpbnVlO1xuICAgICAgICAgIGNvbnN0IGRpc3QgPSBNYXRoLmh5cG90KGQubWVzaC5wb3NpdGlvbi54IC0gZS5wb3MueCwgZC5tZXNoLnBvc2l0aW9uLnogLSBlLnBvcy56KTtcbiAgICAgICAgICBpZiAoZGlzdCA8IGUucmFkaXVzICsgZC5yYWRpdXMgKyAwLjUgJiYgZC5tZXNoLnBvc2l0aW9uLnkgPCAoZS5raW5kID09PSAnYmVoZW1vdGgnID8gNyA6IDMpKSB7XG4gICAgICAgICAgICBjb25zdCBraWxsZWQgPSBlbmVtaWVzLmRhbWFnZUVuZW15KGUsIGUua2luZCA9PT0gJ2JlaGVtb3RoJyA/IDY4IDogNDgsIGQudmVsLmNsb25lKCkubm9ybWFsaXplKCksIDEyKTtcbiAgICAgICAgICAgIGQudmVsLm11bHRpcGx5U2NhbGFyKC0wLjM1KTtcbiAgICAgICAgICAgIGQudGhyb3duQnlQbGF5ZXIgPSBmYWxzZTtcbiAgICAgICAgICAgIGlmIChraWxsZWQpIG9uRW5lbXlLaWxsZWQoZS5raW5kLCBlLnBvcyk7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBBQklMSVRJRVMsIENPTU1BTkRFUl9ESUFMT0dVRSwgRVZPTFVUSU9OX1BBVEhTLCBTVE9SWV9DSEFQVEVSUywgV09STERTIH0gZnJvbSAnLi4vY29yZS9kYXRhLmpzJztcbmltcG9ydCB0eXBlIHsgRXZvbHV0aW9uUGF0aCwgR2FtZVNldHRpbmdzLCBJbmZlY3Rpb25TdGFnZSwgTWlzc2lvblBoYXNlLCBTYXZlRGF0YSwgV29ybGRJZCB9IGZyb20gJy4uL3R5cGVzLmpzJztcblxuZXhwb3J0IGludGVyZmFjZSBIdWRDYWxsYmFja3Mge1xuICBvblBsYXlIYXZlbjogKCkgPT4gdm9pZDtcbiAgb25EZXBsb3lJbXBhY3Q6ICgpID0+IHZvaWQ7XG4gIG9uU2VsZWN0UGF0aDogKHBhdGg6IEV2b2x1dGlvblBhdGgpID0+IHZvaWQ7XG4gIG9uVXBkYXRlU2V0dGluZ3M6IChwYXRjaDogUGFydGlhbDxHYW1lU2V0dGluZ3M+KSA9PiB2b2lkO1xuICBvblJlc2V0U2F2ZTogKCkgPT4gdm9pZDtcbiAgb25Ub2dnbGVNdXRlOiAoKSA9PiBib29sZWFuO1xuICBvblBhdXNlOiAoKSA9PiB2b2lkO1xuICBvblJlc3VtZTogKCkgPT4gdm9pZDtcbiAgb25SZXR1cm5Ub01lbnU6ICgpID0+IHZvaWQ7XG4gIG9uUmV0cnlJbXBhY3Q6ICgpID0+IHZvaWQ7XG4gIG9uQ2FzdEFiaWxpdHk6IChzbG90OiBudW1iZXIpID0+IHZvaWQ7XG4gIG9uSW50ZXJhY3RDbGljazogKCkgPT4gdm9pZDtcbiAgb25VaUNsaWNrOiAoKSA9PiB2b2lkO1xufVxuXG5leHBvcnQgY2xhc3MgSHVkTWFuYWdlciB7XG4gIHByaXZhdGUgbG9hZGluZ0dhdGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbG9hZGluZy1nYXRlJykhO1xuICBwcml2YXRlIG1haW5NZW51ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ21haW4tbWVudScpITtcbiAgcHJpdmF0ZSBodWQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkJykhO1xuICBwcml2YXRlIG1vZGFsQmFja2Ryb3AgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbW9kYWwtYmFja2Ryb3AnKSE7XG4gIHByaXZhdGUgbW9kYWxDb250ZW50ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ21vZGFsLWNvbnRlbnQnKSE7XG4gIHByaXZhdGUgZGlhbG9ndWVCb3ggPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGlhbG9ndWUtYm94JykhO1xuXG4gIHByaXZhdGUgaW5mVmlnbmV0dGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW5mZWN0aW9uLXZpZ25ldHRlJykhO1xuICBwcml2YXRlIGRhbWFnZUZsYXNoID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RhbWFnZS1mbGFzaCcpITtcbiAgcHJpdmF0ZSBzdXJnZVZpZ25ldHRlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3N1cmdlLXZpZ25ldHRlJykhO1xuXG4gIHByaXZhdGUgY3Jvc3NoYWlyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2Nyb3NzaGFpcicpITtcbiAgcHJpdmF0ZSBhbGVydEJhbm5lciA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdhbGVydC1iYW5uZXInKSE7XG4gIHByaXZhdGUgaW50ZXJhY3RQcm9tcHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW50ZXJhY3QtcHJvbXB0JykhO1xuICBwcml2YXRlIHJlbGF5V3JhcCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyZWxheS1wcm9ncmVzcy13cmFwJykhO1xuICBwcml2YXRlIHJlbGF5RmlsbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyZWxheS1maWxsJykhO1xuICBwcml2YXRlIGJvc3NCYXJXcmFwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2Jvc3MtYmFyLXdyYXAnKSE7XG4gIHByaXZhdGUgYm9zc0JhckZpbGwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYm9zcy1iYXItZmlsbCcpITtcbiAgcHJpdmF0ZSBib3NzSHBUZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2Jvc3MtaHAtdGV4dCcpITtcblxuICBwcml2YXRlIGhwRmlsbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdocC1maWxsJykhO1xuICBwcml2YXRlIGhwVmFsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2hwLXZhbCcpITtcbiAgcHJpdmF0ZSBzdGFtRmlsbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGFtLWZpbGwnKSE7XG4gIHByaXZhdGUgc3RhbVZhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGFtLXZhbCcpITtcbiAgcHJpdmF0ZSBlbmVyZ3lGaWxsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZXJneS1maWxsJykhO1xuICBwcml2YXRlIGVuZXJneVZhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlbmVyZ3ktdmFsJykhO1xuICBwcml2YXRlIGluZkZpbGwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW5mLWZpbGwnKSE7XG4gIHByaXZhdGUgaW5mVmFsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2luZi12YWwnKSE7XG4gIHByaXZhdGUgaW5mU3RhZ2VMYWJlbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdpbmYtc3RhZ2UtbGFiZWwnKSE7XG5cbiAgcHJpdmF0ZSB3b3JsZExhYmVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC13b3JsZC1sYWJlbCcpITtcbiAgcHJpdmF0ZSBvYmpUaXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtb2JqLXRpdGxlJykhO1xuICBwcml2YXRlIG9ialN1YiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtb2JqLXN1YicpITtcbiAgcHJpdmF0ZSBjb21wYXNzSGVhZGluZyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjb21wYXNzLWhlYWRpbmcnKSE7XG4gIHByaXZhdGUgY29tcGFzc1RhcmdldCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjb21wYXNzLXRhcmdldCcpITtcbiAgcHJpdmF0ZSB3YXZlVGFnID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC13YXZlLXRhZycpITtcbiAgcHJpdmF0ZSBzY29yZUVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1zY29yZScpITtcbiAgcHJpdmF0ZSBsZXZlbEVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1sZXZlbCcpITtcbiAgcHJpdmF0ZSBtdXRlQnRuID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1idG4tbXV0ZScpITtcblxuICBwcml2YXRlIGFiaWxpdHlTbG90czogSFRNTEVsZW1lbnRbXSA9IFtdO1xuICBwcml2YXRlIGFiaWxpdHlDZE1hc2tzOiBIVE1MRWxlbWVudFtdID0gW107XG5cbiAgcHJpdmF0ZSBkaWFsb2d1ZUluZGV4ID0gMDtcbiAgcHJpdmF0ZSBhbGVydFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBjYjogSHVkQ2FsbGJhY2tzO1xuXG4gIGNvbnN0cnVjdG9yKGNiOiBIdWRDYWxsYmFja3MpIHtcbiAgICB0aGlzLmNiID0gY2I7XG4gICAgdGhpcy5idWlsZEFiaWxpdHlCYXIoKTtcbiAgICB0aGlzLmJpbmRTdGF0aWNCdXR0b25zKCk7XG4gICAgdGhpcy5hZGFwdENvcHlGb3JQb2ludGVyKCk7XG4gIH1cblxuICBwcml2YXRlIGFkYXB0Q29weUZvclBvaW50ZXIoKTogdm9pZCB7XG4gICAgY29uc3QgY29hcnNlID0gd2luZG93Lm1hdGNoTWVkaWE/LignKHBvaW50ZXI6IGNvYXJzZSknKS5tYXRjaGVzO1xuICAgIGlmIChjb2Fyc2UpIHtcbiAgICAgIGNvbnN0IHRpcCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdtZW51LWNvbnRyb2xzLXRpcCcpO1xuICAgICAgaWYgKHRpcCkge1xuICAgICAgICB0aXAudGV4dENvbnRlbnQgPSAnVmlydHVhbCBQYWQgTW92ZSBcdTIwMjIgRHJhZyBMb29rIFx1MjAyMiBUYXAgQWJpbGl0eSBTbG90cyBcdTIwMjIgVGFwIEludGVyYWN0IFByb21wdCc7XG4gICAgICB9XG4gICAgICBjb25zdCBoaW50ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1jb250cm9scy1oaW50Jyk7XG4gICAgICBpZiAoaGludCkgaGludC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkQWJpbGl0eUJhcigpOiB2b2lkIHtcbiAgICBjb25zdCBiYXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYWJpbGl0aWVzLWJhcicpITtcbiAgICBiYXIuaW5uZXJIVE1MID0gJyc7XG4gICAgdGhpcy5hYmlsaXR5U2xvdHMgPSBbXTtcbiAgICB0aGlzLmFiaWxpdHlDZE1hc2tzID0gW107XG4gICAgZm9yIChjb25zdCBhYiBvZiBBQklMSVRJRVMpIHtcbiAgICAgIGNvbnN0IHNsb3QgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgIHNsb3QudHlwZSA9ICdidXR0b24nO1xuICAgICAgc2xvdC5jbGFzc05hbWUgPSAnYWJpbGl0eS1zbG90JztcbiAgICAgIHNsb3QudGl0bGUgPSBgJHthYi5uYW1lfSAoJHthYi5lbmVyZ3lDb3N0fSBFbmVyZ3kpOiAke2FiLmRlc2NyaXB0aW9ufWA7XG4gICAgICBzbG90LmlubmVySFRNTCA9IGBcbiAgICAgICAgPHNwYW4gY2xhc3M9XCJhYi1rZXlcIj4ke2FiLmtleUxhYmVsfTwvc3Bhbj5cbiAgICAgICAgPHNwYW4gY2xhc3M9XCJhYi1pY29uXCIgc3R5bGU9XCJjb2xvcjoke2FiLmNvbG9yfVwiPiR7YWIuaWNvbn08L3NwYW4+XG4gICAgICAgIDxzcGFuIGNsYXNzPVwiYWItbmFtZVwiPiR7YWIuc2hvcnROYW1lfTwvc3Bhbj5cbiAgICAgICAgPHNwYW4gY2xhc3M9XCJhYi1jZC1tYXNrIGhpZGRlblwiPjwvc3Bhbj5cbiAgICAgIGA7XG4gICAgICBzbG90LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgICAgdGhpcy5jYi5vbkNhc3RBYmlsaXR5KGFiLmlkKTtcbiAgICAgIH0pO1xuICAgICAgYmFyLmFwcGVuZENoaWxkKHNsb3QpO1xuICAgICAgdGhpcy5hYmlsaXR5U2xvdHMucHVzaChzbG90KTtcbiAgICAgIHRoaXMuYWJpbGl0eUNkTWFza3MucHVzaChzbG90LnF1ZXJ5U2VsZWN0b3IoJy5hYi1jZC1tYXNrJykgYXMgSFRNTEVsZW1lbnQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYmluZFN0YXRpY0J1dHRvbnMoKTogdm9pZCB7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1wbGF5JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYi5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMuY2Iub25QbGF5SGF2ZW4oKTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXF1aWNrLWltcGFjdCcpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLmNiLm9uRGVwbG95SW1wYWN0KCk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1zdG9yeScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLm9wZW5TdG9yeU1vZGFsKCk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi13b3JsZHMnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNiLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5vcGVuV29ybGRzTW9kYWwoKTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWNoYXJhY3RlcicpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLm9wZW5DaGFyYWN0ZXJNb2RhbCh0aGlzLmxhc3RTYXZlKTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXNldHRpbmdzJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYi5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMub3BlblNldHRpbmdzTW9kYWwodGhpcy5sYXN0U2F2ZS5zZXR0aW5ncyk7XG4gICAgfSk7XG5cbiAgICB0aGlzLm11dGVCdG4uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBjb25zdCBtdXRlZCA9IHRoaXMuY2Iub25Ub2dnbGVNdXRlKCk7XG4gICAgICB0aGlzLm11dGVCdG4udGV4dENvbnRlbnQgPSBtdXRlZCA/ICdTRlg6IE9GRicgOiAnU0ZYOiBPTic7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1idG4tcGF1c2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNiLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5jYi5vblBhdXNlKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmludGVyYWN0UHJvbXB0LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYi5vbkludGVyYWN0Q2xpY2soKTtcbiAgICB9KTtcblxuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkbGctbmV4dCcpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLmFkdmFuY2VEaWFsb2d1ZSgpO1xuICAgIH0pO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkbGctZGVwbG95JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYi5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMuY2xvc2VEaWFsb2d1ZSgpO1xuICAgICAgdGhpcy5jYi5vbkRlcGxveUltcGFjdCgpO1xuICAgIH0pO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkbGctY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNiLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5jbG9zZURpYWxvZ3VlKCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGxhc3RTYXZlITogU2F2ZURhdGE7XG5cbiAgcHVibGljIHNldFNhdmVEYXRhKHNhdmU6IFNhdmVEYXRhKTogdm9pZCB7XG4gICAgdGhpcy5sYXN0U2F2ZSA9IHNhdmU7XG4gICAgY29uc3QgbWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbWVudS1sZXZlbCcpO1xuICAgIGlmIChtbCkgbWwudGV4dENvbnRlbnQgPSBTdHJpbmcoc2F2ZS5sZXZlbCk7XG4gICAgY29uc3QgbWggPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbWVudS1oaWdoc2NvcmUnKTtcbiAgICBpZiAobWgpIG1oLnRleHRDb250ZW50ID0gU3RyaW5nKHNhdmUuaGlnaFNjb3JlKTtcbiAgICB0aGlzLmxldmVsRWwudGV4dENvbnRlbnQgPSBTdHJpbmcoc2F2ZS5sZXZlbCk7XG4gICAgdGhpcy5tdXRlQnRuLnRleHRDb250ZW50ID0gc2F2ZS5zZXR0aW5ncy5tdXRlZCA/ICdTRlg6IE9GRicgOiAnU0ZYOiBPTic7XG4gIH1cblxuICBwdWJsaWMgc2V0UmVhZHkoKTogdm9pZCB7XG4gICAgdGhpcy5sb2FkaW5nR2F0ZS5zZXRBdHRyaWJ1dGUoJ2RhdGEtZ2F0ZScsICdyZWFkeScpO1xuICAgIHRoaXMubG9hZGluZ0dhdGUuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gIH1cblxuICBwcml2YXRlIG1lbnVWaXNpYmxlID0gZmFsc2U7XG5cbiAgcHVibGljIHNob3dNYWluTWVudSgpOiB2b2lkIHtcbiAgICB0aGlzLm1lbnVWaXNpYmxlID0gdHJ1ZTtcbiAgICB0aGlzLm1vZGFsQmFja2Ryb3AuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgdGhpcy5jbG9zZURpYWxvZ3VlKCk7XG4gICAgdGhpcy5odWQuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgdGhpcy5jcm9zc2hhaXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgdGhpcy5tYWluTWVudS5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgfVxuXG4gIHB1YmxpYyBzaG93R2FtZXBsYXlIdWQoKTogdm9pZCB7XG4gICAgdGhpcy5tZW51VmlzaWJsZSA9IGZhbHNlO1xuICAgIHRoaXMubW9kYWxCYWNrZHJvcC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB0aGlzLm1haW5NZW51LmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIHRoaXMuaHVkLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIHRoaXMuY3Jvc3NoYWlyLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICB9XG5cbiAgcHVibGljIGlzTW9kYWxPcGVuKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiAhdGhpcy5tb2RhbEJhY2tkcm9wLmNsYXNzTGlzdC5jb250YWlucygnaGlkZGVuJyk7XG4gIH1cblxuICBwdWJsaWMgaXNEaWFsb2d1ZU9wZW4oKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuICF0aGlzLmRpYWxvZ3VlQm94LmNsYXNzTGlzdC5jb250YWlucygnaGlkZGVuJyk7XG4gIH1cblxuICBwdWJsaWMgY2xvc2VNb2RhbCgpOiB2b2lkIHtcbiAgICB0aGlzLm1vZGFsQmFja2Ryb3AuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgaWYgKHRoaXMubWVudVZpc2libGUpIHtcbiAgICAgIHRoaXMubWFpbk1lbnUuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzaG93TW9kYWwoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMubWVudVZpc2libGUpIHtcbiAgICAgIHRoaXMubWFpbk1lbnUuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgfVxuICAgIHRoaXMubW9kYWxCYWNrZHJvcC5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuRGlhbG9ndWUoKTogdm9pZCB7XG4gICAgdGhpcy5kaWFsb2d1ZUluZGV4ID0gMDtcbiAgICB0aGlzLmRpYWxvZ3VlQm94LmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIHRoaXMucmVuZGVyRGlhbG9ndWVMaW5lKCk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckRpYWxvZ3VlTGluZSgpOiB2b2lkIHtcbiAgICBjb25zdCB0ZXh0RWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGxnLXRleHQnKSE7XG4gICAgY29uc3QgbmV4dEJ0biA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkbGctbmV4dCcpITtcbiAgICBjb25zdCBkZXBsb3lCdG4gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGxnLWRlcGxveScpITtcbiAgICB0ZXh0RWwudGV4dENvbnRlbnQgPSBDT01NQU5ERVJfRElBTE9HVUVbdGhpcy5kaWFsb2d1ZUluZGV4XTtcbiAgICBjb25zdCBpc0xhc3QgPSB0aGlzLmRpYWxvZ3VlSW5kZXggPj0gQ09NTUFOREVSX0RJQUxPR1VFLmxlbmd0aCAtIDE7XG4gICAgbmV4dEJ0bi5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCBpc0xhc3QpO1xuICAgIGRlcGxveUJ0bi5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCAhaXNMYXN0KTtcbiAgfVxuXG4gIHB1YmxpYyBhZHZhbmNlRGlhbG9ndWUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuZGlhbG9ndWVJbmRleCA8IENPTU1BTkRFUl9ESUFMT0dVRS5sZW5ndGggLSAxKSB7XG4gICAgICB0aGlzLmRpYWxvZ3VlSW5kZXgrKztcbiAgICAgIHRoaXMucmVuZGVyRGlhbG9ndWVMaW5lKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuY2xvc2VEaWFsb2d1ZSgpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBjbG9zZURpYWxvZ3VlKCk6IHZvaWQge1xuICAgIHRoaXMuZGlhbG9ndWVCb3guY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gIH1cblxuICBwdWJsaWMgZmxhc2hEYW1hZ2UoKTogdm9pZCB7XG4gICAgdGhpcy5kYW1hZ2VGbGFzaC5zdHlsZS5vcGFjaXR5ID0gJzEnO1xuICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgdGhpcy5kYW1hZ2VGbGFzaC5zdHlsZS5vcGFjaXR5ID0gJzAnO1xuICAgIH0sIDE1MCk7XG4gIH1cblxuICBwdWJsaWMgc2hvd0FsZXJ0KG1lc3NhZ2U6IHN0cmluZywgZHVyYXRpb24gPSAzLjApOiB2b2lkIHtcbiAgICB0aGlzLmFsZXJ0QmFubmVyLnRleHRDb250ZW50ID0gbWVzc2FnZTtcbiAgICB0aGlzLmFsZXJ0QmFubmVyLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIHRoaXMuYWxlcnRUaW1lciA9IGR1cmF0aW9uO1xuICB9XG5cbiAgcHVibGljIG9wZW5TdG9yeU1vZGFsKCk6IHZvaWQge1xuICAgIHRoaXMubW9kYWxDb250ZW50LmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJtb2RhbC1oZWFkZXJcIj5cbiAgICAgICAgPGgyIGNsYXNzPVwibW9kYWwtdGl0bGVcIj5USEUgQUZURVJaRVJPIENIUk9OSUNMRVM8L2gyPlxuICAgICAgICA8YnV0dG9uIGlkPVwibS1jbG9zZVwiIGNsYXNzPVwiYnRuIGJ0bi1zbWFsbFwiIHR5cGU9XCJidXR0b25cIj5DTE9TRTwvYnV0dG9uPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IHN0eWxlPVwiYmFja2dyb3VuZDogcmdiYSgyNTUsMTM4LDQzLDAuMTIpOyBib3JkZXI6IDFweCBzb2xpZCB2YXIoLS1ib3JkZXItYW1iZXIpOyBwYWRkaW5nOiAxNHB4O1wiPlxuICAgICAgICA8ZGl2IHN0eWxlPVwiZm9udC1zaXplOiAxMnB4OyBsZXR0ZXItc3BhY2luZzogMC4xNmVtOyBjb2xvcjogdmFyKC0tYW1iZXIpO1wiPkFDVElWRSBNSVNTSU9OIC8vIFdPUkxEIDE6IElNUEFDVDwvZGl2PlxuICAgICAgICA8aDMgc3R5bGU9XCJtYXJnaW46IDZweCAwIDhweDsgZm9udC1zaXplOiAyMHB4O1wiPkNIQVBURVIgMTogVEhFIEZBTExJTkcgV09STEQ8L2gzPlxuICAgICAgICA8cCBzdHlsZT1cIm1hcmdpbjogMCAwIDEycHg7IGZvbnQtc2l6ZTogMTRweDsgY29sb3I6IHZhcigtLW11dGVkKTsgbGluZS1oZWlnaHQ6IDEuNTtcIj5cbiAgICAgICAgICBPcmJpdGFsIGRlYnJpcyBhbmQgU3ltYmlvdGUgc3BvcmVzIGhhdmUgdG9ybiBvcGVuIFdvcmxkIDE6IElNUEFDVC4gRGVwbG95IGZyb20gVGhlIExhc3QgSGF2ZW4sIHN0YWJpbGl6ZSB0aGUgdGhyZWUgRnJhY3R1cmUgUmVsYXlzIGFjcm9zcyB0aGUgcnVpbmVkIG1lZ2FjaXR5IHdoaWxlIHN1cnZpdmluZyBkeW5hbWljIG1ldGVvciBzaG93ZXJzLCBhbmQgZWxpbWluYXRlIHRoZSBDb2xvc3NhbCBTeW1iaW90ZSBCZWhlbW90aCBlbWVyZ2luZyBmcm9tIHRoZSBjZW50cmFsIGNyYXRlci5cbiAgICAgICAgPC9wPlxuICAgICAgICA8YnV0dG9uIGlkPVwibS1sYXVuY2gtY2gxXCIgY2xhc3M9XCJidG4gYnRuLWFtYmVyXCIgdHlwZT1cImJ1dHRvblwiPjxzcGFuPkxBVU5DSCBDSEFQVEVSIDE6IElNUEFDVDwvc3Bhbj48c3Bhbj4mIzk4ODk7PC9zcGFuPjwvYnV0dG9uPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IHN0eWxlPVwiZGlzcGxheTpncmlkOyBnYXA6OHB4O1wiPlxuICAgICAgICAke1NUT1JZX0NIQVBURVJTLm1hcChcbiAgICAgICAgICAoYykgPT4gYFxuICAgICAgICAgIDxkaXYgc3R5bGU9XCJkaXNwbGF5OmZsZXg7IGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOyBhbGlnbi1pdGVtczpjZW50ZXI7IHBhZGRpbmc6OHB4IDEycHg7IGJhY2tncm91bmQ6cmdiYSgxNiwyNCwzOCwwLjgpOyBib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xKTtcIj5cbiAgICAgICAgICAgIDxzcGFuIHN0eWxlPVwiZm9udC1zaXplOjE0cHg7IGZvbnQtd2VpZ2h0OjcwMDtcIj4ke2MudGl0bGV9PC9zcGFuPlxuICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ3b3JsZC10YWcgJHtjLnN0YXR1cyA9PT0gJ0FDVElWRSBNSVNTSU9OJyA/ICd0YWctbGl2ZScgOiAndGFnLXNvb24nfVwiPiR7Yy5zdGF0dXN9PC9zcGFuPlxuICAgICAgICAgIDwvZGl2PmBcbiAgICAgICAgKS5qb2luKCcnKX1cbiAgICAgIDwvZGl2PlxuICAgIGA7XG4gICAgdGhpcy5zaG93TW9kYWwoKTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbS1jbG9zZScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMuY2xvc2VNb2RhbCgpKTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbS1sYXVuY2gtY2gxJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jbG9zZU1vZGFsKCk7XG4gICAgICB0aGlzLmNiLm9uRGVwbG95SW1wYWN0KCk7XG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgb3Blbldvcmxkc01vZGFsKCk6IHZvaWQge1xuICAgIHRoaXMubW9kYWxDb250ZW50LmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJtb2RhbC1oZWFkZXJcIj5cbiAgICAgICAgPGgyIGNsYXNzPVwibW9kYWwtdGl0bGVcIj5GUkFDVFVSRSBESU1FTlNJT05TPC9oMj5cbiAgICAgICAgPGJ1dHRvbiBpZD1cIm0tY2xvc2VcIiBjbGFzcz1cImJ0biBidG4tc21hbGxcIiB0eXBlPVwiYnV0dG9uXCI+Q0xPU0U8L2J1dHRvbj5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cIndvcmxkLWdyaWRcIj5cbiAgICAgICAgJHtXT1JMRFMubWFwKFxuICAgICAgICAgICh3KSA9PiBgXG4gICAgICAgICAgPGRpdiBjbGFzcz1cIndvcmxkLWNhcmQgJHt3LnN0YXR1cyAhPT0gJ3VwY29taW5nJyA/ICdwbGF5YWJsZScgOiAnJ31cIj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ3b3JsZC1jYXJkLXRvcFwiPlxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cIndvcmxkLW5hbWVcIiBzdHlsZT1cImNvbG9yOiR7dy5hY2NlbnR9XCI+JHt3Lm5hbWV9PC9zcGFuPlxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cIndvcmxkLXRhZyAke3cuc3RhdHVzICE9PSAndXBjb21pbmcnID8gJ3RhZy1saXZlJyA6ICd0YWctc29vbid9XCI+XG4gICAgICAgICAgICAgICAgJHt3LnN0YXR1cyA9PT0gJ2h1YicgPyAnSFVCJyA6IHcuc3RhdHVzID09PSAncGxheWFibGUnID8gJ1BMQVlBQkxFJyA6ICdVUENPTUlORyd9XG4gICAgICAgICAgICAgIDwvc3Bhbj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBzdHlsZT1cImZvbnQtc2l6ZToxMnB4OyBjb2xvcjojZDhlNmY4O1wiPiR7dy5zdWJ0aXRsZX0gJmJ1bGw7ICR7dy5jYXRhc3Ryb3BoZX08L2Rpdj5cbiAgICAgICAgICAgIDxwIGNsYXNzPVwid29ybGQtZGVzY1wiPiR7dy5kZXNjcmlwdGlvbn08L3A+XG4gICAgICAgICAgICAke1xuICAgICAgICAgICAgICB3LmlkID09PSAnaGF2ZW4nXG4gICAgICAgICAgICAgICAgPyBgPGJ1dHRvbiBjbGFzcz1cImJ0biBidG4tc21hbGwgYnRuLXByaW1hcnkgdy1nb1wiIGRhdGEtd29ybGQ9XCJoYXZlblwiIHR5cGU9XCJidXR0b25cIj5FTlRFUiBIVUI8L2J1dHRvbj5gXG4gICAgICAgICAgICAgICAgOiB3LmlkID09PSAnaW1wYWN0J1xuICAgICAgICAgICAgICAgICAgPyBgPGJ1dHRvbiBjbGFzcz1cImJ0biBidG4tc21hbGwgYnRuLWFtYmVyIHctZ29cIiBkYXRhLXdvcmxkPVwiaW1wYWN0XCIgdHlwZT1cImJ1dHRvblwiPkRFUExPWTwvYnV0dG9uPmBcbiAgICAgICAgICAgICAgICAgIDogYDxidXR0b24gY2xhc3M9XCJidG4gYnRuLXNtYWxsXCIgZGlzYWJsZWQgc3R5bGU9XCJvcGFjaXR5OjAuNDU7IGN1cnNvcjpub3QtYWxsb3dlZDtcIiB0eXBlPVwiYnV0dG9uXCI+TE9DS0VEIERJTUVOU0lPTjwvYnV0dG9uPmBcbiAgICAgICAgICAgIH1cbiAgICAgICAgICA8L2Rpdj5gXG4gICAgICAgICkuam9pbignJyl9XG4gICAgICA8L2Rpdj5cbiAgICBgO1xuICAgIHRoaXMuc2hvd01vZGFsKCk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ20tY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLmNsb3NlTW9kYWwoKSk7XG4gICAgdGhpcy5tb2RhbENvbnRlbnQucXVlcnlTZWxlY3RvckFsbDxIVE1MQnV0dG9uRWxlbWVudD4oJy53LWdvJykuZm9yRWFjaCgoYnRuKSA9PiB7XG4gICAgICBidG4uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIGNvbnN0IHdpZCA9IGJ0bi5kYXRhc2V0LndvcmxkO1xuICAgICAgICB0aGlzLmNsb3NlTW9kYWwoKTtcbiAgICAgICAgaWYgKHdpZCA9PT0gJ2hhdmVuJykgdGhpcy5jYi5vblBsYXlIYXZlbigpO1xuICAgICAgICBlbHNlIGlmICh3aWQgPT09ICdpbXBhY3QnKSB0aGlzLmNiLm9uRGVwbG95SW1wYWN0KCk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuQ2hhcmFjdGVyTW9kYWwoc2F2ZTogU2F2ZURhdGEpOiB2b2lkIHtcbiAgICBjb25zdCB4cE5leHQgPSBzYXZlLmxldmVsICogNTAwO1xuICAgIGNvbnN0IHhwUGN0ID0gTWF0aC5taW4oMTAwLCBNYXRoLnJvdW5kKChzYXZlLnhwIC8geHBOZXh0KSAqIDEwMCkpO1xuICAgIHRoaXMubW9kYWxDb250ZW50LmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJtb2RhbC1oZWFkZXJcIj5cbiAgICAgICAgPGgyIGNsYXNzPVwibW9kYWwtdGl0bGVcIj5WQU5HVUFSRCBQUk9HUkVTU0lPTjwvaDI+XG4gICAgICAgIDxidXR0b24gaWQ9XCJtLWNsb3NlXCIgY2xhc3M9XCJidG4gYnRuLXNtYWxsXCIgdHlwZT1cImJ1dHRvblwiPkNMT1NFPC9idXR0b24+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgc3R5bGU9XCJkaXNwbGF5OmZsZXg7IGZsZXgtd3JhcDp3cmFwOyBnYXA6MTRweDsganVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47IGJhY2tncm91bmQ6cmdiYSgxNCwyMiwzNiwwLjg1KTsgcGFkZGluZzoxNHB4OyBib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xMik7XCI+XG4gICAgICAgIDxkaXY+XG4gICAgICAgICAgPGRpdiBzdHlsZT1cImZvbnQtc2l6ZToxMnB4OyBjb2xvcjp2YXIoLS1jeWFuKTsgbGV0dGVyLXNwYWNpbmc6MC4xMmVtO1wiPkxFVkVMICR7c2F2ZS5sZXZlbH0gVkFOR1VBUkQ8L2Rpdj5cbiAgICAgICAgICA8ZGl2IHN0eWxlPVwiZm9udC1zaXplOjE0cHg7IGNvbG9yOnZhcigtLW11dGVkKTsgbWFyZ2luLXRvcDo0cHg7XCI+WFA6ICR7c2F2ZS54cH0gLyAke3hwTmV4dH0gKCR7eHBQY3R9JSk8L2Rpdj5cbiAgICAgICAgPC9kaXY+XG4gICAgICAgIDxkaXYgc3R5bGU9XCJmb250LXNpemU6MTNweDsgY29sb3I6dmFyKC0tbXV0ZWQpO1wiPlxuICAgICAgICAgIFJlbGF5cyBTdGFiaWxpemVkOiA8YiBzdHlsZT1cImNvbG9yOnZhcigtLXRleHQpXCI+JHtzYXZlLnJlbGF5c1N0YWJpbGl6ZWRUb3RhbH08L2I+ICZidWxsO1xuICAgICAgICAgIEJlaGVtb3RocyBEZWZlYXRlZDogPGIgc3R5bGU9XCJjb2xvcjp2YXIoLS10ZXh0KVwiPiR7c2F2ZS5ib3NzZXNEZWZlYXRlZH08L2I+ICZidWxsO1xuICAgICAgICAgIEJlc3QgU2NvcmU6IDxiIHN0eWxlPVwiY29sb3I6dmFyKC0tYW1iZXIpXCI+JHtzYXZlLmhpZ2hTY29yZX08L2I+XG4gICAgICAgIDwvZGl2PlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IHN0eWxlPVwiZm9udC1zaXplOjEzcHg7IGxldHRlci1zcGFjaW5nOjAuMTJlbTsgY29sb3I6dmFyKC0tY3lhbik7XCI+U0VMRUNUIEVWT0xVVElPTiBQQVRIPC9kaXY+XG4gICAgICA8ZGl2IGNsYXNzPVwicGF0aC1ncmlkXCI+XG4gICAgICAgICR7KFsnaHVtYW4nLCAnZnJhY3R1cmVkJywgJ3N5bWJpb3RlJ10gYXMgRXZvbHV0aW9uUGF0aFtdKVxuICAgICAgICAgIC5tYXAoKGtleSkgPT4ge1xuICAgICAgICAgICAgY29uc3QgcCA9IEVWT0xVVElPTl9QQVRIU1trZXldO1xuICAgICAgICAgICAgcmV0dXJuIGBcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJwYXRoLWNhcmQgJHtzYXZlLmV2b2x1dGlvblBhdGggPT09IGtleSA/ICdhY3RpdmUnIDogJyd9XCIgZGF0YS1wYXRoPVwiJHtrZXl9XCI+XG4gICAgICAgICAgICAgIDxkaXYgc3R5bGU9XCJmb250LXdlaWdodDo3MDA7IGNvbG9yOiR7cC5jb2xvcn07IGZvbnQtc2l6ZToxNXB4O1wiPiR7cC5uYW1lfTwvZGl2PlxuICAgICAgICAgICAgICA8ZGl2IHN0eWxlPVwiZm9udC1zaXplOjEycHg7IGNvbG9yOnZhcigtLXRleHQpO1wiPiR7cC50aXRsZX08L2Rpdj5cbiAgICAgICAgICAgICAgPGRpdiBzdHlsZT1cImZvbnQtc2l6ZToxMnB4OyBjb2xvcjp2YXIoLS1tdXRlZCk7IG1hcmdpbi10b3A6NHB4O1wiPiR7cC5ib251c308L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PmA7XG4gICAgICAgICAgfSlcbiAgICAgICAgICAuam9pbignJyl9XG4gICAgICA8L2Rpdj5cbiAgICBgO1xuICAgIHRoaXMuc2hvd01vZGFsKCk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ20tY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLmNsb3NlTW9kYWwoKSk7XG4gICAgdGhpcy5tb2RhbENvbnRlbnQucXVlcnlTZWxlY3RvckFsbDxIVE1MRWxlbWVudD4oJy5wYXRoLWNhcmQnKS5mb3JFYWNoKChjYXJkKSA9PiB7XG4gICAgICBjYXJkLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgICBjb25zdCBwID0gY2FyZC5kYXRhc2V0LnBhdGggYXMgRXZvbHV0aW9uUGF0aDtcbiAgICAgICAgdGhpcy5jYi5vblNlbGVjdFBhdGgocCk7XG4gICAgICAgIHRoaXMub3BlbkNoYXJhY3Rlck1vZGFsKHsgLi4udGhpcy5sYXN0U2F2ZSwgZXZvbHV0aW9uUGF0aDogcCB9KTtcbiAgICAgIH0pO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIG9wZW5TZXR0aW5nc01vZGFsKHNldHRpbmdzOiBHYW1lU2V0dGluZ3MpOiB2b2lkIHtcbiAgICB0aGlzLm1vZGFsQ29udGVudC5pbm5lckhUTUwgPSBgXG4gICAgICA8ZGl2IGNsYXNzPVwibW9kYWwtaGVhZGVyXCI+XG4gICAgICAgIDxoMiBjbGFzcz1cIm1vZGFsLXRpdGxlXCI+U1lTVEVNIFNFVFRJTkdTPC9oMj5cbiAgICAgICAgPGJ1dHRvbiBpZD1cIm0tY2xvc2VcIiBjbGFzcz1cImJ0biBidG4tc21hbGxcIiB0eXBlPVwiYnV0dG9uXCI+Q0xPU0U8L2J1dHRvbj5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cInNldHRpbmctcm93XCI+XG4gICAgICAgIDxzcGFuPk11c2ljIFZvbHVtZTwvc3Bhbj5cbiAgICAgICAgPGlucHV0IGlkPVwicy1iZ21cIiB0eXBlPVwicmFuZ2VcIiBtaW49XCIwXCIgbWF4PVwiMVwiIHN0ZXA9XCIwLjA1XCIgdmFsdWU9XCIke3NldHRpbmdzLmJnbVZvbHVtZX1cIiAvPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IGNsYXNzPVwic2V0dGluZy1yb3dcIj5cbiAgICAgICAgPHNwYW4+U0ZYIFZvbHVtZTwvc3Bhbj5cbiAgICAgICAgPGlucHV0IGlkPVwicy1zZnhcIiB0eXBlPVwicmFuZ2VcIiBtaW49XCIwXCIgbWF4PVwiMVwiIHN0ZXA9XCIwLjA1XCIgdmFsdWU9XCIke3NldHRpbmdzLnNmeFZvbHVtZX1cIiAvPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IGNsYXNzPVwic2V0dGluZy1yb3dcIj5cbiAgICAgICAgPHNwYW4+TW91c2UgU2Vuc2l0aXZpdHk8L3NwYW4+XG4gICAgICAgIDxpbnB1dCBpZD1cInMtc2Vuc1wiIHR5cGU9XCJyYW5nZVwiIG1pbj1cIjAuNFwiIG1heD1cIjIuMlwiIHN0ZXA9XCIwLjFcIiB2YWx1ZT1cIiR7c2V0dGluZ3MubW91c2VTZW5zaXRpdml0eX1cIiAvPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IGNsYXNzPVwic2V0dGluZy1yb3dcIj5cbiAgICAgICAgPHNwYW4+Q2FtZXJhIEZPViAoJHtzZXR0aW5ncy5mb3Z9XHUwMEIwKTwvc3Bhbj5cbiAgICAgICAgPGlucHV0IGlkPVwicy1mb3ZcIiB0eXBlPVwicmFuZ2VcIiBtaW49XCI1MlwiIG1heD1cIjgyXCIgc3RlcD1cIjJcIiB2YWx1ZT1cIiR7c2V0dGluZ3MuZm92fVwiIC8+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJzZXR0aW5nLXJvd1wiPlxuICAgICAgICA8c3Bhbj5CbG9vbSBQb3N0LVByb2Nlc3Npbmc8L3NwYW4+XG4gICAgICAgIDxidXR0b24gaWQ9XCJzLWJsb29tXCIgY2xhc3M9XCJidG4gYnRuLXNtYWxsXCIgdHlwZT1cImJ1dHRvblwiPiR7c2V0dGluZ3MuYmxvb21FbmFibGVkID8gJ0VOQUJMRUQnIDogJ09GRid9PC9idXR0b24+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgc3R5bGU9XCJkaXNwbGF5OmZsZXg7IGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOyBtYXJnaW4tdG9wOjhweDtcIj5cbiAgICAgICAgPGJ1dHRvbiBpZD1cInMtcmVzZXRcIiBjbGFzcz1cImJ0biBidG4tc21hbGxcIiBzdHlsZT1cImJvcmRlci1jb2xvcjp2YXIoLS1jcmltc29uKTsgY29sb3I6I2ZmN2E5OTtcIiB0eXBlPVwiYnV0dG9uXCI+UkVTRVQgU0FWRSBEQVRBPC9idXR0b24+XG4gICAgICAgIDxidXR0b24gaWQ9XCJzLWRvbmVcIiBjbGFzcz1cImJ0biBidG4tc21hbGwgYnRuLXByaW1hcnlcIiB0eXBlPVwiYnV0dG9uXCI+U0FWRSAmYW1wOyBDTE9TRTwvYnV0dG9uPlxuICAgICAgPC9kaXY+XG4gICAgYDtcbiAgICB0aGlzLnNob3dNb2RhbCgpO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdtLWNsb3NlJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5jbG9zZU1vZGFsKCkpO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzLWRvbmUnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLmNsb3NlTW9kYWwoKSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3MtYmdtJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2lucHV0JywgKGUpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VcGRhdGVTZXR0aW5ncyh7IGJnbVZvbHVtZTogTnVtYmVyKChlLnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSkgfSk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Mtc2Z4JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2lucHV0JywgKGUpID0+IHtcbiAgICAgIHRoaXMuY2Iub25VcGRhdGVTZXR0aW5ncyh7IHNmeFZvbHVtZTogTnVtYmVyKChlLnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSkgfSk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Mtc2VucycpIS5hZGRFdmVudExpc3RlbmVyKCdpbnB1dCcsIChlKSA9PiB7XG4gICAgICB0aGlzLmNiLm9uVXBkYXRlU2V0dGluZ3MoeyBtb3VzZVNlbnNpdGl2aXR5OiBOdW1iZXIoKGUudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlKSB9KTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncy1mb3YnKSEuYWRkRXZlbnRMaXN0ZW5lcignaW5wdXQnLCAoZSkgPT4ge1xuICAgICAgdGhpcy5jYi5vblVwZGF0ZVNldHRpbmdzKHsgZm92OiBOdW1iZXIoKGUudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlKSB9KTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncy1ibG9vbScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlKSA9PiB7XG4gICAgICBjb25zdCBuZXh0ID0gIXRoaXMubGFzdFNhdmUuc2V0dGluZ3MuYmxvb21FbmFibGVkO1xuICAgICAgdGhpcy5jYi5vblVwZGF0ZVNldHRpbmdzKHsgYmxvb21FbmFibGVkOiBuZXh0IH0pO1xuICAgICAgKGUudGFyZ2V0IGFzIEhUTUxCdXR0b25FbGVtZW50KS50ZXh0Q29udGVudCA9IG5leHQgPyAnRU5BQkxFRCcgOiAnT0ZGJztcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncy1yZXNldCcpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2Iub25SZXNldFNhdmUoKTtcbiAgICAgIHRoaXMuY2xvc2VNb2RhbCgpO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIG9wZW5QYXVzZU1vZGFsKHdvcmxkOiBXb3JsZElkKTogdm9pZCB7XG4gICAgdGhpcy5tb2RhbENvbnRlbnQuaW5uZXJIVE1MID0gYFxuICAgICAgPGRpdiBjbGFzcz1cIm1vZGFsLWhlYWRlclwiPlxuICAgICAgICA8aDIgY2xhc3M9XCJtb2RhbC10aXRsZVwiPlBBVVNFRCBcdTIwMTQgJHt3b3JsZCA9PT0gJ2hhdmVuJyA/ICdUSEUgTEFTVCBIQVZFTicgOiAnV09STEQgMTogSU1QQUNUJ308L2gyPlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IHN0eWxlPVwiZGlzcGxheTpncmlkOyBnYXA6MTBweDsgbWF4LXdpZHRoOjM0MHB4OyBtYXJnaW46MCBhdXRvOyB3aWR0aDoxMDAlO1wiPlxuICAgICAgICA8YnV0dG9uIGlkPVwicC1yZXN1bWVcIiBjbGFzcz1cImJ0biBidG4tcHJpbWFyeVwiIHR5cGU9XCJidXR0b25cIj48c3Bhbj5SRVNVTUU8L3NwYW4+PHNwYW4+JiM5NjU0Ozwvc3Bhbj48L2J1dHRvbj5cbiAgICAgICAgJHtcbiAgICAgICAgICB3b3JsZCA9PT0gJ2hhdmVuJ1xuICAgICAgICAgICAgPyBgPGJ1dHRvbiBpZD1cInAtZGVwbG95XCIgY2xhc3M9XCJidG4gYnRuLWFtYmVyXCIgdHlwZT1cImJ1dHRvblwiPjxzcGFuPkRFUExPWSBUTyBJTVBBQ1Q8L3NwYW4+PHNwYW4+JiM5ODg5Ozwvc3Bhbj48L2J1dHRvbj5gXG4gICAgICAgICAgICA6IGA8YnV0dG9uIGlkPVwicC1oYXZlblwiIGNsYXNzPVwiYnRuXCIgdHlwZT1cImJ1dHRvblwiPjxzcGFuPlJFVFVSTiBUTyBMQVNUIEhBVkVOPC9zcGFuPjxzcGFuPiYjODk2Mjs8L3NwYW4+PC9idXR0b24+YFxuICAgICAgICB9XG4gICAgICAgIDxidXR0b24gaWQ9XCJwLWNoYXJcIiBjbGFzcz1cImJ0blwiIHR5cGU9XCJidXR0b25cIj48c3Bhbj5DSEFSQUNURVIgJmFtcDsgUEFUSDwvc3Bhbj48c3Bhbj5MVkw8L3NwYW4+PC9idXR0b24+XG4gICAgICAgIDxidXR0b24gaWQ9XCJwLXNldHRpbmdzXCIgY2xhc3M9XCJidG5cIiB0eXBlPVwiYnV0dG9uXCI+PHNwYW4+U0VUVElOR1M8L3NwYW4+PHNwYW4+JiM5ODgxOzwvc3Bhbj48L2J1dHRvbj5cbiAgICAgICAgPGJ1dHRvbiBpZD1cInAtbWVudVwiIGNsYXNzPVwiYnRuXCIgdHlwZT1cImJ1dHRvblwiPjxzcGFuPk1BSU4gTUVOVTwvc3Bhbj48c3Bhbj4mIzEwMDA1Ozwvc3Bhbj48L2J1dHRvbj5cbiAgICAgIDwvZGl2PlxuICAgIGA7XG4gICAgdGhpcy5tb2RhbEJhY2tkcm9wLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwLXJlc3VtZScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMuY2Iub25SZXN1bWUoKSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3AtZGVwbG95Jyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jbG9zZU1vZGFsKCk7XG4gICAgICB0aGlzLmNiLm9uRGVwbG95SW1wYWN0KCk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3AtaGF2ZW4nKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNsb3NlTW9kYWwoKTtcbiAgICAgIHRoaXMuY2Iub25QbGF5SGF2ZW4oKTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncC1jaGFyJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vcGVuQ2hhcmFjdGVyTW9kYWwodGhpcy5sYXN0U2F2ZSkpO1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwLXNldHRpbmdzJykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vcGVuU2V0dGluZ3NNb2RhbCh0aGlzLmxhc3RTYXZlLnNldHRpbmdzKSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3AtbWVudScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMuY2Iub25SZXR1cm5Ub01lbnUoKSk7XG4gIH1cblxuICBwdWJsaWMgb3BlbkVuZE1vZGFsKHZpY3Rvcnk6IGJvb2xlYW4sIHNjb3JlOiBudW1iZXIsIHJlbGF5czogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5tb2RhbENvbnRlbnQuaW5uZXJIVE1MID0gYFxuICAgICAgPGRpdiBjbGFzcz1cIm1vZGFsLWhlYWRlclwiPlxuICAgICAgICA8aDIgY2xhc3M9XCJtb2RhbC10aXRsZVwiIHN0eWxlPVwiY29sb3I6JHt2aWN0b3J5ID8gJ3ZhcigtLWdyZWVuKScgOiAndmFyKC0tY3JpbXNvbiknfVwiPlxuICAgICAgICAgICR7dmljdG9yeSA/ICdDSEFQVEVSIDEgQ09NUExFVEUgXHUyMDE0IElNUEFDVCBTVEFCSUxJWkVEJyA6ICdWQU5HVUFSRCBGQUxMRU4nfVxuICAgICAgICA8L2gyPlxuICAgICAgPC9kaXY+XG4gICAgICA8cCBzdHlsZT1cImZvbnQtc2l6ZToxNXB4OyBjb2xvcjp2YXIoLS1tdXRlZCk7IG1hcmdpbjowOyBsaW5lLWhlaWdodDoxLjU7XCI+XG4gICAgICAgICR7XG4gICAgICAgICAgdmljdG9yeVxuICAgICAgICAgICAgPyAnVGhlIENvbG9zc2FsIFN5bWJpb3RlIEJlaGVtb3RoIGhhcyBiZWVuIHNoYXR0ZXJlZCBhbmQgdGhlIEZyYWN0dXJlIFJlbGF5cyBhcmUgbG9ja2VkIGluIHJlc29uYW5jZS4gVGhlIExhc3QgSGF2ZW4gc3RhbmRzIHNlY3VyZVx1MjAxNGZvciBub3cuJ1xuICAgICAgICAgICAgOiAnVGhlIFN5bWJpb3RlIGhpdmUgYW5kIG9yYml0YWwgYm9tYmFyZG1lbnQgb3ZlcndoZWxtZWQgeW91ciBleG8tcmlnLiBSZWNhbGlicmF0ZSB5b3VyIEZyYWN0dXJlIGNvbmR1aXRzIGFuZCByZWRlcGxveS4nXG4gICAgICAgIH1cbiAgICAgIDwvcD5cbiAgICAgIDxkaXYgc3R5bGU9XCJkaXNwbGF5OmZsZXg7IGdhcDoxNnB4OyBmbGV4LXdyYXA6d3JhcDsgYmFja2dyb3VuZDpyZ2JhKDE0LDIyLDM2LDAuOSk7IHBhZGRpbmc6MTRweDsgYm9yZGVyOjFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMTIpO1wiPlxuICAgICAgICA8ZGl2Pk1JU1NJT04gU0NPUkU6IDxiIHN0eWxlPVwiY29sb3I6dmFyKC0tYW1iZXIpXCI+JHtzY29yZX08L2I+PC9kaXY+XG4gICAgICAgIDxkaXY+UkVMQVlTIFNUQUJJTElaRUQ6IDxiIHN0eWxlPVwiY29sb3I6dmFyKC0tY3lhbilcIj4ke3JlbGF5c30gLyAzPC9iPjwvZGl2PlxuICAgICAgPC9kaXY+XG4gICAgICA8ZGl2IHN0eWxlPVwiZGlzcGxheTpmbGV4OyBnYXA6MTJweDsgZmxleC13cmFwOndyYXA7IGp1c3RpZnktY29udGVudDpmbGV4LWVuZDtcIj5cbiAgICAgICAgPGJ1dHRvbiBpZD1cImVuZC1yZXRyeVwiIGNsYXNzPVwiYnRuIGJ0bi1hbWJlclwiIHR5cGU9XCJidXR0b25cIj4ke3ZpY3RvcnkgPyAnUkVQTEFZIElNUEFDVCcgOiAnUkVUUlkgTUlTU0lPTid9PC9idXR0b24+XG4gICAgICAgIDxidXR0b24gaWQ9XCJlbmQtaGF2ZW5cIiBjbGFzcz1cImJ0biBidG4tcHJpbWFyeVwiIHR5cGU9XCJidXR0b25cIj5SRVRVUk4gVE8gTEFTVCBIQVZFTjwvYnV0dG9uPlxuICAgICAgPC9kaXY+XG4gICAgYDtcbiAgICB0aGlzLm1vZGFsQmFja2Ryb3AuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1yZXRyeScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2xvc2VNb2RhbCgpO1xuICAgICAgdGhpcy5jYi5vblJldHJ5SW1wYWN0KCk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1oYXZlbicpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2xvc2VNb2RhbCgpO1xuICAgICAgdGhpcy5jYi5vblBsYXlIYXZlbigpO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZUh1ZChkYXRhOiB7XG4gICAgZHQ6IG51bWJlcjtcbiAgICB3b3JsZDogV29ybGRJZDtcbiAgICBtaXNzaW9uUGhhc2U6IE1pc3Npb25QaGFzZTtcbiAgICBocDogbnVtYmVyO1xuICAgIG1heEhwOiBudW1iZXI7XG4gICAgc3RhbWluYTogbnVtYmVyO1xuICAgIGVuZXJneTogbnVtYmVyO1xuICAgIGluZmVjdGlvbjogbnVtYmVyO1xuICAgIGluZmVjdGlvblN0YWdlOiBJbmZlY3Rpb25TdGFnZTtcbiAgICBzdXJnZUFjdGl2ZTogYm9vbGVhbjtcbiAgICBzaGllbGRBY3RpdmU6IGJvb2xlYW47XG4gICAgc2NvcmU6IG51bWJlcjtcbiAgICByZWxheXNTdGFiaWxpemVkOiBudW1iZXI7XG4gICAgY29vbGRvd25zOiBudW1iZXJbXTtcbiAgICBjb21wYXNzRGlyOiBzdHJpbmc7XG4gICAgY29tcGFzc1RhcmdldFRleHQ6IHN0cmluZztcbiAgICBpbnRlcmFjdFRleHQ6IHN0cmluZyB8IG51bGw7XG4gICAgcmVsYXlQcm9ncmVzczogbnVtYmVyIHwgbnVsbDtcbiAgICBib3NzQWN0aXZlOiBib29sZWFuO1xuICAgIGJvc3NIcDogbnVtYmVyO1xuICAgIGJvc3NNYXhIcDogbnVtYmVyO1xuICB9KTogdm9pZCB7XG4gICAgLy8gQWxlcnQgdGltZXJcbiAgICBpZiAodGhpcy5hbGVydFRpbWVyID4gMCkge1xuICAgICAgdGhpcy5hbGVydFRpbWVyIC09IGRhdGEuZHQ7XG4gICAgICBpZiAodGhpcy5hbGVydFRpbWVyIDw9IDApIHRoaXMuYWxlcnRCYW5uZXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgfVxuXG4gICAgLy8gVml0YWxzXG4gICAgY29uc3QgaHBQY3QgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxMDAsIChkYXRhLmhwIC8gZGF0YS5tYXhIcCkgKiAxMDApKTtcbiAgICB0aGlzLmhwRmlsbC5zdHlsZS53aWR0aCA9IGAke2hwUGN0fSVgO1xuICAgIHRoaXMuaHBWYWwudGV4dENvbnRlbnQgPSBgJHtNYXRoLmNlaWwoZGF0YS5ocCl9IC8gJHtkYXRhLm1heEhwfWA7XG5cbiAgICB0aGlzLnN0YW1GaWxsLnN0eWxlLndpZHRoID0gYCR7TWF0aC5tYXgoMCwgTWF0aC5taW4oMTAwLCBkYXRhLnN0YW1pbmEpKX0lYDtcbiAgICB0aGlzLnN0YW1WYWwudGV4dENvbnRlbnQgPSBgJHtNYXRoLnJvdW5kKGRhdGEuc3RhbWluYSl9YDtcblxuICAgIHRoaXMuZW5lcmd5RmlsbC5zdHlsZS53aWR0aCA9IGAke01hdGgubWF4KDAsIE1hdGgubWluKDEwMCwgZGF0YS5lbmVyZ3kpKX0lYDtcbiAgICB0aGlzLmVuZXJneVZhbC50ZXh0Q29udGVudCA9IGAke01hdGgucm91bmQoZGF0YS5lbmVyZ3kpfWA7XG5cbiAgICB0aGlzLmluZkZpbGwuc3R5bGUud2lkdGggPSBgJHtNYXRoLm1heCgwLCBNYXRoLm1pbigxMDAsIGRhdGEuaW5mZWN0aW9uKSl9JWA7XG4gICAgY29uc3Qgc3RhZ2VOYW1lcyA9IFsnQ0xFQU4nLCAnU1RBR0UgMTogQ09OVEFDVCcsICdTVEFHRSAyOiBTUFJFQUQnLCAnU1RBR0UgMzogQ09SUlVQVElPTicsICdTVEFHRSA0OiBTWU1CSU9URSBGT1JNJ107XG4gICAgdGhpcy5pbmZTdGFnZUxhYmVsLnRleHRDb250ZW50ID0gYElORkVDVElPTjogJHtzdGFnZU5hbWVzW2RhdGEuaW5mZWN0aW9uU3RhZ2VdfWA7XG4gICAgdGhpcy5pbmZTdGFnZUxhYmVsLnN0eWxlLmNvbG9yID1cbiAgICAgIGRhdGEuaW5mZWN0aW9uU3RhZ2UgPj0gMyA/ICcjZmY0NzcyJyA6IGRhdGEuaW5mZWN0aW9uU3RhZ2UgPj0gMSA/ICcjZDA3YWZmJyA6ICcjOTNhOWM0JztcbiAgICB0aGlzLmluZlZhbC50ZXh0Q29udGVudCA9IGAke01hdGgucm91bmQoZGF0YS5pbmZlY3Rpb24pfSUgW0MgUFVSR0VdYDtcblxuICAgIC8vIFNjcmVlbiB2aWduZXR0ZXNcbiAgICBjb25zdCBpbmZPcGFjaXR5ID1cbiAgICAgIGRhdGEuaW5mZWN0aW9uU3RhZ2UgPT09IDQgPyAwLjkyIDogZGF0YS5pbmZlY3Rpb25TdGFnZSA9PT0gMyA/IDAuNjIgOiBkYXRhLmluZmVjdGlvblN0YWdlID09PSAyID8gMC4yOCA6IDA7XG4gICAgdGhpcy5pbmZWaWduZXR0ZS5zdHlsZS5vcGFjaXR5ID0gU3RyaW5nKGluZk9wYWNpdHkpO1xuICAgIHRoaXMuc3VyZ2VWaWduZXR0ZS5zdHlsZS5vcGFjaXR5ID0gZGF0YS5zdXJnZUFjdGl2ZSA/ICcwLjg1JyA6ICcwJztcblxuICAgIC8vIE9iamVjdGl2ZSAmIFdvcmxkXG4gICAgaWYgKGRhdGEud29ybGQgPT09ICdoYXZlbicpIHtcbiAgICAgIHRoaXMud29ybGRMYWJlbC50ZXh0Q29udGVudCA9ICdUSEUgTEFTVCBIQVZFTiAvLyBIVUInO1xuICAgICAgdGhpcy5vYmpUaXRsZS50ZXh0Q29udGVudCA9ICdQcmVwYXJlIGZvciBDaGFwdGVyIDE6IFRoZSBGYWxsaW5nIFdvcmxkJztcbiAgICAgIHRoaXMub2JqU3ViLnRleHRDb250ZW50ID0gJ1RhbGsgdG8gQ29tbWFuZGVyIFZhbmNlIFtFXSwgdGVzdCBhYmlsaXRpZXMsIG9yIHN0ZXAgaW50byB0aGUgSU1QQUNUIFBvcnRhbCc7XG4gICAgICB0aGlzLndhdmVUYWcudGV4dENvbnRlbnQgPSAnU0FOQ1RVQVJZJztcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy53b3JsZExhYmVsLnRleHRDb250ZW50ID0gJ1dPUkxEIDE6IElNUEFDVCAvLyBNRVRFT1IgQVBPQ0FMWVBTRSc7XG4gICAgICBpZiAoZGF0YS5taXNzaW9uUGhhc2UgPT09ICdpbXBhY3RfcmVsYXlzJykge1xuICAgICAgICB0aGlzLm9ialRpdGxlLnRleHRDb250ZW50ID0gYFN0YWJpbGl6ZSBGcmFjdHVyZSBSZWxheXMgKCR7ZGF0YS5yZWxheXNTdGFiaWxpemVkfSAvIDMpYDtcbiAgICAgICAgdGhpcy5vYmpTdWIudGV4dENvbnRlbnQgPSAnRm9sbG93IHRoZSBnbG93aW5nIGJlYWNvbnMgJiBzdXJ2aXZlIGluY29taW5nIG1ldGVvcnMnO1xuICAgICAgICB0aGlzLndhdmVUYWcudGV4dENvbnRlbnQgPSBgUkVMQVlTICR7ZGF0YS5yZWxheXNTdGFiaWxpemVkfS8zYDtcbiAgICAgIH0gZWxzZSBpZiAoZGF0YS5taXNzaW9uUGhhc2UgPT09ICdpbXBhY3RfYm9zcycpIHtcbiAgICAgICAgdGhpcy5vYmpUaXRsZS50ZXh0Q29udGVudCA9ICdEZWZlYXQgdGhlIENvbG9zc2FsIFN5bWJpb3RlIEJlaGVtb3RoJztcbiAgICAgICAgdGhpcy5vYmpTdWIudGV4dENvbnRlbnQgPSAnQ29tYm8gR3Jhdml0eSBTaGlmdCArIEVuZXJneSBQdWxzZSAmIGRvZGdlIHNlaXNtaWMgc2xhbXMhJztcbiAgICAgICAgdGhpcy53YXZlVGFnLnRleHRDb250ZW50ID0gJ0JPU1MgRU5DT1VOVEVSJztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMub2JqVGl0bGUudGV4dENvbnRlbnQgPSAnSU1QQUNUIFN0YWJpbGl6ZWQhJztcbiAgICAgICAgdGhpcy5vYmpTdWIudGV4dENvbnRlbnQgPSAnUmV0dXJuIHRvIFRoZSBMYXN0IEhhdmVuJztcbiAgICAgICAgdGhpcy53YXZlVGFnLnRleHRDb250ZW50ID0gJ1ZJQ1RPUlknO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuY29tcGFzc0hlYWRpbmcudGV4dENvbnRlbnQgPSBkYXRhLmNvbXBhc3NEaXI7XG4gICAgdGhpcy5jb21wYXNzVGFyZ2V0LnRleHRDb250ZW50ID0gZGF0YS5jb21wYXNzVGFyZ2V0VGV4dDtcbiAgICB0aGlzLnNjb3JlRWwudGV4dENvbnRlbnQgPSBTdHJpbmcoTWF0aC5mbG9vcihkYXRhLnNjb3JlKSk7XG5cbiAgICAvLyBCb3NzIGJhclxuICAgIHRoaXMuYm9zc0JhcldyYXAuY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgIWRhdGEuYm9zc0FjdGl2ZSk7XG4gICAgaWYgKGRhdGEuYm9zc0FjdGl2ZSAmJiBkYXRhLmJvc3NNYXhIcCA+IDApIHtcbiAgICAgIGNvbnN0IGJwID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oMTAwLCAoZGF0YS5ib3NzSHAgLyBkYXRhLmJvc3NNYXhIcCkgKiAxMDApKTtcbiAgICAgIHRoaXMuYm9zc0JhckZpbGwuc3R5bGUud2lkdGggPSBgJHticH0lYDtcbiAgICAgIHRoaXMuYm9zc0hwVGV4dC50ZXh0Q29udGVudCA9IGAke01hdGguY2VpbChicCl9JWA7XG4gICAgfVxuXG4gICAgLy8gSW50ZXJhY3QgcHJvbXB0XG4gICAgaWYgKGRhdGEuaW50ZXJhY3RUZXh0KSB7XG4gICAgICB0aGlzLmludGVyYWN0UHJvbXB0LnRleHRDb250ZW50ID0gZGF0YS5pbnRlcmFjdFRleHQ7XG4gICAgICB0aGlzLmludGVyYWN0UHJvbXB0LmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmludGVyYWN0UHJvbXB0LmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIH1cblxuICAgIC8vIFJlbGF5IHByb2dyZXNzIGJhclxuICAgIGlmIChkYXRhLnJlbGF5UHJvZ3Jlc3MgIT09IG51bGwpIHtcbiAgICAgIHRoaXMucmVsYXlXcmFwLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgICAgdGhpcy5yZWxheUZpbGwuc3R5bGUud2lkdGggPSBgJHtNYXRoLnJvdW5kKGRhdGEucmVsYXlQcm9ncmVzcyAqIDEwMCl9JWA7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMucmVsYXlXcmFwLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIH1cblxuICAgIC8vIEFiaWxpdHkgY29vbGRvd25zXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmFiaWxpdHlTbG90cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgY2QgPSBkYXRhLmNvb2xkb3duc1tpXSA/PyAwO1xuICAgICAgY29uc3Qgc2xvdCA9IHRoaXMuYWJpbGl0eVNsb3RzW2ldO1xuICAgICAgY29uc3QgbWFzayA9IHRoaXMuYWJpbGl0eUNkTWFza3NbaV07XG4gICAgICBjb25zdCBub0VuZXJneSA9IGRhdGEuZW5lcmd5IDwgQUJJTElUSUVTW2ldLmVuZXJneUNvc3Q7XG4gICAgICBzbG90LmNsYXNzTGlzdC50b2dnbGUoJ29uLWNkJywgY2QgPiAwIHx8IG5vRW5lcmd5KTtcbiAgICAgIHNsb3QuY2xhc3NMaXN0LnRvZ2dsZShcbiAgICAgICAgJ2FjdGl2ZS1idWZmJyxcbiAgICAgICAgKGkgPT09IDUgJiYgZGF0YS5zaGllbGRBY3RpdmUpIHx8IChpID09PSA3ICYmIGRhdGEuc3VyZ2VBY3RpdmUpXG4gICAgICApO1xuICAgICAgaWYgKGNkID4gMC4wNSkge1xuICAgICAgICBtYXNrLnRleHRDb250ZW50ID0gYCR7Y2QudG9GaXhlZCgxKX1zYDtcbiAgICAgICAgbWFzay5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIG1hc2suY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgICB9XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsWUFBWUEsWUFBVztBQUN2QixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGtCQUFrQjtBQUMzQixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLGtCQUFrQjs7O0FDd0QzQixJQUFNLDBCQUEwQjtBQUdoQyxJQUFNLG1CQUFtQixvQkFBSSxRQUEyQjtBQUV4RCxTQUFTLGdCQUE4QztBQUNyRCxTQUFRLFdBQStDO0FBQ3pEO0FBRUEsU0FBUyxnQkFDUCxTQUNBLElBQ1k7QUFDWixNQUFJLGlCQUFpQixJQUFJLE9BQU8sR0FBRztBQUNqQyxXQUFPLFFBQVEsT0FBTyxJQUFJLE1BQU0sd0JBQXdCLENBQUM7QUFBQSxFQUMzRDtBQUNBLFNBQU8sSUFBSSxRQUFXLENBQUMsU0FBUyxXQUFXO0FBQ3pDLFFBQUksVUFBVTtBQUNkLFVBQU0sUUFBUSxXQUFXLE1BQU07QUFDN0IsVUFBSSxRQUFTO0FBQ2IsZ0JBQVU7QUFDVix1QkFBaUIsSUFBSSxPQUFPO0FBQzVCLGNBQVE7QUFBQSxRQUNOO0FBQUEsTUFDRjtBQUNBLGFBQU8sSUFBSSxNQUFNLHdCQUF3QixDQUFDO0FBQUEsSUFDNUMsR0FBRyx1QkFBdUI7QUFFMUIsWUFBUSxRQUFRLEVBQ2IsS0FBSyxFQUFFLEVBQ1A7QUFBQSxNQUNDLENBQUMsVUFBVTtBQUNULHFCQUFhLEtBQUs7QUFDbEIsWUFBSSxDQUFDLFNBQVM7QUFDWixvQkFBVTtBQUNWLGtCQUFRLEtBQUs7QUFBQSxRQUNmO0FBQUEsTUFDRjtBQUFBLE1BQ0EsQ0FBQyxRQUFRO0FBQ1AscUJBQWEsS0FBSztBQUNsQixZQUFJLENBQUMsU0FBUztBQUNaLG9CQUFVO0FBQ1YsaUJBQU8sR0FBRztBQUFBLFFBQ1o7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUFBLEVBQ0osQ0FBQztBQUNIO0FBRUEsU0FBUyxpQkFBb0IsS0FBYSxjQUFvQjtBQUM1RCxNQUFJO0FBQ0YsVUFBTSxNQUFNLFdBQVcsY0FBYyxRQUFRLEdBQUc7QUFDaEQsUUFBSSxRQUFRLFFBQVEsUUFBUSxPQUFXLFFBQU87QUFDOUMsV0FBTyxLQUFLLE1BQU0sR0FBRztBQUFBLEVBQ3ZCLFFBQVE7QUFDTixXQUFPO0FBQUEsRUFDVDtBQUNGO0FBRUEsU0FBUyxrQkFBa0IsS0FBYSxPQUFzQjtBQUM1RCxNQUFJO0FBQ0YsUUFBSSxVQUFVLFFBQVc7QUFDdkIsaUJBQVcsY0FBYyxXQUFXLEdBQUc7QUFDdkM7QUFBQSxJQUNGO0FBQ0EsVUFBTSxhQUFhLEtBQUssVUFBVSxLQUFLO0FBQ3ZDLFFBQUksZUFBZSxRQUFXO0FBQzVCLGlCQUFXLGNBQWMsUUFBUSxLQUFLLFVBQVU7QUFBQSxJQUNsRDtBQUFBLEVBQ0YsUUFBUTtBQUFBLEVBRVI7QUFDRjtBQU1BLGVBQXNCLFVBQWEsS0FBYSxjQUE2QjtBQUMzRSxRQUFNLFVBQVUsY0FBYyxHQUFHO0FBQ2pDLE1BQUksU0FBUyxLQUFLO0FBQ2hCLFFBQUk7QUFDRixZQUFNLFFBQVEsTUFBTTtBQUFBLFFBQWdCO0FBQUEsUUFBUyxNQUMzQyxRQUFRLElBQU8sS0FBSyxZQUFZO0FBQUEsTUFDbEM7QUFDQSxhQUFPLFVBQVUsUUFBUSxVQUFVLFNBQVksZUFBZTtBQUFBLElBQ2hFLFFBQVE7QUFBQSxJQUVSO0FBQUEsRUFDRjtBQUNBLFNBQU8saUJBQWlCLEtBQUssWUFBWTtBQUMzQztBQU1BLGVBQXNCLFVBQWEsS0FBYSxPQUFzQjtBQUNwRSxRQUFNLFVBQVUsY0FBYyxHQUFHO0FBQ2pDLE1BQUksU0FBUyxLQUFLO0FBQ2hCLFFBQUk7QUFDRixhQUFPLE1BQU0sZ0JBQWdCLFNBQVMsTUFBTSxRQUFRLElBQUksS0FBSyxLQUFLLENBQUM7QUFBQSxJQUNyRSxRQUFRO0FBQUEsSUFFUjtBQUFBLEVBQ0Y7QUFDQSxvQkFBa0IsS0FBSyxLQUFLO0FBQzVCLFNBQU87QUFDVDtBQUdBLGVBQXNCLFlBQVksS0FBNEI7QUFDNUQsUUFBTSxVQUFVLGNBQWMsR0FBRztBQUNqQyxNQUFJLFNBQVMsUUFBUTtBQUNuQixRQUFJO0FBQ0YsWUFBTSxnQkFBZ0IsU0FBUyxNQUFNLFFBQVEsT0FBTyxHQUFHLENBQUM7QUFDeEQ7QUFBQSxJQUNGLFFBQVE7QUFBQSxJQUVSO0FBQUEsRUFDRjtBQUNBLE1BQUk7QUFDRixlQUFXLGNBQWMsV0FBVyxHQUFHO0FBQUEsRUFDekMsUUFBUTtBQUFBLEVBRVI7QUFDRjtBQUVBLFNBQVMsNkJBQ1AsTUFDQSxTQUNNO0FBQ04sTUFBSSxTQUFTLFVBQWEsU0FBUyxLQUFNO0FBQ3pDLE1BQUksUUFBUSxLQUFLO0FBQ2Ysc0JBQWtCLFFBQVEsS0FBSyxJQUFJO0FBQUEsRUFDckMsV0FBVyxPQUFPLFNBQVMsWUFBWSxDQUFDLE1BQU0sUUFBUSxJQUFJLEdBQUc7QUFDM0QsZUFBVyxDQUFDLEdBQUcsQ0FBQyxLQUFLLE9BQU8sUUFBUSxJQUErQixHQUFHO0FBQ3BFLFVBQUksTUFBTSxPQUFXLG1CQUFrQixHQUFHLENBQUM7QUFBQSxJQUM3QztBQUFBLEVBQ0Y7QUFDRjtBQUVBLGVBQWUsc0JBQ2IsTUFDQSxTQUNlO0FBQ2YsTUFBSSxTQUFTLFVBQWEsU0FBUyxLQUFNO0FBQ3pDLE1BQUksUUFBUSxLQUFLO0FBQ2YsVUFBTSxVQUFVLFFBQVEsS0FBSyxJQUFJO0FBQUEsRUFDbkMsV0FBVyxPQUFPLFNBQVMsWUFBWSxDQUFDLE1BQU0sUUFBUSxJQUFJLEdBQUc7QUFDM0QsVUFBTSxRQUFRO0FBQUEsTUFDWixPQUFPLFFBQVEsSUFBK0IsRUFDM0MsT0FBTyxDQUFDLENBQUMsRUFBRSxDQUFDLE1BQU0sTUFBTSxNQUFTLEVBQ2pDLElBQUksQ0FBQyxDQUFDLEdBQUcsQ0FBQyxNQUFNLFVBQVUsR0FBRyxDQUFDLENBQUM7QUFBQSxJQUNwQztBQUFBLEVBQ0Y7QUFDRjtBQU9PLFNBQVMsaUJBQ2QsVUFDQSxVQUEyQixDQUFDLEdBQ2hCO0FBQ1osUUFBTSxVQUFVLGNBQWMsR0FBRztBQUNqQyxNQUFJLFNBQVMsY0FBYyxDQUFDLGlCQUFpQixJQUFJLE9BQU8sR0FBRztBQUN6RCxXQUFPLFFBQVEsV0FBVyxPQUFPLFdBQVc7QUFDMUMsWUFBTSxPQUFPLE1BQU0sU0FBUyxNQUFNO0FBQ2xDLFVBQUksaUJBQWlCLElBQUksT0FBTyxHQUFHO0FBQ2pDLGNBQU0sc0JBQXNCLE1BQU0sT0FBTztBQUN6QyxlQUFPO0FBQUEsTUFDVDtBQUlBLG1DQUE2QixNQUFNLE9BQU87QUFDMUMsYUFBTztBQUFBLElBQ1QsR0FBRyxPQUFPO0FBQUEsRUFDWjtBQUVBLE1BQUksV0FBVztBQUNmLFFBQU0sTUFBTSxPQUFPLFdBQW1CO0FBQ3BDLFFBQUksU0FBVTtBQUNkLFFBQUk7QUFDRixZQUFNLE9BQU8sTUFBTSxTQUFTLE1BQU07QUFDbEMsWUFBTSxzQkFBc0IsTUFBTSxPQUFPO0FBQUEsSUFDM0MsU0FBUyxPQUFPO0FBQ2QsY0FBUSxNQUFNLHdCQUF3QixLQUFLO0FBQUEsSUFDN0M7QUFBQSxFQUNGO0FBRUEsUUFBTSxRQUFRLElBQUksZ0JBQWdCO0FBQ2xDLFFBQU0sZUFBZSxFQUFDLFFBQVEsTUFBTSxPQUFNO0FBQzFDLFFBQU0sTUFBTyxXQUFxQztBQUNsRCxRQUFNLE1BQU8sV0FBaUM7QUFDOUMsT0FBSztBQUFBLElBQ0g7QUFBQSxJQUNBLE1BQU07QUFDSixVQUFJLEtBQUssb0JBQW9CLFNBQVUsTUFBSyxJQUFJLGtCQUFrQjtBQUFBLElBQ3BFO0FBQUEsSUFDQTtBQUFBLEVBQ0Y7QUFDQSxPQUFLLGlCQUFpQixZQUFZLE1BQU0sS0FBSyxJQUFJLFVBQVUsR0FBRyxZQUFZO0FBRTFFLFFBQU0sY0FBYyxRQUFRLGNBQWM7QUFDMUMsTUFBSSxRQUErQztBQUNuRCxNQUFJLE9BQU8sU0FBUyxXQUFXLEtBQUssY0FBYyxHQUFHO0FBQ25ELFVBQU0sWUFBWSxLQUFLLElBQUksS0FBTSxXQUFXO0FBQzVDLFlBQVEsWUFBWSxNQUFNLEtBQUssSUFBSSxVQUFVLEdBQUcsU0FBUztBQUFBLEVBQzNEO0FBRUEsU0FBTyxNQUFNO0FBQ1gsZUFBVztBQUNYLFVBQU0sTUFBTTtBQUNaLFFBQUksVUFBVSxLQUFNLGVBQWMsS0FBSztBQUFBLEVBQ3pDO0FBQ0Y7QUFNTyxTQUFTLGlCQUFpQixVQUF3QztBQUN2RSxNQUFJO0FBQ0YsSUFDRSxXQUNBLFlBQVksU0FBUyxZQUFZLFFBQVE7QUFBQSxFQUM3QyxRQUFRO0FBQUEsRUFFUjtBQUNGOzs7QUNuU08sSUFBTSxTQUFzQjtBQUFBLEVBQ2pDO0FBQUEsSUFDRSxJQUFJO0FBQUEsSUFDSixPQUFPO0FBQUEsSUFDUCxNQUFNO0FBQUEsSUFDTixVQUFVO0FBQUEsSUFDVixhQUFhO0FBQUEsSUFDYixhQUNFO0FBQUEsSUFDRixRQUFRO0FBQUEsSUFDUixRQUFRO0FBQUEsRUFDVjtBQUFBLEVBQ0E7QUFBQSxJQUNFLElBQUk7QUFBQSxJQUNKLE9BQU87QUFBQSxJQUNQLE1BQU07QUFBQSxJQUNOLFVBQVU7QUFBQSxJQUNWLGFBQWE7QUFBQSxJQUNiLGFBQ0U7QUFBQSxJQUNGLFFBQVE7QUFBQSxJQUNSLFFBQVE7QUFBQSxFQUNWO0FBQUEsRUFDQTtBQUFBLElBQ0UsSUFBSTtBQUFBLElBQ0osT0FBTztBQUFBLElBQ1AsTUFBTTtBQUFBLElBQ04sVUFBVTtBQUFBLElBQ1YsYUFBYTtBQUFBLElBQ2IsYUFDRTtBQUFBLElBQ0YsUUFBUTtBQUFBLElBQ1IsUUFBUTtBQUFBLEVBQ1Y7QUFBQSxFQUNBO0FBQUEsSUFDRSxJQUFJO0FBQUEsSUFDSixPQUFPO0FBQUEsSUFDUCxNQUFNO0FBQUEsSUFDTixVQUFVO0FBQUEsSUFDVixhQUFhO0FBQUEsSUFDYixhQUNFO0FBQUEsSUFDRixRQUFRO0FBQUEsSUFDUixRQUFRO0FBQUEsRUFDVjtBQUFBLEVBQ0E7QUFBQSxJQUNFLElBQUk7QUFBQSxJQUNKLE9BQU87QUFBQSxJQUNQLE1BQU07QUFBQSxJQUNOLFVBQVU7QUFBQSxJQUNWLGFBQWE7QUFBQSxJQUNiLGFBQ0U7QUFBQSxJQUNGLFFBQVE7QUFBQSxJQUNSLFFBQVE7QUFBQSxFQUNWO0FBQUEsRUFDQTtBQUFBLElBQ0UsSUFBSTtBQUFBLElBQ0osT0FBTztBQUFBLElBQ1AsTUFBTTtBQUFBLElBQ04sVUFBVTtBQUFBLElBQ1YsYUFBYTtBQUFBLElBQ2IsYUFDRTtBQUFBLElBQ0YsUUFBUTtBQUFBLElBQ1IsUUFBUTtBQUFBLEVBQ1Y7QUFBQSxFQUNBO0FBQUEsSUFDRSxJQUFJO0FBQUEsSUFDSixPQUFPO0FBQUEsSUFDUCxNQUFNO0FBQUEsSUFDTixVQUFVO0FBQUEsSUFDVixhQUFhO0FBQUEsSUFDYixhQUNFO0FBQUEsSUFDRixRQUFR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QzlFLEVBQUUsR0FBRyxLQUFLLEdBQUcsSUFBSSxHQUFHLEdBQUcsR0FBRyxJQUFJLEdBQUcsR0FBRyxPQUFPLE1BQU0sT0FBTyxPQUFPLE1BQU0sS0FBSztBQUFBLElBQzFFLEVBQUUsR0FBRyxJQUFJLEdBQUcsSUFBSSxHQUFHLEdBQUcsR0FBRyxJQUFJLEdBQUcsS0FBSyxPQUFPLE1BQU0sT0FBTyxLQUFLLE1BQU0sS0FBSztBQUFBO0FBQUEsSUFFekUsRUFBRSxHQUFHLEtBQUssR0FBRyxLQUFLLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sTUFBTSxPQUFPLE9BQU8sTUFBTSxJQUFJO0FBQUEsSUFDNUUsRUFBRSxHQUFHLEtBQUssR0FBRyxLQUFLLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sTUFBTSxPQUFPLE1BQU0sTUFBTSxJQUFJO0FBQUEsSUFDM0UsRUFBRSxHQUFHLElBQUksR0FBRyxLQUFLLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sTUFBTSxPQUFPLE9BQU8sTUFBTSxNQUFNO0FBQUEsSUFDN0UsRUFBRSxHQUFHLElBQUksR0FBRyxLQUFLLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sT0FBTyxPQUFPLEtBQUssTUFBTSxLQUFLO0FBQUEsSUFDM0UsRUFBRSxHQUFHLEtBQUssR0FBRyxHQUFHLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sTUFBTSxPQUFPLE1BQU0sTUFBTSxNQUFNO0FBQUEsSUFDM0UsRUFBRSxHQUFHLElBQUksR0FBRyxHQUFHLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sT0FBTyxPQUFPLE9BQU8sTUFBTSxLQUFLO0FBQUEsSUFDM0UsRUFBRSxHQUFHLEtBQUssR0FBRyxJQUFJLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLE9BQU8sT0FBTyxPQUFPLE1BQU0sTUFBTSxJQUFJO0FBQUEsSUFDM0UsRUFBRSxHQUFHLElBQUksR0FBRyxJQUFJLEdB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WUFBWSxLQUFLLFlBQVksT0FBTyxLQUFLLENBQUMsTUFBTSxDQUFDLEVBQUUsVUFBVTtBQUNuRSxjQUFJLFdBQVc7QUFDYixpQkFBSyxPQUFPLElBQUksSUFBSSxVQUFVLElBQUksR0FBRyxHQUFHLFVBQVUsSUFBSSxJQUFJLEdBQUc7QUFDN0QsaUJBQUssT0FBTyxjQUFjO0FBQUEsVUFDNUIsT0FBTztBQUNMLGtCQUFNLE9BQU8sS0FBSyxRQUFRLFFBQVE7QUFDbEMsZ0JBQUksTUFBTTtBQUNSLG1CQUFLLE9BQU8sSUFBSSxJQUFJLEtBQUssSUFBSSxHQUFHLEdBQUcsS0FBSyxJQUFJLElBQUksQ0FBQztBQUNqRCxtQkFBSyxPQUFPLGNBQWM7QUFBQSxZQUM1QjtBQUFBLFVBQ0Y7QUFBQSxRQUNGO0FBQ0EsYUFBSyxnQkFBZ0I7QUFBQSxNQUN2QjtBQUFBLE1BQ0EsYUFBYSxDQUFDLFNBQWlCLEtBQUssWUFBWSxJQUFJO0FBQUEsSUFDdEQ7QUFBQSxFQUNGO0FBQ0Y7QUFFQSxJQUFNLE9BQU8sSUFBSSxjQUFjO0FBQy9CLEtBQUssS0FBSyxLQUFLOyIsCiAgIm5hbWVzIjogWyJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJzdGFiaWxpemVkQ291bnQiLCAiYm9zcyJdCn0K
