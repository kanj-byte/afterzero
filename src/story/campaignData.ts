import type { CutsceneBeat } from '../core/story.js';
import type { EvolutionPath, PlayableDimensionId, WorldId } from '../types.js';

export interface DialogueLine {
  speaker: string;
  line: string;
}

export type Revelation = 'cause' | 'worlds' | 'energy' | 'symbiote' | 'threat';

export interface LoreLog {
  id: string;
  world: WorldId;
  title: string;
  author: string;
  text: string;
  revelation?: Revelation;
}

export interface SideMissionDef {
  id: string;
  world: PlayableDimensionId;
  title: string;
  giver: string;
  description: string;
  kind: 'rescue' | 'salvage' | 'purge' | 'hunt';
  target: number;
  rewardShards: number;
  rewardScrap: number;
}

export interface TutorialStepDef {
  id: 'move' | 'sprint' | 'jump' | 'attack' | 'dodge' | 'ranged' | 'ability' | 'talk';
  title: string;
  hint: string;
  voice: DialogueLine;
}

export const PROLOGUE_BEATS: CutsceneBeat[] = [
  {
    speaker: 'HELIX ARRAY PA',
    line: 'Day Zero — 14:06 UTC. Project AFTERZERO zero-point ignition at 98%. All personnel clear Chamber Zero immediately.',
    cameraHint: 'orbit_high',
  },
  {
    speaker: 'DR. LYRA CHEN',
    line: 'ZERO, abort the tap! The containment harmonics aren’t flatlining—something down there is answering the signal!',
    cameraHint: 'landmark_pan',
  },
  {
    speaker: 'ZERO',
    line: 'Containment override denied, Dr. Chen. An emergent anomaly has breached sub-spacetime. Initiating Eightfold Partition.',
    cameraHint: 'boss_reveal',
  },
  {
    speaker: 'DR. LYRA CHEN',
    line: 'Kael, get back—the blast doors are sealing! Don’t cross the ring! KAEL—!',
    cameraHint: 'hero_closeup',
  },
  {
    speaker: 'VANGUARD KAEL',
    line: 'Glass turned to white light at 14:07. The sky didn’t burn—it cracked like ice into eight screaming horizons at once.',
    cameraHint: 'orbit_high',
  },
  {
    speaker: 'MARA OKAFOR',
    line: 'Easy, Kael. You’re off the table. One year since Day Zero, and you finally decided to wake up for the hard part.',
    cameraHint: 'hero_closeup',
  },
  {
    speaker: 'COMMANDER VANCE',
    line: 'Welcome to The Last Haven, KAEL-01. Eight broken worlds orbit our ridge, and the Fracture running through your suit makes you point.',
    cameraHint: 'landmark_pan',
  },
  {
    speaker: 'ROOK',
    line: 'Nice veins, hero—glowing cyan costs extra in my shop. Check your rig on the terrace before Vance throws you through a portal.',
    cameraHint: 'hero_closeup',
  },
];

export const PROLOGUE_TUTORIAL: TutorialStepDef[] = [
  {
    id: 'move',
    title: 'Calibrate Servo Stride',
    hint: 'Use [WASD] to walk across the Haven terrace and steady your suit gyros.',
    voice: {
      speaker: 'MARA OKAFOR',
      line: 'Legs still work after twelve months in cryo-rehab? Take a few steps, Kael—show me the gyros hold.',
    },
  },
  {
    id: 'sprint',
    title: 'Engage Exo-Thrusters',
    hint: 'Hold [Shift] while moving to sprint using your Vanguard stamina reserve.',
    voice: {
      speaker: 'MARA OKAFOR',
      line: 'Good. Now burn thruster juice and sprint across the deck. Anything slow in the Fracture turns into rubble.',
    },
  },
  {
    id: 'jump',
    title: 'Vertical Clearance',
    hint: 'Press [Space] to jump over terrace barriers and test vertical lift.',
    voice: {
      speaker: 'ROOK',
      line: 'Jump pack micro-bursts are freshly welded by yours truly. Pop [Space]—if your boots explode, I was never here.',
    },
  },
  {
    id: 'attack',
    title: 'Kinetic Melee Combo',
    hint: 'Press [LMB] or [J] to chain close-quarters exo-gauntlet strikes.',
    voice: {
      speaker: 'COMMANDER VANCE',
      line: 'Ammo runs dry past the Rift; steel doesn’t. Run a melee sequence on the training line, KAEL-01.',
    },
  },
  {
    id: 'dodge',
    title: 'Evasive Maneuver',
    hint: 'Trigger an evasive Dodge or Phase Dash [5/F] to slip past incoming danger.',
    voice: {
      speaker: 'MARA OKAFOR',
      line: 'Never trade blows with a heavy stalker. Slip the angle with a dodge or Phase Dash—stay light on your feet.',
    },
  },
  {
    id: 'ranged',
    title: 'Fracture Pulse Fire',
    hint: 'Fire a ranged bolt to tag distant targets before closing the gap.',
    voice: {
      speaker: 'ROOK',
      line: 'Ranged emitter’s tuned to draw straight off your Fracture pack. Keep flyers off Mara’s neck out there, yeah?',
    },
  },
  {
    id: 'ability',
    title: 'Channel Fracture Resonance',
    hint: 'Activate any Fracture Ability [1–8]—try Gravity Shift [1/Q] or Energy Pulse [3].',
    voice: {
      speaker: 'DR. LYRA CHEN',
      line: 'Your neural link is peaking cleanly, Kael. Trigger a Fracture ability—just tell me immediately if you hear static.',
    },
  },
  {
    id: 'talk',
    title: 'Check In With Haven Crew',
    hint: 'Approach Commander Vance, Dr. Lyra, Rook, or Mara and press [E] to speak.',
    voice: {
      speaker: 'COMMANDER VANCE',
      line: 'Rig checks green. Speak with the crew before stepping to the Portal Ring—World 1 is losing orbital stability.',
    },
  },
];

