import * as THREE from 'three';
import { cloneModel, type LoadedAssets } from '../core/assets.js';
import { enhancePbrMaterial } from '../core/advancedShaders.js';
import { buildHumanRig } from './humanRig.js';
import type { NetworkEnemySnapshot, PlayableDimensionId } from '../types.js';
import type { ObstacleCylinder } from '../world/havenWorld.js';

export type EnemyKind =
  | 'stalker'
  | 'brute'
  | 'spitter'
  | 'sentinel'
  | 'infected_survivor'
  | 'behemoth'
  | 'architect_vane'
  | 'chorus';

function isBossKind(kind: EnemyKind): boolean {
  return kind === 'behemoth' || kind === 'chorus' || kind === 'architect_vane';
}

export type EnemyVariant =
  | 'standard'
  | 'frost_wraith'
  | 'magma_hound'
  | 'abyss_leech'
  | 'void_phantom'
  | 'apex_raptor'
  | 'war_mech'
  | 'swarm_drone';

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
  oxygenDrain: number;
  ttl: number;
}

export interface BossCallbacks {
  onPlayerHit: (damage: number, infection: number, heavy: boolean, oxygenDrain?: number) => void;
  onBossSlam: (pos: THREE.Vector3, radius: number, color?: number) => void;
  onBossPhase2: (bossPos: THREE.Vector3, label?: string) => void;
  onEnemyRoar: (isBoss: boolean) => void;
  /**
   * Fired when damage originating INSIDE the manager (e.g. Gravity Shift lift fall damage) kills a
   * unit. Without this, such kills skipped handleEnemyKilled: no score, no boss outro, mission stuck.
   */
  onEnemyKilled?: (kind: EnemyKind, pos: THREE.Vector3) => void;
  onBossSignature?: (event: {
    type:
      | 'ice_spikes'
      | 'lava_pillars'
      | 'whirlpool'
      | 'gravity_reverse'
      | 'brood_spawn'
      | 'artillery'
      | 'meteor_call'
      | 'chorus_rift';
    pos: THREE.Vector3;
    targetPos: THREE.Vector3;
    color: number;
  }) => void;
}

export interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  variant: EnemyVariant;
  bossName?: string;
  bossWorldId?: PlayableDimensionId | 'chorus';
  bossTint: number;
  group: THREE.Group;
  model: THREE.Group;
  hpBarBg: THREE.Mesh | null;
  hpBarFill: THREE.Mesh | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  staggerTimer: number;
  radius: number;
  speed: number;
  damage: number;
  infectionGain: number;
  attackCooldown: number;
  attackWindup: number;
  specialCooldown: number;
  blinkCooldown: number;
  evadeCooldown: number;
  recoveryTimer: number;
  guarding: boolean;
  liftedTimer: number;
  hitFlashTimer: number;
  phase2Triggered: boolean;
  phase3Triggered: boolean;
  dead: boolean;
  rescued: boolean;
  koTimer: number;
  strafeSign: number;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  walkPhase: number;
  telegraphRing: THREE.Mesh | null;
  staggerRing: THREE.Mesh | null;
}

const VARIANT_TINTS: Record<EnemyVariant, number> = {
  standard: 0xff2e5b,
  frost_wraith: 0x7cd8ff,
  magma_hound: 0xff5a18,
  abyss_leech: 0x26e5d4,
  void_phantom: 0xb64cff,
  apex_raptor: 0x32f59b,
  war_mech: 0xe8c454,
  swarm_drone: 0xff3b7d,
};

