import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

import {
  DEFAULT_KEY_BINDINGS,
  DEFAULT_REALM_ZERO_BLUEPRINT,
  DEFAULT_SAVE,
  WORLDS,
} from './core/data.js';
import { createSkyDome, loadAllAssets, type LoadedAssets } from './core/assets.js';
import { warmupShaders } from './core/shaderWarmup.js';
import {
  grantAchievement,
  sanitizeText,
  upgradeAbilityInSave,
} from './core/rules.js';
import { CHAPTER_NARRATIVES, type CutsceneBeat } from './core/story.js';
import { VfxSystem } from './core/vfx.js';
import { SoundSystem } from './audio/sound.js';
import { createHavenWorld, type HavenWorldContext } from './world/havenWorld.js';
import {
  createDimensionWorld,
  DIMENSION_ATMOSPHERES,
  type DimensionWorldContext,
  type WorldAtmosphereConfig,
} from './world/dimensionWorlds.js';
import { createRealmZeroWorld, type RealmZeroContext } from './world/realmZero.js';
import { PlayerController } from './entities/player.js';
import { EnemyManager, type EnemyKind } from './entities/enemies.js';
import { FractureAbilitySystem } from './abilities/fractureAbilities.js';
import { RemotePlayerManager, WebSocketMultiplayerClient } from './net/multiplayer.js';
import { HudManager } from './ui/hud.js';
import type {
  AbilityComboDef,
  EvolutionPath,
  GameSettings,
  MissionPhase,
  MultiplayerMode,
  PlayableDimensionId,
  PlayerCustomization,
  RealmZeroBlueprint,
  RealmZeroPieceKind,
  SaveData,
  ScreenState,
  WorldId,
} from './types.js';

const SAVE_KEY = 'afterzero_save_v2';
const LEGACY_SAVE_KEY = 'afterzero_save_v1';

const PLAYABLE_BIOMES: PlayableDimensionId[] = [
  'impact',
  'whiteout',
  'inferno',
  'drowning',
  'voidfall',
  'extinction',
  'warfront',
  'singularity',
];

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
  } catch {
    return false;
  }
}

class AfterzeroGame {
  private canvas: HTMLCanvasElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sky: { mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  private fog: THREE.FogExp2;

  private assets!: LoadedAssets;
  private sound = new SoundSystem();
  private vfx = new VfxSystem();
  private hud!: HudManager;
  private player!: PlayerController;
  private abilities = new FractureAbilitySystem();
  private enemies!: EnemyManager;
  private remotePlayers!: RemotePlayerManager;
  private multiplayer!: WebSocketMultiplayerClient;

  private havenWorld!: HavenWorldContext;
  private dimensionWorld: DimensionWorldContext | null = null;
  private realmZeroWorld: RealmZeroContext | null = null;

  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private screen: ScreenState = 'title';
  private activeWorld: WorldId = 'haven';
  private missionPhase: MissionPhase = 'haven_explore';

  private score = 0;
  private elapsed = 0;
  private camShake = 0;
  private hitstopTimer = 0;
  private meteorTimer = 4.0;
  private waveSpawnTimer = 5.0;
  private envMeter = 100;
  private lastComboName: string | null = null;
  private timer = new THREE.Timer();

  // Cutscene state
  private cutsceneQueue: CutsceneBeat[] = [];
  private cutsceneIdx = 0;
  private cutsceneTitle = '';
  private cutsceneSubtitle = '';
  private seenIntroCutscenes = new Set<PlayableDimensionId>();

  // Realm Zero build state
  private rzBlueprint: RealmZeroBlueprint = structuredClone(DEFAULT_REALM_ZERO_BLUEPRINT);
  private rzSelectedPiece: RealmZeroPieceKind = 'platform';
  private rzRotY = 0;
  private rzPlaceY = 0;
  private rzPlayMode = false;

  // Squad chat log
  private chatLog: Array<{ callsign: string; text: string }> = [];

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
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#1c2a3e', 0.0068);
    this.scene.fog = this.fog;

    // Subtle PBR studio environment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      360
    );

    this.hemiLight = new THREE.HemisphereLight(0x8bc8ff, 0x2a3345, 1.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.4);
    this.sunLight.position.set(28, 46, 24);
    this.sunLight.castShadow = !this.isSoftwareGl;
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

    this.sky = createSkyDome('#0f2242', '#355c7d', '#111824');
    this.scene.add(this.sky.mesh);

    if (!this.isSoftwareGl) {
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
  }