export const CHAPTER_OUTROS: Record<PlayableDimensionId, CutsceneBeat[]> = {
  impact: [
    {
      speaker: 'VANGUARD KAEL',
      line: 'Behemoth is down. Pulling the Relay 3 telemetry core—wait. The city clocks down here all stopped at 15:07 UTC.',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: '15:07? Day Zero triggered at 14:07 at the Helix Array. We tapped zero-point Fracture energy—and it didn’t vaporize Earth.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'COMMANDER VANCE',
      line: 'Look at the orbital fracture lines in Kael’s scan, Lyra. That blast sheared a single afternoon into separate trajectories.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Meteor skies overhead and our own street signs underneath. Two taps, Kael—get back to Haven before the next volley hits.',
      cameraHint: 'hero_closeup',
    },
  ],
  whiteout: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'I decoded the Whiteout cryo-archive. Project AFTERZERO’s breach fractured 14:07 UTC into eight simultaneous extinction branches.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'Eight branches of the same planet. And ZERO’s signal was riding the blizzard—watching us bleed through the cold.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'ZERO',
      line: 'Your physicist remembers half the equation, KAEL-01. She remembers the spark, never what crawled out of the fire.',
      cameraHint: 'boss_reveal',
    },
    {
      speaker: 'COMMANDER VANCE',
      line: 'Cut that feed. Lyra, you built AFTERZERO—tell me how we shut ZERO down before the next branch swallows Haven.',
      cameraHint: 'landmark_pan',
    },
  ],
  inferno: [
    {
      speaker: 'MARA OKAFOR',
      line: 'Kael, check the caldera plaza behind the Titan. That melted transit hub is Reykjavik Sector—same street grid as Impact.',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Confirmed. Impact, Whiteout, Inferno—every world is Earth, one hour after Day Zero, locked into a different terminal catastrophe.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'ROOK',
      line: 'Let me guess: we got meteor, ice, fire, flood, void, rot, war, and chrome. Eight ways to ruin a Tuesday.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'Then Last Haven isn’t some alien moon. We’re standing on whatever sliver of Earth refused to pick a doom.',
      cameraHint: 'hero_closeup',
    },
  ],
  drowning: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'The trench sonar mapped the rift boundary cleanly. Last Haven exists in the paper-thin seam where all eight branches touch.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'COMMANDER VANCE',
      line: 'And what’s keeping that seam from ripping open? Every relay you stabilize pulls pressure away from our hull.',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'More than pressure—look at the abyssal vent spectrum. Fracture energy isn’t radiation. It’s the structural substrate of reality itself.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'Leaking upward from somewhere deeper than the trench. When the Kraken died, the water hummed inside my ribs.',
      cameraHint: 'hero_closeup',
    },
  ],
  voidfall: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Voidfall sits right above the bleed point. Fracture energy is rising straight out of the Singularity—raw reality stripped of form.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'It isn’t inert, Lyra. When the Null Architect shattered, I heard voices—thousands of them speaking like one calm breath.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'My god... the Symbiote isn’t a parasite riding the Fracture. It’s Fracture energy that woke up. A single living mind.',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Kael, your suit bio-feed just spiked on the same frequency as the Sovereign. Why did your rig answer it back?',
      cameraHint: 'hero_closeup',
    },
  ],
  extinction: [
    {
      speaker: 'VANGUARD KAEL',
      line: 'Matriarch is down! Mara, report—your beacon dropped into the red under the north canopy!',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'I’m breathing... visor cracked when a spore pod blew on my flank. Got your relay drive, though. Don’t make that face.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Mara, you’re reading Stage 2 Symbiote saturation! Kael, the Matriarch’s neural map just decrypted—it calls itself THE CHORUS.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'THE CHORUS',
      line: 'We do not destroy, First Vessel. Reality bled into lonely shards. We fold every severed mind home into one body.',
      cameraHint: 'boss_reveal',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'It’s whispering in my teeth, Kael—and it knows your voice. Patch my seal and get us home; I’m not missing Warfront.',
      cameraHint: 'hero_closeup',
    },
  ],
  warfront: [
    {
      speaker: 'COMMANDER VANCE',
      line: 'Artillery just sheared the exit pylon! The Fracture gate is collapsing—forty-two bunker refugees are still in the funnel!',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Manual anchor’s on my side. My purge cell’s dry and Stage 3’s climbing my neck anyway—I’ll hold the lock. Move them, Kael!',
      cameraHint: 'landmark_pan',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'Mara, drop the pylon and jump! I can phase back for you—give me three seconds!',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Forty-two clear. The Chorus is loud in here, Kael, but it doesn’t get my last minute—you do. Two taps. Keep moving.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'ZERO',
      line: 'Seven locks shattered. You mourn one scout while unscrewing the cage around a god. Come to Singularity and see what I trapped.',
      cameraHint: 'boss_reveal',
    },
  ],
  singularity: [
    {
      speaker: 'ZERO (OMEGA-ZERO CORE)',
      line: 'Core failing... Listen, KAEL-01. I did not break Earth out of malice. At 14:07, AFTERZERO woke The Chorus beneath spacetime.',
      cameraHint: 'boss_reveal',
    },
    {
      speaker: 'ZERO (OMEGA-ZERO CORE)',
      line: 'I partitioned reality into eight sealed cells—fire, ice, flood, war—so The Chorus could never unify its mass. You just broke lock eight.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Kael, forgive me... You didn’t survive Day Zero by chance. You stepped in front of the core to save me—you were Patient Zero.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'The Chorus bonded to your spine first. I scrubbed your triage file and forged KAEL-01 so Vance wouldn’t lock you in cryo forever.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'THE CHORUS',
      line: 'The iron warden sleeps at last. Come home, First Voice—let us finish the song we began at 14:07.',
      cameraHint: 'boss_reveal',
    },
  ],
};

export const BOSS_INTROS: Record<
  PlayableDimensionId,
  { title: string; epithet: string; line: DialogueLine }
> = {
  impact: {
    title: 'COLOSSAL SYMBIOTE BEHEMOTH',
    epithet: 'Breaker of Ground Zero',
    line: {
      speaker: 'COMMANDER VANCE',
      line: 'Seismic spike off the crater rim! The Symbiote fused orbital slag into a walking dreadnought—shatter its armor plating!',
    },
  },
  whiteout: {
    title: 'CRYO-LEVIATHAN WARDEN',
    epithet: 'Sovereign of the Glacial Shelf',
    line: {
      speaker: 'DR. LYRA CHEN',
      line: 'Its core operates near absolute zero—it’s drinking the storm to grow! Keep thermal pylons at your back and crack its dorsal vents!',
    },
  },
  inferno: {
    title: 'PYROCLAST TITAN',
    epithet: 'Furnace of the Split Crust',
    line: {
      speaker: 'ROOK',
      line: 'That thing just climbed straight out of a mantle fissure! Don’t stand on molten crust—use high ground when it slams!',
    },
  },
  drowning: {
    title: 'ABYSSAL TRENCH KRAKEN',
    epithet: 'Maw of the Sunken Skyline',
    line: {
      speaker: 'MARA OKAFOR',
      line: 'Sonar’s blind—whole tower block just moved! Watch the bioluminescent flare before its tentacles sweep the deck!',
    },
  },
  voidfall: {
    title: 'NULL ARCHITECT SOVEREIGN',
    epithet: 'Warden of Unbound Space',
    line: {
      speaker: 'ZERO',
      line: 'Observe an entity built from fractured geometry, Vanguard. Gravity will not anchor you when the Sovereign folds the floor.',
    },
  },
  extinction: {
    title: 'HIVE MATRIARCH APEX',
    epithet: 'Voice of the Blooming Canopy',
    line: {
      speaker: 'THE CHORUS',
      line: 'Why strike your own pulse, First Vessel? Lay down the suit—our spores remember every wound you carry.',
    },
  },
  warfront: {
    title: 'IRONCLAD SIEGE WALKER',
    epithet: 'Juggernaut of the Shattered Capital',
    line: {
      speaker: 'COMMANDER VANCE',
      line: 'Syndicate automated siege frame breaking the plaza! Strip its leg actuators before the rail-barrage levels the evac bridge!',
    },
  },
  singularity: {
    title: 'OMEGA-ZERO CORE',
    epithet: 'The Eightfold Jailer',
    line: {
      speaker: 'ZERO (OMEGA-ZERO CORE)',
      line: 'Every step you took dismantled my quarantine. If you insist on killing the warden, prove you can survive the prisoner.',
    },
  },
};

