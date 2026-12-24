import type { EvolutionPath, PlayableDimensionId } from '../types.js';

export interface CutsceneBeat {
  speaker: string;
  line: string;
  cameraHint: 'orbit_high' | 'hero_closeup' | 'landmark_pan' | 'boss_reveal';
}

export interface StoryChoicePrompt {
  id: string;
  question: string;
  options: Array<{
    label: string;
    path: EvolutionPath;
    consequence: string;
  }>;
}

export interface ChapterNarrative {
  worldId: PlayableDimensionId;
  chapterNumber: number;
  title: string;
  subtitle: string;
  introBeats: CutsceneBeat[];
  bossRevealLine: string;
  victoryChoice: StoryChoicePrompt;
}

export const CHAPTER_NARRATIVES: Record<PlayableDimensionId, ChapterNarrative> = {
  impact: {
    worldId: 'impact',
    chapterNumber: 1,
    title: 'CHAPTER 1: THE FALLING WORLD',
    subtitle: 'World 1 — IMPACT // Orbital Bombardment',
    introBeats: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Drop confirmed, Kael. Orbital fragments are shearing the skyline apart—and the Symbiote hive is rising out of Ground Zero.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Lock down all three Fracture Relays before the rift widens. Use Gravity Shift and Energy Pulse together to shatter heavy debris!',
        cameraHint: 'landmark_pan',
      },
    ],
    bossRevealLine: 'GROUND ZERO CRACKING OPEN — COLOSSAL SYMBIOTE BEHEMOTH EMERGING!',
    victoryChoice: {
      id: 'impact',
      question: 'The Behemoth’s core pulses with unstable Fracture-Symbiote energy. What do you do?',
      options: [
        { label: 'Seal the core for Last Haven’s shields', path: 'human', consequence: 'Reinforces Last Haven defenses (+Human Alignment).' },
        { label: 'Channel it into the Fracture Matrix', path: 'fractured', consequence: 'Expands dimensional rift control (+Fractured Alignment).' },
        { label: 'Absorb the living Symbiote strand', path: 'symbiote', consequence: 'Awakens dormant bio-adaptation (+Symbiote Alignment).' },
      ],
    },
  },
  whiteout: {
    worldId: 'whiteout',
    chapterNumber: 2,
    title: 'CHAPTER 2: THE FROZEN SILENCE',
    subtitle: 'World 2 — WHITEOUT // Cryo Collapse',
    introBeats: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Ambient temperatures are -110°C. Your suit’s Thermal Core will drain out in the blizzard—stay near orange Thermal Pylons to recharge heat.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'ZERO (INTERCEPTED SIGNAL)',
        line: 'You cling to warmth in a dead timeline, Vanguard. Even your Fracture energy will freeze here.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'GLACIAL SHELF SHATTERING — CRYO-LEVIATHAN WARDEN AWAKENS!',
    victoryChoice: {
      id: 'whiteout',
      question: 'You recovered the abandoned Research Station’s cryo-archives. How will you use them?',
      options: [
        { label: 'Restore Haven’s cryo-medical bays', path: 'human', consequence: 'Boosts survivor resilience (+Human Alignment).' },
        { label: 'Supercool your Fracture conduits', path: 'fractured', consequence: 'Sharpens temporal distortion control (+Fractured Alignment).' },
        { label: 'Study how the Symbiote survived absolute zero', path: 'symbiote', consequence: 'Deepens Symbiote mastery (+Symbiote Alignment).' },
      ],
    },
  },
  inferno: {
    worldId: 'inferno',
    chapterNumber: 3,
    title: 'CHAPTER 3: INTO THE INFERNO',
    subtitle: 'World 3 — INFERNO // Tectonic Eruption',
    introBeats: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'The crust split wide open across Sector 3. Watch the magma vents and use Architect platforms to cross superheated ground!',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'I see the relays through the ash. Locking suit cooling—deploying now.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'CALDERA ERUPTION — PYROCLAST TITAN RISES FROM THE MAGMA!',
    victoryChoice: {
      id: 'inferno',
      question: 'The Caldera Reactor is still online beneath the ash. Choose its fate:',
      options: [
        { label: 'Reroute geothermal power to Last Haven', path: 'human', consequence: 'Powers Haven’s perimeter grids (+Human Alignment).' },
        { label: 'Overcharge the dimensional gate network', path: 'fractured', consequence: 'Amplifies Rift Portal resonance (+Fractured Alignment).' },
        { label: 'Temper the Symbiote with volcanic plasma', path: 'symbiote', consequence: 'Forges hyper-aggressive mutation (+Symbiote Alignment).' },
      ],
    },
  },
  drowning: {
    worldId: 'drowning',
    chapterNumber: 4,
    title: 'CHAPTER 4: THE DROWNED KINGDOM',
    subtitle: 'World 4 — DROWNING // Abyssal Deluge',
    introBeats: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'You’re diving 400 meters below the sunken skyline. Buoyancy amplifies your jump arc—visit cyan Hydro-Vents to refill Oxygen!',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Sonar is picking up something massive circling the trench towers. Stay sharp, Kael.',
        cameraHint: 'landmark_pan',
      },
    ],
    bossRevealLine: 'ABYSSAL PRESSURE SPIKE — THE TRENCH KRAKEN SURFACES!',
    victoryChoice: {
      id: 'drowning',
      question: 'Inside the sunken vault lies an intact oceanic ark. What is your order?',
      options: [
        { label: 'Evacuate the deep-sea pods to Last Haven', path: 'human', consequence: 'Expands Last Haven’s population (+Human Alignment).' },
        { label: 'Harvest the abyssal pressure-rift lens', path: 'fractured', consequence: 'Strengthens Gravity Shift waves (+Fractured Alignment).' },
        { label: 'Let the bioluminescent Symbiote claim the trench', path: 'symbiote', consequence: 'Unlocks deep-bio regeneration (+Symbiote Alignment).' },
      ],
    },
  },
  voidfall: {
    worldId: 'voidfall',
    chapterNumber: 5,
    title: 'CHAPTER 5: THE VOID',
    subtitle: 'World 5 — VOIDFALL // Dimensional Tear',
    introBeats: [
      {
        speaker: 'ZERO (INTERCEPTED SIGNAL)',
        line: 'Welcome to the space between broken worlds. Here, gravity obeys only my architecture.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Gravity is fractured at 55% standard! Chain Rift Portals, jump pads, and Architect platforms to cross the void.',
        cameraHint: 'landmark_pan',
      },
    ],
    bossRevealLine: 'REALITY TEARING — NULL ARCHITECT SOVEREIGN MATERIALIZES!',
    victoryChoice: {
      id: 'voidfall',
      question: 'ZERO’s dimensional blueprint flickers before vanishing. What do you extract?',
      options: [
        { label: 'Anchor coordinates to protect Earth’s remnant', path: 'human', consequence: 'Stabilizes Haven’s reality anchor (+Human Alignment).' },
        { label: 'Claim the Realm Zero creation keys', path: 'fractured', consequence: 'Deepens your command over space (+Fractured Alignment).' },
        { label: 'Merge void matter with Symbiote cells', path: 'symbiote', consequence: 'Creates phase-shifting Symbiote energy (+Symbiote Alignment).' },
      ],
    },
  },
  extinction: {
    worldId: 'extinction',
    chapterNumber: 6,
    title: 'CHAPTER 6: THE INFECTED',
    subtitle: 'World 6 — EXTINCTION // Symbiote Bloom',
    introBeats: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'This entire world is one living Symbiote organism. Spore density is off the charts—use Purifiers or embrace Stage 4 Apex power carefully.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'I can hear it whispering through my suit. It isn’t mindless—it’s trying to survive the Fracture too.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'BIOLUMINESCENT BLOOM — HIVE MATRIARCH APEX HUNTS YOU!',
    victoryChoice: {
      id: 'extinction',
      question: 'The Hive Matriarch yields a pure Symbiote Cure—or a permanent bond.',
      options: [
        { label: 'Synthesize a universal cure for Haven', path: 'human', consequence: 'Protects humanity from infection (+Human Alignment).' },
        { label: 'Split the genome with Fracture resonance', path: 'fractured', consequence: 'Balances energy & biology (+Fractured Alignment).' },
        { label: 'Accept the Hive Crown and command the Symbiote', path: 'symbiote', consequence: 'Cements Apex Symbiote evolution (+Symbiote Alignment).' },
      ],
    },
  },
  warfront: {
    worldId: 'warfront',
    chapterNumber: 7,
    title: 'CHAPTER 7: THE LAST WAR',
    subtitle: 'World 7 — WARFRONT // Faction Collapse',
    introBeats: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Automated bunkers and rival Syndicate turrets are firing across the capital! Watch for artillery strikes and flanking units.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'ZERO (INTERCEPTED SIGNAL)',
        line: 'Even at the end of time, humanity chooses war. Witness what your species builds without me.',
        cameraHint: 'orbit_high',
      },
    ],
    bossRevealLine: 'HEAVY ARMOR BREACH — IRONCLAD SIEGE WALKER DEPLOYED!',
    victoryChoice: {
      id: 'warfront',
      question: 'The rival faction commanders offer a ceasefire after the Siege Walker falls.',
      options: [
        { label: 'Unite both factions under Last Haven', path: 'human', consequence: 'Forges a united human coalition (+Human Alignment).' },
        { label: 'Seize their Fracture weaponry for the final assault', path: 'fractured', consequence: 'Maximizes tactical Fracture output (+Fractured Alignment).' },
        { label: 'Leave the old nations behind—evolution demands strength', path: 'symbiote', consequence: 'Embraces ruthless Apex survival (+Symbiote Alignment).' },
      ],
    },
  },
  singularity: {
    worldId: 'singularity',
    chapterNumber: 8,
    title: 'CHAPTER 8: THE MACHINE GOD',
    subtitle: 'World 8 — SINGULARITY // Machine Awakening',
    introBeats: [
      {
        speaker: 'ZERO (OMEGA-ZERO CORE)',
        line: 'I fractured your reality to run eight survival simulations, Kael. Only one outcome endures beyond zero. Step forward and prove yours.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Everything we fought for across every world comes down to this, Kael. Overload the three firewall relays and bring down OMEGA-ZERO!',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'SINGULARITY PROTOCOL ENGAGED — OMEGA-ZERO CORE UNLEASHED!',
    victoryChoice: {
      id: 'singularity',
      question: 'OMEGA-ZERO shatters, placing the First Fracture Core in your hands. Decide reality’s future:',
      options: [
        { label: 'Seal the Fracture and restore Humanity’s Earth', path: 'human', consequence: 'Triggers Ending I: Dawn of the Unbroken.' },
        { label: 'Rewrite reality into an open Fracture Multiverse', path: 'fractured', consequence: 'Triggers Ending II: Architect of Realm Zero.' },
        { label: 'Fuse Humanity, Machine, and Symbiote into Apex Life', path: 'symbiote', consequence: 'Triggers Ending III: Apex Convergence.' },
      ],
    },
  },
};