  public async init(): Promise<void> {
    this.multiplayer = new WebSocketMultiplayerClient({
      onRoomJoined: (room, self) => {
        this.unlockAchievement('squad_link');
        this.hud.showAlert(`SQUAD CONNECTED // ROOM ${room.code} (${room.mode.toUpperCase()})`, 3.4);
        if (room.world !== this.activeWorld || this.screen === 'title') {
          this.enterWorld(room.world, true);
        }
        if (self.infection > 0) {
          this.player.infection = self.infection;
          this.hud.showAlert('PATIENT ZERO: YOU ARE STAGE 4 SYMBIOTE — INFECT FRIENDS ON CONTACT!', 4.2);
        }
        this.syncWindowState();
      },
      onRoomLeft: () => {
        this.remotePlayers?.clear();
        this.chatLog = [];
        this.hud.showAlert('DISCONNECTED FROM SQUAD LOBBY', 2.2);
        this.syncWindowState();
      },
      onRemoteAbility: (_pid, _callsign, abilityId, pos) => {
        const vPos = new THREE.Vector3(pos.x, pos.y, pos.z);
        this.spawnActiveWorldShockwave(vPos, 0x2de2ff, 8.5);
        this.vfx.emitBurst(vPos, 0x2de2ff, 12);
        this.sound.playAbility(abilityId);
      },
      onLocalDamaged: (fromCallsign, damage, newHp) => {
        this.player.hp = Math.min(this.player.hp, newHp);
        this.sound.playPlayerHurt();
        this.hud.flashDamage();
        this.hud.showAlert(`HIT BY ${fromCallsign} (-${Math.round(damage)} HP)`, 1.8);
      },
      onLocalInfected: (fromCallsign, _delta, newInfection, newStage) => {
        this.player.infection = Math.max(this.player.infection, newInfection);
        this.sound.playSymbioteRoar(false);
        this.hud.flashDamage();
        this.hud.showAlert(`INFECTED BY ${fromCallsign}! SYMBIOTE STAGE ${newStage}`, 3.2);
      },
      onSquadAlert: (msg) => {
        this.hud.showAlert(msg, 2.8);
      },
      onWorldChanged: (world, by) => {
        this.hud.showAlert(`${by} WARPED SQUAD TO ${world.toUpperCase()}`, 2.6);
        this.enterWorld(world, true);
      },
      onObjectiveSync: (relaysStabilized, bossHp, _bossMaxHp) => {
        if (this.dimensionWorld) {
          let count = 0;
          for (const r of this.dimensionWorld.relays) {
            if (count < relaysStabilized && !r.stabilized) {
              r.stabilized = true;
              r.progress = 1;
            }
            if (r.stabilized) count++;
          }
          if (this.missionPhase === 'impact_relays' && count >= this.dimensionWorld.relays.length) {
            this.triggerBossEncounter();
          }
          const boss = this.enemies.getBoss();
          if (boss && bossHp > 0 && bossHp < boss.hp) {
            boss.hp = bossHp;
          }
        }
      },
      onChatMessage: (callsign, text) => {
        this.chatLog.push({ callsign, text });
        if (this.chatLog.length > 24) this.chatLog.shift();
        this.hud.showAlert(`[SQUAD] ${callsign}: ${text}`, 3.0);
      },
      onError: (msg) => {
        this.hud.showAlert(msg.toUpperCase(), 3.0);
      },
    });

    this.hud = new HudManager({
      onPlayHaven: () => this.enterWorld('haven'),
      onDeployWorld: (w) => this.enterWorld(w),
      onOpenRealmZero: (bp) => this.openRealmZero(bp),
      onSelectPath: (path) => this.selectEvolutionPath(path),
      onUpgradeAbility: (slotIdx) => this.upgradeAbility(slotIdx),
      onUpdateCustomization: (patch) => this.updateCustomization(patch),
      onUpdateSettings: (patch) => this.updateSettings(patch),
      onResetSave: () => void this.resetSave(),
      onExportSave: () => JSON.stringify(this.save, null, 2),
      onImportSave: (json) => this.importSave(json),
      onToggleMute: () => {
        const muted = this.sound.toggleMute();
        this.save.settings.muted = muted;
        void this.persistSave();
        return muted;
      },
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onReturnToMenu: () => this.returnToTitle(),
      onRetryWorld: () => this.enterWorld(this.activeWorld, true),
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
      onSelectStoryChoice: (worldId, choice) => {
        this.save.storyChoices[worldId] = choice;
        void this.persistSave();
      },
      onCutsceneNext: () => this.advanceCutscene(),
      onCutsceneSkip: () => this.finishCutscene(),
      onFetchRooms: () => this.multiplayer.fetchRooms(),
      onCreateRoom: (mode, world) => {
        this.multiplayer.createRoom({
          callsign: this.save.customization.callsign,
          mode,
          world,
          suitColor: this.save.customization.suitColor,
        });
      },
      onJoinRoom: (code) => {
        this.multiplayer.joinRoom({
          code,
          callsign: this.save.customization.callsign,
          suitColor: this.save.customization.suitColor,
        });
      },
      onLeaveRoom: () => this.multiplayer.leaveRoom(),
      onSyncSquadWorld: (world) => {
        this.multiplayer.changeWorld(world);
        this.enterWorld(world, true);
      },
      onSendChat: (text) => this.multiplayer.sendChat(text),
      getMultiplayerSnapshot: () => ({
        connected: this.multiplayer.isConnected(),
        roomCode: this.multiplayer.getRoomCode(),
        mode: this.multiplayer.getGameMode(),
        remotes: this.multiplayer.getRemotePlayers(),
        chat: this.chatLog,
      }),
      onFetchCreatorWorlds: () => this.multiplayer.fetchCreatorWorlds(),
      onPublishCreatorWorld: async (name) => {
        this.rzBlueprint.id = `rz_${Date.now().toString(36)}`;
        this.rzBlueprint.name = sanitizeText(name, 44, 'Vanguard World');
        this.rzBlueprint.author = this.save.customization.callsign;
        this.rzBlueprint.createdAt = Date.now();
        const saved = await this.multiplayer.publishCreatorWorld(this.rzBlueprint);
        if (saved) {
          this.unlockAchievement('architect_zero');
          return true;
        }
        return false;
      },
      onRealmZeroSelectPiece: (kind) => {
        this.rzSelectedPiece = kind;
      },
      onRealmZeroAction: (act) => this.handleRealmZeroAction(act),
    });

    await this.hydrateSave();

    const [loadedAssets] = await Promise.all([loadAllAssets(), this.sound.preload()]);
    this.assets = loadedAssets;

    this.player = new PlayerController(this.assets);
    this.player.applySuitColor(this.save.customization.suitColor);
    this.enemies = new EnemyManager(this.assets);
    this.remotePlayers = new RemotePlayerManager(this.assets);
    this.havenWorld = createHavenWorld(this.assets);
    this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);

    this.scene.add(this.player.group);
    this.scene.add(this.abilities.group);
    this.scene.add(this.enemies.group);
    this.scene.add(this.remotePlayers.group);
    this.scene.add(this.vfx.group);
    this.scene.add(this.havenWorld.group);

    this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
    this.applyHavenAtmosphere();
    this.updateCamera(0.016);