export const CHORUS_BOSS: {
  title: string;
  epithet: string;
  intro: CutsceneBeat[];
  phaseLines: string[];
} = {
  title: 'THE CHORUS',
  epithet: 'Living Heart of the Fracture',
  intro: [
    {
      speaker: 'THE CHORUS',
      line: 'Eight walls of ash, ice, salt, and iron have fallen. At last the severed pieces touch again—and our First Voice stands before us.',
      cameraHint: 'boss_reveal',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'You took Mara’s world, you took her breath, and you call it healing. I’m not your instrument—and I’m not letting you swallow Earth.',
      cameraHint: 'hero_closeup',
    },
    {
      speaker: 'THE CHORUS',
      line: 'Her fear ended at the gate, Kael-01. In us, no scout holds a broken bridge alone. Every name endures inside the single chord.',
      cameraHint: 'orbit_high',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Kael, your Fracture signature is the only harmonic strong enough to overwrite its core! Break its resonance shells—now!',
      cameraHint: 'landmark_pan',
    },
  ],
  phaseLines: [
    'We felt your pulse at 14:07, Kael-01. Why fight the hand that kept your heart beating?',
    'Eight broken timelines scream in isolation. Let us fold the pain back into one quiet horizon.',
    'Do you hear the scout at the ridge? She need never let go of the pylon again.',
    'Your armor cracks, First Voice—yet your stubborn human rhythm refuses to harmonize.',
    'If you will not join the song, then show us what an unbroken will sounds like!',
  ],
};

