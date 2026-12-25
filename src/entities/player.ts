import * as THREE from 'three';
import type { LoadedAssets } from '../core/assets.js';
import { SUIT_COLORS } from '../core/data.js';
import { ARMOR_TIERS, FIGHTING_STYLES } from '../world/openWorldData.js';
import { computeSkillBonuses, type ComputedSkillBonuses } from '../systems/rpgSystem.js';
import { computeInfectionStage } from '../core/rules.js';
import { buildHumanRig, type HumanRigHandles } from './humanRig.js';
import type {
  ArchitectBlock,
  ArmorTierId,
  EvolutionPath,
  FightingStyleId,
  InfectionStage,
  ObstacleBox,
  SuitColorId,
  SymbioteMutationId,
} from '../types.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export interface HistorySample {
  time: number;
  pos: THREE.Vector3;
  hp: number;
}

export type DamageOutcome = 'hit' | 'blocked' | 'parried' | 'shielded' | 'immune';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

/** Computes exact walkable surface Y on either a flat platform or a sloped architectural ramp. */
export function sampleBlockSurfaceY(blk: ArchitectBlock, x: number, z: number): number {
  if (
    blk.slopeAxis &&
    blk.slopeStartY !== undefined &&
    blk.slopeEndY !== undefined
  ) {
    const t =
      blk.slopeAxis === 'x'
        ? THREE.MathUtils.clamp((x - blk.minX) / Math.max(0.01, blk.maxX - blk.minX), 0, 1)
        : THREE.MathUtils.clamp((z - blk.minZ) / Math.max(0.01, blk.maxZ - blk.minZ), 0, 1);
    return THREE.MathUtils.lerp(blk.slopeStartY, blk.slopeEndY, t);
  }
  return blk.topY;
}

export class PlayerController {
  public readonly group: THREE.Group;
  public readonly model: THREE.Group;
  public readonly pos = new THREE.Vector3(0, 0, 22);
  public readonly vel = new THREE.Vector3();

  // Camera orbit angles
  public camYaw = 0; // 0 looks toward -Z
  public camPitch = 0.24;
  public facingYaw = Math.PI; // model faces -Z initially

  // Vitals
  public hp = 100;
  public maxHp = 100;
  public stamina = 100;
  public energy = 100;
  public infection = 0; // 0..100
  public shieldHp = 0;
  public shieldTimer = 0;
  public surgeTimer = 0;
  public invulnTimer = 0;
  public phaseTimer = 0;
  public lowGravTimer = 0;
  public immunityTimer = 0;
  public frenzyTimer = 0;
  public grounded = true;
  public downed = false;
  public downedTimer = 0;
  public isSprinting = false;

  // Dodge Roll & Block/Parry state
  public dodgeTimer = 0;
  public dodgeCooldown = 0;
  private dodgeDir = new THREE.Vector3(0, 0, -1);
  public blocking = false;
  public parryWindowTimer = 0;
  public parryFlashTimer = 0;

  // Wall Climb / Mantle, Fracture Glider, Powered Thruster Flight & Zipline Traversal
  public climbing = false;
  private climbCooldown = 0;
  public gliding = false;
  public flying = false;
  public ziplining = false;
  private zipStart = new THREE.Vector3();
  private zipEnd = new THREE.Vector3();
  private zipProgress = 0;
  private zipDuration = 1;

  // Armor Tier, Fighting Style & RPG Skill Tree Bonuses
  public armorTier: ArmorTierId = 'recon_jacket';
  public fightingStyle: FightingStyleId = 'balanced';
  public skillBonuses: ComputedSkillBonuses = computeSkillBonuses([]);
  private gliderWings: THREE.Group;
  private thrusterPlumes: THREE.Group;

  // Ranged Weapon Heat & Recoil
  public weaponHeat = 0;
  public weaponOverheated = false;
  public rangedCooldown = 0;
  public rangedRecoilTimer = 0;

  // Active Mutations
  public activeMutations = new Set<SymbioteMutationId>();

  // Feel timers & realistic kinematics state
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private landingCompression = 0;
  private turnBankAngle = 0;
  private sprintLean = 0;
  private lastFacingYaw = Math.PI;
  public headBobPhase = 0;

  // Combat & Action Animation State
  public attackTimer = 0;
  public attackCooldown = 0;
  public comboStep = 0;
  public heavyAttackTimer = 0;
  public counterWindowTimer = 0;
  public finisherTimer = 0;
  public hitFlinchTimer = 0;
  public interactAnimTimer = 0;
  public combatStanceTimer = 0;
  public abilityChannelTimer = 0;
  public deathAnimTimer = 0;
  public recoveryTimer = 0;
  private walkCycle = 0;
  private lastStepSign = 1;
  private currentSuitColor: SuitColorId = 'vanguard_cyan';
  private lastConvertedVisual = false;

  // Time Echo history ring
  public history: HistorySample[] = [];
  private historyAccum = 0;

  // Sculpted realistic human protagonist rig handles
  private rig: HumanRigHandles;
  private pelvis: THREE.Object3D | null;
  private torso: THREE.Object3D | null;
  private head: THREE.Object3D | null;
  private armL: THREE.Object3D | null;
  private armR: THREE.Object3D | null;
  private armLForearm: THREE.Object3D | null;
  private armRForearm: THREE.Object3D | null;
  private legL: THREE.Object3D | null;
  private legR: THREE.Object3D | null;
  private legLShin: THREE.Object3D | null;
  private legRShin: THREE.Object3D | null;
  private energyBlade: THREE.Object3D | null;
  private baseTorsoY = 0.2;
  private basePelvisY = 0.96;

  private shadowMesh: THREE.Mesh;
  private shieldMesh: THREE.Mesh;
  private guardMesh: THREE.Mesh;
  private carbineMesh: THREE.Group;
  private symStage1Group: THREE.Group;
  private symStage2Spikes: THREE.Group;
  private symStage4CreatureRig: THREE.Group;
  private symAuraMesh: THREE.Mesh;
  private slashMesh: THREE.Mesh;
  private clawSlashMesh: THREE.Mesh;

  constructor(assets: LoadedAssets) {
    this.group = new THREE.Group();
    // Build Kael Vance — realistic anatomical human protagonist with PBR clothing, skin, hair & gear
    this.rig = buildHumanRig({
      jacketColor: 0x2c3640,
      armorColor: 0x39434d,
      pantsColor: 0x25282d,
      skinColor: 0xc99a7a,
      hairColor: 0x1b1714,
      leatherColor: 0x2a2019,
      scarfColor: 0x423c36,
      accentColor: 0x2de2ff,
      hairStyle: 'short_swept',
      tacticalGear: true,
    });
    this.model = this.rig.root;
    this.group.add(this.model);

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeo, assets.contactShadowMat);
    this.shadowMesh.position.y = 0.03;
    this.group.add(this.shadowMesh);

    this.pelvis = this.rig.pelvis;
    this.torso = this.rig.chest;
    this.head = this.rig.head;
    this.armL = this.rig.armL;
    this.armR = this.rig.armR;
    this.armLForearm = this.rig.forearmL;
    this.armRForearm = this.rig.forearmR;
    this.legL = this.rig.legL;
    this.legR = this.rig.legR;
    this.legLShin = this.rig.shinL;
    this.legRShin = this.rig.shinR;
    this.energyBlade = this.rig.combatBlade;
    this.baseTorsoY = this.rig.chest.position.y;
    this.basePelvisY = this.rig.pelvis.position.y;

