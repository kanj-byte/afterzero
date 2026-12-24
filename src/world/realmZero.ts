import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { buildHumanRig } from '../entities/humanRig.js';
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
  storyNpcPos: THREE.Vector3 | null;
  storyNpcLabel: string;
  bossCorePos: THREE.Vector3 | null;
  shockwaves: ShockwaveRing[];
  arenaHalfSize: number;
  cursorMesh: THREE.Mesh;
  getGroundY(x: number, z: number): number;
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
  let storyNpcPos: THREE.Vector3 | null = null;
  let storyNpcLabel = 'WORLD GUIDE';
  let bossCorePos: THREE.Vector3 | null = null;
  const shockwaves: ShockwaveRing[] = [];
  const arenaHalfSize = 62;

  const getGroundY = (x: number, z: number): number => {
    const style = blueprint.story?.terrainStyle ?? 'flat';
    const r = Math.hypot(x, z);
    if (style === 'flat' || r < 14) return 0;
    const blend = Math.min(1, (r - 14) / 14);
    if (style === 'hills') {
      return (Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3.2 + Math.sin((x + z) * 0.05) * 1.6) * blend;
    }
    if (style === 'canyon') {
      const trench = Math.abs(x) < 12 ? -1.4 : Math.min(5.2, (Math.abs(x) - 12) * 0.16);
      return trench * blend;
    }
    // archipelago stepped islands
    return Math.max(0, Math.sin(x * 0.09) * Math.sin(z * 0.09) * 3.5) * blend;
  };

  const contentGroup = new THREE.Group();
  group.add(contentGroup);

  // Sculptable Terrain Floor + subtle build grid
  const floorMat = new THREE.MeshStandardMaterial({
    map: assets.textures.havenFloor,
    color: 0xb8d4f0,
    roughness: 0.62,
    metalness: 0.22,
  });
  const floorGeo = new THREE.PlaneGeometry(150, 150, 44, 44);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  group.add(floor);

  const grid = new THREE.GridHelper(120, 30, 0x2de2ff, 0x1d3450);
  grid.position.y = 0.05;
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
          emissiveIntensity: 1.4,
          roughness: 0.18,
          metalness: 0.5,
        });
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 5.5 * s, 6), mat);
        spire.position.set(piece.x, piece.y + 2.75 * s, piece.z);
        contentGroup.add(spire);
        obstacles.push({ x: piece.x, z: piece.z, radius: 1.4 * s, height: piece.y + 5.5 * s });
        break;
      }
      case 'shelter': {
        // Realistic modular cabin with doorway, walls, interior floor & roof
        const cabin = new THREE.Group();
        const gy = piece.y + getGroundY(piece.x, piece.z);
        cabin.position.set(piece.x, gy, piece.z);
        cabin.rotation.y = piece.rotY;
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x5c646e, roughness: 0.85, metalness: 0.12 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.55, metalness: 0.65 });
        const back = new THREE.Mesh(new THREE.BoxGeometry(6.2 * s, 3.6 * s, 0.35), wallMat);
        back.position.set(0, 1.8 * s, -2.6 * s);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6 * s, 5.2 * s), wallMat);
        sideL.position.set(-3.0 * s, 1.8 * s, 0);
        const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6 * s, 5.2 * s), wallMat);
        sideR.position.set(3.0 * s, 1.8 * s, 0);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8 * s, 0.35, 5.8 * s), roofMat);
        roof.position.set(0, 3.7 * s, 0);
        const interiorLamp = new THREE.PointLight(0xffbe74, 2.4, 14);
        interiorLamp.position.set(0, 2.8 * s, 0);
        cabin.add(back, sideL, sideR, roof, interiorLamp);
        contentGroup.add(cabin);
        platforms.push({
          mesh: roof,
          minX: piece.x - 3.3 * s,
          maxX: piece.x + 3.3 * s,
          minZ: piece.z - 2.8 * s,
          maxZ: piece.z + 2.8 * s,
          topY: gy + 3.85 * s,
          ttl: 999999,
        });
        break;
      }
      case 'wall': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const mat = new THREE.MeshStandardMaterial({ color: 0x525862, roughness: 0.86, metalness: 0.14 });
        const wall = new THREE.Mesh(new THREE.BoxGeometry(6.5 * s, 3.8 * s, 0.65), mat);
        wall.position.set(piece.x, gy + 1.9 * s, piece.z);
        wall.rotation.y = piece.rotY;
        contentGroup.add(wall);
        obstacles.push({ x: piece.x, z: piece.z, radius: 1.8 * s, height: gy + 3.8 * s });
        break;
      }
      case 'road': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.9, metalness: 0.08 });
        const slab = new THREE.Mesh(new THREE.BoxGeometry(5.2 * s, 0.18, 9.0 * s), roadMat);
        slab.position.set(piece.x, gy + 0.09, piece.z);
        slab.rotation.y = piece.rotY;
        slab.receiveShadow = true;
        contentGroup.add(slab);
        break;
      }
      case 'bridge': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const bMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.52, metalness: 0.68 });
        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4 * s, 0.45, 11.0 * s), bMat);
        deck.position.set(piece.x, gy + 0.25, piece.z);
        deck.rotation.y = piece.rotY;
        contentGroup.add(deck);
        platforms.push({
          mesh: deck,
          minX: piece.x - 4.8 * s,
          maxX: piece.x + 4.8 * s,
          minZ: piece.z - 5.5 * s,
          maxZ: piece.z + 5.5 * s,
          topY: gy + 0.48,
          ttl: 999999,
        });
        break;
      }
      case 'lamp': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.45, metalness: 0.78 });
        const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb854, emissiveIntensity: 1.5 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.6 * s, 8), poleMat);
        pole.position.set(piece.x, gy + 2.3 * s, piece.z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24 * s, 8, 8), bulbMat);
        bulb.position.set(piece.x, gy + 4.65 * s, piece.z);
        const pt = new THREE.PointLight(0xffc26e, 3.2, 18);
        pt.position.set(piece.x, gy + 4.5 * s, piece.z);
        contentGroup.add(pole, bulb, pt);
        break;
      }
      case 'tree': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.92 });
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x2b6844, roughness: 0.7 });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.52 * s, 4.2 * s, 7), trunkMat);
        trunk.position.set(piece.x, gy + 2.1 * s, piece.z);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 * s, 0), leafMat);
        crown.position.set(piece.x, gy + 4.6 * s, piece.z);
        contentGroup.add(trunk, crown);
        obstacles.push({ x: piece.x, z: piece.z, radius: 0.75 * s, height: gy + 5.5 * s });
        break;
      }
      case 'story_npc': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const rig = buildHumanRig({
          jacketColor: 0x2f4b66,
          armorColor: 0x223040,
          pantsColor: 0x1b222c,
          accentColor: 0x52f7ff,
          hairStyle: 'short_swept',
        });
        rig.root.position.set(piece.x, gy, piece.z);
        rig.root.rotation.y = piece.rotY;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.08, 24),
          new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(piece.x, gy + 0.08, piece.z);
        contentGroup.add(rig.root, ring);
        storyNpcPos = new THREE.Vector3(piece.x, gy, piece.z);
        storyNpcLabel = piece.label || blueprint.story?.npcName || 'WORLD GUIDE';
        break;
      }
      case 'boss_core': {
        const gy = piece.y + getGroundY(piece.x, piece.z);
        const coreMat = new THREE.MeshStandardMaterial({
          color: 0xff2e5b,
          emissive: 0xff2e5b,
          emissiveIntensity: 1.6,
          roughness: 0.25,
        });
        const ped = new THREE.Mesh(new THREE.TorusGeometry(3.2 * s, 0.28, 8, 24), coreMat);
        ped.rotation.x = Math.PI / 2;
        ped.position.set(piece.x, gy + 0.35, piece.z);
        contentGroup.add(ped);
        bossCorePos = new THREE.Vector3(piece.x, gy, piece.z);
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

    // Sculpt the creator terrain dynamically based on terrainStyle!
    const fPos = floorGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fPos.count; i++) {
      fPos.setY(i, getGroundY(fPos.getX(i), fPos.getZ(i)));
    }
    fPos.needsUpdate = true;
    floorGeo.computeVertexNormals();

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
    storyNpcPos = null;
    bossCorePos = null;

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
    get storyNpcPos() {
      return storyNpcPos;
    },
    get storyNpcLabel() {
      return storyNpcLabel;
    },
    get bossCorePos() {
      return bossCorePos;
    },
    shockwaves,
    arenaHalfSize,
    cursorMesh,
    getGroundY,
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
