import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export type EnemyKind = 'stalker' | 'brute' | 'behemoth';

export interface SymbiotePool {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  ttl: number;
}

export interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  group: THREE.Group;
  model: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  infectionGain: number;
  attackCooldown: number;
  attackWindup: number;
  liftedTimer: number;
  hitFlashTimer: number;
  phase2Triggered: boolean;
  dead: boolean;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  walkPhase: number;
  telegraphRing: THREE.Mesh | null;
}

export class EnemyManager {
  public readonly group = new THREE.Group();
  public enemies: EnemyUnit[] = [];
  public pools: SymbiotePool[] = [];
  private nextId = 1;
  private assets: LoadedAssets;
  private poolGeo = new THREE.CircleGeometry(1, 22);
  private telegraphGeo = new THREE.RingGeometry(0.84, 1.0, 28);

  constructor(assets: LoadedAssets) {
    this.assets = assets;
    this.group.name = 'EnemyManagerGroup';
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.group.remove(e.group);
      if (e.telegraphRing) this.group.remove(e.telegraphRing);
    }
    this.enemies = [];
    for (const p of this.pools) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.pools = [];
  }

  public spawn(kind: EnemyKind, pos: THREE.Vector3): EnemyUnit {
    const g = new THREE.Group();
    const src =
      kind === 'stalker'
        ? this.assets.models.stalker
        : kind === 'brute'
          ? this.assets.models.brute
          : this.assets.models.behemoth;
    const model = cloneModel(src);
    g.add(model);

    // Contact shadow
    const shSize = kind === 'behemoth' ? 6.4 : kind === 'brute' ? 2.4 : 1.3;
    const shGeo = new THREE.PlaneGeometry(shSize, shSize);
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, this.assets.contactShadowMat);
    sh.position.y = 0.03;
    g.add(sh);

    g.position.copy(pos);
    this.group.add(g);

    const maxHp = kind === 'behemoth' ? 680 : kind === 'brute' ? 140 : 62;
    let telegraphRing: THREE.Mesh | null = null;
    if (kind !== 'stalker') {
      const tMat = new THREE.MeshBasicMaterial({
        color: 0xff2e5b,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      telegraphRing = new THREE.Mesh(this.telegraphGeo, tMat);
      telegraphRing.rotation.x = -Math.PI / 2;
      telegraphRing.visible = false;
      this.group.add(telegraphRing);
    }

    const unit: EnemyUnit = {
      id: this.nextId++,
      kind,
      group: g,
      model,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      radius: kind === 'behemoth' ? 2.8 : kind === 'brute' ? 1.2 : 0.72,
      speed: kind === 'behemoth' ? 4.3 : kind === 'brute' ? 4.8 : 7.6,
      damage: kind === 'behemoth' ? 26 : kind === 'brute' ? 18 : 11,
      infectionGain: kind === 'behemoth' ? 20 : kind === 'brute' ? 14 : 11,
      attackCooldown: 1.0 + Math.random() * 0.8,
      attackWindup: 0,
      liftedTimer: 0,
      hitFlashTimer: 0,
      phase2Triggered: false,
      dead: false,
      armL: model.getObjectByName('ArmL') ?? null,
      armR: model.getObjectByName('ArmR') ?? null,
      legL: model.getObjectByName('LegL') ?? null,
      legR: model.getObjectByName('LegR') ?? null,
      walkPhase: Math.random() * Math.PI * 2,
      telegraphRing,
    };

    this.enemies.push(unit);
    return unit;
  }

  public spawnCorruptionPool(pos: THREE.Vector3, radius = 3.6, ttl = 7.5): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xa01042,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.poolGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    mesh.scale.set(radius, radius, 1);
    this.group.add(mesh);
    this.pools.push({ mesh, pos: pos.clone(), radius, ttl });
  }

  public damageEnemy(
    unit: EnemyUnit,
    amount: number,
    knockbackDir?: THREE.Vector3,
    knockbackForce = 0
  ): boolean {
    if (unit.dead) return false;
    unit.hp = Math.max(0, unit.hp - amount);
    unit.hitFlashTimer = 0.14;
    if (knockbackDir && knockbackForce > 0) {
      const resist = unit.kind === 'behemoth' ? 0.15 : unit.kind === 'brute' ? 0.45 : 1.0;
      unit.vel.addScaledVector(knockbackDir, knockbackForce * resist);
    }
    if (unit.hp <= 0) {
      unit.dead = true;
      this.group.remove(unit.group);
      if (unit.telegraphRing) this.group.remove(unit.telegraphRing);
      return true;
    }
    return false;
  }

  public getBoss(): EnemyUnit | null {
    return this.enemies.find((e) => e.kind === 'behemoth' && !e.dead) ?? null;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    timeSlowPos: THREE.Vector3 | null,
    obstacles: ObstacleCylinder[],
    arenaHalf: number,
    callbacks: {
      onPlayerHit: (damage: number, infection: number, heavy: boolean) => void;
      onBossSlam: (pos: THREE.Vector3, radius: number) => void;
      onBossPhase2: (bossPos: THREE.Vector3) => void;
      onEnemyRoar: (isBoss: boolean) => void;
    }
  ): void {
    // Update Symbiote corruption pools
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.ttl -= dt;
      const dist = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
      if (dist < p.radius && playerPos.y < 1.0) {
        callbacks.onPlayerHit(7 * dt, 16 * dt, false);
      }
      if (p.ttl <= 0) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pools.splice(i, 1);
      } else if (p.ttl < 1.2) {
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (p.ttl / 1.2) * 0.52;
      }
    }

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        continue;
      }

      let timeScale = 1.0;
      if (timeSlowPos && e.pos.distanceTo(timeSlowPos) < 15) {
        timeScale = 0.25;
      }
      const edt = dt * timeScale;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const s = 1 + (e.hitFlashTimer / 0.14) * 0.08;
        e.model.scale.set(s, s, s);
      } else {
        e.model.scale.set(1, 1, 1);
      }

      // Gravity Shift lift state
      if (e.liftedTimer > 0) {
        e.liftedTimer -= dt;
        const targetY = e.kind === 'behemoth' ? 1.8 : 4.2;
        e.pos.y = THREE.MathUtils.lerp(e.pos.y, targetY, Math.min(1, dt * 5));
        e.model.rotation.x = Math.sin(e.liftedTimer * 7) * 0.25;
        if (e.liftedTimer <= 0) {
          e.vel.y = -20; // Slam down!
          e.model.rotation.x = 0;
        }
        e.group.position.copy(e.pos);
        continue;
      }

      // Vertical physics (gravity slam landing)
      if (e.pos.y > 0 || e.vel.y !== 0) {
        e.vel.y -= 28 * dt;
        e.pos.y += e.vel.y * dt;
        if (e.pos.y <= 0) {
          if (e.vel.y < -12) {
            // Slam impact damage!
            this.damageEnemy(e, e.kind === 'behemoth' ? 45 : 32);
            if (e.dead) continue;
          }
          e.pos.y = 0;
          e.vel.y = 0;
        }
      }

      // Boss Phase 2 Enrage at 50% HP
      if (e.kind === 'behemoth' && !e.phase2Triggered && e.hp < e.maxHp * 0.5) {
        e.phase2Triggered = true;
        e.speed = 5.4;
        callbacks.onBossPhase2(e.pos.clone());
      }

      const toPlayer = new THREE.Vector3(playerPos.x - e.pos.x, 0, playerPos.z - e.pos.z);
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);

      // Face player
      const targetYaw = Math.atan2(dir.x, dir.z);
      let yawDiff = targetYaw - e.model.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      e.model.rotation.y += yawDiff * Math.min(1, edt * 7);

      e.attackCooldown = Math.max(0, e.attackCooldown - edt);

      const attackRange = e.kind === 'behemoth' ? 8.5 : e.kind === 'brute' ? 3.8 : 2.3;

      if (e.attackWindup > 0) {
        e.attackWindup -= edt;
        if (e.telegraphRing) {
          e.telegraphRing.visible = true;
          const slamRadius = e.kind === 'behemoth' ? 11.5 : 5.0;
          e.telegraphRing.position.set(e.pos.x, 0.08, e.pos.z);
          e.telegraphRing.scale.set(slamRadius, slamRadius, 1);
        }
        // Raise arms during windup
        if (e.armL) e.armL.rotation.x = -2.1;
        if (e.armR) e.armR.rotation.x = -2.1;

        if (e.attackWindup <= 0) {
          if (e.telegraphRing) e.telegraphRing.visible = false;
          if (e.kind === 'behemoth') {
            const slamRad = 11.5;
            callbacks.onBossSlam(e.pos.clone(), slamRad);
            // Spawn 2 corruption pools toward player
            const poolPos = e.pos.clone().addScaledVector(dir, Math.min(dist, 9));
            this.spawnCorruptionPool(poolPos, 3.6, 7.5);
            if (dist < slamRad && playerPos.y < 1.8) {
              callbacks.onPlayerHit(e.damage, e.infectionGain, true);
            }
            e.attackCooldown = e.phase2Triggered ? 2.2 : 3.0;
          } else if (e.kind === 'brute') {
            callbacks.onBossSlam(e.pos.clone(), 5.0);
            if (dist < 5.0 && playerPos.y < 1.4) {
              callbacks.onPlayerHit(e.damage, e.infectionGain, true);
            }
            e.attackCooldown = 2.2;
          }
        }
      } else {
        if (e.telegraphRing) e.telegraphRing.visible = false;
        if (dist > attackRange * 0.85) {
          e.pos.x += dir.x * e.speed * edt;
          e.pos.z += dir.z * e.speed * edt;
          e.walkPhase += edt * (e.kind === 'stalker' ? 12 : 6.5);
          const sw = Math.sin(e.walkPhase) * 0.55;
          if (e.legL) e.legL.rotation.x = sw;
          if (e.legR) e.legR.rotation.x = -sw;
          if (e.armL) e.armL.rotation.x = -sw * 0.7;
          if (e.armR) e.armR.rotation.x = sw * 0.7;
        }

        if (dist <= attackRange && e.attackCooldown <= 0) {
          if (e.kind === 'stalker') {
            callbacks.onPlayerHit(e.damage, e.infectionGain, false);
            callbacks.onEnemyRoar(false);
            e.attackCooldown = 1.25;
            if (e.armR) e.armR.rotation.x = -1.6;
          } else {
            // Telegraphed slam windup
            e.attackWindup = e.kind === 'behemoth' ? 0.95 : 0.7;
            callbacks.onEnemyRoar(e.kind === 'behemoth');
          }
        }
      }

      // Apply knockback velocity decay
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      e.vel.x *= Math.max(0, 1 - dt * 5.5);
      e.vel.z *= Math.max(0, 1 - dt * 5.5);

      // Push out from obstacles
      for (const obs of obstacles) {
        const dx = e.pos.x - obs.x;
        const dz = e.pos.z - obs.z;
        const minD = obs.radius + e.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          e.pos.x = obs.x + (dx / d) * minD;
          e.pos.z = obs.z + (dz / d) * minD;
        }
      }

      // Clamp to arena
      e.pos.x = THREE.MathUtils.clamp(e.pos.x, -arenaHalf, arenaHalf);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, -arenaHalf, arenaHalf);
      e.group.position.copy(e.pos);
    }
  }
}
