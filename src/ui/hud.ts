import {
  ABILITIES,
  ABILITY_COMBOS,
  ACHIEVEMENTS_CATALOG,
  COMMANDER_DIALOGUE,
  DIFFICULTY_PROFILES,
  EVOLUTION_PATHS,
  MULTIPLAYER_MODES,
  STORY_CHAPTERS,
  SUIT_COLORS,
  WORLDS,
} from '../core/data.js';
import {
  escapeHtml,
  getAbilityUpgradeCost,
  resolveCampaignEnding,
} from '../core/rules.js';
import { CHAPTER_NARRATIVES } from '../core/story.js';
import {
  CHAPTER_ARRIVAL_OBJECTIVES,
  HAVEN_DIALOGUE,
  LORE_LOGS,
  SIDE_MISSIONS,
  type Revelation,
} from '../story/campaignData.js';
import {
  CAMPAIGN_SEQUENCE,
  CHAPTER_PLANS,
  getMissionBriefing,
  getNextDimension,
  type CommsMessage,
} from '../story/campaignDirector.js';
import {
  OPEN_WORLD_QUESTS,
  getActiveStepForQuest,
  getQuestsForWorld,
} from '../story/openWorldCampaign.js';
import {
  ARMOR_TIERS,
  FIGHTING_STYLES,
  HOME_THEMES,
  HOME_TROPHIES,
  OPEN_WORLD_REGIONS,
  WORLD_FACTIONS,
} from '../world/openWorldData.js';
import { OPTIONAL_WORLD_BOSSES, SKILL_TREE_NODES } from '../systems/rpgSystem.js';
import type { ActiveWorldEncounter } from '../systems/worldSimulation.js';
import {
  CRAFT_RECIPES,
  SYMBIOTE_ABILITIES,
  SYMBIOTE_MUTATIONS,
  WEAPONS_CATALOG,
  getWeaponDef,
  getWeaponUpgradeCost,
  type CraftRecipeId,
  type SymbioteAbilitySlotIndex,
} from '../systems/symbioteSystem.js';
import type {
  AbilityComboDef,
  ArmorTierId,
  DifficultyLevel,
  EvolutionPath,
  FightingStyleId,
  GameSettings,
  GraphicsQuality,
  HairStyleId,
  HomeThemeId,
  InfectionStage,
  KeyBindings,
  MissionPhase,
  MultiplayerMatchState,
  MultiplayerMode,
  PlayableDimensionId,
  PlayerCustomization,
  RealmZeroBlueprint,
  RealmZeroPieceKind,
  RealmZeroPrivacy,
  RealmZeroStoryConfig,
  RealmZeroTerrainStyle,
  RemotePlayerState,
  RoomSummary,
  SaveData,
  SkillNodeId,
  SubtitleSize,
  SuitColorId,
  SymbioteMutationId,
  WeaponId,
  WeatherStateId,
  WorldId,
} from '../types.js';

export interface HudCallbacks {
  onPlayHaven: () => void;
  onContinueCampaign: () => void;
  onStartPrologue: () => void;
  onDeployWorld: (world: WorldId) => void;
  onOpenRealmZero: (blueprint?: RealmZeroBlueprint) => void;
  onSelectPath: (path: EvolutionPath) => void;
  onUpgradeAbility: (slotIndex: number) => { ok: boolean; reason?: string };
  onUnlockOrEquipWeapon: (id: WeaponId) => { ok: boolean; reason?: string };
  onUpgradeWeapon: (id: WeaponId) => { ok: boolean; reason?: string };
  onUnlockOrEquipArmor: (id: ArmorTierId) => { ok: boolean; reason?: string };
  onUnlockSkillNode: (id: SkillNodeId) => { ok: boolean; reason?: string };
  onSwitchSaveSlot: (slot: 1 | 2 | 3) => void;
  onStartNewGameInSlot: (slot: 1 | 2 | 3) => void;
  getActiveSaveSlot: () => 1 | 2 | 3;
  onSelectFightingStyle: (id: FightingStyleId) => void;
  onSelectHomeTheme: (id: HomeThemeId) => void;
  onAdvanceWorldTime: (hours: number) => void;
  onFastTravelRegion: (worldId: PlayableDimensionId, x: number, z: number, regionName: string) => void;
  onOpenWorldMap: () => void;
  onUpdateRealmZeroStory: (story: RealmZeroStoryConfig) => void;
  getRealmZeroBlueprint: () => RealmZeroBlueprint;
  onCycleWeapon: () => void;
  onCraftItem: (id: CraftRecipeId) => { ok: boolean; reason?: string };
  onUnlockMutation: (id: SymbioteMutationId) => { ok: boolean; reason?: string };
  onUseCureOrPurge: () => void;
  onUseSuppressor: () => void;
  onUseMedInjector: () => void;
  onCastSymbioteAbility: (slotIdx: SymbioteAbilitySlotIndex) => void;
  onUpdateCustomization: (patch: Partial<PlayerCustomization>) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onExportSave: () => string;
  onImportSave: (json: string) => { ok: boolean; reason?: string };
  onToggleMute: () => boolean;
  onPause: () => void;
  onResume: () => void;
  onReturnToMenu: () => void;
  onRetryWorld: () => void;
  onCastAbility: (slot: number) => void;
  onInteractClick: () => void;
  onUiClick: () => void;
  onSelectStoryChoice: (worldId: PlayableDimensionId, choice: EvolutionPath) => void;
  onCutsceneNext: () => void;
  onCutsceneSkip: () => void;
  onFetchRooms: () => Promise<RoomSummary[]>;
  onCreateRoom: (mode: MultiplayerMode, world: WorldId) => void;
  onQuickMatch: (mode: MultiplayerMode, world: WorldId) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onSyncSquadWorld: (world: WorldId) => void;
  onSendChat: (text: string) => void;
  getMultiplayerSnapshot: () => {
    connected: boolean;
    roomCode: string | null;
    isHost: boolean;
    mode: MultiplayerMode;
    currentWorld: WorldId;
    match: MultiplayerMatchState | null;
    remotes: RemotePlayerState[];
    chat: Array<{ callsign: string; text: string }>;
  };
  onFetchCreatorWorlds: () => Promise<RealmZeroBlueprint[]>;
  onPublishCreatorWorld: (name: string) => Promise<boolean>;
  onRealmZeroSelectPiece: (kind: RealmZeroPieceKind) => void;
  onRealmZeroAction: (
    action:
      | 'place'
      | 'rotate'
      | 'height_up'
      | 'height_down'
      | 'biome'
      | 'undo'
      | 'toggle_play'
      | 'publish'
      | 'story_editor'
  ) => void;
}

export class HudManager {
  private loadingGate = document.getElementById('loading-gate')!;
  private mainMenu = document.getElementById('main-menu')!;
  private hud = document.getElementById('hud')!;
  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalContent = document.getElementById('modal-content')!;
  private dialogueBox = document.getElementById('dialogue-box')!;
  private cutsceneOverlay = document.getElementById('cutscene-overlay')!;

  private infVignette = document.getElementById('infection-vignette')!;
  private damageFlash = document.getElementById('damage-flash')!;
  private surgeVignette = document.getElementById('surge-vignette')!;

  private crosshair = document.getElementById('crosshair')!;
  private alertBanner = document.getElementById('alert-banner')!;
  private comboBanner = document.getElementById('combo-banner')!;
  private whisperBanner = document.getElementById('whisper-banner')!;
  private eventBanner = document.getElementById('event-banner')!;
  private mpMatchBanner = document.getElementById('mp-match-banner')!;
  private bossIntroCard = document.getElementById('boss-intro-card')!;
  private floatingLayer = document.getElementById('floating-fx-layer')!;
  private sideMissionBox = document.getElementById('side-mission-box')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private gatewayCard = document.getElementById('gateway-inspect-card')!;
  private relayWrap = document.getElementById('relay-progress-wrap')!;
  private relayFill = document.getElementById('relay-fill')!;
  private bossBarWrap = document.getElementById('boss-bar-wrap')!;
  private bossNameLabel = document.getElementById('boss-name-label')!;
  private bossBarFill = document.getElementById('boss-bar-fill')!;
  private bossHpText = document.getElementById('boss-hp-text')!;
  private rzToolbar = document.getElementById('rz-toolbar')!;
  private rzPlayBtn = document.getElementById('rz-play-btn')!;

  private hpFill = document.getElementById('hp-fill')!;
  private hpVal = document.getElementById('hp-val')!;
  private stamFill = document.getElementById('stam-fill')!;
  private stamVal = document.getElementById('stam-val')!;
  private energyFill = document.getElementById('energy-fill')!;
  private energyVal = document.getElementById('energy-val')!;
  private infFill = document.getElementById('inf-fill')!;
  private infVal = document.getElementById('inf-val')!;
  private infStageLabel = document.getElementById('inf-stage-label')!;
  private envBarRow = document.getElementById('env-bar-row')!;
  private envLabel = document.getElementById('env-label')!;
  private envVal = document.getElementById('env-val')!;
  private envFill = document.getElementById('env-fill')!;

  private weaponNameLabel = document.getElementById('weapon-name-label')!;
  private weaponHeatFill = document.getElementById('weapon-heat-fill')!;
  private supplyCureVal = document.getElementById('supply-cure-val')!;
  private supplySuppressVal = document.getElementById('supply-suppress-val')!;
  private supplyMedVal = document.getElementById('supply-med-val')!;
  private symbioteBar = document.getElementById('symbiote-bar')!;

  private worldLabel = document.getElementById('hud-world-label')!;
  private objTitle = document.getElementById('hud-obj-title')!;
  private objSub = document.getElementById('hud-obj-sub')!;
  private objTask = document.getElementById('hud-obj-task')!;
  private objHint = document.getElementById('hud-obj-hint')!;
  private commsBar = document.getElementById('comms-bar')!;
  private commsSpeaker = document.getElementById('comms-speaker')!;
  private commsText = document.getElementById('comms-text')!;
  private guideTipPill = document.getElementById('guide-tip-pill')!;
  private compassHeading = document.getElementById('compass-heading')!;
  private compassTarget = document.getElementById('compass-target')!;
  private timeWeatherEl = document.getElementById('hud-time-weather')!;
  private waveTag = document.getElementById('hud-wave-tag')!;
  private scoreEl = document.getElementById('hud-score')!;
  private levelEl = document.getElementById('hud-level')!;
  private shardsEl = document.getElementById('hud-shards')!;
  private scrapEl = document.getElementById('hud-scrap')!;
  private mpPill = document.getElementById('mp-pill')!;
  private muteBtn = document.getElementById('hud-btn-mute')!;

  private abilitySlots: HTMLElement[] = [];
  private abilityCdMasks: HTMLElement[] = [];
  private abilityLvlBadges: HTMLElement[] = [];
  private symSlots: HTMLElement[] = [];
  private symCdMasks: HTMLElement[] = [];

