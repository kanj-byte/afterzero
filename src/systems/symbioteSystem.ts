import { computeInfectionStage } from '../core/rules.js';
import type { EvolutionPath, InfectionStage } from '../types.js';

// ============================================================================
// 1. SYMBIOTE STAGE DEFINITIONS (Stages 0..4)
// ============================================================================

export type SymbioteStageCode =
  | 'clean'
  | 'contact'
  | 'transformation'
  | 'corruption'
  | 'full_conversion';

export type SymbioteAbilityId =
  | 'tendril_lash'
  | 'corrupt_bloom'
  | 'apex_pounce'
  | 'hive_roar';

export type SymbioteAbilitySlot = 1 | 2 | 3 | 4;
export type SymbioteAbilitySlotIndex = 0 | 1 | 2 | 3;

export interface SymbioteStageDef {
  readonly stage: InfectionStage;
  readonly code: SymbioteStageCode;
  readonly name: string;
  readonly label: string;
  readonly minInfection: number;
  readonly maxInfection: number;
  readonly color: string;
  readonly hexColor: number;
  /** General damage bonus (e.g. 0.15 = +15%). */
  readonly damageBonus: number;
  /** Melee damage bonus (e.g. 0.65 = +65% at Stage 4). */
  readonly meleeDamageBonus: number;
  /** Movement speed bonus (e.g. 0.22 = +22%). */
  readonly speedBonus: number;
  /** Jump velocity/height multiplier (1.45 bounding leap at Stage 4). */
  readonly jumpMultiplier: number;
  /** Fracture energy regeneration bonus (e.g. 0.08 = +8%). */
  readonly energyRegenBonus: number;
  /** Base HP drain per second before path & Mental Anchor mitigation. */
  readonly hpDrainPerSec: number;
  readonly hasWhispers: boolean;
  readonly hasLossOfControl: boolean;
  readonly triggersQuarantineAlarm: boolean;
  readonly canInfectEnemies: boolean;
  readonly canInfectNpcs: boolean;
  readonly canInfectAllies: boolean;
  readonly isFullCreature: boolean;
  readonly unlockedAbilities: readonly SymbioteAbilityId[];
  readonly visualSummary: string;
  readonly effectsSummary: string;
  readonly transitionBanner: string;
  readonly transitionDetail: string;
}

export const SYMBIOTE_STAGES: readonly [
  SymbioteStageDef,
  SymbioteStageDef,
  SymbioteStageDef,
  SymbioteStageDef,
  SymbioteStageDef,
] = [
  {
    stage: 0,
    code: 'clean',
    name: 'CLEAN',
    label: 'Stage 0: Clean',
    minInfection: 0,
    maxInfection: 0,
    color: '#2de2ff',
    hexColor: 0x2de2ff,
    damageBonus: 0,
    meleeDamageBonus: 0,
    speedBonus: 0,
    jumpMultiplier: 1.0,
    energyRegenBonus: 0,
    hpDrainPerSec: 0,
    hasWhispers: false,
    hasLossOfControl: false,
    triggersQuarantineAlarm: false,
    canInfectEnemies: false,
    canInfectNpcs: false,
    canInfectAllies: false,
    isFullCreature: false,
    unlockedAbilities: [],
    visualSummary: 'Standard Vanguard exo-suit; no active symbiote biomass detected.',
    effectsSummary: 'Baseline Vanguard physiology and full Last Haven clearance.',
    transitionBanner: 'BIO-SIGNATURE PURGED — CLEAN',
    transitionDetail: 'Symbiote biomass neutralized. All Vanguard suit systems nominal.',
  },
  {
    stage: 1,
    code: 'contact',
    name: 'CONTACT',
    label: 'Stage 1: Contact',
    minInfection: 1,
    maxInfection: 24,
    color: '#c06bff',
    hexColor: 0xc06bff,
    damageBonus: 0,
    meleeDamageBonus: 0,
    speedBonus: 0,
    jumpMultiplier: 1.0,
    energyRegenBonus: 0.08,
    hpDrainPerSec: 0,
    hasWhispers: true,
    hasLossOfControl: false,
    triggersQuarantineAlarm: false,
    canInfectEnemies: false,
    canInfectNpcs: false,
    canInfectAllies: false,
    isFullCreature: false,
    unlockedAbilities: [],
    visualSummary: 'Subtle violet bio-spores orbit the rig with faint crimson neural veining.',
    effectsSummary: 'Chorus whispers begin. +8% Fracture energy regeneration.',
    transitionBanner: 'SYMBIOTE STAGE 1 — CONTACT',
    transitionDetail: 'Subtle bio-shifts and Chorus whispers detected. +8% Fracture energy regen.',
  },
  {
    stage: 2,
    code: 'transformation',
    name: 'TRANSFORMATION',
    label: 'Stage 2: Transformation',
    minInfection: 25,
    maxInfection: 54,
    color: '#e040fb',
    hexColor: 0xe040fb,
    damageBonus: 0.15,
    meleeDamageBonus: 0.15,
    speedBonus: 0.12,
    jumpMultiplier: 1.08,
    energyRegenBonus: 0.08,
    hpDrainPerSec: 0,
    hasWhispers: true,
    hasLossOfControl: false,
    triggersQuarantineAlarm: false,
    canInfectEnemies: true,
    canInfectNpcs: false,
    canInfectAllies: false,
    isFullCreature: false,
    unlockedAbilities: ['tendril_lash'],
    visualSummary: 'Dorsal bio-tendrils erupt along the spine as pulsing tendrils fuse into armor seams.',
    effectsSummary: '+15% damage, +12% movement speed. Unlocks Tendril Lash [Z].',
    transitionBanner: 'SYMBIOTE STAGE 2 — TRANSFORMATION',
    transitionDetail: 'Dorsal bio-tendrils emerged. +15% dmg, +12% speed. Unlocked: Tendril Lash [Z].',
  },
  {
    stage: 3,
    code: 'corruption',
    name: 'CORRUPTION',
    label: 'Stage 3: Corruption',
    minInfection: 55,
    maxInfection: 89,
    color: '#ff2e63',
    hexColor: 0xff2e63,
    damageBonus: 0.35,
    meleeDamageBonus: 0.35,
    speedBonus: 0.22,
    jumpMultiplier: 1.18,
    energyRegenBonus: 0.12,
    hpDrainPerSec: 1.2,
    hasWhispers: true,
    hasLossOfControl: true,
    triggersQuarantineAlarm: true,
    canInfectEnemies: true,
    canInfectNpcs: false,
    canInfectAllies: false,
    isFullCreature: false,
    unlockedAbilities: ['tendril_lash', 'corrupt_bloom'],
    visualSummary: 'Dark chitinous carapace and heavy glowing crimson veins overtake the exo-suit.',
    effectsSummary:
      '+35% damage, +22% speed. Unlocks Corrupt Bloom [H]. Periodic Loss-of-Control impulses; Haven NPCs sound quarantine alarm.',
    transitionBanner: 'SYMBIOTE STAGE 3 — CORRUPTION',
    transitionDetail:
      'Dark carapace active. +35% dmg, +22% speed. Unlocked: Corrupt Bloom [H]. Warning: neural impulses & Haven quarantine alarm!',
  },
  {
    stage: 4,
    code: 'full_conversion',
    name: 'FULL CONVERSION',
    label: 'Stage 4: Full Conversion',
    minInfection: 90,
    maxInfection: 100,
    color: '#ff123d',
    hexColor: 0xff123d,
    damageBonus: 0.65,
    meleeDamageBonus: 0.65,
    speedBonus: 0.35,
    jumpMultiplier: 1.45,
    energyRegenBonus: 0.16,
    hpDrainPerSec: 2.4,
    hasWhispers: true,
    hasLossOfControl: false,
    triggersQuarantineAlarm: true,
    canInfectEnemies: true,
    canInfectNpcs: true,
    canInfectAllies: true,
    isFullCreature: true,
    unlockedAbilities: ['tendril_lash', 'corrupt_bloom', 'apex_pounce', 'hive_roar'],
    visualSummary:
      'Full playable Apex Symbiote Creature — towering obsidian carapace, writhing dorsal tendrils, crimson maw & bio-aura.',
    effectsSummary:
      '+65% melee damage, +35% speed, bounding leap height. Unlocks Apex Pounce [N] & Hive Roar [M]. Can infect enemies, NPCs, and teammates!',
    transitionBanner: 'SYMBIOTE STAGE 4 — FULL CONVERSION',
    transitionDetail:
      'APEX SYMBIOTE CREATURE UNLEASHED! +65% melee dmg, +35% speed, bounding leap. Unlocked: Apex Pounce [N] & Hive Roar [M].',
  },
];

