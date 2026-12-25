import { ABILITY_COMBOS, ACHIEVEMENTS_CATALOG } from './data.js';
import type {
  AbilityComboDef,
  EvolutionPath,
  InfectionStage,
  PlayableDimensionId,
  RealmZeroBlueprint,
  RealmZeroPieceKind,
  SaveData,
} from '../types.js';

export const ALLOWED_BIOMES: ReadonlySet<PlayableDimensionId> = new Set([
  'impact',
  'whiteout',
  'inferno',
  'drowning',
  'voidfall',
  'extinction',
  'warfront',
  'singularity',
]);

export const ALLOWED_PIECE_KINDS: ReadonlySet<RealmZeroPieceKind> = new Set([
  'platform',
  'tower',
  'relay',
  'jumppad',
  'purifier',
  'spawner',
  'hazard',
  'crystal',
  'shelter',
  'wall',
  'road',
  'bridge',
  'lamp',
  'tree',
  'story_npc',
  'boss_core',
]);

export function computeInfectionStage(infection: number): InfectionStage {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(infection) ? infection : 0));
  if (clamped >= 90) return 4;
  if (clamped >= 55) return 3;
  if (clamped >= 25) return 2;
  if (clamped > 1) return 1;
  return 0;
}

export function detectAbilityCombo(
  previousSlot: number | null,
  previousElapsed: number,
  currentSlot: number,
  currentElapsed: number,
  windowSec = 4.5
): AbilityComboDef | null {
  if (previousSlot === null) return null;
  if (currentElapsed - previousElapsed > windowSec) return null;
  for (const combo of ABILITY_COMBOS) {
    if (combo.triggerSlots[0] === previousSlot && combo.triggerSlots[1] === currentSlot) {
      return combo;
    }
  }
  return null;
}

export function getAbilityUpgradeCost(currentLevel: number): number {
  if (currentLevel <= 1) return 80;
  if (currentLevel === 2) return 160;
  return 0;
}

export function getAbilityPowerMultiplier(level: number): number {
  const clamped = Math.max(1, Math.min(3, Math.floor(level || 1)));
  return 1 + (clamped - 1) * 0.25;
}

export function getAbilityCooldownMultiplier(
  level: number,
  path: EvolutionPath,
  surgeActive: boolean
): number {
  const clamped = Math.max(1, Math.min(3, Math.floor(level || 1)));
  const masteryMult = 1 - (clamped - 1) * 0.12;
  const pathMult = path === 'fractured' ? 0.8 : 1.0;
  const surgeMult = surgeActive ? 0.55 : 1.0;
  return masteryMult * pathMult * surgeMult;
}

export function upgradeAbilityInSave(save: SaveData, slotIndex: number): { ok: boolean; reason?: string } {
  if (slotIndex < 0 || slotIndex >= 8) return { ok: false, reason: 'Invalid ability slot' };
  const current = save.abilityLevels[slotIndex] ?? 1;
  if (current >= 3) return { ok: false, reason: 'Already at Max Mastery Rank 3' };
  const cost = getAbilityUpgradeCost(current);
  if (save.fractureShards < cost) return { ok: false, reason: `Requires ${cost} Fracture Shards` };
  save.fractureShards -= cost;
  save.abilityLevels[slotIndex] = current + 1;
  return { ok: true };
}

export function evaluateMultiplayerInfectionTransfer(params: {
  attackerInfection: number;
  targetInfection: number;
  distance: number;
  maxContactDistance?: number;
  targetShieldActive?: boolean;
}): { transferred: boolean; delta: number; newTargetInfection: number; targetStage: InfectionStage } {
  const maxDist = params.maxContactDistance ?? 3.6;
  const attackerStage = computeInfectionStage(params.attackerInfection);
  if (attackerStage < 3 || params.distance > maxDist || params.targetShieldActive) {
    return {
      transferred: false,
      delta: 0,
      newTargetInfection: params.targetInfection,
      targetStage: computeInfectionStage(params.targetInfection),
    };
  }
  const delta = attackerStage === 4 ? 38 : 22;
  const newTargetInfection = Math.min(100, Math.max(0, params.targetInfection + delta));
  return {
    transferred: true,
    delta,
    newTargetInfection,
    targetStage: computeInfectionStage(newTargetInfection),
  };
}

export function resolveCampaignEnding(
  storyChoices: Record<string, EvolutionPath>,
  fallbackPath: EvolutionPath
): { endingId: EvolutionPath; title: string; epilogue: string } {
  const counts: Record<EvolutionPath, number> = { human: 0, fractured: 0, symbiote: 0 };
  for (const v of Object.values(storyChoices)) {
    if (v in counts) counts[v]++;
  }
  let winner: EvolutionPath = fallbackPath;
  let best = -1;
  for (const key of ['human', 'fractured', 'symbiote'] as EvolutionPath[]) {
    if (counts[key] > best) {
      best = counts[key];
      winner = key;
    }
  }
  if (winner === 'human') {
    return {
      endingId: 'human',
      title: 'ENDING I: DAWN OF THE UNBROKEN',
      epilogue:
        'You sealed the First Fracture permanently, purging the Symbiote hive and uniting the eight survivors’ timelines around a reborn Last Haven.',
    };
  }
  if (winner === 'symbiote') {
    return {
      endingId: 'symbiote',
      title: 'ENDING III: APEX CONVERGENCE',
      epilogue:
        'You fused the Symbiote hive-mind with OMEGA-ZERO’s Fracture Core, forging a living biosphere capable of surviving any apocalypse across the multiverse.',
    };
  }
  return {
    endingId: 'fractured',
    title: 'ENDING II: ARCHITECT OF REALM ZERO',
    epilogue:
      'You mastered Fracture Energy itself, rewriting the broken dimensions into an interconnected multiverse where humanity shapes reality.',
  };
}

