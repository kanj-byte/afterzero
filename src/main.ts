import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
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
  DIFFICULTY_PROFILES,
  WORLDS,
} from './core/data.js';
import { loadAllAssets, type LoadedAssets } from './core/assets.js';
import {
  createArchitecturalMaterials,
  createAtmosphericSkyDome,
  type ArchitecturalMaterials,
  type AtmosphericSkyDome,
} from './core/pbrMaterials.js';
import { SHARED_SHADER_UNIFORMS } from './core/advancedShaders.js';
import { CinematicPass, type GradeWorldKey } from './core/cinematicPass.js';
import { warmupShaders } from './core/shaderWarmup.js';
import {
  grantAchievement,
  resolveCampaignEnding,
  sanitizeText,
  upgradeAbilityInSave,
} from './core/rules.js';
import { CHAPTER_NARRATIVES, type CutsceneBeat } from './core/story.js';
import {
  CAMPAIGN_SEQUENCE,
  CHAPTER_PLANS,
  getChapterIndexForWorld,
  getNextDimension,
} from './story/campaignDirector.js';
import { getActiveStepForQuest, getQuestsForWorld, tryAdvanceOpenWorldQuests } from './story/openWorldCampaign.js';
import { ARMOR_TIERS, HOME_TROPHIES, WORLD_FACTIONS } from './world/openWorldData.js';
import { WorldSimulationEngine } from './systems/worldSimulation.js';
import {
  OPTIONAL_WORLD_BOSSES,
  computeSkillBonuses,
  unlockSkillNodeInSave,
  type ComputedSkillBonuses,
} from './systems/rpgSystem.js';
import {
  BOSS_INTROS,
  CHAPTER_OUTROS,
  CHORUS_BOSS,
  ENDINGS,
  INFECTION_WHISPERS,
  LORE_LOGS,
  MOMENT_LINES,
  NPC_INFECTED_REACTIONS,
  PROLOGUE_BEATS,
  PROLOGUE_TUTORIAL,
  SIDE_MISSIONS,
  type SideMissionDef,
} from './story/campaignData.js';
import {
  SymbioteRuntime,
  WEAPONS_CATALOG,
  canUnlockWeapon,
  canUpgradeWeapon,
  craftItem,
  getWeaponDef,
  getWeaponStats,
  getWeaponUpgradeCost,
  unlockMutation,
  type CraftRecipeId,
  type SymbioteAbilitySlotIndex,
} from './systems/symbioteSystem.js';
import { VfxSystem } from './core/vfx.js';
import { SoundSystem, type AudioWorldKey } from './audio/sound.js';
import { createHavenWorld, type HavenWorldContext } from './world/havenWorld.js';
import { createMultiverseHub, type MultiverseHubContext } from './world/multiverseHub.js';
import {
  createDimensionWorld,
  type DimensionWorldContext,
  type WorldAtmosphereConfig,
} from './world/dimensionWorlds.js';
import { createRealmZeroWorld, type RealmZeroContext } from './world/realmZero.js';
import { PlayerController } from './entities/player.js';
import {
  EnemyManager,
  getVariantForWorld,
  type EnemyKind,
  type EnemyUnit,
} from './entities/enemies.js';
import { FractureAbilitySystem } from './abilities/fractureAbilities.js';
import { RemotePlayerManager, WebSocketMultiplayerClient } from './net/multiplayer.js';
import { HudManager } from './ui/hud.js';
import type {
  AbilityComboDef,
  ArmorTierId,
  EvolutionPath,
  FightingStyleId,
  GameSettings,
  HomeThemeId,
  MissionPhase,
  MultiplayerMatchState,
  MultiplayerMode,
  NetworkEnemySnapshot,
  ObstacleBox,
  PlayableDimensionId,
  PlayerCustomization,
  RealmZeroBlueprint,
  RealmZeroPieceKind,
  RealmZeroStoryConfig,
  SaveData,
  ScreenState,
  SkillNodeId,
  SymbioteMutationId,
  WeaponId,
  WorldId,
} from './types.js';

const SAVE_KEY = 'afterzero_save_v3';
const LEGACY_SAVE_KEYS = ['afterzero_save_v2', 'afterzero_save_v1'];