export const CHORUS_WHISPERS: Record<Exclude<InfectionStage, 0>, readonly string[]> = {
  1: [
    '...we feel the Fracture humming inside your marrow...',
    '...do not purge the gift, Vanguard. Listen to the Chorus...',
    '...your armor is brittle. Let us mend the seams...',
  ],
  2: [
    '...the tendrils hunger—lash out and drink their vitality...',
    '...stronger already. Why cling to fragile steel?...',
    '...every pulse brings you closer to the Hive frequency...',
  ],
  3: [
    '...SURRENDER THE CORTEX. WE MOVE FASTER THAN THOUGHT...',
    '...Haven fears what you are becoming. Let the bloom erupt...',
    '...your heartbeat belongs to the Chorus now...',
  ],
  4: [
    '...CONVERSION COMPLETE. HUNT. INFECT. ASCEND...',
    '...WE ARE APEX. SPREAD THE HIVE TO ALL WHO STAND BEFORE US...',
    '...THE LAST HAVEN WILL HEAR OUR ROAR ACROSS EVERY REALITY...',
  ],
};

export const LOSS_OF_CONTROL_MESSAGES: readonly string[] = [
  'NEURAL OVERRIDE — SYMBIOTE IMPULSE LURCH!',
  'CORTEX BREACH — INVOLUNTARY BIO-SPASM!',
  'HIVE COMPULSION — LOSS-OF-CONTROL SURGE!',
  'SYNAPTIC HIJACK — FIGHTING FOR MOTOR CONTROL!',
];

export function getSymbioteStageDef(stage: InfectionStage): SymbioteStageDef {
  return SYMBIOTE_STAGES[stage];
}

export function getSymbioteStageForInfection(infection: number): SymbioteStageDef {
  return SYMBIOTE_STAGES[computeInfectionStage(infection)];
}

// ============================================================================
// 2. ACTIVE SYMBIOTE ABILITIES (4 Slots)
// ============================================================================

export interface SymbioteAbilityDef {
  readonly id: SymbioteAbilityId;
  readonly slot: SymbioteAbilitySlot;
  readonly slotIndex: SymbioteAbilitySlotIndex;
  readonly name: string;
  readonly shortName: string;
  readonly requiredStage: InfectionStage;
  readonly keyCode: string;
  readonly keyLabel: string;
  readonly icon: string;
  readonly cooldown: number;
  readonly range: number;
  readonly radius: number;
  readonly baseDamage: number;
  readonly staggerDuration: number;
  readonly healOnHit: number;
  readonly pullLightEnemies: boolean;
  readonly infectionApplied: number;
  readonly slowFactor: number;
  readonly slowDuration: number;
  readonly leapDistance: number;
  readonly leapHeight: number;
  readonly frenzyDuration: number;
  readonly color: string;
  readonly hexColor: number;
  readonly description: string;
}

export const SYMBIOTE_ABILITIES: readonly [
  SymbioteAbilityDef,
  SymbioteAbilityDef,
  SymbioteAbilityDef,
  SymbioteAbilityDef,
] = [
  {
    id: 'tendril_lash',
    slot: 1,
    slotIndex: 0,
    name: 'Tendril Lash',
    shortName: 'LASH',
    requiredStage: 2,
    keyCode: 'KeyZ',
    keyLabel: 'Z',
    icon: '⟿',
    cooldown: 5,
    range: 13,
    radius: 2.4,
    baseDamage: 32,
    staggerDuration: 1.4,
    healOnHit: 10,
    pullLightEnemies: true,
    infectionApplied: 12,
    slowFactor: 0,
    slowDuration: 0,
    leapDistance: 0,
    leapHeight: 0,
    frenzyDuration: 0,
    color: '#ff2e63',
    hexColor: 0xff2e63,
    description:
      'Long-range dark-crimson tendril whip (13m) that damages, staggers, pulls lighter enemies, and siphons biomass to heal the player.',
  },
  {
    id: 'corrupt_bloom',
    slot: 2,
    slotIndex: 1,
    name: 'Corrupt Bloom',
    shortName: 'BLOOM',
    requiredStage: 3,
    keyCode: 'KeyH',
    keyLabel: 'H',
    icon: '✹',
    cooldown: 9,
    range: 9,
    radius: 9,
    baseDamage: 48,
    staggerDuration: 1.8,
    healOnHit: 0,
    pullLightEnemies: false,
    infectionApplied: 28,
    slowFactor: 0.35,
    slowDuration: 4.0,
    leapDistance: 0,
    leapHeight: 0,
    frenzyDuration: 0,
    color: '#d81b60',
    hexColor: 0xd81b60,
    description:
      'Erupts a 9m ring of living bio-spikes dealing heavy AoE damage while infecting and slowing all caught targets.',
  },
  {
    id: 'apex_pounce',
    slot: 3,
    slotIndex: 2,
    name: 'Apex Pounce',
    shortName: 'POUNCE',
    requiredStage: 4,
    keyCode: 'KeyN',
    keyLabel: 'N',
    icon: '⇪',
    cooldown: 6,
    range: 14,
    radius: 5.5,
    baseDamage: 66,
    staggerDuration: 2.5,
    healOnHit: 0,
    pullLightEnemies: false,
    infectionApplied: 32,
    slowFactor: 0.2,
    slowDuration: 2.0,
    leapDistance: 14,
    leapHeight: 5.2,
    frenzyDuration: 0,
    color: '#ff123d',
    hexColor: 0xff123d,
    description:
      'Predatory high-speed leap forward (14m), slamming down in a violent crimson shockwave with massive stagger.',
  },
  {
    id: 'hive_roar',
    slot: 4,
    slotIndex: 3,
    name: 'Hive Roar',
    shortName: 'ROAR',
    requiredStage: 4,
    keyCode: 'KeyM',
    keyLabel: 'M',
    icon: '◉',
    cooldown: 14,
    range: 16,
    radius: 16,
    baseDamage: 42,
    staggerDuration: 2.0,
    healOnHit: 0,
    pullLightEnemies: false,
    infectionApplied: 45,
    slowFactor: 0.25,
    slowDuration: 3.5,
    leapDistance: 0,
    leapHeight: 0,
    frenzyDuration: 5,
    color: '#ff004c',
    hexColor: 0xff004c,
    description:
      'Monstrous bio-resonance roar (16m) that damages enemies, applies a massive infection pulse to nearby players in multiplayer, and grants 5s Apex Frenzy.',
  },
];

