import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  deleteState,
  loadState,
  registerAutoSave,
  saveState,
  setTouchControls,
} from '@pillowfort/web-kit/platform';

import { DEFAULT_SAVE } from './core/data.js';
import { createSkyDome, loadAllAssets, type LoadedAssets } from './core/assets.js';
import { warmupShaders } from './core/shaderWarmup.js';
import { SoundSystem } from './audio/sound.js';
import { createHavenWorld, type HavenWorldContext } from './world/havenWorld.js';
import { createImpactWorld, type ImpactWorldContext } from './world/impactWorld.js';
import { PlayerController } from './entities/player.js';
import { EnemyManager } from './entities/enemies.js';
import { FractureAbilitySystem } from './abilities/fractureAbilities.js';
import { HudManager } from './ui/hud.js';
import type {
  EvolutionPath,
  GameSettings,
  MissionPhase,
  MultiplayerTransport,
  SaveData,
  ScreenState,
  WorldId,
} from './types.js';

const SAVE_KEY = 'afterzero_save_v1';

/** Local prototype implementation of the modular multiplayer interface. */
class LocalMultiplayerPrototype implements MultiplayerTransport {
  public readonly mode = 'local_prototype' as const;
  public isConnected(): boolean {
    return false;
  }
  public broadcastPlayerState(): void {
    // Ready for future WebSocket / WebRTC transport binding
  }
  public broadcastAbilityCast(): void {
    // Ready for future cooperative ability-combo sync
  }
}

class AfterzeroGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sky: { mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  private fog: THREE.FogExp2;

  private assets!: LoadedAssets;
  private sound = new SoundSystem();
  private hud!: HudManager;
  private player!: PlayerController;
  private abilities = new FractureAbilitySystem();
  private enemies!: EnemyManager;

  private havenWorld!: HavenWorldContext;
  private impactWorld!: ImpactWorldContext;
  private multiplayer: MultiplayerTransport = new LocalMultiplayerPrototype();

  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private screen: ScreenState = 'title';
  private activeWorld: WorldId = 'haven';
  private missionPhase: MissionPhase = 'haven_explore';

