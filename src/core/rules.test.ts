import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPAIGN_SEQUENCE,
  CHAPTER_PLANS,
  getChapterIndexForWorld,
  getMissionBriefing,
  getNextDimension,
} from '../story/campaignDirector.js';
import { DEFAULT_SAVE, DIFFICULTY_PROFILES } from './data';
import { CHAPTER_NARRATIVES } from './story';
import {
  ARMOR_TIERS,
  FIGHTING_STYLES,
  HOME_TROPHIES,
  OPEN_WORLD_REGIONS,
  WORLD_FACTIONS,
  WORLD_ZIPLINES,
} from '../world/openWorldData.js';
import {
  OPEN_WORLD_QUESTS,
  getQuestsForWorld,
  tryAdvanceOpenWorldQuests,
} from '../story/openWorldCampaign.js';
import { WorldSimulationEngine } from '../systems/worldSimulation.js';
import {
  OPTIONAL_WORLD_BOSSES,
  SKILL_TREE_NODES,
  computeSkillBonuses,
  unlockSkillNodeInSave,
} from '../systems/rpgSystem.js';
import {
  computeInfectionStage,
  detectAbilityCombo,
  escapeHtml,
  evaluateMultiplayerInfectionTransfer,
  grantAchievement,
  resolveCampaignEnding,
  upgradeAbilityInSave,
  validateRealmZeroBlueprint,
} from './rules';
import {
  LORE_LOGS,
  SIDE_MISSIONS,
  HAVEN_DIALOGUE,
  PROLOGUE_BEATS,
  PROLOGUE_TUTORIAL,
  CHAPTER_OUTROS,
  ENDINGS,
} from '../story/campaignData';
import {
  SymbioteRuntime,
  WEAPONS_CATALOG,
  getWeaponStats,
  canCraft,
  craftItem,
  canUnlockMutation,
  unlockMutation,
} from '../systems/symbioteSystem';

test('computeInfectionStage maps all 4 symbiote thresholds accurately', () => {
  assert.equal(computeInfectionStage(0), 0);
  assert.equal(computeInfectionStage(10), 1);
  assert.equal(computeInfectionStage(25), 2);
  assert.equal(computeInfectionStage(60), 3);
  assert.equal(computeInfectionStage(95), 4);
});

test('detectAbilityCombo triggers Singularity Shatter and Chrono Blitz inside combo window', () => {
  const shatter = detectAbilityCombo(1, 10.0, 3, 12.2);
  assert.ok(shatter);
  assert.equal(shatter.id, 'singularity_shatter');
  assert.equal(shatter.bonusMultiplier, 2.2);

  const blitz = detectAbilityCombo(4, 20.0, 5, 21.5);
  assert.ok(blitz);
  assert.equal(blitz.id, 'chrono_blitz');

  const expired = detectAbilityCombo(1, 10.0, 3, 20.0);
  assert.equal(expired, null);
});

test('upgradeAbilityInSave deducts shards and caps at Mastery Rank 3', () => {
  const save = structuredClone(DEFAULT_SAVE);
  save.fractureShards = 250;
  assert.equal(upgradeAbilityInSave(save, 0).ok, true);
  assert.equal(save.abilityLevels[0], 2);
  assert.equal(save.fractureShards, 170);

  assert.equal(upgradeAbilityInSave(save, 0).ok, true);
  assert.equal(save.abilityLevels[0], 3);
  assert.equal(save.fractureShards, 10);

  assert.equal(upgradeAbilityInSave(save, 0).ok, false);
});

test('evaluateMultiplayerInfectionTransfer spreads Symbiote on Stage 3-4 contact unless shielded', () => {
  const hit = evaluateMultiplayerInfectionTransfer({
    attackerInfection: 95,
    targetInfection: 20,
    distance: 2.1,
    targetShieldActive: false,
  });
  assert.equal(hit.transferred, true);
  assert.equal(hit.newTargetInfection, 58);
  assert.equal(hit.targetStage, 3);

  const blocked = evaluateMultiplayerInfectionTransfer({
    attackerInfection: 95,
    targetInfection: 20,
    distance: 2.1,
    targetShieldActive: true,
  });
  assert.equal(blocked.transferred, false);
  assert.equal(blocked.newTargetInfection, 20);
});