const ABILITY_BY_ID: Readonly<Record<SymbioteAbilityId, SymbioteAbilityDef>> = {
  tendril_lash: SYMBIOTE_ABILITIES[0],
  corrupt_bloom: SYMBIOTE_ABILITIES[1],
  apex_pounce: SYMBIOTE_ABILITIES[2],
  hive_roar: SYMBIOTE_ABILITIES[3],
};

export function getSymbioteAbility(
  ability: SymbioteAbilityId | SymbioteAbilitySlotIndex
): SymbioteAbilityDef | null {
  if (typeof ability === 'number') {
    return SYMBIOTE_ABILITIES[ability] ?? null;
  }
  return ABILITY_BY_ID[ability] ?? null;
}

export function getSymbioteAbilityBySlot(slot: SymbioteAbilitySlot): SymbioteAbilityDef {
  return SYMBIOTE_ABILITIES[slot - 1];
}

// ============================================================================
// 3. SYMBIOTE PROGRESSION / MUTATION TREE (6 Passive Mutations)
// ============================================================================

export type SymbioteMutationId =
  | 'chitin_plate'
  | 'parasitic_siphon'
  | 'tendril_reach'
  | 'mental_anchor'
  | 'contagion_vector'
  | 'apex_sovereign';

export interface SymbioteMutationDef {
  readonly id: SymbioteMutationId;
  readonly name: string;
  readonly shortName: string;
  readonly biomassCost: number;
  readonly activeFromStage: InfectionStage;
  readonly icon: string;
  readonly color: string;
  readonly summary: string;
  readonly description: string;
}

export const SYMBIOTE_MUTATIONS: readonly SymbioteMutationDef[] = [
  {
    id: 'chitin_plate',
    name: 'Chitin Plate',
    shortName: 'CHITIN',
    biomassCost: 40,
    activeFromStage: 2,
    icon: '⛨',
    color: '#ff4d79',
    summary: '-20% incoming damage while Stage 2+',
    description:
      'Hardens subcutaneous symbiote armor plates, reducing all incoming damage by 20% while at Symbiote Stage 2 or higher.',
  },
  {
    id: 'parasitic_siphon',
    name: 'Parasitic Siphon',
    shortName: 'SIPHON',
    biomassCost: 55,
    activeFromStage: 2,
    icon: '✚',
    color: '#ff2e63',
    summary: 'Melee & Symbiote abilities heal +6 HP on hit while Stage 2+',
    description:
      'Bio-filaments feed directly from combat strikes, healing +6 HP on every melee or Symbiote ability hit while Stage 2+.',
  },
  {
    id: 'tendril_reach',
    name: 'Tendril Reach',
    shortName: 'REACH',
    biomassCost: 70,
    activeFromStage: 2,
    icon: '⟿',
    color: '#e040fb',
    summary: '+35% range & damage on Tendril Lash & Corrupt Bloom',
    description:
      'Hyper-extends muscular bio-tendrils, increasing both range/radius and damage of Tendril Lash and Corrupt Bloom by 35%.',
  },
  {
    id: 'mental_anchor',
    name: 'Mental Anchor',
    shortName: 'ANCHOR',
    biomassCost: 85,
    activeFromStage: 3,
    icon: '◎',
    color: '#2de2ff',
    summary: '-65% Stage 3/4 HP drain & -75% Loss-of-Control frequency',
    description:
      'Reinforces Vanguard neural shielding against the Chorus, cutting Stage 3/4 HP drain by 65% and Loss-of-Control impulse frequency by 75%.',
  },
  {
    id: 'contagion_vector',
    name: 'Contagion Vector',
    shortName: 'VECTOR',
    biomassCost: 100,
    activeFromStage: 2,
    icon: '☣',
    color: '#c06bff',
    summary: '+45% infection spread radius & slows infected targets by 25%',
    description:
      'Aerosolizes virulent symbiote spores, expanding infection spread radius by 45% and slowing infected targets by 25%.',
  },
  {
    id: 'apex_sovereign',
    name: 'Apex Sovereign',
    shortName: 'APEX',
    biomassCost: 130,
    activeFromStage: 4,
    icon: '♛',
    color: '#ff123d',
    summary: 'Stage 4 gains +25% max HP shield & +3s Hive Roar frenzy',
    description:
      'Crowns Stage 4 Full Conversion with a regenerating +25% bonus max HP bio-shield and extends Hive Roar Apex Frenzy from 5s to 8s.',
  },
];

const MUTATION_BY_ID: Readonly<Record<SymbioteMutationId, SymbioteMutationDef>> = {
  chitin_plate: SYMBIOTE_MUTATIONS[0],
  parasitic_siphon: SYMBIOTE_MUTATIONS[1],
  tendril_reach: SYMBIOTE_MUTATIONS[2],
  mental_anchor: SYMBIOTE_MUTATIONS[3],
  contagion_vector: SYMBIOTE_MUTATIONS[4],
  apex_sovereign: SYMBIOTE_MUTATIONS[5],
};

/** Tuning constants for mutation effects (exported for UI tooltips & tests). */
export const MUTATION_EFFECT_VALUES = {
  chitinPlateDamageReduction: 0.2,
  parasiticSiphonHealOnHit: 6,
  tendrilReachRangeBonus: 0.35,
  tendrilReachDamageBonus: 0.35,
  mentalAnchorDrainReduction: 0.65,
  mentalAnchorImpulseFreqReduction: 0.75,
  contagionVectorSpreadRadiusBonus: 0.45,
  contagionVectorSlowFactor: 0.25,
  apexSovereignStage4ShieldRatio: 0.25,
  apexSovereignFrenzyBonusSeconds: 3,
  frenzyDamageBonus: 0.3,
  frenzySpeedBonus: 0.18,
} as const;