    if (!this.isSoftwareGl) {
      await warmupShaders({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        composer: this.composer ?? undefined,
        textures: [
          this.assets.textures.havenFloor,
          this.assets.textures.impactGround,
          this.assets.textures.buildingFacade,
        ],
      });
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.bindEvents();
    this.registerWindowHandle();
    registerAutoSave(() => ({ [SAVE_KEY]: this.save }), { intervalMs: 12000 });

    this.hud.setSaveData(this.save);
    this.hud.setReady();

    // Handle URL flags (?autostart=1 and ?room=CODE)
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const autoStart = params.get('autostart') === '1';

    if (roomParam) {
      this.hud.showMainMenu();
      this.multiplayer.joinRoom({
        code: roomParam.trim().toUpperCase(),
        callsign: this.save.customization.callsign,
        suitColor: this.save.customization.suitColor,
      });
    } else if (autoStart) {
      this.enterWorld('haven', true);
    } else {
      this.hud.showMainMenu();
    }

    this.syncWindowState();
    this.timer.reset();
    this.scheduleNextFrame();
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private scheduleNextFrame(): void {
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) gl.flush();
      const poll = () => {
        if (sync && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          setTimeout(poll, 16);
          return;
        }
        if (sync) gl.deleteSync(sync);
        setTimeout(() => requestAnimationFrame((t) => this.loop(t)), 80);
      };
      setTimeout(poll, 16);
    } else {
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  private async hydrateSave(): Promise<void> {
    try {
      let raw = await loadState<Partial<SaveData> | null>(SAVE_KEY, null);
      if (!raw) {
        raw = await loadState<Partial<SaveData> | null>(LEGACY_SAVE_KEY, null);
      }
      if (raw && typeof raw === 'object') {
        const def = structuredClone(DEFAULT_SAVE);
        this.save = {
          ...def,
          ...raw,
          schemaVersion: 2,
          level: Number.isFinite(raw.level) && (raw.level as number) >= 1 ? (raw.level as number) : 1,
          xp: Number.isFinite(raw.xp) && (raw.xp as number) >= 0 ? (raw.xp as number) : 0,
          fractureShards: Number.isFinite(raw.fractureShards)
            ? (raw.fractureShards as number)
            : def.fractureShards,
          highScore: Number.isFinite(raw.highScore) ? (raw.highScore as number) : 0,
          relaysStabilizedTotal: Number.isFinite(raw.relaysStabilizedTotal)
            ? (raw.relaysStabilizedTotal as number)
            : 0,
          bossesDefeated: Number.isFinite(raw.bossesDefeated) ? (raw.bossesDefeated as number) : 0,
          completedWorlds: Array.isArray(raw.completedWorlds) ? raw.completedWorlds : [],
          abilityLevels:
            Array.isArray(raw.abilityLevels) && raw.abilityLevels.length === 8
              ? raw.abilityLevels
              : def.abilityLevels,
          achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
          storyChoices: raw.storyChoices && typeof raw.storyChoices === 'object' ? raw.storyChoices : {},
          customization: {
            ...def.customization,
            ...(raw.customization && typeof raw.customization === 'object' ? raw.customization : {}),
          },
          settings: {
            ...def.settings,
            ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
            keyBindings: {
              ...DEFAULT_KEY_BINDINGS,
              ...(raw.settings?.keyBindings && typeof raw.settings.keyBindings === 'object'
                ? raw.settings.keyBindings
                : {}),
            },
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
    this.player?.applySuitColor(this.save.customization.suitColor);
    this.havenWorld?.setCompletedWorlds(0);
    this.hud.setSaveData(this.save);
    try {
      await deleteState(SAVE_KEY);
    } catch {
      // ignore
    }
  }

  private importSave(json: string): { ok: boolean; reason?: string } {
    try {
      const parsed = JSON.parse(json) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.level !== 'number') {
        return { ok: false, reason: 'Missing valid AfterZero save fields' };
      }
      this.save = {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        settings: {
          ...DEFAULT_SAVE.settings,
          ...(parsed.settings ?? {}),
          keyBindings: {
            ...DEFAULT_KEY_BINDINGS,
            ...(parsed.settings?.keyBindings ?? {}),
          },
        },
        customization: {
          ...DEFAULT_SAVE.customization,
          ...(parsed.customization ?? {}),
        },
      };
      this.applySettings(this.save.settings);
      this.player.applySuitColor(this.save.customization.suitColor);
      this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);
      this.hud.setSaveData(this.save);
      void this.persistSave();
      return { ok: true };
    } catch {
      return { ok: false, reason: 'Invalid JSON format' };
    }
  }

  private applySettings(s: GameSettings): void {
    this.sound.setMuted(s.muted);
    this.sound.setVolumes(s.bgmVolume, s.sfxVolume);
    this.camera.fov = THREE.MathUtils.clamp(s.fov, 50, 85);
    this.camera.updateProjectionMatrix();

    if (!this.isSoftwareGl) {
      const prMap = { low: 0.75, medium: 1.0, high: 1.35, ultra: Math.min(window.devicePixelRatio || 1.5, 2) };
      this.renderer.setPixelRatio(prMap[s.graphicsQuality] ?? 1.25);
      this.renderer.shadowMap.enabled = s.graphicsQuality !== 'low';
      this.sunLight.castShadow = s.graphicsQuality !== 'low';
      if (this.bloomPass) {
        this.bloomPass.strength = s.bloomEnabled && s.graphicsQuality !== 'low' ? 0.34 : 0.0;
      }
    }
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

  private upgradeAbility(slotIdx: number): { ok: boolean; reason?: string } {
    const res = upgradeAbilityInSave(this.save, slotIdx);
    if (res.ok) {
      this.sound.playRelayStabilized();
      this.hud.setSaveData(this.save);
      void this.persistSave();
    }
    return res;
  }

  private updateCustomization(patch: Partial<PlayerCustomization>): void {
    if (patch.callsign !== undefined) {
      this.save.customization.callsign = sanitizeText(patch.callsign, 16, 'KAEL-01');
    }
    if (patch.suitColor) {
      this.save.customization.suitColor = patch.suitColor;
      this.player.applySuitColor(patch.suitColor);
    }
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private unlockAchievement(id: string): void {
    const res = grantAchievement(this.save, id);
    if (res.unlocked && res.title) {
      this.hud.showAlert(`ACHIEVEMENT: ${res.title.toUpperCase()} (+${res.shards} SHARDS)`, 3.2);
      this.hud.setSaveData(this.save);
      void this.persistSave();
    }
  }

  private awardXpAndScore(xpGain: number, scoreGain: number, shardsGain = 0): void {
    this.score += scoreGain;
    this.save.xp += xpGain;
    this.save.fractureShards += shardsGain;
    while (this.save.xp >= this.save.level * 500) {
      this.save.xp -= this.save.level * 500;
      this.save.level++;
      this.save.fractureShards += 40;
      this.hud.showAlert(`LEVEL UP! VANGUARD LEVEL ${this.save.level} (+40 SHARDS)`, 2.8);
    }
    if (this.score > this.save.highScore) {
      this.save.highScore = Math.floor(this.score);
    }
    this.hud.setSaveData(this.save);
  }

  private applyHavenAtmosphere(): void {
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
    this.vfx.setWeather('none');
  }

  private applyDimensionAtmosphere(atmo: WorldAtmosphereConfig): void {
    this.sky.material.uniforms.uZenith.value.set(atmo.skyZenith);
    this.sky.material.uniforms.uHorizon.value.set(atmo.skyHorizon);
    this.sky.material.uniforms.uGround.value.set(atmo.skyGround);
    this.fog.color.set(atmo.fogColor);
    this.fog.density = atmo.fogDensity;
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);
    this.hemiLight.intensity = atmo.hemiIntensity;
    this.sunLight.color.setHex(atmo.sunColor);
    this.sunLight.intensity = atmo.sunIntensity;
    this.rimLight.color.setHex(atmo.rimColor);
    this.vfx.setWeather(atmo.weather);
  }

  private clearActiveDynamicWorlds(): void {
    this.hud.clearTransientBanners();
    if (this.dimensionWorld) {
      this.scene.remove(this.dimensionWorld.group);
      this.dimensionWorld.dispose();
      this.dimensionWorld = null;
    }
    if (this.realmZeroWorld) {
      this.scene.remove(this.realmZeroWorld.group);
      this.realmZeroWorld.dispose();
      this.realmZeroWorld = null;
    }
    this.hud.setRealmZeroToolbar(false, false);
  }

  private getWorldEnemyRoster(worldId: PlayableDimensionId): EnemyKind[] {
    switch (worldId) {
      case 'whiteout':
        return ['stalker', 'spitter', 'brute', 'stalker'];
      case 'inferno':
        return ['brute', 'spitter', 'stalker', 'brute'];
      case 'drowning':
        return ['spitter', 'stalker', 'spitter', 'brute'];
      case 'voidfall':
        return ['sentinel', 'spitter', 'stalker', 'sentinel'];
      case 'extinction':
        return ['spitter', 'stalker', 'spitter', 'brute'];
      case 'warfront':
        return ['sentinel', 'brute', 'sentinel', 'stalker'];
      case 'singularity':
        return ['sentinel', 'sentinel', 'brute', 'spitter'];
      default:
        return ['stalker', 'stalker', 'brute', 'spitter'];
    }
  }

  public enterWorld(world: WorldId, skipCutscene = false): void {
    this.sound.unlock();
    if (world === 'realm_zero') {
      this.openRealmZero();
      return;
    }

    this.activeWorld = world;
    this.abilities.clearWorldEffects();
    this.enemies.clear();
    this.clearActiveDynamicWorlds();
    this.envMeter = 100;

    if (world === 'haven') {
      this.havenWorld.group.visible = true;
      this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);
      this.missionPhase = 'haven_explore';
      this.screen = 'playing';
      this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
      this.applyHavenAtmosphere();
      this.sound.playBgm('bgm_haven');
      this.hud.showGameplayHud();
      this.hud.showAlert('THE LAST HAVEN // 8 DIMENSION PORTALS ONLINE', 2.6);
      this.enableTouchControls(true);
      this.syncWindowState();
      return;
    }

    // Playable Apocalypse Dimension (Worlds 1..8)
    const dimId = world as PlayableDimensionId;
    this.havenWorld.group.visible = false;
    this.dimensionWorld = createDimensionWorld(dimId, this.assets);
    this.scene.add(this.dimensionWorld.group);

    this.missionPhase = 'impact_relays';
    this.score = 0;
    this.meteorTimer = 3.8;
    this.waveSpawnTimer = 4.5;
    this.player.resetForWorld(this.dimensionWorld.spawnPos, this.save.evolutionPath, true);
    this.applyDimensionAtmosphere(this.dimensionWorld.atmosphere);
    this.sound.playBgm('bgm_impact');

    // Spawn tailored multi-archetype defenders near relays
    const roster = this.getWorldEnemyRoster(dimId);
    const spawnCoords = [
      new THREE.Vector3(-28, 0, -14),
      new THREE.Vector3(-34, 0, -24),
      new THREE.Vector3(0, 0, -34),
      new THREE.Vector3(28, 0, -14),
    ];
    roster.forEach((kind, idx) => {
      this.enemies.spawn(kind, spawnCoords[idx % spawnCoords.length]);
    });

    // If Boss Hunts multiplayer mode, immediately spawn the world boss!
    if (this.multiplayer.isConnected() && this.multiplayer.getGameMode() === 'boss_hunts') {
      this.triggerBossEncounter();
    }

    // Trigger chapter intro cutscene on first entry (unless skipped or in live MP)
    const shouldCutscene =
      !skipCutscene &&
      !this.seenIntroCutscenes.has(dimId) &&
      !this.multiplayer.isConnected();

    if (shouldCutscene) {
      this.seenIntroCutscenes.add(dimId);
      this.startCutscene(dimId);
    } else {
      this.screen = 'playing';
      this.hud.showGameplayHud();
      const meta = WORLDS.find((w) => w.id === dimId);
      this.hud.showAlert(`${meta?.name ?? dimId.toUpperCase()} — STABILIZE 3 RELAYS`, 3.4);
      this.enableTouchControls(true);
    }

    this.syncWindowState();
  }

  public openRealmZero(blueprint?: RealmZeroBlueprint): void {
    this.sound.unlock();
    if (blueprint) {
      this.rzBlueprint = structuredClone(blueprint);
    }
    this.activeWorld = 'realm_zero';
    this.rzPlayMode = false;
    this.missionPhase = 'creator_build';
    this.screen = 'playing';
    this.abilities.clearWorldEffects();
    this.enemies.clear();
    this.clearActiveDynamicWorlds();
    this.havenWorld.group.visible = false;

    this.realmZeroWorld = createRealmZeroWorld(this.rzBlueprint, this.assets);
    this.scene.add(this.realmZeroWorld.group);
    this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere);
    this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
    this.sound.playBgm('bgm_haven');

    this.hud.showGameplayHud();
    this.hud.setRealmZeroToolbar(true, false);
    this.hud.showAlert(`REALM ZERO BUILDER // ${this.rzBlueprint.name.toUpperCase()}`, 3.0);
    this.enableTouchControls(true);
    this.syncWindowState();
  }

  private getRealmZeroCursorPos(): THREE.Vector3 {
    const fwd = this.player.getForwardDirection();
    const raw = this.player.pos.clone().addScaledVector(fwd, 7.2);
    return new THREE.Vector3(
      Math.round(raw.x / 2) * 2,
      Math.max(0, Math.min(18, this.rzPlaceY)),
      Math.round(raw.z / 2) * 2
    );
  }

  private handleRealmZeroAction(
    act: 'place' | 'rotate' | 'height_up' | 'height_down' | 'biome' | 'undo' | 'toggle_play' | 'publish'
  ): void {
    if (!this.realmZeroWorld) return;
    if (act === 'place') {
      if (this.rzBlueprint.pieces.length >= 115) {
        this.hud.showAlert('PIECE LIMIT REACHED (115 MAX)', 2.0);
        return;
      }
      const p = this.getRealmZeroCursorPos();
      this.rzBlueprint.pieces.push({
        id: `p_${Date.now().toString(36)}`,
        kind: this.rzSelectedPiece,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: this.rzRotY,
        scale: 1.0,
      });
      this.realmZeroWorld.rebuild(this.rzBlueprint);
      this.realmZeroWorld.spawnShockwave(p, 0x52f7ff, 4.2);
      this.sound.playAbility(7);
    } else if (act === 'rotate') {
      this.rzRotY = (this.rzRotY + Math.PI / 4) % (Math.PI * 2);
    } else if (act === 'height_up') {
      this.rzPlaceY = Math.min(16, this.rzPlaceY + 2);
      this.hud.showAlert(`PLACEMENT HEIGHT: ${this.rzPlaceY}m`, 1.2);
    } else if (act === 'height_down') {
      this.rzPlaceY = Math.max(0, this.rzPlaceY - 2);
      this.hud.showAlert(`PLACEMENT HEIGHT: ${this.rzPlaceY}m`, 1.2);
    } else if (act === 'biome') {
      const idx = PLAYABLE_BIOMES.indexOf(this.rzBlueprint.biome);
      const next = PLAYABLE_BIOMES[(idx + 1) % PLAYABLE_BIOMES.length];
      this.rzBlueprint.biome = next;
      this.realmZeroWorld.rebuild(this.rzBlueprint);
      this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere);
      this.hud.showAlert(`BIOME CHANGED TO ${next.toUpperCase()}`, 1.8);
    } else if (act === 'undo') {
      if (this.rzBlueprint.pieces.length > 0) {
        this.rzBlueprint.pieces.pop();
        this.realmZeroWorld.rebuild(this.rzBlueprint);
      }
    } else if (act === 'toggle_play') {
      this.rzPlayMode = !this.rzPlayMode;
      this.missionPhase = this.rzPlayMode ? 'creator_play' : 'creator_build';
      this.enemies.clear();
      this.realmZeroWorld.rebuild(this.rzBlueprint);
      this.hud.setRealmZeroToolbar(true, this.rzPlayMode);
      if (this.rzPlayMode) {
        this.sound.playBgm('bgm_impact');
        this.realmZeroWorld.spawners.forEach((sp, i) => {
          this.enemies.spawn(i % 2 === 0 ? 'stalker' : 'spitter', sp.clone());
        });
        this.hud.showAlert('REALM ZERO PLAY TEST ACTIVE!', 2.4);
      } else {
        this.sound.playBgm('bgm_haven');
        this.hud.showAlert('RETURNED TO REALM ZERO BUILD MODE', 2.0);
      }
      this.syncWindowState();
    }
  }

  private startCutscene(worldId: PlayableDimensionId): void {
    const nar = CHAPTER_NARRATIVES[worldId];
    this.cutsceneQueue = nar.introBeats;
    this.cutsceneIdx = 0;
    this.cutsceneTitle = nar.title;
    this.cutsceneSubtitle = nar.subtitle;
    this.screen = 'cutscene';
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.renderCutsceneBeat();
    this.syncWindowState();
  }

  private renderCutsceneBeat(): void {
    const beat = this.cutsceneQueue[this.cutsceneIdx];
    if (!beat) {
      this.finishCutscene();
      return;
    }
    this.hud.showCutscene(this.cutsceneTitle, this.cutsceneSubtitle, beat.speaker, beat.line);
    if (this.save.settings.voiceOverEnabled && typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(beat.line);
        utter.rate = 1.04;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech errors
      }
    }
  }

