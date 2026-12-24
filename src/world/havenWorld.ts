import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { PhysicsDebris } from '../types.js';

export interface ObstacleCylinder {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface HavenWorldContext {
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  debris: PhysicsDebris[];
  portalPos: THREE.Vector3;
  commanderPos: THREE.Vector3;
  purifierPos: THREE.Vector3;
  arenaRadius: number;
  update(dt: number, elapsed: number): void;
}

export function createHavenWorld(assets: LoadedAssets): HavenWorldContext {
  const group = new THREE.Group();
  group.name = 'World_LastHaven';
  const obstacles: ObstacleCylinder[] = [];
  const debris: PhysicsDebris[] = [];
  const arenaRadius = 46;

  // Main Sanctuary Plaza Floor
  const floorGeo = new THREE.CylinderGeometry(arenaRadius + 4, arenaRadius + 6, 1.2, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: assets.textures.havenFloor,
    roughness: 0.45,
    metalness: 0.35,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  group.add(floor);

  // Glowing cyan concentric floor conduits
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x18c4e8,
    emissive: 0x2de2ff,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.5,
  });
  for (const r of [7.5, 19, 34]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r + 0.14, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);
  }

  // Central Fracture Spire
  const spire = cloneModel(assets.models.havenSpire);
  spire.position.set(0, 0, 0);
  group.add(spire);
  obstacles.push({ x: 0, z: 0, radius: 4.3, height: 14 });

  const spireCore = spire.getObjectByName('SpireCore');
  const halo1 = spire.getObjectByName('HaloRing1');
  const halo2 = spire.getObjectByName('HaloRing2');

  // World 1: IMPACT Portal at (0, 0, -24)
  const portalPos = new THREE.Vector3(0, 0, -24);
  const portal = cloneModel(assets.models.worldPortal);
  portal.position.copy(portalPos);
  group.add(portal);
  const portalRing = portal.getObjectByName('PortalRing');

  // Swirling portal vortex disc
  const vortexMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#ff6a1a') },
      uColorB: { value: new THREE.Color('#2de2ff') },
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
    `,
  });
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(2.05, 32), vortexMat);
  vortex.position.set(portalPos.x, 3.0, portalPos.z);
  group.add(vortex);

  // Mission HQ with Commander Vance at (-14, 0, -10)
  const commanderPos = new THREE.Vector3(-14, 0, -10);
  const commander = cloneModel(assets.models.npcCommander);
  commander.position.copy(commanderPos);
  commander.rotation.y = Math.PI * 0.22;
  group.add(commander);
  obstacles.push({ x: commanderPos.x, z: commanderPos.z, radius: 0.7, height: 2.0 });

  // Mission HQ Holo-Console
  const hqBaseMat = new THREE.MeshStandardMaterial({ color: 0x1b2534, metalness: 0.7, roughness: 0.35 });
  const hqGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffa834,
    emissive: 0xff8a2b,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const hqDesk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 1.0, 8), hqBaseMat);
  hqDesk.position.set(commanderPos.x + 2.2, 0.5, commanderPos.z + 1.2);
  hqDesk.castShadow = true;
  hqDesk.receiveShadow = true;
  group.add(hqDesk);
  obstacles.push({ x: hqDesk.position.x, z: hqDesk.position.z, radius: 1.85, height: 1.2 });

  const hqHolo = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), hqGlowMat);
  hqHolo.position.set(hqDesk.position.x, 1.75, hqDesk.position.z);
  group.add(hqHolo);

  // Bio-Purifier Med-Station at (0, 0, 13)
  const purifierPos = new THREE.Vector3(0, 0, 13);
  const purMat = new THREE.MeshStandardMaterial({
    color: 0x20d689,
    emissive: 0x32f59b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const purPad = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.22, 20), hqBaseMat);
  purPad.position.set(purifierPos.x, 0.11, purifierPos.z);
  purPad.receiveShadow = true;
  group.add(purPad);
  const purRing = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.05, 24), purMat);
  purRing.rotation.x = -Math.PI / 2;
  purRing.position.set(purifierPos.x, 0.24, purifierPos.z);
  group.add(purRing);

  // Ability Training Area at (15, 0, -8) with interactive physics cubes
  const cubeMat = new THREE.MeshStandardMaterial({
    color: 0x29445e,
    emissive: 0x1680b8,
    emissiveIntensity: 0.55,
    metalness: 0.6,
    roughness: 0.3,
  });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const bx = 16 + Math.cos(angle) * 3.8;
    const bz = -7 + Math.sin(angle) * 3.8;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), cubeMat);
    mesh.position.set(bx, 0.6, bz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    debris.push({
      id: i + 1,
      mesh,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      radius: 0.72,
      mass: 1.0,
      liftedTimer: 0,
      thrownByPlayer: false,
    });
  }

  // Perimeter Futuristic Bastion Architecture
  const towerMat = new THREE.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    color: 0x8fb2cf,
    roughness: 0.42,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x2de2ff,
    emissive: 0x2de2ff,
    emissiveIntensity: 1.3,
    roughness: 0.2,
  });
  const towerCount = 12;
  for (let i = 0; i < towerCount; i++) {
    const a = (i / towerCount) * Math.PI * 2 + 0.14;
    const dist = arenaRadius + 2.5;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    const h = 14 + (i % 3) * 8;
    const w = 5.5 + (i % 2) * 2.2;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4.2), towerMat);
    tower.position.set(tx, h * 0.5, tz);
    tower.lookAt(0, h * 0.5, 0);
    tower.castShadow = false;
    tower.receiveShadow = true;
    group.add(tower);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, h * 0.78, 0.28), trimMat);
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
    update(dt: number, elapsed: number) {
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
    },
  };
}
