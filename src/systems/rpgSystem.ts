import type { PlayableDimensionId, SaveData, SkillBranchId, SkillNodeId } from '../types.js';

export interface SkillNodeDef {
  id: SkillNodeId;
  branch: SkillBranchId;
  name: string;
  cost: number;
  prereq?: SkillNodeId;
  summary: string;
}

export interface OptionalWorldBossDef {
  id: string;
  worldId: PlayableDimensionId;
  name: string;
  epithet: string;
  regionId: string;
  x: number;
  z: number;
  kind: 'behemoth' | 'brute' | 'sentinel';
  hpMultiplier: number;
  tint: number;
  rewardShards: number;
  rewardScrap: number;
  rewardSkillPoint: boolean;
  loreNote: string;
}

/**
 * 12-Node, 3-Branch RPG Skill Tree (Vanguard Combat, Fracture Engineering & Flight, Survival & Symbiosis).
 * Every node drives real gameplay stats in combat, aerial propulsion, cooldowns, and exploration.
 */
export const SKILL_TREE_NODES: readonly SkillNodeDef[] = [
  // Branch 1: VANGUARD COMBAT
  {
    id: 'combat_precision',
    branch: 'combat',
    name: 'Precision Bladework',
    cost: 1,
    summary: '+18% Light & Heavy melee damage and +12% Ranged damage.',
  },
  {
    id: 'combat_parry_master',
    branch: 'combat',
    name: 'Counter-Riposte Mastery',
    cost: 1,
    prereq: 'combat_precision',
    summary: '+0.14s Perfect Parry window & Counter-Ripostes restore +15 HP.',
  },
  {
    id: 'combat_breaker',
    branch: 'combat',
    name: 'Titan Posture Breaker',
    cost: 2,
    prereq: 'combat_parry_master',
    summary: '+35% posture break on Heavy Attacks & Execution Finishers restore +25 Energy.',
  },
  {
    id: 'combat_apex_strike',
    branch: 'combat',
    name: 'Overclocked Strike',
    cost: 2,
    prereq: 'combat_breaker',
    summary: '+25% damage against Bosses & Optional Dungeon Wardens.',
  },

  // Branch 2: FRACTURE ENGINEERING & FLIGHT
  {
    id: 'flight_thrusters',
    branch: 'fracture',
    name: 'Repulsor Efficiency',
    cost: 1,
    summary: '-35% Fracture Thruster Flight fuel drain & +20% aerial flight speed.',
  },
  {
    id: 'fracture_conduit',
    branch: 'fracture',
    name: 'Harmonic Conduit',
    cost: 1,
    prereq: 'flight_thrusters',
    summary: '+25% Fracture Energy regeneration & -15% Fracture ability cooldowns.',
  },
  {
    id: 'flight_hover_fire',
    branch: 'fracture',
    name: 'Aerial Weapons Lock',
    cost: 2,
    prereq: 'fracture_conduit',
    summary: '+25% Ranged damage & zero heat penalty while hovering/flying.',
  },
  {
    id: 'fracture_singularity',
    branch: 'fracture',
    name: 'Architect’s Resonance',
    cost: 2,
    prereq: 'flight_hover_fire',
    summary: '+30% Fracture ability AoE damage & +2.5s Fracture Surge duration.',
  },

  // Branch 3: SURVIVAL & SYMBIOSIS
  {
    id: 'surv_vitality',
    branch: 'survival',
    name: 'Field Resilience',
    cost: 1,
    summary: '+30 Max HP & -25% environmental blizzard/heat/oxygen drain.',
  },
  {
    id: 'surv_scavenger',
    branch: 'survival',
    name: 'Master Scavenger',
    cost: 1,
    prereq: 'surv_vitality',
    summary: '+40% Salvage Scrap & Fracture Shards from chests, bosses, and quests.',
  },
  {
    id: 'surv_stealth',
    branch: 'survival',
    name: 'Ghost Protocol',
    cost: 2,
    prereq: 'surv_scavenger',
    summary: '-30% incoming enemy detection aggression & +20% crouch/opening ambush crit.',
  },
  {
    id: 'surv_undying',
    branch: 'survival',
    name: 'Second Wind Core',
    cost: 2,
    prereq: 'surv_stealth',
    summary: '+25% Med Injector / Purifier healing & +20% passive Stamina regeneration.',
  },
];