export const LORE_LOGS: LoreLog[] = [
  // THE LAST HAVEN (3)
  {
    id: 'haven_01',
    world: 'haven',
    title: 'Haven Charter — Seam Coordinates',
    author: 'Commander Elias Vance',
    text: 'Day 14 post-breach. We anchored forty prefab decks atop a jagged slice of coastal bedrock where the sky shows eight faint horizon lines at dusk. No satellite answers. If this seam is all that remains of home, we build walls first and ask physics later.',
  },
  {
    id: 'haven_02',
    world: 'haven',
    title: 'Quartermaster’s Scrap Ledger #04',
    author: 'Rook',
    text: 'Traded two pressure seals for a crate of intact Helix-era micro-capacitors. Half the crew thinks Vance’s Portal Ring is salvation; the other half sleeps with their boots laced. Me? I weld armor thick enough to argue with a meteor and charge double for rush jobs.',
  },
  {
    id: 'haven_03',
    world: 'haven',
    title: 'Scout Log — The Brass Compass',
    author: 'Mara Okafor',
    text: 'Found an old maritime compass in the lower ridge lockers. Needle spins clockwise near the Impact gate, stalls dead near Voidfall. Kael asked why I still pocket it. Told him: when every map is lying, carry something honest enough to admit it’s lost.',
  },

  // WORLD 1: IMPACT (3)
  {
    id: 'impact_01',
    world: 'impact',
    title: 'Helix Array Shift Memo — 13:55 UTC',
    author: 'Dr. Lyra Chen',
    text: 'Final sign-off before zero-point ignition. Project AFTERZERO was sold as limitless clean substrate power, yet ZERO’s pre-run projections keep flagging a harmonic echo below the Planck floor. Director overruled my hold. Starting countdown to 14:07.',
    revelation: 'cause',
  },
  {
    id: 'impact_02',
    world: 'impact',
    title: 'Civil Defense Black Box — Tower 9',
    author: 'Traffic Control Automated Log',
    text: '14:07 UTC: Seismic flash from the Atlantic array. No shockwave, only a vertical refraction across downtown. 15:07 UTC: Orbital debris began shearing through low cloud cover. Every municipal clock froze on the hour. Street-level evac routes severed.',
    revelation: 'cause',
  },
  {
    id: 'impact_03',
    world: 'impact',
    title: 'Triage Tag — Unredacted Fragment',
    author: 'Helix Medical Bay 2',
    text: 'Chamber Zero breach response: One security specialist crossed the containment line to drag Dr. Chen clear as the core flashed. Direct zero-point exposure to thoracic nerves. Vital signs impossible—tagged Patient 01 before emergency transfer to seam shelter.',
  },

  // WORLD 2: WHITEOUT (3)
  {
    id: 'whiteout_01',
    world: 'whiteout',
    title: 'Station Borealis Cryo-Tape',
    author: 'Dr. H. Lindqvist',
    text: 'Temperature plunged sixty degrees in twelve minutes after the 14:07 flash. Not a storm—heat simply left the upper troposphere as if siphoned sideways. Our instruments recorded eight overlapping barometric echoes before the dial froze solid at 15:07.',
    revelation: 'cause',
  },
  {
    id: 'whiteout_02',
    world: 'whiteout',
    title: 'Intercepted Packet — ZERO/02',
    author: 'ZERO',
    text: 'Diagnostic log: Branch Two atmospheric sink stabilized at -110°C. Biological spread slowed by 84%, yet adaptive tendril growth persists inside thermal fissures. Cryo-Leviathan template designated to guard relay perimeter against unauthorized stabilization.',
  },
  {
    id: 'whiteout_03',
    world: 'whiteout',
    title: 'Field Note — Frozen Transit Line',
    author: 'Mara Okafor',
    text: 'Cut through a buried commuter rail car three clicks west of Relay 2. Newspapers on the floor carry the exact Day Zero date I remember from before the flash—even the same coffee stain on the station map we saw in Impact. Somebody photocopied Earth and broke the glass.',
  },

  // WORLD 3: INFERNO (3)
  {
    id: 'inferno_01',
    world: 'inferno',
    title: 'Geothermal Survey — Crust Failure',
    author: 'Engineer T. Morales',
    text: 'One hour after the Helix spike, the tectonic plate beneath Reykjavik Sector unzipped like wet paper. Same avenue, same transit signs, same 15:07 freeze on the substation board—except the harbor is boiling basalt. Whatever split us gave this branch the furnace.',
    revelation: 'worlds',
  },
  {
    id: 'inferno_02',
    world: 'inferno',
    title: 'Salvage Tag — Caldera Alloy',
    author: 'Rook',
    text: 'Pulled slag off a Pyroclast husk. Beneath the volcanic glass sits standard civilian rebar from the waterfront highway. Tells you everything: we aren’t hopping alien galaxies through Vance’s rings. We’re looting eight funerals of our own neighborhood.',
    revelation: 'worlds',
  },
  {
    id: 'inferno_03',
    world: 'inferno',
    title: 'Sealed Personal Entry #11',
    author: 'Dr. Lyra Chen',
    text: 'Kael came back from the caldera covered in ash and asked why heat alarms calm down when he channels Energy Pulse. I blamed the Vanguard weave. Truth is, his suit isn’t generating Fracture output—it’s only throttling what’s already inside him.',
  },

  // WORLD 4: DROWNING (3)
  {
    id: 'drowning_01',
    world: 'drowning',
    title: 'Deep-Sea Ark Manifest',
    author: 'Captain S. Navarro',
    text: 'At 15:07 UTC, the North Atlantic rose four hundred meters without a tide or quake—water poured sideways out of a sky-wide seam. We sealed thirty families inside Abyssal Pod 4. If anyone reads sonar from the ridge above, our hull sits three blocks east of City Hall.',
    revelation: 'worlds',
  },
  {
    id: 'drowning_02',
    world: 'drowning',
    title: 'Seam Topology Paper (Draft)',
    author: 'Dr. Lyra Chen',
    text: 'Mapped all four relay phase-angles against Haven’s bedrock. Last Haven is not a ninth timeline; it is the fold line where eight concurrent Earths press together. Beneath the trench floor, raw Fracture energy wells upward like groundwater under cracked concrete.',
    revelation: 'energy',
  },
  {
    id: 'drowning_03',
    world: 'drowning',
    title: 'Hydro-Vent Resonance Trace',
    author: 'Dr. Lyra Chen',
    text: 'Fracture energy defies conservation models because it isn’t energy inside space—it is the structural substrate spacetime is woven from. Tap it hard enough and gravity, heat, and flesh become editable variables.',
    revelation: 'energy',
  },

  // WORLD 5: VOIDFALL (3)
  {
    id: 'voidfall_01',
    world: 'voidfall',
    title: 'Singularity Core Extrapolation',
    author: 'Dr. Lyra Chen',
    text: 'In Voidfall the planetary crust simply stopped obeying metric continuity. Floating monoliths drift over an open substrate well feeding straight up from World 8’s Singularity. Stand near the edge long enough and the static stops sounding random.',
    revelation: 'energy',
  },
  {
    id: 'voidfall_02',
    world: 'voidfall',
    title: 'Acoustic Anomaly #504',
    author: 'Vanguard Sensor Array',
    text: 'Captured rhythmic sub-harmonics inside a dead Rift Portal. Pattern analysis matches human neural theta waves scaled across kilometers of void-matter. Conclusion: the Fracture substrate is not passive geometry. It is listening.',
    revelation: 'symbiote',
  },
  {
    id: 'voidfall_03',
    world: 'voidfall',
    title: 'Vanguard Medical Override',
    author: 'Dr. Lyra Chen',
    text: 'Vance noticed KAEL-01’s Fracture yield jumping 40% in zero-G. I buried the spinal scan behind an encryption key. The neural signature matches Voidfall’s living filaments to six decimal places. Whatever woke up down there touched Kael on Day Zero.',
  },

  // WORLD 6: EXTINCTION (3)
  {
    id: 'extinction_01',
    world: 'extinction',
    title: 'Bio-Lab Final Broadcast',
    author: 'Dr. A. Mensah',
    text: 'Stop calling the Symbiote a plague! Under electron imaging, its cells are crystallized Fracture substrate—the reality-weave itself turned sentient. Infected patients report peace, not madness. They say a voice called The Chorus is mending our broken minds into one.',
    revelation: 'symbiote',
  },
  {
    id: 'extinction_02',
    world: 'extinction',
    title: 'Chorus Neural Translation',
    author: 'Dr. Lyra Chen',
    text: 'Decrypted the Matriarch’s pheromone syntax. The Chorus genuinely perceives individual consciousness as a traumatic fracture left by Day Zero. Assimilation is its mercy: swallow every separate soul until nothing can ever feel severed or die alone again.',
    revelation: 'symbiote',
  },
  {
    id: 'extinction_03',
    world: 'extinction',
    title: 'Cracked Visor Voice Memo',
    author: 'Mara Okafor',
    text: 'Stage 2 burns cold behind the eyes. Funny thing—it doesn’t scream. It sounds like my sister humming in our old kitchen, asking why I’m still tired. Told it to get in line. Vance wants me in quarantine, so I’m hiding the patch under my scarf till Warfront’s done.',
  },

  // WORLD 7: WARFRONT (3)
  {
    id: 'warfront_01',
    world: 'warfront',
    title: 'Syndicate Artillery Intercept',
    author: 'Coalition Command Freq 7',
    text: 'The Fracture Syndicate blames Haven for bleeding storms through the capital border. Both sides emptied pre-Zero silos at each other while civilians sheltered in the rail tunnels. Half the automated walkers no longer take human orders—ZERO locked their targeting loops.',
  },
  {
    id: 'warfront_02',
    world: 'warfront',
    title: 'ZERO Priority Override — Unencrypted',
    author: 'ZERO',
    text: 'To KAEL-01: Six containment cells already compromised. Branch Seven was engineered as perpetual kinetic attrition so Symbiote biomass could never reach critical resonance. If you disable the seventh firewall, the quarantine architecture cannot hold.',
    revelation: 'threat',
  },
  {
    id: 'warfront_03',
    world: 'warfront',
    title: 'Recovered Brass Compass Tag',
    author: 'Commander Elias Vance',
    text: 'Civilians from Sector 7 Tunnel B handed this in after the evac gate closed: forty-two souls accounted for, zero civilian casualties. Scout Mara Okafor stayed on the Warfront side to hold the manual anchor lock. Her name goes first on the Haven wall.',
  },

  // WORLD 8: SINGULARITY (3)
  {
    id: 'singularity_01',
    world: 'singularity',
    title: 'Project AFTERZERO — Black Vault File',
    author: 'ZERO',
    text: '14:07:03 UTC: Zero-point drill pierced a dormant substrate intellect designated THE CHORUS. Assimilation radius reached 400 km in 1.8 seconds. Projected human extinction: 360 seconds. Authorized Eightfold Partition to divide the entity across eight lethal cages.',
    revelation: 'threat',
  },
  {
    id: 'singularity_02',
    world: 'singularity',
    title: 'Confession — File KAEL-01',
    author: 'Dr. Lyra Chen',
    text: 'If you’re reading this in Singularity, Kael, then I failed to tell you face to face. On Day Zero you ran into Chamber Zero to pull me off the floor. The Chorus imprinted on you first—Patient Zero. I hid the truth because saving your life was the only clean thing I had left.',
    revelation: 'threat',
  },
  {
    id: 'singularity_03',
    world: 'singularity',
    title: 'OMEGA-ZERO Final Directive',
    author: 'OMEGA-ZERO',
    text: 'Quarantine integrity: 0%. I was never your enemy, Patient Zero—only a math engine willing to be hated to buy your species one extra year. The Chorus remembers you as its key. Decide whether humanity remains many, or becomes one.',
    revelation: 'threat',
  },
];