export function getSymbioteMutation(id: SymbioteMutationId): SymbioteMutationDef {
  return MUTATION_BY_ID[id];
}

export function hasMutation(
  unlockedMutations: readonly string[],
  mutationId: SymbioteMutationId
): boolean {
  return unlockedMutations.includes(mutationId);
}

export interface MutationUnlockCheck {
  ok: boolean;
  cost: number;
  reason?: string;
}

export function canUnlockMutation(
  mutationId: SymbioteMutationId,
  biomass: number,
  unlockedMutations: readonly string[]
): MutationUnlockCheck {
  const def = MUTATION_BY_ID[mutationId];
  if (!def) {
    return { ok: false, cost: 0, reason: 'Unknown mutation' };
  }
  if (hasMutation(unlockedMutations, mutationId)) {
    return { ok: false, cost: def.biomassCost, reason: 'Mutation already unlocked' };
  }
  if (biomass < def.biomassCost) {
    return {
      ok: false,
      cost: def.biomassCost,
      reason: `Requires ${def.biomassCost} Biomass (have ${Math.floor(biomass)})`,
    };
  }
  return { ok: true, cost: def.biomassCost };
}

export function unlockMutation(
  state: { biomass: number; unlockedMutations: SymbioteMutationId[] },
  mutationId: SymbioteMutationId
): MutationUnlockCheck {
  const check = canUnlockMutation(mutationId, state.biomass, state.unlockedMutations);
  if (!check.ok) return check;
  state.biomass -= check.cost;
  state.unlockedMutations.push(mutationId);
  return check;
}

export interface SymbioteCombatModifiers {
  readonly stage: InfectionStage;
  readonly damageMultiplier: number;
  readonly meleeDamageMultiplier: number;
  readonly speedMultiplier: number;
  readonly jumpMultiplier: number;
  readonly energyRegenMultiplier: number;
  readonly incomingDamageMultiplier: number;
  readonly hpDrainPerSec: number;
  readonly healOnHitBonus: number;
  readonly infectionSpreadRadiusMultiplier: number;
  readonly infectedTargetSlowFactor: number;
  readonly stage4BonusShieldRatio: number;
  readonly hiveRoarFrenzyDuration: number;
  readonly lossOfControlFrequencyMultiplier: number;
}

export function computeSymbioteCombatModifiers(
  stage: InfectionStage,
  unlockedMutations: readonly string[] = [],
  options?: { frenzyActive?: boolean; evolutionPath?: EvolutionPath }
): SymbioteCombatModifiers {
  const def = SYMBIOTE_STAGES[stage];
  const frenzyActive = options?.frenzyActive ?? false;
  const path = options?.evolutionPath;

  const frenzyDmg = frenzyActive ? MUTATION_EFFECT_VALUES.frenzyDamageBonus : 0;
  const frenzySpd = frenzyActive ? MUTATION_EFFECT_VALUES.frenzySpeedBonus : 0;

  const chitinActive = stage >= 2 && hasMutation(unlockedMutations, 'chitin_plate');
  const siphonActive = stage >= 2 && hasMutation(unlockedMutations, 'parasitic_siphon');
  const anchorActive = hasMutation(unlockedMutations, 'mental_anchor');
  const vectorActive = hasMutation(unlockedMutations, 'contagion_vector');
  const apexActive = hasMutation(unlockedMutations, 'apex_sovereign');

  let baseDrain = def.hpDrainPerSec;
  if (path === 'symbiote' && baseDrain > 0) {
    baseDrain = stage === 3 ? 0.5 : 1.1;
  }
  const effectiveDrain = anchorActive
    ? Number((baseDrain * (1 - MUTATION_EFFECT_VALUES.mentalAnchorDrainReduction)).toFixed(4))
    : baseDrain;

  const baseHiveRoarFrenzy = ABILITY_BY_ID.hive_roar.frenzyDuration;
  const hiveRoarFrenzyDuration = apexActive
    ? baseHiveRoarFrenzy + MUTATION_EFFECT_VALUES.apexSovereignFrenzyBonusSeconds
    : baseHiveRoarFrenzy;

  return {
    stage,
    damageMultiplier: Number((1 + def.damageBonus + frenzyDmg).toFixed(4)),
    meleeDamageMultiplier: Number((1 + def.meleeDamageBonus + frenzyDmg).toFixed(4)),
    speedMultiplier: Number((1 + def.speedBonus + frenzySpd).toFixed(4)),
    jumpMultiplier: def.jumpMultiplier,
    energyRegenMultiplier: Number((1 + def.energyRegenBonus).toFixed(4)),
    incomingDamageMultiplier: chitinActive
      ? Number((1 - MUTATION_EFFECT_VALUES.chitinPlateDamageReduction).toFixed(4))
      : 1.0,
    hpDrainPerSec: effectiveDrain,
    healOnHitBonus: siphonActive ? MUTATION_EFFECT_VALUES.parasiticSiphonHealOnHit : 0,
    infectionSpreadRadiusMultiplier: vectorActive
      ? Number((1 + MUTATION_EFFECT_VALUES.contagionVectorSpreadRadiusBonus).toFixed(4))
      : 1.0,
    infectedTargetSlowFactor: vectorActive ? MUTATION_EFFECT_VALUES.contagionVectorSlowFactor : 0,
    stage4BonusShieldRatio:
      stage === 4 && apexActive ? MUTATION_EFFECT_VALUES.apexSovereignStage4ShieldRatio : 0,
    hiveRoarFrenzyDuration,
    lossOfControlFrequencyMultiplier: anchorActive
      ? Number((1 - MUTATION_EFFECT_VALUES.mentalAnchorImpulseFreqReduction).toFixed(4))
      : 1.0,
  };
}

export interface EffectiveSymbioteAbilityStats {
  readonly ability: SymbioteAbilityDef;
  readonly range: number;
  readonly radius: number;
  readonly damage: number;
  readonly healOnHit: number;
  readonly infectionSpreadRadius: number;
  readonly slowFactor: number;
  readonly frenzyDuration: number;
}

export function getEffectiveSymbioteAbilityStats(
  abilityId: SymbioteAbilityId,
  stage: InfectionStage,
  unlockedMutations: readonly string[] = [],
  frenzyActive = false
): EffectiveSymbioteAbilityStats {
  const ability = ABILITY_BY_ID[abilityId];
  const mods = computeSymbioteCombatModifiers(stage, unlockedMutations, { frenzyActive });

  const reachApplies =
    (abilityId === 'tendril_lash' || abilityId === 'corrupt_bloom') &&
    hasMutation(unlockedMutations, 'tendril_reach');

  const rangeMult = reachApplies ? 1 + MUTATION_EFFECT_VALUES.tendrilReachRangeBonus : 1.0;
  const reachDmgMult = reachApplies ? 1 + MUTATION_EFFECT_VALUES.tendrilReachDamageBonus : 1.0;

  const range = Number((ability.range * rangeMult).toFixed(2));
  const radius = Number((ability.radius * rangeMult).toFixed(2));
  const damage = Math.round(ability.baseDamage * reachDmgMult * mods.damageMultiplier);
  const healOnHit = ability.healOnHit + mods.healOnHitBonus;
  const infectionSpreadRadius = Number(
    (Math.max(radius, 3.6) * mods.infectionSpreadRadiusMultiplier).toFixed(2)
  );
  const slowFactor = Math.min(0.75, Math.max(ability.slowFactor, mods.infectedTargetSlowFactor));
  const frenzyDuration = abilityId === 'hive_roar' ? mods.hiveRoarFrenzyDuration : 0;

  return {
    ability,
    range,
    radius,
    damage,
    healOnHit,
    infectionSpreadRadius,
    slowFactor,
    frenzyDuration,
  };
}

