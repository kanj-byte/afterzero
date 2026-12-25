import type { EvolutionPath, PlayableDimensionId } from '../types.js';

export interface CutsceneBeat {
  speaker: string;
  line: string;
  cameraHint: 'orbit_high' | 'hero_closeup' | 'landmark_pan' | 'boss_reveal' | 'villain_confront';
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
  preBossBeats?: CutsceneBeat[];
  victoryChoice: StoryChoicePrompt;
}

/**
 * AFTERZERO CHRONICLES — Complete 8-Chapter Interconnected Story Arc
 * Central Antagonist: DR. JULIAN VANE (formerly Architect 01 of Project Helix & Kael's mentor)
 * Motivation: Deliberately split Earth's dying timeline into 8 survival branches to harvest enough
 * Fracture resonance to rebuild one unbroken reality where his daughter Elena—and humanity—endure,
 * even at the cost of erasing every living survivor inside the 8 branches and Last Haven.
 */
export const CHAPTER_NARRATIVES: Record<PlayableDimensionId, ChapterNarrative> = {
  impact: {
    worldId: 'impact',
    chapterNumber: 1,
    title: 'CHAPTER I: THE SHATTERED HARBOR',
    subtitle: 'Dimension 1 — IMPACT // The First Evidence',
    introBeats: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Drop confirmed, Kael. You’re standing in Old Harbor—forty minutes after Day Zero. Whatever cracked our sky hit this sector first.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'I’m ahead by the collapsed overpass with two civilian survivors. Careful, Kael—the Fracture relays down here aren’t failing randomly. Someone tuned them.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'DR. JULIAN VANE (ENCRYPTED BAND)',
        line: 'Still chasing broken glass, Kael? Your father sent you to patch a fracture he helped sign into existence. Look closely at the harbor beacon before you judge me.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'GROUND ZERO CRACKING OPEN — THE RIFT BEHEMOTH BREACHES OLD HARBOR!',
    victoryChoice: {
      id: 'impact',
      question: 'Inside the Behemoth’s core lies a Helix telemetry drive bearing Julian Vane’s personal seal. What do you do?',
      options: [
        { label: 'Turn the drive over to Last Haven’s defense council', path: 'human', consequence: 'Protects Haven’s perimeter and builds trust with survivors (+Human).' },
        { label: 'Keep Julian’s encrypted key with Dr. Lyra for analysis', path: 'fractured', consequence: 'Unlocks deeper insight into Julian’s dimensional architecture (+Fractured).' },
        { label: 'Absorb the living Fracture-Symbiote filament yourself', path: 'symbiote', consequence: 'Heightens your resonance with the hive signal (+Symbiote).' },
      ],
    },
  },

  whiteout: {
    worldId: 'whiteout',
    chapterNumber: 2,
    title: 'CHAPTER II: THE FROZEN SILENCE',
    subtitle: 'Dimension 2 — WHITEOUT // Divided Loyalties',
    introBeats: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Ambient temperature is -110°C. This outpost was Julian Vane’s Northern Helix Archive—where he first studied dimensional containment before Day Zero.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'Julian used to teach me orbital mechanics when I was twelve. If he caused Day Zero, why leave emergency thermal shelters stocked for survivors?',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'DR. TOMAS (FROZEN OUTPOST)',
        line: 'Stay back, Vanguard! Your Commander wants to shut down Vane’s cryo-vaults—those vaults are the only reason forty of us didn’t freeze to death last winter!',
        cameraHint: 'landmark_pan',
      },
    ],
    bossRevealLine: 'PERMAFROST SHATTERING — THE CRYO-LEVIATHAN WARDEN AWAKENS!',
    victoryChoice: {
      id: 'whiteout',
      question: 'Dr. Tomas begs you not to strip power from Julian’s cryo-shelters to fuel Last Haven’s gateway.',
      options: [
        { label: 'Leave emergency heat running for Tomas’s outpost', path: 'human', consequence: 'Saves the Whiteout survivors; earns Tomas’s allegiance (+Human).' },
        { label: 'Balance the grid with a Fracture stabilizer bypass', path: 'fractured', consequence: 'Preserves both grids at higher rift volatility (+Fractured).' },
        { label: 'Harvest the dormant frost-Symbiote samples from the vault', path: 'symbiote', consequence: 'Strengthens cold-adapted Symbiote evolution (+Symbiote).' },
      ],
    },
  },

  inferno: {
    worldId: 'inferno',
    chapterNumber: 3,
    title: 'CHAPTER III: ASHES OF TRUST',
    subtitle: 'Dimension 3 — INFERNO // The Hidden Signature',
    introBeats: [
      {
        speaker: 'CHIEF ENGINEER REYES',
        line: 'The caldera split right beneath our geothermal plant. Wait—you’re Elias Vance’s kid? Then you’d better see the authorization manifest I pulled from Sector 3.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Kael, ignore Reyes and lock the relays. The magma shelf won’t hold another ten minutes.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'No, Dad. Two names signed the Eightfold Partition order before Day Zero. Julian Vane’s... and yours. You’re going to tell me why.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'CALDERA RUPTURE — THE PYROCLAST TITAN RISES FROM THE SMELTER!',
    victoryChoice: {
      id: 'inferno',
      question: 'You have proof that Commander Vance co-signed Project Helix before trying to abort it. How do you handle the truth?',
      options: [
        { label: 'Forgive Elias privately—Last Haven cannot survive a mutiny', path: 'human', consequence: 'Keeps Last Haven united under fragile trust (+Human).' },
        { label: 'Share the full manifest openly with Lyra and Mara', path: 'fractured', consequence: 'Forces total honesty among the Vanguard crew (+Fractured).' },
        { label: 'Reject both Vance and Julian—forge your own path through power', path: 'symbiote', consequence: 'Deepens Kael’s solitary Symbiote resolve (+Symbiote).' },
      ],
    },
  },

  drowning: {
    worldId: 'drowning',
    chapterNumber: 4,
    title: 'CHAPTER IV: THE SUNKEN PROMISE',
    subtitle: 'Dimension 4 — DROWNING // Origin of the Fracture',
    introBeats: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Four hundred meters down—this flooded concourse used to be the Helix Foundation Campus. Before the Fracture, Julian and I worked side by side here.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'DR. JULIAN VANE (ARCHIVED RECORDING)',
        line: 'Log 09 — Elena’s vitals failed at 14:04. Earth’s climate cascade passes point-of-no-return in nine years anyway. If one timeline dies, I will fold eight until one survives.',
        cameraHint: 'villain_confront',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'He didn’t break reality out of madness... he lost his daughter in Chamber Zero and decided a dying Earth wasn’t worth saving as it was.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'ABYSSAL PRESSURE SPIKE — THE TRENCH KRAKEN EMERGES!',
    victoryChoice: {
      id: 'drowning',
      question: 'Inside the sunken vault sits Elena Vane’s intact neural echo crystal alongside three hundred evacuee pods.',
      options: [
        { label: 'Prioritize lifting the living evacuee pods to Last Haven', path: 'human', consequence: 'Rescues hundreds of survivors; Julian mourns the lost echo (+Human).' },
        { label: 'Preserve Elena’s memory archive to reach Julian’s humanity', path: 'fractured', consequence: 'Changes Julian’s dialogue in the Singularity confrontation (+Fractured).' },
        { label: 'Channel the abyssal Fracture lens into your own rig', path: 'symbiote', consequence: 'Amplifies oceanic bio-regeneration (+Symbiote).' },
      ],
    },
  },

  voidfall: {
    worldId: 'voidfall',
    chapterNumber: 5,
    title: 'CHAPTER V: THE UNRELIABLE MIRROR',
    subtitle: 'Dimension 5 — VOIDFALL // Memory & Illusion',
    introBeats: [
      {
        speaker: 'DR. JULIAN VANE (IN PERSON — ACROSS THE CHASM)',
        line: 'Look around, Kael. No cities, no oceans—only the bare scaffolding between worlds. Do you still remember why you survived Chamber Zero when everyone else turned to ash?',
        cameraHint: 'villain_confront',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'You pulled me out of the blast ring before the doors sealed. Why save me if you’re willing to erase Last Haven?',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'DR. JULIAN VANE',
        line: 'Because someone with a conscience had to walk all eight worlds and tell me whether any branch deserves to live. Prove me wrong, Kael.',
        cameraHint: 'orbit_high',
      },
    ],
    bossRevealLine: 'SPACE TEARING APART — THE NULL ARCHITECT SOVEREIGN MATERIALIZES!',
    victoryChoice: {
      id: 'voidfall',
      question: 'Voidfall reveals that Fracture energy is conscious—and answering your heartbeat. How do you respond?',
      options: [
        { label: 'Anchor your mind strictly to human memory and Last Haven', path: 'human', consequence: 'Shields your psyche against the Chorus (+Human).' },
        { label: 'Listen to the Fracture’s geometry to map Julian’s Singularity', path: 'fractured', consequence: 'Reveals a way to stabilize the worlds without erasing Haven (+Fractured).' },
        { label: 'Open your neural link fully to the awakening Symbiote voice', path: 'symbiote', consequence: 'Unlocks deep understanding of The Chorus (+Symbiote).' },
      ],
    },
  },

  extinction: {
    worldId: 'extinction',
    chapterNumber: 6,
    title: 'CHAPTER VI: THE LIVING WOUND',
    subtitle: 'Dimension 6 — EXTINCTION // What Survival Costs',
    introBeats: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Kael, watch your step—this whole valley grew over our old medical district in twelve months. And there are people living inside the spore canopy.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'ELDER NIRA (SYMBIOSIS COMMUNE)',
        line: 'Your Haven calls it a plague because you fight it with guns and fire. We learned to breathe with the Chorus. Take our serum—or burn us like every soldier before you.',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Wait—Mara’s visor seal just cracked in the north spore bank! Kael, she’s climbing into Stage 2 infection right now!',
        cameraHint: 'orbit_high',
      },
    ],
    bossRevealLine: 'CANOPY ERUPTION — THE HIVE MATRIARCH APEX HUNTS YOU!',
    victoryChoice: {
      id: 'extinction',
      question: 'You have one pure dose of universal stabilizer: use it to save Elder Nira’s commune or reserve it for Mara and Last Haven?',
      options: [
        { label: 'Share the cure formula freely between Haven and Nira’s commune', path: 'human', consequence: 'Forges an alliance between survivors and the commune (+Human).' },
        { label: 'Split the genome with Fracture harmonics to synthesize more', path: 'fractured', consequence: 'Stabilizes Mara temporarily while researching a permanent cure (+Fractured).' },
        { label: 'Embrace the Hive Matriarch’s bond to command the infection', path: 'symbiote', consequence: 'Grants Apex Symbiote authority over the Chorus (+Symbiote).' },
      ],
    },
  },

  warfront: {
    worldId: 'warfront',
    chapterNumber: 7,
    title: 'CHAPTER VII: THE PRICE OF CONVERGENCE',
    subtitle: 'Dimension 7 — WARFRONT // Betrayal & Sacrifice',
    introBeats: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Director Vane’s splinter faction seized the orbital artillery grid! Wait—Lyra just ran the alignment math on every relay you stabilized across six dimensions...',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, stop—every relay we locked didn’t seal the Fracture! It synchronized all eight branches into Julian’s Singularity focal point! He used us to finish his machine!',
        cameraHint: 'villain_confront',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Then we break his artillery line and hit Singularity before he throws the switch! My infection’s climbing into Stage 3, Kael—let me hold the refugee corridor while you push north.',
        cameraHint: 'hero_closeup',
      },
    ],
    bossRevealLine: 'HEAVY ARMOR BREACH — THE IRONCLAD SIEGE WALKER DROPS IN!',
    victoryChoice: {
      id: 'warfront',
      question: 'Mara held the manual gate lock so forty-two refugees escaped—giving her life before Stage 4 took her. What promise do you carry into Singularity?',
      options: [
        { label: 'Vow to save every living soul in Last Haven—no sacrifices for a "perfect" world', path: 'human', consequence: 'Steels Kael’s humanity for the final confrontation (+Human).' },
        { label: 'Vow to rewrite Julian’s machine so all eight worlds can heal together', path: 'fractured', consequence: 'Prepares the Architect Multiverse resolution (+Fractured).' },
        { label: 'Vow to break both Julian’s cold math and the old world’s weakness forever', path: 'symbiote', consequence: 'Awakens uncompromising Apex Convergence (+Symbiote).' },
      ],
    },
  },

  singularity: {
    worldId: 'singularity',
    chapterNumber: 8,
    title: 'CHAPTER VIII: THE ARCHITECT OF ZERO',
    subtitle: 'Dimension 8 — SINGULARITY // Final Confrontation',
    introBeats: [
      {
        speaker: 'DR. JULIAN VANE',
        line: 'You made it, Kael. I knew you would—even after Warfront. I am genuinely sorry about Mara. She was braver than any of the men who built Helix.',
        cameraHint: 'villain_confront',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'Don’t say her name like a line in an equation, Julian! You used us to align all eight worlds so you could erase millions of living people to rebuild one memory of Elena!',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'DR. JULIAN VANE',
        line: 'Look at the eight horizons behind me—fire, ice, flood, plague, war. Every single branch is already dying. I am offering humanity one whole Earth instead of eight slow graves. If you want to stop me, step forward and prove their lives outweigh eternity.',
        cameraHint: 'orbit_high',
      },
    ],
    preBossBeats: [
      {
        speaker: 'DR. JULIAN VANE',
        line: 'All three Convergence Locks disengaged. Then no more projections, Kael. Teacher and student—let’s see which future endures beyond zero.',
        cameraHint: 'villain_confront',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'Elena wouldn’t want a world paid for in Mara’s blood and Last Haven’s ashes, Julian. Put down the conduit—or I’ll take it from you.',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'I failed you both on Day Zero, Kael. Finish what I couldn’t—bring our people home!',
        cameraHint: 'boss_reveal',
      },
    ],
    bossRevealLine: 'DR. JULIAN VANE — ARCHITECT OF THE FRACTURE STEPS INTO THE ARENA!',
    victoryChoice: {
      id: 'singularity',
      question: 'Julian Vane falls to one knee beside the exposed First Fracture Core—and the Chorus stirs beneath. Decide the fate of all eight dimensions:',
      options: [
        { label: 'Restore Earth & Protect Last Haven (Dawn of the Unbroken)', path: 'human', consequence: 'Seals the Collapse and preserves every living survivor.' },
        { label: 'Stabilize All Eight Worlds into a Living Multiverse (Architect of Realm Zero)', path: 'fractured', consequence: 'Connects the eight realms safely under Haven’s stewardship.' },
        { label: 'Merge Humanity, Fracture & Symbiote into a New Evolution (Apex Convergence)', path: 'symbiote', consequence: 'Transcends the old extinction cycle forever.' },
      ],
    },
  },
};