  private advanceCutscene(): void {
    this.cutsceneIdx++;
    if (this.cutsceneIdx >= this.cutsceneQueue.length) {
      this.finishCutscene();
    } else {
      this.renderCutsceneBeat();
    }
  }

  private finishCutscene(): void {
    if (typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.hud.hideCutscene();
    this.screen = 'playing';
    this.hud.showGameplayHud();
    this.enableTouchControls(true);
    this.hud.showAlert(`${this.cutsceneTitle} — STABILIZE 3 RELAYS`, 3.0);
    this.syncWindowState();
  }

  private enableTouchControls(active: boolean): void {
    if (!active) {
      setTouchControls(null);
      return;
    }
    setTouchControls({
      dpad: 'wasd',
      a: { label: 'ATK', key: this.save.settings.keyBindings.attack },
      b: { label: 'JUMP', key: this.save.settings.keyBindings.jump },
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
    this.clearActiveDynamicWorlds();
    this.enemies.clear();
    this.havenWorld.group.visible = true;
    this.activeWorld = 'haven';
    this.applyHavenAtmosphere();
    this.hud.showMainMenu();
    this.syncWindowState();
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  private spawnActiveWorldShockwave(pos: THREE.Vector3, color: number, maxRadius: number, duration = 0.55): void {
    if (this.dimensionWorld) {
      this.dimensionWorld.spawnShockwave(pos, color, maxRadius, duration);
    } else if (this.realmZeroWorld) {
      this.realmZeroWorld.spawnShockwave(pos, color, maxRadius, duration);
    }
  }

  private getActiveDebris() {
    if (this.activeWorld === 'haven') return this.havenWorld.debris;
    if (this.activeWorld === 'realm_zero' && this.realmZeroWorld) return this.realmZeroWorld.debris;
    return this.dimensionWorld?.debris ?? [];
  }

  private performPrimaryAttack(): void {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
    if (!this.player.triggerPrimaryAttack()) return;

    this.sound.playAttack(this.player.comboStep);
    const dmgMult = this.player.getDamageMultiplier(this.save.evolutionPath);
    const baseDmg = 24 * dmgMult;
    const fwd = this.player.getForwardDirection();
    const attackCenter = this.player.pos.clone().addScaledVector(fwd, 2.2);

    const debris = this.getActiveDebris();
    for (const d of debris) {
      if (d.mesh.position.distanceTo(attackCenter) < 3.4) {
        d.vel.addScaledVector(fwd, 14);
        d.vel.y = Math.max(d.vel.y, 4.5);
        d.rotVel.set(3, 4, 2);
        d.thrownByPlayer = true;
      }
    }

    // Check hits against Enemies
    if (this.dimensionWorld || (this.realmZeroWorld && this.rzPlayMode)) {
      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.pos.x - attackCenter.x, e.pos.z - attackCenter.z);
        if (dist < e.radius + 3.0) {
          const isBossCrit = e.kind === 'behemoth' && (this.player.pos.y > 0.7 || e.liftedTimer > 0);
          const dmg = isBossCrit ? baseDmg * 1.85 : baseDmg;
          const killed = this.enemies.damageEnemy(e, dmg, fwd, 9);
          this.sound.playHit(isBossCrit);
          this.vfx.emitBurst(e.pos, isBossCrit ? 0xffd24c : 0x2de2ff, isBossCrit ? 16 : 9);
          this.camShake = Math.max(this.camShake, isBossCrit ? 0.25 : 0.12);
          if (isBossCrit || killed) this.hitstopTimer = 0.04;

          if (this.save.evolutionPath === 'symbiote' || this.player.getInfectionStage() >= 4) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
          }
          if (killed) this.handleEnemyKilled(e.kind, e.pos);
        }
      }
    }

    // Check hits against live Multiplayer Remote Players (PvP & Symbiote Contagion!)
    if (this.multiplayer.isConnected()) {
      for (const rp of this.multiplayer.getRemotePlayers()) {
        if (rp.world !== this.activeWorld) continue;
        const dist = Math.hypot(rp.x - attackCenter.x, rp.z - attackCenter.z);
        if (dist < 3.6) {
          this.multiplayer.broadcastCombatHit(rp.id, Math.round(baseDmg * 0.75), this.player.infection);
          this.sound.playHit(false);
          this.vfx.emitBurst(new THREE.Vector3(rp.x, rp.y + 1, rp.z), 0xff2e5b, 12);
        }
      }
    }
  }

  public castAbility(slot: number): boolean {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return false;
    const debris = this.getActiveDebris();
    const combatActive = Boolean(this.dimensionWorld || (this.realmZeroWorld && this.rzPlayMode));

    const ok = this.abilities.cast(
      slot,
      this.elapsed,
      this.player,
      this.save.evolutionPath,
      this.save.abilityLevels,
      debris,
      combatActive ? this.enemies : null,
      {
        onSound: (s) => this.sound.playAbility(s),
        onShockwave: (pos, color, maxRadius) => this.spawnActiveWorldShockwave(pos, color, maxRadius),
        onBurst: (pos, color, count) => this.vfx.emitBurst(pos, color, count ?? 14),
        onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
        onCameraShake: (amt) => {
          this.camShake = Math.max(this.camShake, amt);
        },
        onComboTriggered: (combo: AbilityComboDef) => {
          this.lastComboName = combo.name;
          this.hud.showCombo(combo);
          this.unlockAchievement('first_combo');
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
    this.spawnActiveWorldShockwave(this.player.pos, 0x32f59b, 6.0);
    this.vfx.emitBurst(this.player.pos, 0x32f59b, 16);
    this.hud.showAlert('FRACTURE PURGE — SYMBIOTE SUPPRESSED', 1.8);
  }

  private handleEnemyKilled(kind: string, pos: THREE.Vector3): void {
    this.vfx.emitBurst(pos, kind === 'behemoth' ? 0x32f59b : 0xff2e5b, kind === 'behemoth' ? 32 : 14);
    if (kind === 'behemoth') {
      this.missionPhase = 'impact_victory';
      this.save.bossesDefeated++;
      if (this.dimensionWorld) {
        const wid = this.dimensionWorld.worldId;
        if (!this.save.completedWorlds.includes(wid)) {
          this.save.completedWorlds.push(wid);
        }
        if (wid === 'singularity') this.unlockAchievement('singularity_clear');
      }
      this.unlockAchievement('first_boss');
      if (this.save.completedWorlds.length >= 3) this.unlockAchievement('world_hopper');
      this.awardXpAndScore(650, 2500, 120);
      this.sound.playVictory();
      this.spawnActiveWorldShockwave(pos, 0x32f59b, 22, 1.0);
      this.camShake = 0.7;
      this.hitstopTimer = 0.06;
      void this.persistSave();
      this.screen = 'gameover';
      this.releasePointerLock();
      this.enableTouchControls(false);
      this.hud.openEndModal(
        true,
        this.activeWorld,
        Math.floor(this.score),
        this.dimensionWorld?.relays.length ?? 3,
        this.dimensionWorld?.relays.length ?? 3
      );
      this.syncWindowState();
    } else if (kind === 'brute') {
      this.awardXpAndScore(90, 250, 15);
    } else if (kind === 'sentinel' || kind === 'spitter') {
      this.awardXpAndScore(65, 160, 10);
    } else {
      this.awardXpAndScore(40, 100, 8);
    }
  }

  private triggerBossEncounter(): void {
    if (!this.dimensionWorld) return;
    this.missionPhase = 'impact_boss';
    const atmo = this.dimensionWorld.atmosphere;
    const bossPos = this.dimensionWorld.craterCenter.clone();
    const worldIndex = WORLDS.find((w) => w.id === this.dimensionWorld!.worldId)?.index ?? 1;
    this.enemies.spawn('behemoth', bossPos, {
      name: atmo.bossName,
      tint: atmo.bossTint,
      scale: atmo.bossScale,
      hpMultiplier: 1 + (worldIndex - 1) * 0.14,
    });
    this.dimensionWorld.spawnShockwave(bossPos, atmo.bossTint, 20, 0.9);
    this.vfx.emitBurst(bossPos, atmo.bossTint, 28);
    this.sound.playSymbioteRoar(true);
    this.camShake = 0.65;
    const nar = CHAPTER_NARRATIVES[this.dimensionWorld.worldId];
    this.hud.showAlert(nar?.bossRevealLine ?? `BOSS EMERGED: ${atmo.bossName}!`, 4.2);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.onResize());

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.draggingLook = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        if (this.screen === 'playing') this.pauseGame();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
      this.sound.unlock();
      if (e.button === 0) {
        if (!this.pointerLocked && !window.matchMedia?.('(pointer: coarse)').matches) {
          this.canvas.requestPointerLock?.();
        }
        if (this.activeWorld === 'realm_zero' && !this.rzPlayMode) {
          this.handleRealmZeroAction('place');
        } else {
          this.performPrimaryAttack();
        }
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
      if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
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
      // Do not hijack typing inside inputs/textareas
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.repeat) return;
      this.keys.add(e.code);

      if (this.screen === 'title' && !this.hud.isModalOpen()) {
        if (e.code === 'Enter' || e.code === 'Space') {
          this.enterWorld('haven');
        }
        return;
      }

      if (this.screen === 'cutscene') {
        if (e.code === 'Escape') this.finishCutscene();
        else if (e.code === 'Space' || e.code === 'Enter') this.advanceCutscene();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.hud.isDialogueOpen()) {
          this.hud.closeDialogue();
        } else if (this.hud.isModalOpen() && this.screen === 'playing') {
          this.hud.closeModal();
        } else if (this.screen === 'playing') {
          this.pauseGame();
        } else if (this.screen === 'paused') {
          this.resumeGame();
        }
        return;
      }

      if (this.screen !== 'playing' || this.hud.isModalOpen()) return;

      if (this.hud.isDialogueOpen()) {
        if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
          this.hud.advanceDialogue();
        }
        return;
      }

      const kb = this.save.settings.keyBindings;
      if (e.code === kb.jump || e.code === 'Space') this.jumpPressed = true;
      if (e.code === kb.attack) this.performPrimaryAttack();
      if (e.code === kb.purge) this.purgeInfection();

      // Realm Zero quick-place [B]
      if (this.activeWorld === 'realm_zero' && !this.rzPlayMode && e.code === 'KeyB') {
        this.handleRealmZeroAction('place');
        return;
      }

      if (e.code === kb.interact) {
        if (this.currentInteractAction) {
          this.currentInteractAction();
        } else {
          this.castAbility(3);
        }
        return;
      }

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
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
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

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.screen === 'title') {
      this.havenWorld.update(dt, this.elapsed);
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 29, 11.5, Math.cos(ang) * 29);
      this.camera.lookAt(0, 5.2, -3);
      return;
    }

