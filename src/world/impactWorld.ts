import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { PhysicsDebris } from '../types.js';
import type { ObstacleCylinder } from './havenWorld.js';

export interface FractureRelayNode {
  id: number;
  name: string;
  pos: THREE.Vector3;
  group: THREE.Group;
  beam: THREE.Mesh;
  ringOuter: THREE.Object3D | null;
  ringInner: THREE.Object3D | null;
  core: THREE.Object3D | null;
  progress: number; // 0..1
  stabilized: boolean;
}

export interface ActiveMeteor {
  targetPos: THREE.Vector3;
  mesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  innerRingMesh: THREE.Mesh;
  startPos: THREE.Vector3;
  timer: number;
  duration: number;
  radius: number;
  impacted: boolean;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  timer: number;
  duration: number;
  maxScale: number;
}

export interface ImpactWorldContext {
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  debris: PhysicsDebris[];
  relays: FractureRelayNode[];
  purifiers: THREE.Vector3[];
  meteors: ActiveMeteor[];
  shockwaves: ShockwaveRing[];
  arenaHalfSize: number;
  craterCenter: THREE.Vector3;
  spawnMeteor(target: THREE.Vector3, radius?: number): void;
  spawnShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration?: number): void;
  update(
    dt: number,
    elapsed: number,
    timeSlowPos: THREE.Vector3 | null,
    onMeteorImpact: (pos: THREE.Vector3, radius: number) => void
  ): void;
}

export function createImpactWorld(assets: LoadedAssets): ImpactWorldContext {
  const group = new THREE.Group();
  group.name = 'World_Impact';
  const obstacles: ObstacleCylinder[] = [];
  const debris: PhysicsDebris[] = [];
  const relays: FractureRelayNode[] = [];
  const meteors: ActiveMeteor[] = [];
  const shockwaves: ShockwaveRing[] = [];
  const arenaHalfSize = 68;
  const craterCenter = new THREE.Vector3(0, 0, 0);

  // Scorched Megacity Ground
  const groundMat = new THREE.MeshStandardMaterial({
    map: assets.textures.impactGround,
    roughness: 0.78,
    metalness: 0.15,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Central Glowing Meteor Crater Rim
  const craterMat = new THREE.MeshStandardMaterial({
    color: 0x261a18,
    roughness: 0.85,
    metalness: 0.1,
  });
  const craterRim = new THREE.Mesh(new THREE.TorusGeometry(10.5, 1.35, 10, 32), craterMat);
  craterRim.rotation.x = Math.PI / 2;
  craterRim.position.set(0, 0.15, 0);
  craterRim.receiveShadow = true;
  group.add(craterRim);

  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xff4514,
    emissive: 0xff4c12,
    emissiveIntensity: 1.85,
    roughness: 0.35,
  });
  const craterCore = new THREE.Mesh(new THREE.CircleGeometry(9.4, 28), magmaMat);
  craterCore.rotation.x = -Math.PI / 2;
  craterCore.position.set(0, 0.04, 0);
  group.add(craterCore);

  // Collapsed & Tilted Futuristic Skyscrapers
  const bldMat = new THREE.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    roughness: 0.62,
    metalness: 0.42,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff621e,
    emissive: 0xff5214,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  const buildings: Array<{ x: number; z: number; w: number; h: number; d: number; tiltX: number; tiltZ: number; rotY: number }> = [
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
    { x: 0, z: 64, w: 15, h: 34, d: 10, tiltX: -0.1, tiltZ: 0.04, rotY: 0.0 },
  ];

  for (const b of buildings) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bldMat);
    mesh.position.set(b.x, b.h * 0.44, b.z);
    mesh.rotation.set(b.tiltX, b.rotY, b.tiltZ);
    mesh.castShadow = Math.hypot(b.x, b.z) < 42;
    mesh.receiveShadow = true;
    group.add(mesh);
    obstacles.push({ x: b.x, z: b.z, radius: Math.max(b.w, b.d) * 0.52, height: b.h });
  }

  // Burning wreckage accents near crater
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const r = 13.5 + (i % 2) * 3;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 5), accentMat);
    shard.position.set(Math.cos(a) * r, 0.9, Math.sin(a) * r);
    shard.rotation.set(0.55, a, 0.35);
    group.add(shard);
  }

  // 3 Fracture Stabilizer Relays
  const relayDefs = [
    { id: 1, name: 'WEST OVERPASS RELAY', pos: new THREE.Vector3(-36, 0, -20) },
    { id: 2, name: 'NORTH CRATER RELAY', pos: new THREE.Vector3(0, 0, -42) },
    { id: 3, name: 'EAST PLAZA RELAY', pos: new THREE.Vector3(36, 0, -18) },
  ];

  for (const def of relayDefs) {
    const rGroup = cloneModel(assets.models.relay);
    rGroup.position.copy(def.pos);
    group.add(rGroup);
    obstacles.push({ x: def.pos.x, z: def.pos.z, radius: 1.55, height: 4.0 });

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff8a2b,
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

  // 2 Bio-Purifier Healing / Cleanse Pads
  const purifiers = [new THREE.Vector3(-18, 0, 22), new THREE.Vector3(20, 0, 20)];
  const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.7, roughness: 0.35 });
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: 0x26e896,
    emissive: 0x32f59b,
    emissiveIntensity: 1.6,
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

  // Physics-Interactive Debris Blocks (18 blocks)
  const debrisMat = new THREE.MeshStandardMaterial({
    color: 0x454a54,
    emissive: 0x38190c,
    emissiveIntensity: 0.35,
    roughness: 0.72,
    metalness: 0.28,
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

  // Shared Meteor & Shockwave Geometries/Materials
  const meteorGeo = new THREE.DodecahedronGeometry(1.65, 1);
  const meteorMat = new THREE.MeshStandardMaterial({
    color: 0x3a1812,
    emissive: 0xff5a18,
    emissiveIntensity: 2.6,
    roughness: 0.5,
  });
  const warnOuterGeo = new THREE.RingGeometry(0.92, 1.0, 32);
  const warnInnerGeo = new THREE.CircleGeometry(1.0, 28);
  const warnOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff3b24,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const warnInnerMat = new THREE.MeshBasicMaterial({
    color: 0xff7b24,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const shockGeo = new THREE.RingGeometry(0.75, 1.0, 32);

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
    const startPos = new THREE.Vector3(tPos.x + (Math.random() - 0.5) * 18, 48, tPos.z - 16);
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
      duration: 2.15,
      radius,
      impacted: false,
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
      // Animate Relays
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
          bm.color.setHex(r.progress > 0 ? 0x2de2ff : 0xff8a2b);
          bm.opacity = 0.2 + r.progress * 0.22 + Math.sin(elapsed * 4) * 0.04;
        }
      }

      // Pulse central magma
      magmaMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.6) * 0.35;

      // Update active meteors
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
          group.remove(m.mesh);
          group.remove(m.ringMesh);
          group.remove(m.innerRingMesh);
          meteors.splice(i, 1);
          spawnShockwave(m.targetPos, 0xff5a18, m.radius * 1.35, 0.55);
          onMeteorImpact(m.targetPos, m.radius);
        }
      }

      // Update shockwave rings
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
  };
}