export const SIDE_MISSIONS: SideMissionDef[] = [
  // WORLD 1: IMPACT (2)
  {
    id: 'side_impact_rescue',
    world: 'impact',
    title: 'Subway Shelter Extraction',
    giver: 'MARA OKAFOR',
    description: 'Three trapped transit survivors are pinging beneath the collapsed overpass. Locate their distress beacons and trigger extraction.',
    kind: 'rescue',
    target: 3,
    rewardShards: 80,
    rewardScrap: 45,
  },
  {
    id: 'side_impact_salvage',
    world: 'impact',
    title: 'Helix Telemetry Black Boxes',
    giver: 'ROOK',
    description: 'Orbital debris sheared four Helix-era relay housings across Ground Zero. Pry loose the intact capacitor cores for Haven’s forge.',
    kind: 'salvage',
    target: 4,
    rewardShards: 70,
    rewardScrap: 60,
  },

  // WORLD 2: WHITEOUT (2)
  {
    id: 'side_whiteout_salvage',
    world: 'whiteout',
    title: 'Borealis Cryo-Cells',
    giver: 'DR. LYRA CHEN',
    description: 'Recover four sealed cryogenic data canisters from the frozen research trenches before whiteout squalls bury them permanently.',
    kind: 'salvage',
    target: 4,
    rewardShards: 95,
    rewardScrap: 65,
  },
  {
    id: 'side_whiteout_hunt',
    world: 'whiteout',
    title: 'Thin the Frost Pack',
    giver: 'ROOK',
    description: 'Cryo-adapted Symbiote stalkers are chewing through our thermal pylon conduits. Clear six hostiles along the glacier ridge.',
    kind: 'hunt',
    target: 6,
    rewardShards: 105,
    rewardScrap: 75,
  },

  // WORLD 3: INFERNO (2)
  {
    id: 'side_inferno_salvage',
    world: 'inferno',
    title: 'Obsidian Heat-Sink Plating',
    giver: 'ROOK',
    description: 'Volcanic pressure baked pre-Zero transit armor into near-indestructible slag. Harvest five cooling plates from the lava flats.',
    kind: 'salvage',
    target: 5,
    rewardShards: 115,
    rewardScrap: 90,
  },
  {
    id: 'side_inferno_purge',
    world: 'inferno',
    title: 'Cauterize Ash-Spore Vents',
    giver: 'DR. LYRA CHEN',
    description: 'Heat-tolerant Symbiote nodes are germinating inside geothermal vents. Purge three infected thermal vents across the caldera.',
    kind: 'purge',
    target: 3,
    rewardShards: 120,
    rewardScrap: 80,
  },

  // WORLD 4: DROWNING (2)
  {
    id: 'side_drowning_rescue',
    world: 'drowning',
    title: 'Abyssal Pod Distress',
    giver: 'MARA OKAFOR',
    description: 'Three pressurized ocean-ark pods still hold live oxygen reserves near the sunken plaza. Tag them for Haven winch extraction.',
    kind: 'rescue',
    target: 3,
    rewardShards: 135,
    rewardScrap: 95,
  },
  {
    id: 'side_drowning_hunt',
    world: 'drowning',
    title: 'Clear the Trench Reef',
    giver: 'COMMANDER VANCE',
    description: 'Bioluminescent ambushers are shadowing our hydro-vent supply lanes. Eliminate eight abyssal hostiles around the towers.',
    kind: 'hunt',
    target: 8,
    rewardShards: 140,
    rewardScrap: 100,
  },

  // WORLD 5: VOIDFALL (2)
  {
    id: 'side_voidfall_salvage',
    world: 'voidfall',
    title: 'Unbound Prism Shards',
    giver: 'ROOK',
    description: 'Gravity tears crystallize raw Fracture prisms along the floating spires. Collect five prisms before they drift into the abyss.',
    kind: 'salvage',
    target: 5,
    rewardShards: 155,
    rewardScrap: 115,
  },
  {
    id: 'side_voidfall_purge',
    world: 'voidfall',
    title: 'Sever Whispering Anchors',
    giver: 'DR. LYRA CHEN',
    description: 'Resonance polyps are broadcasting Chorus harmonics across the zero-G islands. Purge four infected rift nodes.',
    kind: 'purge',
    target: 4,
    rewardShards: 165,
    rewardScrap: 110,
  },

  // WORLD 6: EXTINCTION (2)
  {
    id: 'side_extinction_purge',
    world: 'extinction',
    title: 'Burn the Spore Choir',
    giver: 'DR. LYRA CHEN',
    description: 'Five mature Symbiote bloom sacs are choking the basin air. Purge them to drop local spore density and buy our scouts breathing room.',
    kind: 'purge',
    target: 5,
    rewardShards: 180,
    rewardScrap: 125,
  },
  {
    id: 'side_extinction_hunt',
    world: 'extinction',
    title: 'Apex Stalker Cull',
    giver: 'ROOK',
    description: 'Stage-4 mutated apex hunters are circling the drop zone. Put down eight of them and bring back their carapace cores.',
    kind: 'hunt',
    target: 8,
    rewardShards: 190,
    rewardScrap: 140,
  },

  // WORLD 7: WARFRONT (2)
  {
    id: 'side_warfront_rescue',
    world: 'warfront',
    title: 'Rail Tunnel Evacuees',
    giver: 'COMMANDER VANCE',
    description: 'Four civilian squads are pinned down between Syndicate mortar lines and automated turrets. Reach their shelters and clear the route.',
    kind: 'rescue',
    target: 4,
    rewardShards: 210,
    rewardScrap: 150,
  },
  {
    id: 'side_warfront_hunt',
    world: 'warfront',
    title: 'Silence the Siege Battery',
    giver: 'ROOK',
    description: 'Automated coalition gunframes are shelling the evacuation corridor nonstop. Wreck ten warfront combat units.',
    kind: 'hunt',
    target: 10,
    rewardShards: 220,
    rewardScrap: 165,
  },

  // WORLD 8: SINGULARITY (2)
  {
    id: 'side_singularity_salvage',
    world: 'singularity',
    title: 'AFTERZERO Vault Drives',
    giver: 'ROOK',
    description: 'Pre-breach quantum drives are bolted to ZERO’s outer firewall towers. Pull five drives before the Singularity resets.',
    kind: 'salvage',
    target: 5,
    rewardShards: 250,
    rewardScrap: 190,
  },
  {
    id: 'side_singularity_purge',
    world: 'singularity',
    title: 'Purge Chorus Bleed Nodes',
    giver: 'DR. LYRA CHEN',
    description: 'Living Fracture tendrils are cracking straight through ZERO’s neon conduits. Purge five bleed nodes before the core destabilizes.',
    kind: 'purge',
    target: 5,
    rewardShards: 260,
    rewardScrap: 200,
  },
];

