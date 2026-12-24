import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { SUIT_COLORS } from '../core/data.js';
import { computeInfectionStage } from '../core/rules.js';
import type {
  ArchitectBlock,
  EvolutionPath,
  InfectionStage,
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
  public phaseTimer = 0; // Intangible through obstacles
  public lowGravTimer = 0; // Gravity Shift personal low-G boost
  public immunityTimer = 0; // Cure Serum infection immunity
  public frenzyTimer = 0; // Symbiote Hive Roar frenzy
  public grounded = true;
  public downed = false;
  public downedTimer = 0;

  // Dodge Roll & Block/Parry state
  public dodgeTimer = 0;
  public dodgeCooldown = 0;
  private dodgeDir = new THREE.Vector3(0, 0, -1);
  public blocking = false;
  public parryWindowTimer = 0;
  public parryFlashTimer = 0;

  // Wall Climb / Mantle state
  public climbing = false;
  private climbCooldown = 0;

  // Ranged Weapon Heat & Recoil
  public weaponHeat = 0; // 0..100
  public weaponOverheated = false;
  public rangedCooldown = 0;
  private rangedRecoilTimer = 0;

  // Active Mutations
  public activeMutations = new Set<SymbioteMutationId>();

  // Feel timers (coyote time, jump buffer, squash/stretch)
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private squashX = 1;
  private squashY = 1;

  // Combat state
  public attackTimer = 0;
  public attackCooldown = 0;
  public comboStep = 0;
  private walkCycle = 0;
  private currentSuitColor: SuitColorId = 'vanguard_cyan';
  private lastConvertedVisual = false;

  // Time Echo history ring
  public history: HistorySample[] = [];
  private historyAccum = 0;

  // Articulated pivots
  private armL: THREE.Object3D | null;
  private armR: THREE.Object3D | null;
  private legL: THREE.Object3D | null;
  private legR: THREE.Object3D | null;
  private torso: THREE.Object3D | null;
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
    this.model = cloneModel(assets.models.player);
    this.group.add(this.model);

    // Clone materials per mesh so suit customization & symbiote morphing don't mutate shared GLB
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material = obj.material.clone();
      }
    });

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(1.45, 1.45);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(shadowGeo, assets.contactShadowMat);
    shadow.position.y = 0.03;
    this.group.add(shadow);

    this.armL = this.model.getObjectByName('ArmL') ?? null;
    this.armR = this.model.getObjectByName('ArmR') ?? null;
    this.legL = this.model.getObjectByName('LegL') ?? null;
    this.legR = this.model.getObjectByName('LegR') ?? null;
    this.torso = this.model.getObjectByName('Torso') ?? null;

    // Mounted Forearm Rift Carbine visual
    this.carbineMesh = new THREE.Group();
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x1a2634,
      metalness: 0.8,
      roughness: 0.25,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x2de2ff,
      emissive: 0x2de2ff,
      emissiveIntensity: 1.8,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.72), barrelMat);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.65), railMat);
    rail.position.y = 0.1;
    this.carbineMesh.add(body, rail);
    if (this.armR) {
      this.carbineMesh.position.set(0.06, -0.35, 0.34);
      this.armR.add(this.carbineMesh);
    } else {
      this.carbineMesh.position.set(0.38, 1.15, 0.42);
      this.model.add(this.carbineMesh);
    }

    // Energy Shield sphere VFX
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x32f59b,
      emissive: 0x2de2ff,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), shieldMat);
    this.shieldMesh.position.y = 1.05;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    // Block / Perfect Parry Kinetic Front Barrier
    const guardMat = new THREE.MeshStandardMaterial({
      color: 0x52f7ff,
      emissive: 0x2de2ff,
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.guardMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 6), guardMat);
    this.guardMesh.rotation.x = Math.PI / 2;
    this.guardMesh.position.set(0, 1.15, 0.95);
    this.guardMesh.visible = false;
    this.model.add(this.guardMesh);

    // Symbiote Stage 1-2: Orbiting bio-spores
    this.symStage1Group = new THREE.Group();
    const sporeMat = new THREE.MeshBasicMaterial({ color: 0xd04cff });
    const sporeGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(sporeGeo, sporeMat);
      const a = (i / 6) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.76, 1.0 + (i % 2) * 0.35, Math.sin(a) * 0.76);
      this.symStage1Group.add(sp);
    }
    this.symStage1Group.visible = false;
    this.group.add(this.symStage1Group);

    // Symbiote Stage 2-4: Dorsal tendrils / crimson bio-spikes on back
    this.symStage2Spikes = new THREE.Group();
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0x220410,
      emissive: 0xff1e56,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const spikeGeo = new THREE.ConeGeometry(0.15, 1.05, 5);
    const offsets = [
      { x: -0.34, y: 1.42, z: -0.28, rz: 0.55, rx: -0.45 },
      { x: 0.34, y: 1.42, z: -0.28, rz: -0.55, rx: -0.45 },
      { x: -0.26, y: 1.1, z: -0.32, rz: 0.72, rx: -0.6 },
      { x: 0.26, y: 1.1, z: -0.32, rz: -0.72, rx: -0.6 },
    ];
    for (const o of offsets) {
      const m = new THREE.Mesh(spikeGeo, spikeMat);
      m.position.set(o.x, o.y, o.z);
      m.rotation.set(o.rx, 0, o.rz);
      this.symStage2Spikes.add(m);
    }
    this.symStage2Spikes.visible = false;
    this.model.add(this.symStage2Spikes);

    // Symbiote Stage 4 FULL CONVERSION Creature Appendages (claws, carapace shoulders, horned predator crown)
    this.symStage4CreatureRig = new THREE.Group();
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: 0x16030a,
      emissive: 0xb80e3c,
      emissiveIntensity: 1.1,
      roughness: 0.22,
      metalness: 0.45,
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0xff2e5b,
      emissive: 0xff1e56,
      emissiveIntensity: 2.3,
      roughness: 0.15,
    });
    // Horned crown & glowing predatory eyes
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
    // Broadened bio-carapace pauldrons
    const shGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const shL = new THREE.Mesh(shGeo, carapaceMat);
    shL.position.set(-0.52, 1.48, 0.05);
    const shR = new THREE.Mesh(shGeo, carapaceMat);
    shR.position.set(0.52, 1.48, 0.05);
    // Elongated predatory claws on hands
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

    // Symbiote Stage 4 Full Conversion Aura
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff1e56,
      transparent: true,
      opacity: 0.3,
      wireframe: true,
      depthWrite: false,
    });
    this.symAuraMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 1), auraMat);
    this.symAuraMesh.position.y = 1.1;
    this.symAuraMesh.visible = false;
    this.group.add(this.symAuraMesh);

    // Primary attack arc slash visual
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0x2de2ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slashMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.65, 22, 1, -Math.PI * 0.52, Math.PI * 1.04),
      slashMat
    );
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 1.12, 0);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);

    // Stage 4 double claw-X slash visual
    const clawSlashMat = new THREE.MeshBasicMaterial({
      color: 0xff1e56,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.clawSlashMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 3.1, 18, 1, -Math.PI * 0.6, Math.PI * 1.2),
      clawSlashMat
    );
    this.clawSlashMesh.rotation.x = -Math.PI / 2.4;
    this.clawSlashMesh.position.set(0, 1.22, 0);
    this.clawSlashMesh.visible = false;
    this.group.add(this.clawSlashMesh);
  }

  public applySuitColor(suitId: SuitColorId): void {
    this.currentSuitColor = suitId;
    const isConverted = this.getInfectionStage() === 4;
    const pal = isConverted
      ? { primary: 0x16040a, emissive: 0xff1e56 }
      : (SUIT_COLORS[suitId] ?? SUIT_COLORS.vanguard_cyan);

    this.model.traverse((obj) => {
      if (obj === this.guardMesh || this.symStage2Spikes.children.includes(obj) || this.symStage4CreatureRig.children.includes(obj)) {
        return;
      }
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        const em = obj.material.emissive;
        const hasGlow = (em.r + em.g + em.b) * obj.material.emissiveIntensity > 0.15;
        if (hasGlow) {
          obj.material.emissive.setHex(pal.emissive);
          obj.material.color.setHex(pal.emissive);
        } else {
          obj.material.color.setHex(pal.primary);
          obj.material.emissive.setHex(isConverted ? 0x26030d : 0x000000);
        }
      }
    });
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
    this.camPitch = 0.24;
    this.facingYaw = Math.PI;
    this.grounded = true;
    this.downed = false;
    this.downedTimer = 0;
    this.climbing = false;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.blocking = false;
    this.parryWindowTimer = 0;
    this.weaponHeat = 0;
    this.weaponOverheated = false;
    this.rangedCooldown = 0;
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

  public getDamageMultiplier(path: EvolutionPath): number {
    let mult = 1.0;
    if (path === 'symbiote') mult += 0.25;
    if (this.surgeTimer > 0) mult += 0.75;
    if (this.frenzyTimer > 0) mult += 0.45;
    const stage = this.getInfectionStage();
    if (stage === 2) mult += 0.15;
    else if (stage === 3) mult += 0.38;
    else if (stage === 4) mult += 0.72;
    return mult;
  }

  public setBlocking(active: boolean): void {
    if (this.downed || this.dodgeTimer > 0) {
      this.blocking = false;
      return;
    }
    if (active && !this.blocking && this.stamina >= 8) {
      this.parryWindowTimer = 0.24; // 240ms generous responsive Perfect Parry window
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
    this.squashX = 1.24;
    this.squashY = 0.74;
    return true;
  }

  public triggerRangedShot(heatCost: number, fireInterval: number): boolean {
    if (this.downed || this.weaponOverheated || this.rangedCooldown > 0 || this.getInfectionStage() === 4) {
      return false;
    }
    this.rangedCooldown = this.surgeTimer > 0 ? fireInterval * 0.7 : fireInterval;
    this.rangedRecoilTimer = 0.14;
    this.weaponHeat = Math.min(100, this.weaponHeat + heatCost);
    if (this.weaponHeat >= 100) {
      this.weaponOverheated = true;
    }
    // Snap facing toward aim direction when firing
    const fwd = this.getForwardDirection();
    this.facingYaw = Math.atan2(fwd.x, fwd.z);
    return true;
  }

  public takeDamage(amount: number, infectionGain: number, path: EvolutionPath): DamageOutcome {
    if (this.downed || this.invulnTimer > 0) return 'immune';

    // Perfect Parry check!
    if (this.blocking && this.parryWindowTimer > 0) {
      this.parryWindowTimer = 0;
      this.parryFlashTimer = 0.28;
      this.invulnTimer = 0.45;
      this.energy = Math.min(100, this.energy + 22);
      this.stamina = Math.min(100, this.stamina + 15);
      return 'parried';
    }

    // Standard Kinetic Block check
    if (this.blocking && this.stamina >= 6) {
      const reduced = amount * 0.22;
      this.stamina = Math.max(0, this.stamina - Math.max(10, amount * 0.65));
      this.hp = Math.max(1, this.hp - reduced);
      this.invulnTimer = 0.22;
      if (this.stamina <= 2) this.blocking = false;
      return 'blocked';
    }

    let remaining = amount;

    // Chitin Plate symbiote mutation reduces incoming damage at Stage 2+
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
    return 'hit';
  }

  public applySymbioteImpulse(dirAngle: number, speed = 13): void {
    this.vel.x += Math.sin(dirAngle) * speed;
    this.vel.z += Math.cos(dirAngle) * speed;
    this.facingYaw = dirAngle;
  }

  public triggerPrimaryAttack(): boolean {
    if (this.downed || this.attackCooldown > 0) return false;
    this.blocking = false;
    this.comboStep = (this.comboStep + 1) % 3;
    const isStage4 = this.getInfectionStage() === 4;
    this.attackTimer = isStage4 ? 0.26 : 0.24;
    this.attackCooldown =
      this.surgeTimer > 0 || this.frenzyTimer > 0 ? 0.2 : isStage4 ? 0.26 : 0.3;

    if (isStage4) {
      this.clawSlashMesh.visible = true;
      this.slashMesh.visible = false;
    } else {
      this.slashMesh.visible = true;
      this.clawSlashMesh.visible = false;
      const stage = this.getInfectionStage();
      (this.slashMesh.material as THREE.MeshBasicMaterial).color.setHex(
        stage >= 3 ? 0xff2e5b : this.surgeTimer > 0 ? 0xff8a2b : this.comboStep === 2 ? 0xffd24c : 0x2de2ff
      );
    }
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    input: { moveX: number; moveZ: number; sprint: boolean; jump: boolean },
    path: EvolutionPath,
    obstacles: ObstacleCylinder[],
    architectBlocks: ArchitectBlock[],
    bounds: { type: 'circle'; radius: number } | { type: 'box'; half: number },
    onFootstep: (sprinting: boolean) => void,
    onJump: () => void,
    gravityScale = 1.0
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

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.shieldHp = 0;
    }
    this.shieldMesh.visible = this.shieldTimer > 0 && this.shieldHp > 0;
    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
    }

    // Block / Parry shield visual
    this.guardMesh.visible = this.blocking || this.parryFlashTimer > 0;
    if (this.guardMesh.visible) {
      const gm = this.guardMesh.material as THREE.MeshStandardMaterial;
      if (this.parryFlashTimer > 0 || this.parryWindowTimer > 0) {
        gm.color.setHex(0xffd24c);
        gm.emissive.setHex(0xffd24c);
        gm.opacity = 0.72;
      } else {
        gm.color.setHex(0x52f7ff);
        gm.emissive.setHex(0x2de2ff);
        gm.opacity = 0.44;
      }
    }

    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    }

    // Living 4-stage Symbiote visual & stat progression
    const stage = this.getInfectionStage();
    const isConverted = stage === 4;
    if (isConverted !== this.lastConvertedVisual) {
      this.lastConvertedVisual = isConverted;
      this.applyPathStats(path);
      this.applySuitColor(this.currentSuitColor);
    }

    this.carbineMesh.visible = !isConverted;
    this.symStage1Group.visible = stage >= 1;
    if (stage >= 1) {
      this.symStage1Group.rotation.y += dt * (1.5 + stage * 0.8);
    }
    this.symStage2Spikes.visible = stage >= 2;
    if (stage >= 2) {
      const pulse = 1 + Math.sin(elapsed * 7) * 0.12 + (stage - 2) * 0.2;
      this.symStage2Spikes.scale.set(pulse, pulse, pulse);
    }
    this.symStage4CreatureRig.visible = isConverted;
    this.symAuraMesh.visible = isConverted;
    if (isConverted) {
      this.symAuraMesh.rotation.y -= dt * 2.5;
      this.symAuraMesh.rotation.x += dt * 1.5;
    }

    // Stage 3-4 drain HP gently unless Mental Anchor or Symbiote Hybrid mitigates it
    const anchorMult = this.activeMutations.has('mental_anchor') ? 0.35 : 1.0;
    if (stage === 3) {
      const drain = (path === 'symbiote' ? 0.45 : 1.15) * anchorMult;
      this.hp = Math.max(1, this.hp - drain * dt);
    } else if (stage === 4) {
      const drain = (path === 'symbiote' ? 0.95 : 2.2) * anchorMult;
      this.hp = Math.max(1, this.hp - drain * dt);
    }

    // Downed state in Co-op multiplayer (immobile, waiting for revive)
    if (this.downed) {
      this.downedTimer += dt;
      this.vel.set(0, 0, 0);
      this.model.rotation.x = 1.2;
      this.syncTransform();
      return;
    } else {
      this.model.rotation.x = isConverted ? 0.18 : 0; // Predatory forward hunch in Stage 4!
    }

    // Energy & Stamina regeneration
    const stage1Regen = stage >= 1 ? 1.08 : 1.0;
    const energyRegen =
      (path === 'fractured' ? 11.5 : 8.5) * (this.surgeTimer > 0 ? 2.4 : 1.0) * stage1Regen;
    this.energy = Math.min(100, this.energy + energyRegen * dt);

    const isMoving = Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05;
    const canSprint = !this.blocking && input.sprint && isMoving && this.stamina > 4;
    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - 20 * dt);
    } else if (!this.blocking && this.dodgeTimer <= 0) {
      const stamRegen = this.surgeTimer > 0 ? 38 : 22;
      this.stamina = Math.min(100, this.stamina + stamRegen * dt);
    }

    // Dodge Roll active burst movement
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const rollSpeed = isConverted ? 20.5 : 17.2;
      this.vel.x = this.dodgeDir.x * rollSpeed;
      this.vel.z = this.dodgeDir.z * rollSpeed;
      this.model.rotation.x = ((0.34 - this.dodgeTimer) / 0.34) * Math.PI * 2;
    } else {
      // Standard movement vector relative to camera yaw
      _fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      _moveDir.set(0, 0, 0).addScaledVector(_fwd, -input.moveZ).addScaledVector(_right, input.moveX);

      let baseSpeed = this.blocking ? 4.2 : canSprint ? 12.8 : 7.9;
      if (this.surgeTimer > 0) baseSpeed *= 1.3;
      if (this.frenzyTimer > 0) baseSpeed *= 1.22;
      if (stage === 2) baseSpeed *= 1.1;
      else if (stage === 3) baseSpeed *= 1.22;
      else if (stage === 4) baseSpeed *= 1.38;

      if (_moveDir.lengthSq() > 0.001) {
        _moveDir.normalize();
        const accel = 1 - Math.exp(-13 * dt);
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, _moveDir.x * baseSpeed, accel);
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, _moveDir.z * baseSpeed, accel);

        if (!this.blocking) {
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - this.facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.facingYaw += diff * (1 - Math.exp(-14 * dt));
        }

        if (this.grounded) {
          const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
          this.walkCycle += dt * horizSpeed * (isConverted ? 1.35 : 1.15);
          onFootstep(canSprint || isConverted);
        }
      } else {
        const decel = 1 - Math.exp(-11 * dt);
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, decel);
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, decel);
      }

      if (this.blocking) {
        const targetYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
        let diff = targetYaw - this.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.facingYaw += diff * (1 - Math.exp(-18 * dt));
      }
    }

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
      this.squashX = 0.86;
      this.squashY = 1.18;
      onJump();
    }

    // Gravity (modified by dimension gravityScale, Gravity Shift, and Gravity Reversal events!)
    const effGrav = 26 * gravityScale * (this.lowGravTimer > 0 ? 0.52 : 1.0);
    this.vel.y -= effGrav * dt;
    // Clamp upward drift during negative gravity reversal events
    if (gravityScale < 0 && this.pos.y > 14) {
      this.vel.y = Math.min(this.vel.y, 0.5);
    }

    // Integrate position
    const wasGrounded = this.grounded;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // Ground + Architect & World Platform landing + Ledge Mantle
    let supportY = 0;
    for (const blk of architectBlocks) {
      const withinXZ =
        this.pos.x >= blk.minX - 0.42 &&
        this.pos.x <= blk.maxX + 0.42 &&
        this.pos.z >= blk.minZ - 0.42 &&
        this.pos.z <= blk.maxZ + 0.42;
      if (withinXZ && this.pos.y >= blk.topY - 0.8 && this.vel.y <= 0.15) {
        supportY = Math.max(supportY, blk.topY);
      } else if (
        withinXZ &&
        !this.grounded &&
        this.climbCooldown <= 0 &&
        this.pos.y >= blk.topY - 2.3 &&
        this.pos.y < blk.topY - 0.4 &&
        (input.jump || input.moveZ < -0.1)
      ) {
        // Smooth ledge mantle onto platform!
        this.vel.y = 10.8;
        this.climbing = true;
        this.climbCooldown = 0.45;
        this.squashX = 0.88;
        this.squashY = 1.16;
        onJump();
      }
    }

    if (this.pos.y <= supportY && gravityScale >= 0) {
      if (!wasGrounded && this.vel.y < -5) {
        this.squashX = 1.18;
        this.squashY = 0.82;
      }
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else if (this.pos.y < 0) {
      this.pos.y = 0;
      this.vel.y = Math.max(0, this.vel.y);
    } else {
      this.grounded = false;
    }

    // Damp squash/stretch back to 1
    const sDamp = 1 - Math.exp(-14 * dt);
    this.squashX = THREE.MathUtils.lerp(this.squashX, 1, sDamp);
    this.squashY = THREE.MathUtils.lerp(this.squashY, 1, sDamp);

    // Obstacle collision push-out + Wall-Climb Vault when jumping against structures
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

          // Wall-climb kick-up when jumping while touching a wall/building!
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

    // Record Time Echo history every 0.1s (keep 4s)
    this.historyAccum += dt;
    if (this.historyAccum >= 0.1) {
      this.historyAccum = 0;
      this.history.push({ time: elapsed, pos: this.pos.clone(), hp: this.hp });
      if (this.history.length > 42) this.history.shift();
    }

    // Procedural limb animation
    const speedRatio = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 10);
    const swing = Math.sin(this.walkCycle) * (isConverted ? 0.88 : 0.68) * speedRatio;
    if (this.legL) this.legL.rotation.x = swing;
    if (this.legR) this.legR.rotation.x = -swing;
    if (this.armL) {
      if (this.blocking) {
        this.armL.rotation.x = -1.25;
      } else if (isConverted && this.attackTimer > 0) {
        const t = 1 - this.attackTimer / 0.26;
        this.armL.rotation.x = -2.0 + t * 3.1;
      } else {
        this.armL.rotation.x = isConverted ? -0.55 - swing * 0.9 : -swing * 0.85;
      }
    }
    if (this.armR) {
      if (this.rangedRecoilTimer > 0) {
        this.armR.rotation.x = -1.45 - (this.rangedRecoilTimer / 0.14) * 0.35;
        this.armR.rotation.z = 0;
      } else if (this.blocking) {
        this.armR.rotation.x = -1.15;
        this.armR.rotation.z = 0.3;
      } else if (this.attackTimer > 0) {
        const t = 1 - this.attackTimer / (isConverted ? 0.26 : 0.24);
        this.armR.rotation.x = -1.8 + t * 2.8;
        this.armR.rotation.z = this.comboStep === 1 ? 0.6 : -0.4;
      } else {
        this.armR.rotation.x = isConverted ? -0.55 + swing * 0.9 : swing * 0.85;
        this.armR.rotation.z = 0;
      }
    }
    if (this.torso) {
      this.torso.position.y = 1.05 + Math.abs(Math.sin(this.walkCycle)) * 0.06 * speedRatio;
    }

    this.syncTransform();
  }

  public syncTransform(): void {
    this.group.position.copy(this.pos);
    this.model.rotation.y = this.facingYaw;
    const stageScale = this.getInfectionStage() >= 4 ? 1.24 : this.getInfectionStage() === 3 ? 1.06 : 1.0;
    this.model.scale.set(
      this.squashX * stageScale,
      this.squashY * stageScale,
      this.squashX * stageScale
    );
  }
}