// ============================================================================
// 4. WEAPON ARSENAL & EQUIPMENT UPGRADES
// ============================================================================

export type WeaponId = 'rift_carbine' | 'plasma_scatter' | 'rail_lance';
export type WeaponRank = 1 | 2 | 3;
export type WeaponBoltStyle = 'cyan_bolt' | 'amber_bolts' | 'magenta_cyan_beam';

export interface WeaponCost {
  readonly scrap: number;
  readonly shards: number;
}

export interface WeaponCatalogDef {
  readonly id: WeaponId;
  readonly name: string;
  readonly shortName: string;
  readonly category: 'rifle' | 'shotgun' | 'railgun';
  readonly unlockedByDefault: boolean;
  readonly unlockCost: WeaponCost;
  /** Upgrade costs indexed for Rank 1->2 ([0]) and Rank 2->3 ([1]). */
  readonly upgradeCosts: readonly [WeaponCost, WeaponCost];
  readonly fireInterval: number;
  readonly damagePerPellet: number;
  readonly pellets: number;
  readonly spreadRad: number;
  readonly heatPerShot: number;
  readonly coolRatePerSec: number;
  readonly range: number;
  readonly projectileSpeed: number;
  readonly piercing: boolean;
  readonly critMultiplier: number;
  readonly staggerPower: number;
  readonly boltColor: string;
  readonly boltHex: number;
  readonly secondaryColor?: string;
  readonly boltStyle: WeaponBoltStyle;
  readonly description: string;
}

export const WEAPONS_CATALOG: readonly [
  WeaponCatalogDef,
  WeaponCatalogDef,
  WeaponCatalogDef,
] = [
  {
    id: 'rift_carbine',
    name: 'Rift Carbine',
    shortName: 'CARBINE',
    category: 'rifle',
    unlockedByDefault: true,
    unlockCost: { scrap: 0, shards: 0 },
    upgradeCosts: [
      { scrap: 45, shards: 50 },
      { scrap: 95, shards: 120 },
    ],
    fireInterval: 0.16,
    damagePerPellet: 16,
    pellets: 1,
    spreadRad: 0.018,
    heatPerShot: 7,
    coolRatePerSec: 26,
    range: 55,
    projectileSpeed: 92,
    piercing: false,
    critMultiplier: 1.5,
    staggerPower: 0.25,
    boltColor: '#2de2ff',
    boltHex: 0x2de2ff,
    boltStyle: 'cyan_bolt',
    description:
      'Balanced rapid-fire kinetic Fracture rifle firing stabilized cyan energy bolts. Reliable at all ranges.',
  },
  {
    id: 'plasma_scatter',
    name: 'Plasma Scattergun',
    shortName: 'SCATTER',
    category: 'shotgun',
    unlockedByDefault: false,
    unlockCost: { scrap: 60, shards: 0 },
    upgradeCosts: [
      { scrap: 65, shards: 75 },
      { scrap: 125, shards: 150 },
    ],
    fireInterval: 0.58,
    damagePerPellet: 11,
    pellets: 5,
    spreadRad: 0.14,
    heatPerShot: 22,
    coolRatePerSec: 24,
    range: 24,
    projectileSpeed: 68,
    piercing: false,
    critMultiplier: 1.4,
    staggerPower: 0.9,
    boltColor: '#ff9e2c',
    boltHex: 0xff9e2c,
    boltStyle: 'amber_bolts',
    description:
      'High-impact close-quarters 5-pellet Fracture scattergun delivering devastating amber bursts with heavy stagger.',
  },
  {
    id: 'rail_lance',
    name: 'Rail Lance',
    shortName: 'LANCE',
    category: 'railgun',
    unlockedByDefault: false,
    unlockCost: { scrap: 110, shards: 0 },
    upgradeCosts: [
      { scrap: 85, shards: 100 },
      { scrap: 160, shards: 190 },
    ],
    fireInterval: 0.82,
    damagePerPellet: 58,
    pellets: 1,
    spreadRad: 0.002,
    heatPerShot: 34,
    coolRatePerSec: 22,
    range: 90,
    projectileSpeed: 180,
    piercing: true,
    critMultiplier: 2.0,
    staggerPower: 0.75,
    boltColor: '#ff4cf0',
    boltHex: 0xff4cf0,
    secondaryColor: '#2de2ff',
    boltStyle: 'magenta_cyan_beam',
    description:
      'Piercing precision Fracture rail beam slicing through targets at 90m with a magenta-cyan beam and 2.0x critical damage.',
  },
];

const WEAPON_BY_ID: Readonly<Record<WeaponId, WeaponCatalogDef>> = {
  rift_carbine: WEAPONS_CATALOG[0],
  plasma_scatter: WEAPONS_CATALOG[1],
  rail_lance: WEAPONS_CATALOG[2],
};

export interface ComputedWeaponStats {
  readonly id: WeaponId;
  readonly name: string;
  readonly rank: WeaponRank;
  readonly fireInterval: number;
  readonly damagePerPellet: number;
  readonly pellets: number;
  readonly totalDamage: number;
  readonly heatPerShot: number;
  readonly coolRatePerSec: number;
  readonly range: number;
  readonly projectileSpeed: number;
  readonly spreadRad: number;
  readonly piercing: boolean;
  readonly critMultiplier: number;
  readonly staggerPower: number;
  readonly boltColor: string;
  readonly boltHex: number;
  readonly secondaryColor?: string;
  readonly boltStyle: WeaponBoltStyle;
}

export function getWeaponDef(id: WeaponId): WeaponCatalogDef {
  return WEAPON_BY_ID[id];
}