test('resolveCampaignEnding picks dominant story choice alignment', () => {
  const ending = resolveCampaignEnding(
    { impact: 'symbiote', whiteout: 'symbiote', inferno: 'human' },
    'fractured'
  );
  assert.equal(ending.endingId, 'symbiote');
  assert.match(ending.title, /APEX CONVERGENCE/);
});

test('grantAchievement unlocks once and awards Fracture Shards', () => {
  const save = structuredClone(DEFAULT_SAVE);
  const startShards = save.fractureShards;
  const first = grantAchievement(save, 'first_combo');
  assert.equal(first.unlocked, true);
  assert.equal(save.fractureShards, startShards + 75);

  const second = grantAchievement(save, 'first_combo');
  assert.equal(second.unlocked, false);
  assert.equal(save.fractureShards, startShards + 75);
});

test('validateRealmZeroBlueprint clamps coordinates and strips unsafe names', () => {
  const bp = validateRealmZeroBlueprint({
    id: 'my<script>id',
    name: '<b>Apex Arena</b>',
    author: 'Kael',
    biome: 'inferno',
    gravityScale: 0.6,
    pieces: [{ id: 'a1', kind: 'platform', x: 999, y: -5, z: -20, rotY: 1.5, scale: 9 }],
  });
  assert.ok(bp);
  assert.equal(bp.biome, 'inferno');
  assert.equal(bp.pieces.length, 1);
  assert.equal(bp.pieces[0].x, 58);
  assert.equal(bp.pieces[0].y, 0);
  assert.equal(bp.pieces[0].scale, 3.0);
  assert.equal(escapeHtml('<img onerror=1>'), '&lt;img onerror=1&gt;');
});

test('Afterzero Chronicles campaign narrative data is complete across all 8 worlds', () => {
  assert.ok(PROLOGUE_BEATS.length >= 7);
  assert.equal(PROLOGUE_TUTORIAL.length, 8);
  assert.equal(LORE_LOGS.length, 27);
  assert.equal(SIDE_MISSIONS.length, 16);
  assert.equal(Object.keys(CHAPTER_OUTROS).length, 8);
  assert.equal(Object.keys(ENDINGS).length, 3);
  for (const npc of ['vance', 'lyra', 'rook', 'mara'] as const) {
    assert.equal(HAVEN_DIALOGUE[npc].length, 9);
  }
});

test('SymbioteRuntime handles 4 stages, abilities, Cure Serum immunity, crafting & mutations', () => {
  const rt = new SymbioteRuntime();
  const s1 = rt.update(0.1, 15, [], 'fractured');
  assert.equal(s1.stage, 1);
  assert.equal(s1.stageTransition?.to, 1);

  const s4 = rt.update(0.1, 96, [], 'symbiote');
  assert.equal(s4.stage, 4);
  assert.equal(s4.stageDef.isFullCreature, true);

  // Cast Tendril Lash (slot 0) and Hive Roar (slot 3) at Stage 4
  const lash = rt.castSymbioteAbility(0, 4, ['tendril_reach']);
  assert.equal(lash.ok, true);
  assert.ok((lash.stats?.range ?? 0) > 13);

  const roar = rt.castSymbioteAbility(3, 4, ['apex_sovereign']);
  assert.equal(roar.ok, true);
  assert.equal(rt.isFrenzyActive(), true);

  // Cure Serum cleanses and grants immunity
  const cure = rt.applyCureSerum();
  assert.equal(cure.newInfection, 0);
  assert.equal(rt.isImmune(), true);
  assert.equal(rt.filterIncomingInfection(30), 0);

  // Crafting & Weapons
  assert.equal(WEAPONS_CATALOG.length, 3);
  const railR3 = getWeaponStats('rail_lance', 3);
  assert.ok(railR3.totalDamage > getWeaponStats('rail_lance', 1).totalDamage);

  const resources = { scrap: 40, bioSamples: 3, fractureShards: 100, biomass: 60 };
  const inv = { cure_serum: 0, suppressor_charge: 0, med_injector: 0 };
  assert.equal(canCraft('cure_serum', resources).ok, true);
  const craftRes = craftItem('cure_serum', resources, inv);
  assert.equal(craftRes.ok, true);
  assert.equal(inv.cure_serum, 1);

  const mutState = { biomass: 60, unlockedMutations: [] as Array<'chitin_plate'> };
  assert.equal(canUnlockMutation('chitin_plate', mutState.biomass, mutState.unlockedMutations).ok, true);
  const mutRes = unlockMutation(mutState, 'chitin_plate');
  assert.equal(mutRes.ok, true);
  assert.equal(mutState.biomass, 20);
});

