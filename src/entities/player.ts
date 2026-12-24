import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { ArchitectBlock, EvolutionPath, InfectionStage } from '../types.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export interface HistorySample {
  time: number;
  pos: THREE.Vector3;
  hp: number;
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
  public grounded = true;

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
  private symAuraMesh: THREE.Mesh;
  private slashMesh: THREE.Mesh;

  constructor(assets: LoadedAssets) {
    this.group = new THREE.Group();
    this.model = cloneModel(assets.models.player);
    this.group.add(this.model);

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
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), shieldMat);
    this.shieldMesh.position.y = 1.05;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    // Symbiote Stage 4 Transformation Aura
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff1e56,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
      depthWrite: false,
    });
    this.symAuraMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), auraMat);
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
      new THREE.RingGeometry(1.1, 2.35, 20, 1, -Math.PI * 0.45, Math.PI * 0.9),
      slashMat
    );
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 1.12, 0);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);
  }

  public getInfectionStage(): InfectionStage {
    if (this.infection >= 90) return 4;
    if (this.infection >= 55) return 3;
    if (this.infection >= 25) return 2;
    if (this.infection > 1) return 1;
    return 0;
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
    this.shieldHp = 0;
    this.shieldTimer = 0;
    this.surgeTimer = 0;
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
    if (stage === 2) mult += 0.12;
    else if (stage === 3) mult += 0.35;
    else if (stage === 4) mult += 0.65;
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
    this.attackCooldown = this.surgeTimer > 0 ? 0.24 : 0.34;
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
    onJump: () => void
  ): void {
    // Timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      this.slashMesh.rotation.z = this.facingYaw + Math.PI * 0.5 + (0.24 - this.attackTimer) * 7.5;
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

    // Infection stage effects
    const stage = this.getInfectionStage();
    this.symAuraMesh.visible = stage >= 4;
    if (stage >= 4) {
      this.symAuraMesh.rotation.y -= dt * 2.2;
      this.symAuraMesh.rotation.x += dt * 1.3;
    }
    if (stage === 3) {
      this.hp = Math.max(1, this.hp - 1.2 * dt);
    } else if (stage === 4) {
      this.hp = Math.max(1, this.hp - 2.6 * dt);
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
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, -input.moveZ)
      .addScaledVector(right, input.moveX);

    let baseSpeed = canSprint ? 12.2 : 7.6;
    if (this.surgeTimer > 0) baseSpeed *= 1.32;
    if (stage === 3) baseSpeed *= 1.22;
    else if (stage === 4) baseSpeed *= 1.38;

    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, moveDir.x * baseSpeed, Math.min(1, dt * 12));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, moveDir.z * baseSpeed, Math.min(1, dt * 12));

      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 13);

      if (this.grounded) {
        this.walkCycle += dt * (canSprint ? 13 : 8.5);
        onFootstep(canSprint);
      }
    } else {
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, Math.min(1, dt * 11));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, Math.min(1, dt * 11));
    }

    // Jump
    if (input.jump && this.grounded) {
      this.vel.y = stage >= 4 ? 12.4 : 10.4;
      this.grounded = false;
      onJump();
    }

    // Gravity
    this.vel.y -= 26 * dt;

    // Integrate position
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // Ground + Architect platform landing
    let supportY = 0;
    for (const blk of architectBlocks) {
      if (
        this.pos.x >= blk.minX - 0.35 &&
        this.pos.x <= blk.maxX + 0.35 &&
        this.pos.z >= blk.minZ - 0.35 &&
        this.pos.z <= blk.maxZ + 0.35 &&
        this.pos.y >= blk.topY - 0.6 &&
        this.vel.y <= 0
      ) {
        supportY = Math.max(supportY, blk.topY);
      }
    }

    if (this.pos.y <= supportY) {
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Obstacle collision push-out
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
  }
}
