import type { PlayableDimensionId } from '../types.js';

export type QuestCategory = 'main_arc' | 'faction_story' | 'exploration_mystery';

export interface OpenWorldQuestStep {
  id: string;
  title: string;
  regionId: string;
  triggerKind: 'talk_region_npc' | 'activate_site' | 'clear_encounter' | 'stabilize_relays' | 'defeat_boss';
  hint: string;
}

export interface OpenWorldQuestDef {
  id: string;
  worldId: PlayableDimensionId;
  category: QuestCategory;
  title: string;
  giver: string;
  factionId?: string;
  summary: string;
  rewardXp: number;
  rewardShards: number;
  rewardScrap: number;
  factionRepGain?: number;
  steps: OpenWorldQuestStep[];
}

/**
 * 32 Unique Open-World Questlines across all 8 Dimensions (4 per dimension:
 * 2 Main Regional Storyline acts + 1 Faction Conflict Storyline + 1 Underground Mystery).
 * Every dimension has its own distinct objectives, politics, and mysteries — never copy-pasted relays!
 * Act II of each dimension continues the story after the Act I investigation and is required,
 * together with one faction/exploration quest, to unlock the chapter climax at Ground Zero.
 */
export const OPEN_WORLD_QUESTS: readonly OpenWorldQuestDef[] = [
  // ===================== WORLD 1: IMPACT =====================
  {
    id: 'q_impact_conspiracy',
    worldId: 'impact',
    category: 'main_arc',
    title: 'Did the City Break the Sky?',
    giver: 'Mayor Tessa Cole',
    factionId: 'harbor_remnants',
    summary: 'Investigate Old Harbor’s Underground Helix Vault to learn whether the Fracture was an accident or an engineered detonation.',
    rewardXp: 360,
    rewardShards: 85,
    rewardScrap: 60,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Speak with Mayor Tessa Cole at Old Harbor Shelter', regionId: 'impact_harbor_settlement', triggerKind: 'talk_region_npc', hint: 'Head southwest to Old Harbor Survivor Shelter [M for Map].' },
      { id: 's2', title: 'Extract the Helix Ignition Black-Box in the Underground Vault', regionId: 'impact_helix_vault', triggerKind: 'activate_site', hint: 'Travel northwest to the Sub-Level Helix Conspiracy Vault and interact [E].' },
      { id: 's3', title: 'Restore Old Harbor Shelter’s Civic Power Grid', regionId: 'impact_harbor_settlement', triggerKind: 'activate_site', hint: 'Return to Old Harbor Shelter switchgear and press [E].' },
    ],
  },
  {
    id: 'q_impact_viaduct',
    worldId: 'impact',
    category: 'faction_story',
    title: 'Steel Over the Ashes',
    giver: 'Capt. Harlan Briggs',
    factionId: 'directorate_loyalists',
    summary: 'Negotiate with the Directorate Garrison on the Collapsed Viaduct and decrypt their pre-collapse peacekeeper orders.',
    rewardXp: 280,
    rewardShards: 65,
    rewardScrap: 75,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Captain Briggs at Collapsed Viaduct Garrison', regionId: 'impact_viaduct_garrison', triggerKind: 'talk_region_npc', hint: 'Head southeast to the fortified highway garrison.' },
      { id: 's2', title: 'Decrypt the Directorate Comms Cipher', regionId: 'impact_viaduct_garrison', triggerKind: 'activate_site', hint: 'Access the Garrison cipher console [E].' },
    ],
  },
  {
    id: 'q_impact_orbital',
    worldId: 'impact',
    category: 'exploration_mystery',
    title: 'Telemetry from the Rim',
    giver: 'Mara Okafor',
    summary: 'Climb Ashfall Overlook Ridge and scan the shattered orbital satellite before riding the canyon zipline back.',
    rewardXp: 240,
    rewardShards: 60,
    rewardScrap: 45,
    steps: [
      { id: 's1', title: 'Scan Shattered Satellite Telemetry on Ashfall Ridge', regionId: 'impact_crater_ridge', triggerKind: 'activate_site', hint: 'Explore the northeast ridge overlooking the meteor basin.' },
    ],
  },

  // ----- IMPACT ACT II: THE SECOND DETONATOR -----
  {
    id: 'q_impact_second_detonator',
    worldId: 'impact',
    category: 'main_arc',
    title: 'The Second Detonator',
    giver: 'Engineer Nia Voss',
    factionId: 'harbor_remnants',
    summary:
      'Nia Voss traced the Helix black box to a dormant second detonator under Rustwater Signal Yard — Vane’s fail-safe to erase Old Harbor the moment the Convergence begins.',
    rewardXp: 420,
    rewardShards: 95,
    rewardScrap: 70,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Engineer Nia Voss at Rustwater Signal Yard', regionId: 'impact_signal_yard', triggerKind: 'talk_region_npc', hint: 'Cross to the western edge of the basin — Rustwater Signal Yard [M for Map].' },
      { id: 's2', title: 'Sever the Seismic Countdown at the Rustwater Trigger Tower', regionId: 'impact_signal_yard', triggerKind: 'activate_site', hint: 'Climb to the trigger-tower console beside Nia’s post and press [E].' },
    ],
  },

  // ===================== WORLD 2: WHITEOUT =====================
  {
    id: 'q_whiteout_rations',
    worldId: 'whiteout',
    category: 'main_arc',
    title: 'The Cost of Warmth',
    giver: 'Warden Soren Lind',
    factionId: 'frostwatch_commune',
    summary: 'Investigate ration hoarding between Frostwatch Commune and the Boreal Science Enclave inside the Buried Cryo-Vault.',
    rewardXp: 380,
    rewardShards: 90,
    rewardScrap: 65,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Speak with Warden Soren Lind at Frostwatch Camp', regionId: 'whiteout_frostwatch_camp', triggerKind: 'talk_region_npc', hint: 'Visit Frostwatch Timber Camp in the southwest.' },
      { id: 's2', title: 'Unlock the Sealed Ration & Fuel Vault under the glacier', regionId: 'whiteout_cryo_vault', triggerKind: 'activate_site', hint: 'Brave the blizzard to the northwest Cryo-Storage Vault.' },
      { id: 's3', title: 'Refuel the Frostwatch Thermal Brazier', regionId: 'whiteout_frostwatch_camp', triggerKind: 'activate_site', hint: 'Bring fuel cells back to Frostwatch Camp [E].' },
    ],
  },
  {
    id: 'q_whiteout_enclave',
    worldId: 'whiteout',
    category: 'faction_story',
    title: 'Cold Equations',
    giver: 'Dr. Astrid Holm',
    factionId: 'boreal_enclave',
    summary: 'Aid Dr. Holm at the Boreal Observatory to realign Julian Vane’s pre-collapse atmospheric array.',
    rewardXp: 300,
    rewardShards: 80,
    rewardScrap: 55,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Confront Dr. Astrid Holm at Boreal Observatory', regionId: 'whiteout_boreal_observatory', triggerKind: 'talk_region_npc', hint: 'Travel southeast to the glass research station.' },
      { id: 's2', title: 'Align the Boreal Cryo-Array Dish', regionId: 'whiteout_boreal_observatory', triggerKind: 'activate_site', hint: 'Activate the observatory dish console [E].' },
    ],
  },
  {
    id: 'q_whiteout_expedition',
    worldId: 'whiteout',
    category: 'exploration_mystery',
    title: 'Ghosts on Ice-Arch Ridge',
    giver: 'Distress Signal',
    summary: 'Trace a vanished polar survey team across Howling Ice-Arch Ridge.',
    rewardXp: 260,
    rewardShards: 65,
    rewardScrap: 50,
    steps: [
      { id: 's1', title: 'Recover the Lost Expedition Black-Box', regionId: 'whiteout_glacier_ridge', triggerKind: 'activate_site', hint: 'Explore the northeast glacial ridge.' },
    ],
  },

  // ----- WHITEOUT ACT II: THE LONG THAW -----
  {
    id: 'q_whiteout_long_thaw',
    worldId: 'whiteout',
    category: 'main_arc',
    title: 'The Long Thaw',
    giver: 'Ranger Maja Strand',
    factionId: 'frostwatch_commune',
    summary:
      'Ranger Maja Strand has proof the endless blizzard is an engineered carrier wave for Vane’s signal. Shut down the Deep-Ice Gauge Array on the eastern shelf before the buried things under the glacier wake.',
    rewardXp: 450,
    rewardShards: 105,
    rewardScrap: 75,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Ranger Maja Strand at Whiteglass Listening Post', regionId: 'whiteout_whiteglass_post', triggerKind: 'talk_region_npc', hint: 'Head to the eastern shelf — Whiteglass Listening Post [M for Map].' },
      { id: 's2', title: 'Silence the Deep-Ice Gauge Array', regionId: 'whiteout_whiteglass_post', triggerKind: 'activate_site', hint: 'Access the gauge-array console beside the outrider station [E].' },
    ],
  },

  // ===================== WORLD 3: INFERNO =====================
  {
    id: 'q_inferno_sabotage',
    worldId: 'inferno',
    category: 'main_arc',
    title: 'Engines of the Architect',
    giver: 'Vex Calder',
    factionId: 'ashborn_saboteurs',
    summary: 'Uncover how Inferno’s geothermal turbines siphon energy straight into Julian Vane’s Singularity machine.',
    rewardXp: 400,
    rewardShards: 95,
    rewardScrap: 70,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Vex Calder at Basalt Ridge Outpost', regionId: 'inferno_ashborn_outpost', triggerKind: 'talk_region_npc', hint: 'Scale the volcanic ridge in the northwest.' },
      { id: 's2', title: 'Overload the Helix Syphon Valve', regionId: 'inferno_ashborn_outpost', triggerKind: 'activate_site', hint: 'Trigger the sabotage console on Basalt Ridge.' },
      { id: 's3', title: 'Inspect the Pre-Fracture Obsidian Monolith', regionId: 'inferno_ancient_conduit', triggerKind: 'activate_site', hint: 'Descend to the northeast Ancient Basalt Conduit Vault.' },
    ],
  },
  {
    id: 'q_inferno_foundry',
    worldId: 'inferno',
    category: 'faction_story',
    title: 'Keep the Coolers Breathing',
    giver: 'Foreman Dario',
    factionId: 'foundry_guild',
    summary: 'Protect Forge-Town workers by venting turbine pressure and shutting down the rogue Slag Refinery.',
    rewardXp: 320,
    rewardShards: 75,
    rewardScrap: 90,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Talk to Foreman Dario at Foundry Forge-Town', regionId: 'inferno_foundry_town', triggerKind: 'talk_region_npc', hint: 'Visit Forge-Town in the southwest.' },
      { id: 's2', title: 'Vent the Foundry Cooling Manifold', regionId: 'inferno_foundry_town', triggerKind: 'activate_site', hint: 'Interact with the Foundry cooling console [E].' },
      { id: 's3', title: 'Shut down Rogue Smelter Turbines', regionId: 'inferno_slag_refinery', triggerKind: 'activate_site', hint: 'Cross to the southeast Slag Refinery.' },
    ],
  },
  {
    id: 'q_inferno_monolith',
    worldId: 'inferno',
    category: 'exploration_mystery',
    title: 'Before Human Fire',
    giver: 'Dr. Lyra Chen',
    summary: 'Analyze the ancient basalt conduit beneath the caldera to trace the Fracture’s geological age.',
    rewardXp: 260,
    rewardShards: 70,
    rewardScrap: 45,
    steps: [
      { id: 's1', title: 'Scan the Ancient Basalt Conduit Vault', regionId: 'inferno_ancient_conduit', triggerKind: 'activate_site', hint: 'Explore the northeast underground chamber.' },
    ],
  },

  // ----- INFERNO ACT II: THE EMBER COVENANT -----
  {
    id: 'q_inferno_ember_covenant',
    worldId: 'inferno',
    category: 'main_arc',
    title: 'The Ember Covenant',
    giver: 'Foremistress Kestrel Rho',
    factionId: 'foundry_guild',
    summary:
      'Foremistress Kestrel Rho read the caldera’s gauges: the volcano is being stoked as Vane’s forge. Open the mantle pressure valve at Emberfall Watch before Inferno tears itself apart.',
    rewardXp: 480,
    rewardShards: 110,
    rewardScrap: 80,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Foremistress Kestrel Rho at Emberfall Watch', regionId: 'inferno_emberfall_watch', triggerKind: 'talk_region_npc', hint: 'Follow the eastern rim to Emberfall Watch [M for Map].' },
      { id: 's2', title: 'Open the Mantle Pressure Valve', regionId: 'inferno_emberfall_watch', triggerKind: 'activate_site', hint: 'Turn the pressure valve console on the watch platform [E].' },
    ],
  },

  // ===================== WORLD 4: DROWNING =====================
  {
    id: 'q_drowning_prisms',
    worldId: 'drowning',
    category: 'main_arc',
    title: 'The Song Beneath Four Hundred Meters',
    giver: 'Curator Mei Lin',
    factionId: 'deep_tide_archivists',
    summary: 'Explore the flooded Helix campus, align the Submerged Resonance Prism, and recover the origin of the Fracture harmonic.',
    rewardXp: 420,
    rewardShards: 100,
    rewardScrap: 70,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Speak with Curator Mei Lin at Hydro-Dome Sanctuary', regionId: 'drowning_hydro_sanctuary', triggerKind: 'talk_region_npc', hint: 'Swim/glide southwest to the pressurized glass dome.' },
      { id: 's2', title: 'Align the Submerged Resonance Prism in the Acoustic Vault', regionId: 'drowning_acoustic_vault', triggerKind: 'activate_site', hint: 'Dive to the northwest Submerged Helix Acoustic Vault.' },
      { id: 's3', title: 'Boost the Hydro-Dome Oxygen Condenser', regionId: 'drowning_hydro_sanctuary', triggerKind: 'activate_site', hint: 'Return to Hydro-Dome Sanctuary to secure airlocks.' },
    ],
  },
  {
    id: 'q_drowning_drydock',
    worldId: 'drowning',
    category: 'faction_story',
    title: 'Salvage Rights of the Reef',
    giver: 'Capt. Orin Hale',
    factionId: 'sunken_scavengers',
    summary: 'Assist the Reef Salvage Union in purging the flooded drydock bay.',
    rewardXp: 320,
    rewardShards: 70,
    rewardScrap: 105,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Capt. Orin Hale at Sunken Drydock', regionId: 'drowning_sunken_drydock', triggerKind: 'talk_region_npc', hint: 'Explore the southeast flooded submarine berths.' },
      { id: 's2', title: 'Purge the Flooded Salvage Bay Ballast', regionId: 'drowning_sunken_drydock', triggerKind: 'activate_site', hint: 'Activate Drydock Ballast Controls [E].' },
    ],
  },
  {
    id: 'q_drowning_coral',
    worldId: 'drowning',
    category: 'exploration_mystery',
    title: 'Charts of the Sunken Spire',
    giver: 'Sonar Beacon',
    summary: 'Glide across the Abyssal Coral Spires to recover the pre-collapse ocean survey chart.',
    rewardXp: 280,
    rewardShards: 75,
    rewardScrap: 50,
    steps: [
      { id: 's1', title: 'Recover the Abyssal Sonar Chart', regionId: 'drowning_coral_spires', triggerKind: 'activate_site', hint: 'Explore the northeast bioluminescent coral canyon.' },
    ],
  },

  // ----- DROWNING ACT II: WHAT THE TIDE KEPT -----
  {
    id: 'q_drowning_tide_kept',
    worldId: 'drowning',
    category: 'main_arc',
    title: 'What the Tide Kept',
    giver: 'Bellkeeper Oskar Ren',
    factionId: 'deep_tide_archivists',
    summary:
      'Bellkeeper Oskar Ren knows the song beneath Drowning has changed key — it is counting down. Ring the tidebell carillon at Saltglass Chapel to answer it and hold back the sea.',
    rewardXp: 510,
    rewardShards: 115,
    rewardScrap: 80,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Bellkeeper Oskar Ren at Saltglass Chapel', regionId: 'drowning_saltglass_chapel', triggerKind: 'talk_region_npc', hint: 'Swim to the western shelf — Saltglass Chapel [M for Map].' },
      { id: 's2', title: 'Ring the Tidebell Carillon', regionId: 'drowning_saltglass_chapel', triggerKind: 'activate_site', hint: 'Rally at the carillon console inside the chapel ruins [E].' },
    ],
  },

  // ===================== WORLD 5: VOIDFALL =====================
  {
    id: 'q_voidfall_mirror',
    worldId: 'voidfall',
    category: 'main_arc',
    title: 'Truth Between Reflections',
    giver: 'Archivist Solis',
    factionId: 'continuum_keepers',
    summary: 'Stabilize Reality Phase Anchors and reconstruct Kael’s suppressed Day Zero memory inside the Inverted Memory Vault.',
    rewardXp: 440,
    rewardShards: 110,
    rewardScrap: 75,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Speak with Archivist Solis at Continuum Anchor Spire', regionId: 'voidfall_anchor_spire', triggerKind: 'talk_region_npc', hint: 'Visit Anchor Spire in the southwest.' },
      { id: 's2', title: 'Reconstruct the Chamber Zero Memory Mirror', regionId: 'voidfall_memory_labyrinth', triggerKind: 'activate_site', hint: 'Enter the northwest Inverted Memory Vault.' },
      { id: 's3', title: 'Lock the Reality Anchor Harmonic', regionId: 'voidfall_anchor_spire', triggerKind: 'activate_site', hint: 'Return to Anchor Spire console [E].' },
    ],
  },
  {
    id: 'q_voidfall_unbound',
    worldId: 'voidfall',
    category: 'faction_story',
    title: 'Wings in the Static',
    giver: 'Kira the Unbound',
    factionId: 'null_walkers',
    summary: 'Join the Null Walkers to tune Voidfall’s gravity currents for glider traversal.',
    rewardXp: 340,
    rewardShards: 90,
    rewardScrap: 65,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Kira at Floating Monolith Camp', regionId: 'voidfall_null_camp', triggerKind: 'talk_region_npc', hint: 'Travel southeast to the suspended camp.' },
      { id: 's2', title: 'Tune the Unbound Phase Beacon', regionId: 'voidfall_null_camp', triggerKind: 'activate_site', hint: 'Activate the Null Walkers beacon [E].' },
    ],
  },
  {
    id: 'q_voidfall_meridian',
    worldId: 'voidfall',
    category: 'exploration_mystery',
    title: 'The Stopped Clock',
    giver: 'Time Echo',
    summary: 'Stabilize the frozen Chrono-Anchor Obelisk in the Shattered Meridian Ruins.',
    rewardXp: 300,
    rewardShards: 85,
    rewardScrap: 55,
    steps: [
      { id: 's1', title: 'Stabilize the Time-Echo Obelisk', regionId: 'voidfall_shattered_clock', triggerKind: 'activate_site', hint: 'Explore the northeast Shattered Meridian Ruins.' },
    ],
  },

  // ----- VOIDFALL ACT II: THE NAME IN THE STATIC -----
  {
    id: 'q_voidfall_name_static',
    worldId: 'voidfall',
    category: 'main_arc',
    title: 'The Name in the Static',
    giver: 'Wren Halden, the Cartographer',
    factionId: 'null_walkers',
    summary:
      'The Cartographer has walked every branch of Voidfall and found the same destination in each: a house, and a name Julian Vane is trying to reach. Read the Unwritten Map at The Halfway House.',
    rewardXp: 540,
    rewardShards: 120,
    rewardScrap: 85,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Wren Halden at The Halfway House', regionId: 'voidfall_halfway_house', triggerKind: 'talk_region_npc', hint: 'Drift to the southern edge of the basin — The Halfway House [M for Map].' },
      { id: 's2', title: 'Read the Unwritten Map', regionId: 'voidfall_halfway_house', triggerKind: 'activate_site', hint: 'Study the map frame beside the waystation [E].' },
    ],
  },

  // ===================== WORLD 6: EXTINCTION =====================
  {
    id: 'q_extinction_origin',
    worldId: 'extinction',
    category: 'main_arc',
    title: 'Roots of the Symbiote',
    giver: 'Herbalist Sora',
    factionId: 'symbiosis_commune',
    summary: 'Discover the biological bridge between Fracture energy and the Symbiote inside the Sub-Root Specimen Vault.',
    rewardXp: 460,
    rewardShards: 115,
    rewardScrap: 80,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Speak with Herbalist Sora at Canopy Tree-Haven', regionId: 'extinction_canopy_haven', triggerKind: 'talk_region_npc', hint: 'Visit Canopy Tree-Haven in the southwest.' },
      { id: 's2', title: 'Analyze Specimen Zero in the Sub-Root Vault', regionId: 'extinction_root_vault', triggerKind: 'activate_site', hint: 'Explore the northwest Sub-Root Specimen Vault.' },
      { id: 's3', title: 'Harvest Stabilized Symbiosis Sap', regionId: 'extinction_canopy_haven', triggerKind: 'activate_site', hint: 'Return to Canopy Haven sanctuary [E].' },
    ],
  },
  {
    id: 'q_extinction_antigen',
    worldId: 'extinction',
    category: 'faction_story',
    title: 'Firebreak Formula',
    giver: 'Dr. Marcus Bell',
    factionId: 'biocontainment_corps',
    summary: 'Help Dr. Bell sequence a clean human antigen at the Overgrown Helix Bio-Lab.',
    rewardXp: 360,
    rewardShards: 90,
    rewardScrap: 85,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Dr. Marcus Bell at the Overgrown Bio-Lab', regionId: 'extinction_helix_biolab', triggerKind: 'talk_region_npc', hint: 'Head southeast to the vine-covered glass lab.' },
      { id: 's2', title: 'Run the Containment Sequencer', regionId: 'extinction_helix_biolab', triggerKind: 'activate_site', hint: 'Activate the lab sequencer console [E].' },
    ],
  },
  {
    id: 'q_extinction_predators',
    worldId: 'extinction',
    category: 'exploration_mystery',
    title: 'Territory of the Apex',
    giver: 'Ranger Beacon',
    summary: 'Chart mutated wildlife corridors across the Emerald Hunting Grounds.',
    rewardXp: 300,
    rewardShards: 80,
    rewardScrap: 65,
    steps: [
      { id: 's1', title: 'Activate the Wildlife Tracking Beacon', regionId: 'extinction_apex_hunting_grounds', triggerKind: 'activate_site', hint: 'Explore the northeast hunting valley.' },
    ],
  },

  // ----- EXTINCTION ACT II: THE GARDEN'S VERDICT -----
  {
    id: 'q_extinction_garden_verdict',
    worldId: 'extinction',
    category: 'main_arc',
    title: 'The Garden’s Verdict',
    giver: 'Gardener Teni',
    factionId: 'symbiosis_commune',
    summary:
      'In the Rotbloom Nursery, Gardener Teni guards the oldest voice of the Symbiote — the garden the species was bred to heal, before Vane stole it. Restore the seed archive to quiet the grieving brood.',
    rewardXp: 570,
    rewardShards: 125,
    rewardScrap: 85,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Gardener Teni at the Rotbloom Nursery', regionId: 'extinction_rotbloom_nursery', triggerKind: 'talk_region_npc', hint: 'Follow the western treeline to the Rotbloom Nursery [M for Map].' },
      { id: 's2', title: 'Restore the Seed-Archive Termitarium', regionId: 'extinction_rotbloom_nursery', triggerKind: 'activate_site', hint: 'Wake the seed-archive console in the nursery [E].' },
    ],
  },

  // ===================== WORLD 7: WARFRONT =====================
  {
    id: 'q_warfront_conspiracy',
    worldId: 'warfront',
    category: 'main_arc',
    title: 'Puppet Strings of the Frontline',
    giver: 'Lt. Kane Mercer',
    factionId: 'free_vanguard_coalition',
    summary: 'Infiltrate the Subterranean War-Room Bunker and prove Julian Vane has been arming both sides to stall the Coalition.',
    rewardXp: 480,
    rewardShards: 120,
    rewardScrap: 95,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Coordinate with Lt. Kane Mercer at Forward Trench Bastion', regionId: 'warfront_vanguard_bastion', triggerKind: 'talk_region_npc', hint: 'Visit the Coalition trench bunker in the southwest.' },
      { id: 's2', title: 'Expose Architect 01’s War Orders in the Underground War-Room', regionId: 'warfront_command_bunker', triggerKind: 'activate_site', hint: 'Infiltrate the northwest Subterranean War-Room.' },
      { id: 's3', title: 'Broadcast Tactical Uplink to Allied Squads', regionId: 'warfront_vanguard_bastion', triggerKind: 'activate_site', hint: 'Return to Trench Bastion uplink [E].' },
    ],
  },
  {
    id: 'q_warfront_artillery',
    worldId: 'warfront',
    category: 'faction_story',
    title: 'Silence the Orbital Guns',
    giver: 'Gen. Viktor Krell',
    factionId: 'iron_syndicate',
    summary: 'Confront General Krell at the Armored Depot and shut down the orbital artillery grid threatening refugee convoys.',
    rewardXp: 380,
    rewardShards: 95,
    rewardScrap: 110,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Parley with Gen. Viktor Krell at Armored Depot', regionId: 'warfront_syndicate_depot', triggerKind: 'talk_region_npc', hint: 'Approach the southeast Iron Syndicate Depot.' },
      { id: 's2', title: 'Disable the Orbital Artillery Grid', regionId: 'warfront_syndicate_depot', triggerKind: 'activate_site', hint: 'Override the depot artillery battery [E].' },
    ],
  },
  {
    id: 'q_warfront_dropship',
    worldId: 'warfront',
    category: 'exploration_mystery',
    title: 'Black-Box of Squadron Nine',
    giver: 'Mara Okafor',
    summary: 'Recover the flight recorder from the downed Vanguard dropship on Shattered Artillery Ridge.',
    rewardXp: 320,
    rewardShards: 85,
    rewardScrap: 75,
    steps: [
      { id: 's1', title: 'Recover Dropship Flight Recorder', regionId: 'warfront_no_mans_land', triggerKind: 'activate_site', hint: 'Cross northeast no-man’s-land to the wreck.' },
    ],
  },

  // ----- WARFRONT ACT II: THE QUIET ARMISTICE -----
  {
    id: 'q_warfront_quiet_armistice',
    worldId: 'warfront',
    category: 'main_arc',
    title: 'The Quiet Armistice',
    giver: 'Field Marshal Ren Alvarez',
    factionId: 'free_vanguard_coalition',
    summary:
      'Field Marshal Ren Alvarez uncovered the forged orders that started the war on Warfront. Broadcast the proof from the Cinder Accord Bridge and stop the fighting for good.',
    rewardXp: 600,
    rewardShards: 130,
    rewardScrap: 90,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Meet Field Marshal Ren Alvarez at Cinder Accord Bridge', regionId: 'warfront_cinder_bridge', triggerKind: 'talk_region_npc', hint: 'Push to the western flank — Cinder Accord Bridge [M for Map].' },
      { id: 's2', title: 'Broadcast the Forged Orders from the Armistice Relay', regionId: 'warfront_cinder_bridge', triggerKind: 'activate_site', hint: 'Transmit from the armistice relay console on the bridge [E].' },
    ],
  },

  // ===================== WORLD 8: SINGULARITY =====================
  {
    id: 'q_singularity_truth',
    worldId: 'singularity',
    category: 'main_arc',
    title: 'The Final Equation',
    giver: 'Cmdr. Elias Vance',
    factionId: 'haven_alliance',
    summary: 'Rally your allies from all seven dimensions, uncover Elena Vane’s unsent message, and decode the true origin of the Fracture before confronting Dr. Julian Vane.',
    rewardXp: 600,
    rewardShards: 180,
    rewardScrap: 120,
    factionRepGain: 45,
    steps: [
      { id: 's1', title: 'Rally the Allied Front with Commander Elias Vance', regionId: 'singularity_allied_staging', triggerKind: 'talk_region_npc', hint: 'Meet Elias at the southwest Allied Staging Camp.' },
      { id: 's2', title: 'Listen to Julian’s Unsent Message in Chamber Zero Hall', regionId: 'singularity_helix_archive', triggerKind: 'activate_site', hint: 'Visit Chamber Zero Reconstruction Hall in the southeast.' },
      { id: 's3', title: 'Decode the True Origin of the Fracture in First-Seam Vault', regionId: 'singularity_first_seam_vault', triggerKind: 'activate_site', hint: 'Descend into the northwest Underground First-Seam Vault.' },
    ],
  },
  {
    id: 'q_singularity_allies',
    worldId: 'singularity',
    category: 'faction_story',
    title: 'Echoes of Seven Worlds',
    giver: 'Allied Coalition',
    factionId: 'haven_alliance',
    summary: 'Raise the Allied Convergence Banner to draw power and supplies from every faction you befriended across the campaign.',
    rewardXp: 420,
    rewardShards: 130,
    rewardScrap: 100,
    factionRepGain: 40,
    steps: [
      { id: 's1', title: 'Raise the Allied Convergence Rally Banner', regionId: 'singularity_allied_staging', triggerKind: 'activate_site', hint: 'Activate the banner at Allied Staging Camp [E].' },
    ],
  },
  {
    id: 'q_singularity_horizon',
    worldId: 'singularity',
    category: 'exploration_mystery',
    title: 'Where Eight Skies Meet',
    giver: 'Dr. Lyra Chen',
    summary: 'Calibrate the Dimensional Harmonic Lens atop Eight-Horizon Overlook Spire to weaken The Chorus’s final storm.',
    rewardXp: 380,
    rewardShards: 120,
    rewardScrap: 80,
    steps: [
      { id: 's1', title: 'Calibrate the Final Stabilizer Lens', regionId: 'singularity_horizon_spire', triggerKind: 'activate_site', hint: 'Climb to the northeast Horizon Spire.' },
    ],
  },

  // ----- SINGULARITY ACT II: THE UNBROKEN ROOM -----
  {
    id: 'q_singularity_unbroken_room',
    worldId: 'singularity',
    category: 'main_arc',
    title: 'The Unbroken Room',
    giver: 'Resonant Elena Vane (Memory)',
    factionId: 'haven_alliance',
    summary:
      'A residual memory of Elena Vane keeps the Unbroken Room — the one place the Fracture never touched. Read the Seam Witness record to understand what Julian Vane is really fighting for before the Convergence.',
    rewardXp: 650,
    rewardShards: 140,
    rewardScrap: 95,
    factionRepGain: 35,
    steps: [
      { id: 's1', title: 'Enter The Unbroken Room and speak with the Resonant Memory', regionId: 'singularity_unbroken_room', triggerKind: 'talk_region_npc', hint: 'Walk to the sunlit room at the southern edge of the Convergence [M for Map].' },
      { id: 's2', title: 'View the Seam Witness Record', regionId: 'singularity_unbroken_room', triggerKind: 'activate_site', hint: 'Open the Seam Witness Console beside Elena’s memory [E].' },
    ],
  },
];