test('Continuous 8-dimension campaign sequence, transitions, and mission briefings are complete', () => {
  assert.equal(CAMPAIGN_SEQUENCE.length, 8);
  assert.equal(CAMPAIGN_SEQUENCE[0], 'impact');
  assert.equal(CAMPAIGN_SEQUENCE[7], 'singularity');
  assert.equal(getNextDimension('impact'), 'whiteout');
  assert.equal(getNextDimension('warfront'), 'singularity');
  assert.equal(getNextDimension('singularity'), null);
  assert.equal(getChapterIndexForWorld('extinction'), 6);

  for (let i = 0; i < CAMPAIGN_SEQUENCE.length; i++) {
    const dim = CAMPAIGN_SEQUENCE[i];
    const plan = CHAPTER_PLANS[dim];
    assert.equal(plan.chapterNumber, i + 1);
    assert.ok(plan.missionTitle.length > 3);
    assert.ok(plan.storyContext.length > 12);
    assert.ok(plan.arrivalComms.length >= 1);
    assert.equal(plan.relayComms.length, 3);
    const brief = getMissionBriefing(dim, 'chapter_arrival', 0, 3, i + 1);
    assert.ok(brief.chapterLabel.includes(`DIMENSION ${i + 1}`));
    assert.ok(brief.activeTask.length > 5);
    assert.ok(plan.fieldNpc.name.length > 2);
    assert.ok(plan.fieldNpc.lines.length >= 2);
  }
});

test('Four difficulty tiers scale combat, survival, and recovery monotonically', () => {
  const { story, normal, hard, nightmare } = DIFFICULTY_PROFILES;
  assert.ok(story.enemyHpMult < normal.enemyHpMult && normal.enemyHpMult < hard.enemyHpMult && hard.enemyHpMult < nightmare.enemyHpMult);
  assert.ok(story.enemyDamageMult < normal.enemyDamageMult && normal.enemyDamageMult < hard.enemyDamageMult && hard.enemyDamageMult < nightmare.enemyDamageMult);
  assert.ok(story.enemyAggression < normal.enemyAggression && normal.enemyAggression < hard.enemyAggression && hard.enemyAggression < nightmare.enemyAggression);
  assert.ok(story.recoveryMult > normal.recoveryMult && normal.recoveryMult > hard.recoveryMult && hard.recoveryMult > nightmare.recoveryMult);
  assert.ok(story.maxSimultaneousAttackers <= normal.maxSimultaneousAttackers && hard.maxSimultaneousAttackers <= nightmare.maxSimultaneousAttackers);
  // Diegetic Vanguard protocol metadata + telegraph window scaling (longer warning on easier tiers).
  for (const p of [story, normal, hard, nightmare]) {
    assert.ok(p.protocolCode.length > 0 && p.protocolName.length > 0 && p.threatLabel.length > 0);
    assert.ok(p.telegraphMult > 0);
  }
  assert.ok(story.telegraphMult > normal.telegraphMult && normal.telegraphMult > hard.telegraphMult && hard.telegraphMult > nightmare.telegraphMult);
});