export function grantAchievement(save: SaveData, achievementId: string): { unlocked: boolean; title?: string; shards?: number } {
  if (save.achievements.includes(achievementId)) return { unlocked: false };
  const entry = ACHIEVEMENTS_CATALOG.find((a) => a.id === achievementId);
  if (!entry) return { unlocked: false };
  save.achievements.push(achievementId);
  save.fractureShards += entry.shards;
  return { unlocked: true, title: entry.title, shards: entry.shards };
}

export function sanitizeText(input: unknown, maxLen: number, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[^\w\s\-.:/#!]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateRealmZeroBlueprint(raw: unknown): RealmZeroBlueprint | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeText(obj.id, 40, `rz_${Date.now()}`);
  const name = sanitizeText(obj.name, 48, 'Untitled Realm');
  const author = sanitizeText(obj.author, 24, 'Vanguard');
  const biomeRaw = typeof obj.biome === 'string' ? (obj.biome as PlayableDimensionId) : 'voidfall';
  const biome: PlayableDimensionId = ALLOWED_BIOMES.has(biomeRaw) ? biomeRaw : 'voidfall';
  const gravityScale =
    typeof obj.gravityScale === 'number' && Number.isFinite(obj.gravityScale)
      ? Math.max(0.35, Math.min(1.6, obj.gravityScale))
      : 1.0;

  if (!Array.isArray(obj.pieces) || obj.pieces.length > 120) return null;

  const pieces = [];
  for (let i = 0; i < obj.pieces.length; i++) {
    const p = obj.pieces[i] as Record<string, unknown>;
    if (!p || typeof p !== 'object') continue;
    const kind = p.kind as RealmZeroPieceKind;
    if (!ALLOWED_PIECE_KINDS.has(kind)) continue;
    const x = typeof p.x === 'number' && Number.isFinite(p.x) ? Math.max(-58, Math.min(58, p.x)) : 0;
    const y = typeof p.y === 'number' && Number.isFinite(p.y) ? Math.max(0, Math.min(28, p.y)) : 0;
    const z = typeof p.z === 'number' && Number.isFinite(p.z) ? Math.max(-58, Math.min(58, p.z)) : 0;
    const rotY = typeof p.rotY === 'number' && Number.isFinite(p.rotY) ? p.rotY : 0;
    const scale =
      typeof p.scale === 'number' && Number.isFinite(p.scale)
        ? Math.max(0.5, Math.min(3.0, p.scale))
        : 1.0;
    pieces.push({
      id: sanitizeText(p.id, 24, `p_${i}`),
      kind,
      x,
      y,
      z,
      rotY,
      scale,
      label: typeof p.label === 'string' ? sanitizeText(p.label, 32, '') : undefined,
    });
  }

  let story: RealmZeroBlueprint['story'] | undefined;
  if (obj.story && typeof obj.story === 'object') {
    const st = obj.story as Record<string, unknown>;
    const terrainStyle =
      st.terrainStyle === 'hills' || st.terrainStyle === 'canyon' || st.terrainStyle === 'archipelago'
        ? st.terrainStyle
        : 'flat';
    const timeOfDay =
      st.timeOfDay === 'dawn' || st.timeOfDay === 'day' || st.timeOfDay === 'dusk' || st.timeOfDay === 'night'
        ? st.timeOfDay
        : 'cycle';
    const weather =
      st.weather === 'overcast' || st.weather === 'storm' || st.weather === 'squall' ? st.weather : 'clear';
    const objectiveKind =
      st.objectiveKind === 'boss' || st.objectiveKind === 'survive_and_talk' ? st.objectiveKind : 'relays';
    const privacy = st.privacy === 'friends' || st.privacy === 'private' ? st.privacy : 'public';
    const npcDialogue = Array.isArray(st.npcDialogue)
      ? st.npcDialogue
          .filter((l): l is string => typeof l === 'string')
          .slice(0, 6)
          .map((l) => sanitizeText(l, 180, 'Welcome to my world.'))
      : ['Welcome to my custom world!'];
    story = {
      title: sanitizeText(st.title, 48, name),
      briefing: sanitizeText(st.briefing, 180, 'Explore this custom Fracture world.'),
      npcName: sanitizeText(st.npcName, 28, 'GUIDE NPC'),
      npcDialogue,
      objectiveKind,
      terrainStyle,
      timeOfDay,
      weather,
      privacy,
    };
  }

  return {
    id,
    name,
    author,
    biome,
    gravityScale,
    pieces,
    story,
    createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
  };
}
