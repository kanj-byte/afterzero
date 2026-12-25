import type { CampaignStep, PlayableDimensionId, WorldId } from '../types.js';
import { getActiveStepForQuest, getQuestsForWorld } from './openWorldCampaign.js';

export interface CommsMessage {
  speaker: string;
  line: string;
  accent?: string;
}

export interface FieldNpcStoryDef {
  id: string;
  name: string;
  roleTitle: string;
  isHologram?: boolean;
  isVillain?: boolean;
  jacketColor: number;
  armorColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  hairStyle: 'short_swept' | 'bob' | 'buzz' | 'braid_bun';
  posOffset: [number, number]; // [x, z] in world space
  lines: Array<{ speaker: string; text: string }>;
}

export interface DimensionChapterPlan {
  chapterNumber: number;
  worldId: PlayableDimensionId;
  nextWorldId: PlayableDimensionId | null;
  dimensionLabel: string;
  missionTitle: string;
  storyContext: string;
  arrivalBeaconName: string;
  arrivalTask: string;
  relaysTask: string;
  bossTask: string;
  bossWeaknessHint: string;
  gatewayTask: string;
  nextDimensionAccent: string;
  nextDimensionName: string;
  fieldNpc: FieldNpcStoryDef;
  arrivalComms: CommsMessage[];
  beaconDiscoveryComms: CommsMessage[];
  relayComms: [CommsMessage, CommsMessage, CommsMessage];
  gatewayReadyComms: CommsMessage[];
}

export const CAMPAIGN_SEQUENCE: PlayableDimensionId[] = [
  'impact',
  'whiteout',
  'inferno',
  'drowning',
  'voidfall',
  'extinction',
  'warfront',
  'singularity',
];

export function getChapterIndexForWorld(worldId: WorldId): number {
  const idx = CAMPAIGN_SEQUENCE.indexOf(worldId as PlayableDimensionId);
  return idx >= 0 ? idx + 1 : 0;
}

export function getNextDimension(worldId: PlayableDimensionId): PlayableDimensionId | null {
  const idx = CAMPAIGN_SEQUENCE.indexOf(worldId);
  if (idx < 0 || idx >= CAMPAIGN_SEQUENCE.length - 1) return null;
  return CAMPAIGN_SEQUENCE[idx + 1];
}