/**
 * 8 Unique Optional World Bosses / Dungeon Wardens (1 per dimension in outer Vault / Frontier regions).
 * Defeating them awards Skill Points, Shards, Scrap, and unlocks hidden lore!
 */
export const OPTIONAL_WORLD_BOSSES: Record<PlayableDimensionId, OptionalWorldBossDef> = {
  impact: {
    id: 'wb_impact_warden',
    worldId: 'impact',
    name: 'CRATER DREDGE WARDEN',
    epithet: 'OPTIONAL DUNGEON BOSS // ASH-FALL RIM',
    regionId: 'impact_crater_ridge',
    x: 82,
    z: -62,
    kind: 'behemoth',
    hpMultiplier: 0.78,
    tint: 0xff6e2b,
    rewardShards: 110,
    rewardScrap: 90,
    rewardSkillPoint: true,
    loreNote: 'An industrial excavation walker fused with Day Zero Symbiote tendrils along Ashfall Ridge.',
  },
  whiteout: {
    id: 'wb_whiteout_alpha',
    worldId: 'whiteout',
    name: 'GLACIAL STALKER ALPHA',
    epithet: 'OPTIONAL WORLD BOSS // ICE-ARCH RIDGE',
    regionId: 'whiteout_glacier_ridge',
    x: 84,
    z: -58,
    kind: 'behemoth',
    hpMultiplier: 0.85,
    tint: 0x86e0ff,
    rewardShards: 120,
    rewardScrap: 95,
    rewardSkillPoint: true,
    loreNote: 'Apex arctic predator that ambushed the lost Boreal polar survey team.',
  },
  inferno: {
    id: 'wb_inferno_juggernaut',
    worldId: 'inferno',
    name: 'SMELTER JUGGERNAUT MK-IV',
    epithet: 'OPTIONAL INDUSTRIAL BOSS // SLAG REFINERY',
    regionId: 'inferno_slag_refinery',
    x: 78,
    z: 52,
    kind: 'behemoth',
    hpMultiplier: 0.92,
    tint: 0xff4418,
    rewardShards: 130,
    rewardScrap: 110,
    rewardSkillPoint: true,
    loreNote: 'Rogue geothermal furnace mech guarding Julian Vane’s refinery override relays.',
  },
  drowning: {
    id: 'wb_drowning_spawn',
    worldId: 'drowning',
    name: 'ABYSSAL REEF LEVIATHAN',
    epithet: 'OPTIONAL DEEP-SEA BOSS // CORAL SPIRES',
    regionId: 'drowning_coral_spires',
    x: 82,
    z: -56,
    kind: 'behemoth',
    hpMultiplier: 0.96,
    tint: 0x22e4d8,
    rewardShards: 140,
    rewardScrap: 105,
    rewardSkillPoint: true,
    loreNote: 'Bioluminescent deep-sea guardian coiled around the sunken observatory buoy.',
  },
  voidfall: {
    id: 'wb_voidfall_echo',
    worldId: 'voidfall',
    name: 'CHRONO-ECHO SOVEREIGN',
    epithet: 'OPTIONAL REALITY BOSS // SHATTERED MERIDIAN',
    regionId: 'voidfall_shattered_clock',
    x: 80,
    z: -56,
    kind: 'behemoth',
    hpMultiplier: 1.02,
    tint: 0xc264ff,
    rewardShards: 150,
    rewardScrap: 115,
    rewardSkillPoint: true,
    loreNote: 'A frozen temporal echo of a fallen Vanguard scout trapped in Voidfall’s loop.',
  },
  extinction: {
    id: 'wb_extinction_broodlord',
    worldId: 'extinction',
    name: 'APEX CANOPY BROODLORD',
    epithet: 'OPTIONAL WILDLIFE BOSS // EMERALD HUNTING GROUNDS',
    regionId: 'extinction_apex_hunting_grounds',
    x: 80,
    z: -58,
    kind: 'behemoth',
    hpMultiplier: 1.08,
    tint: 0x38ff8c,
    rewardShards: 160,
    rewardScrap: 120,
    rewardSkillPoint: true,
    loreNote: 'Territorial apex hunter dominating the eastern overgrown hunting valley.',
  },
  warfront: {
    id: 'wb_warfront_dreadnought',
    worldId: 'warfront',
    name: 'SYNDICATE SIEGE DREADNOUGHT',
    epithet: 'OPTIONAL MILITARY BOSS // ARTILLERY RIDGE',
    regionId: 'warfront_no_mans_land',
    x: 80,
    z: -56,
    kind: 'behemoth',
    hpMultiplier: 1.14,
    tint: 0xffca48,
    rewardShards: 175,
    rewardScrap: 135,
    rewardSkillPoint: true,
    loreNote: 'Heavy mobile command platform holding the Syndicate’s northern trench line.',
  },
  singularity: {
    id: 'wb_singularity_sentinel',
    worldId: 'singularity',
    name: 'OMEGA-PRIME CONVERGENCE SENTINEL',
    epithet: 'OPTIONAL ENDGAME BOSS // HORIZON SPIRE',
    regionId: 'singularity_horizon_spire',
    x: 80,
    z: -56,
    kind: 'behemoth',
    hpMultiplier: 1.25,
    tint: 0xff4488,
    rewardShards: 220,
    rewardScrap: 160,
    rewardSkillPoint: true,
    loreNote: 'Julian Vane’s final automated guardian protecting the Eight-Horizon Lens.',
  },
};

