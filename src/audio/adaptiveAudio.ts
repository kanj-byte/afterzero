/**
 * Adaptive, fully procedural audio engine for AfterZero.
 *
 * Everything here is synthesized at runtime with WebAudio (no asset files):
 *  - per-world ambience beds (persistent nodes, crossfaded on world change)
 *  - random per-world ambient events (embers, bubbles, artillery, chirps...)
 *  - an adaptive music sequencer (pad / drums / bass / arp / boss layers)
 *    driven by a smoothed combat intensity, using look-ahead scheduling
 *  - a symbiote infection layer (whispers, heartbeat, creature drone)
 *  - one-shot stingers
 *
 * Music + ambience route into the `music` bus; stingers + infection layer into `sfx`.
 * All public methods are safe no-ops when no bus is available and never throw.
 */

/** Worlds that have a distinct procedural audio identity. */
export type AudioWorldKey =
  | 'title'
  | 'haven'
  | 'multiverse_hub'
  | 'impact'
  | 'whiteout'
  | 'inferno'
  | 'drowning'
  | 'voidfall'
  | 'extinction'
  | 'warfront'
  | 'singularity'
  | 'realm_zero';

/** One-shot musical/sfx stingers. */
export type StingerKind =
  | 'boss_intro'
  | 'victory'
  | 'defeat'
  | 'chapter'
  | 'fracture_event'
  | 'collapse'
  | 'infection_stage'
  | 'conversion'
  | 'lore'
  | 'objective'
  | 'level_up'
  | 'portal_transit';

/** Bus provider result. */
interface AudioBus {
  ctx: AudioContext;
  music: GainNode;
  sfx: GainNode;
}

type DrumStyle = 'soft' | 'standard' | 'march' | 'electro' | 'tribal' | 'sparse' | 'cinematic';
type PadStyle = 'warm' | 'glass' | 'swell' | 'dark' | 'digital' | 'cinematic';

/** Static musical description of a world. */
interface WorldProfile {
  bpm: number;
  /** MIDI note of the tonic (bass register). */
  root: number;
  /** Scale as semitone offsets. */
  scale: readonly number[];
  /** Chord progression as 0-based scale degrees. */
  prog: readonly number[];
  /** Bars per chord. */
  chordBars: number;
  drums: DrumStyle;
  pad: PadStyle;
  bassWave: OscillatorType;
  arpWave: OscillatorType;
  /** Ambient event rates (events per second) keyed by event name. */
  events: ReadonlyArray<readonly [AmbientEvent, number]>;
}

type AmbientEvent =
  | 'debris'
  | 'ember'
  | 'bubble'
  | 'whale'
  | 'chirp'
  | 'artillery'
  | 'radio'
  | 'stepped'
  | 'tinkle'
  | 'reverseSwell'
  | 'chime'
  | 'subSwell'
  | 'glitch';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  wholeTone: [0, 2, 4, 6, 8, 10],
} as const;

const WORLDS: Record<AudioWorldKey, WorldProfile> = {
  title: {
    bpm: 60, root: 38, scale: SCALES.minor, prog: [0, 5, 3, 4], chordBars: 2,
    drums: 'cinematic', pad: 'cinematic', bassWave: 'sine', arpWave: 'triangle',
    events: [['subSwell', 0.08]],
  },
  haven: {
    bpm: 80, root: 41, scale: SCALES.lydian, prog: [0, 1, 4, 3], chordBars: 2,
    drums: 'soft', pad: 'warm', bassWave: 'triangle', arpWave: 'triangle',
    events: [['chime', 0.08], ['debris', 0.14], ['subSwell', 0.05]],
  },
  multiverse_hub: {
    bpm: 68, root: 38, scale: SCALES.lydian, prog: [0, 4, 2, 5], chordBars: 2,
    drums: 'cinematic', pad: 'swell', bassWave: 'sine', arpWave: 'sine',
    events: [['reverseSwell', 0.16], ['subSwell', 0.12], ['chime', 0.18]],
  },
  impact: {
    bpm: 92, root: 36, scale: SCALES.minor, prog: [0, 5, 2, 6], chordBars: 1,
    drums: 'standard', pad: 'dark', bassWave: 'sawtooth', arpWave: 'sawtooth',
    events: [['debris', 2.5]],
  },
  whiteout: {
    bpm: 70, root: 40, scale: SCALES.minor, prog: [0, 3, 5, 4], chordBars: 2,
    drums: 'sparse', pad: 'glass', bassWave: 'triangle', arpWave: 'sine',
    events: [['tinkle', 0.3]],
  },
  inferno: {
    bpm: 100, root: 40, scale: SCALES.phrygian, prog: [0, 1, 0, 6], chordBars: 1,
    drums: 'tribal', pad: 'dark', bassWave: 'sawtooth', arpWave: 'sawtooth',
    events: [['ember', 6]],
  },
  drowning: {
    bpm: 64, root: 39, scale: SCALES.minor, prog: [0, 5, 3, 6], chordBars: 2,
    drums: 'sparse', pad: 'warm', bassWave: 'sine', arpWave: 'sine',
    events: [['bubble', 0.8], ['whale', 0.06]],
  },
  voidfall: {
    bpm: 76, root: 42, scale: SCALES.wholeTone, prog: [0, 2, 4, 1], chordBars: 2,
    drums: 'sparse', pad: 'swell', bassWave: 'triangle', arpWave: 'triangle',
    events: [['reverseSwell', 0.15]],
  },
  extinction: {
    bpm: 96, root: 43, scale: SCALES.dorian, prog: [0, 6, 3, 4], chordBars: 1,
    drums: 'tribal', pad: 'warm', bassWave: 'triangle', arpWave: 'triangle',
    events: [['chirp', 2]],
  },
  warfront: {
    bpm: 120, root: 38, scale: SCALES.harmonicMinor, prog: [0, 5, 3, 4], chordBars: 1,
    drums: 'march', pad: 'dark', bassWave: 'sawtooth', arpWave: 'square',
    events: [['artillery', 0.25], ['radio', 0.1]],
  },
  singularity: {
    bpm: 128, root: 37, scale: SCALES.minor, prog: [0, 5, 6, 4], chordBars: 1,
    drums: 'electro', pad: 'digital', bassWave: 'square', arpWave: 'square',
    events: [['stepped', 0.5], ['glitch', 0.15]],
  },
  realm_zero: {
    bpm: 84, root: 35, scale: SCALES.harmonicMinor, prog: [0, 1, 5, 4], chordBars: 1,
    drums: 'standard', pad: 'swell', bassWave: 'sawtooth', arpWave: 'square',
    events: [['glitch', 0.2], ['artillery', 0.06], ['reverseSwell', 0.08]],
  },
};

const LOOKAHEAD = 0.1;
const MAX_VOICES = 64;
const MAX_VOICES_PRIORITY = 110;
const SILENT = 0.0001;
const FORMANTS: ReadonlyArray<readonly [number, number]> = [
  [700, 1200], [300, 2300], [500, 900], [400, 1800], [600, 1000],
];

const clamp01 = (n: number): number => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** A persistent continuous bed (ambience or drone). */
interface Bed {
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

/** Options for a short-lived tonal voice. */
interface ToneOpts {
  t: number;
  freq: number;
  freqEnd?: number;
  type: OscillatorType;
  dur: number;
  peak: number;
  attack?: number;
  /** If true, use a linear "reverse" swell envelope that cuts off at the end. */
  reverse?: boolean;
  detune?: number;
  dest: AudioNode;
  filter?: { type: BiquadFilterType; freq: number; freqEnd?: number; Q?: number };
  pan?: number;
  shaper?: boolean;
  priority?: boolean;
}

/** Options for a short-lived noise voice. */
interface NoiseOpts {
  t: number;
  dur: number;
  peak: number;
  attack?: number;
  dest: AudioNode;
  type: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  Q?: number;
  rate?: number;
  pan?: number;
  shaper?: boolean;
  priority?: boolean;
  reverse?: boolean;
}

/**
 * Procedural adaptive audio director. Create once; call {@link update} every frame.
 */
export class AdaptiveAudio {
  private readonly getBus: () => AudioBus | null;