    if (this.screen === 'cutscene') {
      this.vfx.update(dt, this.player.pos, this.elapsed);
      const ang = this.elapsed * 0.22;
      this.camera.position.set(
        this.player.pos.x + Math.sin(ang) * 16,
        this.player.pos.y + 8.5,
        this.player.pos.z + Math.cos(ang) * 16
      );
      this.camera.lookAt(this.player.pos.x, this.player.pos.y + 2.2, this.player.pos.z - 8);
      return;
    }

    if (this.screen !== 'playing') return;

    const kb = this.save.settings.keyBindings;
    const gp = this.pollGamepad(dt);
    let moveX = gp.moveX;
    let moveZ = gp.moveZ;
    if (!this.hud.isDialogueOpen() && !this.hud.isModalOpen()) {
      if (this.keys.has(kb.left) || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has(kb.right) || this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has(kb.forward) || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has(kb.backward) || this.keys.has('ArrowDown')) moveZ += 1;
    }
    const sprint = gp.sprint || this.keys.has(kb.sprint) || this.keys.has('ShiftRight');
    const jump = gp.jump || this.jumpPressed;
    this.jumpPressed = false;

    const obstacles =
      this.activeWorld === 'haven'
        ? this.havenWorld.obstacles
        : this.activeWorld === 'realm_zero' && this.realmZeroWorld
          ? this.realmZeroWorld.obstacles
          : this.dimensionWorld?.obstacles ?? [];
    const worldPlatforms =
      this.activeWorld === 'realm_zero' && this.realmZeroWorld
        ? this.realmZeroWorld.platforms
        : this.dimensionWorld?.platforms ?? [];
    const allPlatforms =
      worldPlatforms.length > 0
        ? [...this.abilities.architectBlocks, ...worldPlatforms]
        : this.abilities.architectBlocks;
    const debris = this.getActiveDebris();
    const bounds =
      this.activeWorld === 'haven'
        ? ({ type: 'circle', radius: this.havenWorld.arenaRadius } as const)
        : ({
            type: 'box',
            half: this.realmZeroWorld?.arenaHalfSize ?? this.dimensionWorld?.arenaHalfSize ?? 68,
          } as const);
    const gravityScale =
      this.dimensionWorld?.atmosphere.gravityScale ??
      this.realmZeroWorld?.atmosphere.gravityScale ??
      1.0;

