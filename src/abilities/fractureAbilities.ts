import * as THREE from 'three';
import { ABILITIES } from '../core/data.js';
import type { ArchitectBlock, EvolutionPath, PhysicsDebris } from '../types.js';
import type { PlayerController } from '../entities/player.js';
import type { EnemyManager } from '../entities/enemies.js';

interface LinkedPortal {
  entryPos: THREE.Vector3;
  exitPos: THREE.Vector3;
  entryMesh: THREE.Mesh;
  exitMesh: THREE.Mesh;
  ttl: number;
  teleportCooldown: number;
}

interface TimeDome {
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  ttl: number;
}

interface GravityFieldVfx {
  mesh: THREE.Mesh;
  ttl: number;
}

export class FractureAbilitySystem {
  public readonly group = new THREE.Group();
  public cooldowns: number[] = new Array(8).fill(0);
  public architectBlocks: ArchitectBlock[] = [];
  private activePortal: LinkedPortal | null = null;
  private activeTimeDome: TimeDome | null = null;
  private gravityVfx: GravityFieldVfx[] = [];

  constructor() {
    this.group.name = 'FractureAbilitiesGroup';
  }

  public clearWorldEffects(): void {
    for (const b of this.architectBlocks) {
      this.group.remove(b.mesh);
    }
    this.architectBlocks = [];

    if (this.activePortal) {
      this.group.remove(this.activePortal.entryMesh);
      this.group.remove(this.activePortal.exitMesh);
      this.activePortal = null;
    }
    if (this.activeTimeDome) {
      this.group.remove(this.activeTimeDome.mesh);
      this.activeTimeDome = null;
    }
    for (const gv of this.gravityVfx) {
      this.group.remove(gv.mesh);
    }
    this.gravityVfx = [];
    this.cooldowns.fill(0);
  }

  public getTimeSlowPos(): THREE.Vector3 | null {
    return this.activeTimeDome ? this.activeTimeDome.pos : null;
  }