  // --- graph ---
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicIn: GainNode | null = null;
  private underwaterLp: BiquadFilterNode | null = null;
  private duckGain: GainNode | null = null;
  private sideGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private drumGain: GainNode | null = null;
  private bassGain: GainNode | null = null;
  private arpGain: GainNode | null = null;
  private bossGain: GainNode | null = null;
  private sfxIn: GainNode | null = null;
  private stingerGain: GainNode | null = null;
  private whisperGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private distCurve: Float32Array<ArrayBuffer> | null = null;

  // --- state ---
  private world: AudioWorldKey | null = null;
  private activeWorld: AudioWorldKey | null = null;
  private bed: Bed | null = null;
  private drone: Bed | null = null;
  private targetIntensity = 0;
  private intensity = 0;
  private boss = false;
  private infection: 0 | 1 | 2 | 3 | 4 = 0;
  private underwater = false;
  private ducked = false;
  private voices = 0;
  private step = 0;
  private nextStepTime = 0;
  private nextBeatTime = 0;
  private lastLayer = { pad: -1, drum: -1, bass: -1, arp: -1, boss: -1 };

  /**
   * @param getBus Returns the current audio context and buses, or null when audio is
   *   unavailable (locked/muted/not yet created). Called lazily and every frame.
   */
  constructor(getBus: () => { ctx: AudioContext; music: GainNode; sfx: GainNode } | null) {
    this.getBus = getBus;
  }

  // ======================================================================
  // Public API
  // ======================================================================

  /** Switch world: crossfades the ambience bed (~2s) and changes key/scale/tempo. */
  setWorld(key: AudioWorldKey): void {
    try {
      if (!(key in WORLDS)) return;
      this.world = key;
      if (this.ensure()) this.applyWorld();
    } catch { /* never throw */ }
  }

  /** Set target combat intensity 0..1 (smoothed internally). */
  setCombatIntensity(v: number): void {
    this.targetIntensity = clamp01(v);
  }

  /** Enable/disable the heavy boss layer (saw brass stack + faster drums). */
  setBossActive(active: boolean): void {
    this.boss = !!active;
  }

  /** Symbiote infection layer stage 0..4. */
  setInfectionStage(stage: 0 | 1 | 2 | 3 | 4): void {
    try {
      const s = Math.max(0, Math.min(4, Math.floor(Number(stage) || 0))) as 0 | 1 | 2 | 3 | 4;
      if (s === this.infection) return;
      this.infection = s;
      if (this.ensure()) this.applyInfection();
    } catch { /* never throw */ }
  }

  /** Lowpass the whole music/ambience chain (underwater). */
  setUnderwater(v: boolean): void {
    try {
      this.underwater = !!v;
      if (this.ensure() && this.ctx && this.underwaterLp) {
        this.underwaterLp.frequency.setTargetAtTime(this.underwater ? 650 : 20000, this.ctx.currentTime, 0.25);
      }
    } catch { /* never throw */ }
  }

  /** Duck music/ambience during cutscenes/dialogue. */
  setDucked(v: boolean): void {
    try {
      this.ducked = !!v;
      if (this.ensure() && this.ctx && this.duckGain) {
        this.duckGain.gain.setTargetAtTime(this.ducked ? 0.25 : 1, this.ctx.currentTime, 0.3);
      }
    } catch { /* never throw */ }
  }

  /** Play a one-shot stinger on the sfx bus. */
  playStinger(kind: StingerKind): void {
    try {
      if (!this.ensure() || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.02;
      switch (kind) {
        case 'boss_intro': this.stBossIntro(t); break;
        case 'victory': this.stVictory(t); break;
        case 'defeat': this.stDefeat(t); break;
        case 'chapter': this.stChapter(t); break;
        case 'fracture_event': this.stFracture(t); break;
        case 'collapse': this.stCollapse(t); break;
        case 'infection_stage': this.stInfection(t); break;
        case 'conversion': this.stConversion(t); break;
        case 'lore': this.stLore(t); break;
        case 'objective': this.stObjective(t); break;
        case 'level_up': this.stLevelUp(t); break;
        case 'portal_transit': this.stPortalTransit(t); break;
        default: break;
      }
    } catch { /* never throw */ }
  }

  /** Per-frame tick: smoothing, look-ahead sequencing, ambient events, infection layer. */
  update(dt: number): void {
    try {
      if (!this.ensure() || !this.ctx) return;
      const ctx = this.ctx;
      if (ctx.state !== 'running') {
        this.nextStepTime = 0;
        this.nextBeatTime = 0;
        return;
      }
      const d = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
      const now = ctx.currentTime;

      // Smooth intensity (rise faster than fall).
      const rate = this.targetIntensity > this.intensity ? 1.8 : 0.6;
      this.intensity += (this.targetIntensity - this.intensity) * (1 - Math.exp(-d * rate));
      this.updateLayerGains(now);

      if (this.activeWorld !== this.world && this.world) this.applyWorld();
      const key = this.activeWorld;
      if (key) {
        const w = WORLDS[key];
        const s16 = 60 / w.bpm / 4;
        if (this.nextStepTime < now - 0.25 || this.nextStepTime === 0) {
          // First tick or we fell behind (tab hidden): resync to the grid.
          this.nextStepTime = now + 0.05;
        }
        let guard = 0;
        while (this.nextStepTime < now + LOOKAHEAD && guard++ < 16) {
          this.scheduleStep(w, this.step, this.nextStepTime, s16);
          this.step++;
          this.nextStepTime += s16;
        }
        // Ambient events (Poisson).
        for (const [ev, r] of w.events) {
          if (Math.random() < r * d) this.ambientEvent(ev, now + 0.03 + Math.random() * 0.05, w);
        }
      }
      this.updateInfection(now, d);
    } catch { /* never throw */ }
  }

  /** Fade out and stop everything (beds, drone, layers). Engine can be restarted via setWorld. */
  stopAll(): void {
    try {
      this.world = null;
      this.activeWorld = null;
      this.targetIntensity = 0;
      this.intensity = 0;
      this.boss = false;
      this.infection = 0;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.bed) { this.fadeOutBed(this.bed, now, 0.3); this.bed = null; }
      if (this.drone) { this.fadeOutBed(this.drone, now, 0.3); this.drone = null; }
      for (const g of [this.padGain, this.drumGain, this.bassGain, this.arpGain, this.bossGain]) {
        g?.gain.setTargetAtTime(0, now, 0.15);
      }
      this.lastLayer = { pad: -1, drum: -1, bass: -1, arp: -1, boss: -1 };
      this.nextStepTime = 0;
      this.nextBeatTime = 0;
    } catch { /* never throw */ }
  }

  // ======================================================================
  // Graph management
  // ======================================================================

  /** Lazily build/rebuild graph for the current bus. Returns true when usable. */
  private ensure(): boolean {
    let bus: AudioBus | null = null;
    try { bus = this.getBus(); } catch { bus = null; }
    if (!bus || !bus.ctx || !bus.music || !bus.sfx) return false;
    if (bus.ctx !== this.ctx) {
      this.build(bus);
      return true;
    }
    if (bus.music !== this.musicBus && this.sideGain) {
      try { this.sideGain.disconnect(); } catch { /* ignore */ }
      this.sideGain.connect(bus.music);
      this.musicBus = bus.music;
    }
    if (bus.sfx !== this.sfxBus && this.sfxIn) {
      try { this.sfxIn.disconnect(); } catch { /* ignore */ }
      this.sfxIn.connect(bus.sfx);
      this.sfxBus = bus.sfx;
    }
    return true;
  }

