import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import {
  createVolumetricLightMaterial,
  type ArchitecturalMaterials,
} from '../core/pbrMaterials.js';
import {
  createPlanarWaterReflector,
  createRealisticFireCluster,
  createVolumetricFogLayer,
  type PlanarWaterHandle,
  type RealisticFireHandle,
} from '../core/advancedShaders.js';
import { buildHumanRig } from '../entities/humanRig.js';
import type { SpatialAmbienceSource } from '../audio/sound.js';
import type { ArchitectBlock, ObstacleBox, PhysicsDebris, WorldId } from '../types.js';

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

export type HavenNpcRole = 'walker' | 'engineer' | 'scientist' | 'guard' | 'merchant' | 'converse';

export interface HavenSurvivorNpc {
  role: HavenNpcRole;
  group: THREE.Group;
  model: THREE.Group;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  pauseTimer: number;
  baseYaw: number;
  speed: number;
  walkPhase: number;
  sparkTimer: number;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  head: THREE.Object3D | null;
  torso: THREE.Object3D | null;
}

export interface HavenWorldContext {
  group: THREE.Group;
  obstacles: ObstacleCylinder[];
  boxObstacles: ObstacleBox[];
  platforms: ArchitectBlock[];
  debris: PhysicsDebris[];
  portalPos: THREE.Vector3;
  portals: HavenPortalNode[];
  coreConsolePos: THREE.Vector3;
  commanderPos: THREE.Vector3;
  lyraPos: THREE.Vector3;
  rookPos: THREE.Vector3;
  maraPos: THREE.Vector3;
  mpTerminalPos: THREE.Vector3;
  armoryPos: THREE.Vector3;
  vaultForgePos: THREE.Vector3;
  purifierPos: THREE.Vector3;
  medPurifierPos: THREE.Vector3;
  trainingDummyPos: THREE.Vector3;
  loreTerminals: HavenLoreNode[];
  survivors: HavenSurvivorNpc[];
  spatialSources: SpatialAmbienceSource[];
  arenaRadius: number;
  getGroundY(x: number, z: number): number;
  getDistrictName(x: number, y: number, z: number): string;
  setCompletedWorlds(count: number): void;
  setReflectionsEnabled(enabled: boolean): void;
  flashTrainingDummy(): void;
  update(
    dt: number,
    elapsed: number,
    playerPos?: THREE.Vector3,
    playerInfectedStage?: number,
    onSpark?: (pos: THREE.Vector3) => void
  ): void;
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
        float swirl = sin(a * 6.0 - uTime * 3.0 + r * 7.5) * 0.5 + 0.5;
        float core = 1.0 - smoothstep(0.0, 0.85, r);
        float edge = 1.0 - smoothstep(0.72, 1.0, r);
        vec3 col = mix(uColorB, uColorA, swirl * 0.65 + r * 0.35) + vec3(0.45, 0.72, 0.9) * core * 0.45;
        float alpha = edge * (0.52 + 0.38 * swirl);
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
  });
}

/**
 * PART 2 — LAST HAVEN: COMPLETE TRANSFORMATION
 * Monumental, multi-district survivor civilization built around THE FRACTURE CORE,
 * featuring 7 interconnected districts, walk-in structures, an underground Generator Vault,
 * elevated Observation Skybridge, VTOL Landing Pad with docked Dropship, 20 living NPCs,
 * and the Grand North Gatehouse connecting directly into THE MULTIVERSE HUB.
 */