test('Dr. Julian Vane villain arc and playable Prologue briefings are wired across campaign', () => {
  assert.equal(CHAPTER_PLANS.whiteout.fieldNpc.isVillain, true);
  assert.equal(CHAPTER_PLANS.whiteout.fieldNpc.isHologram, true);
  assert.equal(CHAPTER_PLANS.singularity.fieldNpc.isVillain, true);
  assert.ok((CHAPTER_NARRATIVES.singularity.preBossBeats?.length ?? 0) >= 3);

  const p1 = getMissionBriefing('haven', 'prologue_training', 0, 3, 0);
  const p2 = getMissionBriefing('haven', 'prologue_breach', 0, 3, 0);
  const p3 = getMissionBriefing('haven', 'prologue_evidence', 0, 3, 0);
  assert.match(p1.chapterLabel, /PROLOGUE/i);
  assert.match(p2.missionTitle, /BREACH/i);
  assert.match(p3.activeTask, /Impact/i);
});

test('Open-world expansion provides 48 regions, 16 factions, 16 ziplines, 32 unique questlines, and progression gear', () => {
  let totalRegions = 0;
  let totalZiplines = 0;
  for (const dim of CAMPAIGN_SEQUENCE) {
    const regs = OPEN_WORLD_REGIONS[dim];
    assert.equal(regs.length, 6, `${dim} must have 6 open-world regions`);
    assert.ok(regs.some((r) => r.category === 'settlement'));
    assert.ok(regs.some((r) => r.category === 'underground'));
    totalRegions += regs.length;

    const facs = WORLD_FACTIONS[dim];
    assert.equal(facs.length, 2);
    assert.equal(facs[0].rivalId, facs[1].id);

    totalZiplines += WORLD_ZIPLINES[dim].length;
    const dimQuests = getQuestsForWorld(dim);
    assert.equal(dimQuests.length, 4);
    // Two-act main storyline (Act I + Act II) plus one faction and one exploration quest.
    assert.equal(dimQuests.filter((q) => q.category === 'main_arc').length, 2);
    // Every quest step must point at a real interactable region in the same dimension.
    const regIds = new Set(regs.map((r) => r.id));
    for (const q of dimQuests) {
      assert.equal(q.worldId, dim);
      for (const s of q.steps) {
        assert.ok(regIds.has(s.regionId), `${q.id}/${s.id} references unknown region ${s.regionId}`);
      }
    }
    // Act II regions must carry a named NPC and an interactive site to drive their two-step arc.
    const act2 = regs.find((r) => r.id.includes('signal_yard') || r.id.includes('whiteglass') || r.id.includes('emberfall') || r.id.includes('saltglass') || r.id.includes('halfway') || r.id.includes('rotbloom') || r.id.includes('cinder_bridge') || r.id.includes('unbroken'));
    assert.ok(act2, `${dim} must have an Act II story region`);
    assert.ok(act2.npcName && act2.npcDialogue && act2.npcDialogue.length >= 2, `${act2.id} needs an NPC with dialogue`);
    assert.ok(act2.siteTitle && act2.siteActionLabel, `${act2.id} needs an interactive story site`);
  }
  assert.equal(totalRegions, 48);
  assert.equal(totalZiplines, 16);
  assert.equal(OPEN_WORLD_QUESTS.length, 32);
  assert.equal(ARMOR_TIERS.length, 3);
  assert.equal(FIGHTING_STYLES.length, 3);
  assert.equal(HOME_TROPHIES.length, 8);

  // Verify real multi-step quest progression on Impact's main conspiracy arc
  const completed: string[] = [];
  const progress: Record<string, number> = {};
  const r1 = tryAdvanceOpenWorldQuests('impact', 'impact_harbor_settlement', 'talk_region_npc', completed, progress);
  assert.equal(r1.progressedQuests.length, 1);
  assert.equal(r1.progressedQuests[0].completed, false);
  const r2 = tryAdvanceOpenWorldQuests('impact', 'impact_helix_vault', 'activate_site', completed, progress);
  assert.equal(r2.progressedQuests[0].completed, false);
  const r3 = tryAdvanceOpenWorldQuests('impact', 'impact_harbor_settlement', 'activate_site', completed, progress);
  assert.equal(r3.progressedQuests[0].completed, true);
  assert.ok(completed.includes('q_impact_conspiracy'));
});

