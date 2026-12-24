import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export type EnemyKind = 'stalker' | 'brute' | 'spitter' | 'sentinel' | 'behemoth';

export interface SymbiotePool {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  ttl: number;
}

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  infection: number;
  ttl: number;
}

export interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  bossName?: string;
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
  koTimer: number; // 0.35s KO topple/dissolve animation
  strafeSign: number;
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
  public projectiles: EnemyProjectile[] = [];
  private nextId = 1;
  private assets: LoadedAssets;
  private poolGeo = new THREE.CircleGeometry(1, 22);
  private telegraphGeo = new THREE.RingGeometry(0.84, 1.0, 28);
  private projGeo = new THREE.SphereGeometry(0.32, 10, 10);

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
    for (const pr of this.projectiles) {
      this.group.remove(pr.mesh);
      (pr.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];
  }

  public spawn(
    kind: EnemyKind,
    pos: THREE.Vector3,
    bossOpts?: { name: string; tint: number; scale: number; hpMultiplier?: number }
  ): EnemyUnit {
    const g = new THREE.Group();
    let model: THREE.Group;

    if (kind === 'sentinel') {
      // Composite 4-part Hovering AI / Faction Drone Turret
      model = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({
        color: 0x222c3c,
        metalness: 0.78,
        roughness: 0.25,
      });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xff3b7d,
        emissive: 0xff3b7d,
        emissiveIntensity: 2.2,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), hullMat);
      core.position.y = 2.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.1, 8, 20), eyeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.4;
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 8), hullMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(0, 2.25, 0.72);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), eyeMat);
      eye.position.set(0, 2.45, 0.65);
      model.add(core, ring, cannon, eye);
    } else {
      const src =
        kind === 'stalker' || kind === 'spitter'
          ? this.assets.models.stalker
          : kind === 'brute'
            ? this.assets.models.brute
            : this.assets.models.behemoth;
      model = cloneModel(src);
      if (kind === 'spitter') {
        // Distinctive bioluminescent ranged symbiote crest
        const crest = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 0.9, 6),
          new THREE.MeshStandardMaterial({
            color: 0x32f59b,
            emissive: 0x32f59b,
            emissiveIntensity: 2.0,
          })
        );
        crest.position.set(0, 1.85, 0);
        model.add(crest);
      }
      if (kind === 'behemoth' && bossOpts) {
        model.scale.setScalar(bossOpts.scale);
        // Add distinct glowing dimension crown/halo to each apocalypse boss
        const crownMat = new THREE.MeshStandardMaterial({
          color: bossOpts.tint,
          emissive: bossOpts.tint,
          emissiveIntensity: 2.2,
          roughness: 0.2,
        });
        const crown = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 8, 24), crownMat);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 5.4;
        model.add(crown);
      }
    }

    g.add(model);

    // Contact shadow
    const shSize = kind === 'behemoth' ? 6.6 : kind === 'brute' ? 2.4 : 1.4;
    const shGeo = new THREE.PlaneGeometry(shSize, shSize);
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, this.assets.contactShadowMat);
    sh.position.y = 0.03;
    g.add(sh);

    g.position.copy(pos);
    this.group.add(g);

    const hpMult = bossOpts?.hpMultiplier ?? 1.0;
    const maxHp =
      kind === 'behemoth'
        ? Math.round(720 * hpMult)
        : kind === 'brute'
          ? 145
          : kind === 'sentinel'
            ? 95
            : kind === 'spitter'
              ? 78
              : 62;

    let telegraphRing: THREE.Mesh | null = null;
    if (kind === 'brute' || kind === 'behemoth') {
      const tMat = new THREE.MeshBasicMaterial({
        color: bossOpts?.tint ?? 0xff2e5b,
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
      bossName: bossOpts?.name,
      group: g,
      model,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      radius: kind === 'behemoth' ? 2.9 : kind === 'brute' ? 1.2 : 0.78,
      speed:
        kind === 'behemoth'
          ? 4.4
          : kind === 'brute'
            ? 4.8
            : kind === 'sentinel'
              ? 3.8
              : kind === 'spitter'
                ? 5.8
                : 7.7,
      damage:
        kind === 'behemoth'
          ? 26
          : kind === 'brute'
            ? 18
            : kind === 'sentinel'
              ? 13
              : kind === 'spitter'
                ? 12
                : 11,
      infectionGain: kind === 'behemoth' ? 20 : kind === 'spitter' ? 16 : kind === 'brute' ? 14 : 10,
      attackCooldown: 1.0 + Math.random() * 0.8,
      attackWindup: 0,
      liftedTimer: 0,
      hitFlashTimer: 0,
      phase2Triggered: false,
      dead: false,
      koTimer: 0,
      strafeSign: Math.random() < 0.5 ? 1 : -1,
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

  public spawnProjectile(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    speed: number,
    damage: number,
    infection: number,
    hexColor: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: hexColor });
    const mesh = new THREE.Mesh(this.projGeo, mat);
    mesh.position.copy(origin);
    this.group.add(mesh);
    const dir = target.clone().sub(origin).normalize();
    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: dir.multiplyScalar(speed),
      damage,
      infection,
      ttl: 3.4,
    });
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
      unit.koTimer = 0.36;
      if (unit.telegraphRing) unit.telegraphRing.visible = false;
      return true;
    }
    return false;
  }

  public getBoss(): EnemyUnit | null {
    return this.enemies.find((e) => e.kind === 'behemoth' && !e.dead) ?? null;
  }

  public getAliveCount(): number {
    return this.enemies.filter((e) => !e.dead).length;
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

    // Update ranged enemy projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      let tScale = 1.0;
      if (timeSlowPos && pr.pos.distanceTo(timeSlowPos) < 15) tScale = 0.25;
      pr.ttl -= dt * tScale;
      pr.pos.addScaledVector(pr.vel, dt * tScale);
      pr.mesh.position.copy(pr.pos);

      const dPlayer = Math.hypot(pr.pos.x - playerPos.x, pr.pos.z - playerPos.z);
      if (dPlayer < 1.05 && Math.abs(pr.pos.y - (playerPos.y + 1.1)) < 1.2) {
        callbacks.onPlayerHit(pr.damage, pr.infection, false);
        pr.ttl = 0;
      }
      if (pr.ttl <= 0 || pr.pos.y < 0.1) {
        this.group.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Crowd attack token pool (max 4 simultaneous active attackers)
    let attackTokens = 4;

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        e.koTimer -= dt;
        const frac = Math.max(0.01, e.koTimer / 0.36);
        e.model.rotation.x = (1 - frac) * 1.45;
        e.group.scale.setScalar(frac);
        if (e.koTimer <= 0) {
          this.group.remove(e.group);
          if (e.telegraphRing) this.group.remove(e.telegraphRing);
          this.enemies.splice(i, 1);
        }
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
        e.group.scale.set(s, s, s);
      } else {
        e.group.scale.set(1, 1, 1);
      }

      if (e.liftedTimer > 0) {
        e.liftedTimer -= dt;
        const targetY = e.kind === 'behemoth' ? 1.8 : 4.2;
        e.pos.y = THREE.MathUtils.lerp(e.pos.y, targetY, Math.min(1, dt * 5));
        e.model.rotation.x = Math.sin(e.liftedTimer * 7) * 0.25;
        if (e.liftedTimer <= 0) {
          e.vel.y = -20;
          e.model.rotation.x = 0;
        }
        e.group.position.copy(e.pos);
        continue;
      }

      if (e.pos.y > 0 || e.vel.y !== 0) {
        e.vel.y -= 28 * dt;
        e.pos.y += e.vel.y * dt;
        if (e.pos.y <= 0) {
          if (e.vel.y < -12) {
            this.damageEnemy(e, e.kind === 'behemoth' ? 48 : 34);
            if (e.dead) continue;
          }
          e.pos.y = 0;
          e.vel.y = 0;
        }
      }

      // Boss Phase 2 Enrage at 50% HP
      if (e.kind === 'behemoth' && !e.phase2Triggered && e.hp < e.maxHp * 0.5) {
        e.phase2Triggered = true;
        e.speed = 5.5;
        callbacks.onBossPhase2(e.pos.clone());
      }

      const toPlayer = new THREE.Vector3(playerPos.x - e.pos.x, 0, playerPos.z - e.pos.z);
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);
      const perp = new THREE.Vector3(-dir.z * e.strafeSign, 0, dir.x * e.strafeSign);

      const targetYaw = Math.atan2(dir.x, dir.z);
      let yawDiff = targetYaw - e.model.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      e.model.rotation.y += yawDiff * Math.min(1, edt * 7);

      e.attackCooldown = Math.max(0, e.attackCooldown - edt);

      // Distinct Behavior Policies per Archetype!
      if (e.kind === 'spitter' || e.kind === 'sentinel') {
        // RANGED KITER / HOVERING DRONE POLICY
        const idealMin = e.kind === 'sentinel' ? 11 : 10;
        const idealMax = e.kind === 'sentinel' ? 20 : 17;
        if (dist > idealMax) {
          e.pos.x += (dir.x * 0.8 + perp.x * 0.4) * e.speed * edt;
          e.pos.z += (dir.z * 0.8 + perp.z * 0.4) * e.speed * edt;
        } else if (dist < idealMin) {
          e.pos.x += (-dir.x * 0.7 + perp.x * 0.6) * e.speed * edt;
          e.pos.z += (-dir.z * 0.7 + perp.z * 0.6) * e.speed * edt;
        } else {
          // Strafe orbit
          e.pos.x += perp.x * e.speed * 0.65 * edt;
          e.pos.z += perp.z * e.speed * 0.65 * edt;
        }
        e.walkPhase += edt * 8;
        if (e.kind === 'sentinel') {
          e.model.position.y = Math.sin(e.walkPhase * 0.5) * 0.25;
        }
        if (dist < 26 && e.attackCooldown <= 0 && attackTokens > 0) {
          attackTokens--;
          const origin = new THREE.Vector3(e.pos.x, e.kind === 'sentinel' ? 2.3 : 1.5, e.pos.z);
          const aimTarget = new THREE.Vector3(playerPos.x, playerPos.y + 1.0, playerPos.z);
          this.spawnProjectile(
            origin,
            aimTarget,
            e.kind === 'sentinel' ? 21 : 17,
            e.damage,
            e.infectionGain,
            e.kind === 'sentinel' ? 0xff3b7d : 0x32f59b
          );
          e.attackCooldown = e.kind === 'sentinel' ? 2.0 : 2.3;
        }
      } else {
        // MELEE FLANKER (stalker), CHARGER (brute), MULTI-PHASE BOSS (behemoth)
        const attackRange = e.kind === 'behemoth' ? 8.8 : e.kind === 'brute' ? 3.8 : 2.3;

        if (e.attackWindup > 0) {
          e.attackWindup -= edt;
          if (e.telegraphRing) {
            e.telegraphRing.visible = true;
            const slamRadius = e.kind === 'behemoth' ? 11.8 : 5.0;
            e.telegraphRing.position.set(e.pos.x, 0.08, e.pos.z);
            e.telegraphRing.scale.set(slamRadius, slamRadius, 1);
          }
          if (e.armL) e.armL.rotation.x = -2.1;
          if (e.armR) e.armR.rotation.x = -2.1;

          if (e.attackWindup <= 0) {
            if (e.telegraphRing) e.telegraphRing.visible = false;
            if (e.kind === 'behemoth') {
              const slamRad = 11.8;
              callbacks.onBossSlam(e.pos.clone(), slamRad);
              const poolPos = e.pos.clone().addScaledVector(dir, Math.min(dist, 9));
              this.spawnCorruptionPool(poolPos, 3.6, 7.5);
              if (e.phase2Triggered) {
                // Phase 2 Boss fires radial plasma orbs!
                for (let b = -1; b <= 1; b++) {
                  const spreadDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), b * 0.32);
                  this.spawnProjectile(
                    new THREE.Vector3(e.pos.x, 2.8, e.pos.z),
                    e.pos.clone().addScaledVector(spreadDir, 18).setY(1.1),
                    19,
                    16,
                    12,
                    0xff2e5b
                  );
                }
              }
              if (dist < slamRad && playerPos.y < 1.8) {
                callbacks.onPlayerHit(e.damage, e.infectionGain, true);
              }
              e.attackCooldown = e.phase2Triggered ? 2.1 : 2.9;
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
            const flankWeight = e.kind === 'stalker' && dist < 12 ? 0.35 : 0;
            e.pos.x += (dir.x + perp.x * flankWeight) * e.speed * edt;
            e.pos.z += (dir.z + perp.z * flankWeight) * e.speed * edt;
            e.walkPhase += edt * (e.kind === 'stalker' ? 12 : 6.5);
            const sw = Math.sin(e.walkPhase) * 0.55;
            if (e.legL) e.legL.rotation.x = sw;
            if (e.legR) e.legR.rotation.x = -sw;
            if (e.armL) e.armL.rotation.x = -sw * 0.7;
            if (e.armR) e.armR.rotation.x = sw * 0.7;
          }

          if (dist <= attackRange && e.attackCooldown <= 0 && attackTokens > 0) {
            attackTokens--;
            if (e.kind === 'stalker') {
              callbacks.onPlayerHit(e.damage, e.infectionGain, false);
              callbacks.onEnemyRoar(false);
              e.attackCooldown = 1.25;
              if (e.armR) e.armR.rotation.x = -1.6;
            } else {
              e.attackWindup = e.kind === 'behemoth' ? 0.92 : 0.68;
              callbacks.onEnemyRoar(e.kind === 'behemoth');
            }
          }
        }
      }

      // Apply knockback velocity decay
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      e.vel.x *= Math.max(0, 1 - dt * 5.5);
      e.vel.z *= Math.max(0, 1 - dt * 5.5);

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

      e.pos.x = THREE.MathUtils.clamp(e.pos.x, -arenaHalf, arenaHalf);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, -arenaHalf, arenaHalf);
      e.group.position.copy(e.pos);
    }
  }
}