  private build(bus: AudioBus): void {
    const ctx = bus.ctx;
    this.ctx = ctx;
    this.musicBus = bus.music;
    this.sfxBus = bus.sfx;
    this.bed = null;
    this.drone = null;
    this.activeWorld = null;
    this.voices = 0;
    this.nextStepTime = 0;
    this.nextBeatTime = 0;
    this.lastLayer = { pad: -1, drum: -1, bass: -1, arp: -1, boss: -1 };

    const g = (v: number): GainNode => { const n = ctx.createGain(); n.gain.value = v; return n; };

    this.musicIn = g(0.9);
    this.underwaterLp = ctx.createBiquadFilter();
    this.underwaterLp.type = 'lowpass';
    this.underwaterLp.frequency.value = this.underwater ? 650 : 20000;
    this.underwaterLp.Q.value = 0.7;
    this.duckGain = g(this.ducked ? 0.25 : 1);
    this.sideGain = g(1);
    this.musicIn.connect(this.underwaterLp).connect(this.duckGain).connect(this.sideGain).connect(bus.music);

    this.ambGain = g(0.55);
    this.padGain = g(0);
    this.drumGain = g(0);
    this.bassGain = g(0);
    this.arpGain = g(0);
    this.bossGain = g(0);
    for (const n of [this.ambGain, this.padGain, this.drumGain, this.bassGain, this.arpGain, this.bossGain]) {
      n.connect(this.musicIn);
    }

    this.sfxIn = g(1);
    this.sfxIn.connect(bus.sfx);
    this.stingerGain = g(0.8);
    this.whisperGain = g(0.7);
    this.stingerGain.connect(this.sfxIn);
    this.whisperGain.connect(this.sfxIn);

    // Single shared 2s white-noise buffer.
    const len = Math.floor(ctx.sampleRate * 2);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const n = 1024;
    const curve = new Float32Array(n);
    const k = 40;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    this.distCurve = curve;

    if (this.world) this.applyWorld();
    if (this.infection >= 4) this.applyInfection();
  }

  private updateLayerGains(now: number): void {
    const key = this.activeWorld;
    if (!key) return;
    const I = this.intensity;
    const haven = key === 'haven' || key === 'title';
    const pad = 0.55 - 0.2 * I;
    const drum = haven ? clamp01((I - 0.3) / 0.35) : clamp01((I - 0.15) / 0.25);
    const bass = clamp01((I - 0.3) / 0.3);
    const arp = clamp01((I - 0.65) / 0.2);
    const boss = this.boss ? 1 : 0;
    const set = (node: GainNode | null, k: keyof AdaptiveAudio['lastLayer'], v: number, scale: number, tc: number): void => {
      if (!node) return;
      if (Math.abs(this.lastLayer[k] - v) < 0.01) return;
      this.lastLayer[k] = v;
      node.gain.setTargetAtTime(v * scale, now, tc);
    };
    set(this.padGain, 'pad', pad, 1, 0.5);
    set(this.drumGain, 'drum', Math.max(drum, boss), 0.9, 0.25);
    set(this.bassGain, 'bass', Math.max(bass, boss * 0.8), 0.8, 0.3);
    set(this.arpGain, 'arp', arp, 0.5, 0.3);
    set(this.bossGain, 'boss', boss, 0.6, 0.6);
  }

  private applyWorld(): void {
    const ctx = this.ctx;
    const key = this.world;
    if (!ctx || !key || !this.ambGain) return;
    if (this.activeWorld === key && this.bed) return;
    const now = ctx.currentTime;
    if (this.bed) this.fadeOutBed(this.bed, now, 0.6);
    this.bed = this.buildBed(key);
    this.bed.gain.gain.setValueAtTime(SILENT, now);
    this.bed.gain.gain.setTargetAtTime(1, now, 0.6);
    this.activeWorld = key;
    this.step = 0;
    this.nextStepTime = 0;
    this.lastLayer = { pad: -1, drum: -1, bass: -1, arp: -1, boss: -1 };
  }

  private fadeOutBed(bed: Bed, now: number, tc: number): void {
    try {
      bed.gain.gain.cancelScheduledValues(now);
      bed.gain.gain.setTargetAtTime(0, now, tc);
      const end = now + tc * 5 + 0.1;
      for (const s of bed.sources) {
        try { s.stop(end); } catch { /* ignore */ }
      }
      const first = bed.sources[0];
      const cleanup = (): void => {
        for (const n of bed.nodes) { try { n.disconnect(); } catch { /* ignore */ } }
        try { bed.gain.disconnect(); } catch { /* ignore */ }
      };
      if (first) first.onended = cleanup;
      else cleanup();
    } catch { /* ignore */ }
  }

  // ======================================================================
  // Continuous beds
  // ======================================================================

  private newBed(dest: AudioNode): Bed {
    const gain = this.ctx!.createGain();
    gain.gain.value = 1;
    gain.connect(dest);
    return { gain, sources: [], nodes: [] };
  }

  private lfo(bed: Bed, rate: number, depth: number, param: AudioParam, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = rate;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g).connect(param);
    o.start(ctx.currentTime + Math.random() * 0.01);
    bed.sources.push(o);
    bed.nodes.push(o, g);
  }