export function createHavenWorld(
  assets: LoadedAssets,
  mats: ArchitecturalMaterials
): HavenWorldContext {
  const group = new THREE.Group();
  group.name = 'World_LastHaven';

  const obstacles: ObstacleCylinder[] = [];
  const boxObstacles: ObstacleBox[] = [];
  const platforms: ArchitectBlock[] = [];
  const debris: PhysicsDebris[] = [];
  const portals: HavenPortalNode[] = [];
  const loreTerminals: HavenLoreNode[] = [];
  const survivors: HavenSurvivorNpc[] = [];
  const arenaRadius = 86;

  // Helper to add a solid wall / pillar with matching collision box
  const addSolidBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    if (collide) {
      boxObstacles.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
      });
    }
    return m;
  };

  // Helper to add a flat walkable deck or sloped walkable ramp
  const addWalkableDeck = (
    x: number,
    y: number,
    z: number,
    w: number,
    thickness: number,
    d: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), mat);
    m.position.set(x, y - thickness * 0.5, z);
    m.receiveShadow = true;
    m.castShadow = true;
    group.add(m);
    platforms.push({
      mesh: m,
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      topY: y,
      ttl: 999999,
    });
    return m;
  };

  const addWalkableRamp = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    startY: number,
    endY: number,
    axis: 'x' | 'z',
    mat: THREE.Material
  ): THREE.Mesh => {
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const cy = (startY + endY) * 0.5 - 0.18;
    const span = axis === 'x' ? maxX - minX : maxZ - minZ;
    const width = axis === 'x' ? maxZ - minZ : maxX - minX;
    const dy = endY - startY;
    const len = Math.hypot(span, dy);
    const tilt = Math.atan2(dy, span);
    const geo =
      axis === 'x'
        ? new THREE.BoxGeometry(len, 0.36, width)
        : new THREE.BoxGeometry(width, 0.36, len);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    if (axis === 'x') mesh.rotation.z = tilt;
    else mesh.rotation.x = -tilt;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    platforms.push({
      mesh,
      minX,
      maxX,
      minZ,
      maxZ,
      topY: Math.max(startY, endY),
      ttl: 999999,
      slopeAxis: axis,
      slopeStartY: startY,
      slopeEndY: endY,
    });
    return mesh;
  };

  // Contact AO shadow patch under major buildings & props for grounded realism
  const addContactPatch = (x: number, z: number, sx: number, sz: number, y = 0.025) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), assets.contactShadowMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    group.add(p);
  };

  // =========================================================================
  // 1. MULTI-TIERED SETTLEMENT GROUND DECK & OUTER CANYON/BASTION HORIZON
  // =========================================================================
  // Main outer industrial concrete/asphalt expanse (with opening cut for East Sub-Level Vault ramp!)
  // Core central plaza disk (PBR haven floor)
  const centerPlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 29, 0.6, 48),
    mats.havenFloorPbr
  );
  centerPlaza.position.y = -0.28;
  centerPlaza.receiveShadow = true;
  group.add(centerPlaza);

  // Outer settlement deck built as clean slabs around the East Vault descent bay (x: 42..64, z: -12..12)
  const addGroundSlab = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), mats.darkAsphaltDeck);
    slab.position.set((minX + maxX) * 0.5, -0.32, (minZ + maxZ) * 0.5);
    slab.receiveShadow = true;
    group.add(slab);
  };
  addGroundSlab(-96, 42, -96, 96);  // Main West/Center/North/South territory
  addGroundSlab(42, 96, -96, -12);  // Northeast industrial & landing territory
  addGroundSlab(42, 96, 12, 96);    // Southeast residential & market territory
  addGroundSlab(66, 96, -12, 12);   // Far East wall backing behind vault

  // Restrained recessed energy conduits running physically across the plaza from the Fracture Core
  const conduitGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3ab6d8,
    emissive: 0x249ec4,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.5,
  });
  for (const r of [11.5, 27.5]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r + 0.14, 64), conduitGlowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);
  }
  // 8 radial steel-jacketed power ducts running out into the districts
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 30), mats.structuralSteel);
    duct.position.set(Math.sin(a) * 24, 0.04, Math.cos(a) * 24);
    duct.rotation.y = a;
    duct.receiveShadow = true;
    group.add(duct);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 29.5), conduitGlowMat);
    strip.position.set(Math.sin(a) * 24, 0.045, Math.cos(a) * 24);
    strip.rotation.y = a;
    group.add(strip);
  }

  // =========================================================================
  // 2. THE FRACTURE CORE — MONUMENTAL CENTRAL LANDMARK (Center 0, 0, 0)
  // =========================================================================
  const coreGroup = new THREE.Group();
  coreGroup.name = 'TheFractureCore';
  group.add(coreGroup);

  // Heavy stepped octagonal concrete foundation plinth
  const plinthA = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.6, 1.1, 8), mats.weatheredConcrete);
  plinthA.position.y = 0.55;
  plinthA.castShadow = true;
  plinthA.receiveShadow = true;
  const plinthB = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 1.4, 8), mats.brushedGunmetal);
  plinthB.position.y = 1.8;
  plinthB.castShadow = true;
  plinthB.receiveShadow = true;
  coreGroup.add(plinthA, plinthB);
  obstacles.push({ x: 0, z: 0, radius: 8.6, height: 34 });

  // Original Haven Spire anchored cleanly at the heart as the inner containment core
  const spire = cloneModel(assets.models.havenSpire);
  spire.position.set(0, 2.2, 0);
  spire.scale.setScalar(1.38);
  coreGroup.add(spire);
  const spireCore = spire.getObjectByName('SpireCore');
  const halo1 = spire.getObjectByName('HaloRing1');
  const halo2 = spire.getObjectByName('HaloRing2');

  // 4 Colossal Angled Containment Buttress Pylons + Reciprocating Hydraulic Dampers
  const pistons: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylonG = new THREE.Group();
    pylonG.rotation.y = a;
    const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.2, 4.5), mats.weatheredConcrete);
    baseFoot.position.set(0, 2.1, 8.8);
    baseFoot.castShadow = true;
    baseFoot.receiveShadow = true;

    const mainStrut = new THREE.Mesh(new THREE.BoxGeometry(1.85, 29, 2.4), mats.brushedGunmetal);
    mainStrut.position.set(0, 15.5, 6.8);
    mainStrut.rotation.x = 0.14;
    mainStrut.castShadow = true;

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 6.2), mats.structuralSteel);
    upperArm.position.set(0, 28.5, 4.2);
    upperArm.castShadow = true;

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 7.5, 10), mats.hazardStripe);
    piston.position.set(0, 12.0, 5.4);
    pistons.push(piston);

    pylonG.add(baseFoot, mainStrut, upperArm, piston);
    coreGroup.add(pylonG);
  }

  // Enormous Overhead Containment Crown Truss (y = 28.5m)
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.72, 10, 32), mats.structuralSteel);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = 28.5;
  crownRing.castShadow = true;
  coreGroup.add(crownRing);

  // 3 Counter-Rotating Precision Stabilizer Gimbals around the glowing plasma chamber
  const gimbalMat = new THREE.MeshStandardMaterial({
    color: 0x566475,
    metalness: 0.85,
    roughness: 0.25,
  });
  const gimbalA = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.22, 8, 36), gimbalMat);
  gimbalA.position.y = 14.5;
  const gimbalB = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.18, 8, 36), gimbalMat);
  gimbalB.position.y = 14.5;
  const gimbalC = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.15, 8, 36), conduitGlowMat);
  gimbalC.position.y = 14.5;
  coreGroup.add(gimbalA, gimbalB, gimbalC);

  // Tall Translucent Containment Glass Sleeve
  const coreGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 18, 24, 1, true),
    mats.architectGlass
  );
  coreGlass.position.y = 13.5;
  coreGroup.add(coreGlass);

  // Volumetric God-Ray Light Shafts (smooth Fresnel-faded, restrained AAA atmospheric depth!)
  const coreVolMat = createVolumetricLightMaterial(0x4ac8f0, 0.18);
  const coreVolUp = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 5.6, 34, 24, 1, true), coreVolMat);
  coreVolUp.position.y = 19;
  coreGroup.add(coreVolUp);

  const coreLight = new THREE.PointLight(0x46c4eb, 18, 42, 1.6);
  coreLight.position.set(0, 14, 0);
  coreGroup.add(coreLight);

  // 8 Evolution Resonance Shards orbiting the Core (brighten as worlds are stabilized)
  const monumentShards: THREE.Mesh[] = [];
  const shardGeo = new THREE.OctahedronGeometry(0.42, 0);
  const shardColors = [0xff8a2b, 0x7cd8ff, 0xff4824, 0x26a8ff, 0xb64cff, 0x32f59b, 0xe8c454, 0xff3b7d];
  for (let i = 0; i < 8; i++) {
    const sMat = new THREE.MeshStandardMaterial({
      color: 0x344252,
      emissive: shardColors[i],
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.72,
    });
    const shard = new THREE.Mesh(shardGeo, sMat);
    const a = (i / 8) * Math.PI * 2;
    shard.position.set(Math.cos(a) * 8.2, 8.8, Math.sin(a) * 8.2);
    coreGroup.add(shard);
    monumentShards.push(shard);
  }

  // Interactive Fracture Core Control Console at South face of plinth (0, 0, 10.6)
  const coreConsolePos = new THREE.Vector3(0, 0, 10.6);
  addSolidBox(group, 0, 0.75, 10.2, 2.2, 1.5, 1.0, mats.brushedGunmetal, true);
  const coreScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), mats.coolWindowLit);
  coreScreen.position.set(0, 1.25, 10.72);
  coreScreen.rotation.x = -0.25;
  group.add(coreScreen);

  // =========================================================================
  // 3. DISTRICT 1 — COMMAND & MILITARY BASTION (NW: -26, 0, -22)
  //    Walk-in open-front reinforced concrete Command Bunker + Commander Vance
  // =========================================================================
  const cmdX = -26;
  const cmdZ = -22;
  addContactPatch(cmdX, cmdZ, 18, 16);
  // Concrete deck
  addWalkableDeck(cmdX, 0.25, cmdZ, 15, 0.5, 13, mats.weatheredConcrete);
  // Back wall & flanking blast walls (open South/East entrance so player walks right inside!)
  addSolidBox(group, cmdX, 3.0, cmdZ - 6.0, 15, 5.5, 1.0, mats.weatheredConcrete);
  addSolidBox(group, cmdX - 7.0, 3.0, cmdZ, 1.0, 5.5, 12.0, mats.weatheredConcrete);
  addSolidBox(group, cmdX + 7.0, 3.0, cmdZ - 3.0, 1.0, 5.5, 6.0, mats.weatheredConcrete);
  // Roof overhang slab + front support columns
  addSolidBox(group, cmdX, 6.0, cmdZ, 16.2, 0.85, 14.2, mats.brushedGunmetal, false);
  addSolidBox(group, cmdX + 6.8, 3.0, cmdZ + 5.6, 0.9, 5.5, 0.9, mats.structuralSteel);
  addSolidBox(group, cmdX - 6.8, 3.0, cmdZ + 5.6, 0.9, 5.5, 0.9, mats.structuralSteel);
  // Interior recessed warm-white tactical ceiling strip & glowing holographic war-table
  const cmdLightStrip = new THREE.Mesh(new THREE.BoxGeometry(8, 0.14, 0.6), mats.coolWindowLit);
  cmdLightStrip.position.set(cmdX, 5.5, cmdZ);
  group.add(cmdLightStrip);
  const cmdLight = new THREE.PointLight(0xd2e8ff, 8, 22, 1.8);
  cmdLight.position.set(cmdX, 4.6, cmdZ + 1);
  group.add(cmdLight);

  const warTable = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.2, 1.05, 8), mats.brushedGunmetal);
  warTable.position.set(cmdX, 0.78, cmdZ - 0.5);
  warTable.castShadow = true;
  group.add(warTable);
  obstacles.push({ x: cmdX, z: cmdZ - 0.5, radius: 2.1, height: 1.5 });
  const hqHolo = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({ color: 0xffa834, emissive: 0xff8a2b, emissiveIntensity: 1.35, wireframe: true })
  );
  hqHolo.position.set(cmdX, 1.9, cmdZ - 0.5);
  group.add(hqHolo);

  // Rooftop Rotating Radar Dish + Armored Perimeter Jersey Barriers
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.4, 8), mats.structuralSteel);
  radarMast.position.set(cmdX - 4.5, 8.0, cmdZ - 3.5);
  const radarDish = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.6, 0.55, 16), mats.brushedGunmetal);
  radarDish.position.set(cmdX - 4.5, 9.8, cmdZ - 3.5);
  radarDish.rotation.x = 0.6;
  group.add(radarMast, radarDish);
  addSolidBox(group, cmdX - 2.5, 0.65, cmdZ + 8.6, 4.2, 1.2, 0.85, mats.weatheredConcrete);
  addSolidBox(group, cmdX + 4.0, 0.65, cmdZ + 8.6, 3.6, 1.2, 0.85, mats.hazardStripe);

  // Commander Elias Vance positioned beside the war-table inside Command Bastion
  const commanderPos = new THREE.Vector3(cmdX + 2.8, 0.25, cmdZ + 1.8);
  const commanderRig = buildHumanRig({
    jacketColor: 0x353c34,
    armorColor: 0x2d322e,
    pantsColor: 0x242622,
    skinColor: 0xc29172,
    hairColor: 0x545659,
    scarfColor: 0x4a3d2e,
    hairStyle: 'buzz',
    tacticalGear: true,
    scale: 1.03,
  });
  const commander = commanderRig.root;
  commander.position.copy(commanderPos);
  commander.rotation.y = Math.PI * 0.25;
  group.add(commander);
  obstacles.push({ x: commanderPos.x, z: commanderPos.z, radius: 0.7, height: 2.2 });

  // =========================================================================
  // 4. DISTRICT 2 — MEDICAL BAY & QUARANTINE WING (W: -38, 0, 4)
  // =========================================================================
  const medX = -38;
  const medZ = 4;
  addContactPatch(medX, medZ, 18, 16);
  addWalkableDeck(medX, 0.2, medZ, 15, 0.4, 14, mats.havenFloorPbr);
  addSolidBox(group, medX - 7.0, 2.8, medZ, 0.9, 5.2, 14, mats.corrugatedWall);
  addSolidBox(group, medX, 2.8, medZ - 6.6, 14, 5.2, 0.85, mats.weatheredConcrete);
  addSolidBox(group, medX, 5.6, medZ, 16, 0.65, 15, mats.brushedGunmetal, false);
  // Glass partition front windows with wide open doorway facing the Fracture Core
  addSolidBox(group, medX + 6.8, 2.6, medZ - 4.6, 0.3, 4.8, 4.2, mats.architectGlass);
  addSolidBox(group, medX + 6.8, 2.6, medZ + 4.6, 0.3, 4.8, 4.2, mats.architectGlass);
  // 3 Cryo-Med Beds + monitors inside Medical Bay
  for (let b = 0; b < 3; b++) {
    const bz = medZ - 4.2 + b * 4.2;
    addSolidBox(group, medX - 3.6, 0.65, bz, 2.5, 0.85, 1.25, mats.brushedGunmetal, true);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.9), mats.coolWindowLit);
    mon.position.set(medX - 5.2, 1.75, bz);
    group.add(mon);
  }
  const medLight = new THREE.PointLight(0x88f2d8, 7, 20, 1.8);
  medLight.position.set(medX, 4.5, medZ);
  group.add(medLight);

  // Medical Bay Bio-Purifier Chamber + Quick Central Plaza Bio-Purifier Pad
  const medPurifierPos = new THREE.Vector3(medX + 1.8, 0.2, medZ);
  const purifierPos = new THREE.Vector3(0, 0, 15.5);
  const purRingMat = new THREE.MeshStandardMaterial({
    color: 0x26d88c,
    emissive: 0x26d88c,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  for (const pp of [purifierPos, medPurifierPos]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.22, 20), mats.brushedGunmetal);
    pad.position.set(pp.x, pp.y + 0.11, pp.z);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.65, 2.0, 24), purRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pp.x, pp.y + 0.24, pp.z);
    group.add(pad, ring);
  }

  // =========================================================================
  // 5. DISTRICT 3 — FRACTURE RESEARCH OBSERVATORY (SW: -28, 0, 28)
  // =========================================================================
  const labX = -28;
  const labZ = 28;
  addContactPatch(labX, labZ, 18, 18);
  const labDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 0.4, 8), mats.havenFloorPbr);
  labDeck.position.set(labX, 0.2, labZ);
  labDeck.receiveShadow = true;
  group.add(labDeck);
  // Domed steel ribs & translucent observatory glass canopy
  const labDome = new THREE.Mesh(
    new THREE.SphereGeometry(8.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    mats.architectGlass
  );
  labDome.position.set(labX, 4.4, labZ);
  group.add(labDome);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    if (Math.cos(a) > 0.45 && Math.sin(a) < -0.2) continue; // leave wide entrance toward Core
    const px = labX + Math.cos(a) * 7.8;
    const pz = labZ + Math.sin(a) * 7.8;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 5.2, 8), mats.structuralSteel);
    col.position.set(px, 2.6, pz);
    col.castShadow = true;
    group.add(col);
    obstacles.push({ x: px, z: pz, radius: 0.55, height: 5.2 });
  }
  // 3 Tall Specimen Containment Cylinders with suspended Fracture crystals
  const labCrystals: THREE.Mesh[] = [];
  for (let c = 0; c < 3; c++) {
    const a = Math.PI * 0.55 + c * 0.65;
    const cx = labX + Math.cos(a) * 4.8;
    const cz = labZ + Math.sin(a) * 4.8;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.9, 12), mats.brushedGunmetal);
    ped.position.set(cx, 0.65, cz);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 3.2, 16), mats.architectGlass);
    tube.position.set(cx, 2.6, cz);
    const crys = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: c === 1 ? 0x32f59b : 0xa05cff,
        emissive: c === 1 ? 0x26c485 : 0x8642d6,
        emissiveIntensity: 1.3,
        roughness: 0.2,
      })
    );
    crys.position.set(cx, 2.6, cz);
    group.add(ped, tube, crys);
    labCrystals.push(crys);
    obstacles.push({ x: cx, z: cz, radius: 1.25, height: 4.4 });
  }
  const lyraPos = new THREE.Vector3(labX + 2.6, 0.2, labZ - 2.0);
  const lyraRig = buildHumanRig({
    jacketColor: 0x62707a,
    armorColor: 0x38454e,
    pantsColor: 0x252c33,
    skinColor: 0xd4aa8d,
    hairColor: 0x161414,
    scarfColor: 0x294452,
    hairStyle: 'bob',
    tacticalGear: false,
    scale: 0.94,
  });
  const lyra = lyraRig.root;
  lyra.position.copy(lyraPos);
  lyra.rotation.y = Math.PI * 0.72;
  group.add(lyra);
  obstacles.push({ x: lyraPos.x, z: lyraPos.z, radius: 0.7, height: 2.2 });

  // =========================================================================
  // 6. DISTRICT 4 — SURVIVOR MARKET BAZAAR, RESIDENTIAL TERRACES & ROOK'S FORGE (S / SE)
  // =========================================================================
  const mktX = 20;
  const mktZ = 28;
  // Warm amber market lighting pool (cozy lived-in RDR2 / Cyberpunk dusk bazaar warmth!)
  const marketWarmLight = new THREE.PointLight(0xffa454, 14, 34, 1.5);
  marketWarmLight.position.set(mktX, 6.2, mktZ);
  group.add(marketWarmLight);

  // 4 Detailed Market Stalls with Sloped Weathered Canvas Canopies, Counters & Supply Crates
  const stallDefs = [
    { x: 14, z: 32, rot: 0.25, tarp: mats.marketCanopyA },
    { x: 25, z: 34, rot: -0.35, tarp: mats.marketCanopyB },
    { x: 31, z: 24, rot: -1.1, tarp: mats.marketCanopyA },
    { x: 6, z: 38, rot: 0.1, tarp: mats.marketCanopyB },
  ];
  for (const st of stallDefs) {
    const sg = new THREE.Group();
    sg.position.set(st.x, 0, st.z);
    sg.rotation.y = st.rot;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 1.4), mats.woodCrate);
    counter.position.set(0, 0.55, 0);
    counter.castShadow = true;
    counter.receiveShadow = true;
    const canopy = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.2), st.tarp);
    canopy.rotation.x = -Math.PI / 2 + 0.24;
    canopy.position.set(0, 3.25, 0);
    canopy.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), mats.warmWindowLit);
    lantern.position.set(0, 2.75, 0.55);
    sg.add(counter, canopy, lantern);
    for (const px of [-2.1, 2.1]) {
      for (const pz of [-1.1, 1.1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 6), mats.structuralSteel);
        pole.position.set(px, 1.7, pz);
        sg.add(pole);
      }
    }
    // Stacked wooden crates beside each stall
    const cr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mats.woodCrate);
    cr.position.set(2.8, 0.55, -0.2);
    cr.rotation.y = 0.3;
    cr.castShadow = true;
    sg.add(cr);
    group.add(sg);
    addContactPatch(st.x, st.z, 6.2, 4.2);
    obstacles.push({ x: st.x, z: st.z, radius: 2.3, height: 3.4 });
  }

  // Rook's Quartermaster Workshop & Weapon Forge at (20, 0, 20)
  const armoryPos = new THREE.Vector3(19, 0, 20);
  const rookPos = new THREE.Vector3(22.2, 0, 18.8);
  addContactPatch(armoryPos.x, armoryPos.z, 10, 9);
  addWalkableDeck(armoryPos.x, 0.2, armoryPos.z, 9.5, 0.4, 8.2, mats.weatheredConcrete);
  addSolidBox(group, armoryPos.x, 2.5, armoryPos.z - 3.8, 9.5, 4.8, 0.65, mats.corrugatedWall);
  addSolidBox(group, armoryPos.x, 4.9, armoryPos.z, 10.2, 0.45, 8.8, mats.structuralSteel, false);
  // Glowing Induction Forge Furnace + Weapon Bench
  const forgeFurnace = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 1.8), mats.brushedGunmetal);
  forgeFurnace.position.set(armoryPos.x - 2.6, 1.3, armoryPos.z - 2.3);
  forgeFurnace.castShadow = true;
  const forgeCore = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.2), mats.warmWindowLit);
  forgeCore.position.set(armoryPos.x - 2.6, 1.35, armoryPos.z - 1.38);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.1), mats.structuralSteel);
  bench.position.set(armoryPos.x + 1.4, 0.7, armoryPos.z - 2.3);
  group.add(forgeFurnace, forgeCore, bench);
  obstacles.push({ x: armoryPos.x - 2.6, z: armoryPos.z - 2.3, radius: 1.5, height: 2.4 });

  const rookRig = buildHumanRig({
    jacketColor: 0x563f2e,
    armorColor: 0x3b332d,
    pantsColor: 0x282624,
    skinColor: 0x8e6045,
    hairColor: 0x181412,
    scarfColor: 0x6e472b,
    hairStyle: 'buzz',
    tacticalGear: true,
    scale: 1.05,
  });
  const rookNpc = rookRig.root;
  rookNpc.position.copy(rookPos);
  rookNpc.rotation.y = -Math.PI * 0.68;
  group.add(rookNpc);
  obstacles.push({ x: rookPos.x, z: rookPos.z, radius: 0.7, height: 2.2 });

  // Stacked Modular Survivor Residential Housing Blocks (South / Southeast skyline)
  const habBlocks = [
    { x: -12, z: 54, w: 14, h: 14, d: 9, rot: 0.08 },
    { x: 6, z: 56, w: 16, h: 18, d: 10, rot: -0.05 },
    { x: 26, z: 52, w: 13, h: 15, d: 9, rot: -0.22 },
    { x: 44, z: 38, w: 12, h: 19, d: 11, rot: -0.52 },
    { x: -34, z: 50, w: 15, h: 16, d: 10, rot: 0.28 },
  ];
  for (const hb of habBlocks) {
    const hg = new THREE.Group();
    hg.position.set(hb.x, 0, hb.z);
    hg.rotation.y = hb.rot;
    const base = new THREE.Mesh(new THREE.BoxGeometry(hb.w, hb.h * 0.45, hb.d), mats.weatheredConcrete);
    base.position.y = hb.h * 0.225;
    base.castShadow = true;
    base.receiveShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(hb.w * 0.92, hb.h * 0.55, hb.d * 0.92), mats.warmPlasterHab);
    upper.position.y = hb.h * 0.725;
    upper.castShadow = true;
    // Offset exterior steel balcony & warm inhabited apartment windows
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(hb.w * 0.75, 0.32, 1.8), mats.structuralSteel);
    balcony.position.set(0, hb.h * 0.46, -hb.d * 0.52);
    const roofUnit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 2.8), mats.corrugatedWall);
    roofUnit.position.set(hb.w * 0.2, hb.h + 0.9, 0);
    hg.add(base, upper, balcony, roofUnit);
    for (let row = 0; row < 3; row++) {
      for (let col = -1; col <= 1; col++) {
        if ((row + col) % 3 === 0) continue; // natural irregular lit windows
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), mats.warmWindowLit);
        win.position.set(col * (hb.w * 0.26), 3.6 + row * 3.8, -hb.d * 0.47);
        win.rotation.y = Math.PI;
        hg.add(win);
      }
    }
    group.add(hg);
    obstacles.push({ x: hb.x, z: hb.z, radius: Math.max(hb.w, hb.d) * 0.54, height: hb.h });
  }

  // =========================================================================
  // 7. DISTRICT 5 — INDUSTRIAL POWER PLANT & ACCESSIBLE SUB-LEVEL GENERATOR VAULT (E)
  // =========================================================================
  // Walkable concrete ramp descending smoothly from plaza (x=36, y=0) down to Sub-Level Vault (x=48, y=-4.2)!
  addWalkableRamp(36, 48, -4.5, 4.5, 0, -4.2, 'x', mats.weatheredConcrete);
  // Safety hazard curb walls flanking the ramp
  addSolidBox(group, 42, 0.55, -5.0, 12.2, 1.1, 0.65, mats.hazardStripe);
  addSolidBox(group, 42, 0.55, 5.0, 12.2, 1.1, 0.65, mats.hazardStripe);

  // Underground Generator Vault Deck (x: 48..66, z: -11.5..11.5, y = -4.2)
  const vaultY = -4.2;
  addWalkableDeck(57, vaultY, 0, 18.5, 0.6, 23, mats.darkAsphaltDeck);
  // Vault retaining walls & overhead steel bridge ceiling
  addSolidBox(group, 66.2, vaultY + 3.2, 0, 1.0, 6.4, 24, mats.weatheredConcrete);
  addSolidBox(group, 57, vaultY + 3.2, -11.8, 19, 6.4, 1.0, mats.weatheredConcrete);
  addSolidBox(group, 57, vaultY + 3.2, 11.8, 19, 6.4, 1.0, mats.weatheredConcrete);
  // Overhead steel ceiling beams spanning the vault opening (dramatic shaft of daylight entering!)
  for (let bz = -8; bz <= 8; bz += 4) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 0.75), mats.structuralSteel);
    beam.position.set(57, 0.3, bz);
    beam.castShadow = true;
    group.add(beam);
  }
  const vaultLight = new THREE.PointLight(0xff9642, 12, 26, 1.6);
  vaultLight.position.set(57, vaultY + 4.4, 0);
  group.add(vaultLight);

  // Twin Spinning Industrial Power Turbines inside the Sub-Level Vault!
  const turbines: THREE.Group[] = [];
  for (const tz of [-6.5, 6.5]) {
    const tg = new THREE.Group();
    tg.position.set(58, vaultY + 2.0, tz);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 7.2, 16), mats.brushedGunmetal);
    housing.rotation.z = Math.PI / 2;
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 8.2, 12), mats.hazardStripe);
    rotor.rotation.z = Math.PI / 2;
    tg.add(housing, rotor);
    group.add(tg);
    turbines.push(tg);
    obstacles.push({ x: 58, z: tz, radius: 2.3, height: 2.0 });
  }
  // Auxiliary Vault Forge / Emergency Core Terminal inside underground vault
  const vaultForgePos = new THREE.Vector3(62.5, vaultY, 0);
  addSolidBox(group, 64.2, vaultY + 1.0, 0, 1.4, 2.0, 3.2, mats.brushedGunmetal, true);
  const vaultMon = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.9), mats.warmWindowLit);
  vaultMon.position.set(63.48, vaultY + 1.4, 0);
  vaultMon.rotation.y = -Math.PI / 2;
  group.add(vaultMon);

  // Above-ground Industrial Exhaust Stacks flanking the power plant
  for (const sz of [-15.5, 15.5]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.85, 22, 14), mats.corrugatedWall);
    stack.position.set(54, 11, sz);
    stack.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 1.4, 14), mats.hazardStripe);
    band.position.set(54, 18.5, sz);
    group.add(stack, band);
    obstacles.push({ x: 54, z: sz, radius: 2.0, height: 22 });
  }

  // =========================================================================
  // 8. DISTRICT 6 — VTOL LANDING PAD, DOCKED DROPSHIP & COMMS SPIRE (NE: 36, 0, -34)
  // =========================================================================
  const padX = 36;
  const padZ = -34;
  const padY = 1.6;
  addWalkableDeck(padX, padY, padZ, 22, 1.6, 20, mats.weatheredConcrete);
  // Sloped ramp approaching Landing Pad from the South-West
  addWalkableRamp(padX - 16, padX - 11, padZ - 3.5, padZ + 3.5, 0, padY, 'x', mats.darkAsphaltDeck);
  // Crisp hazard landing markings
  const padMark = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.6, 24), mats.hazardStripe);
  padMark.rotation.x = -Math.PI / 2;
  padMark.position.set(padX, padY + 0.03, padZ);
  group.add(padMark);

  // Detailed Multi-Part Docked Vanguard VTOL Dropship!
  const shipG = new THREE.Group();
  shipG.position.set(padX + 1.5, padY + 0.1, padZ - 1.5);
  shipG.rotation.y = -0.55;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.3, 9.6), mats.brushedGunmetal);
  hull.position.set(0, 2.25, 0);
  hull.castShadow = true;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.6, 4), mats.brushedGunmetal);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.z = Math.PI / 4;
  nose.position.set(0, 2.05, 6.4);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 2.4), mats.architectGlass);
  cockpit.position.set(0, 2.75, 4.4);
  cockpit.rotation.x = 0.25;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.42, 2.6), mats.structuralSteel);
  wings.position.set(0, 2.95, -0.4);
  wings.castShadow = true;
  const tailFinL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.6, 2.4), mats.structuralSteel);
  tailFinL.position.set(-1.9, 3.8, -4.2);
  tailFinL.rotation.z = 0.2;
  const tailFinR = tailFinL.clone();
  tailFinR.position.x = 1.9;
  tailFinR.rotation.z = -0.2;
  // Twin tilt-rotor nacelles
  const rotors: THREE.Mesh[] = [];
  for (const sx of [-5.8, 5.8]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 2.8, 12), mats.corrugatedWall);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 2.9, -0.4);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 0.36), mats.structuralSteel);
    blade.position.set(sx, 3.85, -0.4);
    rotors.push(blade);
    shipG.add(pod, blade);
  }
  // Landing gear struts
  for (const gx of [-1.7, 1.7]) {
    for (const gz of [-2.8, 2.8]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 8), mats.structuralSteel);
      strut.position.set(gx, 0.65, gz);
      shipG.add(strut);
    }
  }
  shipG.add(hull, nose, cockpit, wings, tailFinL, tailFinR);
  group.add(shipG);
  obstacles.push({ x: padX + 1.5, z: padZ - 1.5, radius: 4.8, height: 6.5 });

  // Towering 56m Communication Spire behind the Landing Pad
  const commX = 52;
  const commZ = -48;
  const commBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 8, 8), mats.weatheredConcrete);
  commBase.position.set(commX, 4, commZ);
  const commLattice = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 2.6, 48, 6, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x3b4450, wireframe: true, metalness: 0.7, roughness: 0.4 })
  );
  commLattice.position.set(commX, 32, commZ);
  const commBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b24 });
  const commBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), commBeaconMat);
  commBeacon.position.set(commX, 56.5, commZ);
  group.add(commBase, commLattice, commBeacon);
  obstacles.push({ x: commX, z: commZ, radius: 4.2, height: 56 });

  // =========================================================================
  // 9. DISTRICT 7 — ELEVATED OBSERVATION SKYBRIDGE, MULTIPLAYER OPS, TRAINING & MARA'S OVERLOOK
  // =========================================================================
  // Walkable Elevated Observation Skybridge overlooking the Fracture Core & plaza (y = 4.4m)
  const obsY = 4.4;
  addWalkableRamp(-18, -12, 10, 22, 0, obsY, 'z', mats.brushedGunmetal);
  addWalkableDeck(-15, obsY, 27, 9, 0.45, 10, mats.havenFloorPbr);
  // Safety glass balustrades along Observation Deck edge
  addSolidBox(group, -10.6, obsY + 0.65, 27, 0.16, 1.25, 9.8, mats.architectGlass, true, false);

  // Scout Mara Okafor positioned on the Elevated Observation Overlook!
  const maraPos = new THREE.Vector3(-14.2, obsY, 28.5);
  const maraRig = buildHumanRig({
    jacketColor: 0x5c4f3d,
    armorColor: 0x363a3e,
    pantsColor: 0x26282a,
    skinColor: 0x734a34,
    hairColor: 0x151110,
    scarfColor: 0x753c2e,
    hairStyle: 'braid_bun',
    tacticalGear: true,
    scale: 0.96,
  });
  const maraNpc = maraRig.root;
  maraNpc.position.copy(maraPos);
  maraNpc.rotation.y = Math.PI * 0.82;
  group.add(maraNpc);

  const maraMemorial = new THREE.Group();
  maraMemorial.position.copy(maraPos);
  const memBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.55, 8), mats.brushedGunmetal);
  memBase.position.y = 0.28;
  const memStele = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 0.25), mats.weatheredConcrete);
  memStele.position.y = 1.5;
  const memFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.warmWindowLit);
  memFlame.position.y = 2.95;
  maraMemorial.add(memBase, memStele, memFlame);
  maraMemorial.visible = false;
  group.add(maraMemorial);

  // Multiplayer Ops Uplink Pavilion at (24, 0, -6)
  const mpTerminalPos = new THREE.Vector3(24, 0, -6);
  addContactPatch(mpTerminalPos.x, mpTerminalPos.z, 7, 7);
  const mpBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.42, 8), mats.weatheredConcrete);
  mpBase.position.set(mpTerminalPos.x, 0.21, mpTerminalPos.z);
  const mpPillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.5, 0.8), mats.brushedGunmetal);
  mpPillar.position.set(mpTerminalPos.x, 1.45, mpTerminalPos.z);
  const mpGlobe = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.85, 1),
    new THREE.MeshStandardMaterial({ color: 0x2de2ff, emissive: 0x2de2ff, emissiveIntensity: 1.4, wireframe: true })
  );
  mpGlobe.position.set(mpTerminalPos.x, 3.45, mpTerminalPos.z);
  group.add(mpBase, mpPillar, mpGlobe);
  obstacles.push({ x: mpTerminalPos.x, z: mpTerminalPos.z, radius: 1.9, height: 3.8 });

  // Tactical Combat Training Range at (15, 0, -24)
  const trainingDummyPos = new THREE.Vector3(15, 0, -24);
  const dummyMat = new THREE.MeshStandardMaterial({
    color: 0xd87a28,
    emissive: 0xc2541a,
    emissiveIntensity: 0.75,
    roughness: 0.38,
    metalness: 0.45,
  });
  const trainingDummy = new THREE.Group();
  trainingDummy.position.copy(trainingDummyPos);
  const dBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.3, 12), mats.brushedGunmetal);
  dBase.position.y = 0.15;
  const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.75, 10), dummyMat);
  dBody.position.y = 1.25;
  const dHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), dummyMat);
  dHead.position.y = 2.45;
  trainingDummy.add(dBase, dBody, dHead);
  group.add(trainingDummy);
  obstacles.push({ x: trainingDummyPos.x, z: trainingDummyPos.z, radius: 0.85, height: 2.6 });
  let dummyFlashTimer = 0;

  // Interactive kinetic test crates in the Training Range
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const bx = trainingDummyPos.x + Math.cos(angle) * 4.2;
    const bz = trainingDummyPos.z + Math.sin(angle) * 4.2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mats.woodCrate);
    mesh.position.set(bx, 0.55, bz);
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

  // =========================================================================
  // 10. GRAND NORTH GATEHOUSE — TRANSIT ARCHWAY TO THE MULTIVERSE HUB (0, 0, -48)
  // =========================================================================
  const gatePos = new THREE.Vector3(0, 0, -48);
  addContactPatch(gatePos.x, gatePos.z, 18, 12);
  // Monumental Twin Fortified Concrete & Steel Pylons + Overhead Span Bridge
  addSolidBox(group, -7.2, 6.5, gatePos.z, 3.6, 13, 5.2, mats.weatheredConcrete);
  addSolidBox(group, 7.2, 6.5, gatePos.z, 3.6, 13, 5.2, mats.weatheredConcrete);
  addSolidBox(group, 0, 12.6, gatePos.z, 19.5, 2.4, 5.8, mats.brushedGunmetal, false);
  // Flanked approach pylons along the Grand North Causeway
  for (const cz of [-26, -35, -42]) {
    for (const cx of [-6.8, 6.8]) {
      const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.2, 8), mats.structuralSteel);
      lampPost.position.set(cx, 3.1, cz);
      lampPost.castShadow = true;
      const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.45), mats.coolWindowLit);
      lampHead.position.set(cx + (cx < 0 ? 0.35 : -0.35), 6.1, cz);
      group.add(lampPost, lampHead);
      obstacles.push({ x: cx, z: cz, radius: 0.45, height: 6.2 });
    }
  }
  const hubPortalModel = cloneModel(assets.models.worldPortal);
  hubPortalModel.position.copy(gatePos);
  hubPortalModel.scale.setScalar(1.85);
  group.add(hubPortalModel);
  const hubVortexMat = makePortalVortexMaterial('#52f7ff');
  const hubVortex = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), hubVortexMat);
  hubVortex.position.set(gatePos.x, 5.1, gatePos.z + 0.1);
  group.add(hubVortex);
  const gateVolMat = createVolumetricLightMaterial(0x46c8f5, 0.16);
  const gateBeacon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.2, 22, 16, 1, true), gateVolMat);
  gateBeacon.position.set(gatePos.x, 11, gatePos.z);
  group.add(gateBeacon);

  portals.push({
    worldId: 'multiverse_hub',
    name: 'THE MULTIVERSE HUB (8 WORLD GATEWAYS)',
    pos: gatePos,
    vortexMat: hubVortexMat,
    ring: hubPortalModel.getObjectByName('PortalRing') ?? null,
    beacon: gateBeacon,
  });

  // =========================================================================
  // 11. 3 HAVEN LORE DATA TERMINALS (Including 1 Hidden in the Underground Vault!)
  // =========================================================================
  const havenLoreCoords = [
    new THREE.Vector3(-19.5, 0.25, -18), // Command Bastion archive
    new THREE.Vector3(-24.5, 0.2, 32),   // Dr. Lyra's Research Observatory
    new THREE.Vector3(52.5, vaultY, -8), // Secret Underground Generator Vault!
  ];
  const loreCrysGeo = new THREE.OctahedronGeometry(0.36, 0);
  havenLoreCoords.forEach((lp, idx) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.95, 8), mats.brushedGunmetal);
    ped.position.set(lp.x, lp.y + 0.48, lp.z);
    const cMat = new THREE.MeshStandardMaterial({
      color: 0x38d8f5,
      emissive: 0x28b8d8,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const crys = new THREE.Mesh(loreCrysGeo, cMat);
    crys.position.set(lp.x, lp.y + 1.5, lp.z);
    group.add(ped, crys);
    loreTerminals.push({ loreIndex: idx, pos: lp, crystal: crys, discovered: false });
  });

  // =========================================================================
  // 12. PERIMETER FORTRESS WALLS & DISTANT SURVIVOR MEGACITY SKYLINE
  // =========================================================================
  const wallCount = 24;
  for (let i = 0; i < wallCount; i++) {
    const a = (i / wallCount) * Math.PI * 2;
    const dist = arenaRadius + 6;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    const h = 14 + (i % 4) * 7;
    const w = 12 + (i % 3) * 4;
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    tGroup.lookAt(0, 0, 0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 5.5), i % 2 === 0 ? mats.facadePbr : mats.weatheredConcrete);
    wall.position.y = h * 0.5;
    wall.receiveShadow = true;
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 2.4, 4.0), mats.brushedGunmetal);
    parapet.position.y = h + 1.2;
    tGroup.add(wall, parapet);
    group.add(tGroup);
  }
  // Distant mountain/ruined megastructure silhouettes outside the wall for deep horizon scale
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const d = 135 + (i % 3) * 18;
    const h = 38 + (i % 4) * 18;
    const silhouette = new THREE.Mesh(
      new THREE.BoxGeometry(18 + (i % 3) * 8, h, 16),
      mats.structuralSteel
    );
    silhouette.position.set(Math.cos(a) * d, h * 0.45, Math.sin(a) * d);
    silhouette.rotation.y = a;
    group.add(silhouette);
  }

  // =========================================================================
  // 13. 20 LIVING, VARIED SETTLEMENT NPCs (Waypoints, Engineers, Scientists, Guards, Merchants, Conversations)
  // =========================================================================
  const skinPalette = [0xc99a7a, 0x8f5f44, 0xd8b193, 0x6b4531, 0xb68666];
  const hairPalette = [0x1b1714, 0x3b2a1e, 0x524c47, 0x121010, 0x5e4128];
  const hairStyles: Array<'short_swept' | 'bob' | 'buzz' | 'braid_bun'> = [
    'short_swept',
    'bob',
    'buzz',
    'braid_bun',
  ];
  let npcIdx = 0;
  const addNpc = (
    role: HavenNpcRole,
    pos: THREE.Vector3,
    yaw: number,
    waypoints: THREE.Vector3[] = [],
    useCommanderModel = false,
    tintHex?: number
  ) => {
    const idx = npcIdx++;
    const sg = new THREE.Group();
    const rig = buildHumanRig({
      jacketColor: tintHex ?? (useCommanderModel ? 0x35404a : 0x464e56),
      armorColor: role === 'guard' ? 0x2a313a : 0x3b3d40,
      pantsColor: idx % 2 === 0 ? 0x25282c : 0x2e2a26,
      skinColor: skinPalette[idx % skinPalette.length],
      hairColor: hairPalette[idx % hairPalette.length],
      hairStyle: hairStyles[idx % hairStyles.length],
      tacticalGear: role === 'guard' || role === 'engineer',
      scale: 0.94 + (idx % 3) * 0.03,
    });
    const sm = rig.root;
    sg.add(sm);
    sg.position.copy(pos);
    sm.rotation.y = yaw;
    group.add(sg);
    survivors.push({
      role,
      group: sg,
      model: sm,
      waypoints,
      wpIndex: 0,
      pauseTimer: Math.random() * 2.5,
      baseYaw: yaw,
      speed: 2.0 + Math.random() * 1.0,
      walkPhase: Math.random() * 6.28,
      sparkTimer: 1 + Math.random() * 3,
      legL: rig.legL,
      legR: rig.legR,
      armL: rig.armL,
      armR: rig.armR,
      head: rig.head,
      torso: rig.chest,
    });
  };

  // Guards at Command Bastion & Grand North Multiverse Gatehouse
  addNpc('guard', new THREE.Vector3(-4.2, 0, -43.5), 0.15, [], true, 0x2b3642);
  addNpc('guard', new THREE.Vector3(4.2, 0, -43.5), -0.15, [], true, 0x2b3642);
  addNpc('guard', new THREE.Vector3(-19.5, 0, -14.5), 0.85, [], false, 0x313c47);
  addNpc('guard', new THREE.Vector3(24.5, padY, -34), -1.4, [], false, 0x313c47);

  // Engineers repairing Forge, Power Plant, Dropship, and Underground Vault Turbines (emit welding sparks!)
  addNpc('engineer', new THREE.Vector3(17.5, 0.2, 18.2), Math.PI, [], false, 0x5c4732);
  addNpc('engineer', new THREE.Vector3(54.2, vaultY, -3.5), 0.8, [], false, 0x5c4732);
  addNpc('engineer', new THREE.Vector3(54.5, vaultY, 4.2), 2.3, [], false, 0x4b5342);
  addNpc('engineer', new THREE.Vector3(33.2, padY, -30.5), 0.5, [], false, 0x5c4732);

  // Scientists studying the Fracture Core & Research Observatory
  addNpc('scientist', new THREE.Vector3(-31.2, 0.2, 26.2), 1.4, [], true, 0x4b6273);
  addNpc('scientist', new THREE.Vector3(-3.8, 0, 10.4), Math.PI * 0.9, [], true, 0x4b6273);
  addNpc('scientist', new THREE.Vector3(-34.8, 0.2, 1.2), -1.5, [], true, 0x456b63);

  // Merchants behind Market Bazaar Stalls
  addNpc('merchant', new THREE.Vector3(14.2, 0, 33.4), Math.PI + 0.25, [], false, 0x6b4738);
  addNpc('merchant', new THREE.Vector3(25.4, 0, 35.4), Math.PI - 0.35, [], false, 0x3e544f);

  // Conversing Survivor Pairs (facing each other gesturing naturally!)
  addNpc('converse', new THREE.Vector3(8.5, 0, 26.5), 1.45, [], false, 0x4a525c);
  addNpc('converse', new THREE.Vector3(10.6, 0, 26.7), -1.65, [], true, 0x5d4c3e);
  addNpc('converse', new THREE.Vector3(-12.5, 0, 6.2), -0.9, [], false, 0x424e58);
  addNpc('converse', new THREE.Vector3(-14.2, 0, 7.6), 2.2, [], false, 0x52483c);

  // Waypoint-Walking Citizens moving naturally across sidewalks & districts (with pauses!)
  addNpc(
    'walker',
    new THREE.Vector3(-14, 0, 16),
    0,
    [
      new THREE.Vector3(-14, 0, 16),
      new THREE.Vector3(12, 0, 16),
      new THREE.Vector3(16, 0, 28),
      new THREE.Vector3(-10, 0, 32),
    ],
    false,
    0x4a5763
  );
  addNpc(
    'walker',
    new THREE.Vector3(14, 0, -14),
    0,
    [
      new THREE.Vector3(14, 0, -14),
      new THREE.Vector3(-12, 0, -14),
      new THREE.Vector3(-16, 0, 4),
      new THREE.Vector3(14, 0, 6),
    ],
    true,
    0x554c44
  );
  addNpc(
    'walker',
    new THREE.Vector3(-4, 0, -20),
    0,
    [
      new THREE.Vector3(-4, 0, -20),
      new THREE.Vector3(-4, 0, -39),
      new THREE.Vector3(5, 0, -39),
      new THREE.Vector3(5, 0, -20),
    ],
    false,
    0x394b59
  );

  // Ambient Patrolling Haven Security Drones (higher altitude, sleek)
  const drones: Array<{ mesh: THREE.Group; radius: number; speed: number; phase: number; height: number }> = [];
  for (let i = 0; i < 3; i++) {
    const dg = new THREE.Group();
    const hullD = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mats.brushedGunmetal);
    const wingD = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.28), mats.structuralSteel);
    const eyeD = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.coolWindowLit);
    eyeD.position.z = 0.36;
    dg.add(hullD, wingD, eyeD);
    group.add(dg);
    drones.push({
      mesh: dg,
      radius: 22 + i * 11,
      speed: 0.16 + (i % 2) * 0.08,
      phase: i * 2.1,
      height: 11.5 + i * 2.8,
    });
  }

  // Spatial Audio Emitters for realistic 3D settlement soundscape!
  const spatialSources: SpatialAmbienceSource[] = [
    { x: 0, z: 0, radius: 28, kind: 'core' },
    { x: 56, z: 0, radius: 24, kind: 'generator' },
    { x: 0, z: -48, radius: 22, kind: 'gateway' },
    { x: 20, z: 28, radius: 20, kind: 'market' },
  ];

  // Technique G: Real Camera-Reactive Planar Reflection Cooling Basin ringing the Fracture Core!
  const corePoolReflector: PlanarWaterHandle = createPlanarWaterReflector(
    new THREE.RingGeometry(10.0, 13.4, 40),
    {
      waterTint: 0x8cc2dc,
      deepColor: 0x162432,
      reflectivity: 0.72,
      waveStrength: 0.012,
      waveScale: 0.42,
      textureSize: 512,
      opacity: 0.9,
    }
  );
  corePoolReflector.mesh.position.y = 0.045;
  group.add(corePoolReflector.mesh);

  // Technique K: Realistic Procedural Fire inside Rook's Induction Forge Hearth!
  const forgeFire: RealisticFireHandle = createRealisticFireCluster({
    scale: 0.72,
    withLight: true,
    lightDistance: 16,
  });
  forgeFire.group.position.set(16.4, 0.7, 18.7);
  group.add(forgeFire.group);

  // Technique J: Grounded Volumetric Horizon Dust / Golden-Hour Haze Banks around Last Haven perimeter
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const fogBank = createVolumetricFogLayer({
      color: 0x9ab0c2,
      opacity: 0.16,
      width: 56,
      height: 16,
      speed: 0.022,
    });
    fogBank.position.set(Math.cos(a) * 74, 7.5, Math.sin(a) * 74);
    fogBank.lookAt(0, 7.5, 0);
    group.add(fogBank);
  }

  let completedCount = 0;

  return {
    group,
    obstacles,
    boxObstacles,
    platforms,
    debris,
    portalPos: gatePos,
    portals,
    coreConsolePos,
    commanderPos,
    lyraPos,
    rookPos,
    maraPos,
    mpTerminalPos,
    armoryPos,
    vaultForgePos,
    purifierPos,
    medPurifierPos,
    trainingDummyPos,
    loreTerminals,
    survivors,
    spatialSources,
    arenaRadius,
    getGroundY(x: number, z: number): number {
      // Lower floor inside the East Sub-Level Generator Vault cavity so player smoothly walks down ramp!
      if (x >= 42 && x <= 66 && z >= -12 && z <= 12) {
        return vaultY;
      }
      return 0;
    },
    getDistrictName(x: number, y: number, z: number): string {
      if (y < -1.5 && x > 40) return 'SUB-LEVEL GENERATOR VAULT';
      if (y > 3.2 && x < -8 && z > 18) return 'OBSERVATION SKYBRIDGE';
      if (z < -34 && Math.abs(x) < 18) return 'NORTH TRANSIT GATEHOUSE';
      if (x < -14 && z < -8) return 'COMMAND & MILITARY BASTION';
      if (x < -26 && Math.abs(z - 4) < 14) return 'MEDICAL & QUARANTINE WING';
      if (x < -16 && z > 16) return 'FRACTURE RESEARCH OBSERVATORY';
      if (x > 22 && z < -20) return 'VTOL LANDING PAD & COMMS';
      if (x > 34 && Math.abs(z) < 16) return 'INDUSTRIAL POWER PLANT';
      if (z > 18 && x > 2) return 'MARKET BAZAAR & TERRACES';
      if (Math.hypot(x, z) < 18) return 'FRACTURE CORE PLAZA';
      return 'CENTRAL CONCOURSE';
    },
    setCompletedWorlds(count: number) {
      completedCount = count;
      monumentShards.forEach((sh, i) => {
        const mat = sh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = i < count ? 1.85 : 0.25;
      });
      const maraFallen = count >= 7;
      maraNpc.visible = !maraFallen;
      maraMemorial.visible = maraFallen;
    },
    setReflectionsEnabled(enabled: boolean) {
      corePoolReflector.setEnabled(enabled);
    },
    flashTrainingDummy() {
      dummyFlashTimer = 0.24;
    },
    update(dt, elapsed, playerPos, playerInfectedStage = 0, onSpark) {
      for (const p of portals) {
        p.vortexMat.uniforms.uTime.value = elapsed;
        if (p.ring) p.ring.rotation.y += dt * 0.7;
      }
      coreVolMat.uniforms.uTime.value = elapsed;
      gateVolMat.uniforms.uTime.value = elapsed;

      // Animate The Fracture Core machinery (gimbals, pistons, spire core, shards)
      if (spireCore) {
        spireCore.rotation.y += dt * (0.55 + completedCount * 0.1);
        spireCore.position.y = 7.6 + Math.sin(elapsed * 1.6) * 0.28;
      }
      if (halo1) halo1.rotation.z += dt * 0.4;
      if (halo2) halo2.rotation.x -= dt * 0.55;

      gimbalA.rotation.x = elapsed * 0.32;
      gimbalA.rotation.y = elapsed * 0.22;
      gimbalB.rotation.y = -elapsed * 0.28;
      gimbalB.rotation.z = elapsed * 0.24;
      gimbalC.rotation.x = -elapsed * 0.18;
      gimbalC.rotation.z = -elapsed * 0.35;

      pistons.forEach((pis, i) => {
        pis.position.y = 12.0 + Math.sin(elapsed * 1.8 + i * Math.PI * 0.5) * 1.15;
      });

      monumentShards.forEach((sh, i) => {
        const a = (i / 8) * Math.PI * 2 + elapsed * 0.2;
        sh.position.set(Math.cos(a) * 8.2, 8.8 + Math.sin(elapsed * 1.8 + i) * 0.4, Math.sin(a) * 8.2);
        sh.rotation.y += dt * 1.2;
      });

      // Industrial turbines, VTOL idling rotors, radar dish & blinking aviation beacon
      turbines.forEach((t, i) => {
        t.children[1].rotation.x += dt * (3.2 + i * 0.6);
      });
      rotors.forEach((r) => {
        r.rotation.y += dt * 1.4; // slow idle rotor spin on landing pad
      });
      radarDish.rotation.y += dt * 0.65;
      commBeaconMat.color.setHex(Math.sin(elapsed * 4.0) > 0 ? 0xff3b24 : 0x3b0c08);

      hqHolo.rotation.y += dt * 1.0;
      hqHolo.position.y = 1.9 + Math.sin(elapsed * 2.2) * 0.1;
      labCrystals.forEach((c, idx) => {
        c.rotation.y += dt * (1.1 + idx * 0.25);
        c.position.y = 2.6 + Math.sin(elapsed * 2 + idx) * 0.12;
      });
      mpGlobe.rotation.y += dt * 0.65;
      mpGlobe.rotation.x += dt * 0.25;

      for (const lt of loreTerminals) {
        lt.crystal.rotation.y += dt * 1.6;
        lt.crystal.position.y = lt.pos.y + 1.5 + Math.sin(elapsed * 2.4 + lt.loreIndex) * 0.12;
        if (lt.discovered) {
          (lt.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.22;
        }
      }

      if (dummyFlashTimer > 0) {
        dummyFlashTimer = Math.max(0, dummyFlashTimer - dt);
        const s = 1 + (dummyFlashTimer / 0.24) * 0.14;
        trainingDummy.scale.set(s, s, s);
        dummyMat.emissive.setHex(0xffd24c);
      } else {
        trainingDummy.scale.set(1, 1, 1);
        dummyMat.emissive.setHex(0xc2541a);
      }

      if (maraMemorial.visible) {
        memFlame.rotation.y += dt * 1.6;
        memFlame.position.y = 2.95 + Math.sin(elapsed * 2.4) * 0.1;
      }

      // Animate all 20 Living Settlement NPCs with role-specific believable behaviors!
      for (const sv of survivors) {
        const nearInfected =
          Boolean(playerPos && playerInfectedStage >= 3 && sv.group.position.distanceTo(playerPos) < 9.5);

        if (sv.role === 'walker' && sv.waypoints.length >= 2) {
          if (sv.pauseTimer > 0 && !nearInfected) {
            sv.pauseTimer -= dt;
            // Subtle idle breathing & looking around while paused
            if (sv.head) sv.head.rotation.y = Math.sin(elapsed * 1.1 + sv.walkPhase) * 0.35;
            if (sv.legL) sv.legL.rotation.x *= 0.85;
            if (sv.legR) sv.legR.rotation.x *= 0.85;
          } else {
            const target = sv.waypoints[sv.wpIndex];
            const dx = target.x - sv.group.position.x;
            const dz = target.z - sv.group.position.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.75) {
              sv.wpIndex = (sv.wpIndex + 1) % sv.waypoints.length;
              sv.pauseTimer = 1.6 + (sv.wpIndex % 3) * 1.1;
            } else {
              const spd = sv.speed * (nearInfected ? 2.4 : 1.0);
              sv.group.position.x += (dx / d) * spd * dt;
              sv.group.position.z += (dz / d) * spd * dt;
              const desiredYaw = Math.atan2(dx, dz);
              let diff = desiredYaw - sv.model.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              sv.model.rotation.y += diff * Math.min(1, dt * 7);
              sv.walkPhase += dt * spd * 2.2;
              const sw = Math.sin(sv.walkPhase) * 0.48;
              if (sv.legL) sv.legL.rotation.x = sw;
              if (sv.legR) sv.legR.rotation.x = -sw;
              if (sv.armL) sv.armL.rotation.x = -sw * 0.7;
              if (sv.armR) sv.armR.rotation.x = sw * 0.7;
            }
          }
        } else if (sv.role === 'engineer') {
          // Crouched/leaning mechanical work + periodic welding sparks!
          if (sv.torso) sv.torso.rotation.x = 0.25;
          if (sv.armR) sv.armR.rotation.x = -1.15 + Math.sin(elapsed * 5.2 + sv.walkPhase) * 0.25;
          if (sv.armL) sv.armL.rotation.x = -0.95 + Math.cos(elapsed * 4.1 + sv.walkPhase) * 0.18;
          sv.sparkTimer -= dt;
          if (sv.sparkTimer <= 0) {
            sv.sparkTimer = 2.6 + Math.random() * 3.8;
            onSpark?.(sv.group.position.clone().add(new THREE.Vector3(0, 1.15, 0)));
          }
        } else if (sv.role === 'scientist' || sv.role === 'merchant') {
          if (sv.armR) sv.armR.rotation.x = -0.75 + Math.sin(elapsed * 2.5 + sv.walkPhase) * 0.14;
          if (sv.head) sv.head.rotation.y = Math.sin(elapsed * 0.8 + sv.walkPhase) * 0.28;
        } else if (sv.role === 'converse') {
          // Animated natural speaking gestures
          const g = Math.sin(elapsed * 2.8 + sv.walkPhase);
          if (sv.armR) sv.armR.rotation.x = -0.45 - Math.max(0, g) * 0.5;
          if (sv.armL) sv.armL.rotation.x = -0.35 - Math.max(0, -g) * 0.42;
          if (sv.head) sv.head.rotation.x = Math.sin(elapsed * 3.2 + sv.walkPhase) * 0.12;
        } else if (sv.role === 'guard') {
          if (sv.head) sv.head.rotation.y = Math.sin(elapsed * 0.55 + sv.walkPhase) * 0.42;
          if (sv.armR) sv.armR.rotation.x = -0.65;
          if (sv.armL) sv.armL.rotation.x = -0.52;
        }
      }

      for (const d of drones) {
        const a = elapsed * d.speed + d.phase;
        const nx = Math.cos(a) * d.radius;
        const nz = Math.sin(a) * d.radius;
        const ny = d.height + Math.sin(elapsed * 1.8 + d.phase) * 0.5;
        d.mesh.position.set(nx, ny, nz);
        d.mesh.lookAt(Math.cos(a + 0.2) * d.radius, ny, Math.sin(a + 0.2) * d.radius);
      }

      corePoolReflector.update(elapsed);
      forgeFire.update(elapsed);
    },
  };
}
