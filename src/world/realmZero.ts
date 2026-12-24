import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { DIMENSION_ATMOSPHERES, type JumpPadNode, type WorldAtmosphereConfig } from './dimensionWorlds.js';
import type { ObstacleCylinder } from './havenWorld.js';
import type { FractureRelayNode, ShockwaveRing } from './impactWorld.js';
import type {
  ArchitectBlock,
  PhysicsDebris,
  PlayableDimensionId,
  RealmZeroBlueprint,
  RealmZeroPiece,
  RealmZeroPieceKind,
} from '../types.js';

export interface RealmZeroContext {
  blueprint: RealmZeroBlueprint;
  atmosphere: WorldAtmosphereConfig;
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  platforms: ArchitectBlock[];
  debris: PhysicsDebris[];
  relays: FractureRelayNode[];
  purifiers: THREE.Vector3[];
  jumpPads: JumpPadNode[];
  spawners: THREE.Vector3[];
  hazards: Array<{ pos: THREE.Vector3; radius: number }>;
  shockwaves: ShockwaveRing[];
  arenaHalfSize: number;
  cursorMesh: THREE.Mesh;
  rebuild(bp: RealmZeroBlueprint): void;
  setPreviewCursor(visible: boolean, pos: THREE.Vector3, kind: RealmZeroPieceKind, rotY: number): void;
  spawnShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration?: number): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export function createRealmZeroWorld(
  initialBlueprint: RealmZeroBlueprint,
  assets: LoadedAssets
): RealmZeroContext {
  const group = new THREE.Group();
  group.name = 'World_RealmZero';

  let blueprint = structuredClone(initialBlueprint);
  let atmosphere: WorldAtmosphereConfig = {
    ...DIMENSION_ATMOSPHERES[blueprint.biome],
    gravityScale: blueprint.gravityScale,
    envLabel: 'REALM ZERO',
  };

  const obstacles: ObstacleCylinder[] = [];
  const platforms: ArchitectBlock[] = [];
  const debris: PhysicsDebris[] = [];
  const relays: FractureRelayNode[] = [];
  const purifiers: THREE.Vector3[] = [];
  const jumpPads: JumpPadNode[] = [];
  const spawners: THREE.Vector3[] = [];
  const hazards: Array<{ pos: THREE.Vector3; radius: number }> = [];
  const shockwaves: ShockwaveRing[] = [];
  const arenaHalfSize = 62;

  const contentGroup = new THREE.Group();
  group.add(contentGroup);

  // Build-mode ground grid & floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: assets.textures.havenFloor,
    color: 0xb8d4f0,
    roughness: 0.48,
    metalness: 0.35,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const grid = new THREE.GridHelper(120, 30, 0x2de2ff, 0x1d3450);
  grid.position.y = 0.03;
  group.add(grid);

  // Build-mode hologram placement preview cursor
  const cursorMat = new THREE.MeshBasicMaterial({
    color: 0x52f7ff,
    transparent: true,
    opacity: 0.45,
    wireframe: true,
  });
  const cursorMesh = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.7, 4.8), cursorMat);
  cursorMesh.visible = false;
  group.add(cursorMesh);

  const shockGeo = new THREE.RingGeometry(0.75, 1.0, 28);

  function addPieceToScene(piece: RealmZeroPiece, relayCounter: { n: number }): void {
    const s = piece.scale;
    switch (piece.kind) {
      case 'platform': {
        const w = 5.2 * s;
        const h = 0.7;
        const d = 5.2 * s;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x2d6aa8,
          emissive: 0x2de2ff,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.55,
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(piece.x, Math.max(0.35, piece.y), piece.z);
        mesh.rotation.y = piece.rotY;
        mesh.receiveShadow = true;
        contentGroup.add(mesh);
        platforms.push({
          mesh,
          minX: piece.x - w * 0.5,
          maxX: piece.x + w * 0.5,
          minZ: piece.z - d * 0.5,
          maxZ: piece.z + d * 0.5,
          topY: mesh.position.y + h * 0.5,
          ttl: 999999,
        });
        break;
      }
      case 'tower': {
        const w = 4.6 * s;
        const h = 14 * s;
        const mat = new THREE.MeshStandardMaterial({
          map: assets.textures.buildingFacade,
          color: 0xffffff,
          roughness: 0.45,
          metalness: 0.45,
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
        mesh.position.set(piece.x, piece.y + h * 0.5, piece.z);
        mesh.rotation.y = piece.rotY;
        contentGroup.add(mesh);
        obstacles.push({ x: piece.x, z: piece.z, radius: w * 0.54, height: piece.y + h });
        break;
      }
      case 'relay': {
        relayCounter.n++;
        const rGroup = cloneModel(assets.models.relay);
        rGroup.position.set(piece.x, piece.y, piece.z);
        contentGroup.add(rGroup);
        obstacles.push({ x: piece.x, z: piece.z, radius: 1.5, height: piece.y + 4 });
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0x52f7ff,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 26, 10, 1, true), beamMat);
        beam.position.set(piece.x, piece.y + 13, piece.z);
        contentGroup.add(beam);
        relays.push({
          id: relayCounter.n,
          name: `CREATOR RELAY #${relayCounter.n}`,
          pos: new THREE.Vector3(piece.x, piece.y, piece.z),
          group: rGroup,
          beam,
          ringOuter: rGroup.getObjectByName('RingOuter') ?? null,
          ringInner: rGroup.getObjectByName('RingInner') ?? null,
          core: rGroup.getObjectByName('CoreCrystal') ?? null,
          progress: 0,
          stabilized: false,
        });
        break;
      }
      case 'jumppad': {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x2de2ff,
          emissive: 0x2de2ff,
          emissiveIntensity: 1.9,
          roughness: 0.2,
        });
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.0 * s, 2.3 * s, 0.35, 16), mat);
        pad.position.set(piece.x, piece.y + 0.18, piece.z);
        contentGroup.add(pad);
        jumpPads.push({
          pos: new THREE.Vector3(piece.x, piece.y, piece.z),
          radius: 2.3 * s,
          boostY: 18.5,
        });
        break;
      }
      case 'purifier': {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x32f59b,
          emissive: 0x32f59b,
          emissiveIntensity: 1.6,
        });
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * s, 2.4 * s, 0.28, 16), mat);
        pad.position.set(piece.x, piece.y + 0.14, piece.z);
        contentGroup.add(pad);
        purifiers.push(new THREE.Vector3(piece.x, piece.y, piece.z));
        break;
      }
      case 'spawner': {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xff2e5b,
          emissive: 0xff2e5b,
          emissiveIntensity: 1.7,
        });
        const pad = new THREE.Mesh(new THREE.OctahedronGeometry(1.1 * s, 0), mat);
        pad.position.set(piece.x, piece.y + 1.2, piece.z);
        contentGroup.add(pad);
        spawners.push(new THREE.Vector3(piece.x, piece.y, piece.z));
        break;
      }
      case 'hazard': {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xb6194c,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const disc = new THREE.Mesh(new THREE.CircleGeometry(3.5 * s, 20), mat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(piece.x, piece.y + 0.06, piece.z);
        contentGroup.add(disc);
        hazards.push({ pos: new THREE.Vector3(piece.x, piece.y, piece.z), radius: 3.5 * s });
        break;
      }
      case 'crystal': {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xb64cff,
          emissive: 0xb64cff,
          emissiveIntensity: 1.8,
          roughness: 0.15,
          metalness: 0.5,
        });
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 5.5 * s, 6), mat);
        spire.position.set(piece.x, piece.y + 2.75 * s, piece.z);
        contentGroup.add(spire);
        obstacles.push({ x: piece.x, z: piece.z, radius: 1.4 * s, height: piece.y + 5.5 * s });
        break;
      }
    }
  }

  function rebuild(nextBp: RealmZeroBlueprint): void {
    blueprint = structuredClone(nextBp);
    atmosphere = {
      ...DIMENSION_ATMOSPHERES[blueprint.biome as PlayableDimensionId],
      gravityScale: blueprint.gravityScale,
      envLabel: 'REALM ZERO',
    };
    while (contentGroup.children.length > 0) {
      contentGroup.remove(contentGroup.children[0]);
    }
    obstacles.length = 0;
    platforms.length = 0;
    debris.length = 0;
    relays.length = 0;
    purifiers.length = 0;
    jumpPads.length = 0;
    spawners.length = 0;
    hazards.length = 0;

    const relayCounter = { n: 0 };
    for (const p of blueprint.pieces) {
      addPieceToScene(p, relayCounter);
    }

    // Add 8 interactive physics cubes so Fracture abilities always have kinetic props
    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0x3b6285,
      emissive: atmosphere.accentHex,
      emissiveIntensity: 0.4,
      roughness: 0.35,
      metalness: 0.5,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), cubeMat);
      mesh.position.set(Math.cos(a) * 10, 0.55, Math.sin(a) * 10 + 14);
      contentGroup.add(mesh);
      debris.push({
        id: 500 + i,
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        radius: 0.72,
        mass: 1.0,
        liftedTimer: 0,
        thrownByPlayer: false,
      });
    }
  }

  rebuild(blueprint);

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

  const ctx: RealmZeroContext = {
    get blueprint() {
      return blueprint;
    },
    get atmosphere() {
      return atmosphere;
    },
    group,
    obstacles,
    platforms,
    debris,
    relays,
    purifiers,
    jumpPads,
    spawners,
    hazards,
    shockwaves,
    arenaHalfSize,
    cursorMesh,
    rebuild,
    setPreviewCursor(visible, pos, kind, rotY) {
      cursorMesh.visible = visible;
      if (!visible) return;
      cursorMesh.position.copy(pos);
      cursorMesh.rotation.y = rotY;
      if (kind === 'tower') cursorMesh.scale.set(1, 10, 1);
      else if (kind === 'platform') cursorMesh.scale.set(1.1, 1, 1.1);
      else if (kind === 'crystal') cursorMesh.scale.set(0.6, 5, 0.6);
      else cursorMesh.scale.set(0.8, 1.6, 0.8);
    },
    spawnShockwave,
    update(dt, elapsed) {
      for (const r of relays) {
        const speed = r.stabilized ? 2.4 : 0.8 + r.progress * 1.4;
        if (r.ringOuter) r.ringOuter.rotation.z += dt * speed;
        if (r.ringInner) r.ringInner.rotation.x -= dt * speed * 1.2;
        if (r.core) r.core.rotation.y += dt * speed;
        const bm = r.beam.material as THREE.MeshBasicMaterial;
        bm.color.setHex(r.stabilized ? 0x32f59b : 0x52f7ff);
      }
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
      cursorMat.opacity = 0.35 + Math.sin(elapsed * 5) * 0.15;
    },
    dispose() {
      floorMat.dispose();
      cursorMat.dispose();
      shockGeo.dispose();
    },
  };
  return ctx;
}