function saveKeyForSlot(slot: 1 | 2 | 3): string {
  return slot === 1 ? SAVE_KEY : `afterzero_save_slot${slot}_v3`;
}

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
  private gtaoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: CinematicPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private currentSunDir = new THREE.Vector3(0.48, 0.56, 0.67).normalize();

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sky: AtmosphericSkyDome;
  private fog: THREE.FogExp2;

  private assets!: LoadedAssets;
  private archMats!: ArchitecturalMaterials;
  private sound = new SoundSystem();
  private vfx = new VfxSystem();
  private symbiote = new SymbioteRuntime();
  private worldSim = new WorldSimulationEngine();
  private baseSunIntensity = 2.55;
  private baseHemiIntensity = 1.25;
  private baseFogDensity = 0.0042;
  private hud!: HudManager;
  private player!: PlayerController;
  private abilities = new FractureAbilitySystem();
  private enemies!: EnemyManager;
  private remotePlayers!: RemotePlayerManager;
  private multiplayer!: WebSocketMultiplayerClient;

  private havenWorld!: HavenWorldContext;
  private multiverseHub!: MultiverseHubContext;
  private dimensionWorld: DimensionWorldContext | null = null;
  private realmZeroWorld: RealmZeroContext | null = null;

  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private activeSaveSlot: 1 | 2 | 3 = 1;
  private skillBonuses: ComputedSkillBonuses = computeSkillBonuses([]);
  private lastSpaceTapMs = 0;
  private activeOptionalBossId: string | null = null;
  private screen: ScreenState = 'title';
  private activeWorld: WorldId = 'haven';
  private missionPhase: MissionPhase = 'haven_explore';

  private score = 0;
  private elapsed = 0;
  private camShake = 0;
  private hitstopTimer = 0;
  private meteorTimer = 4.0;
  private waveSpawnTimer = 5.0;
  private survivalWaveKills = 0;
  private envMeter = 100;
  private lastComboName: string | null = null;
  private timer = new THREE.Timer();

  // Dynamic Fracture Events, Boss Intros, & World Collapse Escape!
  private fractureEventTimer = 32.0;
  private activeGravityOverride: number | null = null;
  private gravityOverrideTimer = 0;
  private collapseTimer = 0;
  private bossIntroTimer = 0;
  private bossIntroFocusPos = new THREE.Vector3();
  private quarantineBarkTimer = 0;

  // Cinematic Portal Transit state
  private portalTransitTimer = 0;
  private portalTransitDuration = 1.25;
  private portalTransitTarget: WorldId | null = null;
  private portalTransitSwapped = false;
  private portalTransitFocus = new THREE.Vector3();

  // Grounded cinematic over-the-shoulder camera state
  private currentShoulderX = 0.42;
  private currentFovOffset = 0;
  private currentCamDist = 6.9;

  // Prologue Tutorial & World Side Mission tracking
  private tutorialStepIndex = 0;
  private activeWorldSideProgress = new Map<string, number>();
  private latestRemoteEnemies: NetworkEnemySnapshot[] | null = null;
  private latestMatchState: MultiplayerMatchState | null = null;

  // Cutscene state
  private cutsceneQueue: CutsceneBeat[] = [];
  private cutsceneIdx = 0;
  private cutsceneTitle = '';
  private cutsceneSubtitle = '';
  private cutsceneOnComplete: (() => void) | null = null;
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
  private tempProjVec = new THREE.Vector3();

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
    // Technique L: ACES Filmic Tone Mapping for natural skin tones, deep shadows & HDR highlights
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    // PCFSoftShadowMap was removed in three r18x; PCFShadowMap is its supported replacement
    // (Three already fell back to it at runtime, logging a deprecation warning).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#4b6076', 0.0044);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.56;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      420
    );

    this.hemiLight = new THREE.HemisphereLight(0x9ec8e8, 0x3b352e, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe4bc, 2.55);
    this.sunLight.position.set(36, 52, 26);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 165;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6cb8e8, 0.58);
    this.rimLight.position.set(-28, 24, -26);
    this.scene.add(this.rimLight);

    this.sky = createAtmosphericSkyDome();
    this.scene.add(this.sky.mesh);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Technique D: Real Screen-Space Ground Truth Ambient Occlusion (GTAO) on High/Ultra
      this.gtaoPass = new GTAOPass(this.scene, this.camera, window.innerWidth, window.innerHeight);
      this.gtaoPass.output = GTAOPass.OUTPUT.Default;
      this.gtaoPass.blendIntensity = 0.64;
      this.gtaoPass.updateGtaoMaterial({
        radius: 0.44,
        distanceExponent: 1.35,
        thickness: 1.0,
        scale: 1.0,
        samples: 12,
        distanceFallOff: 1.0,
      });
      this.gtaoPass.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 12,
      });
      this.composer.addPass(this.gtaoPass);

      // Technique K: Selective High-Threshold Emissive Bloom (only real fire, lava & Fracture energy bloom)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
        0.09,
        0.22,
        1.25
      );
      this.composer.addPass(this.bloomPass);
      this.cinematicPass = new CinematicPass();
      this.cinematicPass.setProfile('title', 0.01);
      this.composer.addPass(this.cinematicPass.pass);
      this.composer.addPass(new OutputPass());
      this.smaaPass = new SMAAPass();
      this.composer.addPass(this.smaaPass);
    }
  }

  public async init(): Promise<void> {
    this.multiplayer = new WebSocketMultiplayerClient({
      onRoomJoined: (room, self) => {
        this.unlockAchievement('squad_link');
        this.latestRemoteEnemies = null;
        this.hud.showAlert(
          `SQUAD CONNECTED // ROOM ${room.code} (${room.mode.toUpperCase()})${this.multiplayer.isHost() ? ' [HOST]' : ''}`,
          3.4
        );
        if (room.world !== this.activeWorld || this.screen === 'title') {
          this.enterWorld(room.world, true);
        }
        if (self.infection > 0) {
          this.player.infection = self.infection;
          this.hud.showAlert('PATIENT ZERO: YOU ARE STAGE 4 SYMBIOTE — HUNT & INFECT FRIENDS!', 4.4);
        }
        if (room.mode === 'creator_worlds' && this.multiplayer.isHost()) {
          this.multiplayer.syncCreatorBlueprint(this.rzBlueprint);
        }
        this.syncWindowState();
      },
      onRoomLeft: () => {
        this.remotePlayers?.clear();
        this.latestRemoteEnemies = null;
        this.latestMatchState = null;
        this.chatLog = [];
        this.hud.showAlert('DISCONNECTED FROM SQUAD LOBBY', 2.2);
        this.syncWindowState();
      },
      onHostChanged: (isHost, hostName) => {
        this.hud.showAlert(
          isHost ? 'YOU ARE NOW ROOM HOST (ENEMY AUTHORITY ACTIVE)' : `HOST MIGRATED TO ${hostName}`,
          3.0
        );
      },
      onEnemiesSync: (snaps) => {
        if (!this.multiplayer.isHost()) {
          this.latestRemoteEnemies = snaps;
        }
      },
      onEnemyDamageRequest: (enemyId, damage, poiseDamage, fromCallsign) => {
        if (!this.multiplayer.isHost()) return;
        const unit = this.enemies.getEnemyById(enemyId);
        if (!unit) return;
        const res = this.enemies.damageEnemy(unit, damage, undefined, 0, poiseDamage);
        this.vfx.emitBurst(unit.pos, 0x2de2ff, 8);
        if (res.killed) {
          this.handleEnemyKilled(unit.kind, unit.pos);
          this.hud.showAlert(`${fromCallsign} ELIMINATED ${unit.kind.toUpperCase()}`, 1.8);
        }
      },
      onMatchState: (match) => {
        this.latestMatchState = match;
        if (this.dimensionWorld) {
          this.dimensionWorld.setCureCratePos(match.cureCratePos ?? null);
        }
        if (match.winnerText) {
          this.hud.showAlert(match.winnerText, 4.5);
        }
      },
      onFractureEvent: (eventType, duration) => {
        this.triggerLocalFractureEventVisual(eventType, duration);
      },
      onBlueprintSync: (bp) => {
        if (!this.multiplayer.isHost()) {
          this.rzBlueprint = structuredClone(bp);
          if (this.activeWorld === 'realm_zero' && this.realmZeroWorld) {
            this.realmZeroWorld.rebuild(this.rzBlueprint);
            this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere, this.rzBlueprint.biome);
            this.hud.showAlert(`SYNCED REALM ZERO: ${bp.name.toUpperCase()}`, 2.4);
          }
        }
      },
      onRemoteAbility: (_pid, callsign, abilityId, pos) => {
        const vPos = new THREE.Vector3(pos.x, pos.y, pos.z);
        const colors = [0x9b6bff, 0x2de2ff, 0x3be8ff, 0xffd24c, 0x52f7ff, 0x32f59b, 0x63b8ff, 0xff8a2b];
        const col = colors[(abilityId - 1) % colors.length] ?? 0x2de2ff;
        this.spawnActiveWorldShockwave(vPos, col, abilityId === 3 ? 12 : 8);
        this.vfx.emitBurst(vPos, col, 14);
        this.sound.playAbility(abilityId);
        // Apply PvP ability knockback in competitive modes!
        const mode = this.multiplayer.getGameMode();
        if ((mode === 'fracture_arena' || mode === 'faction_wars') && this.player.pos.distanceTo(vPos) < 10) {
          if (abilityId === 1) {
            this.player.vel.y = 13.5;
            this.player.grounded = false;
            this.hud.showAlert(`${callsign} LIFTED YOU WITH GRAVITY SHIFT!`, 2.0);
          } else if (abilityId === 3) {
            const push = this.player.pos.clone().sub(vPos).setY(0).normalize();
            this.player.vel.addScaledVector(push, 16);
          }
        }
      },
      onLocalDamaged: (fromCallsign, damage, newHp) => {
        this.player.hp = Math.min(this.player.hp, newHp);
        this.sound.playPlayerHurt();
        this.hud.flashDamage();
        this.cinematicPass?.setDamagePulse(0.75);
        this.hud.showAlert(`HIT BY ${fromCallsign} (-${Math.round(damage)} HP)`, 1.8);
      },
      onLocalInfected: (fromCallsign, _delta, newInfection, newStage) => {
        if (this.symbiote.isImmune()) {
          this.hud.showAlert(`CURE IMMUNITY BLOCKED ${fromCallsign}'S INFECTION!`, 2.0);
          return;
        }
        this.player.infection = Math.max(this.player.infection, newInfection);
        this.sound.playSymbioteRoar(false);
        this.hud.flashDamage();
        const bark = MOMENT_LINES.teammateInfected[Math.floor(Math.random() * MOMENT_LINES.teammateInfected.length)];
        this.hud.showAlert(`INFECTED BY ${fromCallsign} (STAGE ${newStage})! ${bark.speaker}: ${bark.line}`, 3.6);
      },
      onLocalSuppressed: (fromCallsign, newInfection, _newStage, isCure) => {
        this.player.infection = newInfection;
        if (isCure) {
          this.symbiote.applyCureSerum();
          this.player.immunityTimer = 12;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
        }
        this.sound.playCure();
        this.vfx.emitPillar(this.player.pos, 1.5, 6, 0x32f59b, 0.85);
        this.hud.showAlert(
          isCure
            ? `${fromCallsign} CURED YOUR SYMBIOTE INFECTION!`
            : `${fromCallsign} SUPPRESSED YOUR INFECTION (${Math.round(newInfection)}%)`,
          3.0
        );
      },
      onLocalRevived: (fromCallsign) => {
        this.player.downed = false;
        this.player.downedTimer = 0;
        this.player.hp = Math.max(this.player.hp, 65);
        this.sound.playCure();
        this.vfx.emitBurst(this.player.pos, 0x32f59b, 20);
        this.hud.showAlert(`${fromCallsign} REVIVED YOU! BACK IN THE FIGHT!`, 3.0);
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
      onContinueCampaign: () => this.continueCampaign(),
      onStartPrologue: () => this.startPrologue(),
      onDeployWorld: (w) => this.enterWorld(w),
      onOpenRealmZero: (bp) => this.openRealmZero(bp),
      onSelectPath: (path) => this.selectEvolutionPath(path),
      onUpgradeAbility: (slotIdx) => this.upgradeAbility(slotIdx),
      onUnlockOrEquipWeapon: (id) => this.unlockOrEquipWeapon(id),
      onUpgradeWeapon: (id) => this.upgradeWeapon(id),
      onUnlockOrEquipArmor: (id) => this.unlockOrEquipArmor(id),
      onUnlockSkillNode: (id) => this.unlockSkillNode(id),
      onSwitchSaveSlot: (slot) => void this.switchSaveSlot(slot),
      onStartNewGameInSlot: (slot) => void this.startNewGameInSlot(slot),
      getActiveSaveSlot: () => this.activeSaveSlot,
      onSelectFightingStyle: (id) => this.selectFightingStyle(id),
      onSelectHomeTheme: (id) => this.selectHomeTheme(id),
      onAdvanceWorldTime: (hours) => this.advanceWorldTime(hours),
      onFastTravelRegion: (worldId, x, z, name) => this.fastTravelToRegion(worldId, x, z, name),
      onOpenWorldMap: () => this.openWorldMap(),
      onUpdateRealmZeroStory: (story) => this.updateRealmZeroStory(story),
      getRealmZeroBlueprint: () => this.rzBlueprint,
      onCycleWeapon: () => this.cycleEquippedWeapon(),
      onCraftItem: (id) => this.craftFieldItem(id),
      onUnlockMutation: (id) => this.unlockSymbioteMutation(id),
      onUseCureOrPurge: () => this.purgeOrCureInfection(),
      onUseSuppressor: () => this.triggerSuppressorOrRescue(),
      onUseMedInjector: () => this.useMedInjector(),
      onCastSymbioteAbility: (slotIdx) => this.castSymbioteAbility(slotIdx),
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
      onQuickMatch: (mode, world) => {
        this.multiplayer.quickMatch({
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
        isHost: this.multiplayer.isHost(),
        mode: this.multiplayer.getGameMode(),
        currentWorld: this.activeWorld,
        match: this.latestMatchState,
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
          if (this.multiplayer.isConnected() && this.multiplayer.isHost()) {
            this.multiplayer.syncCreatorBlueprint(saved);
          }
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
    this.archMats = createArchitecturalMaterials(this.assets);

    this.player = new PlayerController(this.assets);
    this.skillBonuses = computeSkillBonuses(this.save.unlockedSkills);
    this.player.setMutations(this.save.symbioteMutations);
    this.player.setEquipment(
      this.save.customization.armorTier ?? 'recon_jacket',
      this.save.customization.fightingStyle ?? 'balanced',
      this.save.evolutionPath,
      this.skillBonuses
    );
    this.player.applySuitColor(this.save.customization.suitColor);
    this.worldSim.setTimeHours(this.save.worldTimeHours ?? 9.5);
    this.enemies = new EnemyManager(this.assets);
    this.remotePlayers = new RemotePlayerManager(this.assets);
    this.havenWorld = createHavenWorld(this.assets, this.archMats);
    this.havenWorld.setReflectionsEnabled(!this.isSoftwareGl && this.save.settings.graphicsQuality !== 'low');
    this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);
    this.syncHavenLoreDiscovered();

    this.multiverseHub = createMultiverseHub(this.assets, this.archMats);
    this.multiverseHub.group.visible = false;
    this.multiverseHub.setCompletedWorlds(this.save.completedWorlds, this.save.activeCampaignWorld);

    this.scene.add(this.player.group);
    this.scene.add(this.abilities.group);
    this.scene.add(this.enemies.group);
    this.scene.add(this.remotePlayers.group);
    this.scene.add(this.vfx.group);
    this.scene.add(this.havenWorld.group);
    this.scene.add(this.multiverseHub.group);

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
    registerAutoSave(() => ({ [saveKeyForSlot(this.activeSaveSlot)]: this.save }), { intervalMs: 12000 });

    this.hud.setSaveData(this.save);
    this.hud.setReady();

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

  private spawnWorldFloatingText(worldPos: THREE.Vector3, text: string, color = '#eef6ff', large = false): void {
    this.tempProjVec.copy(worldPos);
    this.tempProjVec.y += 1.6;
    this.tempProjVec.project(this.camera);
    if (this.tempProjVec.z > 1) return;
    const x = (this.tempProjVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.tempProjVec.y * 0.5 + 0.5) * window.innerHeight;
    this.hud.spawnFloatingText(x, y, text, color, large);
  }

  private async hydrateSave(slot: 1 | 2 | 3 = this.activeSaveSlot): Promise<void> {
    this.activeSaveSlot = slot;
    const key = saveKeyForSlot(slot);
    try {
      let raw = await loadState<Partial<SaveData> | null>(key, null);
      if (!raw && slot === 1) {
        for (const legacy of LEGACY_SAVE_KEYS) {
          raw = await loadState<Partial<SaveData> | null>(legacy, null);
          if (raw) break;
        }
      }
      if (raw && typeof raw === 'object') {
        const def = structuredClone(DEFAULT_SAVE);
        const completed = Array.isArray(raw.completedWorlds) ? raw.completedWorlds : [];
        const baseUnlocked = Array.isArray(raw.unlockedWorlds) && raw.unlockedWorlds.length > 0
          ? raw.unlockedWorlds
          : [...def.unlockedWorlds];
        for (const cw of completed) {
          if (!baseUnlocked.includes(cw)) baseUnlocked.push(cw);
          const nx = getNextDimension(cw);
          if (nx && !baseUnlocked.includes(nx)) baseUnlocked.push(nx);
        }
        this.save = {
          ...def,
          ...raw,
          schemaVersion: 3,
          level: Number.isFinite(raw.level) && (raw.level as number) >= 1 ? (raw.level as number) : 1,
          xp: Number.isFinite(raw.xp) && (raw.xp as number) >= 0 ? (raw.xp as number) : 0,
          fractureShards: Number.isFinite(raw.fractureShards) ? (raw.fractureShards as number) : def.fractureShards,
          salvageScrap: Number.isFinite(raw.salvageScrap) ? (raw.salvageScrap as number) : def.salvageScrap,
          bioSamples: Number.isFinite(raw.bioSamples) ? (raw.bioSamples as number) : def.bioSamples,
          biomass: Number.isFinite(raw.biomass) ? (raw.biomass as number) : def.biomass,
          cureSerums: Number.isFinite(raw.cureSerums) ? (raw.cureSerums as number) : def.cureSerums,
          suppressorCharges: Number.isFinite(raw.suppressorCharges) ? (raw.suppressorCharges as number) : def.suppressorCharges,
          medInjectors: Number.isFinite(raw.medInjectors) ? (raw.medInjectors as number) : def.medInjectors,
          highScore: Number.isFinite(raw.highScore) ? (raw.highScore as number) : 0,
          relaysStabilizedTotal: Number.isFinite(raw.relaysStabilizedTotal) ? (raw.relaysStabilizedTotal as number) : 0,
          bossesDefeated: Number.isFinite(raw.bossesDefeated) ? (raw.bossesDefeated as number) : 0,
          prologueCompleted: Boolean(raw.prologueCompleted),
          campaignChapter: Number.isFinite(raw.campaignChapter)
            ? (raw.campaignChapter as number)
            : completed.length > 0
              ? Math.min(9, completed.length + 1)
              : raw.prologueCompleted
                ? 1
                : 0,
          campaignStep: raw.campaignStep ?? 'arrival',
          activeCampaignWorld: raw.activeCampaignWorld ?? def.activeCampaignWorld,
          seenGuidedTips: Array.isArray(raw.seenGuidedTips) ? raw.seenGuidedTips : [],
          completedWorlds: completed,
          unlockedWorlds: baseUnlocked,
          abilityLevels:
            Array.isArray(raw.abilityLevels) && raw.abilityLevels.length === 8
              ? raw.abilityLevels
              : def.abilityLevels,
          equippedWeapon: raw.equippedWeapon ?? def.equippedWeapon,
          unlockedWeapons: Array.isArray(raw.unlockedWeapons) && raw.unlockedWeapons.length > 0 ? raw.unlockedWeapons : def.unlockedWeapons,
          weaponRanks: { ...def.weaponRanks, ...(raw.weaponRanks ?? {}) },
          unlockedArmorTiers:
            Array.isArray(raw.unlockedArmorTiers) && raw.unlockedArmorTiers.length > 0
              ? raw.unlockedArmorTiers
              : def.unlockedArmorTiers,
          skillPoints: Number.isFinite(raw.skillPoints) ? (raw.skillPoints as number) : def.skillPoints,
          unlockedSkills: Array.isArray(raw.unlockedSkills) ? raw.unlockedSkills : [],
          defeatedWorldBosses: Array.isArray(raw.defeatedWorldBosses) ? raw.defeatedWorldBosses : [],
          symbioteMutations: Array.isArray(raw.symbioteMutations) ? raw.symbioteMutations : [],
          discoveredLore: Array.isArray(raw.discoveredLore) ? raw.discoveredLore : [],
          discoveredRegions: Array.isArray(raw.discoveredRegions) ? raw.discoveredRegions : [],
          completedQuests: Array.isArray(raw.completedQuests) ? raw.completedQuests : [],
          questStepProgress:
            raw.questStepProgress && typeof raw.questStepProgress === 'object' ? raw.questStepProgress : {},
          factionStanding:
            raw.factionStanding && typeof raw.factionStanding === 'object' ? raw.factionStanding : {},
          factionAlliances:
            raw.factionAlliances && typeof raw.factionAlliances === 'object' ? raw.factionAlliances : {},
          unlockedTrophies: Array.isArray(raw.unlockedTrophies) ? raw.unlockedTrophies : [],
          worldTimeHours: Number.isFinite(raw.worldTimeHours) ? (raw.worldTimeHours as number) : 9.5,
          completedSideMissions: Array.isArray(raw.completedSideMissions) ? raw.completedSideMissions : [],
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
      } else {
        this.save = structuredClone(DEFAULT_SAVE);
      }
    } catch {
      this.save = structuredClone(DEFAULT_SAVE);
    }
    this.skillBonuses = computeSkillBonuses(this.save.unlockedSkills);
    this.applySettings(this.save.settings);
  }

  private async persistSave(): Promise<void> {
    try {
      await saveState(saveKeyForSlot(this.activeSaveSlot), this.save);
    } catch {
      // ignore storage errors
    }
  }

  private async switchSaveSlot(slot: 1 | 2 | 3): Promise<void> {
    await this.persistSave();
    await this.hydrateSave(slot);
    this.player?.setMutations(this.save.symbioteMutations);
    this.player?.setEquipment(
      this.save.customization.armorTier ?? 'recon_jacket',
      this.save.customization.fightingStyle ?? 'balanced',
      this.save.evolutionPath,
      this.skillBonuses
    );
    this.player?.applySuitColor(this.save.customization.suitColor);
    this.havenWorld?.setCompletedWorlds(this.save.completedWorlds.length);
    this.worldSim.setTimeHours(this.save.worldTimeHours ?? 9.5);
    this.hud.setSaveData(this.save);
    this.hud.showAlert(`LOADED SAVE SLOT ${slot} (LVL ${this.save.level} • ${this.save.completedWorlds.length}/8 WORLDS)`, 2.8);
  }

  private async startNewGameInSlot(slot: 1 | 2 | 3): Promise<void> {
    this.activeSaveSlot = slot;
    this.save = structuredClone(DEFAULT_SAVE);
    this.skillBonuses = computeSkillBonuses([]);
    this.applySettings(this.save.settings);
    this.player?.setMutations([]);
    this.player?.setEquipment('recon_jacket', 'balanced', this.save.evolutionPath, this.skillBonuses);
    this.player?.applySuitColor(this.save.customization.suitColor);
    this.havenWorld?.setCompletedWorlds(0);
    this.hud.setSaveData(this.save);
    await this.persistSave();
    this.hud.showAlert(`NEW CAMPAIGN STARTED IN SAVE SLOT ${slot}!`, 2.6);
    this.startPrologue();
  }

  private unlockSkillNode(id: SkillNodeId): { ok: boolean; reason?: string } {
    const res = unlockSkillNodeInSave(this.save, id);
    if (res.ok) {
      this.skillBonuses = computeSkillBonuses(this.save.unlockedSkills);
      this.player.setEquipment(
        this.save.customization.armorTier ?? 'recon_jacket',
        this.save.customization.fightingStyle ?? 'balanced',
        this.save.evolutionPath,
        this.skillBonuses
      );
      this.sound.playStinger('level_up');
      this.hud.setSaveData(this.save);
      void this.persistSave();
    }
    return res;
  }

  private isDimensionCampaignClimaxReady(dimId: PlayableDimensionId): boolean {
    const qs = getQuestsForWorld(dimId);
    // Every main-storyline act in the dimension (Act I + Act II) must be completed...
    const mainQs = qs.filter((q) => q.category === 'main_arc');
    const mainDone = mainQs.every((q) => this.save.completedQuests.includes(q.id));
    // ...plus at least one faction storyline / exploration mystery (or the optional world boss).
    const sideQs = qs.filter((q) => q.category !== 'main_arc');
    const sideOrBossDone =
      sideQs.some((q) => this.save.completedQuests.includes(q.id)) ||
      this.save.defeatedWorldBosses.includes(OPTIONAL_WORLD_BOSSES[dimId].id);
    return mainDone && sideOrBossDone;
  }

  private async resetSave(): Promise<void> {
    this.save = structuredClone(DEFAULT_SAVE);
    this.applySettings(this.save.settings);
    this.player?.setMutations([]);
    this.player?.applySuitColor(this.save.customization.suitColor);
    this.havenWorld?.setCompletedWorlds(0);
    this.syncHavenLoreDiscovered();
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
      const def = structuredClone(DEFAULT_SAVE);
      this.save = {
        ...def,
        ...parsed,
        schemaVersion: 3,
        weaponRanks: { ...def.weaponRanks, ...(parsed.weaponRanks ?? {}) },
        settings: {
          ...def.settings,
          ...(parsed.settings ?? {}),
          keyBindings: {
            ...DEFAULT_KEY_BINDINGS,
            ...(parsed.settings?.keyBindings ?? {}),
          },
        },
        customization: {
          ...def.customization,
          ...(parsed.customization ?? {}),
        },
      };
      this.applySettings(this.save.settings);
      this.player.setMutations(this.save.symbioteMutations);
      this.player.applySuitColor(this.save.customization.suitColor);
      this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);
      this.syncHavenLoreDiscovered();
      this.hud.setSaveData(this.save);
      void this.persistSave();
      return { ok: true };
    } catch {
      return { ok: false, reason: 'Invalid JSON format' };
    }
  }

  private getDifficulty() {
    return DIFFICULTY_PROFILES[this.save.settings.difficulty ?? 'normal'];
  }

  private applySettings(s: GameSettings): void {
    this.sound.setMuted(s.muted);
    this.sound.setVolumes(s.bgmVolume, s.sfxVolume);
    this.camera.fov = THREE.MathUtils.clamp(s.fov + this.currentFovOffset, 48, 95);
    this.camera.updateProjectionMatrix();
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(s.brightness ?? 1.02, 0.72, 1.4);
    this.hud?.applyAccessibilitySettings(s);

    if (!this.isSoftwareGl) {
      const prMap = { low: 0.75, medium: 1.0, high: 1.35, ultra: Math.min(window.devicePixelRatio || 1.5, 2) };
      const pr = prMap[s.graphicsQuality] ?? 1.25;
      this.renderer.setPixelRatio(pr);
      if (this.composer) this.composer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = s.graphicsQuality !== 'low';
      this.sunLight.castShadow = s.graphicsQuality !== 'low';
      const targetShadowSize =
        s.graphicsQuality === 'ultra' ? 2048 : s.graphicsQuality === 'high' ? 1536 : 1024;
      if (this.sunLight.shadow.mapSize.x !== targetShadowSize) {
        this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      if (this.gtaoPass) {
        this.gtaoPass.enabled = s.graphicsQuality === 'high' || s.graphicsQuality === 'ultra';
        this.gtaoPass.blendIntensity = s.graphicsQuality === 'ultra' ? 0.72 : 0.6;
      }
      if (this.bloomPass) {
        this.bloomPass.strength = s.bloomEnabled && s.graphicsQuality !== 'low' ? 0.09 : 0.0;
      }
      if (this.cinematicPass) {
        this.cinematicPass.setEnabled(s.graphicsQuality !== 'low');
      }
      if (this.smaaPass) {
        this.smaaPass.enabled = s.graphicsQuality === 'high' || s.graphicsQuality === 'ultra';
      }
      const allowReflect = !this.isSoftwareGl && s.graphicsQuality !== 'low';
      this.havenWorld?.setReflectionsEnabled(allowReflect);
      this.dimensionWorld?.setReflectionsEnabled(allowReflect);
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
    this.player.setEquipment(
      this.save.customization.armorTier ?? 'recon_jacket',
      this.save.customization.fightingStyle ?? 'balanced',
      path
    );
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private unlockOrEquipArmor(id: ArmorTierId): { ok: boolean; reason?: string } {
    const def = ARMOR_TIERS.find((a) => a.id === id);
    if (!def) return { ok: false, reason: 'Unknown armor tier' };
    if (!this.save.unlockedArmorTiers.includes(id)) {
      if (this.save.salvageScrap < def.scrapCost || this.save.fractureShards < def.shardCost) {
        return { ok: false, reason: `Need ${def.scrapCost} Scrap & ${def.shardCost} Shards` };
      }
      this.save.salvageScrap -= def.scrapCost;
      this.save.fractureShards -= def.shardCost;
      this.save.unlockedArmorTiers.push(id);
      this.sound.playRelayStabilized();
    } else {
      this.sound.playUiClick();
    }
    this.save.customization.armorTier = id;
    this.player.setEquipment(
      id,
      this.save.customization.fightingStyle ?? 'balanced',
      this.save.evolutionPath
    );
    this.player.hp = this.player.maxHp;
    this.hud.setSaveData(this.save);
    void this.persistSave();
    return { ok: true };
  }

  private selectFightingStyle(id: FightingStyleId): void {
    this.save.customization.fightingStyle = id;
    this.player.setEquipment(
      this.save.customization.armorTier ?? 'recon_jacket',
      id,
      this.save.evolutionPath
    );
    this.sound.playUiClick();
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private selectHomeTheme(id: HomeThemeId): void {
    this.save.customization.homeTheme = id;
    this.sound.playUiClick();
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private advanceWorldTime(hours: number): void {
    this.worldSim.advanceHours(hours);
    this.save.worldTimeHours = this.worldSim.timeHours;
    this.player.hp = this.player.maxHp;
    this.player.energy = 100;
    this.player.stamina = 100;
    this.sound.playCure();
    const dn = this.worldSim.getDayNightState();
    this.hud.showAlert(`RESTED +${hours}h • TIME IS NOW ${dn.timeLabel} (${dn.phaseName}) — VITALS RESTORED`, 3.0);
    void this.persistSave();
  }

  private fastTravelToRegion(worldId: PlayableDimensionId, x: number, z: number, regionName: string): void {
    if (this.activeWorld !== worldId) {
      this.enterWorld(worldId, true);
    }
    if (this.dimensionWorld) {
      const tx = THREE.MathUtils.clamp(x, -142, 142);
      const tz = THREE.MathUtils.clamp(z + 6, -142, 142);
      const ty = this.dimensionWorld.getGroundY(tx, tz);
      this.player.pos.set(tx, ty, tz);
      this.player.vel.set(0, 0, 0);
      this.player.syncTransform();
      this.cinematicPass?.setFractureWarp(0.65);
      this.sound.playAbility(2);
      this.hud.showAlert(`FAST TRAVELLED TO ${regionName.toUpperCase()}`, 2.6);
    }
  }

  private openWorldMap(): void {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    this.releasePointerLock();
    const dn = this.worldSim.getDayNightState();
    this.hud.openWorldMapModal(
      this.activeWorld,
      { x: this.player.pos.x, z: this.player.pos.z },
      dn.timeLabel,
      dn.phaseName,
      this.worldSim.weather,
      this.worldSim.activeEncounter
    );
  }

  private updateRealmZeroStory(story: RealmZeroStoryConfig): void {
    this.rzBlueprint.story = story;
    this.rzBlueprint.name = story.title;
    if (story.timeOfDay === 'dawn') this.worldSim.setTimeHours(6.5);
    else if (story.timeOfDay === 'day') this.worldSim.setTimeHours(12.5);
    else if (story.timeOfDay === 'dusk') this.worldSim.setTimeHours(18.2);
    else if (story.timeOfDay === 'night') this.worldSim.setTimeHours(23.0);
    this.worldSim.setWeather(story.weather);
    if (this.realmZeroWorld) {
      this.realmZeroWorld.rebuild(this.rzBlueprint);
      this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere, this.rzBlueprint.biome);
      if (this.multiplayer.isConnected() && this.multiplayer.isHost()) {
        this.multiplayer.syncCreatorBlueprint(this.rzBlueprint);
      }
    }
  }

  private addFactionReputation(factionId: string | undefined, delta: number): void {
    if (!factionId || delta === 0) return;
    const prev = this.save.factionStanding[factionId] ?? 0;
    this.save.factionStanding[factionId] = Math.max(-100, Math.min(100, prev + delta));
    // Track alliance when trust reaches 30+
    if (this.save.factionStanding[factionId] >= 30) {
      const worldKey = (Object.keys(WORLD_FACTIONS) as PlayableDimensionId[]).find((w) =>
        WORLD_FACTIONS[w].some((f) => f.id === factionId)
      );
      if (worldKey) this.save.factionAlliances[worldKey] = factionId;
    }
    this.hud.setSaveData(this.save);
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

  private unlockOrEquipWeapon(id: WeaponId): { ok: boolean; reason?: string } {
    if (this.save.unlockedWeapons.includes(id)) {
      this.save.equippedWeapon = id;
      this.sound.playUiClick();
      this.hud.setSaveData(this.save);
      void this.persistSave();
      return { ok: true };
    }
    const check = canUnlockWeapon(
      id,
      { scrap: this.save.salvageScrap, fractureShards: this.save.fractureShards },
      this.save.unlockedWeapons
    );
    if (!check.ok) return { ok: false, reason: check.reason };
    const def = getWeaponDef(id);
    this.save.salvageScrap -= def.unlockCost.scrap;
    this.save.fractureShards -= def.unlockCost.shards;
    this.save.unlockedWeapons.push(id);
    this.save.equippedWeapon = id;
    this.sound.playRelayStabilized();
    this.hud.showAlert(`WEAPON FORGED: ${def.name.toUpperCase()}!`, 2.6);
    this.hud.setSaveData(this.save);
    void this.persistSave();
    return { ok: true };
  }

  private upgradeWeapon(id: WeaponId): { ok: boolean; reason?: string } {
    if (!this.save.unlockedWeapons.includes(id)) {
      return { ok: false, reason: 'Unlock weapon first' };
    }
    const currentRank = this.save.weaponRanks[id] ?? 1;
    const check = canUpgradeWeapon(id, currentRank, {
      scrap: this.save.salvageScrap,
      fractureShards: this.save.fractureShards,
    });
    if (!check.ok) return { ok: false, reason: check.reason };
    const cost = getWeaponUpgradeCost(id, currentRank);
    if (!cost) return { ok: false, reason: 'Already Rank 3' };
    this.save.salvageScrap -= cost.scrap;
    this.save.fractureShards -= cost.shards;
    this.save.weaponRanks[id] = currentRank + 1;
    this.sound.playRelayStabilized();
    this.hud.setSaveData(this.save);
    void this.persistSave();
    return { ok: true };
  }

  private cycleEquippedWeapon(): void {
    const list = this.save.unlockedWeapons;
    if (list.length <= 1) {
      this.hud.showAlert('FORGE MORE WEAPONS AT ROOK’S ARMORY!', 2.0);
      return;
    }
    const idx = list.indexOf(this.save.equippedWeapon);
    this.save.equippedWeapon = list[(idx + 1) % list.length];
    this.player.weaponHeat = Math.max(0, this.player.weaponHeat - 15);
    this.hud.setSaveData(this.save);
    const def = getWeaponDef(this.save.equippedWeapon);
    this.hud.showAlert(`EQUIPPED: ${def.name.toUpperCase()}`, 1.5);
    void this.persistSave();
  }

  private craftFieldItem(id: CraftRecipeId): { ok: boolean; reason?: string } {
    const resources = {
      scrap: this.save.salvageScrap,
      bioSamples: this.save.bioSamples,
      fractureShards: this.save.fractureShards,
      biomass: this.save.biomass,
    };
    const inv = {
      cure_serum: this.save.cureSerums,
      suppressor_charge: this.save.suppressorCharges,
      med_injector: this.save.medInjectors,
    };
    const res = craftItem(id, resources, inv);
    if (!res.ok) return { ok: false, reason: res.reason };
    this.save.salvageScrap = resources.scrap;
    this.save.bioSamples = resources.bioSamples;
    this.save.fractureShards = resources.fractureShards;
    this.save.biomass = resources.biomass;
    this.save.cureSerums = inv.cure_serum;
    this.save.suppressorCharges = inv.suppressor_charge;
    this.save.medInjectors = inv.med_injector;
    this.sound.playCure();
    this.hud.setSaveData(this.save);
    void this.persistSave();
    return { ok: true };
  }

  private unlockSymbioteMutation(id: SymbioteMutationId): { ok: boolean; reason?: string } {
    const state = {
      biomass: this.save.biomass,
      unlockedMutations: [...this.save.symbioteMutations],
    };
    const res = unlockMutation(state, id);
    if (!res.ok) return { ok: false, reason: res.reason };
    this.save.biomass = state.biomass;
    this.save.symbioteMutations = state.unlockedMutations;
    this.player.setMutations(this.save.symbioteMutations);
    this.player.applyPathStats(this.save.evolutionPath);
    this.sound.playStinger('infection_stage');
    this.hud.setSaveData(this.save);
    void this.persistSave();
    return { ok: true };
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
      this.sound.playStinger('objective');
      this.hud.setSaveData(this.save);
      void this.persistSave();
    }
  }

  private awardXpAndScore(xpGain: number, scoreGain: number, shardsGain = 0, scrapGain = 0, biomassGain = 0): void {
    const lootMult = this.skillBonuses.lootMult;
    this.score += scoreGain;
    this.save.xp += xpGain;
    this.save.fractureShards += Math.round(shardsGain * lootMult);
    this.save.salvageScrap += Math.round(scrapGain * lootMult);
    this.save.biomass += biomassGain;
    while (this.save.xp >= this.save.level * 500) {
      this.save.xp -= this.save.level * 500;
      this.save.level++;
      this.save.skillPoints++;
      this.save.fractureShards += 40;
      this.sound.playStinger('level_up');
      this.hud.showAlert(`LEVEL UP! LEVEL ${this.save.level} (+1 SKILL POINT & +40 SHARDS)`, 3.2);
    }
    if (this.score > this.save.highScore) {
      this.save.highScore = Math.floor(this.score);
    }
    this.hud.setSaveData(this.save);
  }

  private syncHavenLoreDiscovered(): void {
    const havenLogs = LORE_LOGS.filter((l) => l.world === 'haven');
    for (const lt of this.havenWorld.loreTerminals) {
      const log = havenLogs[lt.loreIndex];
      lt.discovered = Boolean(log && this.save.discoveredLore.includes(log.id));
    }
  }

  private discoverLoreLog(world: WorldId, loreIndex: number): void {
    const logs = LORE_LOGS.filter((l) => l.world === world);
    const log = logs[loreIndex];
    if (!log) return;
    const isNew = !this.save.discoveredLore.includes(log.id);
    if (isNew) {
      this.save.discoveredLore.push(log.id);
      this.awardXpAndScore(85, 180, 25, 10);
      this.sound.playStinger('lore');
      if (this.save.discoveredLore.length >= 10) {
        this.unlockAchievement('lore_hunter');
      }
      void this.persistSave();
    } else {
      this.sound.playPickup();
    }
    this.hud.showAlert(`LORE DECODED: "${log.title}" — OPEN CODEX TO READ FULL ENTRY`, 4.2);
    this.spawnWorldFloatingText(this.player.pos, isNew ? '+25 SHARDS • LORE LOG' : 'LORE RECORDED', '#2de2ff');
  }

  private getActiveSideMissionsForWorld(worldId: PlayableDimensionId): SideMissionDef[] {
    return SIDE_MISSIONS.filter((s) => s.world === worldId);
  }

  private advanceSideMission(kind: 'rescue' | 'salvage' | 'purge' | 'hunt', amount = 1): void {
    if (!this.dimensionWorld) return;
    const worldMissions = this.getActiveSideMissionsForWorld(this.dimensionWorld.worldId);
    for (const sm of worldMissions) {
      if (sm.kind !== kind) continue;
      if (this.save.completedSideMissions.includes(sm.id)) continue;
      const next = (this.activeWorldSideProgress.get(sm.id) ?? 0) + amount;
      this.activeWorldSideProgress.set(sm.id, next);
      if (next >= sm.target) {
        this.save.completedSideMissions.push(sm.id);
        this.awardXpAndScore(220, 450, sm.rewardShards, sm.rewardScrap);
        this.sound.playStinger('objective');
        this.hud.showAlert(
          `CONTRACT COMPLETE: ${sm.title.toUpperCase()} (+${sm.rewardShards} SHARDS, +${sm.rewardScrap} SCRAP)`,
          3.6
        );
        void this.persistSave();
      }
    }
    this.refreshSideMissionHud();
  }

  private refreshSideMissionHud(): void {
    if (this.missionPhase === 'prologue_training') {
      const step = PROLOGUE_TUTORIAL[this.tutorialStepIndex];
      if (!step) {
        this.hud.setSideMissionHtml(null);
        return;
      }
      this.hud.setSideMissionHtml(
        `<div style="color:var(--cyan);font-weight:700;">TRAINING ${this.tutorialStepIndex + 1}/${PROLOGUE_TUTORIAL.length}: ${step.title}</div>` +
          `<div>${step.hint}</div>` +
          `<div style="color:var(--amber);margin-top:3px;">${step.voice.speaker}: "${step.voice.line}"</div>`
      );
      return;
    }
    if (!this.dimensionWorld) {
      this.hud.setSideMissionHtml(null);
      return;
    }
    const list = this.getActiveSideMissionsForWorld(this.dimensionWorld.worldId);
    if (list.length === 0) {
      this.hud.setSideMissionHtml(null);
      return;
    }
    const lines = list.map((sm) => {
      const done = this.save.completedSideMissions.includes(sm.id);
      const cur = done ? sm.target : Math.min(sm.target, this.activeWorldSideProgress.get(sm.id) ?? 0);
      return `<div style="color:${done ? 'var(--green)' : '#d0e2f6'};">${done ? '✓' : '▸'} ${sm.title} (${cur}/${sm.target})</div>`;
    });
    this.hud.setSideMissionHtml(
      `<div style="font-size:10px;letter-spacing:0.12em;color:var(--amber);">WORLD CONTRACTS</div>${lines.join('')}`
    );
  }

  private advanceTutorialStep(stepId: (typeof PROLOGUE_TUTORIAL)[number]['id']): void {
    if (this.missionPhase !== 'prologue_training') return;
    const current = PROLOGUE_TUTORIAL[this.tutorialStepIndex];
    if (!current || current.id !== stepId) return;
    this.sound.playStinger('objective');
    this.tutorialStepIndex++;
    if (this.tutorialStepIndex >= PROLOGUE_TUTORIAL.length) {
      this.save.prologueCompleted = true;
      this.missionPhase = 'haven_explore';
      this.awardXpAndScore(250, 500, 100, 35);
      this.hud.showAlert('PROLOGUE COMPLETE — ALL 8 APOCALYPSE PORTALS READY!', 4.0);
      this.hud.setSideMissionHtml(null);
      void this.persistSave();
    } else {
      this.refreshSideMissionHud();
    }
  }

  private applyHavenAtmosphere(): void {
    this.sky.setAtmosphere({
      zenith: '#193252',
      horizon: '#8598a8',
      ground: '#1a1c20',
      sunDir: [0.48, 0.34, -0.81],
      sunColor: '#ffe0b2',
      sunIntensity: 1.08,
      cloudColor: '#e6dccf',
      cloudDensity: 0.48,
      starIntensity: 0.08,
      riftColor: '#48c8f0',
      riftIntensity: 0.16,
    });
    this.fog.color.set('#5c7288');
    this.fog.density = 0.0042;
    this.baseFogDensity = 0.0042;
    this.hemiLight.color.setHex(0x9ec8e8);
    this.hemiLight.groundColor.setHex(0x3b352e);
    this.hemiLight.intensity = 1.25;
    this.baseHemiIntensity = 1.25;
    this.sunLight.color.setHex(0xffe4bc);
    this.sunLight.intensity = 2.55;
    this.baseSunIntensity = 2.55;
    this.rimLight.color.setHex(0x6cb8e8);
    this.vfx.setWeather('none');
    this.cinematicPass?.setProfile(this.screen === 'title' ? 'title' : 'haven', 1.2);
    this.syncSharedAtmosphereUniforms([0.48, 0.34, -0.81], 0xffe4bc, '#5c7288', 0.0042, 0.075, 0.34, 0, 0x9ec8e8);
  }

  private applyMultiverseHubAtmosphere(): void {
    this.sky.setAtmosphere({
      zenith: '#060a18',
      horizon: '#162844',
      ground: '#04060e',
      sunDir: [0, 0.55, -0.83],
      sunColor: '#88d8ff',
      sunIntensity: 0.65,
      cloudColor: '#284060',
      cloudDensity: 0.08,
      starIntensity: 0.95,
      riftColor: '#52f7ff',
      riftIntensity: 0.52,
    });
    this.fog.color.set('#0c182c');
    this.fog.density = 0.005;
    this.hemiLight.color.setHex(0x6ca8dc);
    this.hemiLight.groundColor.setHex(0x161d2b);
    this.hemiLight.intensity = 1.05;
    this.sunLight.color.setHex(0xd0e8ff);
    this.sunLight.intensity = 1.9;
    this.rimLight.color.setHex(0x4fc3ff);
    this.vfx.setWeather('cosmic');
    this.cinematicPass?.setProfile('multiverse_hub', 1.2);
    this.syncSharedAtmosphereUniforms([0, 0.55, -0.83], 0xd0e8ff, '#0c182c', 0.005, 0.06, 0.42, 0, 0x6cb8e8);
  }

  private applyDimensionAtmosphere(atmo: WorldAtmosphereConfig, gradeKey: GradeWorldKey): void {
    this.sky.setAtmosphere(atmo.sky);
    this.fog.color.set(atmo.fogColor);
    this.fog.density = atmo.fogDensity;
    this.baseFogDensity = atmo.fogDensity;
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);
    this.hemiLight.intensity = atmo.hemiIntensity;
    this.baseHemiIntensity = atmo.hemiIntensity;
    this.sunLight.color.setHex(atmo.sunColor);
    this.sunLight.intensity = atmo.sunIntensity;
    this.baseSunIntensity = atmo.sunIntensity;
    this.rimLight.color.setHex(atmo.rimColor);
    this.vfx.setWeather(atmo.weather);
    this.cinematicPass?.setProfile(gradeKey, 1.2);
    const isUnderwater = gradeKey === 'drowning';
    const volStrength =
      gradeKey === 'whiteout'
        ? 0.62
        : gradeKey === 'drowning'
          ? 0.65
          : gradeKey === 'inferno' || gradeKey === 'warfront'
            ? 0.52
            : 0.42;
    this.syncSharedAtmosphereUniforms(
      atmo.sky.sunDir ?? [0.45, 0.55, -0.7],
      atmo.sunColor,
      atmo.fogColor,
      atmo.fogDensity,
      isUnderwater ? 0.04 : 0.085,
      volStrength,
      isUnderwater ? 1.0 : 0.0,
      atmo.rimColor
    );
  }

  private syncSharedAtmosphereUniforms(
    sunDir: [number, number, number],
    sunHex: number,
    fogColor: string,
    fogDensity: number,
    heightFalloff: number,
    volStrength: number,
    causticsIntensity: number,
    rimHex: number
  ): void {
    this.currentSunDir.set(sunDir[0], Math.max(0.32, sunDir[1]), sunDir[2]).normalize();
    SHARED_SHADER_UNIFORMS.uSunDir.value.copy(this.currentSunDir);
    SHARED_SHADER_UNIFORMS.uSunColor.value.setHex(sunHex);
    SHARED_SHADER_UNIFORMS.uFogColor.value.set(fogColor);
    SHARED_SHADER_UNIFORMS.uFogDensity.value = fogDensity;
    SHARED_SHADER_UNIFORMS.uFogHeightFalloff.value = heightFalloff;
    SHARED_SHADER_UNIFORMS.uVolFogStrength.value = volStrength;
    SHARED_SHADER_UNIFORMS.uCausticsIntensity.value = causticsIntensity;
    SHARED_SHADER_UNIFORMS.uRimColor.value.setHex(rimHex);
  }

  private initiatePortalTransit(target: WorldId, focusPos?: THREE.Vector3): void {
    if (this.portalTransitTimer > 0) return;
    this.sound.unlock();
    this.portalTransitTarget = target;
    this.portalTransitTimer = this.portalTransitDuration;
    this.portalTransitSwapped = false;
    if (focusPos) {
      this.portalTransitFocus.copy(focusPos);
    } else {
      const fwd = this.player.getForwardDirection();
      this.portalTransitFocus.copy(this.player.pos).addScaledVector(fwd, 5.0);
      this.portalTransitFocus.y += 2.2;
    }
    this.hud.setGatewayInspection(null);
    this.sound.playStinger('portal_transit');
    this.cinematicPass?.setFractureWarp(0.9);
  }

  private clearActiveDynamicWorlds(): void {
    this.hud.clearTransientBanners();
    this.hud.setSideMissionHtml(null);
    this.vfx.clearTransient();
    this.activeGravityOverride = null;
    this.gravityOverrideTimer = 0;
    this.collapseTimer = 0;
    this.bossIntroTimer = 0;
    this.worldSim.clearEncounter();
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

  public continueCampaign(): void {
    this.sound.unlock();
    const ch = this.save.campaignChapter ?? 0;
    if (ch <= 0 && !this.save.prologueCompleted) {
      this.startPrologue();
      return;
    }
    if (ch >= 1 && ch <= 8) {
      const targetDim = CAMPAIGN_SEQUENCE[ch - 1] ?? 'impact';
      this.enterWorld(targetDim);
      return;
    }
    this.enterWorld('haven');
  }

  public startPrologue(): void {
    this.sound.unlock();
    this.sound.setWorldAudio('haven');
    this.sound.playStinger('chapter');
    this.enterWorld('haven', true);
    this.missionPhase = 'prologue_training';
    this.tutorialStepIndex = 0;
    this.player.resetForWorld(new THREE.Vector3(0, 0, 26), this.save.evolutionPath, true);
    this.playCutsceneSequence(
      'PROLOGUE: THE FIRST FRACTURE',
      'LAST HAVEN // DAY ZERO ANOMALY',
      PROLOGUE_BEATS.slice(0, 3),
      () => {
        this.missionPhase = 'prologue_training';
        this.hud.queueComms(
          [
            {
              speaker: 'DR. LYRA CHEN',
              line: 'Kael, the central Fracture Core just spiked on an encrypted pre-collapse frequency. Walk north to the Core Console and press [E] to run a manual diagnostic!',
            },
            {
              speaker: 'COMMANDER ELIAS VANCE',
              line: 'Stay sharp—use [WASD] to move and move your mouse to look around. Something is pushing back from the other side of the seam.',
            },
          ],
          5.6
        );
        this.hud.setGuidedTip('PROLOGUE: Walk to the Fracture Core Console ahead and press [E] to inspect');
        this.syncWindowState();
      }
    );
  }

  private triggerPrologueBreach(): void {
    if (this.missionPhase !== 'prologue_training') return;
    this.missionPhase = 'prologue_breach';
    this.sound.playStinger('fracture_event');
    this.cinematicPass?.setFractureWarp(0.88);
    this.camShake = Math.max(this.camShake, 0.45);
    this.vfx.emitBurst(this.havenWorld.coreConsolePos.clone().setY(2.0), 0xff3b7d, 26);

    const diff = this.getDifficulty();
    this.enemies.clear();
    this.enemies.spawn('stalker', new THREE.Vector3(-8.5, 0, 6.5), {
      variant: 'standard',
      hpMultiplier: 0.72 * diff.enemyHpMult,
    });
    this.enemies.spawn('stalker', new THREE.Vector3(8.5, 0, 6.5), {
      variant: 'standard',
      hpMultiplier: 0.72 * diff.enemyHpMult,
    });
    this.sound.setCombatIntensity(0.85);
    this.hud.showAlert('CONTAINMENT BREACH IN LAST HAVEN — REPEL THE BREACH STALKERS!', 4.0);
    this.hud.queueComms(
      [
        {
          speaker: 'DR. LYRA CHEN',
          line: 'Containment just tore open! Two Breach Stalkers crossed directly through the Core—defend yourself, Kael!',
        },
        {
          speaker: 'MARA OKAFOR',
          line: 'Left-click for melee combos, right-click for your Rift Carbine, [V] to dodge, or press [1] / [3] for Fracture abilities!',
        },
      ],
      5.4
    );
    this.hud.setGuidedTip('COMBAT: [LMB] Light Melee • [Shift+LMB] Heavy • [RMB] Carbine • [V] Dodge • [1/3] Fracture');
    this.syncWindowState();
  }

  private completePrologueBreach(): void {
    this.missionPhase = 'prologue_evidence';
    this.sound.setCombatIntensity(0);
    this.sound.playStinger('objective');
    this.awardXpAndScore(220, 450, 80, 25);
    this.save.prologueCompleted = true;
    if (this.save.campaignChapter < 1) {
      this.save.campaignChapter = 1;
      this.save.campaignStep = 'arrival';
      this.save.activeCampaignWorld = 'impact';
    }
    this.hud.setSaveData(this.save);
    void this.persistSave();

    const discoveryBeats = PROLOGUE_BEATS.slice(3);
    const beatsToPlay: CutsceneBeat[] =
      discoveryBeats.length > 0
        ? discoveryBeats
        : [
            {
              speaker: 'DR. LYRA CHEN',
              line: 'Wait—that breach wasn’t random! Embedded inside the Rift harmonic is an encrypted Helix Band-Zero handshake... signed ARCHITECT 01.',
              cameraHint: 'hero_closeup',
            },
            {
              speaker: 'ENCRYPTED TRANSMISSION — DR. JULIAN VANE',
              line: 'Hello, Kael. You survived Chamber Zero because I pulled you clear. If you want to understand why eight worlds are falling—step through the North Gate into Impact.',
              cameraHint: 'landmark_pan',
            },
          ];

    this.playCutsceneSequence(
      'PROLOGUE: ARCHITECT 01',
      'BAND-ZERO INTERCEPT // LAST HAVEN',
      beatsToPlay,
      () => {
        this.hud.showAlert('PROLOGUE COMPLETE — HEAD TO THE GRAND NORTH GATEHOUSE FOR DIMENSION 1: IMPACT!', 4.6);
        this.hud.setGuidedTip('PROLOGUE FINALE: Walk north to the Grand Gatehouse [E] to enter Dimension 1: Impact');
        this.syncWindowState();
      }
    );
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
    this.symbiote.reset(this.player.getInfectionStage());
    this.envMeter = 100;
    this.activeWorldSideProgress.clear();
    this.survivalWaveKills = 0;
    this.sound.setBossActive(false);

    if (world === 'haven') {
      this.havenWorld.group.visible = true;
      this.multiverseHub.group.visible = false;
      this.havenWorld.setCompletedWorlds(this.save.completedWorlds.length);
      this.syncHavenLoreDiscovered();
      this.missionPhase = 'haven_explore';
      this.screen = 'playing';
      this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, false);
      this.symbiote.reset(this.player.getInfectionStage());
      this.player.hp = this.player.maxHp;
      this.applyHavenAtmosphere();
      this.sound.setWorldAudio('haven');
      this.hud.showGameplayHud();
      this.hud.showAlert('THE LAST HAVEN // EXPLORE THE DISTRICTS OR HEAD NORTH TO THE MULTIVERSE HUB', 3.0);
      this.enableTouchControls(true);
      this.syncWindowState();
      return;
    }

    if (world === 'multiverse_hub') {
      this.havenWorld.group.visible = false;
      this.multiverseHub.group.visible = true;
      this.multiverseHub.setCompletedWorlds(this.save.completedWorlds, this.save.activeCampaignWorld);
      this.missionPhase = 'haven_explore';
      this.screen = 'playing';
      this.player.resetForWorld(this.multiverseHub.spawnPos, this.save.evolutionPath, false);
      this.symbiote.reset(this.player.getInfectionStage());
      this.player.hp = this.player.maxHp;
      this.applyMultiverseHubAtmosphere();
      this.sound.setWorldAudio('multiverse_hub');
      this.hud.showGameplayHud();
      this.hud.showAlert('THE MULTIVERSE HUB // APPROACH ANY WORLD GATEWAY TO INSPECT & TRANSIT', 3.4);
      this.enableTouchControls(true);
      this.syncWindowState();
      return;
    }

    const dimId = world as PlayableDimensionId;
    this.havenWorld.group.visible = false;
    this.multiverseHub.group.visible = false;
    this.dimensionWorld = createDimensionWorld(dimId, this.assets, this.archMats);
    this.dimensionWorld.setReflectionsEnabled(!this.isSoftwareGl && this.save.settings.graphicsQuality !== 'low');
    this.scene.add(this.dimensionWorld.group);

    // Sync already-discovered lore terminals for this world
    const worldLogs = LORE_LOGS.filter((l) => l.world === dimId);
    for (const lt of this.dimensionWorld.loreTerminals) {
      const log = worldLogs[lt.loreIndex];
      lt.discovered = Boolean(log && this.save.discoveredLore.includes(log.id));
    }

    const chapterNum = getChapterIndexForWorld(dimId);
    const plan = CHAPTER_PLANS[dimId];
    this.missionPhase = 'chapter_arrival';
    if (!this.multiplayer.isConnected() && chapterNum > 0) {
      this.save.activeCampaignWorld = dimId;
      if (this.save.campaignChapter < chapterNum) {
        this.save.campaignChapter = chapterNum;
      }
      this.save.campaignStep = 'arrival';
      this.hud.setSaveData(this.save);
      void this.persistSave();
    }
    this.score = 0;
    this.meteorTimer = 4.2;
    this.waveSpawnTimer = 5.0;
    this.fractureEventTimer = 30.0;
    this.player.resetForWorld(this.dimensionWorld.spawnPos, this.save.evolutionPath, true);
    this.symbiote.reset(this.player.getInfectionStage());
    this.applyDimensionAtmosphere(this.dimensionWorld.atmosphere, dimId);
    this.sound.setWorldAudio(dimId as AudioWorldKey);
    this.refreshSideMissionHud();

    // Only Room Host (or solo player) spawns world AI enemies on terrain height
    const isAuthority = !this.multiplayer.isConnected() || this.multiplayer.isHost();
    if (isAuthority) {
      const diff = this.getDifficulty();
      const variant = getVariantForWorld(dimId);
      const roster = this.getWorldEnemyRoster(dimId);
      const spawnCoords: Array<[number, number]> = [
        [-28, -14],
        [-34, -24],
        [0, -34],
        [28, -14],
      ];
      roster.forEach((kind, idx) => {
        const [sx, sz] = spawnCoords[idx % spawnCoords.length];
        const sy = this.dimensionWorld!.getGroundY(sx, sz);
        this.enemies.spawn(kind, new THREE.Vector3(sx, sy, sz), {
          variant,
          hpMultiplier: diff.enemyHpMult,
        });
      });
      // Spawn 2 Infected Survivors in worlds with Rescue side missions (or Extinction/Impact!)
      const hasRescue = this.getActiveSideMissionsForWorld(dimId).some((m) => m.kind === 'rescue');
      if (hasRescue || dimId === 'extinction' || dimId === 'impact') {
        this.enemies.spawn(
          'infected_survivor',
          new THREE.Vector3(-22, this.dimensionWorld.getGroundY(-22, 12), 12),
          { variant, hpMultiplier: diff.enemyHpMult }
        );
        this.enemies.spawn(
          'infected_survivor',
          new THREE.Vector3(24, this.dimensionWorld.getGroundY(24, 12), 12),
          { variant, hpMultiplier: diff.enemyHpMult }
        );
      }
    }

    if (this.multiplayer.isConnected() && this.multiplayer.getGameMode() === 'boss_hunts' && isAuthority) {
      this.triggerBossEncounter();
    }

    const shouldCutscene =
      !skipCutscene &&
      !this.seenIntroCutscenes.has(dimId) &&
      !this.multiplayer.isConnected();

    if (shouldCutscene) {
      this.seenIntroCutscenes.add(dimId);
      const nar = CHAPTER_NARRATIVES[dimId];
      this.sound.playStinger('chapter');
      this.playCutsceneSequence(nar.title, nar.subtitle, nar.introBeats, () => {
        this.hud.queueComms(plan.arrivalComms, 5.2);
      });
    } else {
      this.screen = 'playing';
      this.hud.showGameplayHud();
      this.hud.queueComms(plan.arrivalComms, 5.2);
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
    this.multiverseHub.group.visible = false;

    this.realmZeroWorld = createRealmZeroWorld(this.rzBlueprint, this.assets);
    this.scene.add(this.realmZeroWorld.group);
    this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere, 'realm_zero');
    this.player.resetForWorld(new THREE.Vector3(0, 0, 22), this.save.evolutionPath, true);
    this.sound.setWorldAudio('realm_zero');

    if (this.multiplayer.isConnected() && this.multiplayer.isHost()) {
      this.multiplayer.syncCreatorBlueprint(this.rzBlueprint);
    }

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
    act:
      | 'place'
      | 'rotate'
      | 'height_up'
      | 'height_down'
      | 'biome'
      | 'undo'
      | 'toggle_play'
      | 'publish'
      | 'story_editor'
  ): void {
    if (!this.realmZeroWorld) return;
    if (act === 'story_editor') {
      this.hud.openRealmZeroStoryEditor();
      return;
    }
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
      if (this.multiplayer.isConnected() && this.multiplayer.isHost()) {
        this.multiplayer.syncCreatorBlueprint(this.rzBlueprint);
      }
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
      this.applyDimensionAtmosphere(this.realmZeroWorld.atmosphere, next);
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
        this.sound.setWorldAudio(this.rzBlueprint.biome as AudioWorldKey);
        const variant = getVariantForWorld(this.rzBlueprint.biome);
        this.realmZeroWorld.spawners.forEach((sp, i) => {
          this.enemies.spawn(i % 2 === 0 ? 'stalker' : 'spitter', sp.clone(), { variant });
        });
        if (this.realmZeroWorld.bossCorePos) {
          this.enemies.spawn('behemoth', this.realmZeroWorld.bossCorePos.clone(), {
            name: `${this.rzBlueprint.story?.title ?? this.rzBlueprint.name} GUARDIAN`,
            bossWorldId: this.rzBlueprint.biome,
            tint: this.realmZeroWorld.atmosphere.bossTint,
            scale: 1.0,
            hpMultiplier: this.getDifficulty().enemyHpMult,
          });
        }
        const brief = this.rzBlueprint.story?.briefing;
        this.hud.showAlert(
          brief ? `PLAY TEST: ${brief}` : 'REALM ZERO PLAY TEST ACTIVE!',
          3.2
        );
      } else {
        this.sound.setWorldAudio('realm_zero');
        this.hud.showAlert('RETURNED TO REALM ZERO BUILD MODE', 2.0);
      }
      this.syncWindowState();
    }
  }

  private playCutsceneSequence(
    title: string,
    subtitle: string,
    beats: CutsceneBeat[],
    onComplete?: () => void
  ): void {
    this.cutsceneTitle = title;
    this.cutsceneSubtitle = subtitle;
    this.cutsceneQueue = beats;
    this.cutsceneIdx = 0;
    this.cutsceneOnComplete = onComplete ?? null;
    this.screen = 'cutscene';
    this.sound.setDucked(true);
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
        utter.volume = THREE.MathUtils.clamp(this.save.settings.dialogueVolume ?? 0.85, 0, 1);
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
    this.sound.setDucked(false);
    this.screen = 'playing';
    this.hud.showGameplayHud();
    this.enableTouchControls(true);
    const cb = this.cutsceneOnComplete;
    this.cutsceneOnComplete = null;
    if (cb) cb();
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
      x: { label: 'DODGE', key: this.save.settings.keyBindings.dodge },
      y: { label: 'FIRE', key: this.save.settings.keyBindings.ranged },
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
    this.player.setBlocking(false);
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
    this.player.setBlocking(false);
    this.releasePointerLock();
    this.enableTouchControls(false);
    this.clearActiveDynamicWorlds();
    this.enemies.clear();
    this.havenWorld.group.visible = true;
    this.multiverseHub.group.visible = false;
    this.activeWorld = 'haven';
    this.applyHavenAtmosphere();
    this.sound.setWorldAudio('title');
    this.sound.setBossActive(false);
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
    if (this.activeWorld === 'multiverse_hub') return this.multiverseHub.debris;
    if (this.activeWorld === 'realm_zero' && this.realmZeroWorld) return this.realmZeroWorld.debris;
    return this.dimensionWorld?.debris ?? [];
  }

  private applyEnemyDamageWithNet(
    e: EnemyUnit,
    dmg: number,
    dir: THREE.Vector3 | undefined,
    knockback: number,
    poiseDmg: number,
    isCrit = false,
    isHeavy = false
  ): void {
    if (this.multiplayer.isConnected() && !this.multiplayer.isHost()) {
      this.multiplayer.sendEnemyDamage(e.id, Math.round(dmg), poiseDmg);
      this.sound.playHit(isCrit);
      this.vfx.emitBurst(e.pos, isCrit ? 0xffd24c : 0x2de2ff, isCrit ? 12 : 7);
      this.spawnWorldFloatingText(e.pos, `${isCrit ? 'CRIT ' : ''}${Math.round(dmg)}`, isCrit ? '#ffd24c' : '#eef6ff', isCrit);
      return;
    }

    const res = this.enemies.damageEnemy(e, dmg, dir, knockback, poiseDmg, isHeavy);
    this.sound.playHit(isCrit || res.guardBroken);
    this.vfx.emitBurst(e.pos, res.guardBroken ? 0xffa834 : isCrit ? 0xffd24c : 0xc8e4f5, isCrit ? 12 : 7);
    this.spawnWorldFloatingText(
      e.pos,
      `${res.guardBroken ? 'GUARD BREAK! ' : isCrit ? 'CRIT ' : ''}${res.actualDamage}`,
      res.guardBroken ? '#ff9a2b' : isCrit ? '#ffd24c' : '#eef6ff',
      isCrit || res.guardBroken
    );
    if (res.staggered) {
      this.sound.playStagger();
      this.spawnWorldFloatingText(e.pos, 'POSTURE BROKEN — [E] EXECUTE', '#ffd24c', true);
      this.hitstopTimer = 0.05;
    }
    if (
      this.save.evolutionPath === 'symbiote' ||
      this.player.getInfectionStage() >= 4 ||
      (this.player.getInfectionStage() >= 2 && this.save.symbioteMutations.includes('parasitic_siphon'))
    ) {
      if (this.player.hp > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
    }
    if (res.killed) {
      this.handleEnemyKilled(e.kind, e.pos);
    }
  }

  private damageDestructibleCrate(
    crate: { pos: THREE.Vector3; mesh: THREE.Group; hp: number; broken: boolean; rewardKind: 'med' | 'energy' | 'scrap' },
    dmg: number
  ): void {
    if (crate.broken) return;
    crate.hp -= dmg;
    this.sound.playHit(false);
    this.vfx.emitBurst(crate.pos, 0x9c7852, 8, 6, 18, 0.75);
    if (crate.hp <= 0) {
      crate.broken = true;
      crate.mesh.visible = false;
      this.sound.playPickup();
      if (crate.rewardKind === 'med') {
        const heal = Math.round(25 * this.getDifficulty().recoveryMult);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.spawnWorldFloatingText(crate.pos, `+${heal} HP • SUPPLY CRATE`, '#32f59b', true);
      } else if (crate.rewardKind === 'energy') {
        this.player.energy = Math.min(100, this.player.energy + 35);
        this.spawnWorldFloatingText(crate.pos, '+35 ENERGY • SUPPLY CRATE', '#2de2ff', true);
      } else {
        this.save.salvageScrap += 18;
        this.save.fractureShards += 10;
        this.hud.setSaveData(this.save);
        this.spawnWorldFloatingText(crate.pos, '+18 SCRAP • +10 SHARDS', '#ffa834', true);
      }
    }
  }

  private performHeavyAttack(): void {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
    if (!this.player.triggerHeavyAttack()) return;
    this.markGuidedTipSeen('heavy');
    this.sound.playAttack(2);
    const style = this.player.getFightingStyleDef();
    const dmgMult =
      this.player.getDamageMultiplier(this.save.evolutionPath) *
      style.heavyDamageMult *
      this.skillBonuses.meleeDamageMult;
    const baseDmg = 52 * dmgMult;
    const poiseDmg = Math.round(58 * style.poiseBreakMult * this.skillBonuses.heavyPoiseMult);
    const fwd = this.player.getForwardDirection();
    const attackCenter = this.player.pos.clone().addScaledVector(fwd, 2.5);

    this.spawnActiveWorldShockwave(attackCenter, 0xffb44c, 4.8, 0.36);

    if (this.activeWorld === 'haven' && this.havenWorld.trainingDummyPos.distanceTo(attackCenter) < 3.8) {
      this.havenWorld.flashTrainingDummy();
      this.sound.playHit(true);
      this.spawnWorldFloatingText(this.havenWorld.trainingDummyPos, `HEAVY ${Math.round(baseDmg)}`, '#ffb44c', true);
    }

    if (this.dimensionWorld) {
      for (const pn of this.dimensionWorld.purgeNodes) {
        if (!pn.purged && pn.pos.distanceTo(attackCenter) < 4.0) this.damagePurgeNode(pn, baseDmg);
      }
      for (const cr of this.dimensionWorld.destructibles) {
        if (!cr.broken && cr.pos.distanceTo(attackCenter) < 3.8) this.damageDestructibleCrate(cr, baseDmg);
      }
    }

    const combatActive = Boolean(
      this.dimensionWorld ||
        (this.realmZeroWorld && this.rzPlayMode) ||
        (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
    );
    if (combatActive) {
      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.pos.x - attackCenter.x, e.pos.z - attackCenter.z);
        if (dist < e.radius + 3.6) {
          this.applyEnemyDamageWithNet(e, baseDmg, fwd, 14, poiseDmg, true, true);
          this.camShake = Math.max(this.camShake, 0.22);
          this.hitstopTimer = 0.045;
        }
      }
    }
  }

  private performExecutionFinisher(target: EnemyUnit): void {
    if (!this.player.triggerFinisher(target.pos)) return;
    this.markGuidedTipSeen('finisher');
    this.sound.playParry();
    this.hitstopTimer = 0.085;
    this.camShake = 0.3;
    const isBoss = target.kind === 'behemoth' || target.kind === 'chorus' || target.kind === 'architect_vane';
    const dmg = isBoss ? Math.max(220, target.hp + 20) : target.maxHp + 50;
    const fwd = this.player.getForwardDirection();
    this.applyEnemyDamageWithNet(target, dmg, fwd, 12, 120, true, true);
    const heal = Math.round(22 * this.getDifficulty().recoveryMult);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    this.player.energy = Math.min(100, this.player.energy + 20);
    this.spawnWorldFloatingText(target.pos, `EXECUTION FINISHER! +${heal} HP`, '#ffd24c', true);
  }

  private markGuidedTipSeen(tipId: string): void {
    if (!this.save.seenGuidedTips.includes(tipId)) {
      this.save.seenGuidedTips.push(tipId);
      void this.persistSave();
    }
  }

  private performPrimaryAttack(): void {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
    const isCounter = this.player.counterWindowTimer > 0;
    if (!this.player.triggerPrimaryAttack()) return;
    if (isCounter) this.player.counterWindowTimer = 0;

    this.advanceTutorialStep('attack');
    this.markGuidedTipSeen('attack');
    this.sound.playAttack(this.player.comboStep);
    const isFinisher = this.player.comboStep === 2;
    const dmgMult =
      this.player.getDamageMultiplier(this.save.evolutionPath) *
      this.skillBonuses.meleeDamageMult *
      (isCounter ? 2.35 : isFinisher ? 1.45 : 1.0);
    const baseDmg = 24 * dmgMult;
    const fwd = this.player.getForwardDirection();
    const attackCenter = this.player.pos.clone().addScaledVector(fwd, 2.3);

    if (isCounter) {
      if (this.skillBonuses.parryHeal > 0) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.skillBonuses.parryHeal);
      }
      this.spawnWorldFloatingText(this.player.pos, 'COUNTER-RIPOSTE!', '#ffd24c', true);
      this.hitstopTimer = 0.05;
    }

    if (isFinisher || isCounter) {
      this.spawnActiveWorldShockwave(
        attackCenter,
        isCounter ? 0xffd24c : this.player.getInfectionStage() >= 3 ? 0xd6365c : 0x8ccbe6,
        4.2,
        0.32
      );
    }

    // Haven Training Dummy hit test
    if (this.activeWorld === 'haven' && this.havenWorld.trainingDummyPos.distanceTo(attackCenter) < 3.4) {
      this.havenWorld.flashTrainingDummy();
      this.sound.playHit(isFinisher);
      this.vfx.emitBurst(this.havenWorld.trainingDummyPos, 0xffd24c, 12);
      this.spawnWorldFloatingText(this.havenWorld.trainingDummyPos, `${Math.round(baseDmg)}`, isFinisher ? '#ffd24c' : '#2de2ff', isFinisher);
    }

    const debris = this.getActiveDebris();
    for (const d of debris) {
      if (d.mesh.position.distanceTo(attackCenter) < 3.5) {
        d.vel.addScaledVector(fwd, 15);
        d.vel.y = Math.max(d.vel.y, 4.8);
        d.rotVel.set(3, 4, 2);
        d.thrownByPlayer = true;
      }
    }

    // Check hits against destructible Purge Nodes & Breakable Supply Crates
    if (this.dimensionWorld) {
      for (const pn of this.dimensionWorld.purgeNodes) {
        if (pn.purged) continue;
        if (pn.pos.distanceTo(attackCenter) < 3.6) {
          this.damagePurgeNode(pn, baseDmg);
        }
      }
      for (const cr of this.dimensionWorld.destructibles) {
        if (!cr.broken && cr.pos.distanceTo(attackCenter) < 3.4) {
          this.damageDestructibleCrate(cr, baseDmg);
        }
      }
    }

    // Check hits against Enemies
    if (
      this.dimensionWorld ||
      (this.realmZeroWorld && this.rzPlayMode) ||
      (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
    ) {
      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.pos.x - attackCenter.x, e.pos.z - attackCenter.z);
        if (dist < e.radius + (isFinisher ? 3.5 : 3.0)) {
          const isBossCrit =
            (e.kind === 'behemoth' || e.kind === 'chorus' || e.kind === 'architect_vane') &&
            (this.player.pos.y > 0.7 || e.liftedTimer > 0 || e.staggerTimer > 0);
          const dmg = isBossCrit ? baseDmg * 1.85 : baseDmg;
          this.applyEnemyDamageWithNet(e, dmg, fwd, isFinisher ? 13 : 9, isFinisher ? 32 : 16, isBossCrit || isFinisher);
          this.camShake = Math.max(this.camShake, isBossCrit || isFinisher ? 0.24 : 0.11);
          if (isBossCrit) this.hitstopTimer = 0.04;
        }
      }
    }

    // Check hits against live Multiplayer Remote Players (PvP & Symbiote Contagion!)
    if (this.multiplayer.isConnected()) {
      for (const rp of this.multiplayer.getRemotePlayers()) {
        if (rp.world !== this.activeWorld) continue;
        const dist = Math.hypot(rp.x - attackCenter.x, rp.z - attackCenter.z);
        if (dist < 3.8) {
          this.multiplayer.broadcastCombatHit(rp.id, Math.round(baseDmg * 0.78), this.player.infection);
          this.sound.playHit(false);
          this.vfx.emitBurst(new THREE.Vector3(rp.x, rp.y + 1, rp.z), 0xff2e5b, 12);
        }
      }
    }
  }

  private performRangedAttack(): void {
    if (this.screen !== 'playing' || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return;
    if (this.player.getInfectionStage() === 4) {
      // Stage 4 Creature uses predatory melee / Tendril Lash instead of firearm
      this.performPrimaryAttack();
      return;
    }

    const wId = this.save.equippedWeapon;
    const rank = this.save.weaponRanks[wId] ?? 1;
    const stats = getWeaponStats(wId, rank);
    const wasOverheated = this.player.weaponOverheated;
    if (!this.player.triggerRangedShot(stats.heatPerShot, stats.fireInterval)) {
      if (!wasOverheated && this.player.weaponOverheated) {
        this.sound.playOverheat();
        this.hud.showAlert('WEAPON OVERHEATED — VENTING HEAT!', 1.5);
      }
      return;
    }

    this.advanceTutorialStep('ranged');
    this.sound.playRangedShot(wId);

    const origin = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.45, this.player.pos.z);
    const baseDir = this.player.getAimDirection();
    const aerialMult = this.player.flying || this.player.gliding ? this.skillBonuses.aerialRangedBonus : 1.0;
    const dmgMult =
      this.player.getDamageMultiplier(this.save.evolutionPath) *
      this.skillBonuses.rangedDamageMult *
      aerialMult;

    for (let p = 0; p < stats.pellets; p++) {
      const dir = baseDir.clone();
      if (stats.spreadRad > 0) {
        dir.x += (Math.random() - 0.5) * stats.spreadRad;
        dir.y += (Math.random() - 0.5) * stats.spreadRad * 0.5;
        dir.z += (Math.random() - 0.5) * stats.spreadRad;
        dir.normalize();
      }

      let bestDist = stats.range;
      let hitPoint = origin.clone().addScaledVector(dir, bestDist);

      // Haven Training Dummy ray-sphere intersection
      if (this.activeWorld === 'haven') {
        const dPos = this.havenWorld.trainingDummyPos.clone().setY(1.4);
        const toD = dPos.sub(origin);
        const proj = toD.dot(dir);
        if (proj > 0 && proj < bestDist) {
          const perpSq = toD.lengthSq() - proj * proj;
          if (perpSq < 1.2) {
            bestDist = proj;
            hitPoint = origin.clone().addScaledVector(dir, proj);
            this.havenWorld.flashTrainingDummy();
            this.sound.playHit(false);
            this.vfx.emitBurst(hitPoint, stats.boltHex, 8);
            this.spawnWorldFloatingText(hitPoint, `${Math.round(stats.damagePerPellet * dmgMult)}`, stats.boltColor);
          }
        }
      }

      // Purge Nodes & Breakable Supply Crates hit test
      if (this.dimensionWorld) {
        for (const pn of this.dimensionWorld.purgeNodes) {
          if (pn.purged) continue;
          const toN = pn.pos.clone().setY(1.2).sub(origin);
          const proj = toN.dot(dir);
          if (proj > 0 && proj < bestDist) {
            const perpSq = toN.lengthSq() - proj * proj;
            if (perpSq < 2.2) {
              bestDist = proj;
              hitPoint = origin.clone().addScaledVector(dir, proj);
              this.damagePurgeNode(pn, stats.damagePerPellet * dmgMult);
            }
          }
        }
        for (const cr of this.dimensionWorld.destructibles) {
          if (cr.broken) continue;
          const toC = cr.pos.clone().setY(cr.pos.y + 0.6).sub(origin);
          const proj = toC.dot(dir);
          if (proj > 0 && proj < bestDist) {
            const perpSq = toC.lengthSq() - proj * proj;
            if (perpSq < 1.1) {
              bestDist = proj;
              hitPoint = origin.clone().addScaledVector(dir, proj);
              this.damageDestructibleCrate(cr, stats.damagePerPellet * dmgMult);
            }
          }
        }
      }

      // Enemies hit test (supports piercing Rail Lance!)
      if (
        this.dimensionWorld ||
        (this.realmZeroWorld && this.rzPlayMode) ||
        (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
      ) {
        const hits: Array<{ enemy: EnemyUnit; dist: number; point: THREE.Vector3 }> = [];
        for (const e of this.enemies.enemies) {
          if (e.dead) continue;
          const centerY = e.kind === 'behemoth' || e.kind === 'chorus' ? 2.8 : 1.3;
          const toE = new THREE.Vector3(e.pos.x - origin.x, e.pos.y + centerY - origin.y, e.pos.z - origin.z);
          const proj = toE.dot(dir);
          if (proj > 0 && proj < stats.range) {
            const perpSq = toE.lengthSq() - proj * proj;
            const hitRad = e.radius + 0.65;
            if (perpSq < hitRad * hitRad) {
              hits.push({ enemy: e, dist: proj, point: origin.clone().addScaledVector(dir, proj) });
            }
          }
        }
        hits.sort((a, b) => a.dist - b.dist);
        const appliedHits = stats.piercing ? hits : hits.slice(0, 1);
        for (const h of appliedHits) {
          if (!stats.piercing) {
            bestDist = Math.min(bestDist, h.dist);
            hitPoint = h.point;
          }
          const isCrit = h.enemy.staggerTimer > 0 || h.enemy.liftedTimer > 0 || wId === 'rail_lance';
          const dmg = stats.damagePerPellet * dmgMult * (isCrit ? stats.critMultiplier : 1.0);
          this.applyEnemyDamageWithNet(
            h.enemy,
            dmg,
            dir,
            wId === 'plasma_scatter' ? 7 : 3,
            Math.round(stats.staggerPower * 16),
            isCrit
          );
        }
      }

      // Remote Players hit test (PvP)
      if (this.multiplayer.isConnected()) {
        for (const rp of this.multiplayer.getRemotePlayers()) {
          if (rp.world !== this.activeWorld) continue;
          const toR = new THREE.Vector3(rp.x - origin.x, rp.y + 1.2 - origin.y, rp.z - origin.z);
          const proj = toR.dot(dir);
          if (proj > 0 && proj < bestDist) {
            const perpSq = toR.lengthSq() - proj * proj;
            if (perpSq < 1.3) {
              bestDist = proj;
              hitPoint = origin.clone().addScaledVector(dir, proj);
              this.multiplayer.broadcastCombatHit(rp.id, Math.round(stats.damagePerPellet * 0.7), 0);
              this.vfx.emitBurst(hitPoint, stats.boltHex, 10);
            }
          }
        }
      }

      this.vfx.emitBeam(
        origin,
        hitPoint,
        stats.boltHex,
        wId === 'rail_lance' ? 0.14 : 0.06,
        wId === 'rail_lance' ? 0.24 : 0.12
      );
    }
  }

  private damagePurgeNode(pn: { pos: THREE.Vector3; mesh: THREE.Mesh; hp: number; purged: boolean }, dmg: number): void {
    pn.hp -= dmg;
    this.sound.playHit(false);
    this.vfx.emitBurst(pn.pos, 0xff2e5b, 10);
    if (pn.hp <= 0) {
      pn.purged = true;
      pn.mesh.visible = false;
      this.spawnActiveWorldShockwave(pn.pos, 0x32f59b, 6.5, 0.5);
      this.vfx.emitBurst(pn.pos, 0x32f59b, 18);
      this.sound.playPurge();
      this.awardXpAndScore(60, 140, 15, 10, 15);
      this.save.bioSamples += 1;
      this.spawnWorldFloatingText(pn.pos, 'NODE PURGED! +1 BIO', '#32f59b', true);
      this.advanceSideMission('purge', 1);
    }
  }

  public castAbility(slot: number): boolean {
    if (this.screen !== 'playing' || this.player.hp <= 0 || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return false;
    const debris = this.getActiveDebris();
    const combatActive = Boolean(
      this.dimensionWorld ||
        (this.realmZeroWorld && this.rzPlayMode) ||
        (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
    );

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
          this.cinematicPass?.setFractureWarp(0.8);
          this.unlockAchievement('first_combo');
        },
      }
    );
    if (ok) {
      this.advanceTutorialStep('ability');
      this.markGuidedTipSeen('ability');
      this.player.triggerAbilityChannel(slot === 8 ? 1.8 : 0.9);
      if (slot === 1 || slot === 2 || slot === 4 || slot === 5 || slot === 8) {
        this.cinematicPass?.setFractureWarp(slot === 8 ? 0.72 : 0.42);
      }
      // Energy Pulse also destroys nearby Purge Nodes!
      if (slot === 3 && this.dimensionWorld) {
        for (const pn of this.dimensionWorld.purgeNodes) {
          if (!pn.purged && pn.pos.distanceTo(this.player.pos) < 12) {
            this.damagePurgeNode(pn, 60);
          }
        }
      }
      this.multiplayer.broadcastAbilityCast(
        slot,
        { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
        this.player.facingYaw
      );
    }
    return ok;
  }

  public castSymbioteAbility(slotIdx: SymbioteAbilitySlotIndex): boolean {
    if (this.screen !== 'playing' || this.player.hp <= 0 || this.hud.isDialogueOpen() || this.hud.isModalOpen()) return false;
    const stage = this.player.getInfectionStage();
    const res = this.symbiote.castSymbioteAbility(slotIdx, stage, this.save.symbioteMutations);
    if (!res.ok || !res.stats) {
      if (res.reason) this.hud.showAlert(res.reason.toUpperCase(), 1.8);
      return false;
    }

    const stats = res.stats;
    const fwd = this.player.getForwardDirection();
    const combatActive = Boolean(
      this.dimensionWorld ||
        (this.realmZeroWorld && this.rzPlayMode) ||
        (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
    );
    this.sound.playSymbioteAbility((slotIdx + 1) as 1 | 2 | 3 | 4);
    this.cinematicPass?.setFractureWarp(0.65);

    if (slotIdx === 0) {
      // TENDRIL LASH: Whipping crimson tendril beam pulling/damaging target + healing player!
      const start = this.player.pos.clone().setY(this.player.pos.y + 1.3);
      const end = start.clone().addScaledVector(fwd, stats.range);
      this.vfx.emitBeam(start, end, 0xff1e56, 0.22, 0.28);
      this.vfx.emitBurst(end, 0xff1e56, 16);
      if (combatActive) {
        for (const e of this.enemies.enemies) {
          if (e.dead) continue;
          const toE = e.pos.clone().sub(this.player.pos);
          const dist = toE.length();
          if (dist < stats.range && toE.normalize().dot(fwd) > 0.65) {
            const pull = this.player.pos.clone().sub(e.pos).setY(0).normalize();
            this.applyEnemyDamageWithNet(e, stats.damage, pull, 14, 34, true);
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + stats.healOnHit);
            this.save.biomass += 6;
          }
        }
      }
      this.hud.showAlert('SYMBIOTE: TENDRIL LASH!', 1.5);
    } else if (slotIdx === 1) {
      // CORRUPT BLOOM: Ring of crimson bio-spikes erupting around player
      this.vfx.emitSpikeRing(this.player.pos, stats.radius * 0.72, 0xff1e56, 14, 3.2, 0.95);
      this.spawnActiveWorldShockwave(this.player.pos, 0xff1e56, stats.radius);
      this.camShake = Math.max(this.camShake, 0.35);
      if (combatActive) {
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.pos.distanceTo(this.player.pos) < stats.radius) {
            const push = e.pos.clone().sub(this.player.pos).setY(0).normalize();
            this.applyEnemyDamageWithNet(e, stats.damage, push, 12, 36, true);
          }
        }
      }
      this.hud.showAlert('SYMBIOTE: CORRUPT BLOOM!', 1.6);
    } else if (slotIdx === 2) {
      // APEX POUNCE: Violent predatory leap + shockwave slam
      const target = this.player.pos.clone().addScaledVector(fwd, stats.range);
      this.player.pos.x = target.x;
      this.player.pos.z = target.z;
      this.player.vel.y = 4.5;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.5);
      this.player.syncTransform();
      this.spawnActiveWorldShockwave(this.player.pos, 0xff123d, stats.radius);
      this.vfx.emitSpikeRing(this.player.pos, 4.2, 0xff123d, 10, 2.4, 0.7);
      this.camShake = Math.max(this.camShake, 0.5);
      if (combatActive) {
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.pos.distanceTo(this.player.pos) < stats.radius) {
            this.applyEnemyDamageWithNet(e, stats.damage, fwd, 18, 48, true);
          }
        }
      }
      this.hud.showAlert('SYMBIOTE: APEX POUNCE!', 1.8);
    } else {
      // HIVE ROAR: Monstrous bio-resonance wave infecting enemies & nearby players + Apex Frenzy!
      this.player.frenzyTimer = Math.max(this.player.frenzyTimer, stats.frenzyDuration);
      this.spawnActiveWorldShockwave(this.player.pos, 0xff123d, stats.radius, 0.85);
      this.vfx.emitBurst(this.player.pos, 0xff123d, 32, 13);
      this.camShake = Math.max(this.camShake, 0.6);
      if (combatActive) {
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.pos.distanceTo(this.player.pos) < stats.radius) {
            const push = e.pos.clone().sub(this.player.pos).setY(0).normalize();
            this.applyEnemyDamageWithNet(e, stats.damage, push, 16, 44, true);
          }
        }
      }
      if (this.multiplayer.isConnected()) {
        for (const rp of this.multiplayer.getRemotePlayers()) {
          if (rp.world === this.activeWorld && Math.hypot(rp.x - this.player.pos.x, rp.z - this.player.pos.z) < stats.radius) {
            this.multiplayer.broadcastCombatHit(rp.id, 22, 100);
          }
        }
      }
      this.hud.showAlert('SYMBIOTE: HIVE ROAR — APEX FRENZY ACTIVE!', 2.8);
    }
    return true;
  }

  private purgeOrCureInfection(): void {
    if (this.screen !== 'playing' || this.player.hp <= 0) return;
    if (this.player.infection <= 1) {
      this.hud.showAlert('BIO-SIGNATURE ALREADY CLEAN', 1.4);
      return;
    }

    // Use crafted Cure Serum if available (full cleanse + 12s immunity!)
    if (this.save.cureSerums > 0) {
      this.save.cureSerums--;
      const res = this.symbiote.applyCureSerum();
      this.player.infection = 0;
      this.player.immunityTimer = res.immunitySeconds;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + res.healHp);
      this.sound.playCure();
      this.vfx.emitPillar(this.player.pos, 1.8, 7, 0x32f59b, 0.9);
      this.spawnActiveWorldShockwave(this.player.pos, 0x32f59b, 7.5);
      this.spawnWorldFloatingText(this.player.pos, 'CURED! 12s IMMUNE', '#32f59b', true);
      this.hud.showAlert('SYMBIOTE CURE SERUM ADMINISTERED — 12s IMMUNITY!', 2.6);
      this.hud.setSaveData(this.save);
      void this.persistSave();
      return;
    }

    if (this.player.energy < 30) {
      this.hud.showAlert('NEED 30 ENERGY TO PURGE (OR CRAFT CURE SERUM)', 1.8);
      return;
    }
    this.player.energy -= 30;
    this.player.infection = Math.max(0, this.player.infection - 45);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
    this.sound.playPurge();
    this.spawnActiveWorldShockwave(this.player.pos, 0x32f59b, 6.0);
    this.vfx.emitBurst(this.player.pos, 0x32f59b, 16);
    this.hud.showAlert('FRACTURE PURGE — SYMBIOTE SUPPRESSED', 1.8);
  }

  private triggerSuppressorOrRescue(): void {
    if (this.screen !== 'playing') return;
    let acted = false;

    // 1. Rescue / Revive nearby Multiplayer Squadmates (Downed OR Infected!)
    if (this.multiplayer.isConnected()) {
      for (const rp of this.multiplayer.getRemotePlayers()) {
        if (rp.world !== this.activeWorld) continue;
        const d = Math.hypot(rp.x - this.player.pos.x, rp.z - this.player.pos.z);
        if (rp.downed && d < 6.0) {
          this.multiplayer.sendRevive(rp.id);
          this.sound.playCure();
          this.vfx.emitBeam(this.player.pos.clone().setY(1.2), new THREE.Vector3(rp.x, rp.y + 1.2, rp.z), 0x32f59b, 0.16, 0.45);
          this.hud.showAlert(`REVIVING ${rp.callsign}!`, 2.2);
          acted = true;
          break;
        }
        if (rp.infectionStage >= 1 && d < 10.5) {
          const useCure = this.save.cureSerums > 0;
          if (useCure) {
            this.save.cureSerums--;
          } else if (this.save.suppressorCharges > 0) {
            this.save.suppressorCharges--;
          } else if (this.player.energy >= 25) {
            this.player.energy -= 25;
          } else {
            continue;
          }
          this.multiplayer.sendSuppress(rp.id, 55, useCure);
          this.sound.playCure();
          this.vfx.emitBeam(this.player.pos.clone().setY(1.2), new THREE.Vector3(rp.x, rp.y + 1.2, rp.z), 0x32f59b, 0.2, 0.45);
          this.unlockAchievement('field_medic');
          this.hud.showAlert(useCure ? `CURED TEAMMATE ${rp.callsign}!` : `SUPPRESSED ${rp.callsign}'S INFECTION!`, 2.6);
          this.hud.setSaveData(this.save);
          void this.persistSave();
          acted = true;
          break;
        }
      }
    }

    // 2. Rescue / Cure Infected Survivors in the world!
    if (!acted && this.dimensionWorld) {
      for (const e of this.enemies.enemies) {
        if (!e.dead && e.kind === 'infected_survivor' && e.pos.distanceTo(this.player.pos) < 9.5) {
          if (this.save.suppressorCharges > 0) {
            this.save.suppressorCharges--;
          } else if (this.player.energy >= 20) {
            this.player.energy -= 20;
          } else {
            this.hud.showAlert('NEED 20 ENERGY OR SUPPRESSOR CHARGE TO RESCUE SURVIVOR', 2.0);
            return;
          }
          this.enemies.rescueInfectedSurvivor(e);
          this.sound.playCure();
          this.vfx.emitPillar(e.pos, 1.5, 8, 0x32f59b, 0.9);
          this.spawnWorldFloatingText(e.pos, 'SURVIVOR RESCUED!', '#32f59b', true);
          this.awardXpAndScore(120, 260, 25, 15, 20);
          this.save.bioSamples += 1;
          this.unlockAchievement('field_medic');
          this.advanceSideMission('rescue', 1);
          const bark = MOMENT_LINES.rescue[Math.floor(Math.random() * MOMENT_LINES.rescue.length)];
          this.hud.showAlert(`SURVIVOR RESCUED! ${bark.speaker}: ${bark.line}`, 3.2);
          this.hud.setSaveData(this.save);
          void this.persistSave();
          acted = true;
          break;
        }
      }
    }

    // 3. AoE Suppressor shockwave against nearby symbiote enemies
    if (!acted && this.save.suppressorCharges > 0) {
      this.save.suppressorCharges--;
      this.sound.playCure();
      this.spawnActiveWorldShockwave(this.player.pos, 0x32f59b, 11.0, 0.6);
      this.vfx.emitBurst(this.player.pos, 0x32f59b, 22);
      for (const e of this.enemies.enemies) {
        if (!e.dead && e.pos.distanceTo(this.player.pos) < 11) {
          this.applyEnemyDamageWithNet(e, 42, e.pos.clone().sub(this.player.pos).normalize(), 12, 65, true);
        }
      }
      this.hud.showAlert('SUPPRESSOR CHARGE DETONATED — SYMBIOTES STAGGERED!', 2.2);
      this.hud.setSaveData(this.save);
      void this.persistSave();
    } else if (!acted) {
      this.hud.showAlert('NO INFECTED TARGET NEARBY (OR CRAFT SUPPRESSOR CHARGE)', 1.8);
    }
  }

  private useMedInjector(): void {
    if (this.screen !== 'playing' || this.player.hp <= 0) return;
    if (this.save.medInjectors <= 0) {
      this.hud.showAlert('NO NANO-MED INJECTORS — CRAFT AT FORGE!', 1.8);
      return;
    }
    if (this.player.hp >= this.player.maxHp - 1) {
      this.hud.showAlert('HEALTH ALREADY FULL', 1.4);
      return;
    }
    this.save.medInjectors--;
    const healAmt = Math.round(60 * this.getDifficulty().recoveryMult);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
    this.sound.playCure();
    this.vfx.emitBurst(this.player.pos, 0x32f59b, 14);
    this.spawnWorldFloatingText(this.player.pos, `+${healAmt} HP`, '#32f59b', true);
    this.hud.setSaveData(this.save);
    void this.persistSave();
  }

  private triggerLocalFractureEventVisual(eventType: string, duration: number): void {
    this.sound.playStinger('fracture_event');
    this.cinematicPass?.setFractureWarp(0.95);
    this.camShake = Math.max(this.camShake, 0.5);

    if (eventType === 'gravity_reversal') {
      this.activeGravityOverride = -0.32;
      this.gravityOverrideTimer = duration;
      const bark = MOMENT_LINES.gravityReverse[Math.floor(Math.random() * MOMENT_LINES.gravityReverse.length)];
      this.hud.showAlert(`FRACTURE EVENT: GRAVITY REVERSAL! ${bark.speaker}: ${bark.line}`, 4.2);
      for (const d of this.getActiveDebris()) {
        d.liftedTimer = duration * 0.7;
        d.vel.y = 7.5;
      }
    } else {
      const bark = MOMENT_LINES.fractureEvent[Math.floor(Math.random() * MOMENT_LINES.fractureEvent.length)];
      this.hud.showAlert(`FRACTURE SURGE! ${bark.speaker}: ${bark.line}`, 3.8);
      if (this.dimensionWorld) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.random();
          const tx = THREE.MathUtils.clamp(this.player.pos.x + Math.cos(a) * 12, -54, 54);
          const tz = THREE.MathUtils.clamp(this.player.pos.z + Math.sin(a) * 12, -54, 54);
          this.dimensionWorld.spawnMeteor(new THREE.Vector3(tx, 0, tz), 6.0);
        }
      }
    }
  }

  private handleEnemyKilled(kind: string, pos: THREE.Vector3): void {
    const isAnyBoss = kind === 'behemoth' || kind === 'chorus' || kind === 'architect_vane';
    this.vfx.emitBurst(pos, isAnyBoss ? 0x32f59b : 0xff2e5b, isAnyBoss ? 36 : 14);

    if (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach') {
      if (this.enemies.getAliveCount() === 0) {
        this.completePrologueBreach();
      }
      return;
    }

    if (kind === 'chorus') {
      // TRUE FINAL BOSS DEFEATED — PLAY EARNED MULTI-BEAT CAMPAIGN ENDING!
      this.sound.setBossActive(false);
      this.missionPhase = 'impact_victory';
      this.save.bossesDefeated++;
      this.save.campaignChapter = 9;
      this.save.campaignStep = 'complete';
      this.save.activeCampaignWorld = 'haven';
      if (!this.save.completedWorlds.includes('singularity')) {
        this.save.completedWorlds.push('singularity');
      }
      this.unlockAchievement('singularity_clear');
      this.unlockAchievement('first_boss');
      this.awardXpAndScore(1200, 5000, 250, 80, 100);
      this.sound.playVictory();
      this.spawnActiveWorldShockwave(pos, 0x32f59b, 28, 1.2);
      this.camShake = 0.85;
      void this.persistSave();

      const endingMeta = resolveCampaignEnding(this.save.storyChoices, this.save.evolutionPath);
      const endingStory = ENDINGS[endingMeta.endingId];
      this.playCutsceneSequence(endingStory.title, 'AFTERZERO CHRONICLES // GRAND FINALE', endingStory.beats, () => {
        this.openVictoryScreen();
      });
      return;
    }

    if (kind === 'behemoth' || kind === 'architect_vane') {
      this.sound.setBossActive(false);
      this.save.bossesDefeated++;
      this.spawnActiveWorldShockwave(pos, 0x32f59b, 22, 1.0);
      this.camShake = 0.7;
      this.hitstopTimer = 0.06;
      this.unlockAchievement('first_boss');

      const dimId = this.dimensionWorld?.worldId;

      // Optional Frontier World Boss / Dungeon Warden Defeated (separate from Main Story Climax!)
      if (this.activeOptionalBossId && dimId && OPTIONAL_WORLD_BOSSES[dimId].id === this.activeOptionalBossId) {
        const wb = OPTIONAL_WORLD_BOSSES[dimId];
        this.activeOptionalBossId = null;
        if (!this.save.defeatedWorldBosses.includes(wb.id)) {
          this.save.defeatedWorldBosses.push(wb.id);
          if (wb.rewardSkillPoint) this.save.skillPoints++;
        }
        this.awardXpAndScore(420, 1400, wb.rewardShards, wb.rewardScrap, 45);
        this.sound.playVictory();
        this.hud.showAlert(
          `OPTIONAL WORLD BOSS DEFEATED: ${wb.name}! (+1 SKILL POINT, +${wb.rewardShards} SHARDS)`,
          4.4
        );
        this.hud.setSaveData(this.save);
        void this.persistSave();
        return;
      }

      this.awardXpAndScore(650, 2500, 120, 40, 50);

      // CHAPTER 8 TWIST: Defeating Dr. Julian Vane breaks the Convergence seal and awakens THE CHORUS!
      if (dimId === 'singularity' && !this.multiplayer.isConnected()) {
        const outro = CHAPTER_OUTROS.singularity;
        this.playCutsceneSequence('JULIAN VANE FALLS — THE SEAM OPENS', 'SINGULARITY CHAMBER // CONVERGENCE', outro, () => {
          this.triggerChorusBoss();
        });
        return;
      }

      if (dimId && !this.save.completedWorlds.includes(dimId)) {
        this.save.completedWorlds.push(dimId);
        const trophy = HOME_TROPHIES.find((t) => t.worldId === dimId);
        if (trophy && !this.save.unlockedTrophies.includes(trophy.id)) {
          this.save.unlockedTrophies.push(trophy.id);
        }
      }
      if (dimId) {
        const chIdx = getChapterIndexForWorld(dimId);
        const nextDim = getNextDimension(dimId);
        this.save.campaignChapter = Math.max(this.save.campaignChapter, chIdx + 1);
        this.save.campaignStep = 'gateway';
        if (nextDim) {
          this.save.activeCampaignWorld = nextDim;
          if (!this.save.unlockedWorlds.includes(nextDim)) {
            this.save.unlockedWorlds.push(nextDim);
          }
        }
      }
      if (this.save.completedWorlds.length >= 3) this.unlockAchievement('world_hopper');
      this.hud.setSaveData(this.save);
      void this.persistSave();

      // Worlds 1-7 in Campaign: Play Chapter Outro Revelation -> Activate physical Next-Dimension Gateway!
      if (dimId && !this.multiplayer.isConnected()) {
        const outroBeats = CHAPTER_OUTROS[dimId];
        const meta = WORLDS.find((w) => w.id === dimId);
        this.playCutsceneSequence(
          `${meta?.chapterTitle ?? dimId.toUpperCase()} — REVELATION`,
          'AFTERZERO CHRONICLES',
          outroBeats,
          () => {
            this.activateNextDimensionGateway(dimId);
          }
        );
      } else {
        this.sound.playVictory();
        this.openVictoryScreen();
      }
      return;
    }

    // Regular enemy rewards + Hunt side missions + Survival Wave progression
    this.advanceSideMission('hunt', 1);
    if (this.multiplayer.isConnected() && this.multiplayer.isHost() && this.multiplayer.getGameMode() === 'survival_coop') {
      this.survivalWaveKills++;
      if (this.survivalWaveKills >= 6) {
        this.survivalWaveKills = 0;
        this.multiplayer.advanceWave();
      }
    }

    if (kind === 'brute') {
      this.awardXpAndScore(95, 260, 16, 12, 18);
    } else if (kind === 'sentinel' || kind === 'spitter') {
      this.awardXpAndScore(70, 175, 11, 8, 12);
    } else {
      this.awardXpAndScore(45, 110, 8, 6, 8);
    }
  }

  private activateNextDimensionGateway(dimId: PlayableDimensionId): void {
    if (!this.dimensionWorld) {
      this.openVictoryScreen();
      return;
    }
    const plan = CHAPTER_PLANS[dimId];
    this.missionPhase = 'chapter_gateway';
    const nextColor = new THREE.Color(plan.nextDimensionAccent).getHex();
    this.dimensionWorld.setExtractionActive(true, nextColor);
    this.sound.playStinger('objective');
    this.cinematicPass?.setFractureWarp(0.55);
    this.hud.queueComms(plan.gatewayReadyComms, 5.6);
    this.hud.showAlert(`FRACTURE GATEWAY TO ${plan.nextDimensionName} ACTIVATED — HEAD NORTH!`, 4.6);
    this.syncWindowState();
  }

  private openVictoryScreen(): void {
    this.missionPhase = 'impact_victory';
    this.hud.setEventBanner(null);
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
  }

  private triggerBossEncounter(): void {
    if (!this.dimensionWorld) return;
    const dimId = this.dimensionWorld.worldId;
    const preBoss = CHAPTER_NARRATIVES[dimId].preBossBeats;

    if (dimId === 'singularity' && preBoss && preBoss.length > 0 && !this.multiplayer.isConnected()) {
      this.playCutsceneSequence(
        'DR. JULIAN VANE — ARCHITECT 01',
        'CHAPTER 8 // THE CONVERGENCE CHAMBER',
        preBoss,
        () => this.spawnChapterBossNow()
      );
      return;
    }

    this.spawnChapterBossNow();
  }

  private spawnChapterBossNow(): void {
    if (!this.dimensionWorld) return;
    this.missionPhase = 'impact_boss';
    const dimId = this.dimensionWorld.worldId;
    const atmo = this.dimensionWorld.atmosphere;
    const bossPos = this.dimensionWorld.craterCenter.clone();
    const worldIndex = WORLDS.find((w) => w.id === dimId)?.index ?? 1;
    const squadScale = this.multiplayer.isConnected() ? 1 + this.multiplayer.getRemotePlayers().length * 0.45 : 1;
    const diff = this.getDifficulty();

    const isAuthority = !this.multiplayer.isConnected() || this.multiplayer.isHost();
    if (isAuthority) {
      if (dimId === 'singularity') {
        this.dimensionWorld.setFieldNpcVisible(false);
        this.enemies.spawn('architect_vane', bossPos, {
          name: 'DR. JULIAN VANE — ARCHITECT 01',
          bossWorldId: 'singularity',
          tint: 0xff3b7d,
          scale: 1.08,
          hpMultiplier: 1.15 * squadScale * diff.enemyHpMult,
        });
      } else {
        this.enemies.spawn('behemoth', bossPos, {
          name: atmo.bossName,
          bossWorldId: dimId,
          tint: atmo.bossTint,
          scale: atmo.bossScale,
          hpMultiplier: (1 + (worldIndex - 1) * 0.18) * squadScale * diff.enemyHpMult,
        });
      }
    }

    this.dimensionWorld.spawnShockwave(bossPos, atmo.bossTint, 22, 0.9);
    this.vfx.emitBurst(bossPos, atmo.bossTint, 30);
    this.sound.setBossActive(true);
    this.sound.playStinger('boss_intro');
    this.camShake = 0.65;

    // Dramatic 3.0s letterboxed Boss Intro Title Card!
    const intro = BOSS_INTROS[dimId];
    this.bossIntroTimer = 3.0;
    this.bossIntroFocusPos.copy(bossPos);
    if (dimId === 'singularity') {
      this.hud.showBossIntro(
        'DR. JULIAN VANE',
        'ARCHITECT 01 // MASTER OF THE FRACTURE',
        'DR. JULIAN VANE',
        'You fight for eight broken fragments, Kael. I am fighting to give humanity back its one unbroken Earth.'
      );
    } else {
      this.hud.showBossIntro(intro.title, intro.epithet, intro.line.speaker, intro.line.line);
    }
  }

  private triggerChorusBoss(): void {
    if (!this.dimensionWorld) return;
    this.playCutsceneSequence(CHORUS_BOSS.title, CHORUS_BOSS.epithet, CHORUS_BOSS.intro, () => {
      if (!this.dimensionWorld) return;
      this.missionPhase = 'chorus_boss';
      const bossPos = this.dimensionWorld.craterCenter.clone();
      this.enemies.spawn('chorus', bossPos, {
        name: CHORUS_BOSS.title,
        bossWorldId: 'chorus',
        tint: 0xff1e6b,
        scale: 1.25,
        hpMultiplier: 1.15 * this.getDifficulty().enemyHpMult,
      });
      this.dimensionWorld.spawnShockwave(bossPos, 0xff1e6b, 26, 1.0);
      this.sound.setBossActive(true);
      this.sound.playStinger('boss_intro');
      this.bossIntroTimer = 3.2;
      this.bossIntroFocusPos.copy(bossPos);
      this.hud.showBossIntro(CHORUS_BOSS.title, CHORUS_BOSS.epithet, 'THE CHORUS', CHORUS_BOSS.phaseLines[0]);
      this.syncWindowState();
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.onResize());

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.player?.setBlocking(false);
      this.draggingLook = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.player?.setBlocking(false);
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
          try {
            const req = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
            if (req && typeof req.catch === 'function') {
              req.catch(() => {});
            }
          } catch {
            // Pointer lock may be unavailable in embedded frames
          }
        }
        if (this.activeWorld === 'realm_zero' && !this.rzPlayMode) {
          this.handleRealmZeroAction('place');
        } else if (e.shiftKey) {
          this.performHeavyAttack();
        } else {
          this.performPrimaryAttack();
        }
      } else if (e.button === 2) {
        if (this.pointerLocked) {
          this.performRangedAttack();
        } else {
          this.draggingLook = true;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        }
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
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Tab' && this.screen === 'playing') {
        e.preventDefault();
        this.cycleEquippedWeapon();
        return;
      }

      if (e.repeat) return;
      this.keys.add(e.code);

      if (this.screen === 'title' && !this.hud.isModalOpen()) {
        if (e.code === 'Enter' || e.code === 'Space') {
          this.continueCampaign();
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
        } else if (this.hud.isModalOpen()) {
          // Close any open modal on every screen (title, hub, paused, gameplay) — previously
          // Escape did nothing while a menu modal was open on the title screen.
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
      if (e.code === kb.jump || e.code === 'Space') {
        const nowMs = performance.now();
        if (nowMs - this.lastSpaceTapMs < 320 && !this.player.grounded) {
          const engaged = this.player.toggleFlight();
          this.sound.playAbility(engaged ? 5 : 1);
          this.hud.showAlert(engaged ? 'FRACTURE THRUSTER FLIGHT ENGAGED [SPACE CLIMB / SHIFT BOOST / Y LAND]' : 'FLIGHT DISENGAGED', 2.0);
          this.lastSpaceTapMs = 0;
        } else {
          this.lastSpaceTapMs = nowMs;
          this.jumpPressed = true;
        }
      }
      if (e.code === 'KeyY') {
        const engaged = this.player.toggleFlight();
        this.sound.playAbility(engaged ? 5 : 1);
        this.hud.showAlert(engaged ? 'FRACTURE THRUSTER FLIGHT ENGAGED [SPACE CLIMB / CTRL DESCEND / SHIFT BOOST]' : 'THRUSTERS OFF', 2.2);
        return;
      }
      if (e.code === kb.attack) this.performPrimaryAttack();
      if (e.code === 'KeyL') this.performHeavyAttack();
      if (e.code === kb.ranged) this.performRangedAttack();
      if (e.code === kb.purge) this.purgeOrCureInfection();
      if (e.code === kb.suppress) this.triggerSuppressorOrRescue();
      if (e.code === 'KeyG') this.useMedInjector();

      // Dodge Roll [V] or [Left Ctrl]
      if (e.code === kb.dodge || e.code === 'ControlLeft') {
        let mx = 0;
        let mz = 0;
        if (this.keys.has(kb.left)) mx -= 1;
        if (this.keys.has(kb.right)) mx += 1;
        if (this.keys.has(kb.forward)) mz -= 1;
        if (this.keys.has(kb.backward)) mz += 1;
        if (this.player.triggerDodge(mx, mz)) {
          this.sound.playDodge();
          this.vfx.emitBurst(this.player.pos, 0x9cd8f0, 7, 5);
          this.advanceTutorialStep('dodge');
          this.markGuidedTipSeen('dodge');
        }
        return;
      }

      // Block / Perfect Parry [X]
      if (e.code === kb.block) {
        this.player.setBlocking(true);
        return;
      }

      // Symbiote Active Abilities (Z / H / N / M)
      if (e.code === 'KeyZ') {
        this.castSymbioteAbility(0);
        return;
      }
      if (e.code === 'KeyH') {
        this.castSymbioteAbility(1);
        return;
      }
      if (e.code === 'KeyN') {
        this.castSymbioteAbility(2);
        return;
      }
      if (e.code === 'KeyM') {
        if (this.player.getInfectionStage() >= 4 && !e.shiftKey) {
          this.castSymbioteAbility(3);
        } else {
          this.openWorldMap();
        }
        return;
      }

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
      if (e.code === this.save.settings.keyBindings.block) {
        this.player?.setBlocking(false);
      }
    });
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
    if (this.gtaoPass) this.gtaoPass.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    if (this.cinematicPass) this.cinematicPass.setSize(w, h);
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
      if (gp.buttons[1]?.pressed) this.player.triggerDodge(moveX, moveZ);
      if (gp.buttons[10]?.pressed || gp.buttons[6]?.pressed) sprint = true;
      if (gp.buttons[2]?.pressed) this.performPrimaryAttack();
      if (gp.buttons[7]?.pressed) this.performRangedAttack();
    }
    return { moveX, moveZ, sprint, jump };
  }

  private handleIncomingPlayerDamage(dmg: number, inf: number, heavy: boolean, oxygenDrain = 0): void {
    const diff = this.getDifficulty();
    const armorScale = Math.max(0.45, 1 - this.player.getArmorDamageReduction());
    const reducedDmg = dmg * armorScale;
    const filteredInf = this.symbiote.filterIncomingInfection(inf * diff.infectionRateMult, this.save.evolutionPath);
    const outcome = this.player.takeDamage(reducedDmg, filteredInf, this.save.evolutionPath);

    if (outcome === 'parried') {
      this.sound.playParry();
      this.spawnActiveWorldShockwave(this.player.pos, 0xffd24c, 8.5, 0.45);
      this.vfx.emitBurst(this.player.pos, 0xffd24c, 22);
      this.spawnWorldFloatingText(this.player.pos, 'PERFECT PARRY!', '#ffd24c', true);
      this.hitstopTimer = 0.055;
      this.camShake = Math.max(this.camShake, 0.35);
      this.unlockAchievement('perfect_parry');
      // Stagger any nearby attacker!
      for (const e of this.enemies.enemies) {
        if (!e.dead && e.pos.distanceTo(this.player.pos) < 8.5) {
          this.applyEnemyDamageWithNet(e, 34, e.pos.clone().sub(this.player.pos).normalize(), 12, 95, true);
        }
      }
      return;
    }

    if (outcome === 'blocked') {
      this.sound.playBlock();
      this.vfx.emitBurst(this.player.pos, 0x52f7ff, 10);
      this.spawnWorldFloatingText(this.player.pos, 'BLOCKED', '#52f7ff');
      return;
    }

    if (outcome === 'hit') {
      this.sound.playPlayerHurt();
      this.hud.flashDamage();
      this.cinematicPass?.setDamagePulse(heavy ? 0.95 : 0.6);
      this.spawnWorldFloatingText(this.player.pos, `-${Math.round(dmg)}`, '#ff2e5b');
      if (oxygenDrain > 0) {
        this.envMeter = Math.max(0, this.envMeter - oxygenDrain);
      }
      if (heavy) this.camShake = Math.max(this.camShake, 0.4);
    }
  }

  /** Compass target for the active story step (solo campaign): where to walk to advance the plot. */
  private getActiveStoryCompassTarget(dw: DimensionWorldContext): { pos: THREE.Vector3; label: string } | null {
    const quests = getQuestsForWorld(dw.worldId);
    const ordered = [...quests.filter((q) => q.category === 'main_arc'), ...quests.filter((q) => q.category !== 'main_arc')];
    for (const q of ordered) {
      const step = getActiveStepForQuest(q, this.save.completedQuests, this.save.questStepProgress);
      if (!step) continue;
      const reg = dw.regions.find((r) => r.def.id === step.regionId);
      if (!reg) continue;
      const pos = step.triggerKind === 'talk_region_npc' ? reg.npcPos ?? reg.pos : reg.sitePos ?? reg.pos;
      return { pos, label: q.title.toUpperCase().slice(0, 24) };
    }
    return null;
  }

  /** Ends the run after HP has reached zero: collapse finished (or co-op downed timer expired). */
  private finishPlayerDefeat(): void {
    this.player.downed = false;
    this.sound.setBossActive(false);
    this.sound.playStinger('defeat');
    this.screen = 'gameover';
    this.releasePointerLock();
    this.enableTouchControls(false);
    const relays = this.dimensionWorld?.relays ?? [];
    this.hud.openEndModal(
      false,
      this.activeWorld,
      Math.floor(this.score),
      relays.filter((r) => r.stabilized).length,
      relays.length || 3
    );
    this.syncWindowState();
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;
    SHARED_SHADER_UNIFORMS.uTime.value = this.elapsed;
    this.sound.update(dt);
    this.sky.update(this.elapsed);

    // Tick cinematic portal transit sequence
    if (this.portalTransitTimer > 0) {
      this.portalTransitTimer = Math.max(0, this.portalTransitTimer - dt);
      const progress = 1 - this.portalTransitTimer / this.portalTransitDuration;
      const peak = 0.52;
      const transitAmt =
        progress < peak
          ? Math.pow(progress / peak, 1.35)
          : Math.pow(Math.max(0, (1 - progress) / (1 - peak)), 1.25);
      this.cinematicPass?.setPortalTransit(transitAmt);
      if (!this.portalTransitSwapped && progress >= peak && this.portalTransitTarget) {
        this.portalTransitSwapped = true;
        const dest = this.portalTransitTarget;
        this.enterWorld(dest);
      }
      if (this.portalTransitTimer <= 0) {
        this.portalTransitTarget = null;
        this.cinematicPass?.setPortalTransit(0);
      }
    }

    if (this.cinematicPass) {
      const stage = this.player?.getInfectionStage() ?? 0;
      const inCinematic =
        this.screen === 'cutscene' || this.bossIntroTimer > 0 || this.portalTransitTimer > 0;
      const inAbility =
        (this.player?.surgeTimer ?? 0) > 0 || (this.player?.abilityChannelTimer ?? 0) > 0;
      const inCombat =
        Boolean(this.enemies?.getBoss()) || (this.player?.combatStanceTimer ?? 0) > 0;
      this.cinematicPass.setVisualMode(
        inCinematic
          ? 'cinematic'
          : stage >= 3
            ? 'symbiote'
            : inAbility
              ? 'ability'
              : inCombat
                ? 'combat'
                : 'exploration'
      );
      this.cinematicPass.setInfection(stage, (this.player?.infection ?? 0) / 100);
      this.cinematicPass.setTimeSlow(this.abilities.getTimeSlowPos() ? 1 : 0);
      this.cinematicPass.setSurge((this.player?.surgeTimer ?? 0) > 0 ? 1 : 0);
      this.cinematicPass.setUnderwater(this.activeWorld === 'drowning' ? 1 : 0);
      this.cinematicPass.setLetterbox(this.screen === 'cutscene' || this.bossIntroTimer > 0 ? 1 : 0);
      const wantMotionBlur = this.save.settings.motionBlurEnabled
        ? (this.player?.phaseTimer ?? 0) > 0
          ? 1.0
          : (this.player?.dodgeTimer ?? 0) > 0
            ? 0.85
            : this.player?.isSprinting
              ? 0.52
              : 0.0
        : 0.0;
      this.cinematicPass.setMotionBlur(wantMotionBlur);
      this.cinematicPass.update(dt, this.elapsed);
    }

    // Dynamic restrained bloom: ultra-clean during exploration/combat, gentle lift ONLY on ability/portal bursts
    if (this.bloomPass && this.save.settings.bloomEnabled && this.save.settings.graphicsQuality !== 'low') {
      const wantBloom =
        this.portalTransitTimer > 0
          ? 0.22
          : (this.player?.surgeTimer ?? 0) > 0 || (this.player?.abilityChannelTimer ?? 0) > 0
            ? 0.16
            : 0.07;
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, wantBloom, 1 - Math.exp(-8 * dt));
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.screen === 'title') {
      this.havenWorld.update(dt, this.elapsed);
      const ang = this.elapsed * 0.11;
      this.camera.position.set(Math.sin(ang) * 38, 14.5 + Math.sin(ang * 1.4) * 1.6, Math.cos(ang) * 38);
      this.camera.lookAt(0, 7.2, -2);
      return;
    }

    if (this.screen === 'cutscene') {
      this.vfx.update(dt, this.player.pos, this.elapsed);
      const beat = this.cutsceneQueue[this.cutsceneIdx];
      const hint = beat?.cameraHint ?? 'orbit_high';
      const ang = this.elapsed * 0.22;

      if (hint === 'villain_confront') {
        const focus = this.dimensionWorld?.fieldNpcPos ?? this.dimensionWorld?.craterCenter ?? new THREE.Vector3(0, 1.5, 0);
        const camPos = focus.clone().add(new THREE.Vector3(Math.sin(ang * 0.5) * 3.8 + 2.4, 2.05, 5.2));
        this.camera.position.lerp(camPos, Math.min(1, dt * 4));
        this.camera.lookAt(focus.x, focus.y + 1.55, focus.z);
      } else if (hint === 'hero_closeup') {
        const fwd = this.player.getForwardDirection();
        const camPos = this.player.pos.clone().addScaledVector(fwd, 3.2).add(new THREE.Vector3(0.9, 1.85, 0));
        this.camera.position.lerp(camPos, Math.min(1, dt * 4));
        this.camera.lookAt(this.player.pos.x, this.player.pos.y + 1.55, this.player.pos.z);
      } else if (hint === 'boss_reveal') {
        const center = this.dimensionWorld?.craterCenter ?? new THREE.Vector3(0, 0, 0);
        this.camera.position.set(
          center.x + Math.sin(ang * 1.4) * 19,
          center.y + 4.8,
          center.z + Math.cos(ang * 1.4) * 19
        );
        this.camera.lookAt(center.x, center.y + 4.2, center.z);
      } else if (hint === 'landmark_pan') {
        this.camera.position.set(
          this.player.pos.x + Math.sin(ang * 0.7) * 24,
          this.player.pos.y + 12.0,
          this.player.pos.z + 18
        );
        this.camera.lookAt(0, 8.5, -24);
      } else {
        this.camera.position.set(
          this.player.pos.x + Math.sin(ang) * 16,
          this.player.pos.y + 8.5,
          this.player.pos.z + Math.cos(ang) * 16
        );
        this.camera.lookAt(this.player.pos.x, this.player.pos.y + 2.2, this.player.pos.z - 8);
      }
      return;
    }

    if (this.screen !== 'playing') return;

    // Auto-pause solo simulation while inspecting modals or NPC dialogue so enemies cannot kill the player behind UI
    if (!this.multiplayer.isConnected() && (this.hud.isModalOpen() || this.hud.isDialogueOpen())) {
      return;
    }

    // Tick Boss Intro Title Card & dramatic camera sweep
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer = Math.max(0, this.bossIntroTimer - dt);
      if (this.bossIntroTimer <= 0) {
        this.hud.hideBossIntro();
      }
    }

    // Tick Gravity Reversal override timer
    if (this.gravityOverrideTimer > 0) {
      this.gravityOverrideTimer -= dt;
      if (this.gravityOverrideTimer <= 0) {
        this.activeGravityOverride = null;
      }
    }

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
    const glideHold = !this.player.grounded && (this.keys.has(kb.jump) || this.keys.has('Space'));
    const jump = gp.jump || this.jumpPressed || glideHold;
    const descend = this.keys.has('ControlLeft') || this.keys.has('KeyC');
    this.jumpPressed = false;

    if (Math.abs(moveX) > 0.1 || Math.abs(moveZ) > 0.1) {
      this.advanceTutorialStep('move');
      this.markGuidedTipSeen('move');
      if (sprint) this.advanceTutorialStep('sprint');
    }

    const obstacles =
      this.activeWorld === 'haven'
        ? this.havenWorld.obstacles
        : this.activeWorld === 'multiverse_hub'
          ? this.multiverseHub.obstacles
          : this.activeWorld === 'realm_zero' && this.realmZeroWorld
            ? this.realmZeroWorld.obstacles
            : this.dimensionWorld?.obstacles ?? [];
    const boxObstacles: ObstacleBox[] =
      this.activeWorld === 'haven'
        ? this.havenWorld.boxObstacles
        : this.activeWorld === 'multiverse_hub'
          ? this.multiverseHub.boxObstacles
          : [];
    const worldPlatforms =
      this.activeWorld === 'haven'
        ? this.havenWorld.platforms
        : this.activeWorld === 'multiverse_hub'
          ? this.multiverseHub.platforms
          : this.activeWorld === 'realm_zero' && this.realmZeroWorld
            ? this.realmZeroWorld.platforms
            : this.dimensionWorld?.platforms ?? [];
    const allPlatforms =
      worldPlatforms.length > 0
        ? [...this.abilities.architectBlocks, ...worldPlatforms]
        : this.abilities.architectBlocks;
    const getGroundY =
      this.activeWorld === 'haven'
        ? this.havenWorld.getGroundY
        : this.activeWorld === 'realm_zero' && this.realmZeroWorld
          ? this.realmZeroWorld.getGroundY
          : this.dimensionWorld
            ? this.dimensionWorld.getGroundY
            : undefined;

    // Tick Living World Simulation (24h Day/Night cycle, Dynamic Weather & Random Encounters!)
    const simRes = this.worldSim.update(
      dt,
      this.activeWorld,
      this.player.pos,
      getGroundY ?? (() => 0),
      Boolean(this.dimensionWorld && this.missionPhase !== 'impact_boss' && this.missionPhase !== 'chorus_boss')
    );
    const dayNight = simRes.dayNight;
    if (this.activeWorld !== 'multiverse_hub') {
      this.sunLight.intensity = this.baseSunIntensity * dayNight.sunIntensityScale;
      this.hemiLight.intensity = this.baseHemiIntensity * dayNight.hemiIntensityScale;
      this.fog.density = this.baseFogDensity * simRes.weatherFogScale;
      this.currentSunDir.set(dayNight.sunDir[0], dayNight.sunDir[1], dayNight.sunDir[2]).normalize();
      SHARED_SHADER_UNIFORMS.uSunDir.value.copy(this.currentSunDir);
    }
    if (simRes.weatherChangedTo && this.dimensionWorld) {
      this.hud.showAlert(`WEATHER SHIFT: ${simRes.weatherChangedTo.toUpperCase()}`, 2.2);
    }
    if (simRes.spawnedEncounter && this.dimensionWorld) {
      const enc = simRes.spawnedEncounter;
      this.dimensionWorld.setEncounterMarker(enc.pos);
      this.hud.showAlert(`WORLD EVENT: ${enc.title} — CHECK MAP [M]`, 4.2);
      if (enc.kind === 'convoy_ambush' || enc.kind === 'apex_intrusion') {
        const diff = this.getDifficulty();
        const variant = getVariantForWorld(this.dimensionWorld.worldId);
        this.enemies.spawn('stalker', enc.pos.clone().add(new THREE.Vector3(3.5, 0, 2)), {
          variant,
          hpMultiplier: diff.enemyHpMult,
        });
        this.enemies.spawn('brute', enc.pos.clone().add(new THREE.Vector3(-3.5, 0, -2)), {
          variant,
          hpMultiplier: diff.enemyHpMult,
        });
      }
    }
    if (this.dimensionWorld && !this.worldSim.activeEncounter) {
      this.dimensionWorld.setEncounterMarker(null);
    }
    const debris = this.getActiveDebris();
    const bounds =
      this.activeWorld === 'haven'
        ? ({ type: 'circle', radius: this.havenWorld.arenaRadius } as const)
        : this.activeWorld === 'multiverse_hub'
          ? ({ type: 'circle', radius: this.multiverseHub.arenaRadius } as const)
          : ({
              type: 'box',
              half: this.realmZeroWorld?.arenaHalfSize ?? this.dimensionWorld?.arenaHalfSize ?? 68,
            } as const);
    const baseGravity =
      this.dimensionWorld?.atmosphere.gravityScale ??
      this.realmZeroWorld?.atmosphere.gravityScale ??
      1.0;
    const gravityScale = this.activeGravityOverride !== null ? this.activeGravityOverride : baseGravity;

    this.player.update(
      dt,
      this.elapsed,
      { moveX, moveZ, sprint, jump, descend },
      this.save.evolutionPath,
      obstacles,
      allPlatforms,
      bounds,
      (isSprinting) => this.sound.playFootstep(isSprinting),
      () => {
        this.sound.playJump();
        this.advanceTutorialStep('jump');
      },
      gravityScale,
      boxObstacles,
      getGroundY,
      (impactSpeed) => {
        if (impactSpeed > 7) {
          this.sound.playFootstep(true);
          this.vfx.emitBurst(this.player.pos, 0x9aa4b0, 6, 3.6, 12, 0.35);
          this.camShake = Math.max(this.camShake, Math.min(0.16, impactSpeed * 0.008));
        }
      }
    );

    // Tick Symbiote Runtime (4-stage transitions, whispers, Stage 3 Loss-of-Control impulses!)
    const symUpdate = this.symbiote.update(
      dt,
      this.player.infection,
      this.save.symbioteMutations,
      this.save.evolutionPath
    );
    this.sound.setInfectionStage(symUpdate.stage);
    if (symUpdate.stageTransition) {
      const tr = symUpdate.stageTransition;
      this.hud.showAlert(`${tr.banner} — ${tr.detail}`, 4.0);
      this.cinematicPass?.setFractureWarp(0.8);
      if (tr.to === 4) {
        this.sound.playStinger('conversion');
        this.unlockAchievement('apex_symbiote');
        this.vfx.emitSpikeRing(this.player.pos, 3.6, 0xff123d, 10, 2.2, 0.8);
      } else if (tr.direction === 'escalated') {
        this.sound.playStinger('infection_stage');
      }
    }
    if (symUpdate.whisper) {
      const list = INFECTION_WHISPERS[symUpdate.stage as 1 | 2 | 3 | 4];
      const line = list ? list[Math.floor(Math.random() * list.length)] : symUpdate.whisper;
      this.hud.showWhisper(`THE CHORUS: "${line}"`, 4.4);
    }
    if (symUpdate.impulse) {
      this.player.applySymbioteImpulse(symUpdate.impulse.impulseDirAngle, symUpdate.impulse.impulseStrength);
      this.cinematicPass?.setDamagePulse(0.45);
      this.hud.showAlert(symUpdate.impulse.message, 2.6);
    }

    const combatActive = Boolean(
      this.dimensionWorld ||
        (this.realmZeroWorld && this.rzPlayMode) ||
        (this.activeWorld === 'haven' && this.missionPhase === 'prologue_breach')
    );
    this.abilities.update(
      dt,
      this.player,
      debris,
      combatActive ? this.enemies : null,
      (kind, pos) => this.handleEnemyKilled(kind, pos),
      () => this.sound.playAbility(2),
      getGroundY
    );

    this.vfx.update(dt, this.player.pos, this.elapsed);
    this.remotePlayers.sync(dt, this.activeWorld, this.multiplayer.getRemotePlayers());

    let interactText: string | null = null;
    this.currentInteractAction = null;
    let relayProgress: number | null = null;
    let compassTargetPos = new THREE.Vector3(0, 0, -24);
    let compassLabel = 'PORTAL';

    // Check teammate Revive / Suppress prompt in Multiplayer
    if (this.multiplayer.isConnected()) {
      for (const rp of this.multiplayer.getRemotePlayers()) {
        if (rp.world !== this.activeWorld) continue;
        const d = Math.hypot(rp.x - this.player.pos.x, rp.z - this.player.pos.z);
        if (rp.downed && d < 5.5) {
          interactText = `[U] REVIVE DOWNED SQUADMATE ${rp.callsign}`;
          this.currentInteractAction = () => this.triggerSuppressorOrRescue();
          break;
        }
        if (rp.infectionStage >= 2 && d < 8.5) {
          interactText = `[U] SUPPRESS / CURE INFECTED ${rp.callsign} (STAGE ${rp.infectionStage})`;
          this.currentInteractAction = () => this.triggerSuppressorOrRescue();
          break;
        }
      }
    }

    let showGatewayInspection = false;

    if (this.activeWorld === 'haven') {
      const stage = this.player.getInfectionStage();
      this.havenWorld.update(dt, this.elapsed, this.player.pos, stage, (sparkPos) => {
        this.vfx.emitBurst(sparkPos, 0xffaa38, 5, 4.2, 16, 0.48);
      });
      if (this.missionPhase === 'prologue_breach') {
        const diff = this.getDifficulty();
        this.sound.setCombatIntensity(0.85);
        this.enemies.update(
          dt,
          this.player.pos,
          this.camera.position,
          this.abilities.getTimeSlowPos(),
          this.havenWorld.obstacles,
          this.havenWorld.arenaRadius - 4,
          {
            onPlayerHit: (dmg, inf, heavy, ox) => this.handleIncomingPlayerDamage(dmg, inf, heavy, ox),
            onBossSlam: (pos, radius, col) => this.vfx.emitBurst(pos, col ?? 0xff3b7d, 16),
            onBossPhase2: () => {},
            onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
            onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
          },
          this.havenWorld.getGroundY,
          {
            damageMult: diff.enemyDamageMult * 0.85,
            aggression: diff.enemyAggression,
            maxAttackers: diff.maxSimultaneousAttackers,
            telegraphMult: diff.telegraphMult,
          }
        );
        // The Prologue fight obeys the same death rules as the rest of the game: no emergency
        // top-up that silently kept the player alive at low HP.
      } else {
        this.sound.setCombatIntensity(0);
      }
      this.sound.updateSpatialAmbience(
        this.player.pos.x,
        this.player.pos.z,
        this.player.camYaw,
        this.havenWorld.spatialSources
      );

      // Quarantine reaction when entering Last Haven infected (Stage 3+)
      if (stage >= 3) {
        this.quarantineBarkTimer -= dt;
        if (this.quarantineBarkTimer <= 0) {
          this.quarantineBarkTimer = 7.5;
          const bark = NPC_INFECTED_REACTIONS[Math.floor(Math.random() * NPC_INFECTED_REACTIONS.length)];
          this.hud.showAlert(`HAVEN QUARANTINE: "${bark}"`, 3.2);
        }
      }

      if (
        this.player.hp > 0 &&
        (this.player.pos.distanceTo(this.havenWorld.purifierPos) < 3.0 ||
          this.player.pos.distanceTo(this.havenWorld.medPurifierPos) < 3.0)
      ) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30 * dt);
        this.player.infection = Math.max(0, this.player.infection - 40 * dt);
      }

      const distCore = this.player.pos.distanceTo(this.havenWorld.coreConsolePos);
      const distCmd = this.player.pos.distanceTo(this.havenWorld.commanderPos);
      const distLyra = this.player.pos.distanceTo(this.havenWorld.lyraPos);
      const distRook = this.player.pos.distanceTo(this.havenWorld.rookPos);
      const distMara = this.player.pos.distanceTo(this.havenWorld.maraPos);
      const distMp = this.player.pos.distanceTo(this.havenWorld.mpTerminalPos);
      const distArm = this.player.pos.distanceTo(this.havenWorld.armoryPos);
      const distVault = this.player.pos.distanceTo(this.havenWorld.vaultForgePos);

      if (distCore < 3.8 && !this.hud.isModalOpen()) {
        if (this.missionPhase === 'prologue_training') {
          interactText = '[E] RUN MANUAL FRACTURE CORE DIAGNOSTIC (PROLOGUE)';
          this.currentInteractAction = () => {
            this.player.triggerInteractAnimation();
            this.triggerPrologueBreach();
          };
        } else {
          interactText = '[E] INSPECT FRACTURE CORE — RECHARGE ENERGY & STATUS';
          this.currentInteractAction = () => {
            this.player.energy = 100;
            this.player.stamina = 100;
            this.sound.playRelayStabilized();
            this.vfx.emitBurst(this.havenWorld.coreConsolePos.clone().setY(1.8), 0x52f7ff, 18);
            this.cinematicPass?.setFractureWarp(0.45);
            this.hud.showAlert(
              `FRACTURE CORE RESONANCE: ${this.save.completedWorlds.length}/8 WORLDS STABILIZED — EXO-RIG RECHARGED 100%`,
              3.4
            );
          };
        }
      } else if (distCmd < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO COMMANDER VANCE (COMMAND BASTION)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.advanceTutorialStep('talk');
          this.hud.openDialogue('vance', this.save.completedWorlds.length);
        };
      } else if (distLyra < 4.2 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO DR. LYRA CHEN (RESEARCH OBSERVATORY)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue('lyra', this.save.completedWorlds.length);
        };
      } else if (distRook < 4.0 && !this.hud.isDialogueOpen()) {
        interactText = '[E] TALK TO ROOK (MARKET WORKSHOP & FORGE)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue('rook', this.save.completedWorlds.length);
        };
      } else if (distMara < 4.0 && !this.hud.isDialogueOpen()) {
        const isMem = this.save.completedWorlds.length >= 7;
        interactText = isMem ? '[E] PAY RESPECTS AT MARA OKAFOR MEMORIAL' : '[E] TALK TO MARA OKAFOR (OBSERVATION OVERLOOK)';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openDialogue('mara', this.save.completedWorlds.length);
        };
      } else if (distMp < 4.4 && !this.hud.isModalOpen()) {
        interactText = '[E] OPEN MULTIPLAYER OPS TERMINAL';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          void this.hud.openMultiplayerModal();
        };
      } else if ((distArm < 4.0 || distVault < 4.0) && !this.hud.isModalOpen()) {
        interactText =
          distVault < 4.0
            ? '[E] SUB-LEVEL VAULT FORGE — WEAPONS, CRAFTING & SYMBIOTE'
            : '[E] OPEN WEAPON FORGE, CRAFTING & SYMBIOTE TREE';
        this.currentInteractAction = () => {
          this.releasePointerLock();
          this.hud.openCharacterModal(this.save);
        };
      } else {
        // Check Haven Lore Terminals (including Sub-Level Generator Vault terminal!)
        for (const lt of this.havenWorld.loreTerminals) {
          if (this.player.pos.distanceTo(lt.pos) < 3.4) {
            interactText = `[E] DECODE HAVEN DATA TERMINAL #${lt.loreIndex + 1}`;
            this.currentInteractAction = () => {
              lt.discovered = true;
              this.discoverLoreLog('haven', lt.loreIndex);
            };
            break;
          }
        }
        // Check Grand North Transit Gatehouse to THE MULTIVERSE HUB
        if (!interactText) {
          for (const p of this.havenWorld.portals) {
            const dp = this.player.pos.distanceTo(p.pos);
            if (dp < 8.0) {
              showGatewayInspection = true;
              const isPrologueExit = this.missionPhase === 'prologue_evidence';
              const targetDest: WorldId = isPrologueExit ? 'impact' : p.worldId;
              this.hud.setGatewayInspection({
                kicker: isPrologueExit
                  ? 'PROLOGUE COMPLETE // CHAPTER 1 GATEWAY'
                  : 'GRAND NORTH GATEHOUSE // TRANSIT ARCH',
                title: isPrologueExit ? 'DIMENSION 1 — IMPACT' : 'THE MULTIVERSE HUB',
                catastrophe: isPrologueExit ? 'TRACE ARCHITECT 01’S SIGNAL' : 'EIGHT-WORLD CONVERGENCE',
                statusLabel: isPrologueExit ? 'GATEWAY LOCKED ON' : `${this.save.completedWorlds.length}/8 STABILIZED`,
                cleared: !isPrologueExit && this.save.completedWorlds.length >= 8,
                description: isPrologueExit
                  ? 'Step through the North Gatehouse to cross directly into Dimension 1: Impact and track Dr. Julian Vane’s Band-Zero signal.'
                  : 'Enter the monumental suspended dimensional transit cathedral housing all eight apocalypse world gateways and the Realm Zero Architect Spire.',
                accent: isPrologueExit ? '#ff8a2b' : '#52f7ff',
                cta: '[E] OR STEP THROUGH TO TRANSIT',
              });
              interactText = isPrologueExit ? '[E] ENTER DIMENSION 1: IMPACT' : `[E] TRANSIT TO ${p.name}`;
              this.currentInteractAction = () => this.initiatePortalTransit(targetDest, p.pos);
              if (
                dp < 2.25 &&
                this.missionPhase !== 'prologue_training' &&
                this.missionPhase !== 'prologue_breach' &&
                this.portalTransitTimer <= 0
              ) {
                this.initiatePortalTransit(targetDest, p.pos);
              }
              break;
            }
          }
        }
      }

      compassTargetPos =
        this.missionPhase === 'prologue_training'
          ? this.havenWorld.coreConsolePos
          : this.missionPhase === 'prologue_breach'
            ? this.enemies.enemies.find((e) => !e.dead)?.pos ?? this.havenWorld.coreConsolePos
            : this.havenWorld.portalPos;
      compassLabel =
        this.missionPhase === 'prologue_training'
          ? 'CORE CONSOLE'
          : this.missionPhase === 'prologue_breach'
            ? 'BREACH STALKER'
            : this.missionPhase === 'prologue_evidence'
              ? 'IMPACT GATEWAY'
              : 'MULTIVERSE HUB';
    } else if (this.activeWorld === 'multiverse_hub') {
      this.multiverseHub.update(dt, this.elapsed);
      this.sound.setCombatIntensity(0);
      this.sound.updateSpatialAmbience(
        this.player.pos.x,
        this.player.pos.z,
        this.player.camYaw,
        this.multiverseHub.spatialSources
      );

      // Inspect any nearby Dimensional Gateway (8 Worlds, Realm Zero Spire, or Return Bridge to Last Haven)
      for (const gw of this.multiverseHub.gateways) {
        const d = this.player.pos.distanceTo(gw.pos);
        if (d < 8.4) {
          const isPlayable =
            gw.worldId !== 'haven' && gw.worldId !== 'multiverse_hub' && gw.worldId !== 'realm_zero';
          const cleared = isPlayable && this.save.completedWorlds.includes(gw.worldId as PlayableDimensionId);
          showGatewayInspection = true;
          this.hud.setGatewayInspection({
            kicker:
              gw.worldId === 'haven'
                ? 'SANCTUARY RETURN BRIDGE'
                : gw.worldId === 'realm_zero'
                  ? 'ARCHITECT SANDBOX SPIRE'
                  : `DIMENSIONAL GATEWAY // ${gw.subtitle.toUpperCase()}`,
            title: gw.name,
            catastrophe: gw.catastrophe.toUpperCase(),
            statusLabel:
              gw.worldId === 'haven'
                ? 'SANCTUARY ONLINE'
                : gw.worldId === 'realm_zero'
                  ? 'CREATOR MODE'
                  : cleared
                    ? 'STABILIZED'
                    : 'FRACTURE ACTIVE',
            cleared: cleared || gw.worldId === 'haven',
            description: gw.description,
            bossName: gw.bossName,
            accent: gw.accent,
            cta: '[E] INITIATE DIMENSIONAL TRANSIT',
          });
          interactText = `[E] TRANSIT TO ${gw.name}`;
          this.currentInteractAction = () => this.initiatePortalTransit(gw.worldId, gw.pos);
          if (d < 1.75 && this.portalTransitTimer <= 0) {
            this.initiatePortalTransit(gw.worldId, gw.pos);
          }
          break;
        }
      }

      const singGw = this.multiverseHub.gateways.find((g) => g.worldId === 'singularity');
      compassTargetPos = singGw ? singGw.pos : new THREE.Vector3(0, 0, -40);
      compassLabel = 'SINGULARITY APEX';
    } else if (this.activeWorld === 'realm_zero' && this.realmZeroWorld) {
      const rz = this.realmZeroWorld;
      rz.update(dt, this.elapsed);
      this.sound.setCombatIntensity(this.rzPlayMode ? 0.65 : 0.05);

      if (!this.rzPlayMode) {
        rz.setPreviewCursor(true, this.getRealmZeroCursorPos(), this.rzSelectedPiece, this.rzRotY);
      } else {
        rz.setPreviewCursor(false, this.player.pos, this.rzSelectedPiece, 0);
      }

      if (rz.storyNpcPos && !this.hud.isDialogueOpen() && this.player.pos.distanceTo(rz.storyNpcPos) < 4.2) {
        interactText = `[E] TALK TO ${rz.storyNpcLabel}`;
        this.currentInteractAction = () => {
          this.releasePointerLock();
          const lines = (this.rzBlueprint.story?.npcDialogue ?? ['Welcome to my Realm Zero world!']).map((text) => ({
            speaker: rz.storyNpcLabel,
            text,
          }));
          this.hud.openCustomDialogue(this.rzBlueprint.story?.title ?? this.rzBlueprint.name, lines, 'CLOSE');
        };
      }

      for (const jp of rz.jumpPads) {
        if (Math.hypot(this.player.pos.x - jp.pos.x, this.player.pos.z - jp.pos.z) < jp.radius && this.player.pos.y < jp.pos.y + 1.5) {
          this.player.vel.y = jp.boostY;
          this.player.grounded = false;
          this.sound.playJump();
          this.vfx.emitBurst(jp.pos, 0x2de2ff, 12);
        }
      }
      for (const pad of rz.purifiers) {
        if (this.player.hp > 0 && this.player.pos.distanceTo(pad) < 3.0) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
        }
      }

      if (this.rzPlayMode) {
        for (const hz of rz.hazards) {
          if (Math.hypot(this.player.pos.x - hz.pos.x, this.player.pos.z - hz.pos.z) < hz.radius && this.player.pos.y < hz.pos.y + 1.2) {
            this.handleIncomingPlayerDamage(14 * dt, 18 * dt, false);
          }
        }
        for (const r of rz.relays) {
          if (!r.stabilized && this.player.pos.distanceTo(r.pos) < 5.0) {
            r.progress = Math.min(1, r.progress + dt * 0.35);
            relayProgress = r.progress;
            if (r.progress >= 1) {
              r.stabilized = true;
              this.awardXpAndScore(100, 300, 20, 10);
              this.sound.playRelayStabilized();
              rz.spawnShockwave(r.pos, 0x32f59b, 12);
            }
          }
        }
        this.enemies.update(dt, this.player.pos, this.camera.position, this.abilities.getTimeSlowPos(), rz.obstacles, rz.arenaHalfSize, {
          onPlayerHit: (dmg, inf, heavy, ox) => this.handleIncomingPlayerDamage(dmg, inf, heavy, ox),
          onBossSlam: (pos, rad, col) => rz.spawnShockwave(pos, col ?? 0xff2e5b, rad),
          onBossPhase2: () => {},
          onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
          onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
        });
      }

      compassTargetPos = rz.relays[0]?.pos ?? new THREE.Vector3(0, 0, -12);
      compassLabel = this.rzPlayMode ? 'CUSTOM RELAY' : 'BUILD GRID';
    } else if (this.dimensionWorld) {
      const dw = this.dimensionWorld;
      const atmo = dw.atmosphere;
      const isAuthority = !this.multiplayer.isConnected() || this.multiplayer.isHost();

      dw.update(dt, this.elapsed, this.abilities.getTimeSlowPos(), (pos, radius) => {
        this.sound.playMeteorImpact();
        this.vfx.emitBurst(pos, atmo.accentHex, 20, 11);
        const pDist = Math.hypot(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
        if (pDist < 26) {
          this.camShake = Math.max(this.camShake, (1 - pDist / 26) * 0.65);
        }
        if (pDist < radius && this.player.pos.y < 3.5) {
          this.handleIncomingPlayerDamage(24, 6, true);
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
        if (isAuthority) {
          for (const e of this.enemies.enemies) {
            if (!e.dead && e.pos.distanceTo(pos) < radius * 1.15) {
              const res = this.enemies.damageEnemy(e, 38, undefined, 0, 24);
              if (res.killed) this.handleEnemyKilled(e.kind, e.pos);
            }
          }
        }
      });

      // Mid-mission Dynamic Fracture Events!
      if (isAuthority && (this.missionPhase === 'chapter_explore' || this.missionPhase === 'impact_boss')) {
        this.fractureEventTimer -= dt;
        if (this.fractureEventTimer <= 0) {
          this.fractureEventTimer = 38 + Math.random() * 16;
          const evType = dw.worldId === 'voidfall' || Math.random() < 0.45 ? 'gravity_reversal' : 'rift_surge';
          const dur = evType === 'gravity_reversal' ? 6.0 : 4.0;
          this.triggerLocalFractureEventVisual(evType, dur);
          if (this.multiplayer.isConnected()) {
            this.multiplayer.broadcastFractureEvent(evType, dur);
          }
        }
      }

      // World Collapse Escape Countdown!
      if (this.missionPhase === 'world_collapse') {
        this.collapseTimer = Math.max(0, this.collapseTimer - dt);
        this.hud.setEventBanner(`WORLD COLLAPSING — REACH EXTRACTION PORTAL: ${this.collapseTimer.toFixed(1)}s`);
        this.camShake = Math.max(this.camShake, 0.08);
        this.meteorTimer -= dt;
        if (this.meteorTimer <= 0) {
          this.meteorTimer = 2.0;
          this.sound.playMeteorWhistle();
          const tx = THREE.MathUtils.clamp(this.player.pos.x + (Math.random() - 0.5) * 16, -54, 54);
          const tz = THREE.MathUtils.clamp(this.player.pos.z + (Math.random() - 0.5) * 16, -54, 54);
          dw.spawnMeteor(new THREE.Vector3(tx, 0, tz), 5.5);
        }
        if (this.player.pos.distanceTo(dw.extractionPos) < 4.5) {
          this.sound.playVictory();
          this.unlockAchievement('collapse_escape');
          this.awardXpAndScore(250, 600, 45, 25);
          void this.persistSave();
          this.openVictoryScreen();
          return;
        }
        if (this.collapseTimer <= 0) {
          this.hud.setEventBanner(null);
          this.sound.playStinger('defeat');
          this.screen = 'gameover';
          this.releasePointerLock();
          this.enableTouchControls(false);
          this.hud.openEndModal(false, this.activeWorld, Math.floor(this.score), 3, 3);
          this.syncWindowState();
          return;
        }
      } else if (this.gravityOverrideTimer > 0) {
        this.hud.setEventBanner(`GRAVITY REVERSAL ACTIVE — ${this.gravityOverrideTimer.toFixed(1)}s`);
      } else {
        this.hud.setEventBanner(null);
      }

      // Chapter Gateway Ready — Step into the activated Next-Dimension Gateway!
      const plan = CHAPTER_PLANS[dw.worldId];
      if (this.missionPhase === 'chapter_gateway' && dw.extractionActive) {
        const dGw = this.player.pos.distanceTo(dw.extractionPos);
        if (dGw < 8.5) {
          showGatewayInspection = true;
          const nextDim = plan.nextWorldId;
          this.hud.setGatewayInspection({
            kicker: `CHAPTER ${plan.chapterNumber} COMPLETE // DIMENSIONAL GATEWAY`,
            title: plan.nextDimensionName,
            catastrophe: nextDim ? CHAPTER_PLANS[nextDim].missionTitle.toUpperCase() : 'SANCTUARY',
            statusLabel: 'GATEWAY ACTIVE',
            cleared: false,
            description: nextDim
              ? CHAPTER_PLANS[nextDim].storyContext
              : 'Return to Last Haven to celebrate the restored world.',
            accent: plan.nextDimensionAccent,
            cta: '[E] OR STEP THROUGH TO ADVANCE CAMPAIGN',
          });
          interactText = `[E] ENTER GATEWAY → ${plan.nextDimensionName}`;
          const transitDest: WorldId = nextDim ?? 'haven';
          const triggerChapterTransit = () => {
            this.player.triggerInteractAnimation();
            if (this.multiplayer.isConnected() && this.multiplayer.isHost()) {
              this.multiplayer.changeWorld(transitDest);
            }
            this.initiatePortalTransit(transitDest, dw.extractionPos);
          };
          this.currentInteractAction = triggerChapterTransit;
          if (dGw < 2.25 && this.portalTransitTimer <= 0) {
            triggerChapterTransit();
          }
        }
      }

      // Priority Execution Finisher Prompt on nearby Staggered Enemy!
      const execTarget = this.enemies.getExecutableEnemy(this.player.pos);
      if (execTarget && !interactText) {
        interactText = `[E] EXECUTE FINISHER — ${execTarget.kind.toUpperCase()}`;
        this.currentInteractAction = () => this.performExecutionFinisher(execTarget);
      }

      // Tick Open-World Region LOD Streaming, Night Lanterns & Living Settlement NPC Daily Routines!
      dw.updateStreamingAndLife(dt, this.elapsed, this.player.pos, dayNight.nightFactor);

      // Discover Open-World Regions on exploration & check Ziplines / Settlement NPCs / Story Sites / Random Encounters!
      // Settlement NPCs and story consoles often stand within a few metres of each other (e.g. Old Harbor's
      // Mayor patrols right beside the power switchgear). Collect every in-range candidate and let the
      // NEAREST one own the [E] prompt, instead of letting whichever is declared first always win.
      const regionInteractCandidates: Array<{ dist: number; text: string; action: () => void }> = [];
      for (const reg of dw.regions) {
        const dReg = Math.hypot(this.player.pos.x - reg.pos.x, this.player.pos.z - reg.pos.z);
        if (dReg < reg.def.radius && !this.save.discoveredRegions.includes(reg.def.id)) {
          this.save.discoveredRegions.push(reg.def.id);
          this.awardXpAndScore(120, 260, 25, 15);
          this.sound.playStinger('objective');
          this.hud.showAlert(`DISCOVERED REGION: ${reg.def.name.toUpperCase()} (FAST TRAVEL UNLOCKED — PRESS [M])`, 3.8);
          void this.persistSave();
        }
        // Living Settlement / Faction NPC Conversation
        if (reg.npcPos && reg.def.npcName && reg.def.npcDialogue && !interactText && !this.hud.isDialogueOpen()) {
          const npcDist = this.player.pos.distanceTo(reg.npcPos);
          if (npcDist < 4.4) {
            regionInteractCandidates.push({
              dist: npcDist,
              text: `[E] TALK TO ${reg.def.npcName} (${reg.def.npcRole ?? 'SETTLEMENT'})`,
              action: () => {
                this.player.triggerInteractAnimation();
                this.releasePointerLock();
                this.hud.openCustomDialogue(reg.def.name.toUpperCase(), reg.def.npcDialogue!, 'CONTINUE', () => {
                  this.addFactionReputation(reg.def.npcFactionId, 15);
                  const qRes = tryAdvanceOpenWorldQuests(
                    dw.worldId,
                    reg.def.id,
                    'talk_region_npc',
                    this.save.completedQuests,
                    this.save.questStepProgress
                  );
                  // Doing story work anywhere in the dimension moves the chapter out of the
                  // arrival beat even if the field contact was never met first.
                  if (this.missionPhase === 'chapter_arrival' && qRes.progressedQuests.length > 0) {
                    this.missionPhase = 'chapter_explore';
                    dw.setStoryBeaconInspected(true);
                  }
                  for (const pq of qRes.progressedQuests) {
                    if (pq.completed) {
                      this.awardXpAndScore(pq.quest.rewardXp, 500, pq.quest.rewardShards, pq.quest.rewardScrap);
                      this.addFactionReputation(pq.quest.factionId, pq.quest.factionRepGain ?? 25);
                      this.sound.playStinger('objective');
                      this.hud.showAlert(`QUEST COMPLETE: ${pq.quest.title.toUpperCase()}!`, 3.6);
                    } else {
                      this.hud.showAlert(`QUEST UPDATED: ${pq.quest.title.toUpperCase()}`, 2.8);
                    }
                  }
                  void this.persistSave();
                });
              },
            });
          }
        }
        // Regional Story / Sabotage / Vault / Puzzle Site Interaction
        if (reg.sitePos && !reg.siteActivated && reg.def.siteActionLabel && !interactText) {
          const siteDist = this.player.pos.distanceTo(reg.sitePos);
          if (siteDist < 4.2) {
            regionInteractCandidates.push({
              dist: siteDist,
              text: reg.def.siteActionLabel,
              action: () => {
                this.player.triggerInteractAnimation();
                dw.setRegionSiteActivated(reg.def.id, true);
                this.sound.playRelayStabilized();
                this.vfx.emitBurst(reg.sitePos!, new THREE.Color(reg.def.accent).getHex(), 20);
                this.awardXpAndScore(140, 320, 30, 25);
                this.addFactionReputation(reg.def.npcFactionId, 20);
                if (reg.def.id === 'singularity_allied_staging') {
                  this.player.hp = this.player.maxHp;
                  this.player.energy = 100;
                }
                const qRes = tryAdvanceOpenWorldQuests(
                  dw.worldId,
                  reg.def.id,
                  'activate_site',
                  this.save.completedQuests,
                  this.save.questStepProgress
                );
                if (this.missionPhase === 'chapter_arrival' && qRes.progressedQuests.length > 0) {
                  this.missionPhase = 'chapter_explore';
                  dw.setStoryBeaconInspected(true);
                }
                if (qRes.progressedQuests.length > 0) {
                  for (const pq of qRes.progressedQuests) {
                    if (pq.completed) {
                      this.awardXpAndScore(pq.quest.rewardXp, 600, pq.quest.rewardShards, pq.quest.rewardScrap);
                      this.addFactionReputation(pq.quest.factionId, pq.quest.factionRepGain ?? 30);
                      this.sound.playStinger('objective');
                      this.hud.showAlert(`STORYLINE COMPLETE: ${pq.quest.title.toUpperCase()} (+${pq.quest.rewardShards} SHARDS)`, 4.0);
                    } else {
                      this.hud.showAlert(`OBJECTIVE COMPLETE: ${pq.stepTitle}`, 3.2);
                    }
                  }
                } else {
                  this.hud.showAlert(`${reg.def.siteTitle?.toUpperCase() ?? 'SITE'} COMPLETED (+30 SHARDS, +25 SCRAP)`, 3.2);
                }
                void this.persistSave();
              },
            });
          }
        }
      }
      if (!interactText && regionInteractCandidates.length > 0) {
        regionInteractCandidates.sort((a, b) => a.dist - b.dist);
        interactText = regionInteractCandidates[0].text;
        this.currentInteractAction = regionInteractCandidates[0].action;
      }

      // Dynamic Random World Encounter Resolution [E]
      const activeEnc = this.worldSim.activeEncounter;
      if (activeEnc && !activeEnc.resolved && !interactText && this.player.pos.distanceTo(activeEnc.pos) < 5.0) {
        interactText = `[E] RESOLVE EVENT: ${activeEnc.title}`;
        this.currentInteractAction = () => {
          this.player.triggerInteractAnimation();
          activeEnc.resolved = true;
          dw.setEncounterMarker(null);
          this.sound.playStinger('objective');
          this.vfx.emitBurst(activeEnc.pos, 0x32f59b, 22);
          this.awardXpAndScore(150, 350, activeEnc.rewardShards, activeEnc.rewardScrap);
          const worldFacs = WORLD_FACTIONS[dw.worldId];
          if (worldFacs?.[0]) this.addFactionReputation(worldFacs[0].id, 15);
          this.hud.showAlert(
            `EVENT RESOLVED: ${activeEnc.title} (+${activeEnc.rewardShards} SHARDS, +${activeEnc.rewardScrap} SCRAP)`,
            3.6
          );
          void this.persistSave();
        };
      }

      // Physical Zipline Traversal [E]
      if (!interactText && !this.player.ziplining) {
        for (const zip of dw.ziplines) {
          if (this.player.pos.distanceTo(zip.startPos) < 4.2) {
            interactText = `[E] RIDE ZIPLINE — ${zip.def.label}`;
            this.currentInteractAction = () => {
              this.sound.playAbility(5);
              this.player.startZipline(zip.startPos, zip.endPos);
            };
            break;
          } else if (this.player.pos.distanceTo(zip.endPos) < 4.2) {
            interactText = `[E] RIDE ZIPLINE RETURN — ${zip.def.label}`;
            this.currentInteractAction = () => {
              this.sound.playAbility(5);
              this.player.startZipline(zip.endPos, zip.startPos);
            };
            break;
          }
        }
      }

      // Optional Elden Ring-style World Boss / Dungeon Warden Altar [E]
      if (
        !dw.worldBossSummoned &&
        !this.enemies.getBoss() &&
        !interactText &&
        this.player.pos.distanceTo(dw.worldBossPos) < 5.4
      ) {
        const wb = dw.worldBossDef;
        const already = this.save.defeatedWorldBosses.includes(wb.id);
        interactText = `[E] CHALLENGE OPTIONAL BOSS: ${wb.name}${already ? ' (REMATCH)' : ' (+1 SKILL POINT)'}`;
        this.currentInteractAction = () => {
          dw.setWorldBossSummoned(true);
          this.activeOptionalBossId = wb.id;
          const diff = this.getDifficulty();
          this.enemies.spawn(wb.kind, dw.worldBossPos.clone(), {
            name: wb.name,
            bossWorldId: dw.worldId,
            tint: wb.tint,
            scale: 1.04,
            hpMultiplier: wb.hpMultiplier * diff.enemyHpMult,
          });
          dw.spawnShockwave(dw.worldBossPos, wb.tint, 18, 0.85);
          this.sound.setBossActive(true);
          this.sound.playStinger('boss_intro');
          this.bossIntroTimer = 2.6;
          this.bossIntroFocusPos.copy(dw.worldBossPos);
          this.hud.showBossIntro(wb.name, wb.epithet, 'FIELD INTEL', wb.loreNote);
        };
      }

      // Stage A Arrival: Physical Chapter Field NPC / Hologram / Villain Interaction!
      if (
        dw.fieldNpcVisible &&
        !interactText &&
        !this.hud.isDialogueOpen() &&
        this.player.pos.distanceTo(dw.fieldNpcPos) < 4.5
      ) {
        const fn = dw.fieldNpc;
        interactText = `[E] ${fn.isHologram ? 'INSPECT HOLOGRAM' : 'TALK TO'} — ${fn.name}`;
        this.currentInteractAction = () => {
          this.player.triggerInteractAnimation();
          this.releasePointerLock();
          this.hud.openCustomDialogue(fn.roleTitle, fn.lines, 'CONTINUE MISSION', () => {
            if (!dw.fieldNpcTalked) {
              dw.setFieldNpcTalked(true);
              this.sound.playStinger('objective');
              this.awardXpAndScore(100, 220, 15, 10);
              if (this.missionPhase === 'chapter_arrival') {
                this.missionPhase = 'chapter_explore';
                this.save.campaignStep = 'relays';
                void this.persistSave();
                this.hud.queueComms(plan.beaconDiscoveryComms, 5.4);
              }
            }
          });
        };
      }

      // Stage A Arrival: Story Investigation Beacon interaction
      if (!dw.storyBeaconInspected && !interactText && this.player.pos.distanceTo(dw.storyBeaconPos) < 4.2) {
        interactText = `[E] INSPECT ${plan.arrivalBeaconName}`;
        this.currentInteractAction = () => {
          this.player.triggerInteractAnimation();
          dw.setStoryBeaconInspected(true);
          this.sound.playRelayStabilized();
          this.vfx.emitBurst(dw.storyBeaconPos, 0xffb84c, 12);
          this.awardXpAndScore(100, 220, 15, 10);
          this.hud.queueComms(plan.beaconDiscoveryComms, 5.4);
          if (this.missionPhase === 'chapter_arrival') {
            this.missionPhase = 'chapter_explore';
            this.save.campaignStep = 'relays';
            void this.persistSave();
          }
        };
      }

      // Lore Terminals, Salvage Caches, & Multiplayer Cure Crate interaction
      for (const lt of dw.loreTerminals) {
        if (!interactText && this.player.pos.distanceTo(lt.pos) < 3.6) {
          interactText = `[E] DECODE DATA TERMINAL #${lt.loreIndex + 1}`;
          this.currentInteractAction = () => {
            lt.discovered = true;
            this.discoverLoreLog(dw.worldId, lt.loreIndex);
          };
          break;
        }
      }
      for (const sc of dw.salvageCaches) {
        if (!sc.collected && this.player.pos.distanceTo(sc.pos) < 2.8) {
          sc.collected = true;
          sc.mesh.visible = false;
          this.sound.playPickup();
          this.vfx.emitBurst(sc.pos, sc.isBio ? 0x32f59b : 0xffa834, 16);
          if (sc.isBio) {
            this.save.bioSamples += 2;
            this.save.biomass += 15;
            this.spawnWorldFloatingText(sc.pos, '+2 BIO-SAMPLES • +15 BIOMASS', '#32f59b', true);
          } else {
            this.save.salvageScrap += 25;
            this.save.fractureShards += 15;
            this.spawnWorldFloatingText(sc.pos, '+25 SCRAP • +15 SHARDS', '#ffa834', true);
          }
          this.advanceSideMission('salvage', 1);
          this.hud.setSaveData(this.save);
          void this.persistSave();
        }
      }
      if (dw.cureCratePos && this.player.pos.distanceTo(dw.cureCratePos) < 3.6) {
        this.multiplayer.claimCureCrate();
      }
      // Nearby Infected Survivor rescue prompt
      if (!interactText) {
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.kind === 'infected_survivor' && e.pos.distanceTo(this.player.pos) < 6.5) {
            interactText = '[U] SUPPRESS & RESCUE INFECTED SURVIVOR';
            this.currentInteractAction = () => this.triggerSuppressorOrRescue();
            break;
          }
        }
      }

      // Jump pads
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
        if (this.player.pos.y < 1.7 && this.player.phaseTimer <= 0 && this.player.dodgeTimer <= 0) {
          const cos = Math.cos(l.angle);
          const sin = Math.sin(l.angle);
          const along = this.player.pos.x * cos - this.player.pos.z * sin;
          const perp = Math.abs(this.player.pos.x * sin + this.player.pos.z * cos);
          if (Math.abs(along) < l.length && perp < 0.85) {
            this.handleIncomingPlayerDamage(18, 4, false);
          }
        }
      }

      // Sky / Artillery / Volcanic / Void hazard scheduler
      if (
        this.missionPhase !== 'world_collapse' &&
        (atmo.hazardKind === 'meteors' ||
          atmo.hazardKind === 'volcano' ||
          atmo.hazardKind === 'artillery' ||
          atmo.hazardKind === 'void_rifts')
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

      // Per-world Environmental Survival Meter (scaled by Difficulty!)
      const diff = this.getDifficulty();
      let onPad = false;
      for (const pad of dw.purifiers) {
        if (this.player.hp > 0 && this.player.pos.distanceTo(pad) < 3.2) {
          onPad = true;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 26 * diff.recoveryMult * dt);
          this.player.infection = Math.max(0, this.player.infection - 38 * dt);
          this.envMeter = Math.min(100, this.envMeter + 36 * dt);
        }
      }
      if (!onPad) {
        const ed = diff.envDrainMult * this.skillBonuses.envDrainMult;
        if (atmo.hazardKind === 'blizzard') {
          this.envMeter = Math.max(0, this.envMeter - 3.6 * ed * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 5.5 * ed * dt);
        } else if (atmo.hazardKind === 'oxygen') {
          this.envMeter = Math.max(0, this.envMeter - 3.4 * ed * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 6.0 * ed * dt);
        } else if (atmo.hazardKind === 'volcano') {
          const nearCore = this.player.pos.length() < 12;
          this.envMeter = Math.max(0, this.envMeter - (nearCore ? 8.0 : 1.6) * ed * dt);
          if (this.envMeter <= 1) this.player.hp = Math.max(0, this.player.hp - 5.5 * ed * dt);
        } else if (atmo.hazardKind === 'spores') {
          this.envMeter = Math.max(0, this.envMeter - 2.2 * ed * dt);
          if (this.player.shieldTimer <= 0 && !this.symbiote.isImmune()) {
            this.player.infection = Math.min(100, this.player.infection + 1.5 * diff.infectionRateMult * dt);
          }
        } else {
          this.envMeter = Math.min(100, this.envMeter + 8 * dt);
        }
      }

      // Fracture Relay stabilization is now a CO-OP SQUAD mechanic only. The solo story campaign
      // no longer has a relay loop: relays are inert scenery and the chapter advances through
      // story quests (talk / investigate / act) until the climax at Ground Zero unlocks.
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
        if (!this.multiplayer.isConnected()) continue;
        if (d < 5.2) {
          if (this.missionPhase === 'chapter_arrival') {
            this.missionPhase = 'chapter_explore';
            dw.setStoryBeaconInspected(true);
          }
          r.progress = Math.min(1, r.progress + dt * 0.28);
          relayProgress = r.progress;
          if (r.progress >= 1) {
            r.stabilized = true;
            stabilizedCount++;
            this.save.relaysStabilizedTotal++;
            this.unlockAchievement('first_relay');
            this.awardXpAndScore(180, 500, 35, 18);
            this.sound.playRelayStabilized();
            dw.spawnShockwave(r.pos, 0x32f59b, 14, 0.8);
            this.vfx.emitBurst(r.pos, 0x32f59b, 18);
            this.hud.showAlert(`${r.name} STABILIZED (${stabilizedCount}/${dw.relays.length})`, 2.6);
            const rComm = plan.relayComms[Math.min(2, stabilizedCount - 1)];
            if (rComm) this.hud.queueComms([rComm], 5.2);
            this.multiplayer.broadcastObjectiveProgress(stabilizedCount, 0, 1);
            void this.persistSave();
            if (isAuthority && stabilizedCount < dw.relays.length) {
              const roster = this.getWorldEnemyRoster(dw.worldId);
              const variant = getVariantForWorld(dw.worldId);
              const rx1 = r.pos.x + 8;
              const rz1 = r.pos.z + 6;
              const rx2 = r.pos.x - 8;
              const rz2 = r.pos.z + 6;
              this.enemies.spawn(roster[0], new THREE.Vector3(rx1, dw.getGroundY(rx1, rz1), rz1), {
                variant,
                hpMultiplier: diff.enemyHpMult,
              });
              this.enemies.spawn(roster[1], new THREE.Vector3(rx2, dw.getGroundY(rx2, rz2), rz2), {
                variant,
                hpMultiplier: diff.enemyHpMult,
              });
            }
          }
        }
      }

      // Dimension-Unique Regional Campaign Climax Gate (replaces repetitive 3-relay formula!)
      // In solo campaign: requires completing the dimension's Main Regional Arc + at least 1 Faction/Exploration Quest (or Optional Boss),
      // then approaching Ground Zero! (Multiplayer co-op still allows rapid relay climax for fast squad sessions.)
      const climaxReady = this.multiplayer.isConnected()
        ? stabilizedCount >= dw.relays.length
        : this.isDimensionCampaignClimaxReady(dw.worldId);
      if (
        (this.missionPhase === 'chapter_explore' || this.missionPhase === 'chapter_arrival') &&
        climaxReady &&
        !this.enemies.getBoss()
      ) {
        const distCenter = Math.hypot(this.player.pos.x, this.player.pos.z);
        if (this.multiplayer.isConnected() || distCenter < 26) {
          this.save.campaignStep = 'boss';
          void this.persistSave();
          this.triggerBossEncounter();
        }
      }

      // Reinforcements — co-op squads only. Solo chapters rely on the story encounters
      // already spawned in the world instead of an endless reinforcement loop.
      if (isAuthority && this.multiplayer.isConnected() && this.missionPhase === 'chapter_explore') {
        this.waveSpawnTimer -= dt;
        const maxEnemies =
          this.multiplayer.isConnected() && this.multiplayer.getGameMode() === 'survival_coop' ? 8 : 5;
        if (this.waveSpawnTimer <= 0 && this.enemies.getAliveCount() < maxEnemies) {
          this.waveSpawnTimer = 10.5;
          const a = Math.random() * Math.PI * 2;
          const spx = THREE.MathUtils.clamp(this.player.pos.x + Math.cos(a) * 24, -55, 55);
          const spz = THREE.MathUtils.clamp(this.player.pos.z + Math.sin(a) * 24, -55, 55);
          const sp = new THREE.Vector3(spx, dw.getGroundY(spx, spz), spz);
          const roster = this.getWorldEnemyRoster(dw.worldId);
          this.enemies.spawn(roster[Math.floor(Math.random() * roster.length)], sp, {
            variant: getVariantForWorld(dw.worldId),
            hpMultiplier: diff.enemyHpMult,
          });
        }
      }

      // Update Enemies (Host simulates & broadcasts; Clients interpolate host snapshots!)
      if (isAuthority) {
        this.enemies.update(
          dt,
          this.player.pos,
          this.camera.position,
          this.abilities.getTimeSlowPos(),
          dw.obstacles,
          dw.arenaHalfSize,
          {
            onPlayerHit: (dmg, inf, heavy, ox) => this.handleIncomingPlayerDamage(dmg, inf, heavy, ox),
            onBossSlam: (pos, radius, col) => {
              dw.spawnShockwave(pos, col ?? atmo.bossTint, radius, 0.6);
              this.vfx.emitBurst(pos, col ?? atmo.bossTint, 18);
              this.sound.playMeteorImpact();
              this.camShake = Math.max(this.camShake, 0.45);
            },
            onBossPhase2: (bossPos, label) => {
              this.hud.showAlert(label ?? `${atmo.bossName} ENRAGED — PHASE 2 ENGAGED!`, 3.6);
              this.sound.playSymbioteRoar(true);
              const roster = this.getWorldEnemyRoster(dw.worldId);
              const variant = getVariantForWorld(dw.worldId);
              const bx1 = bossPos.x + 7;
              const bz1 = bossPos.z + 5;
              const bx2 = bossPos.x - 7;
              const bz2 = bossPos.z + 5;
              this.enemies.spawn(roster[0], new THREE.Vector3(bx1, dw.getGroundY(bx1, bz1), bz1), {
                variant,
                hpMultiplier: diff.enemyHpMult,
              });
              this.enemies.spawn(roster[1], new THREE.Vector3(bx2, dw.getGroundY(bx2, bz2), bz2), {
                variant,
                hpMultiplier: diff.enemyHpMult,
              });
            },
            onEnemyRoar: (isBoss) => this.sound.playSymbioteRoar(isBoss),
            onBossSignature: (ev) => this.handleBossSignatureAttack(ev),
            onEnemyKilled: (kind, pos) => this.handleEnemyKilled(kind, pos),
          },
          dw.getGroundY,
          {
            damageMult: diff.enemyDamageMult,
            aggression: diff.enemyAggression,
            maxAttackers: diff.maxSimultaneousAttackers,
            telegraphMult: diff.telegraphMult,
          }
        );
        if (this.multiplayer.isConnected()) {
          this.multiplayer.broadcastEnemySnapshots(this.enemies.exportSnapshots());
        }
      } else if (this.latestRemoteEnemies) {
        this.enemies.applyNetworkSnapshots(this.latestRemoteEnemies, dt, this.camera.position, dw.worldId);
      }

      // Drive Adaptive Combat Music intensity dynamically!
      const boss = this.enemies.getBoss();
      let combatIntensity = boss || this.missionPhase === 'world_collapse' ? 1.0 : 0.15;
      if (!boss) {
        let nearestD = 999;
        for (const e of this.enemies.enemies) {
          if (!e.dead && e.kind !== 'infected_survivor') {
            nearestD = Math.min(nearestD, e.pos.distanceTo(this.player.pos));
          }
        }
        if (nearestD < 14) combatIntensity = 0.85;
        else if (nearestD < 26) combatIntensity = 0.5;
      }
      this.sound.setCombatIntensity(combatIntensity);

      if (this.missionPhase === 'chapter_gateway' || this.missionPhase === 'world_collapse') {
        compassTargetPos = dw.extractionPos;
        compassLabel = 'NEXT GATEWAY';
      } else if (this.missionPhase === 'chapter_arrival' && dw.fieldNpcVisible && !dw.fieldNpcTalked) {
        compassTargetPos = dw.fieldNpcPos;
        compassLabel = dw.fieldNpc.name;
      } else if (this.missionPhase === 'chapter_arrival' && !dw.storyBeaconInspected) {
        compassTargetPos = dw.storyBeaconPos;
        compassLabel = 'SIGNAL BEACON';
      } else if (boss) {
        compassTargetPos = boss.pos;
        compassLabel = 'BOSS';
      } else if (!this.multiplayer.isConnected()) {
        const storyTarget = this.getActiveStoryCompassTarget(dw);
        if (storyTarget) {
          compassTargetPos = storyTarget.pos;
          compassLabel = storyTarget.label;
        }
      } else if (nearestUnstable) {
        compassTargetPos = nearestUnstable.pos;
        compassLabel = 'RELAY';
      }

      // Natural single-step contextual guidance during Chapter 1 (retires once performed!)
      if (dw.worldId === 'impact' && !this.multiplayer.isConnected()) {
        const seen = this.save.seenGuidedTips;
        if (!seen.includes('move')) {
          this.hud.setGuidedTip('GUIDE: Use [WASD] to move & move Mouse to look around');
        } else if (this.missionPhase === 'chapter_arrival') {
          this.hud.setGuidedTip('GUIDE: Walk to the Amber Beacon ahead and press [E] to investigate');
        } else if (!seen.includes('attack')) {
          this.hud.setGuidedTip('GUIDE: Press [LMB / J] for Light Melee Combos • [RMB / K] for Rift Carbine');
        } else if (!seen.includes('heavy')) {
          this.hud.setGuidedTip('GUIDE: Hold [Shift+LMB] or press [L] for a Heavy Attack that shatters enemy guard');
        } else if (!seen.includes('dodge')) {
          this.hud.setGuidedTip('GUIDE: Press [V] to Dodge incoming attacks or hold [X] to Block & Perfect Parry');
        } else if (!seen.includes('ability')) {
          this.hud.setGuidedTip('GUIDE: Press [1] Gravity Shift or [3] Energy Pulse to unleash Fracture abilities');
        } else {
          this.hud.setGuidedTip(null);
        }
      } else {
        this.hud.setGuidedTip(null);
      }
    }

    // Universal player death — applies in EVERY world (Haven, Hub, Realm Zero and dimensions).
    // Once HP reaches zero the Vanguard falls: there is no 1-HP floor keeping him alive.
    // Co-op with living squadmates gets a 16s downed window for a revive; solo play dies normally.
    if (this.screen === 'playing' && this.player.hp <= 0) {
      const hasCoopTeammates =
        this.multiplayer.isConnected() &&
        this.multiplayer.getRemotePlayers().length > 0 &&
        this.multiplayer.getGameMode() !== 'fracture_arena';
      if (hasCoopTeammates && !this.player.downed) {
        this.player.downed = true;
        this.player.downedTimer = 0;
        this.player.hp = 0;
        this.hud.showAlert('YOU ARE DOWNED! WAIT FOR A SQUADMATE TO REVIVE YOU [U]!', 5.0);
      } else if (this.player.downed ? this.player.downedTimer >= 16 : this.player.deathAnimTimer <= 0.02) {
        this.finishPlayerDefeat();
        return;
      }
    }

    if (!showGatewayInspection) {
      this.hud.setGatewayInspection(null);
    }

    // Technique E: Texel-snapped Soft Directional Shadow alignment (eliminates shadow swimming while moving!)
    const shadowTexel = (46 * 2) / Math.max(512, this.sunLight.shadow.mapSize.x);
    const snapX = Math.round(this.player.pos.x / shadowTexel) * shadowTexel;
    const snapZ = Math.round(this.player.pos.z / shadowTexel) * shadowTexel;
    this.sunLight.target.position.set(snapX, this.player.pos.y, snapZ);
    this.sunLight.position.set(
      snapX + this.currentSunDir.x * 74,
      this.player.pos.y + Math.max(38, this.currentSunDir.y * 78),
      snapZ + this.currentSunDir.z * 74
    );
    this.sunLight.target.updateMatrixWorld();

    this.updateCamera(dt, obstacles, boxObstacles, getGroundY);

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
    const activeRegionLabel =
      this.activeWorld === 'haven'
        ? this.havenWorld.getDistrictName(this.player.pos.x, this.player.pos.y, this.player.pos.z)
        : this.dimensionWorld
          ? this.dimensionWorld.regions.find(
              (r) => Math.hypot(this.player.pos.x - r.pos.x, this.player.pos.z - r.pos.z) < r.def.radius
            )?.def.name
          : undefined;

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
      weaponHeat: this.player.weaponHeat,
      weaponOverheated: this.player.weaponOverheated,
      symCooldowns: this.symbiote.cooldowns,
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
      mpMatch: this.latestMatchState,
      districtLabel: activeRegionLabel,
      timeWeatherLabel: `${dayNight.timeLabel} ${dayNight.phaseName} • ${this.worldSim.weather.toUpperCase()}`,
    });

    this.multiplayer.broadcastPlayerState(
      { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
      this.player.facingYaw,
      this.player.hp,
      this.player.infection,
      this.activeWorld,
      {
        shieldActive: this.player.shieldTimer > 0 && this.player.shieldHp > 0,
        downed: this.player.downed,
        dodging: this.player.dodgeTimer > 0,
        blocking: this.player.blocking,
      }
    );

    this.syncWindowState();
  }

  private handleBossSignatureAttack(ev: {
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
  }): void {
    if (!this.dimensionWorld) return;
    this.sound.playSymbioteRoar(true);

    if (ev.type === 'ice_spikes') {
      this.vfx.emitSpikeRing(ev.pos, 11.5, 0x7cd8ff, 16, 3.8, 1.1);
      this.dimensionWorld.spawnShockwave(ev.pos, 0x7cd8ff, 14, 0.7);
      const d = this.player.pos.distanceTo(ev.pos);
      if (d > 8.5 && d < 14 && this.player.pos.y < 1.8) {
        this.handleIncomingPlayerDamage(22, 8, true);
      }
      this.hud.showAlert('CRYO-LEVIATHAN: ICE SPIKE RING — JUMP OR PHASE DASH!', 2.4);
    } else if (ev.type === 'lava_pillars') {
      for (let i = 0; i < 3; i++) {
        const p = ev.targetPos.clone().add(new THREE.Vector3((i - 1) * 5.2, 0, (Math.random() - 0.5) * 4));
        this.vfx.emitPillar(p, 2.2, 12, 0xff4824, 1.0);
        this.dimensionWorld.spawnShockwave(p, 0xff4824, 5.2, 0.55);
        if (this.player.pos.distanceTo(p) < 3.4) {
          this.handleIncomingPlayerDamage(20, 4, true);
        }
      }
      this.hud.showAlert('PYROCLAST TITAN: MAGMA PILLAR ERUPTION!', 2.2);
    } else if (ev.type === 'whirlpool') {
      const pull = ev.pos.clone().sub(this.player.pos).setY(0).normalize();
      this.player.vel.addScaledVector(pull, 18);
      this.dimensionWorld.spawnShockwave(ev.pos, 0x26c6ff, 18, 0.8);
      this.hud.showAlert('TRENCH KRAKEN: ABYSSAL WHIRLPOOL PULL!', 2.2);
    } else if (ev.type === 'gravity_reverse') {
      this.triggerLocalFractureEventVisual('gravity_reversal', 4.5);
    } else if (ev.type === 'brood_spawn') {
      this.vfx.emitBurst(ev.pos, 0x32f59b, 26);
      this.enemies.spawn('stalker', ev.pos.clone().add(new THREE.Vector3(6, 0, 5)), { variant: 'apex_raptor' });
      this.enemies.spawn('stalker', ev.pos.clone().add(new THREE.Vector3(-6, 0, 5)), { variant: 'apex_raptor' });
      this.hud.showAlert('HIVE MATRIARCH: BROOD SWARM HATCHED!', 2.4);
    } else if (ev.type === 'artillery' || ev.type === 'meteor_call') {
      this.sound.playMeteorWhistle();
      for (let i = 0; i < 3; i++) {
        const t = ev.targetPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14));
        this.dimensionWorld.spawnMeteor(t, 5.8);
      }
      this.hud.showAlert(ev.type === 'artillery' ? 'SIEGE WALKER: ARTILLERY BARRAGE INCOMING!' : 'BEHEMOTH CALLED ORBITAL METEORS!', 2.5);
    } else if (ev.type === 'chorus_rift') {
      this.vfx.emitSpikeRing(ev.pos, 12.5, 0xff1e6b, 18, 4.2, 1.2);
      this.triggerLocalFractureEventVisual('gravity_reversal', 3.8);
      this.hud.showAlert('THE CHORUS: REALITY CONVERGENCE WAVE!', 2.8);
    }
  }

  private updateCamera(
    dt: number,
    obstacles: Array<{ x: number; z: number; radius: number; height: number }> = [],
    boxObstacles: ObstacleBox[] = [],
    getGroundY?: (x: number, z: number) => number
  ): void {
    // Dynamic FOV response (sprint / phase dash / portal transit)
    const targetFovOff =
      this.portalTransitTimer > 0 && !this.portalTransitSwapped
        ? 11
        : this.player.phaseTimer > 0
          ? 8.5
          : this.player.isSprinting
            ? 4.2
            : 0;
    this.currentFovOffset = THREE.MathUtils.lerp(this.currentFovOffset, targetFovOff, 1 - Math.exp(-7 * dt));
    const desiredFov = THREE.MathUtils.clamp(this.save.settings.fov + this.currentFovOffset, 48, 95);
    if (Math.abs(this.camera.fov - desiredFov) > 0.04) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    // Cinematic Portal Transit Push-in!
    if (this.portalTransitTimer > 0 && !this.portalTransitSwapped) {
      const look = this.portalTransitFocus.clone();
      look.y = Math.max(look.y, 2.2);
      const approach = look.clone().lerp(this.camera.position, 0.55);
      this.camera.position.lerp(approach, Math.min(1, dt * 4.5));
      this.camera.lookAt(look);
      return;
    }

    // Dramatic Boss Intro Camera Sweep!
    if (this.bossIntroTimer > 0) {
      const ang = this.elapsed * 0.65;
      const desired = new THREE.Vector3(
        this.bossIntroFocusPos.x + Math.sin(ang) * 18,
        this.bossIntroFocusPos.y + 7.5,
        this.bossIntroFocusPos.z + Math.cos(ang) * 18
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 6));
      this.camera.lookAt(this.bossIntroFocusPos.x, this.bossIntroFocusPos.y + 3.2, this.bossIntroFocusPos.z);
      return;
    }

    // Over-the-shoulder right offset (tightens on aiming/blocking)
    const aiming = this.player.rangedRecoilTimer > 0 || this.player.blocking;
    const targetShoulder = aiming ? 0.78 : 0.42;
    this.currentShoulderX = THREE.MathUtils.lerp(this.currentShoulderX, targetShoulder, 1 - Math.exp(-9 * dt));
    const rightX = Math.cos(this.player.camYaw);
    const rightZ = -Math.sin(this.player.camYaw);

    // Subtle grounded walking headbob
    const horizSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
    const bobAmp = this.player.grounded && horizSpeed > 1.2 ? Math.min(1, horizSpeed / 9) * 0.045 : 0;
    const bobY = Math.sin(this.player.headBobPhase * 2) * bobAmp;

    const target = new THREE.Vector3(
      this.player.pos.x + rightX * this.currentShoulderX,
      this.player.pos.y + 1.78 + bobY,
      this.player.pos.z + rightZ * this.currentShoulderX
    );

    const idealDist = aiming ? 5.6 : 6.9;
    let clampedDist = idealDist;

    // 14-sample camera collision pullback against BOTH cylinder & box architectural obstacles
    if (boxObstacles.length > 0 || obstacles.length > 0) {
      const dirX = Math.sin(this.player.camYaw) * Math.cos(this.player.camPitch);
      const dirY = Math.sin(this.player.camPitch);
      const dirZ = Math.cos(this.player.camYaw) * Math.cos(this.player.camPitch);
      const samples = 14;
      for (let s = 1; s <= samples; s++) {
        const dTest = (idealDist * s) / samples;
        const px = target.x + dirX * dTest;
        const py = target.y + dirY * dTest;
        const pz = target.z + dirZ * dTest;
        let hit = false;
        for (const box of boxObstacles) {
          if (
            px >= box.minX - 0.48 &&
            px <= box.maxX + 0.48 &&
            pz >= box.minZ - 0.48 &&
            pz <= box.maxZ + 0.48 &&
            py >= (box.minY ?? -10) - 0.3 &&
            py <= box.maxY + 0.3
          ) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const obs of obstacles) {
            if (py > obs.height + 0.35) continue;
            const dSq = (px - obs.x) * (px - obs.x) + (pz - obs.z) * (pz - obs.z);
            const r = obs.radius + 0.48;
            if (dSq < r * r) {
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          clampedDist = Math.max(1.9, dTest - 0.55);
          break;
        }
      }
    }

    this.currentCamDist = THREE.MathUtils.lerp(
      this.currentCamDist,
      clampedDist,
      1 - Math.exp(-(clampedDist < this.currentCamDist ? 22 : 8) * dt)
    );

    const horiz = Math.cos(this.player.camPitch) * this.currentCamDist;
    const vert = Math.sin(this.player.camPitch) * this.currentCamDist;

    const camX = target.x + Math.sin(this.player.camYaw) * horiz;
    const camZ = target.z + Math.cos(this.player.camYaw) * horiz;
    const camGround = getGroundY ? getGroundY(camX, camZ) : 0;
    let camY = Math.max(camGround + 0.55, target.y + vert);

    // Keep camera smoothly below ceiling inside Last Haven's Sub-Level Generator Vault
    if (this.activeWorld === 'haven' && this.player.pos.y < -1.5 && this.player.pos.x > 42) {
      camY = Math.min(camY, -0.75);
    }

    const desiredPos = new THREE.Vector3(camX, camY, camZ);

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.9);
      const shakeScale = this.save.settings.screenShakeScale ?? 0.85;
      desiredPos.x += (Math.random() - 0.5) * this.camShake * 1.1 * shakeScale;
      desiredPos.y += (Math.random() - 0.5) * this.camShake * 0.9 * shakeScale;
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
        camYaw: Math.round(this.player.camYaw * 100) / 100,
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
        player: { x: 0, y: 0, z: 22, yaw: Math.PI, camYaw: Math.PI },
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
          if (this.missionPhase === 'prologue_training') {
            const cx = this.havenWorld.coreConsolePos.x;
            const cz = this.havenWorld.coreConsolePos.z + 2.2;
            this.player.pos.set(cx, 0, cz);
          } else {
            this.player.pos.set(0, 0, -43);
          }
          this.player.syncTransform();
        } else if (this.activeWorld === 'multiverse_hub') {
          this.player.pos.set(0, 0, -34);
          this.player.syncTransform();
        } else if (this.dimensionWorld) {
          if (this.missionPhase === 'chapter_gateway' || this.missionPhase === 'world_collapse') {
            const ex = this.dimensionWorld.extractionPos.x;
            const ez = this.dimensionWorld.extractionPos.z + 2;
            this.player.pos.set(ex, this.dimensionWorld.getGroundY(ex, ez), ez);
            this.player.syncTransform();
          } else if (
            this.missionPhase === 'chapter_arrival' &&
            this.dimensionWorld.fieldNpcVisible &&
            !this.dimensionWorld.fieldNpcTalked
          ) {
            const fx = this.dimensionWorld.fieldNpcPos.x;
            const fz = this.dimensionWorld.fieldNpcPos.z + 2.4;
            this.player.pos.set(fx, this.dimensionWorld.getGroundY(fx, fz), fz);
            this.player.syncTransform();
          } else if (this.missionPhase === 'chapter_arrival' && !this.dimensionWorld.storyBeaconInspected) {
            const sx = this.dimensionWorld.storyBeaconPos.x;
            const sz = this.dimensionWorld.storyBeaconPos.z + 2.5;
            this.player.pos.set(sx, this.dimensionWorld.getGroundY(sx, sz), sz);
            this.player.syncTransform();
          } else {
            const nextRelay = this.dimensionWorld.relays.find((r) => !r.stabilized);
            if (nextRelay) {
              const rx = nextRelay.pos.x;
              const rz = nextRelay.pos.z + 3.2;
              this.player.pos.set(rx, this.dimensionWorld.getGroundY(rx, rz), rz);
              this.player.syncTransform();
            } else {
              const boss = this.enemies.getBoss();
              if (boss) {
                const bx = boss.pos.x;
                const bz = boss.pos.z + 7;
                this.player.pos.set(bx, this.dimensionWorld.getGroundY(bx, bz), bz);
                this.player.syncTransform();
              }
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