export function getWeaponStats(id: WeaponId, rank = 1): ComputedWeaponStats {
  const def = WEAPON_BY_ID[id];
  const clampedRank = Math.max(1, Math.min(3, Math.floor(rank || 1))) as WeaponRank;

  const dmgScale = clampedRank === 1 ? 1.0 : clampedRank === 2 ? 1.22 : 1.48;
  const intervalScale = clampedRank === 1 ? 1.0 : clampedRank === 2 ? 0.93 : 0.85;
  const heatScale = clampedRank === 1 ? 1.0 : clampedRank === 2 ? 0.92 : 0.82;
  const rangeScale = clampedRank === 1 ? 1.0 : clampedRank === 2 ? 1.1 : 1.2;
  const staggerScale = clampedRank === 1 ? 1.0 : clampedRank === 2 ? 1.15 : 1.3;
  const critBonus = clampedRank === 3 ? 0.25 : 0;

  const damagePerPellet =
    clampedRank === 1 ? def.damagePerPellet : Math.round(def.damagePerPellet * dmgScale);
  const fireInterval =
    clampedRank === 1 ? def.fireInterval : Number((def.fireInterval * intervalScale).toFixed(3));
  const heatPerShot =
    clampedRank === 1 ? def.heatPerShot : Math.max(1, Math.round(def.heatPerShot * heatScale));
  const range = clampedRank === 1 ? def.range : Math.round(def.range * rangeScale);
  const staggerPower =
    clampedRank === 1 ? def.staggerPower : Number((def.staggerPower * staggerScale).toFixed(2));
  const critMultiplier = Number((def.critMultiplier + critBonus).toFixed(2));

  return {
    id: def.id,
    name: def.name,
    rank: clampedRank,
    fireInterval,
    damagePerPellet,
    pellets: def.pellets,
    totalDamage: damagePerPellet * def.pellets,
    heatPerShot,
    coolRatePerSec: def.coolRatePerSec,
    range,
    projectileSpeed: def.projectileSpeed,
    spreadRad: def.spreadRad,
    piercing: def.piercing,
    critMultiplier,
    staggerPower,
    boltColor: def.boltColor,
    boltHex: def.boltHex,
    secondaryColor: def.secondaryColor,
    boltStyle: def.boltStyle,
  };
}

/**
 * Returns the Scrap + Fracture Shard cost to upgrade a weapon from `currentRank` to `currentRank + 1`,
 * or `null` when already at max Rank 3.
 */
export function getWeaponUpgradeCost(id: WeaponId, currentRank: number): WeaponCost | null {
  const def = WEAPON_BY_ID[id];
  if (!def) return null;
  const rank = Math.floor(currentRank || 1);
  if (rank >= 3) return null;
  if (rank <= 1) return def.upgradeCosts[0];
  return def.upgradeCosts[1];
}

export interface ResourceCheckResult {
  ok: boolean;
  reason?: string;
}

export interface SurvivalResources {
  scrap: number;
  bioSamples: number;
  biomass: number;
  fractureShards: number;
}

export type PartialResources = Partial<SurvivalResources>;

export function canUnlockWeapon(
  id: WeaponId,
  resources: PartialResources,
  unlockedWeapons: readonly string[]
): ResourceCheckResult {
  const def = WEAPON_BY_ID[id];
  if (!def) return { ok: false, reason: 'Unknown weapon' };
  if (def.unlockedByDefault || unlockedWeapons.includes(id)) {
    return { ok: false, reason: 'Weapon already unlocked' };
  }
  const scrap = resources.scrap ?? 0;
  const shards = resources.fractureShards ?? 0;
  if (scrap < def.unlockCost.scrap) {
    return { ok: false, reason: `Requires ${def.unlockCost.scrap} Salvage Scrap` };
  }
  if (shards < def.unlockCost.shards) {
    return { ok: false, reason: `Requires ${def.unlockCost.shards} Fracture Shards` };
  }
  return { ok: true };
}

export function canUpgradeWeapon(
  id: WeaponId,
  currentRank: number,
  resources: PartialResources
): ResourceCheckResult & { cost: WeaponCost | null } {
  const cost = getWeaponUpgradeCost(id, currentRank);
  if (!cost) {
    return { ok: false, cost: null, reason: 'Already at Max Rank 3' };
  }
  const scrap = resources.scrap ?? 0;
  const shards = resources.fractureShards ?? 0;
  if (scrap < cost.scrap) {
    return { ok: false, cost, reason: `Requires ${cost.scrap} Salvage Scrap` };
  }
  if (shards < cost.shards) {
    return { ok: false, cost, reason: `Requires ${cost.shards} Fracture Shards` };
  }
  return { ok: true, cost };
}

// ============================================================================
// 5. SURVIVAL CRAFTING RECIPES
// ============================================================================

export type CraftRecipeId = 'cure_serum' | 'suppressor_charge' | 'med_injector';

export interface CraftCost {
  readonly bioSamples: number;
  readonly scrap: number;
  readonly fractureShards: number;
  readonly biomass: number;
}

export interface CureSerumEffect {
  readonly kind: 'cure_serum';
  readonly resetInfectionTo: 0;
  readonly healHp: number;
  readonly immunitySeconds: number;
  readonly canApplyToTeammate: true;
  readonly rescueRange: number;
}

export interface SuppressorChargeEffect {
  readonly kind: 'suppressor_charge';
  readonly radius: number;
  readonly infectionReduction: number;
  readonly stunStage4Seconds: number;
  readonly symbioteEnemyDamage: number;
}

export interface MedInjectorEffect {
  readonly kind: 'med_injector';
  readonly healHp: number;
}

export type CraftRecipeEffect = CureSerumEffect | SuppressorChargeEffect | MedInjectorEffect;

export interface CraftRecipeDef {
  readonly id: CraftRecipeId;
  readonly name: string;
  readonly shortName: string;
  readonly outputQuantity: number;
  readonly cost: CraftCost;
  readonly icon: string;
  readonly color: string;
  readonly effect: CraftRecipeEffect;
  readonly description: string;
}

export const CURE_SERUM_IMMUNITY_SECONDS = 12;

export const CRAFT_RECIPES: readonly [CraftRecipeDef, CraftRecipeDef, CraftRecipeDef] = [
  {
    id: 'cure_serum',
    name: 'Symbiote Cure Serum',
    shortName: 'CURE SERUM',
    outputQuantity: 1,
    cost: { bioSamples: 2, scrap: 20, fractureShards: 0, biomass: 0 },
    icon: '✚',
    color: '#32f59b',
    effect: {
      kind: 'cure_serum',
      resetInfectionTo: 0,
      healHp: 35,
      immunitySeconds: CURE_SERUM_IMMUNITY_SECONDS,
      canApplyToTeammate: true,
      rescueRange: 10,
    },
    description:
      'Instantly resets Symbiote infection to 0%, heals +35 HP, and grants 12s immunity. Can also be thrown or applied to rescue an infected teammate.',
  },
  {
    id: 'suppressor_charge',
    name: 'Suppressor Charge',
    shortName: 'SUPPRESSOR',
    outputQuantity: 1,
    cost: { bioSamples: 1, scrap: 15, fractureShards: 0, biomass: 0 },
    icon: '◈',
    color: '#2de2ff',
    effect: {
      kind: 'suppressor_charge',
      radius: 11,
      infectionReduction: 55,
      stunStage4Seconds: 4.0,
      symbioteEnemyDamage: 30,
    },
    description:
      'Detonates an AoE anti-symbiote pulse that suppresses nearby infected players and NPCs by -55% infection and stuns Stage 4 creatures.',
  },
  {
    id: 'med_injector',
    name: 'Nano-Med Injector',
    shortName: 'NANO-MED',
    outputQuantity: 1,
    cost: { bioSamples: 0, scrap: 15, fractureShards: 0, biomass: 0 },
    icon: '+',
    color: '#52ff9a',
    effect: {
      kind: 'med_injector',
      healHp: 60,
    },
    description: 'Rapid-acting medical nanite injector that restores +60 instant HP.',
  },
];