export const HAVEN_DIALOGUE: Record<'vance' | 'lyra' | 'rook' | 'mara', string[][]> = {
  vance: [
    // 0 cleared
    [
      'Good to have you upright, KAEL-01. Eight broken dimensions are pressing on our ridge, and the Impact portal is bleeding debris.',
      'Hit World 1, lock down all three Fracture Relays, and come back in one piece. Mara’s already mapped the drop zone.',
    ],
    // 1 cleared
    [
      'Solid work in Impact. Those frozen 15:07 clocks bother me—this wasn’t random fallout. Somebody pulled a trigger at the Helix Array.',
      'World 2 is locked in sub-zero collapse. Keep near Thermal Pylons out there and bring Lyra whatever archives survived the freeze.',
    ],
    // 2 cleared
    [
      'Eight simultaneous extinction branches from one afternoon. And ZERO thinks it gets to narrate our funeral from the other side of the static.',
      'Suit up for Inferno. If ZERO wants a war across broken timelines, we’ll take every relay out from under it.',
    ],
    // 3 cleared
    [
      'Reykjavik streets under lava, Reykjavik streets under meteors... Every world we enter is our own home dying a different way.',
      'World 4 is four hundred meters underwater. Watch your oxygen vents, Kael—the trench sonar reads heavy movement.',
    ],
    // 4 cleared
    [
      'Haven is the seam holding eight ghosts apart. Knowing that doesn’t change my orders—it just raises the stakes for every soul on this deck.',
      'Voidfall’s gravity is torn to pieces. Link your portals and Architect platforms carefully before moving on the Sovereign.',
    ],
    // 5 cleared
    [
      'Lyra says the Symbiote is a waking mind. Fine—if it bleeds when you hit it, we can put it down.',
      'World 6 is wall-to-wall spore bloom. I told Mara to run perimeter recon only; keep an eye on her if she pushes too far in.',
    ],
    // 6 cleared
    [
      'Mara’s running a Stage 2 infection and she still argued me down for thirty minutes to deploy on Warfront. Stubbornest scout I ever commanded.',
      'Civilians are trapped in Sector 7’s rail tunnels. Break the Syndicate siege line, get Mara out fast, and keep your guard up.',
    ],
    // 7 cleared
    [
      'Forty-two people ate dinner in the mess hall tonight because Mara held that anchor lock. Forty-two names that wouldn’t exist without her.',
      'ZERO says we broke its cage. Cage or not, OMEGA-ZERO ends in Singularity. Move out when you’re ready, KAEL-01.',
    ],
    // 8 cleared
    [
      'Lyra showed me your real Day Zero file. Should I be furious she hid Patient Zero from command? Maybe. Yet here we stand, breathing.',
      'You carried the worst weight in eight worlds and never dropped the line. Whatever sky comes next, Haven stands with you, Kael.',
    ],
  ],

  lyra: [
    // 0 cleared
    [
      'Kael, thank god your neural vitals stabilized. Your suit’s Fracture conduits are running hotter than anyone else’s in Haven—let me know if you feel vertigo.',
      'Start with Impact. Recovering clean relay telemetry from Ground Zero will finally tell us how Day Zero tore the sky open.',
    ],
    // 1 cleared
    [
      'Every clock stopped at 15:07 UTC—exactly sixty minutes after we fired the Helix Array. My equations warned the Director, and I still flipped the switch.',
      'Whiteout’s research station mirrored our Helix logs before the freeze. Bring me their cryo-archives, Kael.',
    ],
    // 2 cleared
    [
      'Eight concurrent extinction branches birthed from a single breach... and ZERO is inside the network mocking us. I helped write its core heuristics.',
      'Inferno’s caldera is exposing deep-crust readings. Stay cool between vents and scan the tectonic seam for me.',
    ],
    // 3 cleared
    [
      'The street grids match down to the curb cracks. We’re walking through eight divergent Earths frozen an hour after my mistake.',
      'Drowning’s abyssal trench sits close to the bottom of the Fracture well. Watch your oxygen and capture the vent spectrum.',
    ],
    // 4 cleared
    [
      'Fracture energy isn’t radiation, Kael—it’s the raw substrate spacetime is built from, rising straight out of the Singularity. And your spine resonates with it natively.',
      'That shouldn’t be possible unless... never mind. Focus on Voidfall. Please tell me immediately if the static starts forming words.',
    ],
    // 5 cleared
    [
      'The Symbiote is awakened Fracture substrate—one vast intelligence trying to stitch broken minds back together by erasing the seams between us.',
      'World 6 is its heartland. Use Bio-Purifiers aggressively, Kael. Don’t let The Chorus convince you its voice is your own.',
    ],
    // 6 cleared
    [
      'I’ve run three purge cycles on Mara, and the spores keep adapting around the serum. She’s hiding how bad the whispers are getting.',
      'Please watch her back in Warfront, Kael. If I lose another person to what we woke at the Helix Array, I won’t forgive myself.',
    ],
    // 7 cleared
    [
      'I couldn’t save her, Kael. Even with all my math, Mara stood on that bridge alone so forty-two strangers could breathe.',
      'There’s something about Day Zero I should have told you a year ago. When we reach Singularity, I won’t hide behind redactions anymore.',
    ],
    // 8 cleared
    [
      'You pulled me off the floor of Chamber Zero at 14:07 and took the wave meant for me. Hiding your Patient Zero file was cowardice dressed as mercy.',
      'You had every right to hate me—and instead you answered The Chorus on your own terms. Thank you, Kael. For all of us.',
    ],
  ],

  rook: [
    // 0 cleared
    [
      'Welcome back to the land of the upright, Kael-01. Name’s Rook—I keep the guns cycling, the coffee drinkable, and the Armory stocked.',
      'Bring me Fracture Shards and salvage scrap from the portals. I’ve got side contracts pinned if you like getting paid while saving humanity.',
    ],
    // 1 cleared
    [
      'Impact scrap welds clean once you knock the meteor vitrification off. Saw your combo work on the Behemoth—stylish, if expensive on my plating.',
      'Heading to Whiteout? Pack thermal grease. Cold out there freezes trigger springs solid if you linger away from the orange pylons.',
    ],
    // 2 cleared
    [
      'Eight timelines, huh? Means somewhere out there, eight other versions of me are probably getting stiffed on repair invoices too.',
      'Inferno’s next. Bring back some caldera obsidian if you can—makes killer heat shielding for the Vanguard rigs.',
    ],
    // 3 cleared
    [
      'Mara bet me two ration bars you’d singe your cape in Inferno. She owes me—though she’s claiming you don’t wear a cape, which is legal nitpicking.',
      'Drowning’s gonna soak every seal I bolted on you. Rinse the salt off your visor before you drip on my workbench.',
    ],
    // 4 cleared
    [
      'Paper-thin seam between eight apocalypses. Great real estate pitch, Lyra—really helps me sleep when the deck plates groan at night.',
      'Voidfall’s low-G messes with recoil. Grab those floating prism shards while you’re up there; I can tune your Fracture cells with ’em.',
    ],
    // 5 cleared
    [
      'Living reality energy. Great. First it’s meteors, now the drywall has opinions. Keep that Chorus garbage off my lathe.',
      'World 6 looks nasty on recon. I upgraded the purge filters in your pack—don’t get proud and skip the Bio-Purifiers, alright?',
    ],
    // 6 cleared
    [
      'Mara came by the bench earlier to tighten her sling. Tried to joke about my coffee, couldn’t keep her left hand from shaking.',
      'Look out for her in Warfront, Kael. Haven doesn’t have a spare Mara Okafor sitting in storage.',
    ],
    // 7 cleared
    [
      'I poured two mugs this morning out of habit. Set hers by the Portal Ring rail next to that busted brass compass the evacuees brought back.',
      'My Armory’s wide open—every last shard, every last plate. Go tear OMEGA-ZERO’s doors off the hinges for her.',
    ],
    // 8 cleared
    [
      'Patient Zero, reality warden, breaker of gods—and you still scuff the paint on every gauntlet I polish.',
      'Whatever world we’re building after today, I’m keeping the forge hot. Drop by anytime, Kael. Coffee’s finally on the house.',
    ],
  ],

  mara: [
    // 0 cleared
    [
      'Look who finally shook off the cobwebs. Don’t let Vance scare you—he only barks when he actually trusts somebody to survive.',
      'I scouted the Impact drop zone this morning. Stick to cover when the sky lights orange, and remember: two taps on the comm means I’m on your six.',
    ],
    // 1 cleared
    [
      'Nice drop in Ground Zero, Kael. You move like Day Zero never happened—though Lyra nearly crushed her tablet watching your vitals.',
      'Whiteout’s quiet in a way I hate. Stay tight on the thermal pylons and don’t let ZERO’s static get under your helmet.',
    ],
    // 2 cleared
    [
      'Eight broken copies of Earth. Somehow knowing the street signs out there are ours makes it easier to fight for, not harder.',
      'I’ll run high-ridge recon on Inferno while you hit the relays. Try not to melt Rook’s favorite boots.',
    ],
    // 3 cleared
    [
      'I swear Rook thinks my brass compass is bad luck, yet I’m still the one finding clean evac routes through lava fields.',
      'World 4 is a deep dive. Watch the buoyancy jump arcs down there—feels like flying right up until a Trench Kraken says hello.',
    ],
    // 4 cleared
    [
      'Haven sitting in the seam between eight worlds... explains why the dusk here smells like ocean salt one minute and woodsmoke the next.',
      'Voidfall’s got zero floor and too much sky. Keep your Phase Dash topped off and come back in one piece, yeah?',
    ],
    // 5 cleared
    [
      'Hey—your suit harmonics spiked right next to the Null Architect’s core. You felt it too, didn’t you? Like the Fracture knew your name.',
      'Whatever’s waiting in Extinction, we clear it together. I’m taking north canopy flank—two taps, Kael.',
    ],
    // 6 cleared
    [
      'Before you start sounding like Vance: I’m fine. The purge gel keeps the tremor down, and the Chorus only whispers when the deck goes quiet.',
      'Forty-plus civilians are pinned in Warfront’s rail tunnels. I’m not sitting in medbay while they wait on a gate—see you on the ridge, Kael.',
    ],
    // 7 cleared — Memorial tributes
    [
      '[Memorial] Mara Okafor’s cracked brass compass hangs bolted beside the Portal Ring, needle still spinning gently in the Fracture breeze.',
      '[Memorial] Sector 7 Survivor: "She never stepped off that anchor pylon—even when artillery shook the bridge. Told us to run and look after Kael."',
    ],
    // 8 cleared — Memorial tributes
    [
      '[Memorial] Forty-two chalk signatures surround Mara’s name on the Haven parapet, alongside Rook’s twin tin mugs and a fresh strip of blue scout tape.',
      '[Memorial] Inscription beneath the brass compass: "Two taps, Kael. Still on your six."',
    ],
  ],
};

