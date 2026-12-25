import * as THREE from 'three';
import { enhancePbrMaterial } from '../core/advancedShaders.js';

export interface HumanRigOptions {
  /** Base coat / tactical jacket color */
  jacketColor: number;
  /** Secondary vest / chest armor color */
  armorColor: number;
  /** Trousers / combat pants color */
  pantsColor: number;
  /** Skin tone hex */
  skinColor?: number;
  /** Hair color hex */
  hairColor?: number;
  /** Boot & leather belt color */
  leatherColor?: number;
  /** Scarf / collar wrap color */
  scarfColor?: number;
  /** Subtle matte Fracture accent (only glows dimly when channeling!) */
  accentColor?: number;
  /** Hair silhouette style */
  hairStyle?: 'short_swept' | 'bob' | 'buzz' | 'braid_bun';
  /** Include back weapon sheath & tactical shoulder pauldron (protagonist/guards) */
  tacticalGear?: boolean;
  /** Overall height scale (default 1.0 = ~1.82m realistic human) */
  scale?: number;
}

export interface HumanRigHandles {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  handL: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  handR: THREE.Group;
  legL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  legR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  /** Subtle forearm Fracture emitter — stays matte dark steel until ability/surge is cast! */
  gauntletEmitterMat: THREE.MeshStandardMaterial;
  /** Jacket material for dynamic customization tinting */
  jacketMat: THREE.MeshStandardMaterial;
  /** Shoulder/chest matte armor material for dynamic customization tinting */
  armorMat: THREE.MeshStandardMaterial;
  /** Skin material (subtle pale/vein shift only under Stage 3-4 Symbiote) */
  skinMat: THREE.MeshStandardMaterial;
  /** Eye iris meshes */
  eyeMats: THREE.MeshStandardMaterial[];
  /** Physical tactical combat blade held in right hand during melee strikes */
  combatBlade: THREE.Group;
  /** Holstered back scabbard/pack mount */
  backMount: THREE.Group;
}

interface SharedHumanTextures {
  fabricNormal: THREE.CanvasTexture;
  fabricRough: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
}

let _cachedTextures: SharedHumanTextures | null = null;

function getSharedHumanTextures(): SharedHumanTextures {
  if (_cachedTextures) return _cachedTextures;

  // 1) Woven ripstop tactical fabric normal & roughness
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 128;
  fCanvas.height = 128;
  const fCtx = fCanvas.getContext('2d')!;
  fCtx.fillStyle = '#8080ff';
  fCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      fCtx.fillStyle = alt ? '#8c84ff' : '#747cff';
      fCtx.fillRect(x, y, 2, 2);
      fCtx.fillStyle = alt ? '#7888ff' : '#8878ff';
      fCtx.fillRect(x + 2, y + 2, 2, 2);
    }
  }
  const fabricNormal = new THREE.CanvasTexture(fCanvas);
  fabricNormal.wrapS = THREE.RepeatWrapping;
  fabricNormal.wrapT = THREE.RepeatWrapping;
  fabricNormal.repeat.set(6, 6);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 128;
  rCanvas.height = 128;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    rCtx.fillStyle = 'rgba(155,155,155,0.35)';
    rCtx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 8) {
    rCtx.fillStyle = 'rgba(230,230,230,0.28)';
    rCtx.fillRect(x, 0, 2, 128);
  }
  const fabricRough = new THREE.CanvasTexture(rCanvas);
  fabricRough.wrapS = THREE.RepeatWrapping;
  fabricRough.wrapT = THREE.RepeatWrapping;
  fabricRough.repeat.set(5, 5);

  // 2) Subtle organic skin micro-grain normal
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  sCtx.fillStyle = '#8080ff';
  sCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 600; i++) {
    const x = (i * 37) % 64;
    const y = (i * 53) % 64;
    sCtx.fillStyle = i % 2 === 0 ? '#857eff' : '#7b82ff';
    sCtx.fillRect(x, y, 1, 1);
  }
  const skinNormal = new THREE.CanvasTexture(sCanvas);
  skinNormal.wrapS = THREE.RepeatWrapping;
  skinNormal.wrapT = THREE.RepeatWrapping;
  skinNormal.repeat.set(3, 3);

  // 3) Worn leather pebble normal
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 64;
  lCanvas.height = 64;
  const lCtx = lCanvas.getContext('2d')!;
  lCtx.fillStyle = '#8080ff';
  lCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % 64;
    const y = (i * 43) % 64;
    lCtx.fillStyle = i % 2 === 0 ? '#8e84ff' : '#727cff';
    lCtx.fillRect(x, y, 2, 2);
  }
  const leatherNormal = new THREE.CanvasTexture(lCanvas);
  leatherNormal.wrapS = THREE.RepeatWrapping;
  leatherNormal.wrapT = THREE.RepeatWrapping;
  leatherNormal.repeat.set(4, 4);

  _cachedTextures = { fabricNormal, fabricRough, skinNormal, leatherNormal };
  return _cachedTextures;
}

