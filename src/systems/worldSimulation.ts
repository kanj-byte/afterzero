import * as THREE from 'three';
import type { PlayableDimensionId, WeatherStateId } from '../types.js';

export type RandomEncounterKind =
  | 'convoy_ambush'
  | 'injured_traveller'
  | 'band_zero_signal'
  | 'apex_intrusion'
  | 'faction_skirmish';

export interface ActiveWorldEncounter {
  id: string;
  kind: RandomEncounterKind;
  title: string;
  description: string;
  pos: THREE.Vector3;
  resolved: boolean;
  ttl: number;
  rewardShards: number;
  rewardScrap: number;
  factionId?: string;
}

export interface DayNightLightingState {
  hours: number;
  timeLabel: string;
  phaseName: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  sunDir: [number, number, number];
  sunIntensityScale: number;
  hemiIntensityScale: number;
  nightFactor: number; // 0 = full day, 1 = deep night
  starBoost: number;
  lanternGlow: number;
  skyTintHex: number;
}

const ENCOUNTER_TEMPLATES: ReadonlyArray<{
  kind: RandomEncounterKind;
  title: string;
  description: string;
  rewardShards: number;
  rewardScrap: number;
}> = [
  {
    kind: 'convoy_ambush',
    title: 'SUPPLY CONVOY UNDER ATTACK',
    description: 'Hostile raiders ambushed a local faction supply runner — clear the threat to earn Faction Trust & Scrap!',
    rewardShards: 35,
    rewardScrap: 40,
  },
  {
    kind: 'injured_traveller',
    title: 'INJURED TRAVELLER IN THE WILDS',
    description: 'A wounded scout collapsed near a fractured ridge — approach and press [E] to stabilize them for hidden Vault intel.',
    rewardShards: 40,
    rewardScrap: 25,
  },
  {
    kind: 'band_zero_signal',
    title: 'ENCRYPTED BAND-ZERO INTERCEPT',
    description: 'A rogue Fracture relay pod dropped nearby transmitting Julian Vane’s encrypted voice coordinates — press [E] to decode!',
    rewardShards: 50,
    rewardScrap: 20,
  },
  {
    kind: 'apex_intrusion',
    title: 'APEX PREDATOR PERIMETER BREACH',
    description: 'An elite mutated Stalker-Brute crossed into the settlement perimeter — eliminate it to protect the civilians!',
    rewardShards: 45,
    rewardScrap: 35,
  },
  {
    kind: 'faction_skirmish',
    title: 'CONTESTED FRONTIER CACHE',
    description: 'A high-value salvage pod landed in contested territory — secure it [E] before enemy patrols lock it down.',
    rewardShards: 30,
    rewardScrap: 55,
  },
];

export class WorldSimulationEngine {
  /** Simulated in-world clock in hours (0.0 .. 24.0). Starts at crisp golden morning 09:30. */
  public timeHours = 9.5;
  /** 1 in-game hour per 38 real seconds -> full 24h cycle every ~15 minutes */
  public hoursPerSecond = 1 / 38;
  public weather: WeatherStateId = 'clear';
  public weatherBlend = 0; // 0 = clear, 1 = intense storm
  private weatherTimer = 75;
  private encounterTimer = 26;
  public activeEncounter: ActiveWorldEncounter | null = null;
  private encounterSeq = 0;

  public setTimeHours(h: number): void {
    this.timeHours = ((h % 24) + 24) % 24;
  }

  public advanceHours(deltaHours: number): void {
    this.setTimeHours(this.timeHours + deltaHours);
  }

  public setWeather(w: WeatherStateId): void {
    this.weather = w;
    this.weatherTimer = 80;
  }