  public cast(
    slot: number,
    player: PlayerController,
    path: EvolutionPath,
    debris: PhysicsDebris[],
    enemies: EnemyManager | null,
    callbacks: {
      onSound: (slot: number) => void;
      onShockwave: (pos: THREE.Vector3, color: number, maxRadius: number) => void;
      onEnemyKilled: (kind: string, pos: THREE.Vector3) => void;
      onCameraShake: (amount: number) => void;
    }
  ): boolean {
    const idx = slot - 1;
    if (idx < 0 || idx >= ABILITIES.length) return false;
    const cfg = ABILITIES[idx];
    if (this.cooldowns[idx] > 0) return false;
    if (player.energy < cfg.energyCost) return false;

    player.energy -= cfg.energyCost;
    const cdMult = (path === 'fractured' ? 0.8 : 1.0) * (player.surgeTimer > 0 ? 0.55 : 1.0);
    this.cooldowns[idx] = cfg.cooldown * cdMult;
    callbacks.onSound(slot);

    const fwd = player.getForwardDirection();
    const dmgMult = player.getDamageMultiplier(path);

    switch (slot) {
      case 1: {
        // GRAVITY SHIFT: Lift nearby debris & enemies into zero-G, then slam
        const fieldCenter = player.pos.clone().addScaledVector(fwd, 5.5);
        const radius = 11.5;
        for (const d of debris) {
          if (d.mesh.position.distanceTo(fieldCenter) < radius) {
            d.liftedTimer = 2.6;
            d.vel.y = 6.5;
            d.rotVel.set(2.5, 3.2, 1.8);
            d.thrownByPlayer = true;
          }
        }
        if (enemies) {
          for (const e of enemies.enemies) {
            if (!e.dead && e.pos.distanceTo(fieldCenter) < radius) {
              e.liftedTimer = e.kind === 'behemoth' ? 1.5 : 2.6;
              const killed = enemies.damageEnemy(e, 22 * dmgMult);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        const gMat = new THREE.MeshBasicMaterial({
          color: 0x9b6bff,
          transparent: true,
          opacity: 0.24,
          wireframe: true,
          depthWrite: false,
        });
        const gMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.55, 16, 12), gMat);
        gMesh.position.set(fieldCenter.x, 2.5, fieldCenter.z);
        this.group.add(gMesh);
        this.gravityVfx.push({ mesh: gMesh, ttl: 2.6 });
        callbacks.onShockwave(fieldCenter, 0x9b6bff, radius);
        break;
      }

      case 2: {
        // RIFT PORTAL: Spawn linked entry & exit portal rings
        if (this.activePortal) {
          this.group.remove(this.activePortal.entryMesh);
          this.group.remove(this.activePortal.exitMesh);
        }
        const entryPos = player.pos.clone().addScaledVector(fwd, 2.4);
        entryPos.y = 0;
        const exitPos = player.pos.clone().addScaledVector(fwd, 17.5);
        exitPos.y = 0;

        const pGeo = new THREE.TorusGeometry(1.35, 0.14, 10, 24);
        const entryMat = new THREE.MeshStandardMaterial({
          color: 0x2de2ff,
          emissive: 0x2de2ff,
          emissiveIntensity: 2.6,
        });
        const exitMat = new THREE.MeshStandardMaterial({
          color: 0xff8a2b,
          emissive: 0xff8a2b,
          emissiveIntensity: 2.6,
        });
        const entryMesh = new THREE.Mesh(pGeo, entryMat);
        entryMesh.position.set(entryPos.x, 1.55, entryPos.z);
        entryMesh.rotation.y = player.camYaw;
        const exitMesh = new THREE.Mesh(pGeo, exitMat);
        exitMesh.position.set(exitPos.x, 1.55, exitPos.z);
        exitMesh.rotation.y = player.camYaw;

        this.group.add(entryMesh, exitMesh);
        this.activePortal = {
          entryPos,
          exitPos,
          entryMesh,
          exitMesh,
          ttl: 11,
          teleportCooldown: 0.2,
        };
        callbacks.onShockwave(entryPos, 0x2de2ff, 4.2);
        callbacks.onShockwave(exitPos, 0xff8a2b, 4.2);
        break;
      }

      case 3: {
        // ENERGY PULSE: Radial shockwave pushing enemies & launching debris
        const radius = 12.5;
        for (const d of debris) {
          const delta = d.mesh.position.clone().sub(player.pos);
          const dist = delta.length();
          if (dist < radius && dist > 0.05) {
            delta.normalize();
            const boost = d.liftedTimer > 0 ? 34 : 22; // Combo bonus with Gravity Shift!
            d.liftedTimer = 0;
            d.vel.set(delta.x * boost, 7.5, delta.z * boost);
            d.rotVel.set(5, 6, 4);
            d.thrownByPlayer = true;
          }
        }
        if (enemies) {
          for (const e of enemies.enemies) {
            if (e.dead) continue;
            const delta = e.pos.clone().sub(player.pos);
            delta.y = 0;
            const dist = delta.length();
            if (dist < radius) {
              const dir = dist > 0.05 ? delta.normalize() : fwd;
              const comboDmg = e.liftedTimer > 0 ? 55 : 34;
              const killed = enemies.damageEnemy(e, comboDmg * dmgMult, dir, 18);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        callbacks.onShockwave(player.pos, 0x2de2ff, radius);
        callbacks.onCameraShake(0.35);
        break;
      }

      case 4: {
        // TIME ECHO: Create slow-time dome + rewind player 2.5s
        if (this.activeTimeDome) {
          this.group.remove(this.activeTimeDome.mesh);
        }
        const domePos = player.pos.clone();
        const domeMat = new THREE.MeshBasicMaterial({
          color: 0xffd24c,
          transparent: true,
          opacity: 0.16,
          wireframe: true,
          depthWrite: false,
        });
        const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 18, 12), domeMat);
        domeMesh.position.copy(domePos);
        this.group.add(domeMesh);
        this.activeTimeDome = { pos: domePos, mesh: domeMesh, ttl: 4.8 };

        // Rewind player to ~2.5s ago
        if (player.history.length > 0) {
          const idxBack = Math.max(0, player.history.length - 24);
          const sample = player.history[idxBack];
          player.pos.copy(sample.pos);
          player.hp = Math.min(player.maxHp, Math.max(player.hp, sample.hp));
          player.syncTransform();
        }
        callbacks.onShockwave(player.pos, 0xffd24c, 12);
        break;
      }

      case 5: {
        // PHASE DASH: Instant blink forward + invuln + damage along path
        const startPos = player.pos.clone();
        const dashDist = 11.0;
        const target = player.pos.clone().addScaledVector(fwd, dashDist);
        player.pos.x = target.x;
        player.pos.z = target.z;
        player.invulnTimer = Math.max(player.invulnTimer, 0.55);
        player.syncTransform();

        if (enemies) {
          for (const e of enemies.enemies) {
            if (e.dead) continue;
            // Distance to dash segment
            const mid = startPos.clone().lerp(player.pos, 0.5);
            if (e.pos.distanceTo(mid) < 6.2) {
              const killed = enemies.damageEnemy(e, 26 * dmgMult, fwd, 9);
              if (killed) callbacks.onEnemyKilled(e.kind, e.pos);
            }
          }
        }
        callbacks.onShockwave(startPos, 0x52f7ff, 3.2);
        callbacks.onShockwave(player.pos, 0x52f7ff, 4.4);
        break;
      }

      case 6: {
        // ENERGY SHIELD: Protective barrier absorbing 80 damage & blocking infection
        player.shieldHp = 85;
        player.shieldTimer = 6.5;
        callbacks.onShockwave(player.pos, 0x32f59b, 4.5);
        break;
      }

      case 7: {
        // ARCHITECT: Spawn a solid hard-light platform ahead of player
        const pPos = player.pos.clone().addScaledVector(fwd, 4.2);
        const py = Math.max(1.2, player.pos.y + 1.2);
        const w = 4.4;
        const h = 0.55;
        const d = 4.4;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x39a8ff,
          emissive: 0x2de2ff,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.2,
          metalness: 0.4,
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(pPos.x, py, pPos.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);

        this.architectBlocks.push({
          mesh,
          minX: pPos.x - w * 0.5,
          maxX: pPos.x + w * 0.5,
          minZ: pPos.z - d * 0.5,
          maxZ: pPos.z + d * 0.5,
          topY: py + h * 0.5,
          ttl: 14,
        });
        if (this.architectBlocks.length > 4) {
          const old = this.architectBlocks.shift()!;
          this.group.remove(old.mesh);
        }
        callbacks.onShockwave(new THREE.Vector3(pPos.x, py, pPos.z), 0x63b8ff, 4.5);
        break;
      }

      case 8: {
        // FRACTURE SURGE: Overcharge buff for 8s
        player.surgeTimer = 8.0;
        player.stamina = 100;
        callbacks.onShockwave(player.pos, 0xff8a2b, 9.5);
        callbacks.onCameraShake(0.42);
        break;
      }
    }

    return true;
  }

  public update(
    dt: number,
    player: PlayerController,
    debris: PhysicsDebris[],
    enemies: EnemyManager | null,
    onEnemyKilled: (kind: string, pos: THREE.Vector3) => void,
    onPortalTeleport: () => void
  ): void {
    // Tick cooldowns
    for (let i = 0; i < this.cooldowns.length; i++) {
      if (this.cooldowns[i] > 0) {
        this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
      }
    }

    // Update Architect blocks
    for (let i = this.architectBlocks.length - 1; i >= 0; i--) {
      const b = this.architectBlocks[i];
      b.ttl -= dt;
      if (b.ttl <= 0) {
        this.group.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.architectBlocks.splice(i, 1);
      } else if (b.ttl < 2.0) {
        (b.mesh.material as THREE.MeshStandardMaterial).opacity = (b.ttl / 2.0) * 0.72;
      }
    }

    // Update Rift Portal & Teleportation
    if (this.activePortal) {
      const p = this.activePortal;
      p.ttl -= dt;
      p.teleportCooldown = Math.max(0, p.teleportCooldown - dt);
      p.entryMesh.rotation.z += dt * 3.2;
      p.exitMesh.rotation.z -= dt * 3.2;

      if (p.teleportCooldown <= 0) {
        const dEntry = Math.hypot(player.pos.x - p.entryPos.x, player.pos.z - p.entryPos.z);
        const dExit = Math.hypot(player.pos.x - p.exitPos.x, player.pos.z - p.exitPos.z);
        if (dEntry < 1.65) {
          player.pos.x = p.exitPos.x;
          player.pos.z = p.exitPos.z;
          player.syncTransform();
          p.teleportCooldown = 1.1;
          onPortalTeleport();
        } else if (dExit < 1.65) {
          player.pos.x = p.entryPos.x;
          player.pos.z = p.entryPos.z;
          player.syncTransform();
          p.teleportCooldown = 1.1;
          onPortalTeleport();
        }
      }

      // Redirect moving debris through Rift Portal!
      for (const d of debris) {
        if (d.vel.lengthSq() > 4) {
          const dEntry = Math.hypot(d.mesh.position.x - p.entryPos.x, d.mesh.position.z - p.entryPos.z);
          if (dEntry < 2.0) {
            d.mesh.position.set(p.exitPos.x, Math.max(1.2, d.mesh.position.y), p.exitPos.z);
            d.thrownByPlayer = true;
          }
        }
      }

      if (p.ttl <= 0) {
        this.group.remove(p.entryMesh);
        this.group.remove(p.exitMesh);
        this.activePortal = null;
      }
    }

    // Update Time Echo dome
    if (this.activeTimeDome) {
      this.activeTimeDome.ttl -= dt;
      this.activeTimeDome.mesh.rotation.y += dt * 0.65;
      if (this.activeTimeDome.ttl <= 0) {
        this.group.remove(this.activeTimeDome.mesh);
        (this.activeTimeDome.mesh.material as THREE.Material).dispose();
        this.activeTimeDome = null;
      }
    }

    // Update Gravity Shift VFX
    for (let i = this.gravityVfx.length - 1; i >= 0; i--) {
      const gv = this.gravityVfx[i];
      gv.ttl -= dt;
      gv.mesh.rotation.y += dt * 1.4;
      gv.mesh.rotation.x -= dt * 0.9;
      if (gv.ttl <= 0) {
        this.group.remove(gv.mesh);
        (gv.mesh.material as THREE.Material).dispose();
        this.gravityVfx.splice(i, 1);
      }
    }

    // Physics Debris Simulation + Kinetic Combo Damage
    for (const d of debris) {
      if (d.liftedTimer > 0) {
        d.liftedTimer -= dt;
        d.mesh.position.y = THREE.MathUtils.lerp(d.mesh.position.y, 4.4, Math.min(1, dt * 4));
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        if (d.liftedTimer <= 0) {
          d.vel.y = -18; // Slam!
        }
        continue;
      }

      d.vel.y -= 24 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;

      if (d.mesh.position.y < d.radius) {
        d.mesh.position.y = d.radius;
        if (Math.abs(d.vel.y) > 3.5) {
          d.vel.y = -d.vel.y * 0.32;
        } else {
          d.vel.y = 0;
        }
        d.vel.x *= Math.max(0, 1 - dt * 4.5);
        d.vel.z *= Math.max(0, 1 - dt * 4.5);
        d.rotVel.multiplyScalar(Math.max(0, 1 - dt * 4.5));
        if (d.vel.lengthSq() < 1.5) d.thrownByPlayer = false;
      }

      // Check kinetic debris impact on enemies!
      if (enemies && d.thrownByPlayer && d.vel.lengthSq() > 16) {
        for (const e of enemies.enemies) {
          if (e.dead) continue;
          const dist = Math.hypot(d.mesh.position.x - e.pos.x, d.mesh.position.z - e.pos.z);
          if (dist < e.radius + d.radius + 0.5 && d.mesh.position.y < (e.kind === 'behemoth' ? 7 : 3)) {
            const killed = enemies.damageEnemy(e, e.kind === 'behemoth' ? 68 : 48, d.vel.clone().normalize(), 12);
            d.vel.multiplyScalar(-0.35);
            d.thrownByPlayer = false;
            if (killed) onEnemyKilled(e.kind, e.pos);
            break;
          }
        }
      }
    }
  }
}
