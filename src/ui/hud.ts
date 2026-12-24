import { ABILITIES, COMMANDER_DIALOGUE, EVOLUTION_PATHS, STORY_CHAPTERS, WORLDS } from '../core/data.js';
import type { EvolutionPath, GameSettings, InfectionStage, MissionPhase, SaveData, WorldId } from '../types.js';

export interface HudCallbacks {
  onPlayHaven: () => void;
  onDeployImpact: () => void;
  onSelectPath: (path: EvolutionPath) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onToggleMute: () => boolean;
  onPause: () => void;
  onResume: () => void;
  onReturnToMenu: () => void;
  onRetryImpact: () => void;
  onCastAbility: (slot: number) => void;
  onInteractClick: () => void;
  onUiClick: () => void;
}

export class HudManager {
  private loadingGate = document.getElementById('loading-gate')!;
  private mainMenu = document.getElementById('main-menu')!;
  private hud = document.getElementById('hud')!;
  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalContent = document.getElementById('modal-content')!;
  private dialogueBox = document.getElementById('dialogue-box')!;

  private infVignette = document.getElementById('infection-vignette')!;
  private damageFlash = document.getElementById('damage-flash')!;
  private surgeVignette = document.getElementById('surge-vignette')!;

  private crosshair = document.getElementById('crosshair')!;
  private alertBanner = document.getElementById('alert-banner')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private relayWrap = document.getElementById('relay-progress-wrap')!;
  private relayFill = document.getElementById('relay-fill')!;
  private bossBarWrap = document.getElementById('boss-bar-wrap')!;
  private bossBarFill = document.getElementById('boss-bar-fill')!;
  private bossHpText = document.getElementById('boss-hp-text')!;

  private hpFill = document.getElementById('hp-fill')!;
  private hpVal = document.getElementById('hp-val')!;
  private stamFill = document.getElementById('stam-fill')!;
  private stamVal = document.getElementById('stam-val')!;
  private energyFill = document.getElementById('energy-fill')!;
  private energyVal = document.getElementById('energy-val')!;
  private infFill = document.getElementById('inf-fill')!;
  private infVal = document.getElementById('inf-val')!;
  private infStageLabel = document.getElementById('inf-stage-label')!;

  private worldLabel = document.getElementById('hud-world-label')!;
  private objTitle = document.getElementById('hud-obj-title')!;
  private objSub = document.getElementById('hud-obj-sub')!;
  private compassHeading = document.getElementById('compass-heading')!;
  private compassTarget = document.getElementById('compass-target')!;
  private waveTag = document.getElementById('hud-wave-tag')!;
  private scoreEl = document.getElementById('hud-score')!;
  private levelEl = document.getElementById('hud-level')!;
  private muteBtn = document.getElementById('hud-btn-mute')!;

  private abilitySlots: HTMLElement[] = [];
  private abilityCdMasks: HTMLElement[] = [];