export const CHAPTER_PLANS: Record<PlayableDimensionId, DimensionChapterPlan> = {
  impact: {
    chapterNumber: 1,
    worldId: 'impact',
    nextWorldId: 'whiteout',
    dimensionLabel: 'CHAPTER I • DIMENSION 1: IMPACT',
    missionTitle: 'The Shattered Harbor',
    storyContext:
      'Orbital debris struck Old Harbor minutes after Day Zero. Meet Mara’s scouting team, inspect the beacon, and uncover why the Fracture relays were tuned by human hands.',
    arrivalBeaconName: 'HELIX DISTRESS BEACON',
    arrivalTask: 'Speak with Mara [E] or inspect the Helix Distress Beacon ahead',
    relaysTask: 'Stabilize all 3 Fracture Relays across Old Harbor',
    bossTask: 'Defeat the Rift Behemoth emerging from Ground Zero',
    bossWeaknessHint:
      'Dodge its telegraphed ground slam, then shatter its posture with Heavy Attacks [Shift+LMB / L] or Gravity Shift [1].',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 2: Whiteout',
    nextDimensionAccent: '#7cd8ff',
    nextDimensionName: 'DIMENSION 2 — WHITEOUT',
    fieldNpc: {
      id: 'impact_mara',
      name: 'MARA OKAFOR',
      roleTitle: 'VANGUARD RECON SCOUT',
      jacketColor: 0x5c4f3d,
      armorColor: 0x363a3e,
      pantsColor: 0x26282a,
      skinColor: 0x734a34,
      hairColor: 0x151110,
      hairStyle: 'braid_bun',
      posOffset: [-5.2, 37.5],
      lines: [
        {
          speaker: 'MARA OKAFOR',
          text: 'Glad you made the drop in one piece, Kael. Got two harbor civilians sheltered behind the overpass—they saw the sky crack in concentric rings, not a random meteor strike.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'Concentric rings? And that voice on our encrypted channel—that was Dr. Julian Vane. Everyone thought he died in Chamber Zero.',
        },
        {
          speaker: 'MARA OKAFOR',
          text: 'Check that Helix Distress Beacon straight ahead. If Vane is alive and steering these rifts, we need proof before your dad sends another squad blind.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Touchdown confirmed, Kael. Mara’s to your left near the ruined avenue—link up with her and inspect the Helix Distress Beacon ahead.',
      },
      {
        speaker: 'DR. JULIAN VANE (ENCRYPTED)',
        line: 'You always walked straight into the smoke, Kael. Check the beacon’s timestamp before you assume this catastrophe was an accident.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, that beacon carries Julian Vane’s personal frequency cipher—it’s pulling gravitational resonance toward seven other broken Earths!',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Lock down all three Fracture Relays so we can trace where Julian’s signal goes. Use Heavy Attacks [L / Shift+LMB] to break heavy armor.',
      },
    ],
    relayComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 1 stabilized. Wait—there are living microscopic Symbiote filaments riding the Fracture wave itself.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays down! Kael, seismic spike directly under the crater—something huge is climbing out!',
      },
      {
        speaker: 'DR. JULIAN VANE (ENCRYPTED)',
        line: 'Three relays aligned. Let us see if Vance taught you how to survive what wakes when a timeline bleeds.',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Behemoth’s core opened Julian’s northern Fracture Gateway—ambient telemetry reads -110°C. It leads straight to his old Arctic Archive in Dimension 2: Whiteout.',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Step through the activated Whiteout Gateway when ready, Kael—or visit Last Haven to upgrade your gear.',
      },
    ],
  },

  whiteout: {
    chapterNumber: 2,
    worldId: 'whiteout',
    nextWorldId: 'inferno',
    dimensionLabel: 'CHAPTER II • DIMENSION 2: WHITEOUT',
    missionTitle: 'The Frozen Silence',
    storyContext:
      'In Julian Vane’s frozen northern archive, desperate survivors defend his cryo-shelters while distrusting Last Haven. Uncover the first chapter of Julian’s history.',
    arrivalBeaconName: 'JULIAN’S CRYO-ARCHIVE TERMINAL',
    arrivalTask: 'Confront Julian’s Hologram [E] or inspect the Cryo-Archive Terminal',
    relaysTask: 'Stabilize 3 Glacial Relays (recharge heat at orange Thermal Pads)',
    bossTask: 'Defeat the Cryo-Leviathan Warden',
    bossWeaknessHint:
      'Jump or Phase Dash [5/F] over its expanding Ice Spike Ring; punish after heavy frost slams.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 3: Inferno',
    nextDimensionAccent: '#ff5a18',
    nextDimensionName: 'DIMENSION 3 — INFERNO',
    fieldNpc: {
      id: 'whiteout_julian_holo',
      name: 'DR. JULIAN VANE (HOLOGRAM)',
      roleTitle: 'ARCHITECT 01 // PRE-RECORDED ECHO',
      isHologram: true,
      isVillain: true,
      jacketColor: 0x1e2630,
      armorColor: 0x3b4856,
      pantsColor: 0x181c22,
      skinColor: 0xc29e88,
      hairColor: 0x626870,
      hairStyle: 'short_swept',
      posOffset: [5.5, 36.5],
      lines: [
        {
          speaker: 'DR. JULIAN VANE (HOLOGRAM)',
          text: 'If you’re standing in my Arctic vault, Kael, then you survived Old Harbor. Good. I knew you had more spine than the committee that buried Project Helix.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'This is a recording—no, it’s tracking my movement. Julian, people are freezing to death out here because of what you did!',
        },
        {
          speaker: 'DR. JULIAN VANE (HOLOGRAM)',
          text: 'Ask Dr. Tomas in the shelter why forty families are still breathing. I didn’t create the cold, Kael—I bought them time until the Eightfold Convergence completes.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Ambient temp is -110°C. Watch your Thermal Core gauge and warm up at orange heat pylons—and look to your right, there’s a live Helix holographic projection!',
      },
      {
        speaker: 'DR. TOMAS (OUTPOST RADIO)',
        line: 'Vanguard soldier—if you came to shut down Vane’s cryo-reactors for Last Haven, you’re no better than the storm.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Julian’s cryo-archive proves Day Zero wasn’t a meltdown—he intentionally partitioned Earth’s dying afternoon into eight simultaneous survival branches!',
      },
    ],
    relayComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Relay 1 is clearing the storm static. Tomas wasn’t lying—Julian really did stock medical crates here before he vanished.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 2 locked! Even at absolute zero, Symbiote spores are hibernating inside the glacier—waiting for warmth.',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Final relay online—permafrost is cracking right beneath the plaza! Cryo-Leviathan incoming!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Thermal surge at the north arch—the Gateway to Dimension 3: Inferno just opened. Julian’s signal is drawing power directly from the caldera below.',
      },
    ],
  },

  inferno: {
    chapterNumber: 3,
    worldId: 'inferno',
    nextWorldId: 'drowning',
    dimensionLabel: 'CHAPTER III • DIMENSION 3: INFERNO',
    missionTitle: 'Ashes of Trust',
    storyContext:
      'Volcanic collapse turned Sector 3 into molten slag. Engineer Reyes holds an authorization manifest that shatters Kael’s faith in Commander Vance.',
    arrivalBeaconName: 'REFINERY AUTHORIZATION MANIFOLD',
    arrivalTask: 'Speak with Engineer Reyes [E] or access the Refinery Manifold ahead',
    relaysTask: 'Stabilize 3 Caldera Relays while managing suit heat',
    bossTask: 'Defeat the Pyroclast Titan',
    bossWeaknessHint:
      'Keep moving during Magma Pillar eruptions; use Energy Shield [6] or Perfect Parry [X] for Counter-Strikes.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 4: Drowning',
    nextDimensionAccent: '#26c6ff',
    nextDimensionName: 'DIMENSION 4 — DROWNING',
    fieldNpc: {
      id: 'inferno_reyes',
      name: 'CHIEF ENGINEER REYES',
      roleTitle: 'CALDERA REFINERY SURVIVOR',
      jacketColor: 0x523929,
      armorColor: 0x3b3530,
      pantsColor: 0x262220,
      skinColor: 0xa47456,
      hairColor: 0x1c1816,
      hairStyle: 'buzz',
      posOffset: [-5.5, 36.5],
      lines: [
        {
          speaker: 'CHIEF ENGINEER REYES',
          text: 'You wear the Vance crest, kid? Good—take a look at this fireproof Helix launch authorization before you risk your neck for Last Haven’s brass.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'Project Helix Eightfold Partition... co-signed by Dr. Julian Vane and Commander Elias Vance?! Dad told us he fought to stop the launch!',
        },
        {
          speaker: 'CHIEF ENGINEER REYES',
          text: 'He backed out three minutes before ignition—when he realized his own son was standing inside Chamber Zero. Ask him yourself once you stabilize this smelter.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'ROOK',
        line: 'Watch your boots, Kael—the basalt crust is paper thin! Stay off the molten veins and talk to Engineer Reyes by the entry gantry.',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Focus on the relays, Kael. Don’t let refinery rumors distract you from the mission.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'KAEL VANCE',
        line: 'It’s not a rumor, Dad—I’m looking straight at your biometric seal on the Eightfold Partition order. Why did you lie to everyone in Last Haven?',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: '...Because if they knew I helped Julian build the knife that cut Earth apart, nobody would follow me long enough to survive it. Forgive me, son—just survive the caldera first.',
      },
    ],
    relayComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Kael, I heard that whole channel. Take a breath—we deal with Vance back at Haven. Right now Relay 1 is locked.',
      },
      {
        speaker: 'ROOK',
        line: 'Two down! Magma Hounds are leaving molten slag behind their lunges—keep moving!',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'All relays stable—seismic spike! Pyroclast Titan emerging straight from the core pit!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Titan’s down! North gateway stabilized into an abyssal pressurized conduit—Dimension 4: Drowning. Lyra says that’s where Project Helix truly began.',
      },
    ],
  },

  drowning: {
    chapterNumber: 4,
    worldId: 'drowning',
    nextWorldId: 'voidfall',
    dimensionLabel: 'CHAPTER IV • DIMENSION 4: DROWNING',
    missionTitle: 'The Sunken Promise',
    storyContext:
      '400 meters beneath a submerged metropolis lies the original Helix Foundation Campus—and Julian Vane’s personal reason for breaking reality.',
    arrivalBeaconName: 'SUNKEN HELIX ARCHIVE CONSOLE',
    arrivalTask: 'Inspect Elena’s Memory Echo [E] or unlock the Sunken Archive Console',
    relaysTask: 'Stabilize 3 Abyssal Relays (refill Oxygen at cyan Hydro-Vents)',
    bossTask: 'Defeat the Trench Kraken',
    bossWeaknessHint:
      'Counter its Abyssal Whirlpool pull with Phase Dash [5/F] and punish with Ranged Rail/Carbine shots.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 5: Voidfall',
    nextDimensionAccent: '#b64cff',
    nextDimensionName: 'DIMENSION 5 — VOIDFALL',
    fieldNpc: {
      id: 'drowning_elena_echo',
      name: 'HELIX ARCHIVE HOLOGRAM (DAY ZERO)',
      roleTitle: 'RECOVERED MEMORY // 14:04 UTC',
      isHologram: true,
      jacketColor: 0x3b5868,
      armorColor: 0x2a3c48,
      pantsColor: 0x202a32,
      skinColor: 0xd0a890,
      hairColor: 0x2e231c,
      hairStyle: 'bob',
      posOffset: [5.4, 36.2],
      lines: [
        {
          speaker: 'ELENA VANE (DAY ZERO ECHO)',
          text: 'Dad, the containment door is jammed—don’t open it, the pressure wave will kill you too! Just let Kael get out!',
        },
        {
          speaker: 'DR. JULIAN VANE (DAY ZERO ECHO)',
          text: 'No, sweetheart—I pulled Kael clear, and I am NOT letting this timeline end with you in the dark. If time won’t bend, I’ll break it into eight pieces until I can stitch you back.',
        },
        {
          speaker: 'DR. LYRA CHEN',
          text: 'My god... Kael, Julian didn’t lose his mind. He lost his child—and convinced himself that folding eight dying Earths into one new dawn was the only mercy left.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Suit buoyancy engaged. Refill Oxygen at cyan Hydro-Vents—and check that shimmering archive hologram on the sunken concourse.',
      },
      {
        speaker: 'KAEL VANCE',
        line: 'Sunlight caustics are still reaching down here through four hundred meters of water... this used to be the Helix courtyard.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The campus sonar just revealed the deepest layer: Fracture energy isn’t radiation—it’s the living substrate of spacetime leaking upward from below!',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Relay 1 online. Kael... when you’re ready to talk about Day Zero, I won’t hide behind rank anymore.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 2 locked—the abyssal creatures aren’t hunting randomly; they’re vibrating in one unified pulse.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'All three relays green! Massive sonar contact dead center—Trench Kraken surfacing!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Kraken’s fall tore open a zero-gravity breach to the north—Dimension 5: Voidfall. And Kael... Julian’s live bio-signature is waiting inside.',
      },
    ],
  },

  voidfall: {
    chapterNumber: 5,
    worldId: 'voidfall',
    nextWorldId: 'extinction',
    dimensionLabel: 'CHAPTER V • DIMENSION 5: VOIDFALL',
    missionTitle: 'The Unreliable Mirror',
    storyContext:
      'In the space between fractured worlds, physics unravels and Dr. Julian Vane finally confronts Kael face-to-face—challenging everything Kael believes.',
    arrivalBeaconName: 'OBSERVATORY GRAVITY ANCHOR',
    arrivalTask: 'Speak with Dr. Julian Vane [E] or stabilize the Gravity Anchor ahead',
    relaysTask: 'Stabilize 3 Rift Relays across the low-gravity ruins',
    bossTask: 'Defeat the Null Architect Sovereign',
    bossWeaknessHint:
      'Use elevated platforms and Time Echo [4/R] when gravity reverses; heavy aerial strikes deal bonus damage.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 6: Extinction',
    nextDimensionAccent: '#32f59b',
    nextDimensionName: 'DIMENSION 6 — EXTINCTION',
    fieldNpc: {
      id: 'voidfall_julian',
      name: 'DR. JULIAN VANE',
      roleTitle: 'ARCHITECT OF THE FRACTURE',
      isVillain: true,
      jacketColor: 0x1c2028,
      armorColor: 0x353c48,
      pantsColor: 0x14161c,
      skinColor: 0xc29e88,
      hairColor: 0x626870,
      hairStyle: 'short_swept',
      posOffset: [-4.8, 36.0],
      lines: [
        {
          speaker: 'DR. JULIAN VANE',
          text: 'Put the rifle down, Kael. If I wanted you dead, I wouldn’t have dragged you across Chamber Zero a year ago. Look at your own Fracture gauntlet—you feel it too.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'You saved my life so I’d watch you erase Last Haven? There are real people living there, Julian—not failed simulations!',
        },
        {
          speaker: 'DR. JULIAN VANE',
          text: 'Every branch is already hemorrhaging into the void, Kael. You call it mercy to let eight boats sink slowly; I call it mercy to forge one hull that survives the storm. Walk Extinction next—and tell me if humanity can win without me.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'DR. JULIAN VANE',
        line: 'No more static between us, Kael. Step over to the ledge and talk to me like the student I raised.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, his dimensional anchor is bending local gravity to 55%—stay sharp, don’t let him inside your head!',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Gravity Anchor recorded an ancient voice embedded inside raw Fracture energy—the Symbiote isn’t an alien plague, it’s Fracture energy that woke up!',
      },
    ],
    relayComms: [
      {
        speaker: 'KAEL VANCE',
        line: 'Relay 1 locked. I heard it again—thousands of voices speaking like one calm breath.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays down! Kael, your suit telemetry just echoed the Fracture frequency back—are you okay?',
      },
      {
        speaker: 'DR. JULIAN VANE',
        line: 'Three locks aligned. Prove your conviction against the Null Architect, Kael.',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'North gateway locked onto a massive biological bloom—Dimension 6: Extinction. Mara already went ahead to scout a survivor settlement there.',
      },
    ],
  },

  extinction: {
    chapterNumber: 6,
    worldId: 'extinction',
    nextWorldId: 'warfront',
    dimensionLabel: 'CHAPTER VI • DIMENSION 6: EXTINCTION',
    missionTitle: 'The Living Wound',
    storyContext:
      'An overgrown world adapted to the Symbiote hive. Confront a painful moral choice with Elder Nira’s commune as Mara falls into Stage 2 infection.',
    arrivalBeaconName: 'OVERGROWN BIO-CONTAINMENT POD',
    arrivalTask: 'Speak with Elder Nira [E] or scan the Bio-Containment Pod ahead',
    relaysTask: 'Stabilize 3 Bio-Zone Relays and suppress spore saturation',
    bossTask: 'Defeat the Hive Matriarch Apex',
    bossWeaknessHint:
      'Clear spawned brood quickly with Energy Pulse [3] or Corrupt Bloom; keep Cure Serum [C] or Purifier Pads ready.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 7: Warfront',
    nextDimensionAccent: '#e8c454',
    nextDimensionName: 'DIMENSION 7 — WARFRONT',
    fieldNpc: {
      id: 'extinction_nira',
      name: 'ELDER NIRA',
      roleTitle: 'SYMBIOSIS COMMUNE LEADER',
      jacketColor: 0x324b3a,
      armorColor: 0x2a3b30,
      pantsColor: 0x202b22,
      skinColor: 0x8e6448,
      hairColor: 0x5c5b58,
      hairStyle: 'braid_bun',
      posOffset: [5.4, 36.2],
      lines: [
        {
          speaker: 'ELDER NIRA',
          text: 'Your scout Mara risked her own seal to pull our children out of a spore vent ten minutes ago. She is a good soul—better than the cold warlords in Warfront.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'She’s infected because of that vent, Nira. How do your people live inside this bloom without losing yourselves to The Chorus?',
        },
        {
          speaker: 'ELDER NIRA',
          text: 'By refusing fear. The Chorus only consumes minds that break in panic. Stabilize the valley’s relays—and remember that not every strange life deserves extermination.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'I’m up on the north ridge, Kael! Spore density is brutal—use Purifier Pads or Cure Serums [C], and speak with Elder Nira by the entry clearing.',
      },
      {
        speaker: 'THE CHORUS',
        line: 'We do not destroy, First Vessel. Reality bled into lonely shards. We fold every severed mind home.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Helix lab logs confirm it: the Symbiote calls itself THE CHORUS—and Julian built the Eightfold Partition partly to keep it starved and quarantined!',
      },
    ],
    relayComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Relay 1 locked—ghh! My visor cracked pulling Nira’s kids clear! Don’t stop, keep pushing!',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Mara, you’re spiking into Stage 2 infection! Kael, lock the final relay so we can extract her!',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'All relays stable—Hive Matriarch Apex charging straight through the canopy!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'I taped my seal, Kael—I’m not sitting this out. The north gate just opened into Dimension 7: Warfront, and artillery fire is tearing the evac corridor apart!',
      },
    ],
  },

  warfront: {
    chapterNumber: 7,
    worldId: 'warfront',
    nextWorldId: 'singularity',
    dimensionLabel: 'CHAPTER VII • DIMENSION 7: WARFRONT',
    missionTitle: 'The Price of Convergence',
    storyContext:
      'Alliances clash, Julian Vane’s true plan is exposed—every relay you stabilized aligned the eight dimensions for his Convergence—and Mara makes her final stand.',
    arrivalBeaconName: 'SYNDICATE CONVERGENCE RELAY',
    arrivalTask: 'Speak with Mara at her post [E] or intercept the Syndicate Relay',
    relaysTask: 'Stabilize 3 Battlefield Relays under artillery fire',
    bossTask: 'Destroy the Ironclad Siege Walker',
    bossWeaknessHint:
      'War Mechs resist light frontal attacks—flank behind them or shatter their armor with Heavy Attacks [Shift+LMB / L]!',
    gatewayTask: 'Enter the activated Singularity Gateway to Dimension 8',
    nextDimensionAccent: '#ff3b7d',
    nextDimensionName: 'DIMENSION 8 — SINGULARITY',
    fieldNpc: {
      id: 'warfront_mara',
      name: 'MARA OKAFOR (FINAL STAND)',
      roleTitle: 'VANGUARD SCOUT // STAGE 3 INFECTION',
      jacketColor: 0x5c4f3d,
      armorColor: 0x45222c,
      pantsColor: 0x26282a,
      skinColor: 0x734a34,
      hairColor: 0x151110,
      hairStyle: 'braid_bun',
      posOffset: [-5.2, 36.8],
      lines: [
        {
          speaker: 'MARA OKAFOR',
          text: 'Hey—eyes up, hero. Don’t look at the crimson veins on my neck. Forty-two bunker refugees are moving through this funnel, and I’m still standing.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'Mara, you’re at Stage 3! Let me take the manual lock and get you back to Last Haven’s medical bay!',
        },
        {
          speaker: 'MARA OKAFOR',
          text: 'Only you can reach Julian inside Singularity, Kael. Promise me you won’t let him erase everyone we bled for. Two taps. Now go break that Siege Walker!',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, we were played—every relay we stabilized synchronized all eight dimensions into Julian’s Singularity Convergence Engine!',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Then we crash his engine from the inside! Talk to me by the bunker wall, Kael—artillery’s zeroing in!',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Syndicate stole Julian’s schematics trying to destroy Singularity—even if it collapsed all eight worlds instantly. We have to stop Julian ourselves!',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Relay 1 captured! Syndicate artillery fire is scattering—hold steady, Mara!',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays down! Thirty refugees clear—twelve left in the tunnel—just hold a little longer!',
      },
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'All relays online! Ironclad Siege Walker dropping into the square—bring it down!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'All forty-two refugees cleared... Mara locked the gate from the inside so the blast wouldn’t follow them. The Singularity Gateway is open ahead. End this for her, son.',
      },
    ],
  },

  singularity: {
    chapterNumber: 8,
    worldId: 'singularity',
    nextWorldId: null,
    dimensionLabel: 'CHAPTER VIII • DIMENSION 8: SINGULARITY',
    missionTitle: 'The Architect of Zero',
    storyContext:
      'At the heart of all eight dimensions stands Dr. Julian Vane beside the Convergence Core. Confront your mentor’s philosophy and decide reality’s future.',
    arrivalBeaconName: 'CONVERGENCE CORE CONSOLE',
    arrivalTask: 'Speak with Dr. Julian Vane [E] or interface with the Core Console',
    relaysTask: 'Disengage all 3 Singularity Convergence Locks',
    bossTask: 'Confront Dr. Julian Vane — Architect of the Fracture',
    bossWeaknessHint:
      'Julian anticipates reckless rushes: Perfect Parry [X] his Fracture blade lunges for Counter-Ripostes, and jump over arena shockwaves!',
    gatewayTask: 'Decide the fate of all eight dimensions',
    nextDimensionAccent: '#32f59b',
    nextDimensionName: 'THE LAST HAVEN (EPILOGUE)',
    fieldNpc: {
      id: 'singularity_julian',
      name: 'DR. JULIAN VANE',
      roleTitle: 'ARCHITECT OF THE FRACTURE',
      isVillain: true,
      jacketColor: 0x1c2028,
      armorColor: 0x353c48,
      pantsColor: 0x14161c,
      skinColor: 0xc29e88,
      hairColor: 0x626870,
      hairStyle: 'short_swept',
      posOffset: [0, 34.5],
      lines: [
        {
          speaker: 'DR. JULIAN VANE',
          text: 'You walked through fire, ice, flood, and grief—and still stood up. I never doubted you, Kael. Not even when Elias lost his nerve.',
        },
        {
          speaker: 'KAEL VANCE',
          text: 'Mara died holding a door open for forty-two strangers because she believed broken people are still worth saving. You don’t get to erase them to undo your own loss, Julian.',
        },
        {
          speaker: 'DR. JULIAN VANE',
          text: 'Then disengage the three Convergence Locks and face me in the ring, Kael. Show me a future strong enough to survive without my sacrifice.',
        },
      ],
    },
    arrivalComms: [
      {
        speaker: 'DR. JULIAN VANE',
        line: 'Welcome to the origin of Day Zero, Kael. Walk forward—let us speak before we break what remains of our history.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'All eight dimensions are hanging by a thread above this dais. Whatever happens next, Last Haven is with you.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. JULIAN VANE',
        line: 'Every lock you disengage slows the Convergence—and weakens the cage holding The Chorus back. Are you certain you can bear both weights, Kael?',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER ELIAS VANCE',
        line: 'Convergence Lock 1 disengaged. I’m sorry I left this weight on your shoulders, Kael. I’m proud of the man you became.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Lock 2 down! The eight skies are stabilizing—one more lock and Julian’s machine goes manual!',
      },
      {
        speaker: 'DR. JULIAN VANE',
        line: 'All three locks broken. Step into the center, Kael. No more words—let conviction decide.',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Fracture is calm across every horizon... Welcome home, Kael.',
      },
    ],
  },
};