export function getQuestsForWorld(worldId: PlayableDimensionId): OpenWorldQuestDef[] {
  return OPEN_WORLD_QUESTS.filter((q) => q.worldId === worldId);
}

export function getActiveStepForQuest(
  quest: OpenWorldQuestDef,
  completedQuests: string[],
  questStepProgress: Record<string, number>
): OpenWorldQuestStep | null {
  if (completedQuests.includes(quest.id)) return null;
  const idx = questStepProgress[quest.id] ?? 0;
  return quest.steps[idx] ?? null;
}

export interface QuestAdvanceResult {
  progressedQuests: Array<{
    quest: OpenWorldQuestDef;
    completed: boolean;
    stepTitle: string;
  }>;
}

export function tryAdvanceOpenWorldQuests(
  worldId: PlayableDimensionId,
  regionId: string,
  triggerKind: OpenWorldQuestStep['triggerKind'],
  completedQuests: string[],
  questStepProgress: Record<string, number>
): QuestAdvanceResult {
  const progressedQuests: QuestAdvanceResult['progressedQuests'] = [];
  for (const q of OPEN_WORLD_QUESTS) {
    if (q.worldId !== worldId) continue;
    if (completedQuests.includes(q.id)) continue;
    const stepIdx = questStepProgress[q.id] ?? 0;
    const step = q.steps[stepIdx];
    if (!step) continue;
    if (step.regionId === regionId && step.triggerKind === triggerKind) {
      const nextIdx = stepIdx + 1;
      questStepProgress[q.id] = nextIdx;
      const completed = nextIdx >= q.steps.length;
      if (completed) {
        completedQuests.push(q.id);
      }
      progressedQuests.push({ quest: q, completed, stepTitle: step.title });
    }
  }
  return { progressedQuests };
}