  private score = 0;
  private elapsed = 0;
  private camShake = 0;
  private meteorTimer = 4.0;
  private waveSpawnTimer = 5.0;
  private timer = new THREE.Timer();

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private jumpPressed = false;
  private currentInteractAction: (() => void) | null = null;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#1c2a3e', 0.0068);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      360
    );

    // Balanced 3-point world lighting (kept constant to prevent shader recompiles)
    this.hemiLight = new THREE.HemisphereLight(0x8bc8ff, 0x2a3345, 1.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.4);
    this.sunLight.position.set(28, 46, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 130;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x4fc3ff, 0.72);
    this.rimLight.position.set(-28, 22, -26);
    this.scene.add(this.rimLight);

    // Atmospheric Gradient Sky Dome
    this.sky = createSkyDome('#0f2242', '#355c7d', '#111824');
    this.scene.add(this.sky.mesh);

    // Single EffectComposer pipeline with disciplined selective bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.34,
      0.42,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  public async init(): Promise<void> {
    this.hud = new HudManager({
      onPlayHaven: () => this.enterWorld('haven'),
      onDeployImpact: () => this.enterWorld('impact'),
      onSelectPath: (path) => this.selectEvolutionPath(path),
      onUpdateSettings: (patch) => this.updateSettings(patch),
      onResetSave: () => void this.resetSave(),
      onToggleMute: () => {
        const muted = this.sound.toggleMute();
        this.save.settings.muted = muted;
        void this.persistSave();
        return muted;
      },
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onReturnToMenu: () => this.returnToTitle(),
      onRetryImpact: () => this.enterWorld('impact'),
      onCastAbility: (slot) => {
        if (this.screen === 'playing') this.castAbility(slot);
      },
      onInteractClick: () => {
        if (this.currentInteractAction) this.currentInteractAction();
      },
      onUiClick: () => {
        this.sound.unlock();
        this.sound.playUiClick();
      },
    });

    // Hydrate saved progression defensively
    await this.hydrateSave();

    // Load 3D assets and BGM in parallel
    const [loadedAssets] = await Promise.all([loadAllAssets(), this.sound.preload()]);
    this.assets = loadedAssets;

    this.player = new PlayerController(this.assets);
    this.enemies = new EnemyManager(this.assets);
    this.havenWorld = createHavenWorld(this.assets);
    this.impactWorld = createImpactWorld(this.assets);

    this.scene.add(this.player.group);
    this.scene.add(this.abilities.group);
    this.scene.add(this.enemies.group);
    this.scene.add(this.havenWorld.group);
    this.scene.add(this.impactWorld.group);
    this.impactWorld.group.visible = false;

    this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
    this.applyWorldAtmosphere('haven');
    this.updateCamera(0.016);

    // Async WebGL2 shader warm-up behind the loading gate
    await warmupShaders({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      composer: this.composer,
      textures: [
        this.assets.textures.havenFloor,
        this.assets.textures.impactGround,
        this.assets.textures.buildingFacade,
      ],
    });

    this.bindEvents();
    this.registerWindowHandle();
    registerAutoSave(() => ({ [SAVE_KEY]: this.save }), { intervalMs: 12000 });

    this.hud.setSaveData(this.save);
    this.hud.setReady();
    this.hud.showMainMenu();
    this.syncWindowState();

    this.timer.reset();
    requestAnimationFrame((t) => this.loop(t));
  }

  private async hydrateSave(): Promise<void> {
    try {
      const raw = await loadState<Partial<SaveData> | null>(SAVE_KEY, null);
      if (raw && typeof raw === 'object') {
        this.save = {
          ...structuredClone(DEFAULT_SAVE),
          ...raw,
          level: Number.isFinite(raw.level) && (raw.level as number) >= 1 ? (raw.level as number) : 1,
          xp: Number.isFinite(raw.xp) && (raw.xp as number) >= 0 ? (raw.xp as number) : 0,
          highScore: Number.isFinite(raw.highScore) ? (raw.highScore as number) : 0,
          relaysStabilizedTotal: Number.isFinite(raw.relaysStabilizedTotal)
            ? (raw.relaysStabilizedTotal as number)
            : 0,
          bossesDefeated: Number.isFinite(raw.bossesDefeated) ? (raw.bossesDefeated as number) : 0,
          settings: {
            ...DEFAULT_SAVE.settings,
            ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
          },
        };
      }
    } catch {
      this.save = structuredClone(DEFAULT_SAVE);
    }
    this.applySettings(this.save.settings);
  }

  private async persistSave(): Promise<void> {
    try {
      await saveState(SAVE_KEY, this.save);
    } catch {
      // ignore storage errors
    }
  }

  private async resetSave(): Promise<void> {
    this.save = structuredClone(DEFAULT_SAVE);
    this.applySettings(this.save.settings);
    this.hud.setSaveData(this.save);
    try {
      await deleteState(SAVE_KEY);
    } catch {
      // ignore
    }
  }

  private applySettings(s: GameSettings): void {
    this.sound.setMuted(s.muted);
    this.sound.setVolumes(s.bgmVolume, s.sfxVolume);
    this.camera.fov = THREE.MathUtils.clamp(s.fov, 50, 85);
    this.camera.updateProjectionMatrix();
    this.bloomPass.strength = s.bloomEnabled ? 0.34 : 0.0;
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.save.settings = { ...this.save.settings, ...patch };
    this.applySettings(this.save.settings);
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private selectEvolutionPath(path: EvolutionPath): void {
    this.save.evolutionPath = path;
    this.player.applyPathStats(path);
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private awardXpAndScore(xpGain: number, scoreGain: number): void {
    this.score += scoreGain;
    this.save.xp += xpGain;
    while (this.save.xp >= this.save.level * 500) {
      this.save.xp -= this.save.level * 500;
      this.save.level++;
      this.hud.showAlert(`LEVEL UP! VANGUARD LEVEL ${this.save.level}`, 2.6);
    }
    if (this.score > this.save.highScore) {
      this.save.highScore = Math.floor(this.score);
    }
    this.hud.setSaveData(this.save);
  }

  private applyWorldAtmosphere(world: 'haven' | 'impact'): void {
    if (world === 'haven') {
      this.sky.material.uniforms.uZenith.value.set('#0e2244');
      this.sky.material.uniforms.uHorizon.value.set('#386285');
      this.sky.material.uniforms.uGround.value.set('#101824');
      this.fog.color.set('#20344c');
      this.fog.density = 0.0065;
      this.hemiLight.color.setHex(0x94d2ff);
      this.hemiLight.groundColor.setHex(0x283447);
      this.hemiLight.intensity = 1.4;
      this.sunLight.color.setHex(0xfff0db);
      this.sunLight.intensity = 2.4;
      this.rimLight.color.setHex(0x2de2ff);
    } else {
      this.sky.material.uniforms.uZenith.value.set('#1e121e');
      this.sky.material.uniforms.uHorizon.value.set('#8f3d22');
      this.sky.material.uniforms.uGround.value.set('#180f12');
      this.fog.color.set('#4c241b');
      this.fog.density = 0.0085;
      this.hemiLight.color.setHex(0xffb48a);
      this.hemiLight.groundColor.setHex(0x2d1f26);
      this.hemiLight.intensity = 1.3;
      this.sunLight.color.setHex(0xffc99e);
      this.sunLight.intensity = 2.55;
      this.rimLight.color.setHex(0xff6b2e);
    }
  }

  public enterWorld(world: 'haven' | 'impact'): void {
    this.sound.unlock();
    this.activeWorld = world;
    this.screen = 'playing';
    this.abilities.clearWorldEffects();
    this.enemies.clear();

    if (world === 'haven') {
      this.havenWorld.group.visible = true;
      this.impactWorld.group.visible = false;
      this.missionPhase = 'haven_explore';
      this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
      this.applyWorldAtmosphere('haven');
      this.sound.playBgm('bgm_haven');
      this.hud.showAlert('THE LAST HAVEN // CENTRAL SANCTUARY', 2.4);
    } else {
      // Rebuild fresh Impact world state cleanly
      this.scene.remove(this.impactWorld.group);
      this.impactWorld = createImpactWorld(this.assets);
      this.scene.add(this.impactWorld.group);
      this.havenWorld.group.visible = false;
      this.impactWorld.group.visible = true;

      this.missionPhase = 'impact_relays';
      this.score = 0;
      this.meteorTimer = 3.5;
      this.waveSpawnTimer = 4.0;
      this.player.resetForWorld(new THREE.Vector3(0, 0, 44), this.save.evolutionPath, true);
      this.applyWorldAtmosphere('impact');
      this.sound.playBgm('bgm_impact');
      this.hud.showAlert('CHAPTER 1: THE FALLING WORLD — STABILIZE 3 RELAYS', 3.4);

      // Spawn initial Symbiote defenders near relays
      this.enemies.spawn('stalker', new THREE.Vector3(-28, 0, -14));
      this.enemies.spawn('stalker', new THREE.Vector3(-34, 0, -24));
      this.enemies.spawn('brute', new THREE.Vector3(0, 0, -34));
      this.enemies.spawn('stalker', new THREE.Vector3(28, 0, -14));
    }

    this.hud.showGameplayHud();
    this.enableTouchControls(true);
    this.syncWindowState();
  }

  private enableTouchControls(active: boolean): void {
    if (!active) {
      setTouchControls(null);
      return;
    }
    setTouchControls({
      dpad: 'wasd',
      a: { label: 'ATK', key: 'KeyJ' },
      b: { label: 'JUMP', key: 'Space' },
      x: { label: 'DASH', key: 'Digit5' },
      y: { label: 'PULSE', key: 'Digit3' },
      look: (dx, dy) => {
        if (this.screen !== 'playing') return;
        const sens = 0.0045 * this.save.settings.mouseSensitivity;
        this.player.camYaw -= dx * sens;
        this.player.camPitch = THREE.MathUtils.clamp(this.player.camPitch + dy * sens, -0.25, 0.95);
      },
    });
  }

  private pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.hud.openPauseModal(this.activeWorld);
    this.syncWindowState();
  }

  private resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.hud.closeModal();
    this.enableTouchControls(true);
    this.syncWindowState();
  }

  private returnToTitle(): void {
    this.screen = 'title';
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.havenWorld.group.visible = true;
    this.impactWorld.group.visible = false;
    this.activeWorld = 'haven';
    this.applyWorldAtmosphere('haven');
    this.hud.showMainMenu();
    this.syncWindowState();
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  private performPrimaryAttack(): void {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen()) return;
    if (!this.player.triggerPrimaryAttack()) return;

    this.sound.playAttack(this.player.comboStep);
    const dmgMult = this.player.getDamageMultiplier(this.save.evolutionPath);
    const baseDmg = 24 * dmgMult;
    const fwd = this.player.getForwardDirection();
    const attackCenter = this.player.pos.clone().addScaledVector(fwd, 2.2);

    // Hit nearby physics debris
    const debris = this.activeWorld === 'haven' ? this.havenWorld.debris : this.impactWorld.debris;
    for (const d of debris) {
      if (d.mesh.position.distanceTo(attackCenter) < 3.4) {
        d.vel.addScaledVector(fwd, 14);
        d.vel.y = Math.max(d.vel.y, 4.5);
        d.rotVel.set(3, 4, 2);
        d.thrownByPlayer = true;
      }
    }

    // Hit enemies in arc
    if (this.activeWorld === 'impact') {
      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.pos.x - attackCenter.x, e.pos.z - attackCenter.z);
        if (dist < e.radius + 3.0) {
          // Weak-point crit bonus on Boss when airborne or hitting front core
          const isBossCrit = e.kind === 'behemoth' && (this.player.pos.y > 0.7 || e.liftedTimer > 0);
          const dmg = isBossCrit ? baseDmg * 1.85 : baseDmg;
          const killed = this.enemies.damageEnemy(e, dmg, fwd, 9);
          this.sound.playHit(isBossCrit);
          this.camShake = Math.max(this.camShake, isBossCrit ? 0.25 : 0.12);

          // Symbiote life-steal when corrupted or Symbiote path
          if (this.save.evolutionPath === 'symbiote' || this.player.getInfectionStage() >= 4) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
          }

          if (killed) this.handleEnemyKilled(e.kind, e.pos);
        }
      }
    }
  }

  public castAbility(slot: number): boolean {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen()) return false;
    const debris = this.activeWorld === 'haven' ? this.havenWorld.debris : this.impactWorld.debris;
    const ok = this.abilities.cast(
      slot,
      this.player,
      this.save.evolutionPath,
      debris,
      this.activeWorld === 'impact' ? this.enemies : null,
      {
        onSound: (s) => this.sound.playAbility(s),
        onShockwave: (pos, color, maxRadius) => {
          if (this.activeWorld === 'impact') {
            this.impactWorld.spawnShockwave(pos, color, maxRadius);
          }
        },
        onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
        onCameraShake: (amt) => {
          this.camShake = Math.max(this.camShake, amt);
        },
      }
    );
    if (ok) {
      this.multiplayer.broadcastAbilityCast(slot, {
        x: this.player.pos.x,
        y: this.player.pos.y,
        z: this.player.pos.z,
      });
    }
    return ok;
  }

  private purgeInfection(): void {
    if (this.screen !== 'playing') return;
    if (this.player.infection <= 1 || this.player.energy < 30) return;
    this.player.energy -= 30;
    this.player.infection = Math.max(0, this.player.infection - 45);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
    this.sound.playPurge();
    if (this.activeWorld === 'impact') {
      this.impactWorld.spawnShockwave(this.player.pos, 0x32f59b, 6.0);
    }
    this.hud.showAlert('FRACTURE PURGE — SYMBIOTE SUPPRESSED', 1.8);
  }

  private handleEnemyKilled(kind: string, pos: THREE.Vector3): void {
    if (kind === 'behemoth') {
      this.missionPhase = 'impact_victory';
      this.save.bossesDefeated++;
      this.awardXpAndScore(650, 2500);
      this.sound.playVictory();
      this.impactWorld.spawnShockwave(pos, 0x32f59b, 22, 1.0);
      this.camShake = 0.7;
      void this.persistSave();
      this.screen = 'gameover';
      this.releasePointerLock();
      this.enableTouchControls(false);
      this.hud.openEndModal(true, Math.floor(this.score), 3);
      this.syncWindowState();
    } else if (kind === 'brute') {
      this.awardXpAndScore(90, 250);
    } else {
      this.awardXpAndScore(40, 100);
    }
  }

  private triggerBossEncounter(): void {
    this.missionPhase = 'impact_boss';
    const bossPos = this.impactWorld.craterCenter.clone();
    this.enemies.spawn('behemoth', bossPos);
    this.impactWorld.spawnShockwave(bossPos, 0xff2e5b, 20, 0.9);
    this.sound.playSymbioteRoar(true);
    this.camShake = 0.65;
    this.hud.showAlert('WARNING: COLOSSAL SYMBIOTE BEHEMOTH EMERGED!', 4.2);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.onResize());

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'playing') {
        this.pauseGame();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.screen !== 'playing' || this.hud.isDialogueOpen()) return;
      this.sound.unlock();
      if (e.button === 0) {
        if (!this.pointerLocked && !window.matchMedia?.('(pointer: coarse)').matches) {
          this.canvas.requestPointerLock?.();
        }
        this.performPrimaryAttack();
      } else if (e.button === 2) {
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggingLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.screen !== 'playing' || this.hud.isDialogueOpen()) return;
      const sens = 0.0024 * this.save.settings.mouseSensitivity;
      if (this.pointerLocked) {
        this.player.camYaw -= e.movementX * sens;
        this.player.camPitch = THREE.MathUtils.clamp(
          this.player.camPitch + e.movementY * sens,
          -0.25,
          0.95
        );
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.player.camYaw -= dx * sens * 1.4;
        this.player.camPitch = THREE.MathUtils.clamp(
          this.player.camPitch + dy * sens * 1.4,
          -0.25,
          0.95
        );
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.hud.isDialogueOpen()) {
          this.hud.closeDialogue();
        } else if (this.screen === 'playing') {
          this.pauseGame();
        } else if (this.screen === 'paused') {
          this.resumeGame();
        }
        return;
      }

      if (this.screen !== 'playing') return;

      if (this.hud.isDialogueOpen()) {
        if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
          this.hud.advanceDialogue();
        }
        return;
      }

      if (e.code === 'Space') this.jumpPressed = true;
      if (e.code === 'KeyJ') this.performPrimaryAttack();
      if (e.code === 'KeyC') this.purgeInfection();

      // Context interaction [E] takes priority over Energy Pulse [E]
      if (e.code === 'KeyE') {
        if (this.currentInteractAction) {
          this.currentInteractAction();
        } else {
          this.castAbility(3);
        }
        return;
      }

      // 8 Fracture Abilities
      if (e.code === 'Digit1' || e.code === 'KeyQ') this.castAbility(1);
      else if (e.code === 'Digit2') this.castAbility(2);
      else if (e.code === 'Digit3') this.castAbility(3);
      else if (e.code === 'Digit4' || e.code === 'KeyR') this.castAbility(4);
      else if (e.code === 'Digit5' || e.code === 'KeyF') this.castAbility(5);
      else if (e.code === 'Digit6') this.castAbility(6);
      else if (e.code === 'Digit7') this.castAbility(7);
      else if (e.code === 'Digit8' || e.code === 'KeyT') this.castAbility(8);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  }

  private pollGamepad(dt: number): { moveX: number; moveZ: number; sprint: boolean; jump: boolean } {
    let moveX = 0;
    let moveZ = 0;
    let sprint = false;
    let jump = false;

    const pads = navigator.getGamepads?.() ?? [];
    const gp = pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0] ?? 0) > 0.18) moveX += gp.axes[0];
      if (Math.abs(gp.axes[1] ?? 0) > 0.18) moveZ += gp.axes[1];
      if (Math.abs(gp.axes[2] ?? 0) > 0.18) this.player.camYaw -= gp.axes[2] * dt * 2.4;
      if (Math.abs(gp.axes[3] ?? 0) > 0.18) {
        this.player.camPitch = THREE.MathUtils.clamp(
          this.player.camPitch + gp.axes[3] * dt * 1.8,
          -0.25,
          0.95
        );
      }
      if (gp.buttons[0]?.pressed) jump = true;
      if (gp.buttons[10]?.pressed || gp.buttons[6]?.pressed) sprint = true;
      if (gp.buttons[2]?.pressed || gp.buttons[7]?.pressed) this.performPrimaryAttack();
    }
    return { moveX, moveZ, sprint, jump };
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.screen === 'title') {
      // Live animated camera orbit around The Last Haven Spire on title screen
      this.havenWorld.update(dt, this.elapsed);
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 29, 11.5, Math.cos(ang) * 29);
      this.camera.lookAt(0, 5.2, -3);
      return;
    }

    if (this.screen !== 'playing') return;

    const gp = this.pollGamepad(dt);
    let moveX = gp.moveX;
    let moveZ = gp.moveZ;
    if (!this.hud.isDialogueOpen()) {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    }
    const sprint = gp.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const jump = gp.jump || this.jumpPressed;
    this.jumpPressed = false;

    const obstacles =
      this.activeWorld === 'haven' ? this.havenWorld.obstacles : this.impactWorld.obstacles;
    const debris =
      this.activeWorld === 'haven' ? this.havenWorld.debris : this.impactWorld.debris;
    const bounds =
      this.activeWorld === 'haven'
        ? ({ type: 'circle', radius: this.havenWorld.arenaRadius } as const)
        : ({ type: 'box', half: this.impactWorld.arenaHalfSize } as const);

    this.player.update(
      dt,
      this.elapsed,
      { moveX, moveZ, sprint, jump },
      this.save.evolutionPath,
      obstacles,
      this.abilities.architectBlocks,
      bounds,
      (isSprinting) => this.sound.playFootstep(isSprinting),
      () => this.sound.playJump()
    );

    // Update Fracture abilities & debris physics
    this.abilities.update(
      dt,
      this.player,
      debris,
      this.activeWorld === 'impact' ? this.enemies : null,
      (kind, pos) => this.handleEnemyKilled(kind, pos),
      () => this.sound.playAbility(2)
    );

    // World-specific simulation
    let interactText: string | null = null;
    this.currentInteractAction = null;
    let relayProgress: number | null = null;
    let compassTargetPos = new THREE.Vector3(0, 0, -24);
    let compassLabel = 'IMPACT PORTAL';

    if (this.activeWorld === 'haven') {
      this.havenWorld.update(dt, this.elapsed);

      // Purifier station heal
      if (this.player.pos.distanceTo(this.havenWorld.purifierPos) < 2.8) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30 * dt);
        this.player.infection = Math.max(0, this.player.infection - 40 * dt);
      }

      // Commander Vance interaction
      const distCmd = this.player.pos.distanceTo(this.havenWorld.commanderPos);
      const distPortal = this.player.pos.distanceTo(this.havenWorld.portalPos);
      if (distCmd < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO COMMANDER VANCE (CHAPTER 1 BRIEFING)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue();
        };
      } else if (distPortal < 4.5) {
        interactText = '[E] ENTER WORLD 1: IMPACT PORTAL';
        this.currentInteractAction = () => this.enterWorld('impact');
        // Also auto-enter if walking right into the portal vortex
        if (distPortal < 2.0) {
          this.enterWorld('impact');
          return;
        }
      }

      compassTargetPos = this.havenWorld.portalPos;
      compassLabel = 'IMPACT PORTAL';
    } else {
      // WORLD 1: IMPACT
      this.impactWorld.update(dt, this.elapsed, this.abilities.getTimeSlowPos(), (pos, radius) => {
        this.sound.playMeteorImpact();
        const pDist = Math.hypot(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
        if (pDist < 26) {
          this.camShake = Math.max(this.camShake, (1 - pDist / 26) * 0.65);
        }
        // Damage player if caught in meteor blast
        if (pDist < radius && this.player.pos.y < 3.5) {
          const hit = this.player.takeDamage(28, 6, this.save.evolutionPath);
          if (hit) {
            this.sound.playPlayerHurt();
            this.hud.flashDamage();
          }
        }
        // Launch nearby physics debris & damage enemies
        for (const d of this.impactWorld.debris) {
          const delta = d.mesh.position.clone().sub(pos);
          const dist = delta.length();
          if (dist < radius * 2.1 && dist > 0.05) {
            delta.normalize();
            d.vel.addScaledVector(delta, 18);
            d.vel.y += 9;
            d.rotVel.set(4, 5, 3);
          }
        }
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.pos.distanceTo(pos) < radius * 1.15) {
            const killed = this.enemies.damageEnemy(e, 38);
            if (killed) this.handleEnemyKilled(e.kind, e.pos);
          }
        }
      });

      // Dynamic Meteor Shower scheduler
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = this.missionPhase === 'impact_boss' ? 4.4 : 6.2;
        const count = this.missionPhase === 'impact_boss' ? 2 : 1;
        this.sound.playMeteorWhistle();
        for (let i = 0; i < count; i++) {
          const offsetAngle = Math.random() * Math.PI * 2;
          const offsetR = 3.5 + Math.random() * 14;
          const tx = THREE.MathUtils.clamp(
            this.player.pos.x + Math.cos(offsetAngle) * offsetR,
            -56,
            56
          );
          const tz = THREE.MathUtils.clamp(
            this.player.pos.z + Math.sin(offsetAngle) * offsetR,
            -56,
            56
          );
          this.impactWorld.spawnMeteor(new THREE.Vector3(tx, 0, tz), 5.6);
        }
      }

      // Bio-Purifier healing pads
      for (const pad of this.impactWorld.purifiers) {
        if (this.player.pos.distanceTo(pad) < 3.0) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
        }
      }

      // Stabilize Fracture Relays
      let stabilizedCount = 0;
      let nearestUnstable: { pos: THREE.Vector3; name: string; dist: number } | null = null;
      for (const r of this.impactWorld.relays) {
        if (r.stabilized) {
          stabilizedCount++;
          continue;
        }
        const d = this.player.pos.distanceTo(r.pos);
        if (!nearestUnstable || d < nearestUnstable.dist) {
          nearestUnstable = { pos: r.pos, name: r.name, dist: d };
        }
        if (d < 5.2) {
          r.progress = Math.min(1, r.progress + dt * 0.28);
          relayProgress = r.progress;
          if (r.progress >= 1) {
            r.stabilized = true;
            stabilizedCount++;
            this.save.relaysStabilizedTotal++;
            this.awardXpAndScore(180, 500);
            this.sound.playRelayStabilized();
            this.impactWorld.spawnShockwave(r.pos, 0x32f59b, 14, 0.8);
            this.hud.showAlert(`${r.name} STABILIZED (${stabilizedCount}/3)`, 2.8);
            void this.persistSave();
            if (stabilizedCount < 3) {
              // Reinforce with 2 stalkers
              this.enemies.spawn('stalker', r.pos.clone().add(new THREE.Vector3(8, 0, 6)));
              this.enemies.spawn('stalker', r.pos.clone().add(new THREE.Vector3(-8, 0, 6)));
            }
          }
        }
      }

      if (this.missionPhase === 'impact_relays' && stabilizedCount >= 3) {
        this.triggerBossEncounter();
      }

      // Reinforce waves softly if too few enemies during relay phase
      if (this.missionPhase === 'impact_relays') {
        this.waveSpawnTimer -= dt;
        if (this.waveSpawnTimer <= 0 && this.enemies.enemies.length < 5) {
          this.waveSpawnTimer = 11;
          const a = Math.random() * Math.PI * 2;
          const sp = new THREE.Vector3(
            THREE.MathUtils.clamp(this.player.pos.x + Math.cos(a) * 24, -55, 55),
            0,
            THREE.MathUtils.clamp(this.player.pos.z + Math.sin(a) * 24, -55, 55)
          );
          this.enemies.spawn(Math.random() < 0.28 ? 'brute' : 'stalker', sp);
        }
      }

      // Update Symbiote Enemies & Boss
      this.enemies.update(
        dt,
        this.player.pos,
        this.abilities.getTimeSlowPos(),
        this.impactWorld.obstacles,
        this.impactWorld.arenaHalfSize,
        {
          onPlayerHit: (dmg, inf, heavy) => {
            const took = this.player.takeDamage(dmg, inf, this.save.evolutionPath);
            if (took) {
              this.sound.playPlayerHurt();
              this.hud.flashDamage();
              if (heavy) this.camShake = Math.max(this.camShake, 0.4);
            }
          },
          onBossSlam: (pos, radius) => {
            this.impactWorld.spawnShockwave(pos, 0xff2e5b, radius, 0.6);
            this.sound.playMeteorImpact();
            this.camShake = Math.max(this.camShake, 0.45);
          },
          onBossPhase2: (bossPos) => {
            this.hud.showAlert('BEHEMOTH ENRAGED — SYMBIOTE SWARM INCOMING!', 3.6);
            this.sound.playSymbioteRoar(true);
            this.enemies.spawn('stalker', bossPos.clone().add(new THREE.Vector3(7, 0, 5)));
            this.enemies.spawn('stalker', bossPos.clone().add(new THREE.Vector3(-7, 0, 5)));
          },
          onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
        }
      );

      // Compass target
      const boss = this.enemies.getBoss();
      if (boss) {
        compassTargetPos = boss.pos;
        compassLabel = 'BEHEMOTH';
      } else if (nearestUnstable) {
        compassTargetPos = nearestUnstable.pos;
        compassLabel = 'RELAY';
      }

      // Check Player Death
      if (this.player.hp <= 0) {
        this.screen = 'gameover';
        this.releasePointerLock();
        this.enableTouchControls(false);
        this.hud.openEndModal(false, Math.floor(this.score), stabilizedCount);
        this.syncWindowState();
        return;
      }
    }

    // Keep shadow frustum centered on player
    this.sunLight.position.set(this.player.pos.x + 28, 46, this.player.pos.z + 24);
    this.sunLight.target.position.copy(this.player.pos);
    this.sunLight.target.updateMatrixWorld();

    this.updateCamera(dt);

    // Compass heading & distance
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const deg = ((-this.player.camYaw * 180) / Math.PI + 360) % 360;
    const compassDir = dirs[Math.round(deg / 45) % 8];
    const distTarget = Math.round(this.player.pos.distanceTo(compassTargetPos));

    const boss = this.activeWorld === 'impact' ? this.enemies.getBoss() : null;
    const stabilizedCount =
      this.activeWorld === 'impact'
        ? this.impactWorld.relays.filter((r) => r.stabilized).length
        : 0;

    this.hud.updateHud({
      dt,
      world: this.activeWorld,
      missionPhase: this.missionPhase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stamina: this.player.stamina,
      energy: this.player.energy,
      infection: this.player.infection,
      infectionStage: this.player.getInfectionStage(),
      surgeActive: this.player.surgeTimer > 0,
      shieldActive: this.player.shieldTimer > 0 && this.player.shieldHp > 0,
      score: this.score,
      relaysStabilized: stabilizedCount,
      cooldowns: this.abilities.cooldowns,
      compassDir,
      compassTargetText: `${compassLabel} ${distTarget}m`,
      interactText,
      relayProgress,
      bossActive: Boolean(boss),
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
    });

    this.multiplayer.broadcastPlayerState(
      { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
      this.player.facingYaw,
      this.player.hp,
      this.player.infection
    );
    this.syncWindowState();
  }

  private updateCamera(dt: number): void {
    const dist = 7.4;
    const target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.85, this.player.pos.z);
    const horiz = Math.cos(this.player.camPitch) * dist;
    const vert = Math.sin(this.player.camPitch) * dist;

    const desiredPos = new THREE.Vector3(
      target.x + Math.sin(this.player.camYaw) * horiz,
      Math.max(0.65, target.y + vert),
      target.z + Math.cos(this.player.camYaw) * horiz
    );

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.9);
      desiredPos.x += (Math.random() - 0.5) * this.camShake * 1.1;
      desiredPos.y += (Math.random() - 0.5) * this.camShake * 0.9;
    }

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 14));
    this.camera.lookAt(target);
  }

  private loop(now: number): void {
    this.timer.update(now);
    const dt = Math.min(0.05, Math.max(0.001, this.timer.getDelta()));
    this.stepSimulation(dt);
    this.composer.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const boss = this.activeWorld === 'impact' ? this.enemies.getBoss() : null;
    const stabilizedCount =
      this.activeWorld === 'impact'
        ? this.impactWorld.relays.filter((r) => r.stabilized).length
        : 0;

    window.game.state = {
      screen: this.screen,
      world: this.activeWorld,
      missionPhase: this.missionPhase,
      score: Math.floor(this.score),
      lives: this.player.hp > 0 ? 1 : 0,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      energy: Math.round(this.player.energy),
      infection: Math.round(this.player.infection),
      infectionStage: this.player.getInfectionStage(),
      relaysStabilized: stabilizedCount,
      relaysTotal: 3,
      bossActive: Boolean(boss),
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      enemiesAlive: this.activeWorld === 'impact' ? this.enemies.enemies.length : 0,
      player: {
        x: Math.round(this.player.pos.x * 100) / 100,
        y: Math.round(this.player.pos.y * 100) / 100,
        z: Math.round(this.player.pos.z * 100) / 100,
        yaw: Math.round(this.player.facingYaw * 100) / 100,
      },
    };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: 'title',
        world: 'haven',
        missionPhase: 'haven_explore',
        score: 0,
        lives: 1,
        hp: 100,
        maxHp: 100,
        stamina: 100,
        energy: 100,
        infection: 0,
        infectionStage: 0,
        relaysStabilized: 0,
        relaysTotal: 3,
        bossActive: false,
        bossHp: 0,
        bossMaxHp: 0,
        enemiesAlive: 0,
        player: { x: 0, y: 0, z: 22, yaw: Math.PI },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        const fixedDt = 1 / 60;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(fixedDt);
        }
        this.composer.render();
      },
      pause: () => this.pauseGame(),
      resume: () => this.resumeGame(),
      deployToWorld: (w) => this.enterWorld(w),
      warpToObjective: () => {
        if (this.activeWorld === 'haven') {
          this.player.pos.set(0, 0, -21);
          this.player.syncTransform();
        } else {
          const nextRelay = this.impactWorld.relays.find((r) => !r.stabilized);
          if (nextRelay) {
            this.player.pos.set(nextRelay.pos.x, 0, nextRelay.pos.z + 3.2);
            this.player.syncTransform();
          } else {
            const boss = this.enemies.getBoss();
            if (boss) {
              this.player.pos.set(boss.pos.x, 0, boss.pos.z + 7);
              this.player.syncTransform();
            }
          }
        }
        this.syncWindowState();
      },
      castAbility: (slot: number) => this.castAbility(slot),
    };
  }
}

const game = new AfterzeroGame();
void game.init();