    // Grounded Matte Tactical Carbine (realistic brushed steel & polymer — no blinding neon rail!)
    this.carbineMesh = new THREE.Group();
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x1d2228,
      metalness: 0.72,
      roughness: 0.38,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x2c2f33,
      metalness: 0.16,
      roughness: 0.82,
    });
    const opticMat = new THREE.MeshStandardMaterial({
      color: 0x2a3d4a,
      emissive: 0x1f8fa8,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.56), barrelMat);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.078, 0.32), gripMat);
    shroud.position.set(0, -0.015, 0.28);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.18, 8), barrelMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.015, 0.48);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.2), gripMat);
    stock.position.set(0, -0.01, -0.32);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.12), opticMat);
    optic.position.set(0, 0.075, -0.02);
    this.carbineMesh.add(receiver, shroud, muzzle, stock, optic);
    // Holstered diagonally across back during exploration; snaps to right hand when aiming/firing!
    this.carbineMesh.position.set(0.04, 0.02, -0.07);
    this.carbineMesh.rotation.set(0.35, 0.0, 0.65);
    this.rig.backMount.add(this.carbineMesh);

    // Fracture Glider Aero-Wings (unfolds cleanly when holding Space airborne!)
    this.gliderWings = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x36c8e8,
      emissive: 0x2de2ff,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      roughness: 0.2,
    });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 0.62), wingMat);
    wingL.position.set(-0.92, 0.18, -0.18);
    wingL.rotation.set(0.12, 0.22, 0.14);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 0.62), wingMat);
    wingR.position.set(0.92, 0.18, -0.18);
    wingR.rotation.set(0.12, -0.22, -0.14);
    this.gliderWings.add(wingL, wingR);
    this.gliderWings.visible = false;
    this.rig.backMount.add(this.gliderWings);

    // Iron Man-inspired Powered FRACTURE Repulsor Thruster Plumes (back + boots)
    this.thrusterPlumes = new THREE.Group();
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0x70e8ff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const plumeGeo = new THREE.ConeGeometry(0.11, 0.72, 8);
    plumeGeo.rotateX(Math.PI);
    const backL = new THREE.Mesh(plumeGeo, plumeMat);
    backL.position.set(-0.18, -0.24, -0.14);
    const backR = new THREE.Mesh(plumeGeo, plumeMat);
    backR.position.set(0.18, -0.24, -0.14);
    const bootL = new THREE.Mesh(plumeGeo, plumeMat);
    bootL.position.set(-0.16, -0.85, 0);
    bootL.scale.set(0.85, 0.9, 0.85);
    const bootR = new THREE.Mesh(plumeGeo, plumeMat);
    bootR.position.set(0.16, -0.85, 0);
    bootR.scale.set(0.85, 0.9, 0.85);
    this.thrusterPlumes.add(backL, backR, bootL, bootR);
    this.thrusterPlumes.visible = false;
    this.rig.backMount.add(this.thrusterPlumes);

    // Energy Shield sphere VFX (only visible when Energy Shield ability is active)
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x32f59b,
      emissive: 0x2de2ff,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 1), shieldMat);
    this.shieldMesh.position.y = 1.05;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    // Block / Perfect Parry Kinetic Front Barrier (clean, transparent, never obscures enemy!)
    const guardMat = new THREE.MeshStandardMaterial({
      color: 0x52c8e8,
      emissive: 0x2da8d8,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.guardMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.05, 6), guardMat);
    this.guardMesh.rotation.x = Math.PI / 2;
    this.guardMesh.position.set(0, 1.18, 0.85);
    this.guardMesh.visible = false;
    this.model.add(this.guardMesh);

    // Symbiote Stage 1-2: Orbiting bio-spores
    this.symStage1Group = new THREE.Group();
    const sporeMat = new THREE.MeshBasicMaterial({ color: 0xc052ff });
    const sporeGeo = new THREE.OctahedronGeometry(0.09, 0);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(sporeGeo, sporeMat);
      const a = (i / 6) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.76, 1.0 + (i % 2) * 0.35, Math.sin(a) * 0.76);
      this.symStage1Group.add(sp);
    }
    this.symStage1Group.visible = false;
    this.group.add(this.symStage1Group);

    // Symbiote Stage 2-4: Sleek dark-obsidian dorsal carapace spines with subtle crimson veins
    this.symStage2Spikes = new THREE.Group();
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0x16060c,
      emissive: 0x9e1238,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.52,
    });
    const spikeGeo = new THREE.ConeGeometry(0.095, 0.76, 5);
    const offsets = [
      { x: -0.28, y: 1.42, z: -0.26, rz: 0.48, rx: -0.45 },
      { x: 0.28, y: 1.42, z: -0.26, rz: -0.48, rx: -0.45 },
      { x: -0.22, y: 1.12, z: -0.3, rz: 0.65, rx: -0.58 },
      { x: 0.22, y: 1.12, z: -0.3, rz: -0.65, rx: -0.58 },
    ];
    for (const o of offsets) {
      const m = new THREE.Mesh(spikeGeo, spikeMat);
      m.position.set(o.x, o.y, o.z);
      m.rotation.set(o.rx, 0, o.rz);
      this.symStage2Spikes.add(m);
    }
    this.symStage2Spikes.visible = false;
    this.model.add(this.symStage2Spikes);

    // Symbiote Stage 4 FULL CONVERSION Creature Appendages
    this.symStage4CreatureRig = new THREE.Group();
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: 0x16030a,
      emissive: 0xa60c36,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.45,
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0xff2e5b,
      emissive: 0xff1e56,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });
    const hornGeo = new THREE.ConeGeometry(0.11, 0.65, 5);
    const hornL = new THREE.Mesh(hornGeo, carapaceMat);
    hornL.position.set(-0.24, 1.98, -0.04);
    hornL.rotation.set(-0.45, 0, 0.42);
    const hornR = new THREE.Mesh(hornGeo, carapaceMat);
    hornR.position.set(0.24, 1.98, -0.04);
    hornR.rotation.set(-0.45, 0, -0.42);
    const eyeGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const eyeL = new THREE.Mesh(eyeGeo, clawMat);
    eyeL.position.set(-0.1, 1.72, 0.24);
    const eyeR = new THREE.Mesh(eyeGeo, clawMat);
    eyeR.position.set(0.1, 1.72, 0.24);
    const shGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const shL = new THREE.Mesh(shGeo, carapaceMat);
    shL.position.set(-0.52, 1.48, 0.05);
    const shR = new THREE.Mesh(shGeo, carapaceMat);
    shR.position.set(0.52, 1.48, 0.05);
    const clawGeo = new THREE.ConeGeometry(0.08, 0.72, 4);
    for (const side of [-1, 1]) {
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(clawGeo, clawMat);
        claw.position.set(side * 0.56 + c * 0.07, 0.84, 0.46);
        claw.rotation.x = Math.PI * 0.42;
        this.symStage4CreatureRig.add(claw);
      }
    }
    this.symStage4CreatureRig.add(hornL, hornR, eyeL, eyeR, shL, shR);
    this.symStage4CreatureRig.visible = false;
    this.model.add(this.symStage4CreatureRig);

    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff1e56,
      transparent: true,
      opacity: 0.24,
      wireframe: true,
      depthWrite: false,
    });
    this.symAuraMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 1), auraMat);
    this.symAuraMesh.position.y = 1.1;
    this.symAuraMesh.visible = false;
    this.group.add(this.symAuraMesh);

    // Grounded crisp blade arc (subtle translucent steel-energy trail, never blinding!)
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0x9cd8f0,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slashMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 2.35, 22, 1, -Math.PI * 0.48, Math.PI * 0.96),
      slashMat
    );
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 1.15, 0);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);

    const clawSlashMat = new THREE.MeshBasicMaterial({
      color: 0xc81a44,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.clawSlashMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 2.75, 18, 1, -Math.PI * 0.55, Math.PI * 1.1),
      clawSlashMat
    );
    this.clawSlashMesh.rotation.x = -Math.PI / 2.4;
    this.clawSlashMesh.position.set(0, 1.2, 0);
    this.clawSlashMesh.visible = false;
    this.group.add(this.clawSlashMesh);
  }

  public applySuitColor(suitId: SuitColorId): void {
    this.currentSuitColor = suitId;
    const isConverted = this.getInfectionStage() === 4;
    const pal = isConverted
      ? { primary: 0x1a080f, emissive: 0xc81848 }
      : (SUIT_COLORS[suitId] ?? SUIT_COLORS.vanguard_cyan);

    // Apply grounded realistic dye/material response ONLY to jacket, armor & gauntlet channel (never skin/hair!)
    this.rig.jacketMat.color.setHex(pal.primary);
    this.rig.jacketMat.emissive.setHex(isConverted ? 0x18040a : 0x000000);
    this.rig.jacketMat.roughness = isConverted ? 0.48 : 0.84;

    const armorCol = new THREE.Color(pal.primary).multiplyScalar(1.22);
    this.rig.armorMat.color.copy(armorCol);
    this.rig.armorMat.roughness = isConverted ? 0.34 : 0.46;

    this.rig.gauntletEmitterMat.emissive.setHex(pal.emissive);
    this.rig.skinMat.color.setHex(isConverted ? 0x8b7e86 : 0xc99a7a);
  }

  public setMutations(mutations: SymbioteMutationId[]): void {
    this.activeMutations = new Set(mutations);
  }

  public getInfectionStage(): InfectionStage {
    return computeInfectionStage(this.infection);
  }

  public applyPathStats(path: EvolutionPath): void {
    const base = path === 'human' ? 125 : 100;
    const bonus =
      this.getInfectionStage() === 4 && this.activeMutations.has('apex_sovereign') ? 35 : 0;
    this.maxHp = base + bonus;
    this.hp = Math.min(this.hp, this.maxHp);
  }

  public resetForWorld(spawn: THREE.Vector3, path: EvolutionPath, fullHeal = true): void {
    this.applyPathStats(path);
    this.pos.copy(spawn);
    this.vel.set(0, 0, 0);
    this.camYaw = 0;
    this.camPitch = 0.22;
    this.facingYaw = Math.PI;
    this.lastFacingYaw = Math.PI;
    this.grounded = true;
    this.downed = false;
    this.downedTimer = 0;
    this.isSprinting = false;
    this.climbing = false;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.blocking = false;
    this.parryWindowTimer = 0;
    this.counterWindowTimer = 0;
    this.heavyAttackTimer = 0;
    this.finisherTimer = 0;
    this.hitFlinchTimer = 0;
    this.interactAnimTimer = 0;
    this.combatStanceTimer = 0;
    this.abilityChannelTimer = 0;
    this.deathAnimTimer = 0;
    this.recoveryTimer = 0;
    this.weaponHeat = 0;
    this.weaponOverheated = false;
    this.rangedCooldown = 0;
    this.landingCompression = 0;
    this.turnBankAngle = 0;
    this.sprintLean = 0;
    this.coyoteTimer = 0.12;
    this.jumpBufferTimer = 0;
    this.shieldHp = 0;
    this.shieldTimer = 0;
    this.surgeTimer = 0;
    this.frenzyTimer = 0;
    this.immunityTimer = 0;
    this.phaseTimer = 0;
    this.lowGravTimer = 0;
    this.invulnTimer = 0.5;
    this.history = [];
    if (fullHeal) {
      this.hp = this.maxHp;
      this.stamina = 100;
      this.energy = 100;
      this.infection = 0;
    }
    this.lastConvertedVisual = false;
    this.applySuitColor(this.currentSuitColor);
    this.syncTransform();
  }

  public getForwardDirection(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
  }

  public getAimDirection(): THREE.Vector3 {
    const pitch = THREE.MathUtils.clamp(-this.camPitch * 0.48, -0.38, 0.38);
    const cosP = Math.cos(pitch);
    return new THREE.Vector3(
      -Math.sin(this.camYaw) * cosP,
      Math.sin(pitch),
      -Math.cos(this.camYaw) * cosP
    ).normalize();
  }

  public setEquipment(
    armorTier: ArmorTierId,
    fightingStyle: FightingStyleId,
    path: EvolutionPath,
    skillBonuses?: ComputedSkillBonuses
  ): void {
    this.armorTier = armorTier;
    this.fightingStyle = fightingStyle;
    if (skillBonuses) this.skillBonuses = skillBonuses;
    const armorDef = ARMOR_TIERS.find((a) => a.id === armorTier) ?? ARMOR_TIERS[0];
    this.applyPathStats(path);
    this.maxHp += armorDef.maxHpBonus + this.skillBonuses.maxHpBonus;
    this.hp = Math.min(this.maxHp, this.hp);
  }

  public toggleFlight(): boolean {
    if (this.downed || this.ziplining) return false;
    if (this.flying) {
      this.flying = false;
      this.thrusterPlumes.visible = false;
      return false;
    }
    if (this.energy < 14) return false;
    this.flying = true;
    this.grounded = false;
    this.gliding = false;
    this.vel.y = Math.max(this.vel.y, 6.5);
    this.thrusterPlumes.visible = true;
    return true;
  }

  public getArmorDamageReduction(): number {
    const armorDef = ARMOR_TIERS.find((a) => a.id === this.armorTier);
    return armorDef?.damageReduction ?? 0;
  }

  public getFightingStyleDef() {
    return FIGHTING_STYLES.find((f) => f.id === this.fightingStyle) ?? FIGHTING_STYLES[0];
  }

  public startZipline(start: THREE.Vector3, end: THREE.Vector3): void {
    this.ziplining = true;
    this.gliding = false;
    this.grounded = false;
    this.zipStart.set(start.x, start.y + 4.4, start.z);
    this.zipEnd.set(end.x, end.y + 2.6, end.z);
    this.zipProgress = 0;
    const dist = Math.max(8, this.zipStart.distanceTo(this.zipEnd));
    this.zipDuration = Math.max(0.65, dist / 28);
    this.facingYaw = Math.atan2(end.x - start.x, end.z - start.z);
    this.invulnTimer = Math.max(this.invulnTimer, this.zipDuration + 0.35);
  }

  public getDamageMultiplier(path: EvolutionPath): number {
    let mult = 1.0;
    if (path === 'symbiote') mult += 0.25;
    if (this.surgeTimer > 0) mult += 0.75;
    if (this.frenzyTimer > 0) mult += 0.45;
    const stage = this.getInfectionStage();
    if (stage === 2) mult += 0.15;
    else if (stage === 3) mult += 0.38;
    else if (stage === 4) mult += 0.72;
    const style = this.getFightingStyleDef();
    mult *= 1 + style.critBonus * 0.4;
    return mult;
  }

  public setBlocking(active: boolean): void {
    if (this.downed || this.dodgeTimer > 0) {
      this.blocking = false;
      return;
    }
    if (active && !this.blocking && this.stamina >= 8) {
      this.parryWindowTimer = 0.24 + this.skillBonuses.parryWindowBonus;
    }
    this.blocking = active && this.stamina > 2;
  }

  public triggerDodge(inputMoveX: number, inputMoveZ: number): boolean {
    if (this.downed || this.dodgeCooldown > 0 || this.dodgeTimer > 0 || this.stamina < 20) {
      return false;
    }
    this.stamina = Math.max(0, this.stamina - 22);
    this.blocking = false;
    this.dodgeTimer = 0.34;
    this.dodgeCooldown = 0.65;
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);

    _fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    _moveDir.set(0, 0, 0).addScaledVector(_fwd, -inputMoveZ).addScaledVector(_right, inputMoveX);
    if (_moveDir.lengthSq() > 0.01) {
      this.dodgeDir.copy(_moveDir.normalize());
    } else {
      this.dodgeDir.copy(_fwd);
    }
    this.facingYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.squashX = 1.18;
    this.squashY = 0.78;
    return true;
  }

  public triggerRangedShot(heatCost: number, fireInterval: number): boolean {
    if (this.downed || this.weaponOverheated || this.rangedCooldown > 0 || this.getInfectionStage() === 4) {
      return false;
    }
    this.rangedCooldown = this.surgeTimer > 0 ? fireInterval * 0.7 : fireInterval;
    this.rangedRecoilTimer = 0.18;
    this.weaponHeat = Math.min(100, this.weaponHeat + heatCost);
    if (this.weaponHeat >= 100) {
      this.weaponOverheated = true;
    }
    const fwd = this.getForwardDirection();
    this.facingYaw = Math.atan2(fwd.x, fwd.z);
    return true;
  }

  public takeDamage(amount: number, infectionGain: number, path: EvolutionPath): DamageOutcome {
    if (this.downed || this.invulnTimer > 0) return 'immune';

    if (this.blocking && this.parryWindowTimer > 0) {
      this.parryWindowTimer = 0;
      this.parryFlashTimer = 0.28;
      this.counterWindowTimer = 1.4;
      this.combatStanceTimer = 4.5;
      this.invulnTimer = 0.45;
      this.energy = Math.min(100, this.energy + 22);
      this.stamina = Math.min(100, this.stamina + 15);
      return 'parried';
    }

    if (this.blocking && this.stamina >= 6) {
      const reduced = amount * 0.22;
      this.stamina = Math.max(0, this.stamina - Math.max(10, amount * 0.65));
      // A raised guard is not immortality: enough blocked damage still kills.
      this.hp = Math.max(0, this.hp - reduced);
      this.invulnTimer = 0.22;
      if (this.stamina <= 2) this.blocking = false;
      if (this.hp <= 0) {
        this.blocking = false;
        this.combatStanceTimer = 5.0;
        this.deathAnimTimer = 0.85;
        return 'hit';
      }
      return 'blocked';
    }

    let remaining = amount;
    if (this.getInfectionStage() >= 2 && this.activeMutations.has('chitin_plate')) {
      remaining *= 0.8;
    }

    if (this.shieldHp > 0 && this.shieldTimer > 0) {
      const absorbed = Math.min(this.shieldHp, remaining);
      this.shieldHp -= absorbed;
      remaining -= absorbed;
      if (this.shieldHp <= 0) this.shieldTimer = 0;
      if (remaining <= 0) return 'shielded';
    } else if (infectionGain > 0 && this.immunityTimer <= 0) {
      const resist = path === 'human' ? 0.65 : 1.0;
      this.infection = Math.min(100, this.infection + infectionGain * resist);
    }

    this.hp = Math.max(0, this.hp - remaining);
    this.invulnTimer = 0.32;
    this.hitFlinchTimer = 0.22;
    this.combatStanceTimer = 5.0;
    if (this.hp <= 0) {
      this.deathAnimTimer = 0.85;
    }
    return 'hit';
  }

  public triggerInteractAnimation(): void {
    this.interactAnimTimer = 0.42;
  }

  public triggerAbilityChannel(duration = 0.85): void {
    this.abilityChannelTimer = Math.max(this.abilityChannelTimer, duration);
    this.combatStanceTimer = 4.0;
  }

  public triggerRecovery(): void {
    this.recoveryTimer = 0.55;
    this.deathAnimTimer = 0;
  }

  public applySymbioteImpulse(dirAngle: number, speed = 13): void {
    this.vel.x += Math.sin(dirAngle) * speed;
    this.vel.z += Math.cos(dirAngle) * speed;
    this.facingYaw = dirAngle;
  }

  public triggerPrimaryAttack(): boolean {
    if (this.downed || this.attackCooldown > 0 || this.finisherTimer > 0) return false;
    this.blocking = false;
    this.combatStanceTimer = 4.5;
    const isStage4 = this.getInfectionStage() === 4;
    const isCounter = this.counterWindowTimer > 0;
    this.comboStep = isCounter ? 2 : (this.comboStep + 1) % 3;
    this.attackTimer = isCounter ? 0.28 : isStage4 ? 0.26 : 0.24;
    this.attackCooldown =
      isCounter ? 0.22 : this.surgeTimer > 0 || this.frenzyTimer > 0 ? 0.2 : isStage4 ? 0.25 : 0.28;

    const fwd = this.getForwardDirection();
    this.facingYaw = Math.atan2(fwd.x, fwd.z);
    const lunge = isCounter ? 10.5 : isStage4 ? 7.8 : 4.8;
    this.vel.x += fwd.x * lunge;
    this.vel.z += fwd.z * lunge;

    if (isStage4) {
      this.clawSlashMesh.visible = true;
      this.slashMesh.visible = false;
    } else {
      this.slashMesh.visible = true;
      this.clawSlashMesh.visible = false;
      const stage = this.getInfectionStage();
      (this.slashMesh.material as THREE.MeshBasicMaterial).color.setHex(
        isCounter
          ? 0xffd24c
          : stage >= 3
            ? 0xd6365c
            : this.surgeTimer > 0
              ? 0xff9a44
              : this.comboStep === 2
                ? 0xd6eefc
                : 0x8ccbe6
      );
    }
    return true;
  }

  public triggerHeavyAttack(): boolean {
    if (this.downed || this.attackCooldown > 0 || this.finisherTimer > 0 || this.stamina < 18) return false;
    this.blocking = false;
    this.stamina = Math.max(0, this.stamina - 18);
    this.combatStanceTimer = 5.0;
    this.heavyAttackTimer = 0.42;
    this.attackTimer = 0.38;
    this.attackCooldown = 0.52;
    this.comboStep = 2;
    const fwd = this.getForwardDirection();
    this.facingYaw = Math.atan2(fwd.x, fwd.z);
    this.vel.x += fwd.x * 8.2;
    this.vel.z += fwd.z * 8.2;
    const isConverted = this.getInfectionStage() === 4;
    if (isConverted) {
      this.clawSlashMesh.visible = true;
      this.slashMesh.visible = false;
    } else {
      this.slashMesh.visible = true;
      this.clawSlashMesh.visible = false;
      (this.slashMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffb44c);
    }
    return true;
  }

  public triggerFinisher(targetPos: THREE.Vector3): boolean {
    if (this.downed || this.finisherTimer > 0) return false;
    this.blocking = false;
    this.finisherTimer = 0.46;
    this.attackTimer = 0.42;
    this.attackCooldown = 0.52;
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);
    this.combatStanceTimer = 5.5;
    const toTarget = new THREE.Vector3(targetPos.x - this.pos.x, 0, targetPos.z - this.pos.z);
    const d = toTarget.length();
    if (d > 0.05) {
      toTarget.divideScalar(d);
      this.facingYaw = Math.atan2(toTarget.x, toTarget.z);
      const stepDist = Math.max(0, d - 1.55);
      this.pos.x += toTarget.x * stepDist;
      this.pos.z += toTarget.z * stepDist;
    }
    this.vel.set(0, 0, 0);
    this.slashMesh.visible = true;
    (this.slashMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffd24c);
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    input: { moveX: number; moveZ: number; sprint: boolean; jump: boolean; descend?: boolean },
    path: EvolutionPath,
    obstacles: ObstacleCylinder[],
    architectBlocks: ArchitectBlock[],
    bounds: { type: 'circle'; radius: number } | { type: 'box'; half: number },
    onFootstep: (sprinting: boolean) => void,
    onJump: () => void,
    gravityScale = 1.0,
    boxObstacles: ObstacleBox[] = [],
    getGroundY?: (x: number, z: number) => number,
    onLand?: (impactSpeed: number) => void
  ): void {
    // Timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.phaseTimer > 0) this.phaseTimer = Math.max(0, this.phaseTimer - dt);
    if (this.lowGravTimer > 0) this.lowGravTimer = Math.max(0, this.lowGravTimer - dt);
    if (this.immunityTimer > 0) this.immunityTimer = Math.max(0, this.immunityTimer - dt);
    if (this.frenzyTimer > 0) this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.climbCooldown > 0) this.climbCooldown = Math.max(0, this.climbCooldown - dt);
    if (this.parryWindowTimer > 0) this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    if (this.parryFlashTimer > 0) this.parryFlashTimer = Math.max(0, this.parryFlashTimer - dt);
    if (this.rangedCooldown > 0) this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);
    if (this.rangedRecoilTimer > 0) this.rangedRecoilTimer = Math.max(0, this.rangedRecoilTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.heavyAttackTimer > 0) this.heavyAttackTimer = Math.max(0, this.heavyAttackTimer - dt);
    if (this.counterWindowTimer > 0) this.counterWindowTimer = Math.max(0, this.counterWindowTimer - dt);
    if (this.finisherTimer > 0) this.finisherTimer = Math.max(0, this.finisherTimer - dt);
    if (this.hitFlinchTimer > 0) this.hitFlinchTimer = Math.max(0, this.hitFlinchTimer - dt);
    if (this.interactAnimTimer > 0) this.interactAnimTimer = Math.max(0, this.interactAnimTimer - dt);
    if (this.combatStanceTimer > 0) this.combatStanceTimer = Math.max(0, this.combatStanceTimer - dt);
    if (this.abilityChannelTimer > 0) this.abilityChannelTimer = Math.max(0, this.abilityChannelTimer - dt);
    if (this.recoveryTimer > 0) this.recoveryTimer = Math.max(0, this.recoveryTimer - dt);
    if (this.deathAnimTimer > 0) this.deathAnimTimer = Math.max(0, this.deathAnimTimer - dt);
    if (this.landingCompression > 0) {
      this.landingCompression = Math.max(0, this.landingCompression - dt * 4.2);
    }

    // Gauntlet Fracture emitter stays subtle matte dark steel until an ability or surge is active!
    const wantGlow = this.surgeTimer > 0 ? 1.35 : this.abilityChannelTimer > 0 ? 1.15 : 0.06;
    this.rig.gauntletEmitterMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.rig.gauntletEmitterMat.emissiveIntensity,
      wantGlow,
      1 - Math.exp(-8 * dt)
    );

    // Move rifle between holstered back sling and right firing hand smoothly
    const holdingRifle = this.rangedRecoilTimer > 0 || this.rangedCooldown > 0.02;
    if (holdingRifle && this.carbineMesh.parent !== this.rig.handR) {
      this.rig.handR.add(this.carbineMesh);
      this.carbineMesh.position.set(0.02, -0.05, 0.2);
      this.carbineMesh.rotation.set(Math.PI * 0.48, 0, 0);
    } else if (!holdingRifle && this.carbineMesh.parent !== this.rig.backMount) {
      this.rig.backMount.add(this.carbineMesh);
      this.carbineMesh.position.set(0.04, 0.02, -0.07);
      this.carbineMesh.rotation.set(0.35, 0, 0.65);
    }

    // Weapon heat dissipation
    if (this.weaponHeat > 0) {
      const coolRate = this.weaponOverheated ? 26 : 34;
      this.weaponHeat = Math.max(0, this.weaponHeat - coolRate * dt);
      if (this.weaponOverheated && this.weaponHeat <= 15) {
        this.weaponOverheated = false;
      }
    }

    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const rotZ = this.facingYaw + Math.PI * 0.5 + (0.24 - this.attackTimer) * 8.2;
      this.slashMesh.rotation.z = rotZ;
      this.clawSlashMesh.rotation.z = -rotZ;
      if (this.attackTimer <= 0) {
        this.slashMesh.visible = false;
        this.clawSlashMesh.visible = false;
      }
    }
    if (this.energyBlade) {
      this.energyBlade.visible = this.attackTimer > 0 || this.surgeTimer > 0;
    }

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.shieldHp = 0;
    }
    this.shieldMesh.visible = this.shieldTimer > 0 && this.shieldHp > 0;
    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
    }

    this.guardMesh.visible = this.blocking || this.parryFlashTimer > 0;
    if (this.guardMesh.visible) {
      const gm = this.guardMesh.material as THREE.MeshStandardMaterial;
      if (this.parryFlashTimer > 0 || this.parryWindowTimer > 0) {
        gm.color.setHex(0xffd24c);
        gm.emissive.setHex(0xffd24c);
        gm.opacity = 0.68;
      } else {
        gm.color.setHex(0x52f7ff);
        gm.emissive.setHex(0x2de2ff);
        gm.opacity = 0.4;
      }
    }

    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    }

    const stage = this.getInfectionStage();
    const isConverted = stage === 4;
    if (isConverted !== this.lastConvertedVisual) {
      this.lastConvertedVisual = isConverted;
      this.applyPathStats(path);
      this.applySuitColor(this.currentSuitColor);
    }

    this.carbineMesh.visible = !isConverted;
    this.symStage1Group.visible = stage >= 1;
    if (stage >= 1) this.symStage1Group.rotation.y += dt * (1.5 + stage * 0.8);
    this.symStage2Spikes.visible = stage >= 2;
    if (stage >= 2) {
      const pulse = 1 + Math.sin(elapsed * 7) * 0.1 + (stage - 2) * 0.18;
      this.symStage2Spikes.scale.set(pulse, pulse, pulse);
    }
    this.symStage4CreatureRig.visible = isConverted;
    this.symAuraMesh.visible = isConverted;
    if (isConverted) {
      this.symAuraMesh.rotation.y -= dt * 2.5;
      this.symAuraMesh.rotation.x += dt * 1.5;
    }

    const anchorMult = this.activeMutations.has('mental_anchor') ? 0.35 : 1.0;
    // Late-stage Symbiote corruption is lethal: HP may reach zero and kill the host.
    if (stage === 3) {
      this.hp = Math.max(0, this.hp - (path === 'symbiote' ? 0.45 : 1.15) * anchorMult * dt);
    } else if (stage === 4) {
      this.hp = Math.max(0, this.hp - (path === 'symbiote' ? 0.95 : 2.2) * anchorMult * dt);
    }
    if (this.hp <= 0 && this.deathAnimTimer <= 0) {
      this.deathAnimTimer = 0.85;
    }

    if (this.downed) {
      this.downedTimer += dt;
      this.vel.set(0, 0, 0);
      this.model.rotation.x = 1.2;
      this.syncTransform();
      return;
    }

    const stage1Regen = stage >= 1 ? 1.08 : 1.0;
    const energyRegen =
      (path === 'fractured' ? 11.5 : 8.5) *
      (this.surgeTimer > 0 ? 2.4 : 1.0) *
      stage1Regen *
      this.skillBonuses.energyRegenMult;
    if (!this.flying) {
      this.energy = Math.min(100, this.energy + energyRegen * dt);
    }

    if (this.ziplining) {
      this.zipProgress += dt / this.zipDuration;
      this.gliding = false;
      this.flying = false;
      this.gliderWings.visible = false;
      this.thrusterPlumes.visible = false;
      if (this.zipProgress >= 1) {
        this.ziplining = false;
        this.pos.copy(this.zipEnd);
        this.vel.set(Math.sin(this.facingYaw) * 8, 2.5, Math.cos(this.facingYaw) * 8);
      } else {
        this.pos.lerpVectors(this.zipStart, this.zipEnd, this.zipProgress);
        this.vel.set(0, 0, 0);
      }
      this.syncTransform();
      return;
    }

    const armorDef = ARMOR_TIERS.find((a) => a.id === this.armorTier) ?? ARMOR_TIERS[0];
    const isMoving = Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05;
    const canSprint = !this.blocking && input.sprint && isMoving && this.stamina > 4;
    this.isSprinting = canSprint;
    if (canSprint && !this.flying) {
      this.stamina = Math.max(0, this.stamina - 20 * dt);
    } else if (!this.blocking && this.dodgeTimer <= 0) {
      const stamRegen =
        (this.surgeTimer > 0 ? 38 : 22) *
        (1 + armorDef.staminaRegenBonus) *
        this.skillBonuses.staminaRegenMult;
      this.stamina = Math.min(100, this.stamina + stamRegen * dt);
    }

    // Iron Man-inspired Powered FRACTURE Thruster Flight!
    if (this.flying) {
      const boost = input.sprint && isMoving;
      const fuelCost = (boost ? 12.5 : 6.8) * this.skillBonuses.flightFuelMult;
      this.energy = Math.max(0, this.energy - fuelCost * dt);
      if (this.energy <= 1) {
        this.flying = false;
        this.thrusterPlumes.visible = false;
      } else {
        this.grounded = false;
        this.gliding = false;
        this.gliderWings.visible = true;
        this.thrusterPlumes.visible = true;
        const pulse = (boost ? 1.45 : 0.92) + Math.sin(elapsed * 28) * 0.16;
        this.thrusterPlumes.scale.set(1, pulse, 1);

        _fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
        _moveDir.set(0, 0, 0).addScaledVector(_fwd, -input.moveZ).addScaledVector(_right, input.moveX);

        const flightSpd = (boost ? 28.5 : 17.5) * this.skillBonuses.flightSpeedMult;
        if (_moveDir.lengthSq() > 0.001) {
          _moveDir.normalize();
          this.vel.x = THREE.MathUtils.lerp(this.vel.x, _moveDir.x * flightSpd, 1 - Math.exp(-7 * dt));
          this.vel.z = THREE.MathUtils.lerp(this.vel.z, _moveDir.z * flightSpd, 1 - Math.exp(-7 * dt));
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * (1 - Math.exp(-10 * dt));
        } else {
          this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, 1 - Math.exp(-5 * dt));
          this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, 1 - Math.exp(-5 * dt));
        }

        const wantVy = input.jump ? 11.5 : input.descend ? -10.5 : Math.sin(elapsed * 2.5) * 0.35;
        this.vel.y = THREE.MathUtils.lerp(this.vel.y, wantVy, 1 - Math.exp(-6.5 * dt));
        this.model.rotation.x = THREE.MathUtils.lerp(this.model.rotation.x, boost ? 0.42 : isMoving ? 0.18 : 0.02, 1 - Math.exp(-8 * dt));

        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        this.pos.z += this.vel.z * dt;
        const groundY = getGroundY ? getGroundY(this.pos.x, this.pos.z) : 0;
        this.pos.y = THREE.MathUtils.clamp(this.pos.y, groundY + 0.5, groundY + 48);
        if (bounds.type === 'circle') {
          const r = Math.hypot(this.pos.x, this.pos.z);
          if (r > bounds.radius) {
            this.pos.x = (this.pos.x / r) * bounds.radius;
            this.pos.z = (this.pos.z / r) * bounds.radius;
          }
        } else {
          this.pos.x = THREE.MathUtils.clamp(this.pos.x, -bounds.half, bounds.half);
          this.pos.z = THREE.MathUtils.clamp(this.pos.z, -bounds.half, bounds.half);
        }
        this.shadowMesh.position.y = Math.max(0.03, groundY - this.pos.y + 0.03);
        this.syncTransform();
        return;
      }
    } else {
      this.thrusterPlumes.visible = false;
    }

    // Dodge Roll active burst movement
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const rollSpeed = isConverted ? 20.5 : 17.2;
      this.vel.x = this.dodgeDir.x * rollSpeed;
      this.vel.z = this.dodgeDir.z * rollSpeed;
      this.model.rotation.x = ((0.34 - this.dodgeTimer) / 0.34) * Math.PI * 2;
    } else {
      this.model.rotation.x = isConverted ? 0.16 : 0;
      _fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      _moveDir.set(0, 0, 0).addScaledVector(_fwd, -input.moveZ).addScaledVector(_right, input.moveX);

      let baseSpeed = this.blocking ? 4.2 : canSprint ? 12.8 : 7.6;
      if (this.surgeTimer > 0) baseSpeed *= 1.3;
      if (this.frenzyTimer > 0) baseSpeed *= 1.22;
      if (stage === 2) baseSpeed *= 1.1;
      else if (stage === 3) baseSpeed *= 1.22;
      else if (stage === 4) baseSpeed *= 1.38;

      if (_moveDir.lengthSq() > 0.001) {
        _moveDir.normalize();
        const accel = 1 - Math.exp(-11.5 * dt);
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, _moveDir.x * baseSpeed, accel);
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, _moveDir.z * baseSpeed, accel);

        if (!this.blocking && this.rangedRecoilTimer <= 0) {
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * (1 - Math.exp(-12.5 * dt));
        }

        if (this.grounded) {
          const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
          this.walkCycle += dt * horizSpeed * (isConverted ? 1.25 : 1.08);
          this.headBobPhase += dt * horizSpeed * 1.08;
          const stepSign = Math.sin(this.walkCycle) >= 0 ? 1 : -1;
          if (stepSign !== this.lastStepSign && horizSpeed > 1.8) {
            this.lastStepSign = stepSign;
            onFootstep(canSprint || isConverted);
          }
        }
      } else {
        const decel = 1 - Math.exp(-10.5 * dt);
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, decel);
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, decel);
      }

      if (this.blocking || this.rangedRecoilTimer > 0) {
        const targetYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
        let diff = targetYaw - this.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.facingYaw += diff * (1 - Math.exp(-18 * dt));
      }
    }

    // Compute smooth turning bank angle
    let yawDelta = this.facingYaw - this.lastFacingYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.lastFacingYaw = this.facingYaw;
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const targetBank = THREE.MathUtils.clamp(-yawDelta * 2.4 * Math.min(1, horizSpeed / 7), -0.22, 0.22);
    this.turnBankAngle = THREE.MathUtils.lerp(this.turnBankAngle, targetBank, 1 - Math.exp(-10 * dt));

    // Coyote time & jump buffering
    if (this.grounded) {
      this.coyoteTimer = 0.12;
      this.climbing = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (input.jump) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      const jumpBoost =
        (isConverted ? 13.6 : stage >= 2 ? 11.6 : 10.8) * (this.lowGravTimer > 0 ? 1.28 : 1.0);
      this.vel.y = jumpBoost;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.squashX = 0.91;
      this.squashY = 1.1;
      onJump();
    }

    // Gravity & Fracture Glider (Hold Jump while descending airborne to glide across valleys!)
    const wantsGlide = !this.grounded && input.jump && this.vel.y < -0.6 && this.stamina > 3 && gravityScale > 0;
    this.gliding = wantsGlide;
    this.gliderWings.visible = wantsGlide;
    if (wantsGlide) {
      this.stamina = Math.max(0, this.stamina - 6.5 * dt);
      this.vel.y = THREE.MathUtils.lerp(this.vel.y, -2.5, Math.min(1, dt * 8));
      const fwdG = this.getForwardDirection();
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, fwdG.x * 13.5, Math.min(1, dt * 3.5));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, fwdG.z * 13.5, Math.min(1, dt * 3.5));
    } else {
      const effGrav = 26 * gravityScale * (this.lowGravTimer > 0 ? 0.52 : 1.0);
      this.vel.y -= effGrav * dt;
      if (gravityScale < 0 && this.pos.y > 14) {
        this.vel.y = Math.min(this.vel.y, 0.5);
      }
    }

    // Integrate position
    const wasGrounded = this.grounded;
    const prevVelY = this.vel.y;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // Terrain elevation + Flat Platforms & Sloped Ramps!
    const terrainY = getGroundY ? getGroundY(this.pos.x, this.pos.z) : 0;
    let supportY = terrainY;
    for (const blk of architectBlocks) {
      const withinXZ =
        this.pos.x >= blk.minX - 0.42 &&
        this.pos.x <= blk.maxX + 0.42 &&
        this.pos.z >= blk.minZ - 0.42 &&
        this.pos.z <= blk.maxZ + 0.42;
      if (!withinXZ) continue;
      const surfaceY = sampleBlockSurfaceY(blk, this.pos.x, this.pos.z);
      const isRamp = Boolean(blk.slopeAxis);
      const stepTolerance = isRamp ? 1.15 : 0.85;
      if (this.pos.y >= surfaceY - stepTolerance && this.vel.y <= 1.2) {
        supportY = Math.max(supportY, surfaceY);
      } else if (
        !isRamp &&
        !this.grounded &&
        this.climbCooldown <= 0 &&
        this.pos.y >= surfaceY - 2.3 &&
        this.pos.y < surfaceY - 0.4 &&
        (input.jump || input.moveZ < -0.1)
      ) {
        this.vel.y = 10.8;
        this.climbing = true;
        this.climbCooldown = 0.45;
        this.squashX = 0.92;
        this.squashY = 1.1;
        onJump();
      }
    }

    // Snap cleanly down onto slopes while walking downhill
    const downhillSnap = wasGrounded && this.vel.y <= 0 && this.pos.y - supportY < 0.55 && this.pos.y > supportY;
    if ((this.pos.y <= supportY || downhillSnap) && gravityScale >= 0) {
      if (!wasGrounded && prevVelY < -4.5) {
        const impact = Math.min(1, Math.abs(prevVelY) / 18);
        this.landingCompression = Math.max(this.landingCompression, impact);
        this.squashX = 1 + impact * 0.12;
        this.squashY = 1 - impact * 0.14;
        onLand?.(Math.abs(prevVelY));
      }
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else if (this.pos.y < terrainY) {
      this.pos.y = terrainY;
      this.vel.y = Math.max(0, this.vel.y);
    } else {
      this.grounded = false;
    }

    // Keep contact shadow grounded right below the player
    this.shadowMesh.position.y = Math.max(0.03, supportY - this.pos.y + 0.03);

    const sDamp = 1 - Math.exp(-14 * dt);
    this.squashX = THREE.MathUtils.lerp(this.squashX, 1, sDamp);
    this.squashY = THREE.MathUtils.lerp(this.squashY, 1, sDamp);

    // Cylindrical & Architectural Box Obstacle Collisions + Wall-Climb Vault
    if (this.phaseTimer <= 0) {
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

          if (!this.grounded && this.jumpBufferTimer > 0 && this.climbCooldown <= 0 && this.stamina >= 12) {
            this.stamina = Math.max(0, this.stamina - 12);
            this.vel.y = 11.4;
            this.vel.x += nx * 4.5;
            this.vel.z += nz * 4.5;
            this.climbing = true;
            this.climbCooldown = 0.42;
            this.jumpBufferTimer = 0;
            onJump();
          }
        }
      }

      // Axis-aligned architectural walls / bunkers / stalls
      for (const box of boxObstacles) {
        const minY = box.minY ?? -20;
        if (this.pos.y + 1.7 < minY || this.pos.y > box.maxY - 0.15) continue;
        const clampedX = THREE.MathUtils.clamp(this.pos.x, box.minX, box.maxX);
        const clampedZ = THREE.MathUtils.clamp(this.pos.z, box.minZ, box.maxZ);
        const dx = this.pos.x - clampedX;
        const dz = this.pos.z - clampedZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < playerRad * playerRad) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            this.pos.x = clampedX + (dx / dist) * playerRad;
            this.pos.z = clampedZ + (dz / dist) * playerRad;
          } else {
            // Inside box fallback: push out along nearest edge
            const dLeft = Math.abs(this.pos.x - box.minX);
            const dRight = Math.abs(box.maxX - this.pos.x);
            const dTop = Math.abs(this.pos.z - box.minZ);
            const dBot = Math.abs(box.maxZ - this.pos.z);
            const m = Math.min(dLeft, dRight, dTop, dBot);
            if (m === dLeft) this.pos.x = box.minX - playerRad;
            else if (m === dRight) this.pos.x = box.maxX + playerRad;
            else if (m === dTop) this.pos.z = box.minZ - playerRad;
            else this.pos.z = box.maxZ + playerRad;
          }
        }
      }
    }

    // Arena bounds
    if (bounds.type === 'circle') {
      const r = Math.hypot(this.pos.x, this.pos.z);
      if (r > bounds.radius) {
        this.pos.x = (this.pos.x / r) * bounds.radius;
        this.pos.z = (this.pos.z / r) * bounds.radius;
      }
    } else {
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, -bounds.half, bounds.half);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -bounds.half, bounds.half);
    }

    // Record Time Echo history
    this.historyAccum += dt;
    if (this.historyAccum >= 0.1) {
      this.historyAccum = 0;
      this.history.push({ time: elapsed, pos: this.pos.clone(), hp: this.hp });
      if (this.history.length > 42) this.history.shift();
    }

    // =========================================================================
    // FULL MULTI-JOINT PROCEDURAL BIOMECHANICAL ANIMATION (RDR2 / GOW / TLOU2 feel)
    // =========================================================================
    const speedRatio = Math.min(1, horizSpeed / 9.5);
    const breath = Math.sin(elapsed * 2.0);
    const inCombatStance = this.combatStanceTimer > 0 && speedRatio < 0.25;
    const targetSprintLean = this.grounded ? (canSprint ? 0.24 : speedRatio * 0.09) : 0.06;
    this.sprintLean = THREE.MathUtils.lerp(this.sprintLean, targetSprintLean, 1 - Math.exp(-10 * dt));

    const swing = Math.sin(this.walkCycle) * (isConverted ? 0.85 : canSprint ? 0.78 : 0.52) * speedRatio;
    const kneeBendL = Math.max(0, -Math.cos(this.walkCycle)) * 0.65 * speedRatio;
    const kneeBendR = Math.max(0, Math.cos(this.walkCycle)) * 0.65 * speedRatio;
    const crouchOffset =
      this.landingCompression * 0.22 +
      (inCombatStance ? 0.06 : 0) +
      (this.recoveryTimer > 0 ? (this.recoveryTimer / 0.55) * 0.32 : 0);

    // Death collapse pose override
    if (this.hp <= 0) {
      const fall = 1 - Math.min(1, this.deathAnimTimer / 0.85);
      if (this.pelvis) this.pelvis.position.y = THREE.MathUtils.lerp(this.basePelvisY, 0.22, fall);
      if (this.torso) this.torso.rotation.x = fall * 1.25;
      if (this.legL) this.legL.rotation.x = -fall * 0.7;
      if (this.legR) this.legR.rotation.x = -fall * 0.5;
      if (this.armL) this.armL.rotation.x = -fall * 0.9;
      if (this.armR) this.armR.rotation.x = -fall * 0.8;
      this.syncTransform();
      return;
    }

    if (!this.grounded && this.dodgeTimer <= 0) {
      const rise = THREE.MathUtils.clamp(this.vel.y / 12, -1, 1);
      if (this.legL) this.legL.rotation.x = -0.35 - rise * 0.25;
      if (this.legR) this.legR.rotation.x = 0.25 - rise * 0.15;
      if (this.legLShin) this.legLShin.rotation.x = 0.55;
      if (this.legRShin) this.legRShin.rotation.x = 0.35;
    } else if (inCombatStance) {
      if (this.legL) this.legL.rotation.x = -0.22;
      if (this.legR) this.legR.rotation.x = 0.24;
      if (this.legLShin) this.legLShin.rotation.x = 0.28;
      if (this.legRShin) this.legRShin.rotation.x = 0.34;
    } else {
      if (this.legL) this.legL.rotation.x = swing - crouchOffset * 1.2;
      if (this.legR) this.legR.rotation.x = -swing - crouchOffset * 1.2;
      if (this.legLShin) this.legLShin.rotation.x = kneeBendL + crouchOffset * 1.8;
      if (this.legRShin) this.legRShin.rotation.x = kneeBendR + crouchOffset * 1.8;
    }

    if (this.pelvis) {
      const idleShift = speedRatio < 0.05 ? Math.sin(elapsed * 0.95) * 0.025 : 0;
      this.pelvis.position.x = idleShift;
      this.pelvis.position.y =
        this.basePelvisY - crouchOffset + Math.abs(Math.sin(this.walkCycle)) * 0.042 * speedRatio;
      this.pelvis.rotation.y = inCombatStance ? -0.24 : Math.sin(this.walkCycle) * 0.08 * speedRatio;
    }

    if (this.torso) {
      const flinchX = this.hitFlinchTimer > 0 ? -(this.hitFlinchTimer / 0.22) * 0.38 : 0;
      const combatTwist =
        this.finisherTimer > 0
          ? Math.sin((1 - this.finisherTimer / 0.46) * Math.PI) * 0.72
          : this.heavyAttackTimer > 0
            ? (0.5 - this.heavyAttackTimer / 0.42) * 1.25
            : this.attackTimer > 0
              ? (this.comboStep === 1 ? -0.48 : 0.48) * (this.attackTimer / 0.24)
              : inCombatStance
                ? 0.22
                : -Math.sin(this.walkCycle) * 0.09 * speedRatio;
      this.torso.position.y =
        this.baseTorsoY - crouchOffset * 0.25 + breath * 0.008 * (1 - speedRatio * 0.5);
      this.torso.rotation.x = this.sprintLean + crouchOffset * 0.45 + flinchX;
      this.torso.rotation.y = combatTwist;
      this.torso.rotation.z = this.turnBankAngle * 0.55;
    }

    // Subtle Head Look-Tracking toward Camera Aim Direction
    if (this.head) {
      const camLookYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      let headDiff = camLookYaw - this.facingYaw;
      while (headDiff > Math.PI) headDiff -= Math.PI * 2;
      while (headDiff < -Math.PI) headDiff += Math.PI * 2;
      const idleGlance = speedRatio < 0.05 ? Math.sin(elapsed * 0.72) * 0.09 : 0;
      this.head.rotation.y = THREE.MathUtils.clamp(headDiff * 0.55 + idleGlance, -0.58, 0.58);
      this.head.rotation.x = THREE.MathUtils.clamp(-this.camPitch * 0.32 + breath * 0.015, -0.28, 0.28);
    }

    // Arms & Forearms with natural elbow curl, weapon aim, block, heavy cleave, finisher & interact reach
    if (this.armL) {
      if (this.blocking) {
        this.armL.rotation.x = -1.25;
        this.armL.rotation.z = -0.32;
      } else if (this.finisherTimer > 0) {
        const t = 1 - this.finisherTimer / 0.46;
        this.armL.rotation.x = -2.2 + t * 2.8;
        this.armL.rotation.z = -0.18;
      } else if (isConverted && this.attackTimer > 0) {
        const t = 1 - this.attackTimer / 0.26;
        this.armL.rotation.x = -2.0 + t * 3.1;
        this.armL.rotation.z = -0.25;
      } else if (inCombatStance) {
        this.armL.rotation.x = -0.68 + breath * 0.04;
        this.armL.rotation.z = -0.14;
      } else {
        this.armL.rotation.x = isConverted ? -0.52 - swing * 0.9 : -swing * 0.72 - 0.06;
        this.armL.rotation.z = -0.08 - breath * 0.015;
      }
    }
    if (this.armLForearm) {
      this.armLForearm.rotation.x = this.blocking ? -0.78 : inCombatStance ? -0.95 : -0.24 - speedRatio * 0.34;
    }

    if (this.armR) {
      if (this.rangedRecoilTimer > 0) {
        this.armR.rotation.x = -1.48 - (this.rangedRecoilTimer / 0.18) * 0.24;
        this.armR.rotation.z = 0.05;
      } else if (this.blocking) {
        this.armR.rotation.x = -1.15;
        this.armR.rotation.z = 0.32;
      } else if (this.finisherTimer > 0) {
        const t = 1 - this.finisherTimer / 0.46;
        this.armR.rotation.x = t < 0.35 ? -2.65 : -2.65 + ((t - 0.35) / 0.65) * 3.85;
        this.armR.rotation.z = 0.18;
      } else if (this.heavyAttackTimer > 0) {
        const t = 1 - this.heavyAttackTimer / 0.42;
        this.armR.rotation.x = t < 0.38 ? -2.45 * (t / 0.38) : -2.45 + ((t - 0.38) / 0.62) * 3.55;
        this.armR.rotation.z = -0.45 + t * 1.1;
      } else if (this.attackTimer > 0) {
        const t = 1 - this.attackTimer / (isConverted ? 0.26 : 0.24);
        this.armR.rotation.x = -1.85 + t * 2.95;
        this.armR.rotation.z = this.comboStep === 1 ? 0.65 : -0.38;
      } else if (this.interactAnimTimer > 0) {
        const t = Math.sin((this.interactAnimTimer / 0.42) * Math.PI);
        this.armR.rotation.x = -1.15 * t;
        this.armR.rotation.z = 0.1 * t;
      } else if (inCombatStance) {
        this.armR.rotation.x = -0.58 - breath * 0.04;
        this.armR.rotation.z = 0.18;
      } else {
        this.armR.rotation.x = isConverted ? -0.52 + swing * 0.9 : swing * 0.72 - 0.06;
        this.armR.rotation.z = 0.08 + breath * 0.015;
      }
    }
    if (this.armRForearm) {
      this.armRForearm.rotation.x =
        this.rangedRecoilTimer > 0
          ? -0.08
          : this.attackTimer > 0
            ? -0.18
            : inCombatStance
              ? -0.82
              : -0.26 - speedRatio * 0.34;
    }

    this.syncTransform();
  }

  public syncTransform(): void {
    this.group.position.copy(this.pos);
    this.model.rotation.y = this.facingYaw;
    if (this.dodgeTimer <= 0 && !this.downed) {
      this.model.rotation.z = this.turnBankAngle;
    }
    const stageScale = this.getInfectionStage() >= 4 ? 1.24 : this.getInfectionStage() === 3 ? 1.06 : 1.0;
    this.model.scale.set(
      this.squashX * stageScale,
      this.squashY * stageScale,
      this.squashX * stageScale
    );
  }
}