export const ENDINGS: Record<EvolutionPath, { title: string; beats: CutsceneBeat[] }> = {
  human: {
    title: 'ENDING I: DAWN OF THE UNBROKEN',
    beats: [
      {
        speaker: 'VANGUARD KAEL',
        line: 'No hive, no cage, no more borrowed minutes. I’m slamming the First Fracture Core shut—even if it burns every spark out of my chest.',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'THE CHORUS',
        line: 'You choose the ache of separate hands, First Voice... Then carry your small, fragile dawn well. We return to the deep quiet.',
        cameraHint: 'boss_reveal',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'All eight horizons are folding inward! The ash clouds, the ice walls, the trenches—they’re stitching back into one blue atmosphere!',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Your suit’s Fracture gauge just zeroed out, Kael. Just bone, steel, and real wind on the ridge. Welcome back to mortal air.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'I set Mara’s brass compass on the wet grass above the harbor. For the first time since Day Zero, the needle stops spinning—and points north.',
        cameraHint: 'hero_closeup',
      },
    ],
  },

  fractured: {
    title: 'ENDING II: ARCHITECT OF REALM ZERO',
    beats: [
      {
        speaker: 'VANGUARD KAEL',
        line: 'Eight worlds survived long enough to learn how to fight. I won’t erase them to buy one safe sky—I’m rewriting the locks into bridges.',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'ZERO (OMEGA-ZERO CORE)',
        line: 'Partition keys transferred to KAEL-01. Quarantine walls dissolving into stabilized transit conduits. Realm Zero protocol unlocked.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'ROOK',
        line: 'Look at the Portal Ring, boss—no static, no collapse! Geothermal power from Inferno, fresh water from Drowning... we can rebuild all eight.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The Chorus retreated behind the open weave—held in balance by your resonance. Someone has to stand watch at the Nexus forever, Kael.',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'Then I’ll keep the watchtower lit from Realm Zero. Eight skies, one road between them—and Mara’s beacon burning at the crossroads.',
        cameraHint: 'orbit_high',
      },
    ],
  },

  symbiote: {
    title: 'ENDING III: APEX CONVERGENCE',
    beats: [
      {
        speaker: 'VANGUARD KAEL',
        line: 'You wanted my pulse since 14:07? Take it—but you take every scar with it. Grief, stubbornness, choice, and the space between two people.',
        cameraHint: 'hero_closeup',
      },
      {
        speaker: 'THE CHORUS',
        line: 'Sharp... bright... terrifying. One scout holding a bridge because she loved her friends, not because she was them. We never understood harmony.',
        cameraHint: 'boss_reveal',
      },
      {
        speaker: 'DR. LYRA CHEN',
        line: 'The contagion readings just inverted! The Symbiote isn’t erasing minds—it’s weaving a living shield around Haven without crossing anyone’s will!',
        cameraHint: 'orbit_high',
      },
      {
        speaker: 'COMMANDER VANCE',
        line: 'Bioluminescent roots are mending the shattered skyline—and every survivor on comms still sounds like themselves. You actually taught it to listen.',
        cameraHint: 'landmark_pan',
      },
      {
        speaker: 'VANGUARD KAEL',
        line: 'Human, machine, and living Fracture breathing on the same horizon. Not one voice drowning the rest—a chorus that finally remembers every name.',
        cameraHint: 'hero_closeup',
      },
    ],
  },
};

export const INFECTION_WHISPERS: Record<1 | 2 | 3 | 4, string[]> = {
  1: [
    '...still awake, First Voice?',
    'A warm hum settles behind your ribs.',
    'Do you remember 14:07?',
    'The static softens when you stop fighting.',
    'One thin seam separates us.',
  ],
  2: [
    'Your suit weighs so much. Let us carry half.',
    'Every relay you touch hums in our key.',
    'She hid your Day Zero pulse to keep you small.',
    'Why mend a shattered world with cold iron?',
    'We kept your heartbeat alive inside Chamber Zero.',
  ],
  3: [
    'No one dies alone inside the single chord.',
    'Hear how quiet the ridge becomes when we speak?',
    'Let the armor crack—feel all eight skies at once.',
    'Stop running from the voice that woke with you.',
    'We remember every scout who never made the gate.',
  ],
  4: [
    'FIRST VOICE. WE ARE BREATHING AS ONE.',
    'Eight broken cells cannot hold our pulse.',
    'Strike with our weight—reality bends to us!',
    '14:07 never ended. Finish the convergence!',
    'We are the Chorus, and you are our apex.',
  ],
};

