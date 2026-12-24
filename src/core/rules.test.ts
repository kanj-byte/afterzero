import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SAVE } from './data';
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