  private dialogueIndex = 0;
  private alertTimer = 0;
  private cb: HudCallbacks;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    this.buildAbilityBar();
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
    for (const ab of ABILITIES) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'ability-slot';
      slot.title = `${ab.name} (${ab.energyCost} Energy): ${ab.description}`;
      slot.innerHTML = `
        <span class="ab-key">${ab.keyLabel}</span>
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
    }
  }

  private bindStaticButtons(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onPlayHaven();
    });
    document.getElementById('btn-quick-impact')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onDeployImpact();
    });
    document.getElementById('btn-story')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openStoryModal();
    });
    document.getElementById('btn-worlds')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openWorldsModal();
    });
    document.getElementById('btn-character')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openCharacterModal(this.lastSave);
    });
    document.getElementById('btn-settings')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.openSettingsModal(this.lastSave.settings);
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
      this.closeDialogue();
      this.cb.onDeployImpact();
    });
    document.getElementById('dlg-close')!.addEventListener('click', () => {
      this.cb.onUiClick();
      this.closeDialogue();
    });
  }

  private lastSave!: SaveData;

  public setSaveData(save: SaveData): void {
    this.lastSave = save;
    const ml = document.getElementById('menu-level');
    if (ml) ml.textContent = String(save.level);
    const mh = document.getElementById('menu-highscore');
    if (mh) mh.textContent = String(save.highScore);
    this.levelEl.textContent = String(save.level);
    this.muteBtn.textContent = save.settings.muted ? 'SFX: OFF' : 'SFX: ON';
  }

  public setReady(): void {
    this.loadingGate.setAttribute('data-gate', 'ready');
    this.loadingGate.classList.add('hidden');
  }

  private menuVisible = false;

  public showMainMenu(): void {
    this.menuVisible = true;
    this.modalBackdrop.classList.add('hidden');
    this.closeDialogue();
    this.hud.classList.add('hidden');
    this.crosshair.classList.add('hidden');
    this.mainMenu.classList.remove('hidden');
  }

  public showGameplayHud(): void {
    this.menuVisible = false;
    this.modalBackdrop.classList.add('hidden');
    this.mainMenu.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.crosshair.classList.remove('hidden');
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

  public openDialogue(): void {
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const textEl = document.getElementById('dlg-text')!;
    const nextBtn = document.getElementById('dlg-next')!;
    const deployBtn = document.getElementById('dlg-deploy')!;
    textEl.textContent = COMMANDER_DIALOGUE[this.dialogueIndex];
    const isLast = this.dialogueIndex >= COMMANDER_DIALOGUE.length - 1;
    nextBtn.classList.toggle('hidden', isLast);
    deployBtn.classList.toggle('hidden', !isLast);
  }

  public advanceDialogue(): void {
    if (this.dialogueIndex < COMMANDER_DIALOGUE.length - 1) {
      this.dialogueIndex++;
      this.renderDialogueLine();
    } else {
      this.closeDialogue();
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

  public openStoryModal(): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">THE AFTERZERO CHRONICLES</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="background: rgba(255,138,43,0.12); border: 1px solid var(--border-amber); padding: 14px;">
        <div style="font-size: 12px; letter-spacing: 0.16em; color: var(--amber);">ACTIVE MISSION // WORLD 1: IMPACT</div>
        <h3 style="margin: 6px 0 8px; font-size: 20px;">CHAPTER 1: THE FALLING WORLD</h3>
        <p style="margin: 0 0 12px; font-size: 14px; color: var(--muted); line-height: 1.5;">
          Orbital debris and Symbiote spores have torn open World 1: IMPACT. Deploy from The Last Haven, stabilize the three Fracture Relays across the ruined megacity while surviving dynamic meteor showers, and eliminate the Colossal Symbiote Behemoth emerging from the central crater.
        </p>
        <button id="m-launch-ch1" class="btn btn-amber" type="button"><span>LAUNCH CHAPTER 1: IMPACT</span><span>&#9889;</span></button>
      </div>
      <div style="display:grid; gap:8px;">
        ${STORY_CHAPTERS.map(
          (c) => `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:rgba(16,24,38,0.8); border:1px solid rgba(255,255,255,0.1);">
            <span style="font-size:14px; font-weight:700;">${c.title}</span>
            <span class="world-tag ${c.status === 'ACTIVE MISSION' ? 'tag-live' : 'tag-soon'}">${c.status}</span>
          </div>`
        ).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('m-launch-ch1')!.addEventListener('click', () => {
      this.closeModal();
      this.cb.onDeployImpact();
    });
  }

  public openWorldsModal(): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">FRACTURE DIMENSIONS</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div class="world-grid">
        ${WORLDS.map(
          (w) => `
          <div class="world-card ${w.status !== 'upcoming' ? 'playable' : ''}">
            <div class="world-card-top">
              <span class="world-name" style="color:${w.accent}">${w.name}</span>
              <span class="world-tag ${w.status !== 'upcoming' ? 'tag-live' : 'tag-soon'}">
                ${w.status === 'hub' ? 'HUB' : w.status === 'playable' ? 'PLAYABLE' : 'UPCOMING'}
              </span>
            </div>
            <div style="font-size:12px; color:#d8e6f8;">${w.subtitle} &bull; ${w.catastrophe}</div>
            <p class="world-desc">${w.description}</p>
            ${
              w.id === 'haven'
                ? `<button class="btn btn-small btn-primary w-go" data-world="haven" type="button">ENTER HUB</button>`
                : w.id === 'impact'
                  ? `<button class="btn btn-small btn-amber w-go" data-world="impact" type="button">DEPLOY</button>`
                  : `<button class="btn btn-small" disabled style="opacity:0.45; cursor:not-allowed;" type="button">LOCKED DIMENSION</button>`
            }
          </div>`
        ).join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    this.modalContent.querySelectorAll<HTMLButtonElement>('.w-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.world;
        this.closeModal();
        if (wid === 'haven') this.cb.onPlayHaven();
        else if (wid === 'impact') this.cb.onDeployImpact();
      });
    });
  }

  public openCharacterModal(save: SaveData): void {
    const xpNext = save.level * 500;
    const xpPct = Math.min(100, Math.round((save.xp / xpNext) * 100));
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">VANGUARD PROGRESSION</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:14px; justify-content:space-between; background:rgba(14,22,36,0.85); padding:14px; border:1px solid rgba(255,255,255,0.12);">
        <div>
          <div style="font-size:12px; color:var(--cyan); letter-spacing:0.12em;">LEVEL ${save.level} VANGUARD</div>
          <div style="font-size:14px; color:var(--muted); margin-top:4px;">XP: ${save.xp} / ${xpNext} (${xpPct}%)</div>
        </div>
        <div style="font-size:13px; color:var(--muted);">
          Relays Stabilized: <b style="color:var(--text)">${save.relaysStabilizedTotal}</b> &bull;
          Behemoths Defeated: <b style="color:var(--text)">${save.bossesDefeated}</b> &bull;
          Best Score: <b style="color:var(--amber)">${save.highScore}</b>
        </div>
      </div>
      <div style="font-size:13px; letter-spacing:0.12em; color:var(--cyan);">SELECT EVOLUTION PATH</div>
      <div class="path-grid">
        ${(['human', 'fractured', 'symbiote'] as EvolutionPath[])
          .map((key) => {
            const p = EVOLUTION_PATHS[key];
            return `
            <div class="path-card ${save.evolutionPath === key ? 'active' : ''}" data-path="${key}">
              <div style="font-weight:700; color:${p.color}; font-size:15px;">${p.name}</div>
              <div style="font-size:12px; color:var(--text);">${p.title}</div>
              <div style="font-size:12px; color:var(--muted); margin-top:4px;">${p.bonus}</div>
            </div>`;
          })
          .join('')}
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    this.modalContent.querySelectorAll<HTMLElement>('.path-card').forEach((card) => {
      card.addEventListener('click', () => {
        const p = card.dataset.path as EvolutionPath;
        this.cb.onSelectPath(p);
        this.openCharacterModal({ ...this.lastSave, evolutionPath: p });
      });
    });
  }

  public openSettingsModal(settings: GameSettings): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">SYSTEM SETTINGS</h2>
        <button id="m-close" class="btn btn-small" type="button">CLOSE</button>
      </div>
      <div class="setting-row">
        <span>Music Volume</span>
        <input id="s-bgm" type="range" min="0" max="1" step="0.05" value="${settings.bgmVolume}" />
      </div>
      <div class="setting-row">
        <span>SFX Volume</span>
        <input id="s-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" />
      </div>
      <div class="setting-row">
        <span>Mouse Sensitivity</span>
        <input id="s-sens" type="range" min="0.4" max="2.2" step="0.1" value="${settings.mouseSensitivity}" />
      </div>
      <div class="setting-row">
        <span>Camera FOV (${settings.fov}°)</span>
        <input id="s-fov" type="range" min="52" max="82" step="2" value="${settings.fov}" />
      </div>
      <div class="setting-row">
        <span>Bloom Post-Processing</span>
        <button id="s-bloom" class="btn btn-small" type="button">${settings.bloomEnabled ? 'ENABLED' : 'OFF'}</button>
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:8px;">
        <button id="s-reset" class="btn btn-small" style="border-color:var(--crimson); color:#ff7a99;" type="button">RESET SAVE DATA</button>
        <button id="s-done" class="btn btn-small btn-primary" type="button">SAVE &amp; CLOSE</button>
      </div>
    `;
    this.showModal();
    document.getElementById('m-close')!.addEventListener('click', () => this.closeModal());
    document.getElementById('s-done')!.addEventListener('click', () => this.closeModal());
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
    document.getElementById('s-bloom')!.addEventListener('click', (e) => {
      const next = !this.lastSave.settings.bloomEnabled;
      this.cb.onUpdateSettings({ bloomEnabled: next });
      (e.target as HTMLButtonElement).textContent = next ? 'ENABLED' : 'OFF';
    });
    document.getElementById('s-reset')!.addEventListener('click', () => {
      this.cb.onResetSave();
      this.closeModal();
    });
  }

  public openPauseModal(world: WorldId): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">PAUSED — ${world === 'haven' ? 'THE LAST HAVEN' : 'WORLD 1: IMPACT'}</h2>
      </div>
      <div style="display:grid; gap:10px; max-width:340px; margin:0 auto; width:100%;">
        <button id="p-resume" class="btn btn-primary" type="button"><span>RESUME</span><span>&#9654;</span></button>
        ${
          world === 'haven'
            ? `<button id="p-deploy" class="btn btn-amber" type="button"><span>DEPLOY TO IMPACT</span><span>&#9889;</span></button>`
            : `<button id="p-haven" class="btn" type="button"><span>RETURN TO LAST HAVEN</span><span>&#8962;</span></button>`
        }
        <button id="p-char" class="btn" type="button"><span>CHARACTER &amp; PATH</span><span>LVL</span></button>
        <button id="p-settings" class="btn" type="button"><span>SETTINGS</span><span>&#9881;</span></button>
        <button id="p-menu" class="btn" type="button"><span>MAIN MENU</span><span>&#10005;</span></button>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('p-resume')!.addEventListener('click', () => this.cb.onResume());
    document.getElementById('p-deploy')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onDeployImpact();
    });
    document.getElementById('p-haven')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onPlayHaven();
    });
    document.getElementById('p-char')!.addEventListener('click', () => this.openCharacterModal(this.lastSave));
    document.getElementById('p-settings')!.addEventListener('click', () => this.openSettingsModal(this.lastSave.settings));
    document.getElementById('p-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());
  }

  public openEndModal(victory: boolean, score: number, relays: number): void {
    this.modalContent.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title" style="color:${victory ? 'var(--green)' : 'var(--crimson)'}">
          ${victory ? 'CHAPTER 1 COMPLETE — IMPACT STABILIZED' : 'VANGUARD FALLEN'}
        </h2>
      </div>
      <p style="font-size:15px; color:var(--muted); margin:0; line-height:1.5;">
        ${
          victory
            ? 'The Colossal Symbiote Behemoth has been shattered and the Fracture Relays are locked in resonance. The Last Haven stands secure—for now.'
            : 'The Symbiote hive and orbital bombardment overwhelmed your exo-rig. Recalibrate your Fracture conduits and redeploy.'
        }
      </p>
      <div style="display:flex; gap:16px; flex-wrap:wrap; background:rgba(14,22,36,0.9); padding:14px; border:1px solid rgba(255,255,255,0.12);">
        <div>MISSION SCORE: <b style="color:var(--amber)">${score}</b></div>
        <div>RELAYS STABILIZED: <b style="color:var(--cyan)">${relays} / 3</b></div>
      </div>
      <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content:flex-end;">
        <button id="end-retry" class="btn btn-amber" type="button">${victory ? 'REPLAY IMPACT' : 'RETRY MISSION'}</button>
        <button id="end-haven" class="btn btn-primary" type="button">RETURN TO LAST HAVEN</button>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('end-retry')!.addEventListener('click', () => {
      this.closeModal();
      this.cb.onRetryImpact();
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
    surgeActive: boolean;
    shieldActive: boolean;
    score: number;
    relaysStabilized: number;
    cooldowns: number[];
    compassDir: string;
    compassTargetText: string;
    interactText: string | null;
    relayProgress: number | null;
    bossActive: boolean;
    bossHp: number;
    bossMaxHp: number;
  }): void {
    // Alert timer
    if (this.alertTimer > 0) {
      this.alertTimer -= data.dt;
      if (this.alertTimer <= 0) this.alertBanner.classList.add('hidden');
    }

    // Vitals
    const hpPct = Math.max(0, Math.min(100, (data.hp / data.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpVal.textContent = `${Math.ceil(data.hp)} / ${data.maxHp}`;

    this.stamFill.style.width = `${Math.max(0, Math.min(100, data.stamina))}%`;
    this.stamVal.textContent = `${Math.round(data.stamina)}`;

    this.energyFill.style.width = `${Math.max(0, Math.min(100, data.energy))}%`;
    this.energyVal.textContent = `${Math.round(data.energy)}`;

    this.infFill.style.width = `${Math.max(0, Math.min(100, data.infection))}%`;
    const stageNames = ['CLEAN', 'STAGE 1: CONTACT', 'STAGE 2: SPREAD', 'STAGE 3: CORRUPTION', 'STAGE 4: SYMBIOTE FORM'];
    this.infStageLabel.textContent = `INFECTION: ${stageNames[data.infectionStage]}`;
    this.infStageLabel.style.color =
      data.infectionStage >= 3 ? '#ff4772' : data.infectionStage >= 1 ? '#d07aff' : '#93a9c4';
    this.infVal.textContent = `${Math.round(data.infection)}% [C PURGE]`;

    // Screen vignettes
    const infOpacity =
      data.infectionStage === 4 ? 0.92 : data.infectionStage === 3 ? 0.62 : data.infectionStage === 2 ? 0.28 : 0;
    this.infVignette.style.opacity = String(infOpacity);
    this.surgeVignette.style.opacity = data.surgeActive ? '0.85' : '0';

    // Objective & World
    if (data.world === 'haven') {
      this.worldLabel.textContent = 'THE LAST HAVEN // HUB';
      this.objTitle.textContent = 'Prepare for Chapter 1: The Falling World';
      this.objSub.textContent = 'Talk to Commander Vance [E], test abilities, or step into the IMPACT Portal';
      this.waveTag.textContent = 'SANCTUARY';
    } else {
      this.worldLabel.textContent = 'WORLD 1: IMPACT // METEOR APOCALYPSE';
      if (data.missionPhase === 'impact_relays') {
        this.objTitle.textContent = `Stabilize Fracture Relays (${data.relaysStabilized} / 3)`;
        this.objSub.textContent = 'Follow the glowing beacons & survive incoming meteors';
        this.waveTag.textContent = `RELAYS ${data.relaysStabilized}/3`;
      } else if (data.missionPhase === 'impact_boss') {
        this.objTitle.textContent = 'Defeat the Colossal Symbiote Behemoth';
        this.objSub.textContent = 'Combo Gravity Shift + Energy Pulse & dodge seismic slams!';
        this.waveTag.textContent = 'BOSS ENCOUNTER';
      } else {
        this.objTitle.textContent = 'IMPACT Stabilized!';
        this.objSub.textContent = 'Return to The Last Haven';
        this.waveTag.textContent = 'VICTORY';
      }
    }

    this.compassHeading.textContent = data.compassDir;
    this.compassTarget.textContent = data.compassTargetText;
    this.scoreEl.textContent = String(Math.floor(data.score));

    // Boss bar
    this.bossBarWrap.classList.toggle('hidden', !data.bossActive);
    if (data.bossActive && data.bossMaxHp > 0) {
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