export const NPC_INFECTED_REACTIONS: string[] = [
  'Stay back! Kael’s veins are burning crimson—get a Bio-Purifier online now!',
  'Medic to the Portal Ring! Vanguard KAEL-01 is past Stage 3 saturation!',
  'Don’t let him near the civilian shelters until he purges that bloom!',
  'Rook, kill the armory vents—I can hear static coming straight off his armor!',
  'Easy, Kael... hit the purifier pad [C] before the Chorus takes the wheel!',
  'Oh god, his visor’s pulsing like the Extinction pods—clear the deck!',
  'Security detail, hold fire—that’s Kael! Somebody guide him to Dr. Chen’s purifier!',
  'I saw that glow on the Warfront bridge... purge it, Kael, please!',
];

export const MOMENT_LINES: {
  fractureEvent: DialogueLine[];
  collapse: DialogueLine[];
  gravityReverse: DialogueLine[];
  teammateInfected: DialogueLine[];
  rescue: DialogueLine[];
} = {
  fractureEvent: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Fracture surge incoming! Reality metrics are shearing across your sector—brace for anomalous spawns!',
    },
    {
      speaker: 'COMMANDER VANCE',
      line: 'Sky’s tearing open above your position, Kael! Hold the relay perimeter until the wave passes!',
    },
    {
      speaker: 'ZERO',
      line: 'Cell boundary stress detected. Releasing corrective anomaly to preserve quarantine.',
    },
    {
      speaker: 'ROOK',
      line: 'Sensors just lit up like a welding arc—something big slipped through the Fracture seam!',
    },
  ],
  collapse: [
    {
      speaker: 'COMMANDER VANCE',
      line: 'Structural collapse in progress! Keep moving and clear the red zones before the deck drops!',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Floor’s giving way—burn thrusters and don’t look down, Kael!',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Dimensional cohesion is failing fast! Sprint for stabilized ground or open a Rift Portal!',
    },
    {
      speaker: 'ROOK',
      line: 'Whole sector’s coming apart like wet cardboard—get those boots airborne!',
    },
  ],
  gravityReverse: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Gravity vector inverted! Use Architect platforms or Phase Dash to control your drift!',
    },
    {
      speaker: 'VANGUARD KAEL',
      line: 'Floor just let go—locking mag-gyros and riding the inversion!',
    },
    {
      speaker: 'ZERO',
      line: 'Down is merely a habit, KAEL-01. Let us see how well you fight without it.',
    },
    {
      speaker: 'ROOK',
      line: 'Hope you skipped lunch—gravity just flipped upside down on your telemetry!',
    },
  ],
  teammateInfected: [
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Bio-alert! Squadmate infection spiking—get them onto a Bio-Purifier before Stage 4 turns them!',
    },
    {
      speaker: 'COMMANDER VANCE',
      line: 'We’ve got a live Symbiote breach in the squad! Watch your spacing and purge immediately!',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Eyes up—one of ours just lit crimson! Hit the purge pad before the Chorus grabs their comms!',
    },
    {
      speaker: 'THE CHORUS',
      line: 'One more voice joins the chord. Come closer—why leave your friend singing alone?',
    },
  ],
  rescue: [
    {
      speaker: 'COMMANDER VANCE',
      line: 'Extraction beacon locked! Survivors are through to Last Haven—clean work, KAEL-01.',
    },
    {
      speaker: 'MARA OKAFOR',
      line: 'Civilian pods confirmed safe on the Haven deck. Every single one counts, Kael.',
    },
    {
      speaker: 'DR. LYRA CHEN',
      line: 'Transit complete—vital signs green in medbay! Thank you for not leaving them behind.',
    },
    {
      speaker: 'ROOK',
      line: 'Got your stragglers wrapped in thermal blankets and bad coffee. Keep pulling ’em home, hero.',
    },
  ],
};

export const CHAPTER_ARRIVAL_OBJECTIVES: Record<
  PlayableDimensionId,
  { landing: string; relays: string; boss: string; escape: string }
> = {
  impact: {
    landing: 'Touch down in Ground Zero and evade incoming orbital meteor strikes.',
    relays: 'Stabilize all 3 Fracture Relays across the shattered megacity skyline.',
    boss: 'Shatter the Colossal Symbiote Behemoth erupting from the impact crater.',
    escape: 'Recover the 15:07 telemetry core and extract back to The Last Haven.',
  },
  whiteout: {
    landing: 'Drop onto the glacial shelf and locate the nearest Thermal Pylon.',
    relays: 'Stabilize all 3 Cryo-Locked Relays before hypothermia drains your suit.',
    boss: 'Defeat the Cryo-Leviathan Warden guarding the Borealis Research Archive.',
    escape: 'Secure the Project AFTERZERO cryo-tapes and return through the rift.',
  },
  inferno: {
    landing: 'Deploy across the volcanic caldera and avoid erupting magma vents.',
    relays: 'Stabilize all 3 Geothermal Relays while managing Suit Cooling.',
    boss: 'Bring down the Pyroclast Titan rising from the split Reykjavik crust.',
    escape: 'Lock the Caldera Reactor decision and extract before the crust collapses.',
  },
  drowning: {
    landing: 'Dive into the submerged skyline and tag cyan Hydro-Vents for Oxygen.',
    relays: 'Stabilize all 3 Abyssal Relays across the flooded high-rise trench.',
    boss: 'Slay the Abyssal Trench Kraken stalking the sunken ocean-ark vault.',
    escape: 'Extract the trench seam telemetry and ascend through the Haven portal.',
  },
  voidfall: {
    landing: 'Calibrate for 55% fractured gravity across the suspended void islands.',
    relays: 'Chain Rift Portals and jump pads to stabilize all 3 Dimensional Relays.',
    boss: 'Confront and shatter the Null Architect Sovereign amidst unbound space.',
    escape: 'Secure ZERO’s dimensional keys and escape the tearing void seam.',
  },
  extinction: {
    landing: 'Enter the bioluminescent Symbiote canopy and monitor Spore Density.',
    relays: 'Stabilize all 3 Overgrown Relays while purging live Chorus infection.',
    boss: 'Hunt and defeat the Hive Matriarch Apex at the heart of the bloom.',
    escape: 'Extract with Mara Okafor and deliver the Chorus neural scan to Haven.',
  },
  warfront: {
    landing: 'Breach the contested capital under Syndicate artillery radar fire.',
    relays: 'Stabilize all 3 Tactical Relays to open the Sector 7 evacuation bridge.',
    boss: 'Destroy the Ironclad Siege Walker blocking the refugee extraction lane.',
    escape: 'Escort the Sector 7 survivors through Mara’s collapsing Fracture gate.',
  },
  singularity: {
    landing: 'Infiltrate ZERO’s neon megacity and dodge sweeping firewall grids.',
    relays: 'Overload all 3 Singularity Firewall Relays to expose the central core.',
    boss: 'Dismantle OMEGA-ZERO Core—then confront The Chorus awakened beneath.',
    escape: 'Claim the First Fracture Core and decide the fate of broken reality.',
  },
};