  private activeDialogueLines: Array<{ speaker: string; text: string }> = COMMANDER_DIALOGUE.map((text) => ({
    speaker: 'COMMANDER ELIAS VANCE // MISSION HQ',
    text,
  }));
  private activeDialogueNpc: 'vance' | 'lyra' | 'rook' | 'mara' | 'custom' = 'vance';
  private customDialogueOnCta: (() => void) | null = null;
  private dialogueIndex = 0;
  private subtitlesEnabled = true;
  private alertTimer = 0;
  private comboTimer = 0;
  private whisperTimer = 0;
  private commsQueue: Array<{ speaker: string; line: string; duration: number }> = [];
  private commsTimer = 0;
  private menuVisible = false;
  private lastSave!: SaveData;
  private cb: HudCallbacks;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    this.buildAbilityBar();
    this.buildSymbioteBar();
    this.bindStaticButtons();
    this.adaptCopyForPointer();
  }

  private adaptCopyForPointer(): void {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse) {
      const tip = document.getElementById('menu-controls-tip');
      if (tip) {
        tip.textContent = 'Virtual Pad Move • Drag Look • Tap Ability Slots • Tap Interact Prompt';
      }
      const hint = document.getElementById('hud-controls-hint');
      if (hint) hint.classList.add('hidden');
    }
  }

  private buildAbilityBar(): void {
    const bar = document.getElementById('abilities-bar')!;
    bar.innerHTML = '';
    this.abilitySlots = [];
    this.abilityCdMasks = [];
    this.abilityLvlBadges = [];
    for (const ab of ABILITIES) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'ability-slot';
      slot.title = `${ab.name} (${ab.energyCost} Energy): ${ab.description}`;
      slot.innerHTML = `
        <span class="ab-key">${ab.keyLabel}</span>
        <span class="ab-lvl">L1</span>
        <span class="ab-icon" style="color:${ab.color}">${ab.icon}</span>
        <span class="ab-name">${ab.shortName}</span>
        <span class="ab-cd-mask hidden"></span>
      `;
      slot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onCastAbility(ab.id);
      });
      bar.appendChild(slot);
      this.abilitySlots.push(slot);
      this.abilityCdMasks.push(slot.querySelector('.ab-cd-mask') as HTMLElement);
      this.abilityLvlBadges.push(slot.querySelector('.ab-lvl') as HTMLElement);
    }
  }

  private buildSymbioteBar(): void {
    this.symbioteBar.innerHTML = '';
    this.symSlots = [];
    this.symCdMasks = [];
    SYMBIOTE_ABILITIES.forEach((sa, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sym-slot locked';
      btn.title = `${sa.name} (Stage ${sa.requiredStage}+): ${sa.description}`;
      btn.innerHTML = `
        <span class="sym-key">${sa.keyLabel}</span>
        <span class="sym-name">${sa.shortName}</span>
        <span class="sym-cd hidden"></span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onCastSymbioteAbility(idx as SymbioteAbilitySlotIndex);
      });
      this.symbioteBar.appendChild(btn);
      this.symSlots.push(btn);
      this.symCdMasks.push(btn.querySelector('.sym-cd') as HTMLElement);
    });
  }

  private bindStaticButtons(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onContinueCampaign();
    });
    document.getElementById('btn-prologue')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onStartPrologue();
    });
    document.getElementById('btn-codex')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openCodexModal();
    });
    document.getElementById('btn-quick-impact')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onPlayHaven();
    });
    document.getElementById('btn-story')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openStoryModal();
    });
    document.getElementById('btn-worlds')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openWorldsModal();
    });
    document.getElementById('btn-multiplayer')!.addEventListener('click', () => {
      this.cb.onUiClick();
      void this.openMultiplayerModal();
    });
    document.getElementById('btn-realm-zero')!.addEventListener('click', () => {
      this.cb.onUiClick();
      void this.openRealmZeroModal();
    });
    document.getElementById('btn-character')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openCharacterModal(this.lastSave);
    });
    document.getElementById('btn-settings')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openSettingsModal(this.lastSave.settings);
    });

    document.getElementById('hud-btn-map')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onOpenWorldMap();
    });
    document.getElementById('hud-btn-worlds')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openWorldsModal();
    });
    document.getElementById('hud-btn-codex')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openCodexModal();
    });
    document.getElementById('hud-btn-forge')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openCharacterModal(this.lastSave);
    });
    document.getElementById('hud-btn-mp')!.addEventListener('click', () => {
      this.cb.onUiClick();
      void this.openMultiplayerModal();
    });
    document.getElementById('weapon-cycle-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onUiClick();
      this.cb.onCycleWeapon();
    });
    document.getElementById('supply-cure-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onUseCureOrPurge();
    });
    document.getElementById('supply-suppress-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onUseSuppressor();
    });
    document.getElementById('supply-med-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onUseMedInjector();
    });
    this.mpPill.addEventListener('click', () => {
      this.cb.onUiClick();
      void this.openMultiplayerModal();
    });
    this.muteBtn.addEventListener('click', () => {
      const muted = this.cb.onToggleMute();
      this.muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });
    document.getElementById('hud-btn-pause')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onPause();
    });

    this.interactPrompt.addEventListener('click', () => {
      this.cb.onInteractClick();
    });

    document.getElementById('dlg-next')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.advanceDialogue();
    });
    document.getElementById('dlg-deploy')!.addEventListener('click', () => {
      this.cb.onUiClick();
      const npc = this.activeDialogueNpc;
      const customCb = this.customDialogueOnCta;
      this.closeDialogue();
      if (npc === 'custom') {
        customCb?.();
      } else if (npc === 'rook') {
        this.openCharacterModal(this.lastSave);
      } else if (npc === 'lyra') {
        this.openCodexModal();
      } else if (npc === 'mara') {
        this.openStoryModal();
      } else {
        this.openWorldsModal();
      }
    });
    document.getElementById('dlg-close')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.closeDialogue();
    });

    document.getElementById('cs-next')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onCutsceneNext();
    });
    document.getElementById('cs-skip')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onCutsceneSkip();
    });

    // Realm Zero toolbar buttons
    this.rzToolbar.querySelectorAll<HTMLButtonElement>('[data-rz-piece]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onUiClick();
        const kind = btn.dataset.rzPiece as RealmZeroPieceKind;
        this.rzToolbar.querySelectorAll('[data-rz-piece]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cb.onRealmZeroSelectPiece(kind);
      });
    });
    this.rzToolbar.querySelectorAll<HTMLButtonElement>('[data-rz-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onUiClick();
        const act = btn.dataset.rzAct as
          | 'place'
          | 'rotate'
          | 'height_up'
          | 'height_down'
          | 'biome'
          | 'undo'
          | 'toggle_play'
          | 'publish'
          | 'story_editor';
        if (act === 'publish') {
          this.openPublishRealmModal();
        } else if (act === 'story_editor') {
          this.openRealmZeroStoryEditor();
        } else {
          this.cb.onRealmZeroAction(act);
        }
      });
    });
  }

  public setSaveData(save: SaveData): void {
    this.lastSave = save;
    const ml = document.getElementById('menu-level');
    if (ml) ml.textContent = String(save.level);
    const mh = document.getElementById('menu-highscore');
    if (mh) mh.textContent = String(save.highScore);
    const ms = document.getElementById('menu-shards');
    if (ms) ms.textContent = String(save.fractureShards);
    const msc = document.getElementById('menu-scrap');
    if (msc) msc.textContent = String(save.salvageScrap);
    const mc = document.getElementById('menu-cleared');
    if (mc) mc.textContent = String(save.completedWorlds.length);
    const mlore = document.getElementById('menu-lore');
    if (mlore) mlore.textContent = String(save.discoveredLore.length);
    const mdiff = document.getElementById('menu-difficulty');
    if (mdiff) {
      const prof = DIFFICULTY_PROFILES[save.settings.difficulty ?? 'normal'];
      // Diegetic Vanguard designation instead of an abstract difficulty word.
      // The footer label already says "PROTOCOL:", so show "II — VANGUARD STANDARD".
      mdiff.textContent = `${prof.protocolCode.replace(/^PROTOCOL\s+/i, '')} — ${prof.protocolName}`;
    }

    this.applyAccessibilitySettings(save.settings);

    this.levelEl.textContent = String(save.level);
    this.shardsEl.textContent = String(save.fractureShards);
    this.scrapEl.textContent = String(save.salvageScrap);
    this.supplyCureVal.textContent = String(save.cureSerums);
    this.supplySuppressVal.textContent = String(save.suppressorCharges);
    this.supplyMedVal.textContent = String(save.medInjectors);

    const playLbl = document.getElementById('btn-play-label');
    if (playLbl) {
      const ch = save.campaignChapter ?? 0;
      if (ch <= 0 && !save.prologueCompleted) {
        playLbl.textContent = 'START CAMPAIGN — PROLOGUE & DIMENSION 1';
      } else if (ch >= 1 && ch <= 8) {
        const w = CAMPAIGN_SEQUENCE[ch - 1] ?? 'impact';
        playLbl.textContent = `CONTINUE CAMPAIGN — CH. ${ch}: ${w.toUpperCase()}`;
      } else {
        playLbl.textContent = 'CONTINUE JOURNEY — THE LAST HAVEN';
      }
    }

    const wDef = getWeaponDef(save.equippedWeapon);
    const wRank = save.weaponRanks[save.equippedWeapon] ?? 1;
    this.weaponNameLabel.textContent = `${wDef.name.toUpperCase()} L${wRank}`;

    this.muteBtn.textContent = save.settings.muted ? 'SFX: OFF' : 'SFX: ON';
    for (let i = 0; i < this.abilityLvlBadges.length; i++) {
      this.abilityLvlBadges[i].textContent = `L${save.abilityLevels[i] ?? 1}`;
    }
  }

  public setReady(): void {
    this.loadingGate.setAttribute('data-gate', 'ready');
    this.loadingGate.classList.add('hidden');
  }

  public showMainMenu(): void {
    this.menuVisible = true;
    this.modalBackdrop.classList.add('hidden');
    this.cutsceneOverlay.classList.add('hidden');
    this.closeDialogue();
    this.hud.classList.add('hidden');
    this.crosshair.classList.add('hidden');
    this.rzToolbar.classList.add('hidden');
    this.mainMenu.classList.remove('hidden');
  }

  public showGameplayHud(): void {
    this.menuVisible = false;
    this.modalBackdrop.classList.add('hidden');
    this.cutsceneOverlay.classList.add('hidden');
    this.mainMenu.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.crosshair.classList.remove('hidden');
  }

  public showCutscene(chapterTitle: string, subtitle: string, speaker: string, line: string): void {
    this.hud.classList.add('hidden');
    this.mainMenu.classList.add('hidden');
    this.modalBackdrop.classList.add('hidden');
    document.getElementById('cs-kicker')!.textContent = subtitle;
    document.getElementById('cs-title')!.textContent = chapterTitle;
    document.getElementById('cs-speaker')!.textContent = speaker;
    document.getElementById('cs-line')!.textContent = line;
    this.cutsceneOverlay.classList.remove('hidden');
  }

  public hideCutscene(): void {
    this.cutsceneOverlay.classList.add('hidden');
  }

  public setRealmZeroToolbar(visible: boolean, isPlayMode: boolean): void {
    this.rzToolbar.classList.toggle('hidden', !visible);
    this.rzPlayBtn.textContent = isPlayMode ? 'BACK TO BUILD' : 'TEST PLAY';
  }

  public isModalOpen(): boolean {
    return !this.modalBackdrop.classList.contains('hidden');
  }

  public isDialogueOpen(): boolean {
    return !this.dialogueBox.classList.contains('hidden');
  }

  public closeModal(): void {
    this.modalBackdrop.classList.add('hidden');
    if (this.menuVisible) {
      this.mainMenu.classList.remove('hidden');
    }
  }

  private showModal(): void {
    if (this.menuVisible) {
      this.mainMenu.classList.add('hidden');
    }
    this.modalBackdrop.classList.remove('hidden');
  }

  public applyAccessibilitySettings(settings: GameSettings): void {
    this.subtitlesEnabled = settings.subtitlesEnabled ?? true;
    const size = settings.subtitleSize ?? 'medium';
    const commsPx = size === 'small' ? '11px' : size === 'large' ? '15px' : '12.5px';
    const dlgPx = size === 'small' ? '13px' : size === 'large' ? '18px' : '15px';
    const csPx = size === 'small' ? '14px' : size === 'large' ? '20px' : '16px';
    this.commsText.style.fontSize = commsPx;
    const dlgEl = document.getElementById('dlg-text');
    if (dlgEl) dlgEl.style.fontSize = dlgPx;
    const csEl = document.getElementById('cs-line');
    if (csEl) {
      csEl.style.fontSize = csPx;
      csEl.style.opacity = this.subtitlesEnabled ? '1' : '0.18';
    }
    if (!this.subtitlesEnabled) {
      this.commsBar.classList.add('hidden');
    }
  }

  public openDialogue(speaker: 'vance' | 'lyra' | 'rook' | 'mara' = 'vance', clearedCount?: number): void {
    const idx = Math.max(0, Math.min(8, clearedCount ?? this.lastSave?.completedWorlds.length ?? 0));
    this.activeDialogueNpc = speaker;
    this.customDialogueOnCta = null;
    const titles: Record<'vance' | 'lyra' | 'rook' | 'mara', string> = {
      vance: 'COMMANDER ELIAS VANCE // MISSION HQ',
      lyra: 'DR. LYRA CHEN // FRACTURE RESEARCH LAB',
      rook: 'ROOK // HAVEN QUARTERMASTER & WEAPON FORGE',
      mara: idx >= 7 ? 'MARA OKAFOR MEMORIAL // LAST HAVEN' : 'MARA OKAFOR // VANGUARD SCOUT',
    };
    const deployLabels: Record<'vance' | 'lyra' | 'rook' | 'mara', string> = {
      vance: 'OPEN DIMENSIONS',
      lyra: 'OPEN LORE CODEX',
      rook: 'OPEN WEAPON FORGE',
      mara: 'CAMPAIGN CHRONICLES',
    };
    const rawLines = HAVEN_DIALOGUE[speaker]?.[idx] ?? COMMANDER_DIALOGUE;
    this.activeDialogueLines = rawLines.map((text) => ({ speaker: titles[speaker], text }));
    document.getElementById('dlg-deploy')!.textContent = deployLabels[speaker];
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueLine();
  }

  public openCustomDialogue(
    headerSubtitle: string,
    lines: Array<{ speaker: string; text: string }>,
    ctaLabel = 'CONTINUE MISSION',
    onCta?: () => void
  ): void {
    this.activeDialogueNpc = 'custom';
    this.customDialogueOnCta = onCta ?? null;
    this.activeDialogueLines = lines.map((l) => ({
      speaker: `${l.speaker} // ${headerSubtitle}`,
      text: l.text,
    }));
    document.getElementById('dlg-deploy')!.textContent = ctaLabel;
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const speakerEl = document.getElementById('dlg-speaker')!;
    const textEl = document.getElementById('dlg-text')!;
    const nextBtn = document.getElementById('dlg-next')!;
    const deployBtn = document.getElementById('dlg-deploy')!;
    const entry = this.activeDialogueLines[this.dialogueIndex];
    speakerEl.textContent = entry.speaker;
    textEl.textContent = entry.text;
    const isLast = this.dialogueIndex >= this.activeDialogueLines.length - 1;
    nextBtn.classList.toggle('hidden', isLast);
    deployBtn.classList.toggle('hidden', !isLast);
  }

  public advanceDialogue(): void {
    if (this.dialogueIndex < this.activeDialogueLines.length - 1) {
      this.dialogueIndex++;
      this.renderDialogueLine();
    } else {
      const isCustom = this.activeDialogueNpc === 'custom';
      const cb = this.customDialogueOnCta;
      this.closeDialogue();
      if (isCustom) cb?.();
    }
  }

  public closeDialogue(): void {
    this.dialogueBox.classList.add('hidden');
  }

  public flashDamage(): void {
    this.damageFlash.style.opacity = '1';
    setTimeout(() => {
      this.damageFlash.style.opacity = '0';
    }, 150);
  }

  public showAlert(message: string, duration = 3.0): void {
    this.alertBanner.textContent = message;
    this.alertBanner.classList.remove('hidden');
    this.alertTimer = duration;
  }

  public showCombo(combo: AbilityComboDef): void {
    this.comboBanner.textContent = `COMBO: ${combo.name} • x${combo.bonusMultiplier.toFixed(1)}`;
    this.comboBanner.style.borderColor = combo.color;
    this.comboBanner.classList.remove('hidden');
    this.comboTimer = 2.6;
  }

  public showWhisper(text: string, duration = 4.2): void {
    this.whisperBanner.textContent = text;
    this.whisperBanner.classList.remove('hidden');
    this.whisperTimer = duration;
  }

  public setEventBanner(text: string | null): void {
    if (text) {
      this.eventBanner.textContent = text;
      this.eventBanner.classList.remove('hidden');
    } else {
      this.eventBanner.classList.add('hidden');
    }
  }

  public showBossIntro(title: string, epithet: string, speaker: string, line: string): void {
    // Boss title card carries the active Vanguard threat protocol so the chosen difficulty is
    // visible in-world at the exact moment it matters.
    const protocol = DIFFICULTY_PROFILES[this.lastSave?.settings?.difficulty ?? 'normal'];
    document.getElementById('bi-epithet')!.textContent = `${epithet}  •  ${protocol.protocolCode}: ${protocol.threatLabel}`;
    document.getElementById('bi-title')!.textContent = title;
    document.getElementById('bi-line')!.textContent = `${speaker}: "${line}"`;
    this.bossIntroCard.classList.remove('hidden');
  }

  public hideBossIntro(): void {
    this.bossIntroCard.classList.add('hidden');
  }

  public spawnFloatingText(xPx: number, yPx: number, text: string, color = '#eef6ff', large = false): void {
    if (this.floatingLayer.childElementCount > 24) {
      this.floatingLayer.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = 'float-num';
    el.textContent = text;
    el.style.left = `${Math.round(xPx)}px`;
    el.style.top = `${Math.round(yPx)}px`;
    el.style.color = color;
    if (large) el.style.fontSize = '20px';
    this.floatingLayer.appendChild(el);
    setTimeout(() => el.remove(), 860);
  }

  public setSideMissionHtml(html: string | null): void {
    if (html) {
      this.sideMissionBox.innerHTML = html;
      this.sideMissionBox.classList.remove('hidden');
    } else {
      this.sideMissionBox.classList.add('hidden');
    }
  }

  public setGatewayInspection(
    info: {
      kicker: string;
      title: string;
      catastrophe: string;
      statusLabel: string;
      cleared: boolean;
      description: string;
      bossName?: string;
      accent: string;
      cta: string;
    } | null
  ): void {
    if (!info) {
      this.gatewayCard.classList.add('hidden');
      return;
    }
    this.gatewayCard.style.borderLeftColor = info.accent;
    document.getElementById('gw-kicker')!.textContent = info.kicker;
    document.getElementById('gw-kicker')!.style.color = info.accent;
    document.getElementById('gw-title')!.textContent = info.title;
    document.getElementById('gw-catastrophe')!.textContent = info.catastrophe;
    const statusEl = document.getElementById('gw-status')!;
    statusEl.textContent = info.statusLabel;
    statusEl.className = `world-tag ${info.cleared ? 'tag-clear' : 'tag-live'}`;
    document.getElementById('gw-desc')!.textContent = info.description;
    const bossEl = document.getElementById('gw-boss')!;
    if (info.bossName) {
      bossEl.textContent = `APEX THREAT: ${info.bossName}`;
      bossEl.classList.remove('hidden');
    } else {
      bossEl.classList.add('hidden');
    }
    document.getElementById('gw-cta')!.textContent = info.cta;
    this.gatewayCard.classList.remove('hidden');
  }

  public queueComms(messages: CommsMessage[], durationPerLine = 5.4): void {
    for (const m of messages) {
      this.commsQueue.push({ speaker: m.speaker, line: m.line, duration: durationPerLine });
    }
    if (this.commsTimer <= 0) {
      this.advanceCommsQueue();
    }
  }

  private advanceCommsQueue(): void {
    const next = this.commsQueue.shift();
    if (!next) {
      this.commsTimer = 0;
      this.commsBar.classList.add('hidden');
      return;
    }
    this.commsSpeaker.textContent = next.speaker;
    this.commsText.textContent = next.line;
    if (this.subtitlesEnabled) {
      this.commsBar.classList.remove('hidden');
    } else {
      this.commsBar.classList.add('hidden');
    }
    this.commsTimer = next.duration;
  }

  public setGuidedTip(text: string | null): void {
    if (text) {
      this.guideTipPill.textContent = text;
      this.guideTipPill.classList.remove('hidden');
    } else {
      this.guideTipPill.classList.add('hidden');
    }
  }

  public clearTransientBanners(): void {
    this.alertTimer = 0;
    this.comboTimer = 0;
    this.whisperTimer = 0;
    this.commsTimer = 0;
    this.commsQueue = [];
    this.alertBanner.classList.add('hidden');
    this.comboBanner.classList.add('hidden');
    this.whisperBanner.classList.add('hidden');
    this.commsBar.classList.add('hidden');
    this.guideTipPill.classList.add('hidden');
    this.eventBanner.classList.add('hidden');
    this.bossIntroCard.classList.add('hidden');
    this.gatewayCard.classList.add('hidden');
  }

  public openWorldMapModal(
    activeWorld: WorldId,
    playerPos: { x: number; z: number },
    timeLabel: string,
    phaseName: string,
    weather: WeatherStateId,
    activeEncounter: ActiveWorldEncounter | null
  ): void {
    const isDim = activeWorld !== 'haven' && activeWorld !== 'multiverse_hub' && activeWorld !== 'realm_zero';
    if (!isDim) {
      // Hub worlds (Haven, Multiverse Hub, Realm Zero) have no regional fast-travel network.
      // Showing another dimension's pins here used to let players teleport straight into IMPACT
      // from the title/hub and bypass the prologue and every story gate.
      this.openNonDimensionMapModal(activeWorld, timeLabel, phaseName, weather);
      return;
    }
    const dimId = activeWorld as PlayableDimensionId;
    const regions = OPEN_WORLD_REGIONS[dimId] ?? [];
    const factions = WORLD_FACTIONS[dimId] ?? [];
    const quests = getQuestsForWorld(dimId);
    const toPct = (v: number) => Math.max(4, Math.min(96, ((v + 160) / 320) * 100));

    const wb = OPTIONAL_WORLD_BOSSES[dimId];
    const wbDefeated = this.lastSave.defeatedWorldBosses.includes(wb.id);
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">OPEN-WORLD TACTICAL MAP — ${escapeHtml(dimId.toUpperCase())} (${timeLabel} ${phaseName} • ${weather.toUpperCase()})</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE [M]</button>
      </div>
      <div style="display:grid; grid-template-columns:minmax(260px, 1.15fr) minmax(240px, 1fr); gap:12px; align-items:start;">
        <div>
          <div style="position:relative; width:100%; aspect-ratio:1/1; background:radial-gradient(circle at center, rgba(22,38,58,0.95), rgba(8,14,24,0.98)); border:1px solid var(--border-cyan); overflow:hidden;">
            <div style="position:absolute; inset:0; background-image:linear-gradient(rgba(45,226,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(45,226,255,0.08) 1px, transparent 1px); background-size:20% 20%;"></div>
            ${regions
              .map((r) => {
                const disc = this.lastSave.discoveredRegions.includes(r.id) || r.category === 'citadel';
                const left = toPct(r.x);
                const top = toPct(r.z);
                return `
                  <button class="map-pin-btn" data-rx="${r.x}" data-rz="${r.z}" data-rname="${escapeHtml(r.name)}" title="Fast Travel to ${escapeHtml(r.name)}" type="button"
                    style="position:absolute; left:${left}%; top:${top}%; transform:translate(-50%,-50%); background:rgba(8,14,24,0.92); border:1px solid ${r.accent}; color:#fff; padding:4px 7px; font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap; box-shadow:0 0 10px ${r.accent}55;">
                    <span style="color:${r.accent};">${disc ? '★' : '◎'}</span> ${escapeHtml(r.name.split(' ').slice(0, 2).join(' '))}
                  </button>`;
              })
              .join('')}
            <div style="position:absolute; left:${toPct(wb.x)}%; top:${toPct(wb.z)}%; transform:translate(-50%,-50%); background:${wbDefeated ? 'rgba(50,245,155,0.85)' : 'rgba(255,46,91,0.92)'}; color:#050910; padding:2px 6px; font-size:9px; font-weight:800; border:1px solid #fff;" title="${escapeHtml(wb.name)}">
              ${wbDefeated ? '✓ WARDEN' : '☠ BOSS'}
            </div>
            ${
              activeEncounter && isDim
                ? `<div style="position:absolute; left:${toPct(activeEncounter.pos.x)}%; top:${toPct(activeEncounter.pos.z)}%; transform:translate(-50%,-50%); background:rgba(255,138,43,0.9); color:#050910; padding:3px 6px; font-size:9px; font-weight:800; border:1px solid #fff;">! EVENT</div>`
                : ''
            }
            ${
              isDim
                ? `<div style="position:absolute; left:${toPct(playerPos.x)}%; top:${toPct(playerPos.z)}%; transform:translate(-50%,-50%); width:12px; height:12px; border-radius:50%; background:#32f59b; border:2px solid #fff; box-shadow:0 0 10px #32f59b;" title="Your Position"></div>`
                : ''
            }
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; gap:8px; flex-wrap:wrap;">
            <span style="font-size:11px; color:var(--muted);">Click any landmark pin to Fast Travel (${this.lastSave.discoveredRegions.length}/48 regions discovered)</span>
            <button id="map-rest-btn" class="btn btn-small btn-amber" type="button">REST &amp; ADVANCE TIME (+6h)</button>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:9px;">
          <div style="font-size:11px; letter-spacing:0.14em; color:var(--amber);">LOCAL FACTIONS &amp; STANDING</div>
          ${factions
            .map((f) => {
              const rep = this.lastSave.factionStanding[f.id] ?? 0;
              const status = rep >= 60 ? 'ALLIED' : rep >= 25 ? 'TRUSTED' : 'NEUTRAL';
              return `
                <div style="background:rgba(14,22,36,0.92); border:1px solid ${f.accent}66; padding:8px 10px;">
                  <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; color:${f.accent};">
                    <span>${escapeHtml(f.name)} (${escapeHtml(f.leader)})</span>
                    <span>${status} (${rep})</span>
                  </div>
                  <div style="font-size:11px; color:var(--muted); margin-top:2px;">${escapeHtml(f.perkSummary)}</div>
                </div>`;
            })
            .join('')}
          <div style="font-size:11px; letter-spacing:0.14em; color:var(--cyan); margin-top:4px;">DIMENSION STORYLINES &amp; QUESTS (${quests.length})</div>
          ${quests
            .map((q) => {
              const done = this.lastSave.completedQuests.includes(q.id);
              const step = getActiveStepForQuest(q, this.lastSave.completedQuests, this.lastSave.questStepProgress);
              return `
                <div style="background:rgba(12,20,34,0.92); border:1px solid ${done ? 'var(--green)' : 'rgba(255,255,255,0.12)'}; padding:8px 10px;">
                  <div style="display:flex; justify-content:space-between; gap:6px; font-size:12px; font-weight:700; color:${done ? 'var(--green)' : '#eef6ff'};">
                    <span>${done ? '✓ ' : '▸ '}${escapeHtml(q.title)}</span>
                    <span class="world-tag ${done ? 'tag-clear' : 'tag-live'}">${escapeHtml(q.category.replace('_', ' '))}</span>
                  </div>
                  <div style="font-size:11px; color:var(--muted); margin-top:2px;">${done ? 'Completed — ' + escapeHtml(q.summary) : step ? 'Next: ' + escapeHtml(step.title) : escapeHtml(q.summary)}</div>
                </div>`;
            })
            .join('')}
        </div>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('map-rest-btn')!.addEventListener('click', () => {
      this.cb.onAdvanceWorldTime(6);
      this.closeModal();
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.map-pin-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const x = Number(btn.dataset.rx);
        const z = Number(btn.dataset.rz);
        const rname = btn.dataset.rname || 'Region';
        this.closeModal();
        this.cb.onFastTravelRegion(dimId, x, z, rname);
      });
    });
  }

  /** Local map for hub worlds: explains how to travel instead of offering cross-dimension fast travel. */
  private openNonDimensionMapModal(
    activeWorld: WorldId,
    timeLabel: string,
    phaseName: string,
    weather: WeatherStateId
  ): void {
    const label =
      activeWorld === 'haven' ? 'THE LAST HAVEN' : activeWorld === 'multiverse_hub' ? 'THE MULTIVERSE HUB' : 'REALM ZERO';
    const blurb =
      activeWorld === 'haven'
        ? 'Humanity’s fortified survivor sanctuary built around the Fracture Core. Explore the districts on foot. The dimensional gateways in the Multiverse Hub lead to the eight Fracture dimensions.'
        : activeWorld === 'multiverse_hub'
          ? 'The dimensional transit nexus. Approach any world gateway and press [E] to transit. Each dimension unlocks by completing the previous dimension’s regional story campaign and chapter climax.'
          : 'Your custom creator universe. Fast travel is not available here — use the Realm Zero builder tools to reshape the world.';
    const discovered = this.lastSave.discoveredRegions.length;
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">LOCAL MAP — ${escapeHtml(label)} (${timeLabel} ${phaseName} • ${weather.toUpperCase()})</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE [M]</button>
      </div>
      <div style="background:rgba(14,22,36,0.92); border:1px solid var(--border-cyan); padding:14px 16px; font-size:13px; line-height:1.55; color:#dce9f7;">
        ${escapeHtml(blurb)}
      </div>
      <div style="margin-top:10px; font-size:11px; color:var(--muted);">
        Dimensional fast travel is available only after deploying into a Fracture dimension.
        ${activeWorld !== 'haven' ? ` Regions discovered so far: ${discovered}/48.` : ''}
      </div>
      <div style="display:flex; justify-content:flex-end; margin-top:12px;">
        <button id="map-rest-btn" class="btn btn-small btn-amber" type="button">REST &amp; ADVANCE TIME (+6h)</button>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('map-rest-btn')!.addEventListener('click', () => {
      this.cb.onAdvanceWorldTime(6);
      this.closeModal();
    });
  }

  public openRealmZeroStoryEditor(): void {
    const bp = this.cb.getRealmZeroBlueprint();
    const st: RealmZeroStoryConfig = bp.story ?? {
      title: bp.name,
      briefing: 'Explore this custom Fracture world.',
      npcName: 'ARCHIVIST SOLIS',
      npcDialogue: ['Welcome to my custom world!', 'Complete the objective to claim victory.'],
      objectiveKind: 'relays',
      terrainStyle: 'hills',
      timeOfDay: 'cycle',
      weather: 'clear',
      privacy: 'public',
    };
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">REALM ZERO — WORLD STORY, TERRAIN &amp; RULES EDITOR</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:10px;">
        <div style="display:flex; flex-direction:column; gap:6px;">
          <label style="font-size:11px; color:var(--cyan);">CUSTOM STORY TITLE</label>
          <input id="rzs-title" class="field-input" maxlength="48" value="${escapeHtml(st.title)}" />
          <label style="font-size:11px; color:var(--cyan);">MISSION BRIEFING</label>
          <textarea id="rzs-brief" class="field-input" rows="2">${escapeHtml(st.briefing)}</textarea>
          <label style="font-size:11px; color:var(--cyan);">STORY NPC NAME</label>
          <input id="rzs-npc" class="field-input" maxlength="28" value="${escapeHtml(st.npcName)}" />
          <label style="font-size:11px; color:var(--cyan);">NPC DIALOGUE (ONE LINE PER BEAT)</label>
          <textarea id="rzs-dlg" class="field-input" rows="3">${escapeHtml(st.npcDialogue.join('\n'))}</textarea>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          <label style="font-size:11px; color:var(--amber);">TERRAIN LANDSCAPE STYLE</label>
          <select id="rzs-terrain" class="field-input">
            ${(['flat', 'hills', 'canyon', 'archipelago'] as RealmZeroTerrainStyle[])
              .map((t) => `<option value="${t}" ${st.terrainStyle === t ? 'selected' : ''}>${t.toUpperCase()}</option>`)
              .join('')}
          </select>
          <label style="font-size:11px; color:var(--amber);">TIME OF DAY</label>
          <select id="rzs-time" class="field-input">
            ${(['cycle', 'dawn', 'day', 'dusk', 'night'] as const)
              .map((t) => `<option value="${t}" ${st.timeOfDay === t ? 'selected' : ''}>${t.toUpperCase()}</option>`)
              .join('')}
          </select>
          <label style="font-size:11px; color:var(--amber);">WEATHER CONDITION</label>
          <select id="rzs-weather" class="field-input">
            ${(['clear', 'overcast', 'squall', 'storm'] as WeatherStateId[])
              .map((w) => `<option value="${w}" ${st.weather === w ? 'selected' : ''}>${w.toUpperCase()}</option>`)
              .join('')}
          </select>
          <label style="font-size:11px; color:var(--amber);">WIN OBJECTIVE RULE</label>
          <select id="rzs-obj" class="field-input">
            <option value="relays" ${st.objectiveKind === 'relays' ? 'selected' : ''}>STABILIZE ALL RELAYS</option>
            <option value="boss" ${st.objectiveKind === 'boss' ? 'selected' : ''}>DEFEAT CUSTOM BOSS</option>
            <option value="survive_and_talk" ${st.objectiveKind === 'survive_and_talk' ? 'selected' : ''}>SPEAK TO STORY NPC &amp; SURVIVE</option>
          </select>
          <label style="font-size:11px; color:var(--amber);">SHARING PRIVACY</label>
          <select id="rzs-priv" class="field-input">
            ${(['public', 'friends', 'private'] as RealmZeroPrivacy[])
              .map((p) => `<option value="${p}" ${st.privacy === p ? 'selected' : ''}>${p.toUpperCase()}</option>`)
              .join('')}
          </select>
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px;">
        <button id="rzs-save" class="btn btn-small btn-green" type="button">APPLY TO WORLD</button>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('rzs-save')!.addEventListener('click', () => {
      const dlgRaw = (document.getElementById('rzs-dlg') as HTMLTextAreaElement).value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      this.cb.onUpdateRealmZeroStory({
        title: (document.getElementById('rzs-title') as HTMLInputElement).value.trim() || bp.name,
        briefing: (document.getElementById('rzs-brief') as HTMLTextAreaElement).value.trim() || 'Explore this custom world.',
        npcName: (document.getElementById('rzs-npc') as HTMLInputElement).value.trim() || 'WORLD GUIDE',
        npcDialogue: dlgRaw.length > 0 ? dlgRaw : ['Welcome to my custom world!'],
        terrainStyle: (document.getElementById('rzs-terrain') as HTMLSelectElement).value as RealmZeroTerrainStyle,
        timeOfDay: (document.getElementById('rzs-time') as HTMLSelectElement).value as RealmZeroStoryConfig['timeOfDay'],
        weather: (document.getElementById('rzs-weather') as HTMLSelectElement).value as WeatherStateId,
        objectiveKind: (document.getElementById('rzs-obj') as HTMLSelectElement).value as RealmZeroStoryConfig['objectiveKind'],
        privacy: (document.getElementById('rzs-priv') as HTMLSelectElement).value as RealmZeroPrivacy,
      });
      this.closeModal();
      this.showAlert('CUSTOM WORLD STORY, TERRAIN & RULES UPDATED!', 2.6);
    });
  }

  public openCodexModal(): void {
    const disc = new Set(this.lastSave.discoveredLore);
    const totalQuests = OPEN_WORLD_QUESTS.length;
    const doneQuests = this.lastSave.completedQuests.length;
    const revLabels: Record<Revelation, string> = {
      cause: 'I. The Cause of Day Zero',
      worlds: 'II. Why the Eight Worlds Exist',
      energy: 'III. Origin of Fracture Energy',
      symbiote: 'IV. The Symbiote & The Chorus',
      threat: 'V. The Real Threat Behind the Collapse',
    };
    const unlockedRevs = new Set<Revelation>();
    for (const log of LORE_LOGS) {
      if (log.revelation && disc.has(log.id)) unlockedRevs.add(log.revelation);
    }

    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">OPEN-WORLD QUEST JOURNAL (${doneQuests}/${totalQuests}) &amp; LORE CODEX (${disc.size}/${LORE_LOGS.length})</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">REGIONAL STORYLINES &amp; FACTION QUESTS (32 UNIQUE ARCS ACROSS 8 DIMENSIONS)</div>
      <div class="world-grid">
        ${OPEN_WORLD_QUESTS.map((q) => {
          const done = this.lastSave.completedQuests.includes(q.id);
          const step = getActiveStepForQuest(q, this.lastSave.completedQuests, this.lastSave.questStepProgress);
          return `
            <div class="world-card" style="padding:9px; border-color:${done ? 'var(--green)' : 'rgba(255,255,255,0.14)'};">
              <div class="world-card-top">
                <span style="font-weight:700; font-size:12px; color:${done ? 'var(--green)' : 'var(--cyan)'};">${done ? '✓ ' : ''}${escapeHtml(q.title)}</span>
                <span class="world-tag ${done ? 'tag-clear' : 'tag-live'}">${escapeHtml(q.worldId.toUpperCase())}</span>
              </div>
              <div style="font-size:10px; color:var(--amber);">Giver: ${escapeHtml(q.giver)} • +${q.rewardShards} Shards, +${q.rewardScrap} Scrap</div>
              <p class="world-desc">${done ? escapeHtml(q.summary) : step ? 'Objective: ' + escapeHtml(step.title) : escapeHtml(q.summary)}</p>
            </div>`;
        }).join('')}
      </div>
      <div style="background:rgba(14,24,40,0.92); border:1px solid var(--border-cyan); padding:11px 13px;">
        <div style="font-size:11px; letter-spacing:0.15em; color:var(--cyan); margin-bottom:6px;">THE FIVE FRACTURE MYSTERIES</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:6px; font-size:12px;">
          ${(Object.keys(revLabels) as Revelation[])
            .map((r) => {
              const ok = unlockedRevs.has(r);
              return `<div style="color:${ok ? 'var(--green)' : 'var(--muted)'};">${ok ? '✓' : '○'} ${escapeHtml(revLabels[r])}</div>`;
            })
            .join('')}
        </div>
      </div>
      <div style="font-size:12px; letter-spacing:0.14em; color:var(--amber);">SIDE MISSIONS (${this.lastSave.completedSideMissions.length}/${SIDE_MISSIONS.length} COMPLETE)</div>
      <div class="world-grid">
        ${SIDE_MISSIONS.map((sm) => {
          const done = this.lastSave.completedSideMissions.includes(sm.id);
          return `
          <div class="world-card" style="padding:9px; border-color:${done ? 'var(--green)' : 'rgba(255,255,255,0.12)'};">
            <div class="world-card-top">
              <span style="font-weight:700; font-size:12px; color:${done ? 'var(--green)' : 'var(--amber)'};">${done ? '✓ ' : ''}${escapeHtml(sm.title)}</span>
              <span class="world-tag ${done ? 'tag-clear' : 'tag-live'}">${escapeHtml(sm.world.toUpperCase())}</span>
            </div>
            <div style="font-size:11px; color:var(--muted);">Giver: ${escapeHtml(sm.giver)} &bull; +${sm.rewardShards} Shards, +${sm.rewardScrap} Scrap</div>
            <p class="world-desc">${escapeHtml(sm.description)}</p>
          </div>`;
        }).join('')}
      </div>
      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">DISCOVERED DATA LOGS</div>
      <div style="display:grid; gap:8px;">
        ${LORE_LOGS.map((log) => {
          const found = disc.has(log.id);
          return `
          <div style="padding:9px 12px; background:rgba(12,20,34,0.9); border:1px solid ${found ? 'var(--border-cyan)' : 'rgba(255,255,255,0.08)'};">
            <div style="display:flex; justify-content:space-between; gap:8px; font-size:12px;">
              <b style="color:${found ? 'var(--cyan)' : 'var(--muted)'};">${found ? escapeHtml(log.title) : '[ENCRYPTED TERMINAL — EXPLORE ' + escapeHtml(log.world.toUpperCase()) + ']'}</b>
              <span style="color:var(--muted);">${escapeHtml(log.world.toUpperCase())}${found ? ' • ' + escapeHtml(log.author) : ''}</span>
            </div>
            ${found ? `<p style="margin:6px 0 0; font-size:12px; line-height:1.48; color:#d8e8fa;">${escapeHtml(log.text)}</p>` : ''}
          </div>`;
        }).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
  }

  public openStoryModal(): void {
    const ending = resolveCampaignEnding(this.lastSave.storyChoices, this.lastSave.evolutionPath);
    const clearedCount = this.lastSave.completedWorlds.length;
    const diffProf = DIFFICULTY_PROFILES[this.lastSave.settings.difficulty ?? 'normal'];
    const vaneDossier =
      clearedCount >= 4
        ? 'Former Lead Physicist of Project Helix and Kael Vance’s childhood mentor. After his daughter Elena died in Chamber Zero on Day Zero, Julian partitioned the dying timeline into 8 branches to harvest Fracture resonance and reconstruct ONE unbroken Earth—even if it erases every survivor inside the eight worlds and Last Haven.'
        : clearedCount >= 2
          ? 'Identity confirmed: Dr. Julian Vane—Lead Architect of Project Helix, presumed dead on Day Zero. Encrypted relays confirm he is steering the eight dimensional convergences deliberately.'
          : 'Unknown architect broadcasting on pre-Fracture Helix Band-Zero. Someone engineered the dimensional split deliberately.';

    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">AFTERZERO CHRONICLES — CAMPAIGN JOURNAL</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="background: rgba(45,226,255,0.08); border: 1px solid var(--border-cyan); padding: 12px 14px;">
        <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; font-size: 11px; letter-spacing: 0.16em; color: var(--cyan);">
          <span>CAMPAIGN PROGRESS (${clearedCount} / 8 DIMENSIONS STABILIZED)</span>
          <span style="color:var(--amber);">PROTOCOL: ${escapeHtml(diffProf.protocolCode)} — ${escapeHtml(diffProf.protocolName)} (${escapeHtml(diffProf.label)})</span>
        </div>
        <div style="font-size: 16px; font-weight: 700; margin-top: 4px; color: var(--amber);">${escapeHtml(ending.title)}</div>
        <div style="font-size: 13px; color: var(--muted); margin-top: 4px;">${escapeHtml(ending.epilogue)}</div>
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--amber);">KEY CHARACTERS &amp; ANTAGONIST DOSSIER</div>
      <div class="world-grid">
        <div class="world-card" style="padding:10px; border-color:rgba(255,59,125,0.45);">
          <div class="world-card-top">
            <span style="font-weight:700; font-size:13px; color:#ff6996;">DR. JULIAN VANE</span>
            <span class="world-tag tag-live">ARCHITECT 01</span>
          </div>
          <p class="world-desc">${escapeHtml(vaneDossier)}</p>
        </div>
        <div class="world-card" style="padding:10px; border-color:rgba(45,226,255,0.35);">
          <div class="world-card-top">
            <span style="font-weight:700; font-size:13px; color:var(--cyan);">KAEL VANCE</span>
            <span class="world-tag tag-clear">PROTAGONIST</span>
          </div>
          <p class="world-desc">Vanguard Scout pulled from Chamber Zero by Julian Vane on Day Zero. Now carries the resonance anchor linking all eight worlds—and the choice of what survives the final convergence.</p>
        </div>
        <div class="world-card" style="padding:10px;">
          <div class="world-card-top">
            <span style="font-weight:700; font-size:13px;">CMDR. ELIAS VANCE &amp; DR. LYRA CHEN</span>
            <span class="world-tag tag-clear">LAST HAVEN</span>
          </div>
          <p class="world-desc">${clearedCount >= 3 ? 'Elias co-signed Helix’s ignition order out of fear of total extinction and guards Last Haven in penance. Lyra leads the Fracture Lab searching for a peaceful stabilization.' : 'Commander Elias Vance holds Last Haven together while Dr. Lyra Chen decodes the dimensional rifts.'}</p>
        </div>
        <div class="world-card" style="padding:10px;">
          <div class="world-card-top">
            <span style="font-weight:700; font-size:13px;">MARA OKAFOR</span>
            <span class="world-tag ${clearedCount >= 7 ? 'tag-soon' : 'tag-live'}">${clearedCount >= 7 ? 'FALLEN HERO' : 'FIELD SCOUT'}</span>
          </div>
          <p class="world-desc">${clearedCount >= 7 ? 'Held the Warfront orbital bridge at Stage 3 Symbiote infection so six hundred civilian refugees could cross into Last Haven. Her sacrifice won the road to Singularity.' : 'Vanguard recon scout tracking Julian Vane’s signal across the eight worlds alongside Kael.'}</p>
        </div>
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">PROLOGUE &amp; EIGHT INTERCONNECTED CHAPTERS</div>
      <div style="display:grid; gap:7px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 12px; background:rgba(16,24,38,0.88); border:1px solid rgba(45,226,255,0.28);">
          <div>
            <span style="font-size:14px; font-weight:700;">Prologue: The First Fracture</span>
            ${this.lastSave.prologueCompleted ? '<span class="world-tag tag-clear" style="margin-left:8px;">COMPLETED</span>' : ''}
            <div style="font-size:11px; color:var(--muted);">Inspect the Fracture Core in Last Haven, repel the first Breach Stalkers, and trace Julian Vane’s Band-Zero signal.</div>
          </div>
          <button id="ch-prologue-go" class="btn btn-small btn-primary" type="button">PLAY PROLOGUE</button>
        </div>
        ${STORY_CHAPTERS.map((c) => {
          const isDim = c.worldId !== 'haven';
          const cleared = isDim && this.lastSave.completedWorlds.includes(c.worldId as PlayableDimensionId);
          const choice = isDim ? this.lastSave.storyChoices[c.worldId as PlayableDimensionId] : undefined;
          const fieldNpc = isDim ? CHAPTER_PLANS[c.worldId as PlayableDimensionId]?.fieldNpc : null;
          return `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 12px; background:rgba(16,24,38,0.88); border:1px solid rgba(255,255,255,0.1);">
            <div>
              <span style="font-size:14px; font-weight:700;">${escapeHtml(c.title)}</span>
              ${cleared ? '<span class="world-tag tag-clear" style="margin-left:8px;">STABILIZED</span>' : ''}
              ${choice ? `<span class="world-tag tag-live" style="margin-left:6px;">CHOICE: ${escapeHtml(choice.toUpperCase())}</span>` : ''}
              ${fieldNpc ? `<div style="font-size:11px; color:var(--muted);">Key Contact: ${escapeHtml(fieldNpc.name)} (${escapeHtml(fieldNpc.roleTitle)})</div>` : ''}
            </div>
            <button class="btn btn-small ${c.worldId === 'haven' ? 'btn-primary' : 'btn-amber'} ch-go" data-world="${c.worldId}" type="button">
              ${c.worldId === 'haven' ? 'ENTER HUB' : 'PLAY CHAPTER'}
            </button>
          </div>`;
        }).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('ch-prologue-go')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onStartPrologue();
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.ch-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.world as WorldId;
        this.closeModal();
        if (wid === 'haven') this.cb.onPlayHaven();
        else this.cb.onDeployWorld(wid);
      });
    });
  }

  public openWorldsModal(): void {
    const unlockedSet = new Set(this.lastSave.unlockedWorlds);
    const completedSet = new Set(this.lastSave.completedWorlds);
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">FRACTURE DIMENSIONS — STORY-GATED PROGRESSION (${completedSet.size}/8 CLEARED)</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="font-size:12px; color:var(--muted);">
        Dimensions unlock progressively as you complete each world’s regional story campaign &amp; chapter climax.
      </div>
      <div class="world-grid">
        ${WORLDS.map((w) => {
          const isDim = w.status === 'playable';
          const cleared = isDim && completedSet.has(w.id as PlayableDimensionId);
          const unlocked = !isDim || unlockedSet.has(w.id) || cleared || w.id === 'impact';
          const reqCh = isDim ? Math.max(1, w.index - 1) : 0;
          return `
          <div class="world-card ${unlocked ? 'playable' : ''}" style="border-color:${unlocked ? w.accent + '66' : 'rgba(255,255,255,0.1)'}; opacity:${unlocked ? 1 : 0.56};">
            <div class="world-card-top">
              <span class="world-name" style="color:${unlocked ? w.accent : 'var(--muted)'}">${escapeHtml(w.name)}</span>
              <span class="world-tag ${cleared ? 'tag-clear' : unlocked ? 'tag-live' : 'tag-soon'}">
                ${cleared ? 'CLEARED' : !unlocked ? `LOCKED (CH.${reqCh})` : w.status === 'hub' ? 'HUB' : w.status === 'creator' ? 'CREATOR' : 'UNLOCKED'}
              </span>
            </div>
            <div style="font-size:11px; color:#d8e6f8;">${escapeHtml(w.subtitle)} &bull; ${escapeHtml(w.catastrophe)}</div>
            <p class="world-desc">${escapeHtml(w.description)}</p>
            ${
              w.id === 'haven'
                ? `<button class="btn btn-small btn-primary w-go" data-world="haven" type="button">ENTER LAST HAVEN</button>`
                : w.id === 'multiverse_hub'
                  ? `<button class="btn btn-small btn-primary w-go" data-world="multiverse_hub" type="button">ENTER MULTIVERSE HUB</button>`
                  : w.id === 'realm_zero'
                    ? `<button class="btn btn-small btn-violet w-go" data-world="realm_zero" type="button">OPEN REALM ZERO</button>`
                    : unlocked
                      ? `<button class="btn btn-small btn-amber w-go" data-world="${w.id}" type="button">DEPLOY TO DIMENSION</button>`
                      : `<button class="btn btn-small" disabled style="opacity:0.55;" type="button">COMPLETE CHAPTER ${reqCh} TO UNLOCK</button>`
            }
          </div>`;
        }).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    this.modalContent.querySelectorAll<HTMLButtonElement>('.w-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.world as WorldId;
        this.closeModal();
        if (wid === 'haven') this.cb.onPlayHaven();
        else if (wid === 'realm_zero') this.cb.onOpenRealmZero();
        else this.cb.onDeployWorld(wid);
      });
    });
  }

  public async openMultiplayerModal(): Promise<void> {
    const snap = this.cb.getMultiplayerSnapshot();
    const rooms = await this.cb.onFetchRooms();
    const inviteUrl = snap.roomCode
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(snap.roomCode)}`
      : '';

    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">LIVE MULTIPLAYER OPS (WEBSOCKET)</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      ${
        snap.connected && snap.roomCode
          ? `
        <div style="background:rgba(16,58,44,0.45); border:1px solid var(--green); padding:12px 14px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div>
              <div style="font-size:11px; color:var(--green); letter-spacing:0.14em;">CONNECTED TO LIVE SQUAD LOBBY (${snap.isHost ? 'ROOM HOST — ENEMY AUTHORITY' : 'SQUAD CLIENT'})</div>
              <div style="font-size:19px; font-weight:700; letter-spacing:0.16em;">ROOM CODE: ${escapeHtml(snap.roomCode)} &bull; ${escapeHtml(snap.mode.toUpperCase())}</div>
            </div>
            <div style="display:flex; gap:8px;">
              <button id="mp-copy-link" class="btn btn-small btn-primary" type="button">COPY INVITE LINK</button>
              <button id="mp-leave" class="btn btn-small" style="border-color:var(--crimson); color:#ff7a99;" type="button">LEAVE SQUAD</button>
            </div>
          </div>
          <div style="font-size:12px; color:var(--muted);">Invite URL: <span style="color:var(--cyan);">${escapeHtml(inviteUrl)}</span></div>
          <div style="font-size:12px;">
            SQUAD MEMBERS (${snap.remotes.length + 1}):
            <b>${escapeHtml(this.lastSave.customization.callsign)} (YOU)</b>${snap.remotes.length > 0 ? ', ' + snap.remotes.map((r) => `${escapeHtml(r.callsign)} [${r.faction.toUpperCase()}, S${r.infectionStage}]`).join(', ') : ''}
          </div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <select id="mp-sync-world" class="field-input">
              ${WORLDS.map((w) => `<option value="${w.id}" ${w.id === snap.currentWorld ? 'selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}
            </select>
            <button id="mp-sync-btn" class="btn btn-small btn-amber" type="button">WARP SQUAD TO WORLD</button>
          </div>
          <div style="background:rgba(6,10,18,0.86); border:1px solid rgba(255,255,255,0.12); padding:8px; max-height:110px; overflow-y:auto; font-size:12px;">
            ${
              snap.chat.length === 0
                ? '<div style="color:var(--muted);">Squad comms online. Say hello or coordinate ability combos!</div>'
                : snap.chat.map((c) => `<div><b style="color:var(--cyan);">${escapeHtml(c.callsign)}:</b> ${escapeHtml(c.text)}</div>`).join('')
            }
          </div>
          <div style="display:flex; gap:8px;">
            <input id="mp-chat-in" class="field-input" style="flex:1;" maxlength="120" placeholder="Send squad message..." />
            <button id="mp-chat-send" class="btn btn-small btn-primary" type="button">SEND</button>
          </div>
        </div>`
          : `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:12px;">
          <div style="background:rgba(14,22,36,0.9); border:1px solid var(--border-cyan); padding:13px; display:flex; flex-direction:column; gap:9px;">
            <div style="font-size:13px; font-weight:700; color:var(--cyan); letter-spacing:0.12em;">HOST NEW SQUAD ROOM</div>
            <label style="font-size:12px; color:var(--muted);">GAME MODE (ALL 8 MODES)</label>
            <select id="mp-mode" class="field-input">
              ${MULTIPLAYER_MODES.map((m) => `<option value="${m.id}">${escapeHtml(m.name)} — ${escapeHtml(m.tagline)}</option>`).join('')}
            </select>
            <label style="font-size:12px; color:var(--muted);">STARTING DIMENSION</label>
            <select id="mp-world" class="field-input">
              ${WORLDS.map((w) => `<option value="${w.id}" ${w.id === 'impact' ? 'selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}
            </select>
            <button id="mp-create" class="btn btn-green" type="button"><span>CREATE LIVE LOBBY</span><span>▶</span></button>
            <button id="mp-quickmatch" class="btn btn-primary" type="button"><span>QUICK MATCH (AUTO-JOIN)</span><span>⚡</span></button>
          </div>
          <div style="background:rgba(14,22,36,0.9); border:1px solid var(--border-amber); padding:13px; display:flex; flex-direction:column; gap:9px;">
            <div style="font-size:13px; font-weight:700; color:var(--amber); letter-spacing:0.12em;">JOIN BY ROOM CODE</div>
            <input id="mp-join-code" class="field-input" maxlength="8" placeholder="ENTER 6-CHAR CODE (e.g. X7K9P2)" style="text-transform:uppercase; letter-spacing:0.14em;" />
            <button id="mp-join-btn" class="btn btn-amber" type="button"><span>JOIN SQUAD</span><span>⚡</span></button>
            <div style="font-size:12px; color:var(--muted); line-height:1.4;">
              Open a second browser tab with the Invite URL or Room Code to play real-time co-op, PvP Arena, or Symbiote Infection together!
            </div>
          </div>
        </div>`
      }
      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">ACTIVE PUBLIC ROOMS (${rooms.length})</div>
      <div style="display:grid; gap:7px;">
        ${
          rooms.length === 0
            ? '<div style="font-size:13px; color:var(--muted); padding:10px; background:rgba(14,22,36,0.7);">No active public rooms yet — create one above to start a live WebSocket lobby!</div>'
            : rooms
                .map(
                  (r) => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:9px 12px; background:rgba(16,24,38,0.88); border:1px solid rgba(255,255,255,0.12);">
                <div>
                  <span style="font-weight:700; color:var(--cyan);">${escapeHtml(r.code)}</span>
                  &bull; <b>${escapeHtml(r.mode.toUpperCase())}</b>
                  &bull; ${escapeHtml(r.world.toUpperCase())}
                  &bull; Host: ${escapeHtml(r.hostName)} (${r.playerCount}/${r.maxPlayers})
                </div>
                ${
                  r.code === snap.roomCode
                    ? `<button class="btn btn-small" disabled style="opacity:0.6;" type="button">IN ROOM</button>`
                    : `<button class="btn btn-small btn-primary mp-quick-join" data-code="${escapeHtml(r.code)}" type="button">JOIN</button>`
                }
              </div>`
                )
                .join('')
        }
      </div>
      <div class="world-grid">
        ${MULTIPLAYER_MODES.map(
          (m) => `
          <div class="world-card" style="border-color:${m.accent}55;">
            <div class="world-name" style="color:${m.accent}; font-size:13px;">${escapeHtml(m.name)}</div>
            <p class="world-desc">${escapeHtml(m.description)}</p>
          </div>`
        ).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());

    document.getElementById('mp-create')?.addEventListener('click', () => {
      const mode = (document.getElementById('mp-mode') as HTMLSelectElement).value as MultiplayerMode;
      const world = (document.getElementById('mp-world') as HTMLSelectElement).value as WorldId;
      this.closeModal();
      this.cb.onCreateRoom(mode, world);
    });
    document.getElementById('mp-quickmatch')?.addEventListener('click', () => {
      const mode = (document.getElementById('mp-mode') as HTMLSelectElement).value as MultiplayerMode;
      const world = (document.getElementById('mp-world') as HTMLSelectElement).value as WorldId;
      this.closeModal();
      this.cb.onQuickMatch(mode, world);
    });
    document.getElementById('mp-join-btn')?.addEventListener('click', () => {
      const code = (document.getElementById('mp-join-code') as HTMLInputElement).value.trim().toUpperCase();
      if (!code) return;
      this.closeModal();
      this.cb.onJoinRoom(code);
    });
    document.getElementById('mp-leave')?.addEventListener('click', () => {
      this.cb.onLeaveRoom();
      void this.openMultiplayerModal();
    });
    document.getElementById('mp-copy-link')?.addEventListener('click', () => {
      if (inviteUrl && navigator.clipboard) {
        void navigator.clipboard.writeText(inviteUrl);
        this.showAlert('INVITE LINK COPIED TO CLIPBOARD', 2.2);
      }
    });
    document.getElementById('mp-sync-btn')?.addEventListener('click', () => {
      const w = (document.getElementById('mp-sync-world') as HTMLSelectElement).value as WorldId;
      this.closeModal();
      this.cb.onSyncSquadWorld(w);
    });
    document.getElementById('mp-chat-send')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-chat-in') as HTMLInputElement;
      const txt = inp.value.trim();
      if (!txt) return;
      this.cb.onSendChat(txt);
      inp.value = '';
      setTimeout(() => void this.openMultiplayerModal(), 160);
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.mp-quick-join').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.code || '';
        this.closeModal();
        this.cb.onJoinRoom(code);
      });
    });
  }

  public async openRealmZeroModal(): Promise<void> {
    const worlds = await this.cb.onFetchCreatorWorlds();
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">REALM ZERO — CREATOR UNIVERSE</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:rgba(98,36,156,0.2); border:1px solid var(--violet); padding:13px;">
        <div>
          <div style="font-size:15px; font-weight:700; color:#d89cff;">FORGE YOUR OWN 3D FRACTURE WORLD</div>
          <div style="font-size:12px; color:var(--muted); margin-top:3px;">Place platforms, towers, relays, jump pads, spawners, hazards, and crystals — then instantly test-play &amp; publish to the community!</div>
        </div>
        <button id="rz-new" class="btn btn-violet" type="button"><span>LAUNCH 3D BUILDER</span><span>▶</span></button>
      </div>
      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">COMMUNITY PUBLISHED WORLDS (${worlds.length})</div>
      <div class="world-grid">
        ${worlds
          .map(
            (bp, i) => `
          <div class="world-card playable" style="border-color:var(--violet);">
            <div class="world-card-top">
              <span class="world-name" style="color:#52f7ff;">${escapeHtml(bp.name)}</span>
              <span class="world-tag tag-live">${escapeHtml(bp.biome.toUpperCase())}</span>
            </div>
            <div style="font-size:12px; color:var(--muted);">By ${escapeHtml(bp.author)} &bull; ${bp.pieces.length} objects &bull; Gravity ${Math.round(bp.gravityScale * 100)}%</div>
            <button class="btn btn-small btn-primary rz-load-btn" data-idx="${i}" type="button">LOAD &amp; PLAY WORLD</button>
          </div>`
          )
          .join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('rz-new')!.addEventListener('click', () => {
      this.closeModal();
      this.cb.onOpenRealmZero();
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.rz-load-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const bp = worlds[idx];
        this.closeModal();
        this.cb.onOpenRealmZero(bp);
      });
    });
  }

  public openPublishRealmModal(): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">PUBLISH TO REALM ZERO</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <p style="font-size:13px; color:var(--muted); margin:0;">Name your custom 3D Fracture arena to publish it to the live Realm Zero Community Browser.</p>
      <input id="rz-pub-name" class="field-input" maxlength="44" value="Vanguard Arena ${Math.floor(Math.random() * 90 + 10)}" />
      <div style="display:flex; justify-content:flex-end; gap:10px;">
        <button id="rz-pub-cancel" class="btn btn-small" type="button">CANCEL</button>
        <button id="rz-pub-go" class="btn btn-small btn-amber" type="button">PUBLISH WORLD</button>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('rz-pub-cancel')!.addEventListener('click', () => this.closeModal());
    document.getElementById('rz-pub-go')!.addEventListener('click', async () => {
      const name = (document.getElementById('rz-pub-name') as HTMLInputElement).value.trim() || 'Custom Fracture World';
      const ok = await this.cb.onPublishCreatorWorld(name);
      this.closeModal();
      this.showAlert(ok ? `PUBLISHED "${name.toUpperCase()}" TO REALM ZERO!` : 'FAILED TO PUBLISH WORLD', 3.0);
    });
  }

  public openCharacterModal(save: SaveData): void {
    const xpNext = save.level * 500;
    const xpPct = Math.min(100, Math.round((save.xp / xpNext) * 100));
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">VANGUARD PROGRESSION &amp; ARMORY</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; background:rgba(14,22,36,0.9); padding:12px; border:1px solid rgba(255,255,255,0.12);">
        <div>
          <div style="font-size:12px; color:var(--cyan); letter-spacing:0.12em;">LEVEL ${save.level} VANGUARD &bull; ${escapeHtml(save.customization.callsign)}</div>
          <div style="font-size:13px; color:var(--muted); margin-top:3px;">XP: ${save.xp} / ${xpNext} (${xpPct}%)</div>
        </div>
        <div style="font-size:12px; color:var(--muted); display:flex; flex-wrap:wrap; gap:10px; align-items:center;">
          <span>Shards: <b style="color:#ffd24c">${save.fractureShards}</b></span>
          <span>Scrap: <b style="color:var(--amber)">${save.salvageScrap}</b></span>
          <span>Bio-Samples: <b style="color:var(--green)">${save.bioSamples}</b></span>
          <span>Biomass: <b style="color:#ff5b84">${save.biomass}</b></span>
          <span>Worlds: <b style="color:var(--cyan)">${save.completedWorlds.length}/8</b></span>
        </div>
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">0. RPG SKILL TREE — AVAILABLE SKILL POINTS: <b style="color:var(--amber);">${save.skillPoints}</b> (EARN BY LEVELING UP OR DEFEATING OPTIONAL WORLD BOSSES)</div>
      <div class="world-grid">
        ${SKILL_TREE_NODES.map((node) => {
          const owned = save.unlockedSkills.includes(node.id);
          const preOk = !node.prereq || save.unlockedSkills.includes(node.prereq);
          const branchColor = node.branch === 'combat' ? '#ff8a2b' : node.branch === 'fracture' ? '#2de2ff' : '#32f59b';
          return `
            <div class="world-card" style="padding:9px; border-color:${owned ? 'var(--green)' : preOk ? branchColor + '88' : 'rgba(255,255,255,0.1)'}; opacity:${owned || preOk ? 1 : 0.55};">
              <div class="world-card-top">
                <span style="font-weight:700; font-size:12px; color:${owned ? 'var(--green)' : branchColor};">${owned ? '✓ ' : ''}${escapeHtml(node.name)}</span>
                <span class="world-tag ${owned ? 'tag-clear' : 'tag-live'}">${owned ? 'UNLOCKED' : `${node.cost} SP`}</span>
              </div>
              <p class="world-desc">${escapeHtml(node.summary)}</p>
              ${
                owned
                  ? `<button class="btn btn-small" disabled style="opacity:0.55;" type="button">ACTIVE PERK</button>`
                  : `<button class="btn btn-small ${preOk ? 'btn-primary' : ''} skill-btn" data-sid="${node.id}" ${!preOk ? 'disabled style="opacity:0.5;"' : ''} type="button">${preOk ? `UNLOCK (${node.cost} SP)` : 'REQUIRES PRIOR NODE'}</button>`
              }
            </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--amber);">A. RANGED WEAPON FORGE &amp; UPGRADES</div>
      <div class="world-grid">
        ${WEAPONS_CATALOG.map((w) => {
          const unlocked = save.unlockedWeapons.includes(w.id);
          const equipped = save.equippedWeapon === w.id;
          const rank = save.weaponRanks[w.id] ?? 1;
          const upCost = getWeaponUpgradeCost(w.id, rank);
          return `
          <div class="world-card" style="padding:10px; border-color:${equipped ? 'var(--cyan)' : 'rgba(255,255,255,0.12)'};">
            <div class="world-card-top">
              <span style="font-weight:700; font-size:13px; color:${equipped ? 'var(--cyan)' : 'var(--text)'};">${escapeHtml(w.name)}</span>
              <span class="world-tag ${equipped ? 'tag-clear' : 'tag-live'}">${unlocked ? `RANK ${rank}/3` : `${w.unlockCost.scrap} SCRAP`}</span>
            </div>
            <p class="world-desc">${escapeHtml(w.description)}</p>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${
                !unlocked
                  ? `<button class="btn btn-small btn-amber w-equip-btn" data-wid="${w.id}" type="button">UNLOCK (${w.unlockCost.scrap} SCRAP)</button>`
                  : equipped
                    ? `<button class="btn btn-small" disabled style="opacity:0.65;" type="button">EQUIPPED</button>`
                    : `<button class="btn btn-small btn-primary w-equip-btn" data-wid="${w.id}" type="button">EQUIP</button>`
              }
              ${
                unlocked && upCost
                  ? `<button class="btn btn-small btn-amber w-up-btn" data-wid="${w.id}" type="button">UPGRADE (${upCost.scrap} SCRAP / ${upCost.shards} SHARDS)</button>`
                  : ''
              }
            </div>
          </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--amber);">A2. ARMOR TIERS &amp; COMBAT FIGHTING STYLES</div>
      <div class="world-grid">
        ${ARMOR_TIERS.map((at) => {
          const owned = save.unlockedArmorTiers.includes(at.id);
          const equipped = (save.customization.armorTier ?? 'recon_jacket') === at.id;
          return `
            <div class="world-card" style="padding:10px; border-color:${equipped ? 'var(--cyan)' : 'rgba(255,255,255,0.12)'};">
              <div class="world-card-top">
                <span style="font-weight:700; font-size:13px; color:${equipped ? 'var(--cyan)' : 'var(--text)'};">${escapeHtml(at.name)}</span>
                <span class="world-tag ${equipped ? 'tag-clear' : 'tag-live'}">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `${at.scrapCost} SCRAP`}</span>
              </div>
              <p class="world-desc">${escapeHtml(at.description)}</p>
              <button class="btn btn-small ${equipped ? '' : 'btn-amber'} armor-btn" data-aid="${at.id}" ${equipped ? 'disabled style="opacity:0.6;"' : ''} type="button">
                ${equipped ? 'ACTIVE ARMOR' : owned ? 'EQUIP ARMOR' : `FORGE (${at.scrapCost} SCRAP / ${at.shardCost} SHARDS)`}
              </button>
            </div>`;
        }).join('')}
      </div>
      <div class="path-grid">
        ${FIGHTING_STYLES.map((fs) => {
          const active = (save.customization.fightingStyle ?? 'balanced') === fs.id;
          return `
            <div class="path-card style-card ${active ? 'active' : ''}" data-style="${fs.id}">
              <div style="font-weight:700; color:var(--amber); font-size:13px;">${escapeHtml(fs.name)}</div>
              <div style="font-size:11px; color:var(--muted);">${escapeHtml(fs.description)}</div>
            </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--green);">B. FIELD SURVIVAL CRAFTING (CURE SERUM &amp; SUPPRESSORS)</div>
      <div class="world-grid">
        ${CRAFT_RECIPES.map((rec) => {
          const owned =
            rec.id === 'cure_serum'
              ? save.cureSerums
              : rec.id === 'suppressor_charge'
                ? save.suppressorCharges
                : save.medInjectors;
          const costParts = [];
          if (rec.cost.bioSamples > 0) costParts.push(`${rec.cost.bioSamples} Bio`);
          if (rec.cost.scrap > 0) costParts.push(`${rec.cost.scrap} Scrap`);
          return `
          <div class="world-card" style="padding:10px; border-color:rgba(50,245,155,0.3);">
            <div class="world-card-top">
              <span style="font-weight:700; font-size:13px; color:var(--green);">${escapeHtml(rec.name)}</span>
              <span class="world-tag tag-clear">OWNED: ${owned}</span>
            </div>
            <p class="world-desc">${escapeHtml(rec.description)}</p>
            <button class="btn btn-small btn-green craft-btn" data-rec="${rec.id}" type="button">CRAFT (${costParts.join(' + ')})</button>
          </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--crimson);">C. SYMBIOTE MUTATION TREE (BIOMASS: ${save.biomass})</div>
      <div class="world-grid">
        ${SYMBIOTE_MUTATIONS.map((m) => {
          const owned = save.symbioteMutations.includes(m.id);
          return `
          <div class="world-card" style="padding:10px; border-color:${owned ? 'var(--crimson)' : 'rgba(255,46,91,0.28)'};">
            <div class="world-card-top">
              <span style="font-weight:700; font-size:13px; color:${owned ? '#ff7a99' : 'var(--text)'};">${owned ? '✓ ' : ''}${escapeHtml(m.name)}</span>
              <span class="world-tag ${owned ? 'tag-clear' : 'tag-live'}">${owned ? 'ACTIVE' : `${m.biomassCost} BIOMASS`}</span>
            </div>
            <p class="world-desc">${escapeHtml(m.description)}</p>
            ${
              owned
                ? `<button class="btn btn-small" disabled style="opacity:0.55;" type="button">MUTATION BONDED</button>`
                : `<button class="btn btn-small mut-btn" data-mut="${m.id}" style="border-color:var(--crimson); color:#ff9ab3;" type="button">EVOLVE (${m.biomassCost} BIOMASS)</button>`
            }
          </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">1. EVOLUTION PATH</div>
      <div class="path-grid">
        ${(['human', 'fractured', 'symbiote'] as EvolutionPath[])
          .map((key) => {
            const p = EVOLUTION_PATHS[key];
            return `
            <div class="path-card ${save.evolutionPath === key ? 'active' : ''}" data-path="${key}">
              <div style="font-weight:700; color:${p.color}; font-size:14px;">${p.name}</div>
              <div style="font-size:12px; color:var(--text);">${p.title}</div>
              <div style="font-size:11px; color:var(--muted);">${p.bonus}</div>
            </div>`;
          })
          .join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">2. FRACTURE ABILITY MASTERY UPGRADES (SPEND SHARDS)</div>
      <div class="world-grid">
        ${ABILITIES.map((ab, idx) => {
          const lvl = save.abilityLevels[idx] ?? 1;
          const cost = getAbilityUpgradeCost(lvl);
          return `
          <div class="world-card" style="padding:10px;">
            <div class="world-card-top">
              <span style="font-weight:700; color:${ab.color}; font-size:13px;">${ab.icon} ${ab.name}</span>
              <span class="world-tag tag-clear">RANK ${lvl}/3</span>
            </div>
            <p class="world-desc">${ab.description}</p>
            ${
              lvl >= 3
                ? `<button class="btn btn-small" disabled style="opacity:0.55;" type="button">MAX MASTERY</button>`
                : `<button class="btn btn-small btn-amber ab-up-btn" data-slot="${idx}" type="button">UPGRADE (${cost} SHARDS)</button>`
            }
          </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">3. ABILITY COMBINATIONS MATRIX</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:8px;">
        ${ABILITY_COMBOS.map(
          (c) => `
          <div style="background:rgba(14,22,36,0.85); border:1px solid ${c.color}66; padding:9px;">
            <div style="font-size:12px; font-weight:700; color:${c.color};">${c.name} (Slot ${c.triggerSlots[0]} → ${c.triggerSlots[1]})</div>
            <div style="font-size:11px; color:var(--muted); margin-top:3px;">${c.description}</div>
          </div>`
        ).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">4. EXO-SUIT, APPEARANCE &amp; PERSONAL QUARTERS CUSTOMIZATION</div>
      <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center;">
        <input id="cust-callsign" class="field-input" maxlength="16" value="${escapeHtml(save.customization.callsign)}" />
        <button id="cust-save-name" class="btn btn-small btn-primary" type="button">SET CALLSIGN</button>
        ${(Object.keys(SUIT_COLORS) as SuitColorId[])
          .map((cid) => {
            const sc = SUIT_COLORS[cid];
            const active = save.customization.suitColor === cid;
            return `<button class="btn btn-small suit-btn" data-suit="${cid}" style="border-color:${sc.accent}; ${active ? `background:${sc.accent}33;` : ''}" type="button">${sc.name}</button>`;
          })
          .join('')}
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
        <span style="font-size:11px; color:var(--muted);">QUARTERS THEME:</span>
        ${HOME_THEMES.map((ht) => {
          const active = (save.customization.homeTheme ?? 'haven_steel') === ht.id;
          return `<button class="btn btn-small home-theme-btn" data-ht="${ht.id}" style="border-color:${ht.accent}; ${active ? `background:${ht.accent}33;` : ''}" type="button">${escapeHtml(ht.name)}</button>`;
        }).join('')}
      </div>
      <div style="font-size:11px; color:var(--amber);">PERSONAL QUARTERS TROPHY DISPLAY (${save.completedWorlds.length}/8 DIMENSIONAL RELICS UNLOCKED)</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:6px;">
        ${HOME_TROPHIES.map((tr) => {
          const unlocked = save.completedWorlds.includes(tr.worldId) || save.unlockedTrophies.includes(tr.id);
          return `
            <div style="padding:7px 9px; background:rgba(14,22,36,0.86); border:1px solid ${unlocked ? tr.color : 'rgba(255,255,255,0.08)'}; opacity:${unlocked ? 1 : 0.45};">
              <div style="font-size:11px; font-weight:700; color:${unlocked ? tr.color : 'var(--muted)'};">${unlocked ? '★ ' : '○ '}${escapeHtml(tr.name)}</div>
              <div style="font-size:10px; color:var(--muted);">${unlocked ? escapeHtml(tr.description) : 'Stabilize ' + tr.worldId.toUpperCase() + ' to unlock'}</div>
            </div>`;
        }).join('')}
      </div>

      <div style="font-size:12px; letter-spacing:0.14em; color:var(--cyan);">5. ACHIEVEMENTS (${save.achievements.length} / ${ACHIEVEMENTS_CATALOG.length})</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:7px;">
        ${ACHIEVEMENTS_CATALOG.map((a) => {
          const done = save.achievements.includes(a.id);
          return `
          <div style="padding:8px 10px; background:rgba(14,22,36,0.86); border:1px solid ${done ? 'var(--green)' : 'rgba(255,255,255,0.1)'};">
            <div style="font-size:12px; font-weight:700; color:${done ? 'var(--green)' : 'var(--text)'};">${done ? '✓ ' : ''}${a.title} (+${a.shards})</div>
            <div style="font-size:11px; color:var(--muted);">${a.desc}</div>
          </div>`;
        }).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    this.modalContent.querySelectorAll<HTMLButtonElement>('.skill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUnlockSkillNode(btn.dataset.sid as SkillNodeId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.4);
        else this.showAlert('SKILL PERK UNLOCKED!', 1.8);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.w-equip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUnlockOrEquipWeapon(btn.dataset.wid as WeaponId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.w-up-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUpgradeWeapon(btn.dataset.wid as WeaponId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.craft-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onCraftItem(btn.dataset.rec as CraftRecipeId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        else this.showAlert('ITEM CRAFTED & EQUIPPED!', 1.8);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.mut-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUnlockMutation(btn.dataset.mut as SymbioteMutationId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        else this.showAlert('SYMBIOTE MUTATION EVOLVED!', 2.2);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLElement>('.path-card').forEach((card) => {
      card.addEventListener('click', () => {
        const p = card.dataset.path as EvolutionPath;
        this.cb.onSelectPath(p);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.ab-up-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUpgradeAbility(Number(btn.dataset.slot));
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        this.openCharacterModal(this.lastSave);
      });
    });
    document.getElementById('cust-save-name')!.addEventListener('click', () => {
      const val = (document.getElementById('cust-callsign') as HTMLInputElement).value;
      this.cb.onUpdateCustomization({ callsign: val });
      this.openCharacterModal(this.lastSave);
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.armor-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.cb.onUnlockOrEquipArmor(btn.dataset.aid as ArmorTierId);
        if (!res.ok && res.reason) this.showAlert(res.reason.toUpperCase(), 2.2);
        else this.showAlert('ARMOR LOADOUT UPDATED!', 1.8);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLElement>('.style-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.cb.onSelectFightingStyle(card.dataset.style as FightingStyleId);
        this.showAlert('FIGHTING STYLE UPDATED!', 1.6);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.home-theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectHomeTheme(btn.dataset.ht as HomeThemeId);
        this.showAlert('PERSONAL QUARTERS THEME APPLIED!', 1.8);
        this.openCharacterModal(this.lastSave);
      });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.suit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUpdateCustomization({ suitColor: btn.dataset.suit as SuitColorId });
        this.openCharacterModal(this.lastSave);
      });
    });
  }

  public openSettingsModal(settings: GameSettings): void {
    const qualities: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra'];
    const difficulties: DifficultyLevel[] = ['story', 'normal', 'hard', 'nightmare'];
    const subSizes: SubtitleSize[] = ['small', 'medium', 'large'];
    const activeDiff = DIFFICULTY_PROFILES[settings.difficulty ?? 'normal'];
    const bindingKeys: Array<keyof KeyBindings> = [
      'forward',
      'backward',
      'left',
      'right',
      'jump',
      'sprint',
      'dodge',
      'block',
      'ranged',
      'attack',
      'interact',
      'purge',
      'suppress',
    ];

    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">DIFFICULTY, ACCESSIBILITY &amp; SYSTEM SETTINGS</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>

      <div style="background:rgba(16,26,42,0.92); border:1px solid var(--border-cyan); padding:11px 13px; display:flex; flex-direction:column; gap:8px;">
        <div style="font-size:11px; letter-spacing:0.15em; color:var(--cyan);">SAVE SLOTS (ACTIVE: SLOT ${this.cb.getActiveSaveSlot()})</div>
        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
          ${([1, 2, 3] as const)
            .map((slot) => {
              const active = this.cb.getActiveSaveSlot() === slot;
              return `<button class="btn btn-small s-slot ${active ? 'btn-primary' : ''}" data-slot="${slot}" type="button">LOAD SLOT ${slot}${active ? ' (ACTIVE)' : ''}</button>`;
            })
            .join('')}
          <button id="s-new-game" class="btn btn-small btn-amber" type="button">NEW GAME IN ACTIVE SLOT</button>
        </div>
      </div>

      <div style="background:rgba(16,26,42,0.92); border:1px solid var(--border-amber); padding:11px 13px; display:flex; flex-direction:column; gap:8px;">
        <div style="font-size:11px; letter-spacing:0.15em; color:var(--amber);">VANGUARD THREAT PROTOCOL — COMBAT &amp; SURVIVAL DIFFICULTY</div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          ${difficulties
            .map((d) => {
              const prof = DIFFICULTY_PROFILES[d];
              const active = (settings.difficulty ?? 'normal') === d;
              return `<button class="btn btn-small s-diff ${active ? 'btn-amber' : ''}" data-d="${d}" type="button">${prof.protocolCode} · ${prof.label}</button>`;
            })
            .join('')}
        </div>
        <div style="font-size:12px; color:#d8e8fa;"><b style="color:var(--amber);">${escapeHtml(activeDiff.protocolCode)} — ${escapeHtml(activeDiff.protocolName)}</b> &bull; ${escapeHtml(activeDiff.threatLabel)} &bull; ${escapeHtml(activeDiff.summary)}</div>
        <div style="font-size:11px; color:var(--muted);">Enemy vitality &times;${activeDiff.enemyHpMult.toFixed(2)} &bull; Incoming damage &times;${activeDiff.enemyDamageMult.toFixed(2)} &bull; Attack telegraph window &times;${activeDiff.telegraphMult.toFixed(2)} &bull; Max simultaneous attackers ${activeDiff.maxSimultaneousAttackers} &bull; Recovery &times;${activeDiff.recoveryMult.toFixed(2)}</div>
      </div>

      <div style="font-size:12px; letter-spacing:0.12em; color:var(--cyan);">ACCESSIBILITY &amp; SUBTITLES</div>
      <div class="setting-row">
        <span>Subtitles &amp; Live Radio Comms Text</span>
        <button id="s-subs" class="btn btn-small" type="button">${settings.subtitlesEnabled ? 'ON' : 'OFF'}</button>
      </div>
      <div class="setting-row">
        <span>Subtitle Size</span>
        <div style="display:flex; gap:6px;">
          ${subSizes
            .map(
              (sz) =>
                `<button class="btn btn-small s-subsize ${(settings.subtitleSize ?? 'medium') === sz ? 'btn-primary' : ''}" data-sz="${sz}" type="button">${sz.toUpperCase()}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="setting-row">
        <span>Dialogue Volume (${Math.round((settings.dialogueVolume ?? 0.85) * 100)}%)</span>
        <input id="s-dlg-vol" type="range" min="0" max="1" step="0.05" value="${settings.dialogueVolume ?? 0.85}" />
      </div>
      <div class="setting-row">
        <span>Music Volume (${Math.round(settings.bgmVolume * 100)}%)</span>
        <input id="s-bgm" type="range" min="0" max="1" step="0.05" value="${settings.bgmVolume}" />
      </div>
      <div class="setting-row">
        <span>Sound Effects Volume (${Math.round(settings.sfxVolume * 100)}%)</span>
        <input id="s-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" />
      </div>
      <div class="setting-row">
        <span>Cinematic Voice-Over (Speech Synthesis)</span>
        <button id="s-vo" class="btn btn-small" type="button">${settings.voiceOverEnabled ? 'ON' : 'OFF'}</button>
      </div>

      <div style="font-size:12px; letter-spacing:0.12em; color:var(--cyan); margin-top:4px;">CAMERA, DISPLAY &amp; GRAPHICS</div>
      <div class="setting-row">
        <span>Camera Sensitivity (${settings.mouseSensitivity.toFixed(1)}x)</span>
        <input id="s-sens" type="range" min="0.4" max="2.2" step="0.1" value="${settings.mouseSensitivity}" />
      </div>
      <div class="setting-row">
        <span>Camera FOV (${settings.fov}°)</span>
        <input id="s-fov" type="range" min="52" max="82" step="2" value="${settings.fov}" />
      </div>
      <div class="setting-row">
        <span>Screen Shake Intensity (${Math.round((settings.screenShakeScale ?? 0.85) * 100)}%)</span>
        <input id="s-shake" type="range" min="0" max="1" step="0.05" value="${settings.screenShakeScale ?? 0.85}" />
      </div>
      <div class="setting-row">
        <span>Display Brightness (${Math.round((settings.brightness ?? 1.02) * 100)}%)</span>
        <input id="s-bright" type="range" min="0.75" max="1.35" step="0.03" value="${settings.brightness ?? 1.02}" />
      </div>
      <div class="setting-row">
        <span>Graphics Quality Preset</span>
        <div style="display:flex; gap:6px;">
          ${qualities
            .map(
              (q) =>
                `<button class="btn btn-small s-qual ${settings.graphicsQuality === q ? 'btn-primary' : ''}" data-q="${q}" type="button">${q.toUpperCase()}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="setting-row">
        <span>Bloom Post-Processing</span>
        <button id="s-bloom" class="btn btn-small" type="button">${settings.bloomEnabled ? 'ENABLED' : 'OFF'}</button>
      </div>
      <div class="setting-row">
        <span>Motion Blur (Sprint &amp; Dash Peripheral)</span>
        <button id="s-mblur" class="btn btn-small" type="button">${settings.motionBlurEnabled ? 'ON' : 'OFF'}</button>
      </div>

      <div style="font-size:12px; letter-spacing:0.12em; color:var(--cyan); margin-top:4px;">KEY REMAPPING (CLICK A BINDING THEN PRESS ANY KEY)</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:6px;">
        ${bindingKeys
          .map(
            (k) => `
          <button class="btn btn-small key-bind-btn" data-k="${k}" type="button">
            <span>${k.toUpperCase()}</span><span style="color:var(--cyan);">${escapeHtml(settings.keyBindings[k])}</span>
          </button>`
          )
          .join('')}
      </div>
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
        <div style="display:flex; gap:8px;">
          <button id="s-export" class="btn btn-small" type="button">EXPORT SAVE</button>
          <button id="s-import-toggle" class="btn btn-small" type="button">IMPORT SAVE</button>
          <button id="s-reset" class="btn btn-small" style="border-color:var(--crimson); color:#ff7a99;" type="button">RESET SAVE</button>
        </div>
        <button id="s-done" class="btn btn-small btn-primary" type="button">SAVE &amp; CLOSE</button>
      </div>
      <div id="s-import-box" class="hidden" style="display:flex; flex-direction:column; gap:6px;">
        <textarea id="s-import-text" class="field-input" rows="3" placeholder="Paste exported AfterZero save JSON here..."></textarea>
        <button id="s-import-apply" class="btn btn-small btn-amber" type="button">APPLY IMPORTED SAVE</button>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('s-done')!.addEventListener('click', () => this.closeModal());
    this.modalContent.querySelectorAll<HTMLButtonElement>('.s-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slot) as 1 | 2 | 3;
        this.cb.onSwitchSaveSlot(slot);
        this.closeModal();
      });
    });
    document.getElementById('s-new-game')?.addEventListener('click', () => {
      this.cb.onStartNewGameInSlot(this.cb.getActiveSaveSlot());
      this.closeModal();
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.s-diff').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.d as DifficultyLevel;
        this.cb.onUpdateSettings({ difficulty: d });
        this.openSettingsModal(this.lastSave.settings);
      });
    });
    document.getElementById('s-subs')!.addEventListener('click', (e) => {
      const next = !this.lastSave.settings.subtitlesEnabled;
      this.cb.onUpdateSettings({ subtitlesEnabled: next });
      (e.target as HTMLButtonElement).textContent = next ? 'ON' : 'OFF';
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.s-subsize').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sz = btn.dataset.sz as SubtitleSize;
        this.cb.onUpdateSettings({ subtitleSize: sz });
        this.openSettingsModal(this.lastSave.settings);
      });
    });
    document.getElementById('s-dlg-vol')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ dialogueVolume: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-bgm')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ bgmVolume: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-sfx')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ sfxVolume: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-sens')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ mouseSensitivity: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-fov')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ fov: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-shake')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ screenShakeScale: Number((e.target as HTMLInputElement).value) });
    });
    document.getElementById('s-bright')!.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ brightness: Number((e.target as HTMLInputElement).value) });
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.s-qual').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.q as GraphicsQuality;
        this.cb.onUpdateSettings({ graphicsQuality: q });
        this.openSettingsModal(this.lastSave.settings);
      });
    });
    document.getElementById('s-bloom')!.addEventListener('click', (e) => {
      const next = !this.lastSave.settings.bloomEnabled;
      this.cb.onUpdateSettings({ bloomEnabled: next });
      (e.target as HTMLButtonElement).textContent = next ? 'ENABLED' : 'OFF';
    });
    document.getElementById('s-mblur')!.addEventListener('click', (e) => {
      const next = !this.lastSave.settings.motionBlurEnabled;
      this.cb.onUpdateSettings({ motionBlurEnabled: next });
      (e.target as HTMLButtonElement).textContent = next ? 'ON' : 'OFF';
    });
    document.getElementById('s-vo')!.addEventListener('click', (e) => {
      const next = !this.lastSave.settings.voiceOverEnabled;
      this.cb.onUpdateSettings({ voiceOverEnabled: next });
      (e.target as HTMLButtonElement).textContent = next ? 'ON' : 'OFF';
    });
    this.modalContent.querySelectorAll<HTMLButtonElement>('.key-bind-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.k as keyof KeyBindings;
        btn.lastElementChild!.textContent = 'PRESS KEY...';
        const handler = (ev: KeyboardEvent) => {
          ev.preventDefault();
          ev.stopPropagation();
          window.removeEventListener('keydown', handler, true);
          const nextBindings = { ...this.lastSave.settings.keyBindings, [action]: ev.code };
          this.cb.onUpdateSettings({ keyBindings: nextBindings });
          this.openSettingsModal(this.lastSave.settings);
        };
        window.addEventListener('keydown', handler, true);
      });
    });
    document.getElementById('s-export')!.addEventListener('click', () => {
      const json = this.cb.onExportSave();
      const box = document.getElementById('s-import-box')!;
      box.classList.remove('hidden');
      (document.getElementById('s-import-text') as HTMLTextAreaElement).value = json;
      if (navigator.clipboard) void navigator.clipboard.writeText(json);
      this.showAlert('SAVE JSON COPIED TO CLIPBOARD', 2.4);
    });
    document.getElementById('s-import-toggle')!.addEventListener('click', () => {
      document.getElementById('s-import-box')!.classList.toggle('hidden');
    });
    document.getElementById('s-import-apply')!.addEventListener('click', () => {
      const raw = (document.getElementById('s-import-text') as HTMLTextAreaElement).value;
      const res = this.cb.onImportSave(raw);
      this.showAlert(res.ok ? 'SAVE DATA IMPORTED!' : res.reason ?? 'INVALID SAVE JSON', 2.6);
      if (res.ok) this.closeModal();
    });
    document.getElementById('s-reset')!.addEventListener('click', () => {
      this.cb.onResetSave();
      this.closeModal();
    });
  }

  public openPauseModal(world: WorldId): void {
    const meta = WORLDS.find((w) => w.id === world);
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">PAUSED — ${escapeHtml(meta?.name ?? world.toUpperCase())}</h2>
      </div>
      <div style="display:grid; gap:9px; max-width:360px; margin:0 auto; width:100%;">
        <button id="p-resume" class="btn btn-primary" type="button"><span>RESUME</span><span>▶</span></button>
        <button id="p-worlds" class="btn btn-amber" type="button"><span>DIMENSION SELECT (8 WORLDS)</span><span>⚡</span></button>
        ${world !== 'multiverse_hub' ? `<button id="p-hub" class="btn btn-primary" type="button"><span>THE MULTIVERSE HUB</span><span>⬡</span></button>` : ''}
        ${world !== 'haven' ? `<button id="p-haven" class="btn" type="button"><span>RETURN TO LAST HAVEN</span><span>⌂</span></button>` : ''}
        <button id="p-mp" class="btn btn-green" type="button"><span>MULTIPLAYER OPS</span><span>LIVE</span></button>
        <button id="p-rz" class="btn btn-violet" type="button"><span>REALM ZERO CREATOR</span><span>BUILD</span></button>
        <button id="p-char" class="btn" type="button"><span>FORGE, CRAFTING &amp; SYMBIOTE</span><span>LVL</span></button>
        <button id="p-codex" class="btn" type="button"><span>LORE CODEX &amp; SIDE CONTRACTS</span><span>LORE</span></button>
        <button id="p-settings" class="btn" type="button"><span>SETTINGS</span><span>⚙</span></button>
        <button id="p-menu" class="btn" type="button"><span>MAIN MENU</span><span>✕</span></button>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('p-resume')!.addEventListener('click', () => this.cb.onResume());
    document.getElementById('p-worlds')!.addEventListener('click', () => this.openWorldsModal());
    document.getElementById('p-hub')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onDeployWorld('multiverse_hub');
    });
    document.getElementById('p-haven')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onPlayHaven();
    });
    document.getElementById('p-mp')!.addEventListener('click', () => void this.openMultiplayerModal());
    document.getElementById('p-rz')!.addEventListener('click', () => void this.openRealmZeroModal());
    document.getElementById('p-char')!.addEventListener('click', () => this.openCharacterModal(this.lastSave));
    document.getElementById('p-codex')!.addEventListener('click', () => this.openCodexModal());
    document.getElementById('p-settings')!.addEventListener('click', () => this.openSettingsModal(this.lastSave.settings));
    document.getElementById('p-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());
  }

  public openEndModal(
    victory: boolean,
    worldId: WorldId,
    score: number,
    relays: number,
    relaysTotal: number
  ): void {
    const meta = WORLDS.find((w) => w.id === worldId);
    const narrative =
      worldId !== 'haven' && worldId !== 'multiverse_hub' && worldId !== 'realm_zero'
        ? CHAPTER_NARRATIVES[worldId as PlayableDimensionId]
        : null;
    const isFinal = victory && worldId === 'singularity';
    const nextDim =
      victory && worldId !== 'haven' && worldId !== 'multiverse_hub' && worldId !== 'realm_zero'
        ? getNextDimension(worldId as PlayableDimensionId)
        : null;
    const nextDimPlan = nextDim ? CHAPTER_PLANS[nextDim] : null;
    const ending = isFinal ? resolveCampaignEnding(this.lastSave.storyChoices, this.lastSave.evolutionPath) : null;

    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title" style="color:${victory ? 'var(--green)' : 'var(--crimson)'}">
          ${victory ? `${escapeHtml(meta?.name ?? 'DIMENSION')} STABILIZED` : 'VANGUARD FALLEN'}
        </h2>
      </div>
      <p style="font-size:14px; color:var(--muted); margin:0; line-height:1.5;">
        ${
          victory
            ? `${escapeHtml(meta?.bossName ?? 'Apex Threat')} has been shattered and the dimensional Fracture Relays are locked in resonance.`
            : 'The dimension’s hazards and hostile forces overwhelmed your exo-rig. Recalibrate your Fracture conduits and redeploy.'
        }
      </p>
      <div style="display:flex; gap:16px; flex-wrap:wrap; background:rgba(14,22,36,0.92); padding:12px; border:1px solid rgba(255,255,255,0.12);">
        <div>MISSION SCORE: <b style="color:var(--amber)">${score}</b></div>
        <div>STORYLINES COMPLETED: <b style="color:var(--cyan)">${this.lastSave.completedQuests.length} / ${OPEN_WORLD_QUESTS.length}</b></div>
        <div>WORLDS CLEARED: <b style="color:var(--green)">${this.lastSave.completedWorlds.length} / 8</b></div>
      </div>
      ${
        victory && narrative
          ? `
        <div style="background:rgba(18,28,46,0.94); border:1px solid var(--border-amber); padding:12px; display:flex; flex-direction:column; gap:8px;">
          <div style="font-size:12px; color:var(--amber); letter-spacing:0.14em;">BRANCHING STORY DECISION</div>
          <div style="font-size:14px; font-weight:700;">${escapeHtml(narrative.victoryChoice.question)}</div>
          <div style="display:grid; gap:6px;">
            ${narrative.victoryChoice.options
              .map(
                (opt) => `
              <button class="btn btn-small story-choice-btn" data-choice="${opt.path}" type="button">
                <span>${escapeHtml(opt.label)}</span>
                <span style="font-size:10px; color:var(--muted);">${escapeHtml(opt.consequence)}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>`
          : ''
      }
      ${
        ending
          ? `
        <div style="background:rgba(16,58,44,0.45); border:1px solid var(--green); padding:13px;">
          <div style="font-size:12px; color:var(--green); letter-spacing:0.16em;">CAMPAIGN FINALE UNLOCKED</div>
          <div style="font-size:18px; font-weight:700; margin:4px 0;">${escapeHtml(ending.title)}</div>
          <div style="font-size:13px; color:var(--text); line-height:1.5;">${escapeHtml(ending.epilogue)}</div>
        </div>`
          : ''
      }
      <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
        ${nextDimPlan ? `<button id="end-next-chapter" class="btn btn-green" type="button">ADVANCE TO CH. ${nextDimPlan.chapterNumber}: ${escapeHtml(nextDimPlan.worldId.toUpperCase())} ▶</button>` : ''}
        <button id="end-worlds" class="btn btn-violet" type="button">DIMENSION SELECT</button>
        <button id="end-retry" class="btn btn-amber" type="button">${victory ? 'REPLAY WORLD' : 'RETRY MISSION'}</button>
        <button id="end-haven" class="btn btn-primary" type="button">RETURN TO LAST HAVEN</button>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalContent.querySelectorAll<HTMLButtonElement>('.story-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (worldId !== 'haven' && worldId !== 'multiverse_hub' && worldId !== 'realm_zero') {
          const choice = btn.dataset.choice as EvolutionPath;
          this.cb.onSelectStoryChoice(worldId as PlayableDimensionId, choice);
          this.showAlert(`STORY ALIGNMENT UPDATED: ${choice.toUpperCase()}`, 2.6);
          btn.style.borderColor = 'var(--green)';
        }
      });
    });
    document.getElementById('end-next-chapter')?.addEventListener('click', () => {
      if (nextDim) {
        this.closeModal();
        this.cb.onDeployWorld(nextDim);
      }
    });
    document.getElementById('end-worlds')!.addEventListener('click', () => this.openWorldsModal());
    document.getElementById('end-retry')!.addEventListener('click', () => {
      this.closeModal();
      this.cb.onRetryWorld();
    });
    document.getElementById('end-haven')!.addEventListener('click', () => {
      this.closeModal();
      this.cb.onPlayHaven();
    });
  }

  public updateHud(data: {
    dt: number;
    world: WorldId;
    missionPhase: MissionPhase;
    hp: number;
    maxHp: number;
    stamina: number;
    energy: number;
    infection: number;
    infectionStage: InfectionStage;
    weaponHeat: number;
    weaponOverheated: boolean;
    symCooldowns: [number, number, number, number];
    envMeter: number;
    envLabel: string;
    showEnvMeter: boolean;
    surgeActive: boolean;
    shieldActive: boolean;
    score: number;
    relaysStabilized: number;
    relaysTotal: number;
    cooldowns: number[];
    compassDir: string;
    compassTargetText: string;
    interactText: string | null;
    relayProgress: number | null;
    bossActive: boolean;
    bossName: string;
    bossHp: number;
    bossMaxHp: number;
    mpRoomCode: string | null;
    mpMode: MultiplayerMode;
    mpCount: number;
    mpMatch: MultiplayerMatchState | null;
    districtLabel?: string;
    timeWeatherLabel?: string;
  }): void {
    if (this.alertTimer > 0) {
      this.alertTimer -= data.dt;
      if (this.alertTimer <= 0) this.alertBanner.classList.add('hidden');
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= data.dt;
      if (this.comboTimer <= 0) this.comboBanner.classList.add('hidden');
    }
    if (this.whisperTimer > 0) {
      this.whisperTimer -= data.dt;
      if (this.whisperTimer <= 0) this.whisperBanner.classList.add('hidden');
    }
    if (this.commsTimer > 0) {
      this.commsTimer -= data.dt;
      if (this.commsTimer <= 0) this.advanceCommsQueue();
    }

    const hpPct = Math.max(0, Math.min(100, (data.hp / data.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpVal.textContent = `${Math.ceil(data.hp)} / ${data.maxHp}`;

    this.stamFill.style.width = `${Math.max(0, Math.min(100, data.stamina))}%`;
    this.stamVal.textContent = `${Math.round(data.stamina)}`;

    this.energyFill.style.width = `${Math.max(0, Math.min(100, data.energy))}%`;
    this.energyVal.textContent = `${Math.round(data.energy)}`;

    this.weaponHeatFill.style.width = `${Math.max(0, Math.min(100, data.weaponHeat))}%`;
    this.weaponHeatFill.style.background = data.weaponOverheated
      ? '#ff2e5b'
      : 'linear-gradient(90deg, #2de2ff, #ff8a2b, #ff2e5b)';

    this.infFill.style.width = `${Math.max(0, Math.min(100, data.infection))}%`;
    const stageNames = ['CLEAN', 'STAGE 1: CONTACT', 'STAGE 2: TRANSFORM', 'STAGE 3: CORRUPTION', 'STAGE 4: FULL CONVERSION'];
    this.infStageLabel.textContent = `INFECTION: ${stageNames[data.infectionStage]}`;
    this.infStageLabel.style.color =
      data.infectionStage >= 3 ? '#ff4772' : data.infectionStage >= 1 ? '#d07aff' : '#93a9c4';
    this.infVal.textContent = `${Math.round(data.infection)}% [C CURE/PURGE]`;

    // Symbiote Active Abilities Bar (slides in at Stage 2+)
    this.symbioteBar.classList.toggle('hidden', data.infectionStage < 2);
    if (data.infectionStage >= 2) {
      for (let i = 0; i < this.symSlots.length; i++) {
        const def = SYMBIOTE_ABILITIES[i];
        const locked = data.infectionStage < def.requiredStage;
        const cd = data.symCooldowns[i] ?? 0;
        this.symSlots[i].classList.toggle('locked', locked);
        this.symSlots[i].classList.toggle('on-cd', !locked && cd > 0);
        if (!locked && cd > 0.05) {
          this.symCdMasks[i].textContent = `${cd.toFixed(1)}s`;
          this.symCdMasks[i].classList.remove('hidden');
        } else {
          this.symCdMasks[i].classList.add('hidden');
        }
      }
    }

    this.envBarRow.classList.toggle('hidden', !data.showEnvMeter);
    if (data.showEnvMeter) {
      this.envLabel.textContent = data.envLabel;
      this.envVal.textContent = `${Math.round(data.envMeter)}%`;
      this.envFill.style.width = `${Math.max(0, Math.min(100, data.envMeter))}%`;
      this.envFill.style.background =
        data.envMeter < 30 ? 'linear-gradient(90deg, #ff2e5b, #ff8a2b)' : 'linear-gradient(90deg, #2de2ff, #32f59b)';
    }

    const infOpacity =
      data.infectionStage === 4 ? 0.92 : data.infectionStage === 3 ? 0.62 : data.infectionStage === 2 ? 0.28 : 0;
    this.infVignette.style.opacity = String(infOpacity);
    this.surgeVignette.style.opacity = data.surgeActive ? '0.85' : '0';

    const briefing = getMissionBriefing(
      data.world,
      data.missionPhase,
      data.relaysStabilized,
      data.relaysTotal,
      this.lastSave?.campaignChapter ?? 1,
      data.districtLabel,
      this.lastSave?.completedQuests ?? [],
      this.lastSave?.questStepProgress ?? {}
    );
    this.worldLabel.textContent = briefing.chapterLabel;
    this.objTitle.textContent = briefing.missionTitle;
    this.objSub.textContent = briefing.storyContext;
    this.objTask.textContent = briefing.activeTask;
    if (briefing.hint) {
      this.objHint.textContent = briefing.hint;
      this.objHint.classList.remove('hidden');
    } else {
      this.objHint.classList.add('hidden');
    }

    if (data.missionPhase === 'prologue_training') {
      this.waveTag.textContent = 'PROLOGUE';
    } else if (data.missionPhase === 'prologue_breach') {
      this.waveTag.textContent = 'BREACH ALERT!';
    } else if (data.missionPhase === 'prologue_evidence') {
      this.waveTag.textContent = 'PROLOGUE FINALE';
    } else if (data.world === 'haven') {
      this.waveTag.textContent = data.infectionStage >= 3 ? 'QUARANTINE ALERT!' : 'SANCTUARY';
    } else if (data.world === 'multiverse_hub') {
      this.waveTag.textContent = 'CONVERGENCE';
    } else if (data.world === 'realm_zero') {
      this.waveTag.textContent = data.missionPhase === 'creator_build' ? 'BUILD MODE' : 'PLAY TEST';
    } else if (data.missionPhase === 'chapter_arrival') {
      this.waveTag.textContent = 'INVESTIGATE';
    } else if (data.missionPhase === 'chapter_explore') {
      // Story-driven chapters: show storyline act progress instead of the old relay counter.
      const dimQuests = getQuestsForWorld(data.world as PlayableDimensionId).filter((q) => q.category === 'main_arc');
      const doneMain = dimQuests.filter((q) => this.lastSave?.completedQuests?.includes(q.id)).length;
      this.waveTag.textContent = `STORY ${doneMain}/${dimQuests.length}`;
    } else if (data.missionPhase === 'impact_boss') {
      this.waveTag.textContent = 'BOSS ENCOUNTER';
    } else if (data.missionPhase === 'chorus_boss') {
      this.waveTag.textContent = 'FINAL BOSS';
    } else if (data.missionPhase === 'chapter_gateway') {
      this.waveTag.textContent = 'GATEWAY OPEN';
    } else if (data.missionPhase === 'world_collapse') {
      this.waveTag.textContent = 'COLLAPSING!';
    } else {
      this.waveTag.textContent = 'VICTORY';
    }

    this.compassHeading.textContent = data.compassDir;
    this.compassTarget.textContent = data.compassTargetText;
    if (data.timeWeatherLabel) {
      this.timeWeatherEl.textContent = data.timeWeatherLabel;
    }
    this.scoreEl.textContent = String(Math.floor(data.score));

    // Multiplayer status pill + live match HUD banner
    if (data.mpRoomCode) {
      this.mpPill.classList.remove('hidden');
      this.mpPill.textContent = `SQUAD ${data.mpRoomCode} • ${data.mpMode.replace('_', ' ').toUpperCase()} • ${data.mpCount} ONLINE`;
      if (data.mpMatch) {
        const m = data.mpMatch;
        const mins = Math.floor(Math.max(0, m.timeRemainingSec) / 60);
        const secs = String(Math.floor(Math.max(0, m.timeRemainingSec) % 60)).padStart(2, '0');
        let line = '';
        if (m.winnerText) {
          line = `${m.winnerText}`;
        } else if (m.mode === 'symbiote_infection') {
          line = `INFECTION ROUND ${m.round} • SURVIVORS: ${m.survivorsAlive} | INFECTED: ${m.infectedCount} • ${mins}:${secs}${m.cureCratePos ? ' • CURE CRATE DROPPED!' : ''}`;
        } else if (m.mode === 'faction_wars') {
          line = `FACTION WARS • VANGUARD ${m.vanguardScore} vs SYNDICATE ${m.syndicateScore} • ${mins}:${secs}`;
        } else if (m.mode === 'fracture_arena') {
          line = `FRACTURE ARENA PvP • FIRST TO 10 KILLS • ${mins}:${secs}`;
        } else if (m.mode === 'survival_coop') {
          line = `SURVIVAL CO-OP • WAVE ${m.wave} • ${data.mpCount} VANGUARDS`;
        }
        if (line) {
          this.mpMatchBanner.textContent = line;
          this.mpMatchBanner.classList.remove('hidden');
        } else {
          this.mpMatchBanner.classList.add('hidden');
        }
      } else {
        this.mpMatchBanner.classList.add('hidden');
      }
    } else {
      this.mpPill.classList.add('hidden');
      this.mpMatchBanner.classList.add('hidden');
    }

    // Boss bar
    this.bossBarWrap.classList.toggle('hidden', !data.bossActive);
    if (data.bossActive && data.bossMaxHp > 0) {
      this.bossNameLabel.textContent = data.bossName;
      const bp = Math.max(0, Math.min(100, (data.bossHp / data.bossMaxHp) * 100));
      this.bossBarFill.style.width = `${bp}%`;
      this.bossHpText.textContent = `${Math.ceil(bp)}%`;
    }

    // Interact prompt
    if (data.interactText) {
      this.interactPrompt.textContent = data.interactText;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    // Relay progress bar
    if (data.relayProgress !== null) {
      this.relayWrap.classList.remove('hidden');
      this.relayFill.style.width = `${Math.round(data.relayProgress * 100)}%`;
    } else {
      this.relayWrap.classList.add('hidden');
    }

    // Ability cooldowns
    for (let i = 0; i < this.abilitySlots.length; i++) {
      const cd = data.cooldowns[i] ?? 0;
      const slot = this.abilitySlots[i];
      const mask = this.abilityCdMasks[i];
      const noEnergy = data.energy < ABILITIES[i].energyCost;
      slot.classList.toggle('on-cd', cd > 0 || noEnergy);
      slot.classList.toggle(
        'active-buff',
        (i === 5 && data.shieldActive) || (i === 7 && data.surgeActive)
      );
      if (cd > 0.05) {
        mask.textContent = `${cd.toFixed(1)}s`;
        mask.classList.remove('hidden');
      } else {
        mask.classList.add('hidden');
      }
    }
  }
}