  /** Looping filtered noise in a bed with optional filter/gain LFOs. */
  private bedNoise(bed: Bed, o: {
    type: BiquadFilterType; freq: number; Q?: number; gain: number;
    lfoRate?: number; lfoDepth?: number; gainLfoRate?: number; gainLfoDepth?: number; second?: boolean;
  }): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rand(0.9, 1.1);
    const f = ctx.createBiquadFilter();
    f.type = o.type;
    f.frequency.value = o.freq;
    f.Q.value = o.Q ?? 0.7;
    const g = ctx.createGain();
    g.gain.value = o.gain;
    let tail: AudioNode = f;
    src.connect(f);
    if (o.second) {
      const f2 = ctx.createBiquadFilter();
      f2.type = o.type;
      f2.frequency.value = o.freq;
      f2.Q.value = o.Q ?? 0.7;
      f.connect(f2);
      tail = f2;
      bed.nodes.push(f2);
    }
    tail.connect(g).connect(bed.gain);
    src.start(ctx.currentTime, Math.random() * 1.9);
    bed.sources.push(src);
    bed.nodes.push(src, f, g);
    if (o.lfoRate && o.lfoDepth) this.lfo(bed, o.lfoRate, o.lfoDepth, f.frequency);
    if (o.gainLfoRate && o.gainLfoDepth) this.lfo(bed, o.gainLfoRate, o.gainLfoDepth, g.gain);
  }

  /** Persistent oscillator in a bed with optional detune drift / tremolo / filter. */
  private bedOsc(bed: Bed, o: {
    type: OscillatorType; freq: number; gain: number; detune?: number;
    driftRate?: number; driftCents?: number; tremRate?: number; tremDepth?: number; lp?: number;
    dest?: AudioNode;
  }): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.value = o.freq;
    osc.detune.value = o.detune ?? 0;
    const g = ctx.createGain();
    g.gain.value = o.gain;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      osc.connect(f).connect(g);
      bed.nodes.push(f);
    } else {
      osc.connect(g);
    }
    g.connect(o.dest ?? bed.gain);
    osc.start(ctx.currentTime);
    bed.sources.push(osc);
    bed.nodes.push(osc, g);
    if (o.driftRate && o.driftCents) this.lfo(bed, o.driftRate, o.driftCents, osc.detune);
    if (o.tremRate && o.tremDepth) this.lfo(bed, o.tremRate, o.tremDepth, g.gain);
  }

  private buildBed(key: AudioWorldKey): Bed {
    const bed = this.newBed(this.ambGain!);
    const w = WORLDS[key];
    const r = w.root;
    switch (key) {
      case 'title':
        this.bedOsc(bed, { type: 'sine', freq: mtof(r - 12), gain: 0.35, tremRate: 0.05, tremDepth: 0.3 });
        this.bedNoise(bed, { type: 'bandpass', freq: 400, Q: 0.7, gain: 0.05, lfoRate: 0.03, lfoDepth: 200 });
        this.bedOsc(bed, { type: 'triangle', freq: mtof(r + 12), gain: 0.03, driftRate: 0.07, driftCents: 12, tremRate: 0.09, tremDepth: 0.02 });
        break;
      case 'haven':
        for (const iv of [0, 7, 16]) {
          this.bedOsc(bed, { type: 'triangle', freq: mtof(r + iv), gain: 0.036, lp: 860, driftRate: rand(0.05, 0.12), driftCents: 6, tremRate: rand(0.05, 0.1), tremDepth: 0.018 });
        }
        // Subtle distant settlement generator hum & airy wind through towers
        this.bedOsc(bed, { type: 'sine', freq: 58, gain: 0.045, tremRate: 0.18, tremDepth: 0.012 });
        this.bedNoise(bed, { type: 'bandpass', freq: 340, Q: 0.9, gain: 0.025, lfoRate: 0.06, lfoDepth: 110 });
        this.bedNoise(bed, { type: 'highpass', freq: 4800, gain: 0.006, gainLfoRate: 0.1, gainLfoDepth: 0.004 });
        break;
      case 'multiverse_hub':
        // Monumental dimensional cathedral drone + slow harmonic fifths + gyroscopic shimmer
        this.bedOsc(bed, { type: 'sine', freq: mtof(r - 12), gain: 0.24, tremRate: 0.08, tremDepth: 0.08 });
        for (const iv of [0, 7, 14, 19]) {
          this.bedOsc(bed, { type: 'sine', freq: mtof(r + iv), gain: 0.035, driftRate: rand(0.04, 0.09), driftCents: 9, tremRate: rand(0.07, 0.14), tremDepth: 0.02 });
        }
        this.bedNoise(bed, { type: 'bandpass', freq: 620, Q: 2.2, gain: 0.032, lfoRate: 0.05, lfoDepth: 280 });
        break;
      case 'impact':
        this.bedNoise(bed, { type: 'lowpass', freq: 110, Q: 0.5, gain: 0.7, gainLfoRate: 0.13, gainLfoDepth: 0.25, second: true });
        this.bedOsc(bed, { type: 'sine', freq: 32, gain: 0.2, tremRate: 0.2, tremDepth: 0.12 });
        this.bedNoise(bed, { type: 'bandpass', freq: 900, Q: 3, gain: 0.03, lfoRate: 0.05, lfoDepth: 300 });
        break;
      case 'whiteout':
        this.bedNoise(bed, { type: 'bandpass', freq: 600, Q: 2, gain: 0.35, lfoRate: 0.08, lfoDepth: 450, gainLfoRate: 0.11, gainLfoDepth: 0.2 });
        this.bedNoise(bed, { type: 'bandpass', freq: 1400, Q: 6, gain: 0.14, lfoRate: 0.13, lfoDepth: 700, gainLfoRate: 0.07, gainLfoDepth: 0.1 });
        for (const iv of [36, 43, 48]) {
          this.bedOsc(bed, { type: 'sine', freq: mtof(r + iv), gain: 0.012, driftRate: rand(0.05, 0.1), driftCents: 8, tremRate: rand(0.1, 0.3), tremDepth: 0.01 });
        }
        break;
      case 'inferno':
        this.bedNoise(bed, { type: 'lowpass', freq: 90, gain: 0.9, gainLfoRate: 0.07, gainLfoDepth: 0.3, second: true });
        this.bedNoise(bed, { type: 'lowpass', freq: 400, gain: 0.12, gainLfoRate: 0.21, gainLfoDepth: 0.05 });
        this.bedOsc(bed, { type: 'sawtooth', freq: 41, gain: 0.05, lp: 120 });
        break;
      case 'drowning':
        this.bedNoise(bed, { type: 'lowpass', freq: 250, gain: 0.35, gainLfoRate: 0.05, gainLfoDepth: 0.15 });
        this.bedOsc(bed, { type: 'sine', freq: mtof(r - 12), gain: 0.1, tremRate: 0.06, tremDepth: 0.05 });
        this.bedNoise(bed, { type: 'bandpass', freq: 180, Q: 4, gain: 0.12, lfoRate: 0.04, lfoDepth: 60 });
        break;
      case 'voidfall':
        for (const iv of [24, 28, 32, 36]) {
          this.bedOsc(bed, { type: iv % 8 === 0 ? 'sine' : 'triangle', freq: mtof(r + iv), gain: 0.022, driftRate: rand(0.03, 0.11), driftCents: 25, tremRate: rand(0.05, 0.15), tremDepth: 0.015 });
        }
        this.bedNoise(bed, { type: 'highpass', freq: 6000, gain: 0.008, gainLfoRate: 0.09, gainLfoDepth: 0.006 });
        break;
      case 'extinction':
        this.bedNoise(bed, { type: 'bandpass', freq: 1100, Q: 0.8, gain: 0.08, lfoRate: 0.06, lfoDepth: 500, gainLfoRate: 0.09, gainLfoDepth: 0.04 });
        this.bedNoise(bed, { type: 'highpass', freq: 7000, gain: 0.012, gainLfoRate: 7, gainLfoDepth: 0.008 });
        this.bedNoise(bed, { type: 'lowpass', freq: 200, gain: 0.1 });
        break;
      case 'warfront':
        this.bedNoise(bed, { type: 'lowpass', freq: 80, gain: 0.45, gainLfoRate: 0.09, gainLfoDepth: 0.15, second: true });
        this.bedNoise(bed, { type: 'bandpass', freq: 2500, Q: 1.2, gain: 0.02, gainLfoRate: 3.3, gainLfoDepth: 0.015 });
        break;
      case 'singularity':
        this.bedOsc(bed, { type: 'square', freq: mtof(r - 12), gain: 0.04, lp: 300 });
        this.bedOsc(bed, { type: 'sine', freq: 120, gain: 0.02 });
        this.bedNoise(bed, { type: 'highpass', freq: 8000, gain: 0.006 });
        this.bedOsc(bed, { type: 'sine', freq: mtof(r + 48), gain: 0.006, tremRate: 8, tremDepth: 0.005 });
        break;
      case 'realm_zero':
        this.bedNoise(bed, { type: 'lowpass', freq: 100, gain: 0.5, gainLfoRate: 0.1, gainLfoDepth: 0.2, second: true });
        for (const iv of [24, 25, 31]) {
          this.bedOsc(bed, { type: 'triangle', freq: mtof(r + iv), gain: 0.018, driftRate: rand(0.03, 0.1), driftCents: 30, tremRate: rand(0.05, 0.15), tremDepth: 0.012 });
        }
        this.bedOsc(bed, { type: 'square', freq: mtof(r - 12), gain: 0.025, lp: 250 });
        break;
      default:
        break;
    }
    return bed;
  }

  // ======================================================================
  // Voice primitives (short-lived, self-stopping)
  // ======================================================================

  private canVoice(priority?: boolean): boolean {
    return this.voices < (priority ? MAX_VOICES_PRIORITY : MAX_VOICES);
  }

  private track(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    this.voices++;
    src.onended = (): void => {
      this.voices = Math.max(0, this.voices - 1);
      for (const n of nodes) { try { n.disconnect(); } catch { /* ignore */ } }
    };
  }

  private envelope(g: GainNode, t: number, attack: number, dur: number, peak: number, reverse?: boolean): number {
    const p = Math.max(SILENT * 2, peak);
    g.gain.setValueAtTime(SILENT, t);
    if (reverse) {
      g.gain.exponentialRampToValueAtTime(p, t + Math.max(0.01, dur - 0.04));
      g.gain.linearRampToValueAtTime(0, t + dur);
      return t + dur + 0.02;
    }
    const a = Math.max(0.002, Math.min(attack, dur * 0.9));
    g.gain.linearRampToValueAtTime(p, t + a);
    g.gain.exponentialRampToValueAtTime(SILENT, t + dur);
    return t + dur + 0.03;
  }

  /** Build tail chain (filter/shaper/pan) between src and dest. */
  private chain(src: AudioNode, g: GainNode, nodes: AudioNode[], dest: AudioNode, o: {
    filter?: ToneOpts['filter']; t: number; dur: number; pan?: number; shaper?: boolean;
  }): void {
    const ctx = this.ctx!;
    let head: AudioNode = src;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter.type;
      f.frequency.setValueAtTime(o.filter.freq, o.t);
      if (o.filter.freqEnd !== undefined) {
        f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filter.freqEnd), o.t + o.dur);
      }
      f.Q.value = o.filter.Q ?? 0.7;
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    if (o.shaper && this.distCurve) {
      const ws = ctx.createWaveShaper();
      ws.curve = this.distCurve;
      ws.oversample = 'none';
      head.connect(ws);
      head = ws;
      nodes.push(ws);
    }
    head.connect(g);
    if (o.pan !== undefined && o.pan !== 0) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p).connect(dest);
      nodes.push(p);
    } else {
      g.connect(dest);
    }
  }

  private tone(o: ToneOpts): void {
    if (!this.ctx || !this.canVoice(o.priority)) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.setValueAtTime(Math.max(1, o.freq), o.t);
    if (o.freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqEnd), o.t + o.dur);
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    const nodes: AudioNode[] = [osc, g];
    this.chain(osc, g, nodes, o.dest, { filter: o.filter, t: o.t, dur: o.dur, pan: o.pan, shaper: o.shaper });
    const end = this.envelope(g, o.t, o.attack ?? 0.005, o.dur, o.peak, o.reverse);
    osc.start(o.t);
    osc.stop(end);
    this.track(osc, nodes);
  }

  private noise(o: NoiseOpts): void {
    if (!this.ctx || !this.noiseBuf || !this.canVoice(o.priority)) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = o.dur > 1.8;
    src.playbackRate.value = o.rate ?? 1;
    const g = ctx.createGain();
    const nodes: AudioNode[] = [src, g];
    this.chain(src, g, nodes, o.dest, {
      filter: { type: o.type, freq: o.freq, freqEnd: o.freqEnd, Q: o.Q }, t: o.t, dur: o.dur, pan: o.pan, shaper: o.shaper,
    });
    const end = this.envelope(g, o.t, o.attack ?? 0.002, o.dur, o.peak, o.reverse);
    src.start(o.t, Math.random() * 1.5);
    src.stop(end);
    this.track(src, nodes);
  }

  // ======================================================================
  // Drums
  // ======================================================================

  private kick(t: number, v: number, dest: AudioNode, deep = false): void {
    this.tone({ t, freq: deep ? 120 : 150, freqEnd: deep ? 32 : 42, type: 'sine', dur: deep ? 0.5 : 0.28, peak: 0.9 * v, dest });
    this.noise({ t, dur: 0.015, peak: 0.25 * v, dest, type: 'lowpass', freq: 3000 });
  }

  private snare(t: number, v: number, dest: AudioNode, tight = false): void {
    this.noise({ t, dur: tight ? 0.09 : 0.18, peak: 0.45 * v, dest, type: 'bandpass', freq: tight ? 3500 : 1800, Q: 0.8 });
    this.tone({ t, freq: 220, freqEnd: 150, type: 'triangle', dur: 0.08, peak: 0.25 * v, dest });
  }

  private hat(t: number, v: number, dest: AudioNode, open = false): void {
    this.noise({ t, dur: open ? 0.22 : 0.04, peak: 0.16 * v, dest, type: 'highpass', freq: 7500, pan: rand(-0.3, 0.3) });
  }

  private tom(t: number, v: number, dest: AudioNode, freq: number): void {
    this.tone({ t, freq, freqEnd: freq * 0.55, type: 'sine', dur: 0.35, peak: 0.6 * v, dest });
    this.noise({ t, dur: 0.05, peak: 0.12 * v, dest, type: 'lowpass', freq: 1200 });
  }

  private clap(t: number, v: number, dest: AudioNode): void {
    for (let i = 0; i < 3; i++) {
      this.noise({ t: t + i * 0.011, dur: i === 2 ? 0.16 : 0.03, peak: 0.35 * v, dest, type: 'bandpass', freq: 1500, Q: 1.2 });
    }
  }

  private scheduleDrums(w: WorldProfile, pos: number, t: number, s16: number): void {
    const d = this.drumGain!;
    const I = this.intensity;
    const full = I >= 0.6 || this.boss;
    const mid = I >= 0.35 || this.boss;
    switch (w.drums) {
      case 'soft':
        if (pos === 0 || pos === 10) this.kick(t, 0.5, d);
        if (pos === 8) this.noise({ t, dur: 0.06, peak: 0.12, dest: d, type: 'bandpass', freq: 2500, Q: 2 });
        if (mid && pos % 4 === 2) this.hat(t, 0.4, d);
        break;
      case 'standard':
        if (pos === 0 || pos === 8 || (full && (pos === 6 || pos === 10))) this.kick(t, 1, d);
        if (pos === 4 || pos === 12) this.snare(t, 1, d);
        if (pos % 2 === 0 || (full && pos % 2 === 1)) this.hat(t, pos % 4 === 2 ? 0.9 : 0.55, d);
        break;
      case 'march':
        if (pos === 0 || pos === 8) this.kick(t, 0.9, d);
        if (pos % 4 === 0) this.snare(t, 0.9, d, true);
        if (mid && pos % 2 === 1) this.snare(t, 0.3, d, true);
        if (full && pos >= 12) this.snare(t + s16 * 0.5, 0.35, d, true);
        if (full && pos === 15) this.snare(t + s16 * 0.25, 0.4, d, true);
        break;
      case 'electro':
        if (pos % 4 === 0) this.kick(t, 1, d);
        if (pos === 4 || pos === 12) this.clap(t, 1, d);
        if (mid) this.hat(t, pos % 2 === 0 ? 0.5 : 0.8, d, full && pos % 4 === 2);
        else if (pos % 4 === 2) this.hat(t, 0.6, d);
        break;
      case 'tribal':
        if (pos === 0 || pos === 8) this.kick(t, 0.9, d, true);
        if ([0, 3, 6, 10, 12].includes(pos)) this.tom(t, 0.7, d, pos === 6 || pos === 12 ? 160 : 110);
        if (full && [14, 15].includes(pos)) this.tom(t, 0.6, d, 200);
        if (mid) this.noise({ t, dur: 0.03, peak: pos % 2 === 0 ? 0.1 : 0.06, dest: d, type: 'bandpass', freq: 6000, Q: 1.5 });
        break;
      case 'sparse':
        if (pos === 0 || (full && pos === 10)) this.kick(t, 0.8, d, true);
        if (pos === 8) (full ? this.snare(t, 0.8, d) : this.noise({ t, dur: 0.05, peak: 0.15, dest: d, type: 'bandpass', freq: 2200, Q: 3 }));
        if (mid && pos % 4 === 2) this.hat(t, 0.5, d);
        if (full && pos % 2 === 1) this.hat(t, 0.3, d);
        break;
      case 'cinematic':
        if (pos === 0 || pos === 6 || pos === 12) this.tom(t, 0.9, d, 80);
        if (pos === 0) this.kick(t, 0.8, d, true);
        if (full && pos % 4 === 2) this.tom(t, 0.4, d, 140);
        break;
      default:
        break;
    }
    if (this.boss) {
      if (pos % 4 === 0) this.kick(t, 1, d, true);
      if (pos % 4 === 2) this.kick(t, 0.6, d);
      if (pos % 2 === 1) this.hat(t, 0.45, d);
      if (pos === 14 || pos === 15) this.tom(t, 0.8, d, pos === 14 ? 130 : 95);
    }
  }

  // ======================================================================
  // Sequencer
  // ======================================================================

  private degMidi(w: WorldProfile, deg: number): number {
    const len = w.scale.length;
    const oct = Math.floor(deg / len);
    const idx = ((deg % len) + len) % len;
    return w.root + (w.scale[idx] ?? 0) + 12 * oct;
  }

  private chordAt(w: WorldProfile, bar: number): number {
    const idx = Math.floor(bar / w.chordBars) % w.prog.length;
    return w.prog[idx] ?? 0;
  }

  private scheduleStep(w: WorldProfile, step: number, t: number, s16: number): void {
    const bar = Math.floor(step / 16);
    const pos = step % 16;
    const deg = this.chordAt(w, bar);
    const I = this.intensity;
    const lg = this.lastLayer;

    // Pad: once per chord change.
    if (pos === 0 && bar % w.chordBars === 0) this.schedulePad(w, deg, t, s16 * 16 * w.chordBars);

    // Drums.
    if (lg.drum > 0.01 || this.boss) this.scheduleDrums(w, pos, t, s16);

    // Bass.
    if (lg.bass > 0.01 || this.boss) {
      const root = this.degMidi(w, deg) - 12 + (w.root < 38 ? 12 : 0);
      const dense = this.boss || I > 0.75;
      const hit = dense ? pos % 2 === 0 || w.drums === 'electro' : [0, 3, 6, 8, 11, 14].includes(pos);
      if (hit) {
        const m = pos === 6 || pos === 14 ? root + 12 : pos === 11 ? this.degMidi(w, deg + 4) - 12 : root;
        this.tone({
          t, freq: mtof(m), type: w.bassWave, dur: s16 * (dense ? 1.6 : 2.2), peak: 0.35,
          dest: this.bassGain!, filter: { type: 'lowpass', freq: 900 + 1200 * I, freqEnd: 180, Q: 4 },
        });
      }
    }

    // Arp.
    if (lg.arp > 0.01) {
      const pattern = [0, 2, 4, 7, 4, 2, 0, 4];
      const deg2 = deg + (pattern[pos % pattern.length] ?? 0) + w.scale.length; // +1 octave
      const m = this.degMidi(w, deg2) + 12;
      const sing = w.arpWave === 'square';
      this.tone({
        t, freq: mtof(m), type: w.arpWave, dur: s16 * 0.9, peak: sing ? 0.12 : 0.18, dest: this.arpGain!,
        filter: { type: 'lowpass', freq: sing ? 2600 : 3500, Q: 1 }, pan: pos % 2 === 0 ? -0.35 : 0.35,
      });
    }

    // Boss layer: low brass-like saw stack every half bar.
    if (this.boss && pos % 8 === 0) {
      const m = this.degMidi(w, deg) - 12 + (w.root < 38 ? 12 : 0);
      const dur = s16 * 8;
      for (const [iv, det] of [[0, -9], [0, 9], [7, 0], [12, -5]] as const) {
        this.tone({
          t, freq: mtof(m + iv), type: 'sawtooth', dur, peak: 0.12, attack: 0.08, detune: det, dest: this.bossGain!,
          filter: { type: 'lowpass', freq: 1400, freqEnd: 300, Q: 2 }, priority: true,
        });
      }
    }
  }

  private schedulePad(w: WorldProfile, deg: number, t: number, dur: number): void {
    const dest = this.padGain!;
    const notes = [deg, deg + 2, deg + 4].map((d) => this.degMidi(w, d) + 12);
    const over = Math.min(1.5, dur * 0.25);
    const len = dur + over;
    switch (w.pad) {
      case 'warm':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m), type: 'triangle', dur: len, peak: 0.07, attack: len * 0.35, detune: rand(-6, 6), dest, filter: { type: 'lowpass', freq: 1200 } });
        }
        break;
      case 'glass':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m + 12), type: 'sine', dur: len, peak: 0.05, attack: len * 0.4, dest });
          this.tone({ t, freq: mtof(m + 24), type: 'sine', dur: len * 0.7, peak: 0.015, attack: len * 0.3, detune: 7, dest });
        }
        break;
      case 'swell':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m), freqEnd: mtof(m) * rand(0.985, 1.015), type: 'triangle', dur, peak: 0.07, reverse: true, dest, filter: { type: 'lowpass', freq: 400, freqEnd: 2400 } });
        }
        break;
      case 'dark':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m - 12), type: 'sawtooth', dur: len, peak: 0.05, attack: len * 0.3, detune: rand(-8, 8), dest, filter: { type: 'lowpass', freq: 600, Q: 1 } });
        }
        break;
      case 'digital':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m), type: 'square', dur: len, peak: 0.03, attack: len * 0.2, dest, filter: { type: 'lowpass', freq: 900, Q: 3 } });
        }
        break;
      case 'cinematic':
        for (const m of notes) {
          this.tone({ t, freq: mtof(m), type: 'sawtooth', dur: len, peak: 0.035, attack: len * 0.45, detune: rand(-10, 10), dest, filter: { type: 'lowpass', freq: 700, Q: 0.7 } });
        }
        this.tone({ t, freq: mtof(notes[0]! - 24), type: 'sine', dur: len, peak: 0.2, attack: len * 0.5, dest });
        break;
      default:
        break;
    }
  }

  // ======================================================================
  // Ambient events
  // ======================================================================

  private ambientEvent(ev: AmbientEvent, t: number, w: WorldProfile): void {
    const d = this.ambGain!;
    switch (ev) {
      case 'debris':
        this.noise({ t, dur: rand(0.01, 0.05), peak: rand(0.05, 0.15), dest: d, type: 'bandpass', freq: rand(1500, 5000), Q: 2, pan: rand(-0.8, 0.8) });
        break;
      case 'ember':
        this.noise({ t, dur: rand(0.005, 0.015), peak: rand(0.08, 0.25), dest: d, type: 'highpass', freq: rand(2500, 7000), pan: rand(-0.9, 0.9) });
        break;
      case 'bubble': {
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f = rand(300, 700);
          this.tone({ t: t + i * rand(0.05, 0.12), freq: f, freqEnd: f * rand(2, 3), type: 'sine', dur: rand(0.04, 0.09), peak: 0.08, dest: d, pan: rand(-0.6, 0.6) });
        }
        break;
      }
      case 'whale': {
        const f = rand(180, 260);
        this.tone({ t, freq: f, freqEnd: f * rand(0.55, 0.75), type: 'sine', dur: rand(3, 5), peak: 0.07, attack: 1.2, dest: d, filter: { type: 'lowpass', freq: 600 }, pan: rand(-0.5, 0.5) });
        this.tone({ t, freq: f * 2.01, freqEnd: f * 1.4, type: 'triangle', dur: 3.5, peak: 0.015, attack: 1.5, dest: d, filter: { type: 'lowpass', freq: 800 } });
        break;
      }
      case 'chirp': {
        const f = rand(2800, 6000);
        const reps = 2 + Math.floor(Math.random() * 3);
        const gap = rand(0.04, 0.09);
        const pan = rand(-0.9, 0.9);
        for (let i = 0; i < reps; i++) {
          this.tone({ t: t + i * gap, freq: f, freqEnd: f * rand(0.7, 1.3), type: 'sine', dur: gap * 0.7, peak: 0.03, dest: d, pan });
        }
        break;
      }
      case 'artillery': {
        const pan = rand(-0.7, 0.7);
        this.tone({ t, freq: rand(55, 75), freqEnd: 28, type: 'sine', dur: 1.4, peak: 0.45, dest: d, pan });
        this.noise({ t, dur: 1.8, peak: 0.35, attack: 0.01, dest: d, type: 'lowpass', freq: 400, freqEnd: 60, pan });
        break;
      }
      case 'radio':
        this.noise({ t, dur: rand(0.3, 0.8), peak: 0.04, dest: d, type: 'bandpass', freq: rand(1500, 3000), Q: 4 });
        this.tone({ t: t + 0.05, freq: 1000, type: 'square', dur: 0.06, peak: 0.01, dest: d, filter: { type: 'bandpass', freq: 1200, Q: 3 } });
        break;
      case 'stepped':
      case 'glitch': {
        if (!this.ctx || !this.canVoice()) return;
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        const steps = ev === 'glitch' ? 10 : 6 + Math.floor(Math.random() * 6);
        const sd = ev === 'glitch' ? 0.025 : 0.06;
        for (let i = 0; i < steps; i++) {
          const m = this.degMidi(w, Math.floor(Math.random() * 10)) + 24 + (ev === 'glitch' ? 12 : 0);
          osc.frequency.setValueAtTime(mtof(m), t + i * sd);
        }
        const g = ctx.createGain();
        const nodes: AudioNode[] = [osc, g];
        this.chain(osc, g, nodes, d, { filter: { type: 'bandpass', freq: 2200, Q: 1.5 }, t, dur: steps * sd, pan: rand(-0.7, 0.7) });
        const end = this.envelope(g, t, 0.003, steps * sd, ev === 'glitch' ? 0.03 : 0.025);
        osc.start(t);
        osc.stop(end);
        this.track(osc, nodes);
        break;
      }
      case 'tinkle':
        this.tone({ t, freq: mtof(this.degMidi(w, Math.floor(rand(0, 7))) + 48), type: 'sine', dur: 1.2, peak: 0.02, dest: d, pan: rand(-0.8, 0.8) });
        break;
      case 'reverseSwell': {
        const m = this.degMidi(w, Math.floor(rand(0, 6))) + 24;
        this.tone({ t, freq: mtof(m), type: 'triangle', dur: rand(1.5, 2.5), peak: 0.05, reverse: true, dest: d, filter: { type: 'lowpass', freq: 300, freqEnd: 3000 }, pan: rand(-0.6, 0.6) });
        break;
      }
      case 'chime':
        this.tone({ t, freq: mtof(this.degMidi(w, Math.floor(rand(0, 7))) + 36), type: 'sine', dur: 2, peak: 0.025, dest: d, pan: rand(-0.6, 0.6) });
        break;
      case 'subSwell':
        this.tone({ t, freq: mtof(w.root - 12), type: 'sine', dur: 5, peak: 0.25, attack: 2.5, dest: d });
        break;
      default:
        break;
    }
  }

  // ======================================================================
  // Infection layer
  // ======================================================================

  private applyInfection(): void {
    const ctx = this.ctx;
    if (!ctx || !this.whisperGain) return;
    const now = ctx.currentTime;
    if (this.infection >= 4 && !this.drone) {
      const bed = this.newBed(this.whisperGain);
      const ws = ctx.createWaveShaper();
      ws.curve = this.distCurve;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      lp.Q.value = 3;
      const pre = ctx.createGain();
      pre.gain.value = 1;
      pre.connect(ws).connect(lp).connect(bed.gain);
      bed.nodes.push(ws, lp, pre);
      this.bedOsc(bed, { type: 'sawtooth', freq: 36.7, gain: 0.35, driftRate: 0.13, driftCents: 30, dest: pre });
      this.bedOsc(bed, { type: 'sawtooth', freq: 37.4, gain: 0.35, driftRate: 0.09, driftCents: 25, dest: pre });
      this.bedOsc(bed, { type: 'sine', freq: 27.5, gain: 0.4, tremRate: 0.3, tremDepth: 0.2 });
      this.lfo(bed, 0.2, 180, lp.frequency);
      bed.gain.gain.setValueAtTime(SILENT, now);
      bed.gain.gain.setTargetAtTime(0.35, now, 1.2);
      this.drone = bed;
    } else if (this.infection < 4 && this.drone) {
      this.fadeOutBed(this.drone, now, 0.8);
      this.drone = null;
    }
    this.nextBeatTime = 0;
  }

  private updateInfection(now: number, dt: number): void {
    const s = this.infection;
    if (s <= 0 || !this.whisperGain) return;
    const whisperRate = s === 1 ? 0.15 : s === 2 ? 0.2 : s === 3 ? 0.4 : 0.55;
    if (Math.random() < whisperRate * dt) this.whisper(now + 0.05, s === 1 ? 0.04 : s === 2 ? 0.05 : 0.09);
    if (s >= 2) {
      const bpm = s === 2 ? 66 : s === 3 ? 84 : 100;
      const period = 60 / bpm;
      if (this.nextBeatTime < now - 0.25 || this.nextBeatTime === 0) this.nextBeatTime = now + 0.05;
      while (this.nextBeatTime < now + LOOKAHEAD) {
        this.heartbeat(this.nextBeatTime, s >= 3, s === 2 ? 0.35 : 0.55);
        this.nextBeatTime += period;
      }
    }
  }

  /** Lub-dub heartbeat. */
  private heartbeat(t: number, distorted: boolean, v: number, dest?: AudioNode): void {
    const d = dest ?? this.whisperGain!;
    const f = distorted ? { type: 'lowpass' as BiquadFilterType, freq: 260, Q: 2 } : undefined;
    this.tone({ t, freq: 60, freqEnd: 38, type: 'sine', dur: 0.16, peak: v, dest: d, shaper: distorted, filter: f, priority: true });
    this.tone({ t: t + 0.19, freq: 52, freqEnd: 34, type: 'sine', dur: 0.14, peak: v * 0.7, dest: d, shaper: distorted, filter: f, priority: true });
    if (distorted) this.noise({ t, dur: 0.12, peak: v * 0.2, dest: d, type: 'lowpass', freq: 500, priority: true });
  }

  /** Formant-filtered noise whisper with fluttering amplitude. */
  private whisper(t: number, v: number, dest?: AudioNode): void {
    if (!this.ctx || !this.noiseBuf || !this.canVoice(true)) return;
    const ctx = this.ctx;
    const dur = rand(0.4, 1.2);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const [f1, f2] = FORMANTS[Math.floor(Math.random() * FORMANTS.length)] ?? [500, 1500];
    const b1 = ctx.createBiquadFilter();
    b1.type = 'bandpass'; b1.frequency.value = f1; b1.Q.value = 8;
    const b2 = ctx.createBiquadFilter();
    b2.type = 'bandpass'; b2.frequency.value = f2; b2.Q.value = 10;
    b2.frequency.linearRampToValueAtTime(f2 * rand(0.8, 1.2), t + dur);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1800;
    const flutter = ctx.createGain();
    flutter.gain.setValueAtTime(0.3, t);
    for (let x = 0.03; x < dur; x += rand(0.03, 0.08)) flutter.gain.setValueAtTime(rand(0.15, 1), t + x);
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);
    src.connect(b1); src.connect(b2); src.connect(hp);
    b1.connect(flutter); b2.connect(flutter);
    const hg = ctx.createGain(); hg.gain.value = 0.25;
    hp.connect(hg).connect(flutter);
    flutter.connect(g).connect(pan).connect(dest ?? this.whisperGain!);
    const end = this.envelope(g, t, dur * 0.3, dur, v * 4);
    src.start(t, Math.random() * 0.7);
    src.stop(end);
    this.track(src, [src, b1, b2, hp, hg, flutter, g, pan]);
  }

  // ======================================================================
  // Stingers
  // ======================================================================

  private dipMusic(t: number, amount: number, hold: number): void {
    const g = this.sideGain;
    if (!g) return;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(amount, t, 0.05);
    g.gain.setTargetAtTime(1, t + hold, 0.6);
  }

  private stBossIntro(t: number): void {
    const d = this.stingerGain!;
    this.dipMusic(t, 0.35, 2.2);
    const base = mtof(33);
    for (const [mul, det] of [[1, -12], [1, 12], [1.5, 0], [2, -7], [2, 7], [0.5, 0]] as const) {
      this.tone({ t, freq: base * mul * 1.12, freqEnd: base * mul * 0.94, type: 'sawtooth', dur: 2.5, peak: 0.13, attack: 0.04, detune: det, dest: d, filter: { type: 'lowpass', freq: 2200, freqEnd: 250, Q: 3 }, priority: true });
    }
    this.tone({ t, freq: 65, freqEnd: 30, type: 'sine', dur: 2.6, peak: 0.7, dest: d, priority: true });
    this.noise({ t, dur: 1.2, peak: 0.5, dest: d, type: 'lowpass', freq: 2500, freqEnd: 80, priority: true });
  }

  private stVictory(t: number): void {
    const d = this.stingerGain!;
    const root = 60;
    [0, 4, 7, 12, 16, 19, 24].forEach((iv, i) => {
      this.tone({ t: t + i * 0.09, freq: mtof(root + iv), type: 'triangle', dur: 0.9, peak: 0.16, dest: d, priority: true });
    });
    for (const iv of [0, 4, 7]) this.tone({ t: t + 0.65, freq: mtof(root + 12 + iv), type: 'sawtooth', dur: 1.6, peak: 0.05, attack: 0.05, dest: d, filter: { type: 'lowpass', freq: 3000 }, priority: true });
    this.noise({ t: t + 0.6, dur: 1.6, peak: 0.05, attack: 0.3, dest: d, type: 'highpass', freq: 8000, priority: true });
  }

  private stDefeat(t: number): void {
    const d = this.stingerGain!;
    [12, 10, 7, 3, 0].forEach((iv, i) => {
      this.tone({ t: t + i * 0.28, freq: mtof(57 + iv), type: 'triangle', dur: 1.1, peak: 0.15, dest: d, filter: { type: 'lowpass', freq: 1800 }, priority: true });
    });
    for (const iv of [0, 3, 7]) this.tone({ t: t + 1.3, freq: mtof(45 + iv), type: 'sawtooth', dur: 2.2, peak: 0.06, attack: 0.1, dest: d, filter: { type: 'lowpass', freq: 900, freqEnd: 200 }, priority: true });
  }

  private stChapter(t: number): void {
    const d = this.stingerGain!;
    const f = 73;
    for (const [ratio, amp, dur] of [[1, 0.35, 5], [2.76, 0.16, 3.5], [5.4, 0.08, 2.5], [8.93, 0.05, 1.6], [0.5, 0.25, 5]] as const) {
      this.tone({ t, freq: f * ratio, type: 'sine', dur, peak: amp, attack: 0.005, dest: d, priority: true });
    }
    this.noise({ t, dur: 0.08, peak: 0.15, dest: d, type: 'bandpass', freq: 800, Q: 1, priority: true });
  }

  private stFracture(t: number): void {
    const d = this.stingerGain!;
    this.noise({ t, dur: 1.2, peak: 0.35, reverse: true, dest: d, type: 'bandpass', freq: 300, freqEnd: 5000, Q: 1.5, priority: true });
    this.tone({ t, freq: 110, freqEnd: 440, type: 'sawtooth', dur: 1.2, peak: 0.12, reverse: true, dest: d, filter: { type: 'lowpass', freq: 500, freqEnd: 4000 }, priority: true });
    for (let i = 0; i < 8; i++) {
      const tt = t + 1.2 + i * 0.045;
      this.tone({ t: tt, freq: rand(200, 1600), type: 'square', dur: 0.03, peak: 0.08, dest: d, priority: true });
      if (i % 2 === 0) this.noise({ t: tt, dur: 0.025, peak: 0.18, dest: d, type: 'highpass', freq: 3000, priority: true });
    }
  }

  private stCollapse(t: number): void {
    const d = this.stingerGain!;
    this.dipMusic(t, 0.5, 2.5);
    for (let i = 0; i < 6; i++) {
      this.tone({ t: t + i * 0.5, freq: i % 2 === 0 ? 880 : 660, type: 'square', dur: 0.48, peak: 0.06, attack: 0.02, dest: d, filter: { type: 'lowpass', freq: 2500 }, priority: true });
    }
    this.noise({ t, dur: 3, peak: 0.5, attack: 0.4, dest: d, type: 'lowpass', freq: 140, Q: 0.7, priority: true });
    this.tone({ t, freq: 45, freqEnd: 30, type: 'sine', dur: 3, peak: 0.4, attack: 0.3, dest: d, priority: true });
  }

  private stInfection(t: number): void {
    const d = this.stingerGain!;
    this.heartbeat(t, true, 0.8, d);
    for (let i = 0; i < 3; i++) this.whisper(t + 0.1 + i * 0.12, 0.08, d);
  }

  private stConversion(t: number): void {
    const d = this.stingerGain!;
    this.dipMusic(t, 0.4, 1.8);
    for (const [f1, f2] of [[700, 300], [1200, 600], [2500, 900]] as const) {
      this.tone({ t, freq: 90, freqEnd: 55, type: 'sawtooth', dur: 2, peak: 0.22, attack: 0.08, dest: d, shaper: true, filter: { type: 'bandpass', freq: f1, freqEnd: f2, Q: 6 }, priority: true });
    }
    this.tone({ t, freq: 46, freqEnd: 30, type: 'sawtooth', dur: 2, peak: 0.25, attack: 0.05, dest: d, shaper: true, filter: { type: 'lowpass', freq: 300 }, priority: true });
    this.noise({ t, dur: 1.6, peak: 0.25, attack: 0.05, dest: d, type: 'bandpass', freq: 900, freqEnd: 300, Q: 2, shaper: true, priority: true });
  }

  private stLore(t: number): void {
    const d = this.stingerGain!;
    [84, 91, 88].forEach((m, i) => {
      this.tone({ t: t + i * 0.08, freq: mtof(m), type: 'sine', dur: 0.6, peak: 0.08, dest: d, priority: true });
      this.tone({ t: t + i * 0.08, freq: mtof(m) * 2.01, type: 'sine', dur: 0.25, peak: 0.02, dest: d, priority: true });
    });
  }

  private stObjective(t: number): void {
    const d = this.stingerGain!;
    this.tone({ t, freq: mtof(76), type: 'triangle', dur: 0.18, peak: 0.18, dest: d, priority: true });
    this.tone({ t: t + 0.12, freq: mtof(83), type: 'triangle', dur: 0.45, peak: 0.18, dest: d, priority: true });
    this.tone({ t: t + 0.12, freq: mtof(95), type: 'sine', dur: 0.3, peak: 0.04, dest: d, priority: true });
  }

  private stLevelUp(t: number): void {
    const d = this.stingerGain!;
    [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => {
      this.tone({ t: t + i * 0.05, freq: mtof(m), type: 'square', dur: 0.35, peak: 0.05, dest: d, filter: { type: 'lowpass', freq: 5000 }, pan: (i % 2 ? 1 : -1) * 0.4, priority: true });
      this.tone({ t: t + i * 0.05 + 0.02, freq: mtof(m + 12), type: 'sine', dur: 0.5, peak: 0.03, dest: d, priority: true });
    });
    this.noise({ t, dur: 0.8, peak: 0.04, attack: 0.2, dest: d, type: 'highpass', freq: 9000, priority: true });
  }

  private stPortalTransit(t: number): void {
    const d = this.stingerGain!;
    this.dipMusic(t, 0.28, 1.4);
    this.tone({ t, freq: 80, freqEnd: 340, type: 'sine', dur: 1.05, peak: 0.28, attack: 0.55, reverse: true, dest: d, priority: true });
    this.tone({ t: t + 0.12, freq: 220, freqEnd: 880, type: 'triangle', dur: 0.95, peak: 0.14, attack: 0.45, dest: d, filter: { type: 'bandpass', freq: 600, freqEnd: 2400, Q: 2 }, priority: true });
    this.noise({ t: t + 0.05, dur: 1.1, peak: 0.18, attack: 0.55, dest: d, type: 'bandpass', freq: 420, freqEnd: 2600, Q: 1.6, priority: true });
    this.tone({ t: t + 0.82, freq: 64, freqEnd: 38, type: 'sine', dur: 0.75, peak: 0.34, attack: 0.02, dest: d, priority: true });
  }
}