/**
 * Constructs a realistically proportioned, grounded, PBR-textured anatomical human character rig
 * (~1.82m tall) with sculpted head/face/hair, layered tactical clothing, utility belt & pouches,
 * articulated elbows/wrists/hands/fingers, knees/ankles/boots, and zero unnecessary neon glow.
 *
 * Model faces +Z in local coordinates (matching PlayerController's facingYaw = atan2(dx, dz)).
 */
export function buildHumanRig(opts: HumanRigOptions): HumanRigHandles {
  const tex = getSharedHumanTextures();
  const root = new THREE.Group();
  root.name = 'RealisticHumanRig';

  // Technique F (Subsurface Scattering) + Technique I (Restrained Fresnel Rim) on human skin!
  const skinMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.skinColor ?? 0xc89a7b,
      normalMap: tex.skinNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.58,
      metalness: 0.02,
    }),
    {
      subsurface: { color: '#cf5a3c', strength: 0.38, power: 2.5, wrap: 0.5 },
      fresnel: { strength: 0.16, power: 3.8 },
    }
  );

  const hairMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.hairColor ?? 0x1e1916,
      roughness: 0.72,
      metalness: 0.08,
    }),
    {
      fresnel: { strength: 0.18, power: 3.6 },
    }
  );

  const jacketMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.jacketColor,
      normalMap: tex.fabricNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: tex.fabricRough,
      roughness: 0.82,
      metalness: 0.08,
    }),
    {
      fresnel: { strength: 0.2, power: 3.8 },
    }
  );

  const armorMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.armorColor,
      normalMap: tex.leatherNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.36,
      metalness: 0.64,
    }),
    {
      fresnel: { strength: 0.28, power: 3.4 },
    }
  );

  const pantsMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.pantsColor,
      normalMap: tex.fabricNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.88,
      metalness: 0.04,
    }),
    {
      fresnel: { strength: 0.14, power: 4.2 },
    }
  );

  const leatherMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.leatherColor ?? 0x2a211b,
      normalMap: tex.leatherNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.56,
      metalness: 0.16,
    }),
    {
      fresnel: { strength: 0.18, power: 3.6 },
    }
  );

  const scarfMat = enhancePbrMaterial(
    new THREE.MeshStandardMaterial({
      color: opts.scarfColor ?? 0x3a3734,
      normalMap: tex.fabricNormal,
      normalScale: new THREE.Vector2(0.44, 0.44),
      roughness: 0.9,
      metalness: 0.02,
    }),
    {
      subsurface: { color: '#9c7862', strength: 0.26, power: 2.2, wrap: 0.45 },
      fresnel: { strength: 0.16, power: 3.5 },
    }
  );

  const metalBuckleMat = new THREE.MeshStandardMaterial({
    color: 0x626b74,
    roughness: 0.36,
    metalness: 0.78,
  });

  // Subtle matte Fracture gauntlet core — emissiveIntensity starts at 0.08 (practically off until casting!)
  const gauntletEmitterMat = new THREE.MeshStandardMaterial({
    color: 0x26323c,
    emissive: opts.accentColor ?? 0x2de2ff,
    emissiveIntensity: 0.08,
    roughness: 0.32,
    metalness: 0.68,
  });

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xddd9d2, roughness: 0.32, metalness: 0.0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2b3e4c, roughness: 0.22, metalness: 0.1 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xa16c5c, roughness: 0.65, metalness: 0.0 });

  const enableShadows = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  };

  // =========================================================================
  // PELVIS / HIPS (y = 0.96m realistic center-of-mass)
  // =========================================================================
  const pelvis = new THREE.Group();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.1, 6, 12), pantsMat);
  hipMesh.rotation.z = Math.PI / 2;
  hipMesh.scale.set(1.0, 1.05, 0.82);
  pelvis.add(hipMesh);

  // Utility leather belt + metal buckle + tactical hip pouches
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.184, 0.068, 16), leatherMat);
  belt.scale.set(1.04, 1, 0.76);
  belt.position.y = 0.055;
  pelvis.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.03), metalBuckleMat);
  buckle.position.set(0, 0.055, 0.135);
  pelvis.add(buckle);

  for (const sx of [-0.175, 0.175]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.11, 0.088), leatherMat);
    pouch.position.set(sx, 0.025, 0.01);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.032, 0.092), armorMat);
    flap.position.set(sx, 0.068, 0.01);
    pelvis.add(pouch, flap);
  }

  // Jacket lower coat-tail skirt (subtle tactical coat hem)
  const coatTail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.215, 0.19, 14, 1, true, Math.PI * 0.18, Math.PI * 1.64),
    jacketMat
  );
  coatTail.material.side = THREE.DoubleSide;
  coatTail.scale.set(1.02, 1, 0.78);
  coatTail.position.y = -0.04;
  coatTail.rotation.y = Math.PI; // open slightly at front
  pelvis.add(coatTail);

  // =========================================================================
  // SPINE & CHEST / TORSO
  // =========================================================================
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.2, 14), jacketMat);
  waist.scale.set(1.05, 1, 0.74);
  waist.position.y = 0.1;
  spine.add(waist);

  const chest = new THREE.Group();
  chest.name = 'Torso';
  chest.position.set(0, 0.2, 0);
  spine.add(chest);

  // Broad athletic anatomical ribcage & jacket upper torso
  const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.168, 0.3, 16), jacketMat);
  ribcage.scale.set(1.12, 1, 0.72);
  ribcage.position.y = 0.14;
  chest.add(ribcage);

  // Shoulders / trapezius bridge
  const shoulderBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 12), jacketMat);
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.scale.set(1.0, 1.0, 0.85);
  shoulderBridge.position.set(0, 0.255, -0.005);
  chest.add(shoulderBridge);

  // Layered tactical ballistic vest / chest rig (grounded matte material, zero glow)
  if (opts.tacticalGear !== false) {
    const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.055), armorMat);
    vestFront.position.set(0, 0.145, 0.128);
    const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.05), armorMat);
    vestBack.position.set(0, 0.15, -0.125);
    chest.add(vestFront, vestBack);

    // Cross-chest leather sling strap
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.295), leatherMat);
    sling.position.set(0.01, 0.13, 0);
    sling.rotation.z = 0.52;
    chest.add(sling);

    // Subtle chest mag pouches
    for (const px of [-0.075, 0, 0.075]) {
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.036), leatherMat);
      mag.position.set(px, 0.08, 0.162);
      chest.add(mag);
    }

    // Matte steel shoulder pauldron on left arm
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      armorMat
    );
    pauldron.position.set(-0.235, 0.26, 0);
    pauldron.rotation.z = 0.48;
    chest.add(pauldron);
  }

  // Collar scarf / neck wrap for grounded survivor silhouette
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.036, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2 + 0.12;
  scarf.position.set(0, 0.305, 0.008);
  chest.add(scarf);

  // Back mount (compact matte tactical pack — NO glowing white neon slab!)
  const backMount = new THREE.Group();
  backMount.name = 'FracturePack';
  backMount.position.set(0, 0.14, -0.175);
  chest.add(backMount);

  if (opts.tacticalGear !== false) {
    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.095), leatherMat);
    const packTop = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.21, 10), scarfMat);
    packTop.rotation.z = Math.PI / 2;
    packTop.position.set(0, 0.16, 0);
    // Compact matte brushed-steel Fracture stabilizer core cell (dim until channeling!)
    const coreCell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 10), gauntletEmitterMat);
    coreCell.position.set(0, -0.02, -0.045);
    const cellCage = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.03), metalBuckleMat);
    cellCage.position.set(0, -0.02, -0.048);
    backMount.add(packBody, packTop, coreCell, cellCage);
  }

  // =========================================================================
  // NECK & SCULPTED ANATOMICAL HEAD / FACE / HAIR
  // =========================================================================
  const neck = new THREE.Group();
  neck.position.set(0, 0.31, 0.005);
  chest.add(neck);

  const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.11, 12), skinMat);
  neckCyl.position.y = 0.045;
  neck.add(neckCyl);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.1, 0.01);
  neck.add(head);

  // Cranium + tapered sculpted jaw/chin
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), skinMat);
  cranium.scale.set(0.92, 1.08, 1.0);
  cranium.position.set(0, 0.108, 0);
  head.add(cranium);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.056, 0.085, 12), skinMat);
  jaw.scale.set(0.94, 1, 1.02);
  jaw.position.set(0, 0.038, 0.018);
  head.add(jaw);

  // Subtle brow ridge & nose bridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.022, 0.036), skinMat);
  brow.position.set(0, 0.122, 0.095);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.052, 5), skinMat);
  nose.rotation.x = 0.32;
  nose.position.set(0, 0.085, 0.114);
  head.add(brow, nose);

  // Detailed eyes (sclera + dark iris + subtle eyebrows)
  const eyeGeo = new THREE.SphereGeometry(0.0155, 8, 8);
  const irisGeo = new THREE.SphereGeometry(0.009, 8, 8);
  for (const ex of [-0.037, 0.037]) {
    const eye = new THREE.Mesh(eyeGeo, scleraMat);
    eye.position.set(ex, 0.104, 0.094);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(ex, 0.104, 0.104);
    const eyebrow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.012), hairMat);
    eyebrow.position.set(ex, 0.124, 0.104);
    eyebrow.rotation.z = ex < 0 ? 0.08 : -0.08;
    head.add(eye, iris, eyebrow);
  }

  // Subtle mouth & sculpted ears
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.014), lipMat);
  mouth.position.set(0, 0.044, 0.096);
  head.add(mouth);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.72);
    ear.position.set(sx * 0.102, 0.095, -0.005);
    head.add(ear);
  }

  // Sculpted layered hair style (zero blocky helmets!)
  const style = opts.hairStyle ?? 'short_swept';
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.scale.set(0.95, 1.06, 1.04);
  hairCap.position.set(0, 0.116, -0.008);
  head.add(hairCap);

  if (style === 'short_swept') {
    // Layered textured sweep along crown & sides (Kael / Vance)
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.114, 12, 10), hairMat);
    hairBack.scale.set(0.92, 0.78, 0.65);
    hairBack.position.set(0, 0.102, -0.054);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.036, 0.068), hairMat);
    fringe.position.set(0.012, 0.175, 0.062);
    fringe.rotation.set(0.24, -0.18, -0.12);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.075, 0.088), hairMat);
    sideL.position.set(-0.098, 0.122, -0.015);
    const sideR = sideL.clone();
    sideR.position.x = 0.098;
    head.add(hairBack, fringe, sideL, sideR);
  } else if (style === 'bob') {
    const bobBack = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.122, 0.15, 12, 1, false, Math.PI * 0.45, Math.PI * 1.1), hairMat);
    bobBack.position.set(0, 0.078, -0.01);
    bobBack.rotation.y = Math.PI;
    const lockL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.065), hairMat);
    lockL.position.set(-0.104, 0.078, 0.02);
    const lockR = lockL.clone();
    lockR.position.x = 0.104;
    head.add(bobBack, lockL, lockR);
  } else if (style === 'braid_bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), hairMat);
    bun.position.set(0, 0.12, -0.13);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 6, 12), leatherMat);
    band.position.set(0, 0.12, -0.105);
    head.add(bun, band);
  }

  // =========================================================================
  // ARTICULATED ARMS, ELBOWS, FOREARMS, HANDS & FINGERS
  // =========================================================================
  function buildArm(side: -1 | 1): { arm: THREE.Group; forearm: THREE.Group; hand: THREE.Group } {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'ArmL' : 'ArmR';
    arm.position.set(side * 0.235, 0.25, 0);
    chest.add(arm);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 10), jacketMat);
    arm.add(deltoid);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.2, 6, 10), jacketMat);
    upperArm.position.set(side * 0.012, -0.13, 0);
    arm.add(upperArm);

    const forearm = new THREE.Group();
    forearm.name = side < 0 ? 'ArmL_Forearm' : 'ArmR_Forearm';
    forearm.position.set(side * 0.014, -0.265, 0);
    arm.add(forearm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), jacketMat);
    forearm.add(elbow);

    const lowerArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.18, 6, 10), jacketMat);
    lowerArm.position.set(0, -0.12, 0.008);
    forearm.add(lowerArm);

    // Tactical wrist bracer / gauntlet (matte steel, with subtle Fracture channel only on right wrist)
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.11, 10), armorMat);
    bracer.position.set(0, -0.175, 0.01);
    forearm.add(bracer);

    if (side > 0 && opts.tacticalGear !== false) {
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.018), gauntletEmitterMat);
      conduit.position.set(0.044, -0.175, 0.015);
      forearm.add(conduit);
    }

    const hand = new THREE.Group();
    hand.position.set(0, -0.255, 0.012);
    forearm.add(hand);

    // Fingerless tactical glove palm + sculpted fingers & thumb
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.078, 0.072), leatherMat);
    palm.position.set(0, -0.032, 0.006);
    hand.add(palm);

    const fingerGeo = new THREE.CapsuleGeometry(0.0085, 0.032, 4, 6);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(fingerGeo, skinMat);
      finger.position.set(side * -0.004, -0.084, -0.02 + f * 0.015);
      finger.rotation.x = 0.14;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.028, 4, 6), skinMat);
    thumb.position.set(side * -0.018, -0.048, 0.042);
    thumb.rotation.set(0.55, 0, side * 0.35);
    hand.add(thumb);

    return { arm, forearm, hand };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Grounded physical steel-and-carbon combat blade mounted in right hand (visible during melee strikes!)
  const combatBlade = new THREE.Group();
  combatBlade.name = 'EnergyBlade';
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, 8), leatherMat);
  hilt.rotation.x = Math.PI / 2;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.024, 0.02), metalBuckleMat);
  guard.position.set(0, 0, 0.09);
  const steelBladeMat = new THREE.MeshStandardMaterial({
    color: 0xaab4be,
    roughness: 0.24,
    metalness: 0.88,
  });
  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.042, 0.62), steelBladeMat);
  bladeBody.position.set(0, 0, 0.41);
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 4), steelBladeMat);
  bladeTip.rotation.x = Math.PI / 2;
  bladeTip.position.set(0, 0, 0.78);
  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.009, 0.58), gauntletEmitterMat);
  bladeEdge.position.set(0, -0.022, 0.4);
  combatBlade.add(hilt, guard, bladeBody, bladeTip, bladeEdge);
  combatBlade.position.set(0, -0.05, 0.03);
  combatBlade.visible = false;
  rightArm.hand.add(combatBlade);

  // =========================================================================
  // ARTICULATED LEGS, KNEES, SHINS, ANKLES & LACED TACTICAL BOOTS
  // =========================================================================
  function buildLeg(side: -1 | 1): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } {
    const leg = new THREE.Group();
    leg.name = side < 0 ? 'LegL' : 'LegR';
    leg.position.set(side * 0.105, -0.04, 0);
    pelvis.add(leg);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.29, 6, 10), pantsMat);
    thigh.position.set(0, -0.21, 0);
    leg.add(thigh);

    // Thigh holster / cargo pocket
    if (opts.tacticalGear !== false) {
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.1), side > 0 ? leatherMat : pantsMat);
      cargo.position.set(side * 0.068, -0.19, 0.01);
      leg.add(cargo);
    }

    const shin = new THREE.Group();
    shin.name = side < 0 ? 'LegL_Shin' : 'LegR_Shin';
    shin.position.set(0, -0.43, 0);
    leg.add(shin);

    // Matte kneecap guard
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), opts.tacticalGear !== false ? armorMat : pantsMat);
    knee.scale.set(0.95, 1.05, 0.85);
    knee.position.set(0, 0, 0.018);
    shin.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.28, 6, 10), pantsMat);
    calf.position.set(0, -0.2, -0.008);
    shin.add(calf);

    // Boot cuff & ankle
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.15, 10), leatherMat);
    bootShaft.position.set(0, -0.355, -0.005);
    shin.add(bootShaft);

    const foot = new THREE.Group();
    foot.position.set(0, -0.425, 0.01);
    shin.add(foot);

    const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.072, 0.23), leatherMat);
    bootBody.position.set(0, -0.025, 0.045);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), leatherMat);
    bootToe.scale.set(1.02, 0.72, 1.15);
    bootToe.position.set(0, -0.032, 0.148);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.024, 0.255), armorMat);
    sole.position.set(0, -0.064, 0.055);
    foot.add(bootBody, bootToe, sole);

    return { leg, shin, foot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  if (opts.scale && opts.scale !== 1) {
    root.scale.setScalar(opts.scale);
  }
  enableShadows(root);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    armL: leftArm.arm,
    forearmL: leftArm.forearm,
    handL: leftArm.hand,
    armR: rightArm.arm,
    forearmR: rightArm.forearm,
    handR: rightArm.hand,
    legL: leftLeg.leg,
    shinL: leftLeg.shin,
    footL: leftLeg.foot,
    legR: rightLeg.leg,
    shinR: rightLeg.shin,
    footR: rightLeg.foot,
    gauntletEmitterMat,
    jacketMat,
    armorMat,
    skinMat,
    eyeMats: [irisMat],
    combatBlade,
    backMount,
  };
}