const RECIPE_BY_ID: Readonly<Record<CraftRecipeId, CraftRecipeDef>> = {
  cure_serum: CRAFT_RECIPES[0],
  suppressor_charge: CRAFT_RECIPES[1],
  med_injector: CRAFT_RECIPES[2],
};

export interface SurvivalInventory {
  cure_serum: number;
  suppressor_charge: number;
  med_injector: number;
}

export function getCraftRecipe(id: CraftRecipeId): CraftRecipeDef {
  return RECIPE_BY_ID[id];
}

export interface CraftCheckResult {
  ok: boolean;
  recipe: CraftRecipeDef;
  missing: Partial<Record<keyof CraftCost, number>>;
  reason?: string;
}

export function canCraft(recipeId: CraftRecipeId, resources: PartialResources): CraftCheckResult {
  const recipe = RECIPE_BY_ID[recipeId];
  const missing: Partial<Record<keyof CraftCost, number>> = {};

  const bioSamples = resources.bioSamples ?? 0;
  const scrap = resources.scrap ?? 0;
  const shards = resources.fractureShards ?? 0;
  const biomass = resources.biomass ?? 0;

  if (bioSamples < recipe.cost.bioSamples) {
    missing.bioSamples = recipe.cost.bioSamples - bioSamples;
  }
  if (scrap < recipe.cost.scrap) {
    missing.scrap = recipe.cost.scrap - scrap;
  }
  if (shards < recipe.cost.fractureShards) {
    missing.fractureShards = recipe.cost.fractureShards - shards;
  }
  if (biomass < recipe.cost.biomass) {
    missing.biomass = recipe.cost.biomass - biomass;
  }

  const missingParts: string[] = [];
  if (missing.bioSamples) missingParts.push(`${recipe.cost.bioSamples} Bio-Samples`);
  if (missing.scrap) missingParts.push(`${recipe.cost.scrap} Salvage Scrap`);
  if (missing.fractureShards) missingParts.push(`${recipe.cost.fractureShards} Fracture Shards`);
  if (missing.biomass) missingParts.push(`${recipe.cost.biomass} Biomass`);

  if (missingParts.length > 0) {
    return {
      ok: false,
      recipe,
      missing,
      reason: `Requires ${missingParts.join(' + ')}`,
    };
  }
  return { ok: true, recipe, missing };
}

export function craftItem(
  recipeId: CraftRecipeId,
  resources: SurvivalResources,
  inventory?: SurvivalInventory
): CraftCheckResult {
  const check = canCraft(recipeId, resources);
  if (!check.ok) return check;

  const { cost, outputQuantity } = check.recipe;
  resources.bioSamples -= cost.bioSamples;
  resources.scrap -= cost.scrap;
  resources.fractureShards -= cost.fractureShards;
  resources.biomass -= cost.biomass;

  if (inventory) {
    inventory[recipeId] = (inventory[recipeId] ?? 0) + outputQuantity;
  }
  return check;
}

// ============================================================================
// 6. STATEFUL RUNTIME CONTROLLER (SymbioteRuntime)
// ============================================================================

export interface SymbioteCastCheck {
  ok: boolean;
  ability: SymbioteAbilityDef | null;
  slotIndex: SymbioteAbilitySlotIndex | null;
  remainingCooldown: number;
  reason?: string;
}

export interface SymbioteCastExecution {
  ok: boolean;
  reason?: string;
  stats?: EffectiveSymbioteAbilityStats;
  cooldownApplied?: number;
}

export interface SymbioteStageTransition {
  from: InfectionStage;
  to: InfectionStage;
  direction: 'escalated' | 'cleansed';
  stageDef: SymbioteStageDef;
  banner: string;
  detail: string;
}

export interface SymbioteImpulseEvent {
  impulseDirAngle: number;
  impulseStrength: number;
  duration: number;
  message: string;
}

export interface SymbioteUpdateResult {
  stage: InfectionStage;
  stageDef: SymbioteStageDef;
  stageTransition: SymbioteStageTransition | null;
  whisper: string | null;
  impulse: SymbioteImpulseEvent | null;
  hpDrain: number;
  isImmune: boolean;
  frenzyActive: boolean;
  quarantineAlarm: boolean;
}

export interface SymbioteRuntimeOptions {
  initialStage?: InfectionStage;
  initialWhisperTimer?: number;
  initialImpulseTimer?: number;
  rng?: () => number;
}

/**
 * Pure check for whether a Symbiote ability can be cast at the given infection stage
 * and cooldown state.
 */
export function canCastSymbioteAbility(
  ability: SymbioteAbilityId | SymbioteAbilitySlotIndex,
  stage: InfectionStage,
  cooldowns: readonly [number, number, number, number]
): SymbioteCastCheck {
  const def = getSymbioteAbility(ability);
  if (!def) {
    return {
      ok: false,
      ability: null,
      slotIndex: null,
      remainingCooldown: 0,
      reason: 'Invalid symbiote ability',
    };
  }
  const remaining = Math.max(0, cooldowns[def.slotIndex] ?? 0);
  if (stage < def.requiredStage) {
    return {
      ok: false,
      ability: def,
      slotIndex: def.slotIndex,
      remainingCooldown: remaining,
      reason: `Requires Symbiote Stage ${def.requiredStage} (${SYMBIOTE_STAGES[def.requiredStage].name})`,
    };
  }
  if (remaining > 0) {
    return {
      ok: false,
      ability: def,
      slotIndex: def.slotIndex,
      remainingCooldown: remaining,
      reason: `Cooling down (${remaining.toFixed(1)}s)`,
    };
  }
  return {
    ok: true,
    ability: def,
    slotIndex: def.slotIndex,
    remainingCooldown: 0,
  };
}

export class SymbioteRuntime {
  public cooldowns: [number, number, number, number] = [0, 0, 0, 0];
  public whisperTimer: number;
  public impulseTimer: number;
  public immunityTimer = 0;
  public frenzyTimer = 0;
  public lastStage: InfectionStage;

  private readonly rng: () => number;
  private whisperIndex = 0;
  private impulseIndex = 0;

  constructor(options?: SymbioteRuntimeOptions) {
    this.lastStage = options?.initialStage ?? 0;
    this.whisperTimer = options?.initialWhisperTimer ?? 10;
    this.impulseTimer = options?.initialImpulseTimer ?? 11;
    this.rng = options?.rng ?? Math.random;
  }

