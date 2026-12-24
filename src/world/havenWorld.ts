import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { WORLDS } from '../core/data.js';
import type { PhysicsDebris, WorldId } from '../types.js';

export interface ObstacleCylinder {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface HavenPortalNode {
  worldId: WorldId;
  name: string;
  pos: THREE.Vector3;
  vortexMat: THREE.ShaderMaterial;
  ring: THREE.Object3D | null;
  beacon: THREE.Mesh;
}

export interface HavenLoreNode {
  loreIndex: number; // 0..2 for 'haven'
  pos: THREE.Vector3;
  crystal: THREE.Mesh;
  discovered: boolean;
}

export interface HavenSurvivorNpc {
  group: THREE.Group;
  model: THREE.Group;
  center: THREE.Vector3;
  radius: number;
  angle: number;
  speed: number;
  walkPhase: number;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
}

export interface HavenWorldContext {
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  debris: PhysicsDebris[];
  portalPos: THREE.Vector3;
  portals: HavenPortalNode[];
  commanderPos: THREE.Vector3;
  lyraPos: THREE.Vector3;
  rookPos: THREE.Vector3;
  maraPos: THREE.Vector3;
  mpTerminalPos: THREE.Vector3;
  armoryPos: THREE.Vector3;
  purifierPos: THREE.Vector3;
  trainingDummyPos: THREE.Vector3;
  loreTerminals: HavenLoreNode[];
  survivors: HavenSurvivorNpc[];
  arenaRadius: number;
  setCompletedWorlds(count: number): void;
  flashTrainingDummy(): void;
  update(dt: number, elapsed: number, playerPos?: THREE.Vector3, playerInfectedStage?: number): void;
}

function makePortalVortexMaterial(accentHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(accentHex) },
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
        vec3 col = mix(uColorB, uColorA, swirl * 0.78 + r * 0.22);
        float alpha = edge * (0.48 + 0.42 * swirl);
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
  });
}