  public getDayNightState(): DayNightLightingState {
    const h = this.timeHours;
    const hh = Math.floor(h);
    const mm = Math.floor((h - hh) * 60);
    const timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    // Sun angle sweeps across the sky from 06:00 (east) -> 12:00 (zenith) -> 18:00 (west)
    const dayAngle = ((h - 6) / 12) * Math.PI;
    const rawElev = Math.sin(dayAngle);
    const nightFactor = THREE.MathUtils.clamp((-rawElev + 0.12) / 0.48, 0, 1);

    // Keep directional light safely elevated for crisp moonlit shadows at night!
    const clampedY = Math.max(0.24, Math.abs(rawElev) * 0.72 + 0.24);
    const sunX = Math.cos(dayAngle) * 0.78;
    const sunZ = -0.58;
    const len = Math.hypot(sunX, clampedY, sunZ) || 1;

    let phaseName: DayNightLightingState['phaseName'] = 'DAY';
    let skyTintHex = 0xffffff;
    if (h >= 5.2 && h < 8.0) {
      phaseName = 'DAWN';
      skyTintHex = 0xffcfa0;
    } else if (h >= 8.0 && h < 17.0) {
      phaseName = 'DAY';
      skyTintHex = 0xffffff;
    } else if (h >= 17.0 && h < 20.0) {
      phaseName = 'DUSK';
      skyTintHex = 0xff9d68;
    } else {
      phaseName = 'NIGHT';
      skyTintHex = 0x7aa4dc;
    }

    return {
      hours: h,
      timeLabel,
      phaseName,
      sunDir: [sunX / len, clampedY / len, sunZ / len],
      sunIntensityScale: THREE.MathUtils.lerp(1.04, 0.42, nightFactor),
      hemiIntensityScale: THREE.MathUtils.lerp(1.0, 0.56, nightFactor),
      nightFactor,
      starBoost: nightFactor * 0.85,
      lanternGlow: THREE.MathUtils.smoothstep(nightFactor, 0.15, 0.7),
      skyTintHex,
    };
  }

  public update(
    dt: number,
    worldId: PlayableDimensionId | 'haven' | 'multiverse_hub' | 'realm_zero',
    playerPos: THREE.Vector3,
    getGroundY: (x: number, z: number) => number,
    allowEncounters: boolean
  ): {
    dayNight: DayNightLightingState;
    weatherFogScale: number;
    spawnedEncounter: ActiveWorldEncounter | null;
    weatherChangedTo: WeatherStateId | null;
  } {
    this.timeHours = (this.timeHours + dt * this.hoursPerSecond) % 24;
    const dayNight = this.getDayNightState();

    // Dynamic Weather Progression
    let weatherChangedTo: WeatherStateId | null = null;
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 65 + Math.random() * 45;
      const cycle: WeatherStateId[] = ['clear', 'overcast', 'squall', 'storm'];
      const next = cycle[(cycle.indexOf(this.weather) + 1) % cycle.length];
      if (next !== this.weather) {
        this.weather = next;
        weatherChangedTo = next;
      }
    }
    const targetBlend =
      this.weather === 'storm' ? 1.0 : this.weather === 'squall' ? 0.65 : this.weather === 'overcast' ? 0.3 : 0.0;
    this.weatherBlend = THREE.MathUtils.lerp(this.weatherBlend, targetBlend, 1 - Math.exp(-0.5 * dt));
    const weatherFogScale = 1.0 + this.weatherBlend * 0.42;

    // Random World Encounters (only inside the 8 expanded open-world dimensions!)
    let spawnedEncounter: ActiveWorldEncounter | null = null;
    if (this.activeEncounter) {
      this.activeEncounter.ttl -= dt;
      if (this.activeEncounter.ttl <= 0 || this.activeEncounter.resolved) {
        this.activeEncounter = null;
      }
    }

    if (
      allowEncounters &&
      worldId !== 'haven' &&
      worldId !== 'multiverse_hub' &&
      worldId !== 'realm_zero' &&
      !this.activeEncounter
    ) {
      this.encounterTimer -= dt;
      if (this.encounterTimer <= 0) {
        this.encounterTimer = 58 + Math.random() * 32;
        const tpl = ENCOUNTER_TEMPLATES[this.encounterSeq % ENCOUNTER_TEMPLATES.length];
        this.encounterSeq++;
        const angle = Math.random() * Math.PI * 2;
        const dist = 34 + Math.random() * 42;
        const ex = THREE.MathUtils.clamp(playerPos.x + Math.cos(angle) * dist, -125, 125);
        const ez = THREE.MathUtils.clamp(playerPos.z + Math.sin(angle) * dist, -125, 125);
        const ey = getGroundY(ex, ez);
        this.activeEncounter = {
          id: `enc_${worldId}_${this.encounterSeq}`,
          kind: tpl.kind,
          title: tpl.title,
          description: tpl.description,
          pos: new THREE.Vector3(ex, ey, ez),
          resolved: false,
          ttl: 95,
          rewardShards: tpl.rewardShards,
          rewardScrap: tpl.rewardScrap,
        };
        spawnedEncounter = this.activeEncounter;
      }
    }

    return { dayNight, weatherFogScale, spawnedEncounter, weatherChangedTo };
  }

  public clearEncounter(): void {
    this.activeEncounter = null;
  }
}