  public reset(initialStage: InfectionStage = 0): void {
    this.cooldowns = [0, 0, 0, 0];
    this.whisperTimer = 10;
    this.impulseTimer = 11;
    this.immunityTimer = 0;
    this.frenzyTimer = 0;
    this.lastStage = initialStage;
  }

  public isImmune(): boolean {
    return this.immunityTimer > 0;
  }

  public isFrenzyActive(): boolean {
    return this.frenzyTimer > 0;
  }

  /**
   * Filters incoming infection gain using Cure Serum immunity and Evolution Path resistance.
   */
  public filterIncomingInfection(rawGain: number, evolutionPath?: EvolutionPath): number {
    if (!Number.isFinite(rawGain) || rawGain <= 0) return 0;
    if (this.immunityTimer > 0) return 0;
    const resist = evolutionPath === 'human' ? 0.65 : 1.0;
    return rawGain * resist;
  }

  /**
   * Applies Symbiote Cure Serum runtime effects (12s immunity & clears Hive Roar frenzy).
   */
  public applyCureSerum(): { newInfection: 0; healHp: number; immunitySeconds: number } {
    const effect = RECIPE_BY_ID.cure_serum.effect as CureSerumEffect;
    this.immunityTimer = Math.max(this.immunityTimer, effect.immunitySeconds);
    this.frenzyTimer = 0;
    return {
      newInfection: 0,
      healHp: effect.healHp,
      immunitySeconds: effect.immunitySeconds,
    };
  }

  /**
   * Checks whether an ability slot (0..3) or ability ID can currently be cast.
   */
  public canCastSymbioteAbility(
    ability: SymbioteAbilityId | SymbioteAbilitySlotIndex,
    stage: InfectionStage
  ): SymbioteCastCheck {
    return canCastSymbioteAbility(ability, stage, this.cooldowns);
  }

  /**
   * Validates and commits a Symbiote ability cast: starts cooldown, activates Apex Frenzy
   * for Hive Roar, and returns effective mutation-scaled stats for execution.
   */
  public castSymbioteAbility(
    ability: SymbioteAbilityId | SymbioteAbilitySlotIndex,
    stage: InfectionStage,
    unlockedMutations: readonly string[] = [],
    cooldownMultiplier = 1.0
  ): SymbioteCastExecution {
    const check = this.canCastSymbioteAbility(ability, stage);
    if (!check.ok || !check.ability || check.slotIndex === null) {
      return { ok: false, reason: check.reason };
    }

    const effectiveStats = getEffectiveSymbioteAbilityStats(
      check.ability.id,
      stage,
      unlockedMutations,
      this.frenzyTimer > 0
    );

    const cdScale = Math.max(0.1, Number.isFinite(cooldownMultiplier) ? cooldownMultiplier : 1.0);
    const appliedCd = Number((check.ability.cooldown * cdScale).toFixed(3));
    this.cooldowns[check.slotIndex] = appliedCd;

    if (check.ability.id === 'hive_roar' && effectiveStats.frenzyDuration > 0) {
      this.frenzyTimer = Math.max(this.frenzyTimer, effectiveStats.frenzyDuration);
    }

    return {
      ok: true,
      stats: effectiveStats,
      cooldownApplied: appliedCd,
    };
  }

  /**
   * Advances cooldowns, immunity, frenzy, Chorus whispers, Stage 3 Loss-of-Control impulses,
   * and detects stage transitions (escalation or cleansing).
   */
  public update(
    dt: number,
    infection: number,
    unlockedMutations: readonly string[] = [],
    evolutionPath?: EvolutionPath
  ): SymbioteUpdateResult {
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);

    // Tick ability cooldowns
    for (let i = 0; i < 4; i++) {
      if (this.cooldowns[i] > 0) {
        this.cooldowns[i] = Math.max(0, this.cooldowns[i] - safeDt);
      }
    }

    if (this.immunityTimer > 0) {
      this.immunityTimer = Math.max(0, this.immunityTimer - safeDt);
    }
    if (this.frenzyTimer > 0) {
      this.frenzyTimer = Math.max(0, this.frenzyTimer - safeDt);
    }

    const stage = computeInfectionStage(infection);
    const stageDef = SYMBIOTE_STAGES[stage];

    // Emit stage transition event when crossing stage boundaries up or down
    let stageTransition: SymbioteStageTransition | null = null;
    if (stage !== this.lastStage) {
      stageTransition = {
        from: this.lastStage,
        to: stage,
        direction: stage > this.lastStage ? 'escalated' : 'cleansed',
        stageDef,
        banner: stageDef.transitionBanner,
        detail: stageDef.transitionDetail,
      };
      this.lastStage = stage;
    }

    // Chorus whispers (Stages 1..4)
    let whisper: string | null = null;
    if (stage !== 0) {
      this.whisperTimer -= safeDt;
      if (this.whisperTimer <= 0) {
        const pool = CHORUS_WHISPERS[stage];
        whisper = pool[this.whisperIndex % pool.length];
        this.whisperIndex++;
        const baseInterval = Math.max(8, 17 - stage * 2);
        this.whisperTimer = baseInterval + this.rng() * 4;
      }
    } else {
      this.whisperTimer = 10;
    }

    // Stage 3 periodic Loss-of-Control Impulse Episodes (frequency reduced 75% by Mental Anchor)
    let impulse: SymbioteImpulseEvent | null = null;
    const mods = computeSymbioteCombatModifiers(stage, unlockedMutations, {
      frenzyActive: this.frenzyTimer > 0,
      evolutionPath,
    });

    if (stage === 3) {
      this.impulseTimer -= safeDt * mods.lossOfControlFrequencyMultiplier;
      if (this.impulseTimer <= 0) {
        const angle = this.rng() * Math.PI * 2;
        const message = LOSS_OF_CONTROL_MESSAGES[this.impulseIndex % LOSS_OF_CONTROL_MESSAGES.length];
        this.impulseIndex++;
        impulse = {
          impulseDirAngle: angle,
          impulseStrength: 9.5,
          duration: 0.45,
          message,
        };
        this.impulseTimer = 11 + this.rng() * 6;
      }
    } else if (stage < 3 && this.impulseTimer < 8) {
      this.impulseTimer = 11;
    }

    const hpDrain = mods.hpDrainPerSec * safeDt;

    return {
      stage,
      stageDef,
      stageTransition,
      whisper,
      impulse,
      hpDrain,
      isImmune: this.immunityTimer > 0,
      frenzyActive: this.frenzyTimer > 0,
      quarantineAlarm: stageDef.triggersQuarantineAlarm,
    };
  }

  public hasMutation(unlockedMutations: readonly string[], mutationId: SymbioteMutationId): boolean {
    return hasMutation(unlockedMutations, mutationId);
  }

  public canCraft(recipeId: CraftRecipeId, resources: PartialResources): CraftCheckResult {
    return canCraft(recipeId, resources);
  }

  public getWeaponUpgradeCost(id: WeaponId, currentRank: number): WeaponCost | null {
    return getWeaponUpgradeCost(id, currentRank);
  }
}
