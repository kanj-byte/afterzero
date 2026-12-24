import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedAssets {
  models: {
    player: THREE.Group;
    npcCommander: THREE.Group;
    stalker: THREE.Group;
    brute: THREE.Group;
    behemoth: THREE.Group;
    relay: THREE.Group;
    havenSpire: THREE.Group;
    worldPortal: THREE.Group;
  };
  textures: {
    havenFloor: THREE.Texture;
    impactGround: THREE.Texture;
    buildingFacade: THREE.Texture;
  };
  contactShadowMat: THREE.ShaderMaterial;
}

function loadGlb(loader: GLTFLoader, url: string): Promise<THREE.Group> {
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
        // Ground minY to 0 cleanly
        const box = new THREE.Box3().setFromObject(root);
        if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-4) {
          root.position.y -= box.min.y;
        }
        const wrapper = new THREE.Group();
        wrapper.add(root);
        resolve(wrapper);
      },
      undefined,
      (err) => reject(err)
    );
  });
}

function loadTileTexture(
  loader: THREE.TextureLoader,
  url: string,
  repeatX: number,
  repeatY: number
): Promise<THREE.Texture> {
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
      undefined,
      (err) => reject(err)
    );
  });
}

export function createContactShadowMaterial(): THREE.ShaderMaterial {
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
    `,
  });
}

export function createSkyDome(zenith: string, horizon: string, ground: string): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenith) },
      uHorizon: { value: new THREE.Color(horizon) },
      uGround: { value: new THREE.Color(ground) },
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
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(240, 28, 18), material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function cloneModel(source: THREE.Group): THREE.Group {
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return clone;
}

export async function loadAllAssets(): Promise<LoadedAssets> {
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
    buildingFacade,
  ] = await Promise.all([
    loadGlb(gltfLoader, 'assets/models/player.glb'),
    loadGlb(gltfLoader, 'assets/models/npc_commander.glb'),
    loadGlb(gltfLoader, 'assets/models/symbiote_stalker.glb'),
    loadGlb(gltfLoader, 'assets/models/symbiote_brute.glb'),
    loadGlb(gltfLoader, 'assets/models/symbiote_behemoth.glb'),
    loadGlb(gltfLoader, 'assets/models/fracture_relay.glb'),
    loadGlb(gltfLoader, 'assets/models/haven_spire.glb'),
    loadGlb(gltfLoader, 'assets/models/world_portal.glb'),
    loadTileTexture(texLoader, 'assets/textures/haven_floor.png', 16, 16),
    loadTileTexture(texLoader, 'assets/textures/impact_ground.png', 24, 24),
    loadTileTexture(texLoader, 'assets/textures/building_facade.png', 2, 5),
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
      worldPortal,
    },
    textures: {
      havenFloor,
      impactGround,
      buildingFacade,
    },
    contactShadowMat: createContactShadowMaterial(),
  };
}