export interface ComputedSkillBonuses {
  meleeDamageMult: number;
  rangedDamageMult: number;
  bossDamageMult: number;
  parryWindowBonus: number;
  parryHeal: number;
  heavyPoiseMult: number;
  flightFuelMult: number;
  flightSpeedMult: number;
  energyRegenMult: number;
  cooldownMult: number;
  aerialRangedBonus: number;
  maxHpBonus: number;
  envDrainMult: number;
  lootMult: number;
  recoveryMult: number;
  staminaRegenMult: number;
}

export function computeSkillBonuses(unlocked: SkillNodeId[]): ComputedSkillBonuses {
  const has = (id: SkillNodeId) => unlocked.includes(id);
  return {
    meleeDamageMult: has('combat_precision') ? 1.18 : 1.0,
    rangedDamageMult: has('combat_precision') ? 1.12 : 1.0,
    bossDamageMult: has('combat_apex_strike') ? 1.25 : 1.0,
    parryWindowBonus: has('combat_parry_master') ? 0.14 : 0,
    parryHeal: has('combat_parry_master') ? 15 : 0,
    heavyPoiseMult: has('combat_breaker') ? 1.35 : 1.0,
    flightFuelMult: has('flight_thrusters') ? 0.65 : 1.0,
    flightSpeedMult: has('flight_thrusters') ? 1.2 : 1.0,
    energyRegenMult: has('fracture_conduit') ? 1.25 : 1.0,
    cooldownMult: has('fracture_conduit') ? 0.85 : 1.0,
    aerialRangedBonus: has('flight_hover_fire') ? 1.25 : 1.0,
    maxHpBonus: has('surv_vitality') ? 30 : 0,
    envDrainMult: has('surv_vitality') ? 0.75 : 1.0,
    lootMult: has('surv_scavenger') ? 1.4 : 1.0,
    recoveryMult: has('surv_undying') ? 1.25 : 1.0,
    staminaRegenMult: has('surv_undying') ? 1.2 : 1.0,
  };
}

export function unlockSkillNodeInSave(save: SaveData, nodeId: SkillNodeId): { ok: boolean; reason?: string } {
  const def = SKILL_TREE_NODES.find((n) => n.id === nodeId);
  if (!def) return { ok: false, reason: 'Unknown skill' };
  if (save.unlockedSkills.includes(nodeId)) return { ok: false, reason: 'Already unlocked' };
  if (def.prereq && !save.unlockedSkills.includes(def.prereq)) {
    const pre = SKILL_TREE_NODES.find((n) => n.id === def.prereq);
    return { ok: false, reason: `Requires ${pre?.name ?? def.prereq}` };
  }
  if (save.skillPoints < def.cost) {
    return { ok: false, reason: `Need ${def.cost} Skill Points (level up or defeat World Bosses)` };
  }
  save.skillPoints -= def.cost;
  save.unlockedSkills.push(nodeId);
  return { ok: true };
}