test('WorldSimulationEngine day/night cycle and expanded 16-piece Realm Zero story blueprints validate cleanly', () => {
  const sim = new WorldSimulationEngine();
  sim.setTimeHours(12.0);
  const noon = sim.getDayNightState();
  assert.equal(noon.phaseName, 'DAY');
  assert.ok(noon.nightFactor < 0.1);

  sim.setTimeHours(23.0);
  const night = sim.getDayNightState();
  assert.equal(night.phaseName, 'NIGHT');
  assert.ok(night.nightFactor > 0.7);
  assert.ok(night.lanternGlow > 0.7);

  const bp = validateRealmZeroBlueprint({
    id: 'my_custom_world',
    name: 'Frontier Settlement',
    author: 'KAEL',
    biome: 'extinction',
    gravityScale: 0.85,
    pieces: [
      { id: 's1', kind: 'shelter', x: 10, y: 0, z: 12, rotY: 0.4, scale: 1 },
      { id: 'n1', kind: 'story_npc', x: 4, y: 0, z: 12, rotY: 0, scale: 1, label: 'ELDER NIRA' },
      { id: 'b1', kind: 'boss_core', x: 0, y: 0, z: -20, rotY: 0, scale: 1.2 },
    ],
    story: {
      title: 'Grove of Echoes',
      briefing: 'Protect the custom sanctuary.',
      npcName: 'ELDER NIRA',
      npcDialogue: ['Line one.', 'Line two.'],
      objectiveKind: 'boss',
      terrainStyle: 'hills',
      timeOfDay: 'dusk',
      weather: 'storm',
      privacy: 'friends',
    },
  });
  assert.ok(bp);
  assert.equal(bp.pieces.length, 3);
  assert.equal(bp.story?.terrainStyle, 'hills');
  assert.equal(bp.story?.privacy, 'friends');
  assert.equal(bp.story?.npcDialogue.length, 2);
});

test('RPG Skill Tree, 8 Optional World Bosses, story-gated unlocks, and non-relay mission briefings work', () => {
  assert.equal(SKILL_TREE_NODES.length, 12);
  assert.equal(Object.keys(OPTIONAL_WORLD_BOSSES).length, 8);
  // Fresh campaign starts story-gated (Impact unlocked; Whiteout..Singularity locked until earned)
  assert.ok(DEFAULT_SAVE.unlockedWorlds.includes('impact'));
  assert.ok(!DEFAULT_SAVE.unlockedWorlds.includes('singularity'));

  // Skill tree prerequisite & bonus verification
  const save = structuredClone(DEFAULT_SAVE);
  save.skillPoints = 3;
  assert.equal(unlockSkillNodeInSave(save, 'combat_parry_master').ok, false); // requires combat_precision
  assert.equal(unlockSkillNodeInSave(save, 'combat_precision').ok, true);
  assert.equal(unlockSkillNodeInSave(save, 'flight_thrusters').ok, true);
  const bonuses = computeSkillBonuses(save.unlockedSkills);
  assert.ok(bonuses.meleeDamageMult > 1.1);
  assert.ok(bonuses.flightFuelMult < 0.7);
  assert.ok(bonuses.flightSpeedMult > 1.15);

  // Dimension-unique mission briefing replaces 3-relay copy!
  const impBrief = getMissionBriefing('impact', 'chapter_explore', 0, 3, 1, 'Old Harbor', [], {});
  assert.match(impBrief.missionTitle, /Did the City Break the Sky/i);
  const drwBrief = getMissionBriefing('drowning', 'chapter_explore', 0, 3, 4, 'Hydro-Dome', [], {});
  assert.match(drwBrief.missionTitle, /Song Beneath Four Hundred Meters/i);
});
