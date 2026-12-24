import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { SUIT_COLORS } from '../core/data.js';
import { computeInfectionStage } from '../core/rules.js';
import type { ArchitectBlock, EvolutionPath, InfectionStage, SuitColorId } from '../types.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export interface HistorySample {
  time: number;
  pos: THREE.Vector3;
  hp: number;
}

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
  public grounded = true;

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
  private symStage1Group: THREE.Group;
  private symStage2Spikes: THREE.Group;
  private symAuraMesh: THREE.Mesh;
  private slashMesh: THREE.Mesh;

  constructor(assets: LoadedAssets) {
    this.group = new THREE.Group();
    this.model = cloneModel(assets.models.player);
    this.group.add(this.model);

    // Clone materials per mesh so suit customization & symbiote tinting don't mutate shared GLB template
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material = obj.material.clone();
      }
    });

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(shadowGeo, assets.contactShadowMat);
    shadow.position.y = 0.03;
    this.group.add(shadow);

    this.armL = this.model.getObjectByName('ArmL') ?? null;
    this.armR = this.model.getObjectByName('ArmR') ?? null;
    this.legL = this.model.getObjectByName('LegL') ?? null;
    this.legR = this.model.getObjectByName('LegR') ?? null;
    this.torso = this.model.getObjectByName('Torso') ?? null;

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

    // Symbiote Stage 1-2: Orbiting bio-spores
    this.symStage1Group = new THREE.Group();
    const sporeMat = new THREE.MeshBasicMaterial({ color: 0xd04cff });
    const sporeGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(sporeGeo, sporeMat);
      const a = (i / 5) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.72, 1.0 + (i % 2) * 0.35, Math.sin(a) * 0.72);
      this.symStage1Group.add(sp);
    }
    this.symStage1Group.visible = false;
    this.group.add(this.symStage1Group);

    // Symbiote Stage 2-4: Dorsal tendrils / crimson bio-spikes on back
    this.symStage2Spikes = new THREE.Group();
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0x220410,
      emissive: 0xff1e56,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const spikeGeo = new THREE.ConeGeometry(0.14, 0.95, 5);
    const offsets = [
      { x: -0.32, y: 1.38, z: -0.28, rz: 0.55, rx: -0.45 },
      { x: 0.32, y: 1.38, z: -0.28, rz: -0.55, rx: -0.45 },
      { x: -0.24, y: 1.08, z: -0.32, rz: 0.72, rx: -0.6 },
      { x: 0.24, y: 1.08, z: -0.32, rz: -0.72, rx: -0.6 },
    ];
    for (const o of offsets) {
      const m = new THREE.Mesh(spikeGeo, spikeMat);
      m.position.set(o.x, o.y, o.z);
      m.rotation.set(o.rx, 0, o.rz);
      this.symStage2Spikes.add(m);
    }
    this.symStage2Spikes.visible = false;
    this.model.add(this.symStage2Spikes);

    // Symbiote Stage 4 Full Conversion Aura
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff1e56,
      transparent: true,
      opacity: 0.26,
      wireframe: true,
      depthWrite: false,
    });
    this.symAuraMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), auraMat);
    this.symAuraMesh.position.y = 1.05;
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
      new THREE.RingGeometry(1.1, 2.55, 20, 1, -Math.PI * 0.48, Math.PI * 0.96),
      slashMat
    );
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 1.12, 0);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);
  }

  public applySuitColor(suitId: SuitColorId): void {
    const pal = SUIT_COLORS[suitId] ?? SUIT_COLORS.vanguard_cyan;
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        const em = obj.material.emissive;
        const hasGlow = (em.r + em.g + em.b) * obj.material.emissiveIntensity > 0.15;
        if (hasGlow) {
          obj.material.emissive.setHex(pal.emissive);
          obj.material.color.setHex(pal.emissive);
        } else {
          obj.material.color.setHex(pal.primary);
          obj.material.emissive.setHex(0x000000);
        }
      }
    });
  }

  public getInfectionStage(): InfectionStage {
    return computeInfectionStage(this.infection);
  }

  public applyPathStats(path: EvolutionPath): void {
    this.maxHp = path === 'human' ? 125 : 100;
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
    this.coyoteTimer = 0.12;
    this.jumpBufferTimer = 0;
    this.shieldHp = 0;
    this.shieldTimer = 0;
    this.surgeTimer = 0;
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
    this.syncTransform();
  }

  public getForwardDirection(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
  }

  public getDamageMultiplier(path: EvolutionPath): number {
    let mult = 1.0;
    if (path === 'symbiote') mult += 0.25;
    if (this.surgeTimer > 0) mult += 0.8;
    const stage = this.getInfectionStage();
    if (stage === 2) mult += 0.15;
    else if (stage === 3) mult += 0.38;
    else if (stage === 4) mult += 0.72;
    return mult;
  }

  public takeDamage(amount: number, infectionGain: number, path: EvolutionPath): boolean {
    if (this.invulnTimer > 0) return false;
    let remaining = amount;

    if (this.shieldHp > 0 && this.shieldTimer > 0) {
      const absorbed = Math.min(this.shieldHp, remaining);
      this.shieldHp -= absorbed;
      remaining -= absorbed;
      if (this.shieldHp <= 0) this.shieldTimer = 0;
      if (remaining <= 0) return false;
    } else if (infectionGain > 0) {
      const resist = path === 'human' ? 0.65 : 1.0;
      this.infection = Math.min(100, this.infection + infectionGain * resist);
    }

    this.hp = Math.max(0, this.hp - remaining);
    this.invulnTimer = 0.32;
    return true;
  }

  public triggerPrimaryAttack(): boolean {
    if (this.attackCooldown > 0) return false;
    this.comboStep = (this.comboStep + 1) % 3;
    this.attackTimer = 0.24;
    this.attackCooldown = this.surgeTimer > 0 ? 0.22 : 0.32;
    this.slashMesh.visible = true;
    const stage = this.getInfectionStage();
    (this.slashMesh.material as THREE.MeshBasicMaterial).color.setHex(
      stage >= 3 ? 0xff2e5b : this.surgeTimer > 0 ? 0xff8a2b : 0x2de2ff
    );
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
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      this.slashMesh.rotation.z = this.facingYaw + Math.PI * 0.5 + (0.24 - this.attackTimer) * 7.8;
      if (this.attackTimer <= 0) this.slashMesh.visible = false;
    }

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.shieldHp = 0;
    }
    this.shieldMesh.visible = this.shieldTimer > 0 && this.shieldHp > 0;
    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
    }

    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    }

    // Living 4-stage Symbiote visual & stat progression
    const stage = this.getInfectionStage();
    this.symStage1Group.visible = stage >= 1;
    if (stage >= 1) {
      this.symStage1Group.rotation.y += dt * (1.5 + stage * 0.8);
    }
    this.symStage2Spikes.visible = stage >= 2;
    if (stage >= 2) {
      const pulse = 1 + Math.sin(elapsed * 7) * 0.12 + (stage - 2) * 0.18;
      this.symStage2Spikes.scale.set(pulse, pulse, pulse);
    }
    this.symAuraMesh.visible = stage >= 4;
    if (stage >= 4) {
      this.symAuraMesh.rotation.y -= dt * 2.4;
      this.symAuraMesh.rotation.x += dt * 1.4;
    }
    // Stage 3-4 drain HP gently unless Symbiote Hybrid path mitigates it
    if (stage === 3) {
      const drain = path === 'symbiote' ? 0.5 : 1.2;
      this.hp = Math.max(1, this.hp - drain * dt);
    } else if (stage === 4) {
      const drain = path === 'symbiote' ? 1.1 : 2.5;
      this.hp = Math.max(1, this.hp - drain * dt);
    }

    // Energy & Stamina regeneration
    const energyRegen = (path === 'fractured' ? 11.5 : 8.5) * (this.surgeTimer > 0 ? 2.4 : 1.0);
    this.energy = Math.min(100, this.energy + energyRegen * dt);

    const isMoving = Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05;
    const canSprint = input.sprint && isMoving && this.stamina > 4;
    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      const stamRegen = this.surgeTimer > 0 ? 36 : 20;
      this.stamina = Math.min(100, this.stamina + stamRegen * dt);
    }

    // Movement vector relative to camera yaw
    _fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    _moveDir.set(0, 0, 0).addScaledVector(_fwd, -input.moveZ).addScaledVector(_right, input.moveX);

    let baseSpeed = canSprint ? 12.6 : 7.8;
    if (this.surgeTimer > 0) baseSpeed *= 1.32;
    if (stage === 2) baseSpeed *= 1.1;
    else if (stage === 3) baseSpeed *= 1.24;
    else if (stage === 4) baseSpeed *= 1.4;

    if (_moveDir.lengthSq() > 0.001) {
      _moveDir.normalize();
      const accel = 1 - Math.exp(-13 * dt);
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, _moveDir.x * baseSpeed, accel);
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, _moveDir.z * baseSpeed, accel);

      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * (1 - Math.exp(-14 * dt));

      if (this.grounded) {
        const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
        this.walkCycle += dt * horizSpeed * 1.15;
        onFootstep(canSprint);
      }
    } else {
      const decel = 1 - Math.exp(-11 * dt);
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, decel);
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, decel);
    }

    // Coyote time & jump buffering
    if (this.grounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (input.jump) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      const jumpBoost = (stage >= 4 ? 13.0 : stage >= 2 ? 11.4 : 10.6) * (this.lowGravTimer > 0 ? 1.28 : 1.0);
      this.vel.y = jumpBoost;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.squashX = 0.86;
      this.squashY = 1.18;
      onJump();
    }

    // Gravity (modified by dimension gravityScale & Gravity Shift personal low-G)
    const effGrav = 26 * gravityScale * (this.lowGravTimer > 0 ? 0.52 : 1.0);
    this.vel.y -= effGrav * dt;

    // Integrate position
    const wasGrounded = this.grounded;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // Ground + Architect & World Platform landing
    let supportY = 0;
    for (const blk of architectBlocks) {
      if (
        this.pos.x >= blk.minX - 0.38 &&
        this.pos.x <= blk.maxX + 0.38 &&
        this.pos.z >= blk.minZ - 0.38 &&
        this.pos.z <= blk.maxZ + 0.38 &&
        this.pos.y >= blk.topY - 0.75 &&
        this.vel.y <= 0.1
      ) {
        supportY = Math.max(supportY, blk.topY);
      }
    }

    if (this.pos.y <= supportY) {
      if (!wasGrounded && this.vel.y < -5) {
        this.squashX = 1.18;
        this.squashY = 0.82;
      }
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Damp squash/stretch back to 1
    const sDamp = 1 - Math.exp(-14 * dt);
    this.squashX = THREE.MathUtils.lerp(this.squashX, 1, sDamp);
    this.squashY = THREE.MathUtils.lerp(this.squashY, 1, sDamp);

    // Obstacle collision push-out (skipped briefly during Phase Dash intangibility!)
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
    const swing = Math.sin(this.walkCycle) * 0.68 * speedRatio;
    if (this.legL) this.legL.rotation.x = swing;
    if (this.legR) this.legR.rotation.x = -swing;
    if (this.armL) this.armL.rotation.x = -swing * 0.85;
    if (this.armR) {
      if (this.attackTimer > 0) {
        const t = 1 - this.attackTimer / 0.24;
        this.armR.rotation.x = -1.6 + t * 2.5;
        this.armR.rotation.z = this.comboStep === 1 ? 0.55 : -0.35;
      } else {
        this.armR.rotation.x = swing * 0.85;
        this.armR.rotation.z = 0;
      }
    }
    if (this.torso) {
      this.torso.position.y = 1.05 + Math.abs(Math.sin(this.walkCycle)) * 0.05 * speedRatio;
    }

    this.syncTransform();
  }

  public syncTransform(): void {
    this.group.position.copy(this.pos);
    this.model.rotation.y = this.facingYaw;
    const stageScale = this.getInfectionStage() >= 4 ? 1.12 : 1.0;
    this.model.scale.set(this.squashX * stageScale, this.squashY * stageScale, this.squashX * stageScale);
  }
}
