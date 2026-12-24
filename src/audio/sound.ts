import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';
import { AdaptiveAudio, type AudioWorldKey, type StingerKind } from './adaptiveAudio.js';

export type { AudioWorldKey, StingerKind };

export interface SpatialAmbienceSource {
  x: number;
  z: number;
  radius: number;
  kind: 'core' | 'generator' | 'gateway' | 'market';
}

export class SoundSystem {
  private audio: AudioManager;
  private adaptive: AdaptiveAudio;
  private loaded = false;
  private currentBgm: string | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastStepTime = 0;
  private spatialOsc: OscillatorNode | null = null;
  private spatialSub: OscillatorNode | null = null;
  private spatialGain: GainNode | null = null;
  private spatialPan: StereoPannerNode | null = null;

  constructor() {
    this.audio = createAudio({
      bgmVolume: 0.42,
      sfxVolume: 0.72,
      muteStorageKey: 'afterzero_muted',
      defaultSfxMinGapMs: 36,
    });
    this.adaptive = new AdaptiveAudio(() => {
      if (this.audio.isMuted() || !this.audio.context || !this.audio.bgmGain || !this.audio.sfxGain) {
        return null;
      }
      return {
        ctx: this.audio.context,
        music: this.audio.bgmGain,
        sfx: this.audio.sfxGain,
      };
    });
  }

  public async preload(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    await this.audio.load({
      bgm_haven: 'assets/audio/bgm_haven.mp3',
      bgm_impact: 'assets/audio/bgm_impact.mp3',
    });
  }

  public unlock(): void {
    this.audio.unlock();
    if (this.audio.context && !this.noiseBuffer) {
      const ctx = this.audio.context;
      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
  }

  public setWorldAudio(world: AudioWorldKey): void {
    this.adaptive.setWorld(world);
    this.adaptive.setUnderwater(world === 'drowning');
    // Blend original MP3 bed softly only in Haven & Impact where bespoke tracks exist
    if (world === 'haven' || world === 'title') {
      this.playBgm('bgm_haven');
    } else if (world === 'impact') {
      this.playBgm('bgm_impact');
    } else {
      this.stopBgm();
    }
  }

  public setCombatIntensity(v: number): void {
    this.adaptive.setCombatIntensity(v);
  }

  public setBossActive(active: boolean): void {
    this.adaptive.setBossActive(active);
  }

  public setInfectionStage(stage: 0 | 1 | 2 | 3 | 4): void {
    this.adaptive.setInfectionStage(stage);
  }

  public setDucked(ducked: boolean): void {
    this.adaptive.setDucked(ducked);
  }

  public playStinger(kind: StingerKind): void {
    this.adaptive.playStinger(kind);
  }

  public update(dt: number): void {
    this.adaptive.update(dt);
  }

  /** Updates stereo-panned, distance-attenuated spatial resonance near major 3D landmarks (Core, Generators, Gateways). */
  public updateSpatialAmbience(
    listenerX: number,
    listenerZ: number,
    listenerCamYaw: number,
    sources: readonly SpatialAmbienceSource[]
  ): void {
    const c = this.getCtx();
    if (!c || sources.length === 0) {
      if (this.spatialGain && this.audio.context) {
        this.spatialGain.gain.setTargetAtTime(0, this.audio.context.currentTime, 0.25);
      }
      return;
    }

    // Lazily create a lightweight continuous spatial drone voice
    if (!this.spatialGain) {
      try {
        const gain = c.ctx.createGain();
        gain.gain.value = 0;
        const pan = c.ctx.createStereoPanner();
        const lp = c.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        const osc = c.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 110;
        const sub = c.ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.value = 55;
        osc.connect(lp);
        sub.connect(lp);
        lp.connect(pan);
        pan.connect(gain);
        gain.connect(c.out);
        osc.start();
        sub.start();
        this.spatialOsc = osc;
        this.spatialSub = sub;
        this.spatialGain = gain;
        this.spatialPan = pan;
      } catch {
        return;
      }
    }

    let strongest = 0;
    let bestSrc: SpatialAmbienceSource | null = null;
    for (const s of sources) {
      const d = Math.hypot(s.x - listenerX, s.z - listenerZ);
      if (d < s.radius) {
        const w = Math.pow(1 - d / s.radius, 1.8);
        if (w > strongest) {
          strongest = w;
          bestSrc = s;
        }
      }
    }

    const now = c.ctx.currentTime;
    if (!bestSrc || strongest < 0.02) {
      this.spatialGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }

    // Stereo pan relative to camera right vector
    const dx = bestSrc.x - listenerX;
    const dz = bestSrc.z - listenerZ;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const rightX = Math.cos(listenerCamYaw);
    const rightZ = -Math.sin(listenerCamYaw);
    const panVal = Math.max(-0.85, Math.min(0.85, (dx / dist) * rightX + (dz / dist) * rightZ));

    const freqMap = { core: 98, generator: 64, gateway: 146, market: 122 };
    const targetFreq = freqMap[bestSrc.kind];
    this.spatialOsc?.frequency.setTargetAtTime(targetFreq, now, 0.25);
    this.spatialSub?.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.25);
    this.spatialPan?.pan.setTargetAtTime(panVal, now, 0.12);
    this.spatialGain.gain.setTargetAtTime(strongest * 0.14, now, 0.18);
  }