export function getVariantForWorld(worldId: PlayableDimensionId): EnemyVariant {
  switch (worldId) {
    case 'whiteout':
      return 'frost_wraith';
    case 'inferno':
      return 'magma_hound';
    case 'drowning':
      return 'abyss_leech';
    case 'voidfall':
      return 'void_phantom';
    case 'extinction':
      return 'apex_raptor';
    case 'warfront':
      return 'war_mech';
    case 'singularity':
      return 'swarm_drone';
    default:
      return 'standard';
  }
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
  private hpBgGeo = new THREE.PlaneGeometry(1.5, 0.16);
  private hpFillGeo = new THREE.PlaneGeometry(1.46, 0.11);

  constructor(assets: LoadedAssets) {
    this.assets = assets;
    this.group.name = 'EnemyManagerGroup';
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.group.remove(e.group);
      if (e.telegraphRing) this.group.remove(e.telegraphRing);
      if (e.staggerRing) this.group.remove(e.staggerRing);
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
    opts?: {
      id?: number;
      variant?: EnemyVariant;
      name?: string;
      bossWorldId?: PlayableDimensionId | 'chorus';
      tint?: number;
      scale?: number;
      hpMultiplier?: number;
    }
  ): EnemyUnit {
    const variant: EnemyVariant = opts?.variant ?? 'standard';
    const accent = opts?.tint ?? VARIANT_TINTS[variant];
    const g = new THREE.Group();
    let model: THREE.Group;

    if (kind === 'architect_vane') {
      // DR. JULIAN VANE — Realistic Sculpted Human Antagonist Boss (Architect 01)
      const rig = buildHumanRig({
        jacketColor: 0x202430,
        armorColor: 0x151924,
        pantsColor: 0x12151e,
        skinColor: 0xdeb69c,
        hairColor: 0x7c8490,
        leatherColor: 0x161414,
        scarfColor: 0x6b1d30,
        accentColor: 0xff3b7d,
        hairStyle: 'short_swept',
        tacticalGear: true,
        scale: 1.08,
      });
      rig.combatBlade.visible = true;
      rig.gauntletEmitterMat.emissive.setHex(0xff3b7d);
      rig.gauntletEmitterMat.emissiveIntensity = 1.65;
      rig.armL.name = 'ArmL';
      rig.armR.name = 'ArmR';
      rig.legL.name = 'LegL';
      rig.legR.name = 'LegR';
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.028, 8, 28),
        new THREE.MeshStandardMaterial({
          color: 0xff3b7d,
          emissive: 0xff3b7d,
          emissiveIntensity: 1.5,
          roughness: 0.25,
          metalness: 0.6,
        })
      );
      halo.position.set(0, 1.52, -0.34);
      rig.root.add(halo);
      model = rig.root;
    } else if (kind === 'chorus') {
      // THE CHORUS — True Final Boss: Floating Eldritch Fracture-Symbiote Heart
      model = new THREE.Group();
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x1a0414,
        emissive: 0xff1e6b,
        emissiveIntensity: 2.2,
        roughness: 0.15,
        metalness: 0.5,
      });
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0x2de2ff,
        emissive: 0xb64cff,
        emissiveIntensity: 2.0,
        roughness: 0.1,
        metalness: 0.7,
      });
      const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), coreMat);
      heart.position.y = 4.2;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.24, 10, 32), crystalMat);
      ringA.position.y = 4.2;
      ringA.name = 'ArmL';
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.18, 10, 32), coreMat);
      ringB.position.y = 4.2;
      ringB.rotation.x = Math.PI / 2;
      ringB.name = 'ArmR';
      model.add(heart, ringA, ringB);
      // 8 floating reality shards
      for (let s = 0; s < 8; s++) {
        const a = (s / 8) * Math.PI * 2;
        const sh = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 5), s % 2 === 0 ? coreMat : crystalMat);
        sh.position.set(Math.cos(a) * 3.2, 2.2 + (s % 2) * 2.5, Math.sin(a) * 3.2);
        sh.rotation.z = Math.cos(a) * 0.4;
        model.add(sh);
      }
    } else if (kind === 'sentinel') {
      model = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({
        color: variant === 'war_mech' ? 0x3b3526 : 0x222c3c,
        metalness: 0.78,
        roughness: 0.25,
      });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 2.2,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 0), hullMat);
      core.position.y = 2.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.1, 8, 20), eyeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.4;
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.95, 8), hullMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(0, 2.25, 0.72);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), eyeMat);
      eye.position.set(0, 2.45, 0.65);
      model.add(core, ring, cannon, eye);
    } else if (kind === 'infected_survivor') {
      // Infected Vanguard Survivor (can be rescued/purged with [E] / Suppressor!)
      model = cloneModel(this.assets.models.player);
      const aura = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.18, 0),
        new THREE.MeshBasicMaterial({
          color: 0xff2e5b,
          transparent: true,
          opacity: 0.32,
          wireframe: true,
          depthWrite: false,
        })
      );
      aura.position.y = 1.05;
      model.add(aura);
    } else {
      const src =
        kind === 'stalker' || kind === 'spitter'
          ? this.assets.models.stalker
          : kind === 'brute'
            ? this.assets.models.brute
            : this.assets.models.behemoth;
      model = cloneModel(src);

      // Visual world-variant crests/armor accents
      if (kind === 'spitter') {
        const crest = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 0.9, 6),
          new THREE.MeshStandardMaterial({
            color: accent,
            emissive: accent,
            emissiveIntensity: 2.0,
          })
        );
        crest.position.set(0, 1.85, 0);
        model.add(crest);
      } else if (variant !== 'standard' && kind !== 'behemoth') {
        const badgeMat = new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 1.75,
          roughness: 0.2,
        });
        if (variant === 'war_mech' && kind === 'brute') {
          // Frontal armored shield plate!
          const shield = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.1, 0.25), badgeMat);
          shield.position.set(0, 1.35, 0.95);
          model.add(shield);
        } else {
          const halo = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), badgeMat);
          halo.position.set(0, kind === 'brute' ? 2.6 : 1.95, 0);
          model.add(halo);
        }
      }

      if (kind === 'behemoth' && opts) {
        model.scale.setScalar(opts.scale ?? 1.0);
        const crownMat = new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 2.2,
          roughness: 0.2,
        });
        const crown = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 8, 24), crownMat);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 5.4;
        model.add(crown);
      }
    }

    // Apply organic Symbiote Subsurface Scattering (Technique F) + Fresnel Silhouette Rim (Technique I)
    // to every enemy/boss mesh for physical depth and combat readability without neon outlines!
    if (kind !== 'architect_vane') {
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material = obj.material.clone();
          const isOrganic = variant !== 'war_mech' && variant !== 'swarm_drone' && kind !== 'sentinel';
          enhancePbrMaterial(obj.material, {
            subsurface: isOrganic
              ? { color: accent, strength: 0.34, power: 2.8, wrap: 0.4 }
              : undefined,
            fresnel: { color: accent, strength: isOrganic ? 0.26 : 0.3, power: 3.4 },
            volumetricFog: true,
          });
        }
      });
    }

    g.add(model);

    const isBoss = isBossKind(kind);

    // Compact world-space floating HP bar for non-bosses (shown once damaged)
    let hpBarBg: THREE.Mesh | null = null;
    let hpBarFill: THREE.Mesh | null = null;
    if (!isBoss) {
      const bgMat = new THREE.MeshBasicMaterial({
        color: 0x09111c,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color: kind === 'infected_survivor' ? 0xd04cff : 0xff3b5c,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      hpBarBg = new THREE.Mesh(this.hpBgGeo, bgMat);
      hpBarFill = new THREE.Mesh(this.hpFillGeo, fillMat);
      hpBarFill.position.z = 0.01;
      hpBarBg.add(hpBarFill);
      hpBarBg.position.set(0, kind === 'brute' ? 3.2 : 2.55, 0);
      hpBarBg.visible = kind === 'infected_survivor';
      g.add(hpBarBg);
    }

    // Contact shadow
    const shSize = kind === 'architect_vane' ? 1.85 : isBoss ? 6.8 : kind === 'brute' ? 2.4 : 1.45;
    const shGeo = new THREE.PlaneGeometry(shSize, shSize);
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, this.assets.contactShadowMat);
    sh.position.y = 0.03;
    g.add(sh);

    g.position.copy(pos);
    this.group.add(g);

    const hpMult = opts?.hpMultiplier ?? 1.0;
    // Boss vitality bars were tuned down after playtests: the 740-HP Behemoth fell in ~17s of
    // ability spam. Chapter bosses now carry ~1.6x more vitality so fights reach their phases.
    const baseHp =
      kind === 'chorus'
        ? 1760
        : kind === 'architect_vane'
          ? 1480
          : kind === 'behemoth'
            ? 1180
            : kind === 'brute'
              ? variant === 'war_mech'
                ? 185
                : 150
              : kind === 'sentinel'
                ? 96
                : kind === 'spitter'
                  ? 80
                  : kind === 'infected_survivor'
                    ? 110
                    : 64;
    const maxHp = Math.max(12, Math.round(baseHp * hpMult));

    const maxPoise = kind === 'architect_vane' ? 180 : isBoss ? 240 : kind === 'brute' ? 75 : 35;

    let telegraphRing: THREE.Mesh | null = null;
    if (kind === 'brute' || isBoss) {
      const tMat = new THREE.MeshBasicMaterial({
        color: accent,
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

    const assignedId = opts?.id ?? this.nextId++;
    if (assignedId >= this.nextId) this.nextId = assignedId + 1;

    const unit: EnemyUnit = {
      id: assignedId,
      kind,
      variant,
      bossName: opts?.name,
      bossWorldId: opts?.bossWorldId,
      bossTint: accent,
      group: g,
      model,
      hpBarBg,
      hpBarFill,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      poise: maxPoise,
      maxPoise,
      staggerTimer: 0,
      radius: kind === 'architect_vane' ? 1.15 : isBoss ? 3.0 : kind === 'brute' ? 1.2 : 0.78,
      speed:
        kind === 'architect_vane'
          ? 7.2
          : kind === 'chorus'
            ? 5.0
            : kind === 'behemoth'
              ? 4.4
              : kind === 'brute'
                ? 4.8
                : kind === 'sentinel'
                  ? variant === 'swarm_drone'
                    ? 5.4
                    : 3.9
                  : kind === 'spitter'
                    ? 5.8
                    : variant === 'magma_hound' || variant === 'apex_raptor'
                      ? 8.8
                      : 7.7,
      damage:
        kind === 'chorus'
          ? 28
          : kind === 'architect_vane'
            ? 24
            : kind === 'behemoth'
              ? 25
              : kind === 'brute'
                ? 18
                : kind === 'sentinel'
                  ? 13
                  : kind === 'spitter'
                    ? 12
                    : 11,
      infectionGain:
        kind === 'chorus'
          ? 24
          : kind === 'architect_vane'
            ? 14
            : kind === 'behemoth'
              ? 20
              : kind === 'spitter' || kind === 'infected_survivor'
                ? 17
                : kind === 'brute'
                  ? 14
                  : 10,
      attackCooldown: 1.0 + Math.random() * 0.8,
      attackWindup: 0,
      specialCooldown: 5.5 + Math.random() * 2.0,
      blinkCooldown: 3.2 + Math.random() * 2.0,
      evadeCooldown: 2.8,
      recoveryTimer: 0,
      guarding: false,
      liftedTimer: 0,
      hitFlashTimer: 0,
      phase2Triggered: false,
      phase3Triggered: false,
      dead: false,
      rescued: false,
      koTimer: 0,
      strafeSign: Math.random() < 0.5 ? 1 : -1,
      armL: model.getObjectByName('ArmL') ?? null,
      armR: model.getObjectByName('ArmR') ?? null,
      legL: model.getObjectByName('LegL') ?? null,
      legR: model.getObjectByName('LegR') ?? null,
      walkPhase: Math.random() * Math.PI * 2,
      telegraphRing,
      staggerRing: (() => {
        const sMat = new THREE.MeshBasicMaterial({
          color: 0xffd24c,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const sr = new THREE.Mesh(this.telegraphGeo, sMat);
        sr.rotation.x = -Math.PI / 2;
        sr.visible = false;
        this.group.add(sr);
        return sr;
      })(),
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
    hexColor: number,
    oxygenDrain = 0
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
      oxygenDrain,
      ttl: 3.5,
    });
  }

  public spawnCorruptionPool(pos: THREE.Vector3, radius = 3.6, ttl = 7.5, hexColor = 0xa01042): void {
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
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

  public rescueInfectedSurvivor(unit: EnemyUnit): boolean {
    if (unit.dead || unit.kind !== 'infected_survivor') return false;
    unit.dead = true;
    unit.rescued = true;
    unit.koTimer = 0.45;
    return true;
  }

  public damageEnemy(
    unit: EnemyUnit,
    amount: number,
    knockbackDir?: THREE.Vector3,
    knockbackForce = 0,
    poiseDamage = 14,
    isHeavy = false
  ): { killed: boolean; staggered: boolean; guardBroken: boolean; actualDamage: number } {
    if (unit.dead) return { killed: false, staggered: false, guardBroken: false, actualDamage: 0 };

    let mult = unit.staggerTimer > 0 ? 1.65 : unit.recoveryTimer > 0 ? 1.25 : 1.0;
    let guardBroken = false;

    if (unit.guarding && unit.staggerTimer <= 0) {
      if (isHeavy || poiseDamage >= 36) {
        unit.guarding = false;
        unit.poise = 0;
        guardBroken = true;
        mult *= 1.45;
      } else {
        mult *= 0.48;
      }
    }

    if (
      unit.variant === 'war_mech' &&
      unit.kind === 'brute' &&
      !isHeavy &&
      unit.staggerTimer <= 0 &&
      unit.liftedTimer <= 0 &&
      knockbackDir
    ) {
      const enemyFwd = new THREE.Vector3(Math.sin(unit.model.rotation.y), 0, Math.cos(unit.model.rotation.y));
      if (enemyFwd.dot(knockbackDir) < -0.35) {
        mult *= 0.45;
      }
    }

    const actualDamage = Math.max(1, Math.round(amount * mult));
    unit.hp = Math.max(0, unit.hp - actualDamage);
    unit.hitFlashTimer = 0.16;

    let staggered = false;
    if (unit.staggerTimer <= 0) {
      unit.poise -= poiseDamage;
      if (unit.poise <= 0) {
        unit.staggerTimer = isBossKind(unit.kind) ? 2.8 : 2.6;
        unit.poise = unit.maxPoise;
        unit.guarding = false;
        unit.attackWindup = 0;
        if (unit.telegraphRing) unit.telegraphRing.visible = false;
        staggered = true;
      }
    }

    if (unit.hpBarBg && unit.hpBarFill) {
      unit.hpBarBg.visible = true;
      const pct = Math.max(0.001, unit.hp / unit.maxHp);
      unit.hpBarFill.scale.x = pct;
      unit.hpBarFill.position.x = -(1 - pct) * 0.73;
    }

    if (knockbackDir && knockbackForce > 0) {
      const resist = isBossKind(unit.kind)
        ? 0.15
        : unit.kind === 'brute'
          ? 0.45
          : 1.0;
      unit.vel.addScaledVector(knockbackDir, knockbackForce * resist);
    }

    if (unit.hp <= 0) {
      unit.dead = true;
      unit.koTimer = 0.36;
      if (unit.telegraphRing) unit.telegraphRing.visible = false;
      if (unit.staggerRing) unit.staggerRing.visible = false;
      return { killed: true, staggered, guardBroken, actualDamage };
    }
    return { killed: false, staggered, guardBroken, actualDamage };
  }

  /** Finds nearest staggered enemy eligible for a cinematic Execution Finisher. */
  public getExecutableEnemy(playerPos: THREE.Vector3, maxDist = 4.2): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDist = maxDist;
    for (const e of this.enemies) {
      if (e.dead || e.kind === 'infected_survivor' || e.staggerTimer <= 0) continue;
      const isBoss = isBossKind(e.kind);
      if (isBoss && e.hp > e.maxHp * 0.2) continue;
      const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
      if (d < bestDist + e.radius * 0.4) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  public getBoss(): EnemyUnit | null {
    return this.enemies.find((e) => isBossKind(e.kind) && !e.dead) ?? null;
  }

  public getEnemyById(id: number): EnemyUnit | undefined {
    return this.enemies.find((e) => e.id === id && !e.dead);
  }

  public getAliveCount(): number {
    return this.enemies.filter((e) => !e.dead && e.kind !== 'infected_survivor').length;
  }

  public exportSnapshots(): NetworkEnemySnapshot[] {
    return this.enemies
      .filter((e) => !e.dead)
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        variant: e.variant,
        bossName: e.bossName,
        x: Math.round(e.pos.x * 100) / 100,
        y: Math.round(e.pos.y * 100) / 100,
        z: Math.round(e.pos.z * 100) / 100,
        yaw: Math.round(e.model.rotation.y * 100) / 100,
        hp: Math.round(e.hp),
        maxHp: e.maxHp,
        staggered: e.staggerTimer > 0,
        phase2: e.phase2Triggered,
      }));
  }

  public applyNetworkSnapshots(
    snaps: NetworkEnemySnapshot[],
    dt: number,
    cameraPos: THREE.Vector3,
    bossWorldId?: PlayableDimensionId
  ): void {
    const aliveIds = new Set<number>();
    const alpha = 1 - Math.exp(-14 * dt);

    for (const s of snaps) {
      aliveIds.add(s.id);
      let unit = this.enemies.find((e) => e.id === s.id);
      if (!unit) {
        unit = this.spawn(s.kind as EnemyKind, new THREE.Vector3(s.x, s.y, s.z), {
          id: s.id,
          variant: (s.variant as EnemyVariant) ?? 'standard',
          name: s.bossName,
          bossWorldId: s.kind === 'chorus' ? 'chorus' : bossWorldId,
        });
        unit.maxHp = s.maxHp;
      }
      unit.dead = false;
      unit.hp = s.hp;
      unit.maxHp = s.maxHp;
      unit.staggerTimer = s.staggered ? 0.5 : 0;
      unit.phase2Triggered = Boolean(s.phase2);
      unit.pos.x = THREE.MathUtils.lerp(unit.pos.x, s.x, alpha);
      unit.pos.y = THREE.MathUtils.lerp(unit.pos.y, s.y, alpha);
      unit.pos.z = THREE.MathUtils.lerp(unit.pos.z, s.z, alpha);
      unit.model.rotation.y = s.yaw;
      unit.group.position.copy(unit.pos);
      if (unit.hpBarBg && unit.hpBarFill) {
        unit.hpBarBg.visible = unit.hp < unit.maxHp;
        const pct = Math.max(0.001, unit.hp / Math.max(1, unit.maxHp));
        unit.hpBarFill.scale.x = pct;
        unit.hpBarFill.position.x = -(1 - pct) * 0.73;
        unit.hpBarBg.lookAt(cameraPos);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!aliveIds.has(e.id)) {
        this.group.remove(e.group);
        if (e.telegraphRing) this.group.remove(e.telegraphRing);
        this.enemies.splice(i, 1);
      }
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    timeSlowPos: THREE.Vector3 | null,
    obstacles: ObstacleCylinder[],
    arenaHalf: number,
    callbacks: BossCallbacks,
    getGroundY?: (x: number, z: number) => number,
    difficulty?: { damageMult: number; aggression: number; maxAttackers: number; telegraphMult?: number }
  ): void {
    const dmgMult = difficulty?.damageMult ?? 1.0;
    const aggr = difficulty?.aggression ?? 1.0;
    const maxAtk = difficulty?.maxAttackers ?? 2;
    // Difficulty-scaled telegraph window: PROTOCOL I gives 35% longer wind-ups, PROTOCOL IV 26% shorter.
    const teleMult = difficulty?.telegraphMult ?? 1.0;

    // Update Symbiote corruption / magma pools
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.ttl -= dt;
      const dist = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
      if (dist < p.radius && playerPos.y < 1.0) {
        callbacks.onPlayerHit(7 * dmgMult * dt, 16 * dt, false);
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
        callbacks.onPlayerHit(Math.round(pr.damage * dmgMult), pr.infection, false, pr.oxygenDrain);
        pr.ttl = 0;
      }
      if (pr.ttl <= 0 || pr.pos.y < 0.1) {
        this.group.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    let attackTokens = maxAtk;

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        e.koTimer -= dt;
        const frac = Math.max(0.01, e.koTimer / (e.rescued ? 0.45 : 0.36));
        if (e.rescued) {
          e.group.position.y += dt * 2.5;
        } else {
          e.model.rotation.x = (1 - frac) * 1.45;
        }
        e.group.scale.setScalar(frac);
        if (e.koTimer <= 0) {
          this.group.remove(e.group);
          if (e.telegraphRing) this.group.remove(e.telegraphRing);
          if (e.staggerRing) this.group.remove(e.staggerRing);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.hpBarBg && e.hpBarBg.visible) {
        e.hpBarBg.lookAt(cameraPos);
      }

      let timeScale = 1.0;
      if (timeSlowPos && e.pos.distanceTo(timeSlowPos) < 15) {
        timeScale = 0.25;
      }
      const edt = dt * timeScale;
      const groundY = getGroundY ? getGroundY(e.pos.x, e.pos.z) : 0;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const fl = e.hitFlashTimer / 0.16;
        e.group.scale.set(1 + fl * 0.06, 1 - fl * 0.04, 1 + fl * 0.06);
        e.model.rotation.x = -fl * 0.26;
      } else {
        e.group.scale.set(1, 1, 1);
      }

      // Stagger state (posture broken — visibly kneeling with golden execution ring!)
      if (e.staggerTimer > 0) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
        e.model.rotation.x = -0.34 + Math.sin(e.staggerTimer * 14) * 0.05;
        if (e.staggerRing) {
          e.staggerRing.visible = true;
          e.staggerRing.position.set(e.pos.x, groundY + 0.1, e.pos.z);
          const sRad = e.radius * (1.35 + Math.sin(e.staggerTimer * 10) * 0.12);
          e.staggerRing.scale.set(sRad, sRad, 1);
        }
        e.group.position.copy(e.pos);
        continue;
      } else {
        if (e.staggerRing) e.staggerRing.visible = false;
        if (e.hitFlashTimer <= 0) e.model.rotation.x = 0;
      }

      if (e.recoveryTimer > 0) {
        e.recoveryTimer = Math.max(0, e.recoveryTimer - edt);
        e.model.rotation.x = 0.22 * (e.recoveryTimer / 0.9);
      }
      e.evadeCooldown = Math.max(0, e.evadeCooldown - edt);

      if (e.liftedTimer > 0) {
        e.liftedTimer -= dt;
        const targetY = groundY + (isBossKind(e.kind) ? 2.0 : 4.2);
        e.pos.y = THREE.MathUtils.lerp(e.pos.y, targetY, Math.min(1, dt * 5));
        e.model.rotation.x = Math.sin(e.liftedTimer * 7) * 0.25;
        if (e.liftedTimer <= 0) {
          e.vel.y = -20;
          e.model.rotation.x = 0;
        }
        e.group.position.copy(e.pos);
        continue;
      }

      if (e.pos.y > groundY + 0.05 || e.vel.y !== 0) {
        e.vel.y -= 28 * dt;
        e.pos.y += e.vel.y * dt;
        if (e.pos.y <= groundY) {
          if (e.vel.y < -12) {
            const fallRes = this.damageEnemy(e, isBossKind(e.kind) ? 52 : 36, undefined, 0, 28);
            if (fallRes.killed) callbacks.onEnemyKilled?.(e.kind, e.pos.clone());
            if (e.dead) continue;
          }
          e.pos.y = groundY;
          e.vel.y = 0;
        }
      } else {
        e.pos.y = THREE.MathUtils.lerp(e.pos.y, groundY, Math.min(1, dt * 14));
      }

      const isBoss = isBossKind(e.kind);

      // Boss Phase Transitions
      if (e.kind === 'architect_vane' && !e.phase2Triggered && e.hp < e.maxHp * 0.65) {
        e.phase2Triggered = true;
        e.speed *= 1.18;
        callbacks.onBossPhase2(
          e.pos.clone(),
          'DR. JULIAN VANE: "You fight for eight fragments, Kael—I am fighting for the whole!"'
        );
      } else if (e.kind === 'architect_vane' && !e.phase3Triggered && e.hp < e.maxHp * 0.3) {
        e.phase3Triggered = true;
        e.speed *= 1.14;
        callbacks.onBossPhase2(
          e.pos.clone(),
          'DR. JULIAN VANE: "Forgive me, Kael... Elena is waiting on the other side of the seam!"'
        );
      } else if (isBoss && !e.phase2Triggered && e.hp < e.maxHp * 0.55) {
        e.phase2Triggered = true;
        e.speed *= 1.24;
        callbacks.onBossPhase2(e.pos.clone(), `${e.bossName ?? 'APEX BOSS'} ENRAGED — PHASE 2!`);
      } else if (isBoss && e.kind !== 'chorus' && !e.phase3Triggered && e.hp < e.maxHp * 0.25) {
        // Every chapter boss now has a desperate final phase below 25% vitality instead of
        // flipping straight from phase 2 to dead.
        e.phase3Triggered = true;
        e.speed *= 1.14;
        callbacks.onBossPhase2(e.pos.clone(), `${e.bossName ?? 'APEX BOSS'} — FINAL PHASE!`);
      }
      if (e.kind === 'chorus' && !e.phase3Triggered && e.hp < e.maxHp * 0.25) {
        e.phase3Triggered = true;
        e.speed *= 1.18;
        callbacks.onBossPhase2(e.pos.clone(), 'THE CHORUS — FINAL CONVERGENCE PHASE!');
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

      e.attackCooldown = Math.max(0, e.attackCooldown - edt * aggr);
      e.specialCooldown = Math.max(0, e.specialCooldown - edt * aggr);
      e.blinkCooldown = Math.max(0, e.blinkCooldown - edt * aggr);

      // Variant & Architect Vane Special Mobility (dimensional step!)
      if (
        (e.kind === 'architect_vane' || (!isBoss && (e.variant === 'frost_wraith' || e.variant === 'void_phantom'))) &&
        e.blinkCooldown <= 0 &&
        dist > (e.kind === 'architect_vane' ? 7.5 : 6) &&
        dist < 26
      ) {
        e.blinkCooldown = e.kind === 'architect_vane' ? (e.phase2Triggered ? 3.4 : 4.8) : 4.8;
        const side = Math.random() < 0.5 ? 1 : -1;
        e.pos.x = THREE.MathUtils.clamp(playerPos.x + perp.x * 4.2 * side - dir.x * 3.2, -arenaHalf, arenaHalf);
        e.pos.z = THREE.MathUtils.clamp(playerPos.z + perp.z * 4.2 * side - dir.z * 3.2, -arenaHalf, arenaHalf);
        if (e.kind === 'architect_vane') {
          callbacks.onBossSlam(e.pos.clone(), 4.2, 0xff3b7d);
        }
      }

      // Unique World Boss Signature Attacks!
      if (isBoss && e.specialCooldown <= 0 && dist < 44) {
        e.specialCooldown = e.phase3Triggered ? 4.6 : e.phase2Triggered ? 6.0 : 8.0;
        const bWorld = e.bossWorldId ?? (e.kind === 'chorus' ? 'chorus' : 'impact');
        if (e.kind === 'architect_vane') {
          callbacks.onBossSignature?.({
            type: e.phase3Triggered ? 'chorus_rift' : e.phase2Triggered ? 'gravity_reverse' : 'artillery',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0xff3b7d,
          });
        } else if (bWorld === 'whiteout') {
          callbacks.onBossSignature?.({
            type: 'ice_spikes',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0x7cd8ff,
          });
        } else if (bWorld === 'inferno') {
          callbacks.onBossSignature?.({
            type: 'lava_pillars',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0xff4824,
          });
        } else if (bWorld === 'drowning') {
          callbacks.onBossSignature?.({
            type: 'whirlpool',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0x26c6ff,
          });
        } else if (bWorld === 'voidfall') {
          callbacks.onBossSignature?.({
            type: 'gravity_reverse',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0xb64cff,
          });
        } else if (bWorld === 'extinction') {
          callbacks.onBossSignature?.({
            type: 'brood_spawn',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0x32f59b,
          });
        } else if (bWorld === 'warfront') {
          callbacks.onBossSignature?.({
            type: 'artillery',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0xe8c454,
          });
        } else if (bWorld === 'chorus') {
          callbacks.onBossSignature?.({
            type: 'chorus_rift',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: 0xff1e6b,
          });
        } else {
          callbacks.onBossSignature?.({
            type: 'meteor_call',
            pos: e.pos.clone(),
            targetPos: playerPos.clone(),
            color: e.bossTint,
          });
        }
      }

      // Spin Chorus rings smoothly
      if (e.kind === 'chorus') {
        if (e.armL) e.armL.rotation.z += edt * 1.4;
        if (e.armR) e.armR.rotation.y -= edt * 1.9;
      }

      // Distinct Behavior Policies per Archetype
      if (e.kind === 'spitter' || e.kind === 'sentinel') {
        const idealMin = e.kind === 'sentinel' ? 11 : 10;
        const idealMax = e.kind === 'sentinel' ? 20 : 17;
        if (dist > idealMax) {
          e.pos.x += (dir.x * 0.8 + perp.x * 0.4) * e.speed * edt;
          e.pos.z += (dir.z * 0.8 + perp.z * 0.4) * e.speed * edt;
        } else if (dist < idealMin) {
          e.pos.x += (-dir.x * 0.7 + perp.x * 0.6) * e.speed * edt;
          e.pos.z += (-dir.z * 0.7 + perp.z * 0.6) * e.speed * edt;
        } else {
          e.pos.x += perp.x * e.speed * 0.65 * edt;
          e.pos.z += perp.z * e.speed * 0.65 * edt;
        }
        e.walkPhase += edt * 8;
        if (e.kind === 'sentinel') {
          e.model.position.y = Math.sin(e.walkPhase * 0.5) * 0.25;
        }
        if (dist < 28 && e.attackCooldown <= 0 && attackTokens > 0) {
          attackTokens--;
          const origin = new THREE.Vector3(e.pos.x, e.kind === 'sentinel' ? 2.3 : 1.5, e.pos.z);
          const aimTarget = new THREE.Vector3(playerPos.x, playerPos.y + 1.0, playerPos.z);
          this.spawnProjectile(
            origin,
            aimTarget,
            e.kind === 'sentinel' ? 22 : 17,
            e.damage,
            e.infectionGain,
            e.bossTint,
            e.variant === 'abyss_leech' ? 14 : 0
          );
          e.attackCooldown = e.variant === 'swarm_drone' ? 1.45 : e.kind === 'sentinel' ? 2.0 : 2.3;
        }
      } else {
        const attackRange =
          e.kind === 'architect_vane' ? 4.4 : isBoss ? 9.2 : e.kind === 'brute' ? 3.8 : 2.4;

        if (e.attackWindup > 0) {
          e.attackWindup -= edt;
          if (e.telegraphRing) {
            e.telegraphRing.visible = true;
            const slamRadius = e.kind === 'architect_vane' ? 6.5 : isBoss ? 12.0 : 5.0;
            e.telegraphRing.position.set(e.pos.x, groundY + 0.09, e.pos.z);
            e.telegraphRing.scale.set(slamRadius, slamRadius, 1);
          }
          if (e.kind !== 'chorus') {
            if (e.armL) e.armL.rotation.x = -2.1;
            if (e.armR) e.armR.rotation.x = -2.1;
          }

          if (e.attackWindup <= 0) {
            if (e.telegraphRing) e.telegraphRing.visible = false;
            if (isBoss) {
              const slamRad = e.kind === 'architect_vane' ? 6.5 : 12.0;
              callbacks.onBossSlam(e.pos.clone(), slamRad, e.bossTint);
              if (e.kind !== 'architect_vane') {
                const poolPos = e.pos.clone().addScaledVector(dir, Math.min(dist, 9));
                this.spawnCorruptionPool(poolPos, 3.8, 7.5, e.bossTint);
              } else {
                e.vel.addScaledVector(dir, 10.5);
              }
              if (e.phase2Triggered || e.kind === 'architect_vane') {
                const count = e.phase3Triggered ? 2 : 1;
                for (let b = -count; b <= count; b++) {
                  const spreadDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), b * 0.28);
                  this.spawnProjectile(
                    new THREE.Vector3(e.pos.x, e.kind === 'architect_vane' ? 1.55 : 2.8, e.pos.z),
                    e.pos.clone().addScaledVector(spreadDir, 18).setY(1.1),
                    e.kind === 'architect_vane' ? 23 : 20,
                    16,
                    12,
                    e.bossTint
                  );
                }
              }
              if (dist < slamRad && playerPos.y < 1.8) {
                callbacks.onPlayerHit(Math.round(e.damage * dmgMult), e.infectionGain, true);
              }
              e.attackCooldown = e.kind === 'architect_vane'
                ? e.phase2Triggered
                  ? 1.55
                  : 2.1
                : e.phase2Triggered
                  ? 2.0
                  : 2.8;
            } else if (e.kind === 'brute') {
              callbacks.onBossSlam(e.pos.clone(), 5.0, e.bossTint);
              if (dist < 5.0 && playerPos.y < 1.4) {
                callbacks.onPlayerHit(Math.round(e.damage * dmgMult), e.infectionGain, true);
              }
              e.recoveryTimer = 0.85;
              e.attackCooldown = 2.4;
            }
          }
        } else if (e.recoveryTimer <= 0) {
          if (e.telegraphRing) e.telegraphRing.visible = false;
          e.guarding =
            (e.kind === 'brute' || e.kind === 'architect_vane') &&
            dist > 3.6 &&
            dist < 12 &&
            e.attackCooldown > 0.6;
          if (e.guarding) {
            if (e.armL) e.armL.rotation.x = -1.35;
            if (e.armR) e.armR.rotation.x = -1.35;
          }

          if (
            (e.kind === 'stalker' || e.kind === 'architect_vane') &&
            e.hitFlashTimer > 0.08 &&
            e.evadeCooldown <= 0 &&
            dist < 6.5
          ) {
            e.evadeCooldown = e.kind === 'architect_vane' ? 3.1 : 3.8;
            e.strafeSign *= -1;
            e.vel.addScaledVector(perp, 11.5);
          }

          if (dist > attackRange * 0.85) {
            const flankWeight =
              (e.kind === 'stalker' || e.kind === 'infected_survivor' || e.kind === 'architect_vane') &&
              dist < 12
                ? attackTokens <= 0
                  ? 0.95
                  : 0.42
                : 0;
            const forwardWeight = attackTokens <= 0 && dist < 6.5 && !isBoss ? 0.15 : 1.0;
            const moveMult = e.guarding ? 0.65 : 1.0;
            e.pos.x += (dir.x * forwardWeight + perp.x * flankWeight) * e.speed * moveMult * edt;
            e.pos.z += (dir.z * forwardWeight + perp.z * flankWeight) * e.speed * moveMult * edt;
            e.walkPhase += edt * (e.kind === 'stalker' || e.kind === 'architect_vane' ? 11 : 6.5);
            const sw = Math.sin(e.walkPhase) * 0.55;
            if (e.kind !== 'chorus') {
              if (e.legL) e.legL.rotation.x = sw;
              if (e.legR) e.legR.rotation.x = -sw;
              if (!e.guarding) {
                if (e.armL) e.armL.rotation.x = -sw * 0.7;
                if (e.armR) e.armR.rotation.x = sw * 0.7;
              }
            }
          }

          if (dist <= attackRange && e.attackCooldown <= 0 && (attackTokens > 0 || isBoss)) {
            if (!isBoss) attackTokens--;
            e.guarding = false;
            if (e.kind === 'stalker' || e.kind === 'infected_survivor') {
              callbacks.onPlayerHit(
                Math.round(e.damage * dmgMult),
                e.infectionGain,
                false,
                e.variant === 'abyss_leech' ? 12 : 0
              );
              callbacks.onEnemyRoar(false);
              if (e.variant === 'magma_hound') {
                this.spawnCorruptionPool(e.pos.clone(), 2.2, 4.0, 0xff4818);
              }
              e.attackCooldown = 1.35;
              if (e.armR) e.armR.rotation.x = -1.6;
            } else {
              e.attackWindup = (e.kind === 'architect_vane' ? 0.62 : isBoss ? 0.92 : 0.72) * teleMult;
              callbacks.onEnemyRoar(isBoss);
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