export interface MissionBriefing {
  chapterLabel: string;
  missionTitle: string;
  storyContext: string;
  activeTask: string;
  hint?: string;
}

export function getMissionBriefing(
  world: WorldId,
  phase: string,
  relaysStabilized: number,
  relaysTotal: number,
  campaignChapter: number,
  districtLabel?: string,
  completedQuests: string[] = [],
  questStepProgress: Record<string, number> = {}
): MissionBriefing {
  if (world === 'haven') {
    if (phase === 'prologue_training') {
      return {
        chapterLabel: `PROLOGUE: THE FIRST FRACTURE // ${districtLabel ?? 'LAST HAVEN'}`,
        missionTitle: 'Routine Core Inspection',
        storyContext:
          'An ordinary evening at Last Haven—until telemetry spikes inside the central Fracture Core.',
        activeTask: '▸ Walk forward to the Fracture Core Console and press [E] to inspect',
        hint: 'Use [WASD] to move, Mouse to look around, and [Shift] to sprint.',
      };
    }
    if (phase === 'prologue_breach') {
      return {
        chapterLabel: `PROLOGUE: THE FIRST FRACTURE // BREACH ALERT`,
        missionTitle: 'Repel the First Breach',
        storyContext:
          'Dimensional rifts just tore open across the plaza—hostile creatures are pouring through!',
        activeTask: '▸ Defeat the Breach Stalkers threatening Last Haven',
        hint: 'Use [LMB / J] Light Attack, [Shift+LMB / L] Heavy Guard-Break, [V] Dodge, and [3] Energy Pulse.',
      };
    }
    if (phase === 'prologue_evidence') {
      return {
        chapterLabel: `PROLOGUE: THE FIRST FRACTURE // THE DISCOVERY`,
        missionTitle: 'The Impossible Signal',
        storyContext:
          'The breach left behind an encrypted Helix transponder—proving the Fracture is NOT natural.',
        activeTask: '▸ Approach the Grand North Gatehouse and press [E] to deploy to Dimension 1: Impact',
        hint: 'Follow the north compass marker to enter Chapter I: Dimension 1 — Impact.',
      };
    }
    const nextIdx = Math.min(CAMPAIGN_SEQUENCE.length - 1, Math.max(0, campaignChapter - 1));
    const nextPlan = CHAPTER_PLANS[CAMPAIGN_SEQUENCE[nextIdx]];
    return {
      chapterLabel: `THE LAST HAVEN // ${districtLabel ?? 'SANCTUARY'}`,
      missionTitle: campaignChapter >= 9 ? 'Sanctuary Restored' : `Prepare for ${nextPlan.dimensionLabel}`,
      storyContext:
        campaignChapter >= 9
          ? 'The eight dimensions are stabilized. Explore Last Haven, upgrade gear, or join Squad Ops.'
          : nextPlan.storyContext,
      activeTask:
        campaignChapter >= 9
          ? 'Speak with survivors, forge gear, or visit the Multiverse Hub'
          : `Speak with crew, forge upgrades, or enter North Gatehouse → ${nextPlan.worldId.toUpperCase()}`,
    };
  }

  if (world === 'multiverse_hub') {
    const nextIdx = Math.min(CAMPAIGN_SEQUENCE.length - 1, Math.max(0, campaignChapter - 1));
    const activeTarget = CHAPTER_PLANS[CAMPAIGN_SEQUENCE[nextIdx]];
    return {
      chapterLabel: 'THE MULTIVERSE HUB // DIMENSIONAL NEXUS',
      missionTitle:
        campaignChapter >= 9
          ? 'Eight Worlds Connected'
          : `Next Story Chapter: ${activeTarget.missionTitle}`,
      storyContext:
        'Each gateway bridges directly into one of the eight fractured branches created by Dr. Julian Vane.',
      activeTask:
        campaignChapter >= 9
          ? 'Approach any World Gateway to inspect & transit, or return South to Last Haven'
          : `Approach the ${activeTarget.worldId.toUpperCase()} Gateway (Chapter ${activeTarget.chapterNumber}) and press [E] to transit`,
    };
  }

  if (world === 'realm_zero') {
    return {
      chapterLabel: 'REALM ZERO // ARCHITECT SANDBOX',
      missionTitle: phase === 'creator_play' ? 'Playtesting Custom World' : 'Constructing Custom World',
      storyContext: 'Shape Fracture architecture and share playable worlds with friends.',
      activeTask: phase === 'creator_play' ? 'Clear spawned threats & custom relays' : 'Place structures [LMB/B] and hit PLAY TEST',
    };
  }

  const plan = CHAPTER_PLANS[world as PlayableDimensionId];
  if (!plan) {
    return {
      chapterLabel: world.toUpperCase(),
      missionTitle: 'Fracture Expedition',
      storyContext: 'Explore and stabilize the dimensional rift.',
      activeTask: 'Stabilize Fracture Relays',
    };
  }

  if (phase === 'chapter_arrival') {
    return {
      chapterLabel: plan.dimensionLabel,
      missionTitle: plan.missionTitle,
      storyContext: plan.storyContext,
      activeTask: `▸ ${plan.arrivalTask}`,
      hint: `Talk to ${plan.fieldNpc.name} nearby or inspect the amber signal beacon [E].`,
    };
  }

  if (phase === 'chapter_explore') {
    // Story-driven chapter (relay loop removed): advance the dimension's main-arc questline(s),
    // complete at least one faction/exploration quest, then confront the Chapter Apex at Ground Zero.
    const dimId = world as PlayableDimensionId;
    const worldQuests = getQuestsForWorld(dimId);
    const mainQuests = worldQuests.filter((q) => q.category === 'main_arc');
    const activeMain = mainQuests.find((q) => !completedQuests.includes(q.id)) ?? null;
    const sideQuests = worldQuests.filter((q) => q.category !== 'main_arc');
    const sideDoneCount = sideQuests.filter((q) => completedQuests.includes(q.id)).length;
    const mainsDone = mainQuests.length - mainQuests.filter((q) => !completedQuests.includes(q.id)).length;

    if (activeMain) {
      const stepIdx = questStepProgress[activeMain.id] ?? 0;
      const step = getActiveStepForQuest(activeMain, completedQuests, questStepProgress);
      return {
        chapterLabel: `${plan.dimensionLabel}${districtLabel ? ' // ' + districtLabel.toUpperCase() : ''}`,
        missionTitle: `${activeMain.title} (Act ${stepIdx + 1}/${activeMain.steps.length})`,
        storyContext: activeMain.summary,
        activeTask: `▸ ${step?.title ?? activeMain.summary}`,
        hint: `${step?.hint ?? 'Press [M] for Tactical Map & Fast Travel, or [F/Double-Space] for Fracture Flight!'}`,
      };
    }

    if (sideDoneCount < 1 && sideQuests.length > 0) {
      const nextSide = sideQuests.find((q) => !completedQuests.includes(q.id)) ?? sideQuests[0];
      const step = getActiveStepForQuest(nextSide, completedQuests, questStepProgress);
      return {
        chapterLabel: `${plan.dimensionLabel}${districtLabel ? ' // ' + districtLabel.toUpperCase() : ''}`,
        missionTitle: `Regional Conflict: ${nextSide.title}`,
        storyContext: `Main storyline complete (${mainsDone}/${mainQuests.length}). Complete at least 1 Faction Storyline or Exploration Mystery in this dimension to trigger the climax!`,
        activeTask: `▸ ${step?.title ?? nextSide.summary}`,
        hint: `${step?.hint ?? 'Open Map [M] to inspect local settlements & underground vaults.'}`,
      };
    }

    return {
      chapterLabel: `${plan.dimensionLabel}${districtLabel ? ' // ' + districtLabel.toUpperCase() : ''}`,
      missionTitle: plan.missionTitle,
      storyContext: 'Story objectives complete — the convergence signature is rising at the central basin!',
      activeTask: '▸ Approach Ground Zero to confront the Chapter Apex',
      hint: 'Press [Y] or double-tap [Space] for powered Fracture Thruster Flight!',
    };
  }

  if (phase === 'impact_boss' || phase === 'chorus_boss') {
    return {
      chapterLabel: plan.dimensionLabel,
      missionTitle: phase === 'chorus_boss' ? 'FINAL CONFRONTATION: THE CHORUS' : plan.missionTitle,
      storyContext: plan.storyContext,
      activeTask: `▸ ${plan.bossTask}`,
      hint: plan.bossWeaknessHint,
    };
  }

  if (phase === 'chapter_gateway' || phase === 'world_collapse') {
    return {
      chapterLabel: plan.dimensionLabel,
      missionTitle: 'Dimensional Gateway Active',
      storyContext: `Chapter ${plan.chapterNumber} complete! A stable Fracture Gateway now links directly to the next dimension.`,
      activeTask: `▸ ${plan.gatewayTask}`,
      hint: 'Follow the north compass beacon to the glowing Gateway and press [E] to advance.',
    };
  }

  return {
    chapterLabel: plan.dimensionLabel,
    missionTitle: plan.missionTitle,
    storyContext: plan.storyContext,
    activeTask: 'Chapter Stabilized',
  };
}

export function getNextCampaignStep(current: CampaignStep): CampaignStep {
  if (current === 'arrival') return 'relays';
  if (current === 'relays') return 'boss';
  if (current === 'boss') return 'gateway';
  return 'complete';
}