  public playBgm(track: 'bgm_haven' | 'bgm_impact'): void {
    if (this.currentBgm === track) return;
    this.currentBgm = track;
    this.audio.playBgm(track, { loop: true, fadeMs: 700, volume: 0.42 });
  }

  public stopBgm(): void {
    if (!this.currentBgm) return;
    this.currentBgm = null;
    this.audio.stopBgm(500);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public toggleMute(): boolean {
    return this.audio.toggleMute();
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public setVolumes(bgm: number, sfx: number): void {
    this.audio.setBgmVolume(bgm);
    this.audio.setSfxVolume(sfx);
  }

  private getCtx(): { ctx: AudioContext; out: GainNode } | null {
    if (this.audio.isMuted() || !this.audio.context || !this.audio.sfxGain) {
      return null;
    }
    return { ctx: this.audio.context, out: this.audio.sfxGain };
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sawtooth',
    gainPeak = 0.25
  ): void {
    const c = this.getCtx();
    if (!c) return;
    const now = c.ctx.currentTime;
    const osc = c.ctx.createOscillator();
    const gain = c.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, gainPeak = 0.25, q = 1.2): void {
    const c = this.getCtx();
    if (!c || !this.noiseBuffer) return;
    const now = c.ctx.currentTime;
    const src = c.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = c.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = c.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.out);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playUiClick(): void {
    this.playTone(680, 960, 0.07, 'triangle', 0.16);
  }

  public playFootstep(sprinting: boolean): void {
    const now = performance.now();
    const gap = sprinting ? 260 : 390;
    if (now - this.lastStepTime < gap) return;
    this.lastStepTime = now;
    this.playNoise(0.06, sprinting ? 320 : 220, sprinting ? 0.11 : 0.07, 1.8);
  }

  public playJump(): void {
    this.playTone(170, 420, 0.16, 'sine', 0.18);
  }

  public playAttack(comboIndex: number): void {
    const base = 360 + comboIndex * 90;
    this.playTone(base, base * 0.38, 0.16, 'sawtooth', 0.22);
    this.playNoise(0.11, 1400 + comboIndex * 250, 0.14, 2.2);
  }

  public playHit(critical = false): void {
    this.playTone(critical ? 520 : 240, 75, 0.14, 'square', critical ? 0.28 : 0.18);
    this.playNoise(0.1, critical ? 1600 : 750, critical ? 0.24 : 0.15, 1.5);
  }

  public playPlayerHurt(): void {
    this.playTone(190, 58, 0.24, 'sawtooth', 0.28);
    this.playNoise(0.16, 420, 0.2, 1.0);
  }

  public playAbility(slot: number): void {
    switch (slot) {
      case 1: // Gravity Shift
        this.playTone(110, 460, 0.48, 'sine', 0.26);
        this.playTone(220, 680, 0.42, 'triangle', 0.16);
        break;
      case 2: // Rift Portal
        this.playTone(540, 260, 0.34, 'sine', 0.22);
        this.playTone(810, 1220, 0.38, 'triangle', 0.18);
        break;
      case 3: // Energy Pulse
        this.playTone(320, 52, 0.36, 'sawtooth', 0.3);
        this.playNoise(0.28, 920, 0.24, 1.2);
        break;
      case 4: // Time Echo
        this.playTone(880, 240, 0.44, 'triangle', 0.22);
        this.playTone(440, 920, 0.44, 'sine', 0.16);
        break;
      case 5: // Phase Dash
        this.playNoise(0.16, 2200, 0.24, 2.4);
        this.playTone(420, 1180, 0.14, 'sine', 0.2);
        break;
      case 6: // Energy Shield
        this.playTone(260, 620, 0.32, 'triangle', 0.24);
        this.playTone(520, 780, 0.28, 'sine', 0.14);
        break;
      case 7: // Architect
        this.playTone(210, 420, 0.22, 'square', 0.16);
        this.playTone(420, 630, 0.22, 'triangle', 0.16);
        break;
      case 8: // Fracture Surge
        this.playTone(140, 840, 0.65, 'sawtooth', 0.26);
        this.playNoise(0.45, 1100, 0.2, 1.3);
        break;
    }
  }

  public playMeteorWhistle(): void {
    this.playTone(980, 280, 0.72, 'sine', 0.14);
  }

  public playMeteorImpact(): void {
    this.playTone(125, 28, 0.68, 'sawtooth', 0.34);
    this.playNoise(0.62, 240, 0.34, 0.7);
  }

  public playSymbioteRoar(isBoss = false): void {
    this.playTone(isBoss ? 120 : 210, isBoss ? 42 : 76, isBoss ? 0.85 : 0.38, 'sawtooth', isBoss ? 0.34 : 0.22);
    this.playNoise(isBoss ? 0.72 : 0.3, isBoss ? 380 : 620, isBoss ? 0.26 : 0.16, 1.4);
  }

  public playRelayStabilized(): void {
    this.playTone(440, 660, 0.24, 'triangle', 0.22);
    setTimeout(() => this.playTone(660, 880, 0.34, 'sine', 0.24), 140);
  }

  public playPurge(): void {
    this.playTone(320, 960, 0.38, 'sine', 0.24);
    this.playNoise(0.22, 1800, 0.14, 2.0);
  }

  public playVictory(): void {
    const notes = [440, 554, 659, 880];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.42, 'triangle', 0.22), i * 130);
    });
    this.adaptive.playStinger('victory');
  }

  public playDodge(): void {
    this.playNoise(0.14, 1500, 0.18, 1.8);
    this.playTone(320, 140, 0.12, 'sine', 0.14);
  }

  public playBlock(): void {
    this.playTone(460, 180, 0.14, 'triangle', 0.24);
    this.playNoise(0.09, 1200, 0.18, 2.0);
  }

  public playParry(): void {
    this.playTone(740, 1480, 0.26, 'triangle', 0.28);
    this.playTone(1110, 1660, 0.32, 'sine', 0.22);
    this.playNoise(0.12, 2600, 0.16, 2.5);
  }

  public playStagger(): void {
    this.playTone(180, 52, 0.34, 'sawtooth', 0.3);
    this.playTone(620, 220, 0.22, 'square', 0.14);
    this.playNoise(0.2, 600, 0.22, 1.1);
  }

  public playRangedShot(weapon: 'rift_carbine' | 'plasma_scatter' | 'rail_lance' = 'rift_carbine'): void {
    if (weapon === 'plasma_scatter') {
      this.playTone(260, 62, 0.22, 'sawtooth', 0.28);
      this.playNoise(0.2, 950, 0.28, 0.9);
    } else if (weapon === 'rail_lance') {
      this.playTone(1450, 180, 0.36, 'sawtooth', 0.28);
      this.playTone(960, 2100, 0.18, 'sine', 0.18);
      this.playNoise(0.24, 2400, 0.22, 1.4);
    } else {
      this.playTone(880, 260, 0.11, 'sawtooth', 0.18);
      this.playNoise(0.07, 1900, 0.11, 2.0);
    }
  }

  public playOverheat(): void {
    this.playNoise(0.45, 2600, 0.16, 2.4);
    this.playTone(540, 280, 0.28, 'square', 0.1);
  }

  public playSymbioteAbility(slot: 1 | 2 | 3 | 4): void {
    if (slot === 1) {
      // Tendril Lash
      this.playNoise(0.18, 1700, 0.22, 2.2);
      this.playTone(280, 95, 0.22, 'sawtooth', 0.24);
    } else if (slot === 2) {
      // Corrupt Bloom
      this.playTone(150, 64, 0.42, 'sawtooth', 0.3);
      this.playNoise(0.32, 680, 0.26, 1.1);
    } else if (slot === 3) {
      // Apex Pounce
      this.playTone(220, 48, 0.48, 'sawtooth', 0.32);
      this.playNoise(0.36, 460, 0.28, 0.8);
    } else {
      // Hive Roar
      this.playSymbioteRoar(true);
      this.adaptive.playStinger('conversion');
    }
  }

  public playCure(): void {
    this.playTone(392, 784, 0.32, 'sine', 0.22);
    setTimeout(() => this.playTone(587, 1174, 0.38, 'triangle', 0.22), 110);
    this.playNoise(0.18, 2800, 0.1, 2.5);
  }

  public playPickup(): void {
    this.playTone(620, 930, 0.14, 'triangle', 0.16);
    setTimeout(() => this.playTone(930, 1240, 0.18, 'sine', 0.14), 70);
  }
}