export function createHavenWorld(assets: LoadedAssets): HavenWorldContext {
  const group = new THREE.Group();
  group.name = 'World_LastHaven';
  const obstacles: ObstacleCylinder[] = [];
  const debris: PhysicsDebris[] = [];
  const portals: HavenPortalNode[] = [];
  const arenaRadius = 52;

  // Main Sanctuary Plaza Floor
  const floorGeo = new THREE.CylinderGeometry(arenaRadius + 4, arenaRadius + 6, 1.2, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: assets.textures.havenFloor,
    color: 0xffffff,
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
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.5,
  });
  for (const r of [7.5, 19, 34, 46]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r + 0.14, 56), ringMat);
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

  // Evolution monument orbiting shards around the Spire (brighten as worlds are cleared)
  const monumentShards: THREE.Mesh[] = [];
  const shardGeo = new THREE.OctahedronGeometry(0.45, 0);
  for (let i = 0; i < 8; i++) {
    const wMeta = WORLDS[i + 1];
    const sMat = new THREE.MeshStandardMaterial({
      color: 0x384b60,
      emissive: new THREE.Color(wMeta.accent),
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.7,
    });
    const shard = new THREE.Mesh(shardGeo, sMat);
    const a = (i / 8) * Math.PI * 2;
    shard.position.set(Math.cos(a) * 6.2, 6.4, Math.sin(a) * 6.2);
    group.add(shard);
    monumentShards.push(shard);
  }

  // Portal Nexus Arc: All 8 Apocalypses + Realm Zero Gate
  const portalWorlds = WORLDS.filter((w) => w.id !== 'haven');
  const vortexGeo = new THREE.CircleGeometry(1.75, 28);
  const beaconGeo = new THREE.CylinderGeometry(0.18, 0.42, 16, 10, 1, true);

  portalWorlds.forEach((w, idx) => {
    // Spread across the northern semicircle from angle -150 deg to -30 deg
    const frac = idx / (portalWorlds.length - 1);
    const angle = -Math.PI * 0.88 + frac * Math.PI * 0.76; // arc in -Z hemisphere
    const radius = w.id === 'impact' ? 24 : 33;
    const px = Math.cos(angle) * radius;
    const pz = Math.sin(angle) * radius;
    const pos = new THREE.Vector3(w.id === 'impact' ? 0 : px, 0, w.id === 'impact' ? -24 : pz);

    const portal = cloneModel(assets.models.worldPortal);
    portal.position.copy(pos);
    portal.scale.setScalar(w.id === 'impact' ? 1.05 : 0.86);
    portal.lookAt(0, 0, 0);
    group.add(portal);

    const vortexMat = makePortalVortexMaterial(w.accent);
    const vortex = new THREE.Mesh(vortexGeo, vortexMat);
    vortex.position.set(pos.x, w.id === 'impact' ? 3.0 : 2.55, pos.z);
    vortex.lookAt(0, vortex.position.y, 0);
    group.add(vortex);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(w.accent),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(pos.x, 8, pos.z);
    group.add(beacon);

    portals.push({
      worldId: w.id,
      name: w.name,
      pos,
      vortexMat,
      ring: portal.getObjectByName('PortalRing') ?? null,
      beacon,
    });
  });

  const portalPos = portals.find((p) => p.worldId === 'impact')?.pos.clone() ?? new THREE.Vector3(0, 0, -24);

  // Mission HQ with Commander Vance at (-14, 0, -10)
  const commanderPos = new THREE.Vector3(-14, 0, -10);
  const commander = cloneModel(assets.models.npcCommander);
  commander.position.copy(commanderPos);
  commander.rotation.y = Math.PI * 0.22;
  group.add(commander);
  obstacles.push({ x: commanderPos.x, z: commanderPos.z, radius: 0.7, height: 2.0 });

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

  // Dr. Lyra Chen & Fracture Research Lab at (-18, 0, 10)
  const lyraPos = new THREE.Vector3(-18, 0, 10);
  const lyra = cloneModel(assets.models.npcCommander);
  lyra.position.copy(lyraPos);
  lyra.rotation.y = Math.PI * 0.7;
  group.add(lyra);
  obstacles.push({ x: lyraPos.x, z: lyraPos.z, radius: 0.7, height: 2.0 });

  const labGroup = new THREE.Group();
  labGroup.position.set(lyraPos.x - 2.4, 0, lyraPos.z + 1.2);
  const labPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 1.1, 12), hqBaseMat);
  labPedestal.position.y = 0.55;
  const labTubeMat = new THREE.MeshStandardMaterial({
    color: 0x32f59b,
    emissive: 0x2de2ff,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.2,
  });
  const labTube = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.8, 16), labTubeMat);
  labTube.position.y = 2.4;
  const labCrystal = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0xb64cff, emissive: 0xb64cff, emissiveIntensity: 2.0, roughness: 0.2 })
  );
  labCrystal.position.y = 2.4;
  labGroup.add(labPedestal, labTube, labCrystal);
  group.add(labGroup);
  obstacles.push({ x: labGroup.position.x, z: labGroup.position.z, radius: 1.8, height: 3.8 });

  // Multiplayer Ops Relay Terminal at (18, 0, 10)
  const mpTerminalPos = new THREE.Vector3(18, 0, 10);
  const mpGroup = new THREE.Group();
  mpGroup.position.copy(mpTerminalPos);
  const mpBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 0.45, 8), hqBaseMat);
  mpBase.position.y = 0.22;
  const mpPillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 0.7), hqBaseMat);
  mpPillar.position.y = 1.4;
  const mpGlobeMat = new THREE.MeshStandardMaterial({
    color: 0x2de2ff,
    emissive: 0x2de2ff,
    emissiveIntensity: 1.9,
    wireframe: true,
  });
  const mpGlobe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), mpGlobeMat);
  mpGlobe.position.y = 3.35;
  mpGroup.add(mpBase, mpPillar, mpGlobe);
  group.add(mpGroup);
  obstacles.push({ x: mpTerminalPos.x, z: mpTerminalPos.z, radius: 1.9, height: 3.6 });

  // Armory, Crafting & Quartermaster Rook at (11, 0, 18)
  const armoryPos = new THREE.Vector3(11, 0, 18);
  const rookPos = new THREE.Vector3(13.4, 0, 16.5);
  const rookNpc = cloneModel(assets.models.npcCommander);
  rookNpc.position.copy(rookPos);
  rookNpc.rotation.y = -Math.PI * 0.65;
  group.add(rookNpc);
  obstacles.push({ x: rookPos.x, z: rookPos.z, radius: 0.7, height: 2.0 });

  const armoryGroup = new THREE.Group();
  armoryGroup.position.copy(armoryPos);
  const armPad = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.35, 16), hqBaseMat);
  armPad.position.y = 0.175;
  const armFrame = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.12, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0xffa834, emissiveIntensity: 1.3, roughness: 0.25 })
  );
  armFrame.position.y = 0.4;
  armoryGroup.add(armPad, armFrame);
  group.add(armoryGroup);

  // Scout Mara Okafor at (-11, 0, 18) — transitions to Mara's Memorial Shrine once Ch.7+ cleared!
  const maraPos = new THREE.Vector3(-11, 0, 18);
  const maraNpc = cloneModel(assets.models.player);
  maraNpc.position.copy(maraPos);
  maraNpc.rotation.y = Math.PI * 0.28;
  group.add(maraNpc);

  const maraMemorial = new THREE.Group();
  maraMemorial.position.copy(maraPos);
  const memBase = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 0.65, 8), hqBaseMat);
  memBase.position.y = 0.32;
  const memStele = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.4, 0.28),
    new THREE.MeshStandardMaterial({
      color: 0x20354a,
      emissive: 0x2de2ff,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
  );
  memStele.position.y = 1.65;
  const memFlame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0xffa834, emissiveIntensity: 2.4 })
  );
  memFlame.position.y = 3.2;
  maraMemorial.add(memBase, memStele, memFlame);
  maraMemorial.visible = false;
  group.add(maraMemorial);
  obstacles.push({ x: maraPos.x, z: maraPos.z, radius: 0.85, height: 2.6 });

  // 3 Haven Lore Data Terminals (world: 'haven')
  const loreTerminals: HavenLoreNode[] = [];
  const havenLoreCoords = [
    new THREE.Vector3(-7.5, 0, -4.5),
    new THREE.Vector3(-21, 0, 5.5),
    new THREE.Vector3(7.5, 0, 7.5),
  ];
  const loreCrysGeo = new THREE.OctahedronGeometry(0.38, 0);
  havenLoreCoords.forEach((lp, idx) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.95, 8), hqBaseMat);
    ped.position.set(lp.x, 0.48, lp.z);
    const cMat = new THREE.MeshStandardMaterial({
      color: 0x2de2ff,
      emissive: 0x2de2ff,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });
    const crys = new THREE.Mesh(loreCrysGeo, cMat);
    crys.position.set(lp.x, 1.55, lp.z);
    group.add(ped, crys);
    loreTerminals.push({ loreIndex: idx, pos: lp, crystal: crys, discovered: false });
  });

  // Combat Training Holo-Dummy in Training Zone (16, 0, -7)
  const trainingDummyPos = new THREE.Vector3(16, 0, -7);
  const dummyMat = new THREE.MeshStandardMaterial({
    color: 0xff8a2b,
    emissive: 0xff6b2e,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const trainingDummy = new THREE.Group();
  trainingDummy.position.copy(trainingDummyPos);
  const dBase = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.3, 12), hqBaseMat);
  dBase.position.y = 0.15;
  const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.75, 10), dummyMat);
  dBody.position.y = 1.25;
  const dHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), dummyMat);
  dHead.position.y = 2.45;
  trainingDummy.add(dBase, dBody, dHead);
  group.add(trainingDummy);
  obstacles.push({ x: trainingDummyPos.x, z: trainingDummyPos.z, radius: 0.85, height: 2.6 });
  let dummyFlashTimer = 0;

  // 6 Ambient Strolling Haven Survivors (gives Last Haven living settlement atmosphere!)
  const survivors: HavenSurvivorNpc[] = [];
  const survivorRoutes = [
    { cx: 0, cz: 0, r: 12.5, speed: 0.22, start: 0.2 },
    { cx: 0, cz: 0, r: 15.0, speed: -0.18, start: 2.1 },
    { cx: -10, cz: 6, r: 5.5, speed: 0.3, start: 1.0 },
    { cx: 10, cz: 6, r: 5.8, speed: -0.27, start: 3.4 },
    { cx: 0, cz: 20, r: 7.2, speed: 0.24, start: 4.5 },
    { cx: 0, cz: -14, r: 9.0, speed: -0.2, start: 5.3 },
  ];
  survivorRoutes.forEach((rt, idx) => {
    const sg = new THREE.Group();
    const sm = cloneModel(idx % 2 === 0 ? assets.models.player : assets.models.npcCommander);
    sm.scale.setScalar(0.94);
    sg.add(sm);
    sg.position.set(rt.cx + Math.cos(rt.start) * rt.r, 0, rt.cz + Math.sin(rt.start) * rt.r);
    group.add(sg);
    survivors.push({
      group: sg,
      model: sm,
      center: new THREE.Vector3(rt.cx, 0, rt.cz),
      radius: rt.r,
      angle: rt.start,
      speed: rt.speed,
      walkPhase: idx * 1.4,
      legL: sm.getObjectByName('LegL') ?? null,
      legR: sm.getObjectByName('LegR') ?? null,
      armL: sm.getObjectByName('ArmL') ?? null,
      armR: sm.getObjectByName('ArmR') ?? null,
    });
  });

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

  // Ability Training Area at (16, 0, -7) with interactive physics cubes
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

  // Ambient Patrolling Haven Security Drones (living settlement feel)
  const drones: Array<{ mesh: THREE.Group; radius: number; speed: number; phase: number; height: number }> = [];
  const droneBodyMat = new THREE.MeshStandardMaterial({ color: 0xd0e4f7, metalness: 0.7, roughness: 0.25 });
  const droneEyeMat = new THREE.MeshStandardMaterial({ color: 0x2de2ff, emissive: 0x2de2ff, emissiveIntensity: 2.2 });
  for (let i = 0; i < 4; i++) {
    const dg = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), droneBodyMat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.28), hqBaseMat);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), droneEyeMat);
    eye.position.z = 0.34;
    dg.add(hull, wing, eye);
    group.add(dg);
    drones.push({
      mesh: dg,
      radius: 14 + i * 7,
      speed: 0.24 + (i % 2) * 0.14,
      phase: i * 1.57,
      height: 5.5 + (i % 3) * 2.2,
    });
  }

  // Perimeter Futuristic Bastion Architecture (composite multi-tier towers)
  const towerMat = new THREE.MeshStandardMaterial({
    map: assets.textures.buildingFacade,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.5,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3e, metalness: 0.72, roughness: 0.32 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x2de2ff,
    emissive: 0x2de2ff,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const towerCount = 14;
  for (let i = 0; i < towerCount; i++) {
    const a = (i / towerCount) * Math.PI * 2 + 0.14;
    const dist = arenaRadius + 3.0;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    const h = 16 + (i % 3) * 9;
    const w = 5.5 + (i % 2) * 2.2;
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    tGroup.lookAt(0, 0, 0);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4.2), towerMat);
    body.position.y = h * 0.5;
    body.receiveShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 2.2, 3.2), capMat);
    crown.position.y = h + 1.1;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, h * 0.8, 0.28), trimMat);
    strip.position.set(0, h * 0.5, 2.18);
    tGroup.add(body, crown, strip);
    group.add(tGroup);
  }

  let completedCount = 0;

  return {
    group,
    obstacles,
    debris,
    portalPos,
    portals,
    commanderPos,
    lyraPos,
    rookPos,
    maraPos,
    mpTerminalPos,
    armoryPos,
    purifierPos,
    trainingDummyPos,
    loreTerminals,
    survivors,
    arenaRadius,
    setCompletedWorlds(count: number) {
      completedCount = count;
      monumentShards.forEach((sh, i) => {
        const mat = sh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = i < count ? 2.4 : 0.35;
      });
      // Story consequence: after Ch.7 Warfront sacrifice, Mara's Memorial replaces her in Last Haven
      const maraFallen = count >= 7;
      maraNpc.visible = !maraFallen;
      maraMemorial.visible = maraFallen;
    },
    flashTrainingDummy() {
      dummyFlashTimer = 0.24;
    },
    update(dt: number, elapsed: number, playerPos?: THREE.Vector3, playerInfectedStage = 0) {
      for (const p of portals) {
        p.vortexMat.uniforms.uTime.value = elapsed;
        if (p.ring) p.ring.rotation.y += dt * 0.9;
      }
      if (spireCore) {
        spireCore.rotation.y += dt * (0.65 + completedCount * 0.12);
        spireCore.position.y = 7.6 + Math.sin(elapsed * 1.8) * 0.35;
      }
      if (halo1) halo1.rotation.z += dt * 0.45;
      if (halo2) halo2.rotation.x -= dt * 0.6;

      monumentShards.forEach((sh, i) => {
        const a = (i / 8) * Math.PI * 2 + elapsed * 0.25;
        sh.position.set(Math.cos(a) * 6.2, 6.2 + Math.sin(elapsed * 2 + i) * 0.45, Math.sin(a) * 6.2);
        sh.rotation.y += dt * 1.4;
      });

      for (const lt of loreTerminals) {
        lt.crystal.rotation.y += dt * 1.7;
        lt.crystal.position.y = 1.55 + Math.sin(elapsed * 2.4 + lt.loreIndex) * 0.14;
        if (lt.discovered) {
          (lt.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
        }
      }

      if (dummyFlashTimer > 0) {
        dummyFlashTimer = Math.max(0, dummyFlashTimer - dt);
        const s = 1 + (dummyFlashTimer / 0.24) * 0.16;
        trainingDummy.scale.set(s, s, s);
        dummyMat.emissive.setHex(0xffd24c);
      } else {
        trainingDummy.scale.set(1, 1, 1);
        dummyMat.emissive.setHex(0xff6b2e);
      }

      if (maraMemorial.visible) {
        memFlame.rotation.y += dt * 1.8;
        memFlame.position.y = 3.2 + Math.sin(elapsed * 2.5) * 0.12;
      }

      // Animate strolling Haven survivors — flee/recoil if player enters Stage 3+ Infected!
      for (const sv of survivors) {
        let fleeMult = 1.0;
        if (playerPos && playerInfectedStage >= 3) {
          const d = sv.group.position.distanceTo(playerPos);
          if (d < 9.5) fleeMult = 2.6;
        }
        sv.angle += dt * sv.speed * fleeMult;
        const nx = sv.center.x + Math.cos(sv.angle) * sv.radius;
        const nz = sv.center.z + Math.sin(sv.angle) * sv.radius;
        const dx = nx - sv.group.position.x;
        const dz = nz - sv.group.position.z;
        sv.group.position.set(nx, 0, nz);
        sv.model.rotation.y = Math.atan2(dx, dz);
        sv.walkPhase += dt * (4.5 * fleeMult);
        const sw = Math.sin(sv.walkPhase) * 0.5;
        if (sv.legL) sv.legL.rotation.x = sw;
        if (sv.legR) sv.legR.rotation.x = -sw;
        if (sv.armL) sv.armL.rotation.x = -sw * 0.7;
        if (sv.armR) sv.armR.rotation.x = sw * 0.7;
      }

      hqHolo.rotation.y += dt * 1.1;
      hqHolo.position.y = 1.75 + Math.sin(elapsed * 2.4) * 0.14;
      labCrystal.rotation.y -= dt * 1.5;
      labCrystal.position.y = 2.4 + Math.sin(elapsed * 2.2) * 0.15;
      mpGlobe.rotation.y += dt * 0.8;
      mpGlobe.rotation.x += dt * 0.35;

      for (const d of drones) {
        const a = elapsed * d.speed + d.phase;
        const nx = Math.cos(a) * d.radius;
        const nz = Math.sin(a) * d.radius;
        const ny = d.height + Math.sin(elapsed * 2.1 + d.phase) * 0.55;
        d.mesh.position.set(nx, ny, nz);
        d.mesh.lookAt(Math.cos(a + 0.2) * d.radius, ny, Math.sin(a + 0.2) * d.radius);
      }
    },
  };
}