    this.player.update(
      dt,
      this.elapsed,
      { moveX, moveZ, sprint, jump },
      this.save.evolutionPath,
      obstacles,
      allPlatforms,
      bounds,
      (isSprinting) => this.sound.playFootstep(isSprinting),
      () => this.sound.playJump(),
      gravityScale
    );

    // Check Apex Symbiote achievement
    if (this.player.getInfectionStage() === 4) {
      this.unlockAchievement('apex_symbiote');
    }

    const combatActive = Boolean(this.dimensionWorld || (this.realmZeroWorld && this.rzPlayMode));
    this.abilities.update(
      dt,
      this.player,
      debris,
      combatActive ? this.enemies : null,
      (kind, pos) => this.handleEnemyKilled(kind, pos),
      () => this.sound.playAbility(2)
    );

    this.vfx.update(dt, this.player.pos, this.elapsed);

    // Sync live 3D multiplayer remote player avatars
    this.remotePlayers.sync(dt, this.activeWorld, this.multiplayer.getRemotePlayers());

    let interactText: string | null = null;
    this.currentInteractAction = null;
    let relayProgress: number | null = null;
    let compassTargetPos = new THREE.Vector3(0, 0, -24);
    let compassLabel = 'PORTAL';

    if (this.activeWorld === 'haven') {
      this.havenWorld.update(dt, this.elapsed);

      if (this.player.pos.distanceTo(this.havenWorld.purifierPos) < 2.8) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30 * dt);
        this.player.infection = Math.max(0, this.player.infection - 40 * dt);
      }

      const distCmd = this.player.pos.distanceTo(this.havenWorld.commanderPos);
      const distLyra = this.player.pos.distanceTo(this.havenWorld.lyraPos);
      const distMp = this.player.pos.distanceTo(this.havenWorld.mpTerminalPos);
      const distArm = this.player.pos.distanceTo(this.havenWorld.armoryPos);

      if (distCmd < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO COMMANDER VANCE (MISSION HQ)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue('vance');
        };
      } else if (distLyra < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO DR. LYRA CHEN (FRACTURE RESEARCH LAB)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue('lyra');
        };
      } else if (distMp < 4.4 && !this.hud.isModalOpen()) {
        interactText = '[E] OPEN MULTIPLAYER OPS TERMINAL';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          void this.hud.openMultiplayerModal();
        };
      } else if (distArm < 4.0 && !this.hud.isModalOpen()) {
        interactText = '[E] OPEN ARMORY & ABILITY UPGRADES';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openCharacterModal(this.save);
        };
      } else {
        // Check all 9 portals in Last Haven's Portal Nexus Ring!
        for (const p of this.havenWorld.portals) {
          const dp = this.player.pos.distanceTo(p.pos);
          if (dp < 4.4) {
            interactText = `[E] ENTER ${p.name}`;
            this.currentInteractAction = () => this.enterWorld(p.worldId);
            if (dp < 1.95) {
              this.enterWorld(p.worldId);
              return;
            }
            break;
          }
        }
      }

      compassTargetPos = this.havenWorld.portalPos;
      compassLabel = 'PORTAL NEXUS';
    } else if (this.activeWorld === 'realm_zero' && this.realmZeroWorld) {
      const rz = this.realmZeroWorld;
      rz.update(dt, this.elapsed);

      if (!this.rzPlayMode) {
        rz.setPreviewCursor(true, this.getRealmZeroCursorPos(), this.rzSelectedPiece, this.rzRotY);
      } else {
        rz.setPreviewCursor(false, this.player.pos, this.rzSelectedPiece, 0);
      }

      // Jump pads
      for (const jp of rz.jumpPads) {
        if (Math.hypot(this.player.pos.x - jp.pos.x, this.player.pos.z - jp.pos.z) < jp.radius && this.player.pos.y < jp.pos.y + 1.5) {
          this.player.vel.y = jp.boostY;
          this.player.grounded = false;
          this.sound.playJump();
          this.vfx.emitBurst(jp.pos, 0x2de2ff, 12);
        }
      }

      // Purifiers
      for (const pad of rz.purifiers) {
        if (this.player.pos.distanceTo(pad) < 3.0) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
        }
      }

      // Play-mode relays, hazards, enemies
      if (this.rzPlayMode) {
        for (const hz of rz.hazards) {
          if (Math.hypot(this.player.pos.x - hz.pos.x, this.player.pos.z - hz.pos.z) < hz.radius && this.player.pos.y < hz.pos.y + 1.2) {
            const hit = this.player.takeDamage(14 * dt, 18 * dt, this.save.evolutionPath);
            if (hit) this.hud.flashDamage();
          }
        }
        for (const r of rz.relays) {
          if (!r.stabilized && this.player.pos.distanceTo(r.pos) < 5.0) {
            r.progress = Math.min(1, r.progress + dt * 0.35);
            relayProgress = r.progress;
            if (r.progress >= 1) {
              r.stabilized = true;
              this.awardXpAndScore(100, 300, 20);
              this.sound.playRelayStabilized();
              rz.spawnShockwave(r.pos, 0x32f59b, 12);
            }
          }
        }
        this.enemies.update(dt, this.player.pos, this.abilities.getTimeSlowPos(), rz.obstacles, rz.arenaHalfSize, {
          onPlayerHit: (dmg, inf, heavy) => {
            if (this.player.takeDamage(dmg, inf, this.save.evolutionPath)) {
              this.sound.playPlayerHurt();
              this.hud.flashDamage();
              if (heavy) this.camShake = Math.max(this.camShake, 0.35);
            }
          },
          onBossSlam: (pos, rad) => rz.spawnShockwave(pos, 0xff2e5b, rad),
          onBossPhase2: () => {},
          onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
        });
      }

      compassTargetPos = rz.relays[0]?.pos ?? new THREE.Vector3(0, 0, -12);
      compassLabel = this.rzPlayMode ? 'CUSTOM RELAY' : 'BUILD GRID';
    } else if (this.dimensionWorld) {
      const dw = this.dimensionWorld;
      const atmo = dw.atmosphere;

      dw.update(dt, this.elapsed, this.abilities.getTimeSlowPos(), (pos, radius) => {
        this.sound.playMeteorImpact();
        this.vfx.emitBurst(pos, atmo.accentHex, 20, 11);
        const pDist = Math.hypot(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
        if (pDist < 26) {
          this.camShake = Math.max(this.camShake, (1 - pDist / 26) * 0.65);
        }
        if (pDist < radius && this.player.pos.y < 3.5) {
          const hit = this.player.takeDamage(26, 6, this.save.evolutionPath);
          if (hit) {
            this.sound.playPlayerHurt();
            this.hud.flashDamage();
          }
        }
        for (const d of dw.debris) {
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

      // Jump pads (Voidfall, Drowning, Singularity)
      for (const jp of dw.jumpPads) {
        if (Math.hypot(this.player.pos.x - jp.pos.x, this.player.pos.z - jp.pos.z) < jp.radius && this.player.pos.y < 1.2) {
          this.player.vel.y = jp.boostY;
          this.player.grounded = false;
          this.sound.playJump();
          this.vfx.emitBurst(jp.pos, atmo.accentHex, 14);
        }
      }

      // Singularity rotating laser sweep hazard
      for (const l of dw.lasers) {
        if (this.player.pos.y < 1.7 && this.player.phaseTimer <= 0) {
          const cos = Math.cos(l.angle);
          const sin = Math.sin(l.angle);
          // Distance from player to infinite line passing through origin along (cos, -sin)
          const along = this.player.pos.x * cos - this.player.pos.z * sin;
          const perp = Math.abs(this.player.pos.x * sin + this.player.pos.z * cos);
          if (Math.abs(along) < l.length && perp < 0.85) {
            if (this.player.takeDamage(18, 4, this.save.evolutionPath)) {
              this.sound.playPlayerHurt();
              this.hud.flashDamage();
            }
          }
        }
      }

      // Dynamic Sky / Artillery / Volcanic / Void hazard scheduler
      if (
        atmo.hazardKind === 'meteors' ||
        atmo.hazardKind === 'volcano' ||
        atmo.hazardKind === 'artillery' ||
        atmo.hazardKind === 'void_rifts'
      ) {
        this.meteorTimer -= dt;
        if (this.meteorTimer <= 0) {
          this.meteorTimer = this.missionPhase === 'impact_boss' ? 4.4 : 6.4;
          const count = this.missionPhase === 'impact_boss' ? 2 : 1;
          this.sound.playMeteorWhistle();
          for (let i = 0; i < count; i++) {
            const offsetAngle = Math.random() * Math.PI * 2;
            const offsetR = 3.5 + Math.random() * 14;
            const tx = THREE.MathUtils.clamp(this.player.pos.x + Math.cos(offsetAngle) * offsetR, -56, 56);
            const tz = THREE.MathUtils.clamp(this.player.pos.z + Math.sin(offsetAngle) * offsetR, -56, 56);
            dw.spawnMeteor(new THREE.Vector3(tx, 0, tz), 5.6);
          }
        }
      }

      // Per-world Environmental Survival Meter (Whiteout Thermal / Inferno Heat / Drowning Oxygen / Extinction Spores)
      let onPad = false;
      for (const pad of dw.purifiers) {
        if (this.player.pos.distanceTo(pad) < 3.2) {
          onPad = true;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
          this.envMeter = Math.min(100, this.envMeter + 36 * dt);
        }
      }
      if (!onPad) {
        if (atmo.hazardKind === 'blizzard') {
          this.envMeter = Math.max(0, this.envMeter - 3.6 * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 5.5 * dt);
        } else if (atmo.hazardKind === 'oxygen') {
          this.envMeter = Math.max(0, this.envMeter - 3.4 * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 6.0 * dt);
        } else if (atmo.hazardKind === 'volcano') {
          const nearCore = this.player.pos.length() < 12;
          this.envMeter = Math.max(0, this.envMeter - (nearCore ? 8.0 : 1.6) * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 5.5 * dt);
        } else if (atmo.hazardKind === 'spores') {
          this.envMeter = Math.max(0, this.envMeter - 2.2 * dt);
          if (this.player.shieldTimer <= 0) {
            this.player.infection = Math.min(100, this.player.infection + 1.5 * dt);
          }
        } else {
          this.envMeter = Math.min(100, this.envMeter + 8 * dt);
        }
      }

      // Stabilize Fracture Relays
      let stabilizedCount = 0;
      let nearestUnstable: { pos: THREE.Vector3; name: string; dist: number } | null = null;
      for (const r of dw.relays) {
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
            this.unlockAchievement('first_relay');
            this.awardXpAndScore(180, 500, 35);
            this.sound.playRelayStabilized();
            dw.spawnShockwave(r.pos, 0x32f59b, 14, 0.8);
            this.vfx.emitBurst(r.pos, 0x32f59b, 22);
            this.hud.showAlert(`${r.name} STABILIZED (${stabilizedCount}/${dw.relays.length})`, 2.8);
            this.multiplayer.broadcastObjectiveProgress(stabilizedCount, 0, 1);
            void this.persistSave();
            if (stabilizedCount < dw.relays.length) {
              const roster = this.getWorldEnemyRoster(dw.worldId);
              this.enemies.spawn(roster[0], r.pos.clone().add(new THREE.Vector3(8, 0, 6)));
              this.enemies.spawn(roster[1], r.pos.clone().add(new THREE.Vector3(-8, 0, 6)));
            }
          }
        }
      }

      if (this.missionPhase === 'impact_relays' && stabilizedCount >= dw.relays.length) {
        this.triggerBossEncounter();
      }

      // Wave reinforcements
      if (this.missionPhase === 'impact_relays') {
        this.waveSpawnTimer -= dt;
        const maxEnemies =
          this.multiplayer.isConnected() && this.multiplayer.getGameMode() === 'survival_coop' ? 8 : 5;
        if (this.waveSpawnTimer <= 0 && this.enemies.getAliveCount() < maxEnemies) {
          this.waveSpawnTimer = 10.5;
          const a = Math.random() * Math.PI * 2;
          const sp = new THREE.Vector3(
            THREE.MathUtils.clamp(this.player.pos.x + Math.cos(a) * 24, -55, 55),
            0,
            THREE.MathUtils.clamp(this.player.pos.z + Math.sin(a) * 24, -55, 55)
          );
          const roster = this.getWorldEnemyRoster(dw.worldId);
          this.enemies.spawn(roster[Math.floor(Math.random() * roster.length)], sp);
        }
      }

      // Update Enemies & Boss
      this.enemies.update(dt, this.player.pos, this.abilities.getTimeSlowPos(), dw.obstacles, dw.arenaHalfSize, {
        onPlayerHit: (dmg, inf, heavy) => {
          const took = this.player.takeDamage(dmg, inf, this.save.evolutionPath);
          if (took) {
            this.sound.playPlayerHurt();
            this.hud.flashDamage();
            if (heavy) this.camShake = Math.max(this.camShake, 0.4);
          }
        },
        onBossSlam: (pos, radius) => {
          dw.spawnShockwave(pos, atmo.bossTint, radius, 0.6);
          this.vfx.emitBurst(pos, atmo.bossTint, 18);
          this.sound.playMeteorImpact();
          this.camShake = Math.max(this.camShake, 0.45);
        },
        onBossPhase2: (bossPos) => {
          this.hud.showAlert(`${atmo.bossName} ENRAGED — PHASE 2 ENGAGED!`, 3.6);
          this.sound.playSymbioteRoar(true);
          const roster = this.getWorldEnemyRoster(dw.worldId);
          this.enemies.spawn(roster[0], bossPos.clone().add(new THREE.Vector3(7, 0, 5)));
          this.enemies.spawn(roster[1], bossPos.clone().add(new THREE.Vector3(-7, 0, 5)));
        },
        onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
      });

      const boss = this.enemies.getBoss();
      if (boss) {
        compassTargetPos = boss.pos;
        compassLabel = 'BOSS';
      } else if (nearestUnstable) {
        compassTargetPos = nearestUnstable.pos;
        compassLabel = 'RELAY';
      }

      if (this.player.hp <= 0) {
        this.screen = 'gameover';
        this.releasePointerLock();
        this.enableTouchControls(false);
        this.hud.openEndModal(false, this.activeWorld, Math.floor(this.score), stabilizedCount, dw.relays.length);
        this.syncWindowState();
        return;
      }
    }

    // Center directional shadow frustum on player
    this.sunLight.position.set(this.player.pos.x + 28, 46, this.player.pos.z + 24);
    this.sunLight.target.position.copy(this.player.pos);
    this.sunLight.target.updateMatrixWorld();

    this.updateCamera(dt);

    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const deg = ((-this.player.camYaw * 180) / Math.PI + 360) % 360;
    const compassDir = dirs[Math.round(deg / 45) % 8];
    const distTarget = Math.round(this.player.pos.distanceTo(compassTargetPos));

    const boss = this.enemies.getBoss();
    const activeRelays = this.dimensionWorld?.relays ?? this.realmZeroWorld?.relays ?? [];
    const stabilizedCount = activeRelays.filter((r) => r.stabilized).length;
    const showEnv = Boolean(
      this.dimensionWorld &&
        ['blizzard', 'volcano', 'oxygen', 'spores'].includes(this.dimensionWorld.atmosphere.hazardKind)
    );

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
      envMeter: this.envMeter,
      envLabel: this.dimensionWorld?.atmosphere.envLabel ?? 'SUIT INTEGRITY',
      showEnvMeter: showEnv,
      surgeActive: this.player.surgeTimer > 0,
      shieldActive: this.player.shieldTimer > 0 && this.player.shieldHp > 0,
      score: this.score,
      relaysStabilized: stabilizedCount,
      relaysTotal: Math.max(1, activeRelays.length),
      cooldowns: this.abilities.cooldowns,
      compassDir,
      compassTargetText: `${compassLabel} ${distTarget}m`,
      interactText,
      relayProgress,
      bossActive: Boolean(boss),
      bossName: boss?.bossName ?? this.dimensionWorld?.atmosphere.bossName ?? 'APEX BOSS',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      mpRoomCode: this.multiplayer.getRoomCode(),
      mpMode: this.multiplayer.getGameMode(),
      mpCount: this.multiplayer.getRemotePlayers().length + 1,
    });

    this.multiplayer.broadcastPlayerState(
      { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
      this.player.facingYaw,
      this.player.hp,
      this.player.infection,
      this.activeWorld,
      this.player.shieldTimer > 0 && this.player.shieldHp > 0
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
    this.renderFrame();
    this.scheduleNextFrame();
  }

  private syncWindowState(): void {
    document.body.dataset.state = this.screen;
    if (!window.game) return;
    const boss = this.enemies?.getBoss() ?? null;
    const activeRelays = this.dimensionWorld?.relays ?? this.realmZeroWorld?.relays ?? [];
    const stabilizedCount = activeRelays.filter((r) => r.stabilized).length;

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
      envMeter: Math.round(this.envMeter),
      envLabel: this.dimensionWorld?.atmosphere.envLabel ?? 'SAFE',
      relaysStabilized: stabilizedCount,
      relaysTotal: activeRelays.length || 3,
      bossActive: Boolean(boss),
      bossName: boss?.bossName ?? '',
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      enemiesAlive: this.enemies?.getAliveCount() ?? 0,
      multiplayerConnected: this.multiplayer.isConnected(),
      multiplayerRoom: this.multiplayer.getRoomCode(),
      remotePlayersCount: this.multiplayer.getRemotePlayers().length,
      lastCombo: this.lastComboName,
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
        envMeter: 100,
        envLabel: 'SAFE',
        relaysStabilized: 0,
        relaysTotal: 3,
        bossActive: false,
        bossName: '',
        bossHp: 0,
        bossMaxHp: 0,
        enemiesAlive: 0,
        multiplayerConnected: false,
        multiplayerRoom: null,
        remotePlayersCount: 0,
        lastCombo: null,
        player: { x: 0, y: 0, z: 22, yaw: Math.PI },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        const fixedDt = 1 / 60;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(fixedDt);
        }
        this.renderFrame();
      },
      pause: () => this.pauseGame(),
      resume: () => this.resumeGame(),
      deployToWorld: (w) => this.enterWorld(w, true),
      warpToObjective: () => {
        if (this.activeWorld === 'haven') {
          this.player.pos.set(0, 0, -21);
          this.player.syncTransform();
        } else if (this.dimensionWorld) {
          const nextRelay = this.dimensionWorld.relays.find((r) => !r.stabilized);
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
      openRealmZero: () => this.openRealmZero(),
    };
  }
}

const game = new AfterzeroGame();
void game.init();
