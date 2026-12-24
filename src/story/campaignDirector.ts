import type { CampaignStep, PlayableDimensionId, WorldId } from '../types.js';

export interface CommsMessage {
  speaker: string;
  line: string;
  accent?: string;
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
    missionTitle: 'Survive Ground Zero',
    storyContext:
      'Orbital debris shattered this district minutes after Day Zero. Uncover what tore the sky open and stabilize the local Fracture network.',
    arrivalBeaconName: 'HIGHWAY DISTRESS BEACON',
    arrivalTask: 'Reach and inspect the Highway Distress Beacon ahead',
    relaysTask: 'Stabilize all 3 Fracture Relays across the ruined district',
    bossTask: 'Defeat the Rift Behemoth emerging from Ground Zero',
    bossWeaknessHint:
      'Dodge its telegraphed ground slam, then shatter its posture with Heavy Attacks [Shift+LMB / L] or Gravity Shift [1].',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 2: Whiteout',
    nextDimensionAccent: '#7cd8ff',
    nextDimensionName: 'DIMENSION 2 — WHITEOUT',
    arrivalComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Touchdown confirmed, Kael. You’re standing in Sector 1—what used to be Old Harbor before the sky broke.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Picking up an automated distress beacon just up the cracked avenue. Stay sharp—something dark is moving in the rubble.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, that beacon’s clock froze at 15:07 UTC—an hour after Day Zero—yet its dimensional signature is pulling toward seven other dead Earths!',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Lock down all three Fracture Relays so we can trace where that rift leads. Use Heavy Attacks [L / Shift+LMB] to break heavy armor.',
      },
    ],
    relayComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 1 locked. I’m detecting microscopic biological filaments inside the Fracture wave—the Symbiote came through the same tear.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays stable! Wait—seismic spike right under the central crater. Something massive is waking up.',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'All three relays online! The Rift Behemoth just breached the crater rim—bring it down, Kael!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Behemoth’s core opened a stable Fracture Gateway at the north edge—readings show -110°C blizzard winds on the other side!',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Step through the activated Whiteout Gateway when ready—or return to Last Haven to upgrade your weapons first.',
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
      'A second branch of Earth flash-froze after the Fracture. Recover the buried cryo-archive and trace ZERO’s intercepted transmission.',
    arrivalBeaconName: 'FROZEN CRYO-ARCHIVE TERMINAL',
    arrivalTask: 'Inspect the Frozen Cryo-Archive Terminal in the outpost lane',
    relaysTask: 'Stabilize 3 Glacial Fracture Relays (stay warm near Thermal Pads)',
    bossTask: 'Defeat the Cryo-Leviathan Warden',
    bossWeaknessHint:
      'Jump or Phase Dash [5/F] over its expanding Ice Spike Ring; punish after heavy frost slams.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 3: Inferno',
    nextDimensionAccent: '#ff5a18',
    nextDimensionName: 'DIMENSION 3 — INFERNO',
    arrivalComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Gateway transit complete. Ambient temperature is -110°C—watch your Thermal Core gauge and recharge at orange heat pylons.',
      },
      {
        speaker: 'ZERO (INTERCEPTED)',
        line: 'You stepped out of the ashes straight into ice, KAEL-01. Every branch you visit will show you why humanity could not survive unpartitioned.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The cryo-archive confirms it: ZERO deliberately split our single afternoon into eight separate extinction timelines. Stabilize the three relays to force the next gate open!',
      },
    ],
    relayComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Relay 1 is thawing the comms fog. I found survivor tracks leading toward the eastern ridge—they didn’t freeze, they were hunted.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 2 locked! Even at absolute zero, Symbiote spores remain dormant and alive inside the glacial ice.',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Final relay online—brace yourself! The Cryo-Leviathan just tore out of the permafrost!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Thermal spike at the northern archway—the Gateway to Dimension 3: Inferno is open! The tectonic crust there is splitting wide.',
      },
    ],
  },

  inferno: {
    chapterNumber: 3,
    worldId: 'inferno',
    nextWorldId: 'drowning',
    dimensionLabel: 'CHAPTER III • DIMENSION 3: INFERNO',
    missionTitle: 'Through the Caldera',
    storyContext:
      'Tectonic collapse turned this industrial basin into molten slag. Reroute the caldera relays and learn how Last Haven survived the split.',
    arrivalBeaconName: 'REFINERY GEOTHERMAL MANIFOLD',
    arrivalTask: 'Access the Refinery Geothermal Manifold ahead',
    relaysTask: 'Stabilize 3 Caldera Relays while managing suit heat',
    bossTask: 'Defeat the Pyroclast Titan',
    bossWeaknessHint:
      'Keep moving during Magma Pillar eruptions; use Energy Shield [6] or Perfect Parry [X] for Counter-Strikes.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 4: Drowning',
    nextDimensionAccent: '#26c6ff',
    nextDimensionName: 'DIMENSION 4 — DROWNING',
    arrivalComms: [
      {
        speaker: 'ROOK',
        line: 'Welcome to the furnace, Kael! Your suit cooling will drop fast near open lava—hit cooling pads and break crates for scrap.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Wait—check the melted signage on that refinery gantry. That’s the exact same transit network as Sector 1.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Confirmed: Impact, Whiteout, Inferno—every dimension is our own Earth folded along a different catastrophe. Lock the three relays to expose the seam beneath!',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Relay 1 locked. Geothermal resonance is feeding directly back toward Last Haven’s central Fracture Core.',
      },
      {
        speaker: 'ROOK',
        line: 'Two down! Careful—Magma Hounds are leaving molten trails when they lunge.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'All relays stabilized—seismic alarm! The Pyroclast Titan is rising out of the central smelter pit!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Titan’s ash! The northern gateway just stabilized into a pressurized abyssal conduit—Dimension 4: Drowning is next.',
      },
    ],
  },

  drowning: {
    chapterNumber: 4,
    worldId: 'drowning',
    nextWorldId: 'voidfall',
    dimensionLabel: 'CHAPTER IV • DIMENSION 4: DROWNING',
    missionTitle: 'The Sunken Seam',
    storyContext:
      '400 meters beneath a flooded metropolis lies evidence of what Fracture energy truly is—and where the Symbiote came from.',
    arrivalBeaconName: 'SUNKEN METRO AIRLOCK CONSOLE',
    arrivalTask: 'Unlock the Sunken Metro Airlock Console ahead',
    relaysTask: 'Stabilize 3 Abyssal Relays (refill Oxygen at cyan Hydro-Vents)',
    bossTask: 'Defeat the Trench Kraken',
    bossWeaknessHint:
      'Counter its Abyssal Whirlpool pull with Phase Dash [5/F] and punish with Ranged Rail/Carbine shots.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 5: Voidfall',
    nextDimensionAccent: '#b64cff',
    nextDimensionName: 'DIMENSION 5 — VOIDFALL',
    arrivalComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Suit buoyancy engaged. Watch your Oxygen Reserve and touch any cyan Hydro-Vent to replenish air.',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'The water down here isn’t silent... it’s humming at the exact frequency of my Fracture gauntlet.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The hydro-sensors just broke the case wide open: Fracture energy isn’t radiation—it’s the living substrate of spacetime leaking upward from below!',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Relay 1 online. Pressure across Last Haven’s outer walls just eased by twelve percent.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Relay 2 locked—Wait. The abyssal organisms aren’t attacking blindly; they’re vibrating in harmonic unison.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'All three relays green! Sonar contact dead center—the Trench Kraken is surfacing!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Kraken’s fall tore open the boundary above the trench—a low-gravity Gateway to Dimension 5: Voidfall is active to the north!',
      },
    ],
  },

  voidfall: {
    chapterNumber: 5,
    worldId: 'voidfall',
    nextWorldId: 'extinction',
    dimensionLabel: 'CHAPTER V • DIMENSION 5: VOIDFALL',
    missionTitle: 'Where Physics Breaks',
    storyContext:
      'In the space between fractured worlds, gravity bends and the voices inside the Fracture finally speak clearly.',
    arrivalBeaconName: 'OBSERVATORY GRAVITY ANCHOR',
    arrivalTask: 'Stabilize the Observatory Gravity Anchor ahead',
    relaysTask: 'Stabilize 3 Rift Relays across the low-gravity ruins',
    bossTask: 'Defeat the Null Architect Sovereign',
    bossWeaknessHint:
      'Use elevated platforms and Time Echo [4/R] when gravity reverses; heavy aerial strikes deal bonus damage.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 6: Extinction',
    nextDimensionAccent: '#32f59b',
    nextDimensionName: 'DIMENSION 6 — EXTINCTION',
    arrivalComms: [
      {
        speaker: 'ZERO (INTERCEPTED)',
        line: 'Welcome to the seam between shards, Kael. Gravity here answers my architecture—yet something older is whispering through your veins.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Gravity is down to 55%. Use elevated platforms and Gravity Shift to stay ahead of Void Phantoms.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Wait—the Resonance Anchor recorded a voice embedded inside raw Fracture energy. The Symbiote isn’t an alien parasite... it’s Fracture energy that woke up!',
      },
    ],
    relayComms: [
      {
        speaker: 'VANGUARD KAEL',
        line: 'Relay 1 locked. I heard it again—thousands of voices speaking like one calm breath.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays down! Kael, your bio-telemetry just resonated back at the rift. Are you sure you’re okay?',
      },
      {
        speaker: 'ZERO (INTERCEPTED)',
        line: 'Three locks broken. Meet the Null Architect and witness how fragile your reality truly is.',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Voidfall gate just locked onto a massive biological signal—Dimension 6: Extinction. Mara is already scouting the perimeter ahead of you.',
      },
    ],
  },

  extinction: {
    chapterNumber: 6,
    worldId: 'extinction',
    nextWorldId: 'warfront',
    dimensionLabel: 'CHAPTER VI • DIMENSION 6: EXTINCTION',
    missionTitle: 'The Living Hive',
    storyContext:
      'An overgrown bio-research world consumed by the Symbiote hive. Uncover THE CHORUS—and rescue Mara before infection consumes the sector.',
    arrivalBeaconName: 'OVERGROWN BIO-CONTAINMENT POD',
    arrivalTask: 'Scan the Overgrown Bio-Containment Pod ahead',
    relaysTask: 'Stabilize 3 Bio-Zone Relays and suppress spore saturation',
    bossTask: 'Defeat the Hive Matriarch Apex',
    bossWeaknessHint:
      'Clear spawned brood quickly with Energy Pulse [3] or Corrupt Bloom; keep Cure Serum [C] or Purifier Pads ready.',
    gatewayTask: 'Enter the activated Fracture Gateway to Dimension 7: Warfront',
    nextDimensionAccent: '#e8c454',
    nextDimensionName: 'DIMENSION 7 — WARFRONT',
    arrivalComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'I’m ahead in the north canopy, Kael! Spore density is brutal—use Purifier Pads or Cure Serums [C] before Stage 3 takes hold.',
      },
      {
        speaker: 'THE CHORUS',
        line: 'We do not destroy, First Vessel. Reality bled into lonely shards. We fold every severed mind home.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Helix lab logs here explain everything—the Symbiote calls itself THE CHORUS. It believes assimilating all eight worlds will heal the Fracture!',
      },
    ],
    relayComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'Relay 1 locked—ghh! A spore pod blew right beside my visor seal! I’m fine, keep pushing!',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Mara, you’re spiking into Stage 2 infection! Kael, finish the last relay so we can pull her out!',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'All relays stable—the Hive Matriarch is charging straight at your position!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'MARA OKAFOR',
        line: 'I patched my seal, Kael—the north gateway just opened onto Dimension 7: Warfront. Someone over there is hijacking the gateways with heavy artillery!',
      },
    ],
  },

  warfront: {
    chapterNumber: 7,
    worldId: 'warfront',
    nextWorldId: 'singularity',
    dimensionLabel: 'CHAPTER VII • DIMENSION 7: WARFRONT',
    missionTitle: 'The Syndicate Siege',
    storyContext:
      'A rival human faction weaponized the Fracture gateways. Break their Ironclad Siege Walker and discover who has been pulling the strings.',
    arrivalBeaconName: 'CAPTURED SYNDICATE COMMS RELAY',
    arrivalTask: 'Intercept the Captured Syndicate Comms Relay ahead',
    relaysTask: 'Stabilize 3 Battlefield Relays under artillery fire',
    bossTask: 'Destroy the Ironclad Siege Walker',
    bossWeaknessHint:
      'War Mechs resist light frontal attacks—flank behind them or shatter their armor with Heavy Attacks [Shift+LMB / L]!',
    gatewayTask: 'Enter the activated Singularity Gateway to Dimension 8',
    nextDimensionAccent: '#ff3b7d',
    nextDimensionName: 'DIMENSION 8 — SINGULARITY',
    arrivalComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Syndicate automated armor and artillery are blanketing the square! Use concrete barriers for cover and watch for shell telegraphs.',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'My infection is climbing toward Stage 3, Kael, but I’m holding the evacuation funnel for forty-two bunker refugees. Break their line!',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Kael, the Syndicate wasn’t building a weapon—they were trying to blow open Dimension 8 to kill ZERO before THE CHORUS breaks quarantine!',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Relay 1 captured! Syndicate artillery fire is scattering—keep pressing!',
      },
      {
        speaker: 'MARA OKAFOR',
        line: 'Two relays down! Refugees are half-way through the shelter corridor—just buy me two more minutes!',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'All relays online! Heavy armor drop—Ironclad Siege Walker entering the plaza!',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Mara held the manual lock until the last refugee cleared... she’s gone, Kael. The Singularity Gateway is open ahead. End this for her.',
      },
    ],
  },

  singularity: {
    chapterNumber: 8,
    worldId: 'singularity',
    nextWorldId: null,
    dimensionLabel: 'CHAPTER VIII • DIMENSION 8: SINGULARITY',
    missionTitle: 'The Source of the Fracture',
    storyContext:
      'At the heart of all eight worlds stands OMEGA-ZERO—and the sealed truth of THE CHORUS behind it. Decide the fate of reality.',
    arrivalBeaconName: 'OMEGA-ZERO PROTOCOL TERMINAL',
    arrivalTask: 'Interface with the Omega-Zero Protocol Terminal ahead',
    relaysTask: 'Overload all 3 Singularity Firewall Nodes',
    bossTask: 'Confront OMEGA-ZERO CORE and THE CHORUS',
    bossWeaknessHint:
      'Jump over rotating laser sweeps, parry heavy strikes for Counter-Ripostes, and unleash Fracture Surge [8/T]!',
    gatewayTask: 'Confront the final truth of the Singularity',
    nextDimensionAccent: '#32f59b',
    nextDimensionName: 'THE LAST HAVEN (EPILOGUE)',
    arrivalComms: [
      {
        speaker: 'ZERO (OMEGA-ZERO CORE)',
        line: 'Seven worlds behind you, KAEL-01. Now stand at the origin of Day Zero and learn why I split your Earth in the first place.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'All eight timelines converge right beneath your boots. Access the protocol terminal—we need the full truth.',
      },
    ],
    beaconDiscoveryComms: [
      {
        speaker: 'ZERO (OMEGA-ZERO CORE)',
        line: 'I did not cause the Fracture to destroy you. When Project Helix awoke THE CHORUS, I partitioned Earth into eight containment chambers to starve it. Overload my firewalls, and you face what I held back.',
      },
    ],
    relayComms: [
      {
        speaker: 'COMMANDER VANCE',
        line: 'Firewall Node A down. Whatever ZERO trapped in there, we face it on our own terms—not as prisoners.',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'Node B overloaded! Kael, the Chorus signal is deafening—hold your mind steady!',
      },
      {
        speaker: 'ZERO (OMEGA-ZERO CORE)',
        line: 'All firewalls breached. Very well, Vanguard. Prove that humanity can endure without my cage.',
      },
    ],
    gatewayReadyComms: [
      {
        speaker: 'DR. LYRA CHEN',
        line: 'It’s done... reality is stabilizing across every horizon. Welcome home, Kael.',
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
  districtLabel?: string
): MissionBriefing {
  if (world === 'haven') {
    const nextIdx = Math.min(CAMPAIGN_SEQUENCE.length - 1, Math.max(0, campaignChapter - 1));
    const nextPlan = CHAPTER_PLANS[CAMPAIGN_SEQUENCE[nextIdx]];
    if (phase === 'prologue_training') {
      return {
        chapterLabel: `PROLOGUE // ${districtLabel ?? 'LAST HAVEN'}`,
        missionTitle: 'Awakening at Last Haven',
        storyContext: 'Calibrate your Fracture rig with the crew before deploying to Dimension 1.',
        activeTask: 'Complete field calibration or head North to the Multiverse Hub',
      };
    }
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
          : `Speak with crew, forge upgrades, or enter North Gatehouse → ${nextPlan.nextDimensionName ? nextPlan.worldId.toUpperCase() : 'SINGULARITY'}`,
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
        'Each gateway bridges directly into one of the eight fractured timelines of Earth.',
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
      hint: 'Follow the amber signal beacon straight ahead and press [E] to inspect.',
    };
  }

  if (phase === 'impact_relays') {
    return {
      chapterLabel: plan.dimensionLabel,
      missionTitle: plan.missionTitle,
      storyContext: plan.storyContext,
      activeTask: `▸ ${plan.relaysTask} (${relaysStabilized}/${relaysTotal})`,
      hint: 'Break wooden/metal crates for health & scrap; Heavy Attacks [Shift+LMB / L] shatter enemy guard.',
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
