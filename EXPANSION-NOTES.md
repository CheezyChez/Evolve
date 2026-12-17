# Evolve – Challenge Expansion (modified copy)

The original game is untouched in `Evolve-master`. Everything here is a copy with additions.

## How to play
Double-click **Play Evolve Challenges.command** (needs internet for the game's libraries).
Saves are separate from the online game. To bring your progress over: online game →
Settings → Export (base64 code) → here: Settings → Import. Export works the same way,
and new challenge/achievement data is included in the code.

## New challenges (Evolution stage, after challenge genes are unlocked)
| Challenge | Effect | Unlocked by | Completed by |
|---|---|---|---|
| Barren Soil | Food -40% | always | any reset (MAD+) |
| Red Tape | Knowledge costs x1.6 | always | Bioseed or higher |
| Cramped Quarters | Storage -40% | always | Bioseed or higher |
| Age of Gloom | Morale -10, morale cap -20 | first Bioseed | Black Hole or higher |
| Land Limit | Buildings use Land (see below) | Bioseed in Micro universe | Bioseed |
| Dark Ages (hard) | Knowledge x2.5, storage -25% | first Black Hole | Black Hole or higher |
| Doomsday Clock (hard) | Must finish within 2,000 days | first Ascension | Ascension or higher within 2,000 days |
| Total Collapse (hard) | Food -50%, storage -40%, taxes -40% | first Ascension | Ascension or higher |
| Hell's Siege (hard) | Army -40%, morale -15 | first Ascension | Demonic Infusion |
| Eden's Gate (very hard) | Knowledge x2, pop growth -50% | first Demonic Infusion | Apotheosis |
| The Gauntlet (achievement) | Barren Soil + Red Tape + Gloom + Cramped together | – | Bioseed or higher |

### Land Limit
- Every building uses Land based on what it is. Farms, quarries, lumber yards, freight yards,
  container ports, factories, universities and stadiums take 3. Most workplaces, military buildings
  and bigger homes take 2. Huts, sheds, libraries, temples, banks, wells and other small buildings take 1.
  Apartments take only 2 because they're dense housing.
- Takes no Land: actions (gathering, crafting horseshoes), event structures, wish-granted wonders,
  ships/drones/vehicles, swarm satellites, and multi-part mega projects (World Collider, Mass Relay,
  AI Super Core, terraformer, Jump Gate, etc.).
- Homeworld Land depends on biome, orbit length and planet traits. Buy +8 Land at a time
  (City -> Purchase Land): 20,000 Money, x1.1 more each purchase. Or win it in battle (up to 500;
  2/4/7/11/16 Land per victory by tactic, occupying a rival gives 60). Races with **Unified** start with all 500.
- **Land Reclamation** ARPA project (Physics tab, only during this challenge): +20 homeworld Land per
  completion. Costs $2M, 600k Stone, 250k Cement, 200k Iron, 150k Steel, x1.08 per completion (like Railway).
- **Demolition Mode** (City tab toggle): while ON, clicking a building in the city or space tears one
  down for a flat $100, no resources back. Smelters, factories, foundries, freight yards, container
  ports, garages and the banquet hall can't be demolished (their assignments would break).
- The challenge button shows a red warning if you have fewer than 1,000 Plasmids (or Anti-Plasmids),
  or if the No Plasmids gene is on.
- Every place in the solar system (orbit, moon, red planet, hell planet, sun, gas giant, gas moon,
  belt, dwarf planet, and the outer True Path worlds) has its own Land based on its size (60 + 200 x size natural, up to
  300 + 2400 x size more to claim), and a "Claim Land" button: +5 Land, 20,000 Money, x1.1 more each claim, up to that place's limit.
- Interstellar and beyond are not limited.

## New challenge genes (10 DNA toggles) and 9 star levels
Slow Breeding (pop growth -50%), Weak Army (army -25%), Tax Evasion (taxes -30%), Dull Minds (Knowledge costs +25%), **Trial of the Gods** (available to everyone with challenge genes; the Divine-star gene and the hardest gene in the game; turning it on switches on every other gene, and turning any of them off ends the Trial; only Divine (10-star) achievements count -- all other perks and Mastery are off, so the first Trial has no perks; other achievements are hidden during the run and return at the next reset; all build costs +50%, Knowledge x2, storage -50%, food -40%, taxes -40%, army -30%, pop growth -30%, max morale -25).
Each adds a star level, like the original genes: up to **10 stars** (Basic, Plain, Bronze, Silver, Gold,
Platinum, Diamond, Mythic, Cosmic, **Divine**), with new star colors for 6-10.
- Stars 6-10 count toward Mastery (the original counted at most 5 per achievement).
- Original perks scale with star level, so they also grow at 6-10 stars.
- The Plasmid cap on resets, Pillars and Blood Stones still count at most 5 stars (those systems break or get absurd above 5).

## Perks for the new achievements (per star; stars above 5 count double, so 10 stars = 15x)
Dust Bowl +1% food, Paperwork Complete -1% Knowledge costs, Tetris Master +1% storage, Silver Lining +1 max morale,
Manifest Destiny +1% taxes, The Gauntlet +1% food/storage/taxes, Renaissance -2% Knowledge costs,
Beat the Clock +2% pop growth, From the Ashes +2% storage, Hell Walker +3% army, Gatekeeper +3% pop growth and +1 max morale.

## Wiki
wiki.html -> Gameplay -> Challenges -> "Expansion Challenges" section. Perks, the Land Reclamation project and
the new buildings also appear on their normal wiki pages.

## Infinite upgrades (main game, City tab → Science)
Appear once you have the resources. Each level costs 60% more. Reset with your civilization.
Quantum Storage Lattice (+1% storage), Hyperspace Granary (+2% food), Galactic Treasury (+2% taxes),
Archive of Ages (-1% Knowledge costs, multiplicative), Eternal War Forge (+2% army),
Fertility Matrix (+3% pop growth), Soul Resonator (+1% max morale).

## Rebuilding after code changes
Source is in `src/`. Build with esbuild 0.25 (`node buildEvolve.js` with esbuild installed).


## Completion rules (updated)
Goal-based (completed mid-run, no reset; the penalty is lifted once the goal is reached):
- Barren Soil: have 150 citizens at once.
- Red Tape: reach 1,000,000 maximum Knowledge.
- Cramped Quarters: build 50 Sheds.

Single reset only (a higher reset no longer counts):
- Age of Gloom, Dark Ages: Black Hole.
- Land Limit, The Gauntlet: Bioseed (Gauntlet still counts challenges finished mid-run by their goal).
- Total Collapse: Ascension. Doomsday: Ascension within 2,000 days.
- Hell Siege: Demonic Infusion. Eden's Gate: Apotheosis.
Only resets every run can reach are used (Vacuum Collapse, Terraform and the True Path endings are not).

## Keeping challenges possible
- Trial of the Gods starts with at least 500 maximum Knowledge.
- Knowledge safety net: when Knowledge penalties push a research above your current maximum Knowledge but its normal cost fits, it costs exactly your maximum instead (you still have to fill up).
- Food penalties only reduce the surplus above what your population eats (never starvation).
- Stacked penalty limits: storage x0.3, food x0.35, army x0.4, taxes x0.3, growth x0.3, Knowledge costs x5.
- The cost safety net covers every capped resource: if penalties (higher costs or lower storage) push a cost above your current maximum but it would fit without them, it costs exactly your maximum.

## Version 2.0.1
- Version is now 2.0.1 (in-game changelog lists everything).
- Prestige requirements (Plasmids + Anti-Plasmids owned): Gauntlet 500, Land Limit 1,000, Dark Ages 1,000, Total Collapse 2,500, Doomsday 2,500, Hell Siege 5,000, Eden's Gate 10,000, Trial of the Gods 25,000. Below the requirement the safety nets are off (food surplus rule, penalty limits, cost cap), so the challenge can be impossible.
- Reset reward multiplier (challenge_multiplier) extended past 5 stars: x1.7, x2, x2.35, x2.75, x3.25 (heavy universe bonus up to x1.5).

## God Stones (Trial of the Gods)
- src/godstones.js. State in global.race.gods {unlocked, stones, earned, set, up{}} (per run, saved in the save code).
- Trial tab = main tab index 9 (after the hidden Hell Observation tab), visible via global.settings.showTrial while divine_trial is active.
- Awaken the Altar: 400 Knowledge + $500. 10 quest sets (citizens / max Knowledge / one building), 1 stone each.
- Blessings (5 levels, 1 stone each): Wisdom (Knowledge x2 -> x1), Prosperity (build +50% -> 0), Plenty (storage -50% -> 0), Harvest (food -40% -> 0), Tribute (taxes -40% -> 0), Valor (army -30% -> 0), Fertility (growth -30% -> 0), Spirit (max morale -25 -> 0).

## Version 2.0.2
- perkRank(a) (functions.js): original star perks Blackhole, Trade, Creator, Mass Extinction, Explorer, Miner's Dream, Whitehole, Heavyweight, Anarchist, Ascended, Soul Sponge, Nightmare, Gladiator: ranks 1-5 as original, 6-9 = 5, 10 stars = rank 7. Used at every perk-effect read (37 sites) and in their perk descriptions. Universe-count code in actions.js (~line 1034) and harmonyEffect keep raw levels.
- Scenario achievements (scenarioAchieves) get their rank from origAlevel(): original genes only, max 5.
- perkLvl (new challenge perks): min(l,5), +5 at 10 stars (double).
- Version 2.0.2; the version popup changelog shows all 2.x versions in a scrollable box.

## Time Speed (Settings)
- Settings → Time Speed: Off (1x) or 2x–10x. A chosen speed lasts forever while the game is open, and it overrides offline accelerated time. Banked offline time is saved for when the speed is set back to Off.
- 2x is free. Each faster speed is bought once with Plasmids (Anti-Plasmids in the Antimatter universe) and stays unlocked through resets: 3x 50, 4x 500, 5x 5,000, 6x 10,000, 7x 25,000, 8x 50,000, 9x 100,000, 10x 500,000.
- Saved in `settings.tspeed` and `stats.tspeed_max`. Code: `tspeed*` in src/functions.js, used by `loopTimers()`.

## Map tab
- New main tab, "Map" (src/civmap.js, tab index 10). Overview star map, plus a home-planet view that sorts city buildings into sectors (Residential, Commercial, Trade, Science, Industrial, Utility, Military, Outskirts). There are also sub-tabs for Space, Interstellar, Andromeda, Hell, Tau Ceti and Eden, each split by planet or region.
- Counts update live. The map redraws once a game day when a new kind of building or region appears.
- Save Editor (save-editor.html, linked in the bottom bar next to Wiki): decodes an LZ-String Base64 export, edits prestige/resources/raw JSON, re-encodes.

## Version 2.1.0 (src/expansion2.js)
- Trial of the Gods: trialUnlocked() always true.
- Scenarios (exScenarios, 's' type in advancedChallengeList, exclusive with the others): plague (growth x0.4, food x0.8, citizens die; Black Hole), endless_night (food x0.5, storage x0.8, morale cap -15; Ascension), iron_rule (tax x0.5, army x0.7, Knowledge x1.5; Demonic Infusion), last_light (build costs x1.3, Knowledge x2, storage x0.6, growth x0.6; Extinction).
- Alternative paths: abyssal_path (interstellar-/galaxy- costs x2, Abyss early + cheap, Abyss buildings cap x2 / +50%, Abyssal Throne 40 seg -> Claim the Abyss = 'abyssal' reset), pilgrim_path (portal- costs x2 except Abyss, no Breach, Gardens at elysium 1, Garden buildings cap x2 / +50%, Stairway to Heaven 40 seg -> Transcend = 'transcend' reset). exPathAdjust in adjustCosts.
- Resets: exReset(type) in resets.js; gains in exResetGains (extinction / abyssal / transcend). Stats: extinction, ex_abyssal, ex_transcend.
- Hell: prtl_abyss region (settings.portal.abyss, tech abyss 1-3), mission in prtl_fortress. Eden: eden_gardens (settings.eden.gardens, tech gardens 1-2), mission in eden_elysium.
- Oblivion: obl_threshold/obl_wastes/obl_heart regions inside edenicModules (stored in global.eden), rendered by renderOblivion() into spaceTabs 8 (#oblivion, settings.showOblivion). breach_veil in eden_palace (palace 5) sets tech oblivion 1; apotheosis condition needs !tech.oblivion. Doom Engine 50 segments -> oblivion 4 -> Extinction.
- Bonuses: exBonus(kind) (perks, milestones, buildings) multiplied into expMod; exPenalty(kind) for scenarios; exMoraleBonus in morale cap; exRewardMult in challenge_multiplier.
- Stars: pr_gain = exStarGain(alevel) (5 + 0.4 per star above 5); plasmid cap uses exCapStars.
- Milestones: exMilestones (computed from stats, so permanent), shown at the bottom of the Perks tab and in the wiki; off during Trial of the Gods.
- Race lab: stats.ex_genes +1 per Ascension/Apotheosis (expansionChallengeCheck), added in calcGenomeScore, shown in the lab header.
- Battle modes (src/exbattle.js): send any number of free soldiers (garrisonSize - wounded); damage = armyRating(n,'army'), carries over between levels; enemy HP = hpBase * growth^(level-1), x2.5 every 25th level, tower floor 100 boss x8. Deaths = n * lethal * clamp(HP/strength) * random. Auto-send once per long loop (exBattleTick). State in global.portal.ex_mode_tower / global.eden.ex_mode_ascent / ex_mode_void. Bonuses via exHooks.modeBonus.
- Tower of Hell: prtl_tower region (settings.portal.tower, research ex_tower -> hell_tower 1). Killing the Tower Lord (floor 100) -> hell_tower 2, stats.ex_tower++, achievement tower_conqueror, tower_summit building (one per run).
- Endless modes: eden_ascent region (research ex_eternal_bloom -> tech bloom, settings.eden.ascent) and obl_void region (research ex_endless_descent -> tech descent, settings.eden.void). Best levels in stats.ex_best_ascent / ex_best_void feed milestones.
- Research (tech.js, end of techs): ex_abyss, ex_abyss_deep, ex_brimstone_alloys (abyss_up), ex_tower, ex_gardens, ex_seraphic_hymns (garden_up), ex_eternal_bloom, ex_veil (breach needs veil 1), ex_endless_descent, ex_void_harmonics (obl_up). The old Abyss/Gardens missions were removed.
- Battle scenes: startScene() in exbattle.js draws an animated canvas (units charge, sparks, fallen units fade, enemy flashes/bursts when beaten; boss is bigger with a crown). Every mode panel has one; the original Spire region shows spireScene() (mechs shooting the floor guardian, HP = 100 - spire.progress).
- Units: tower and conquest use soldiers. ascent uses Radiant Champions, void uses Void Constructs (exUnits: summoned with resources, stored in the mode state as units, stronger by +10% per related building and x1.5 with the upgrade research; each Cradle of Souls / Void Anchor adds one unit per long loop).
- Fortress Conquest: eden_conquest region (research ex_conquest -> tech conquest, settings.eden.conquest), endless, soldiers; record stats.ex_best_conquest (Eden Warlord/Emperor milestones).
- Events tab (src/exevent.js, main tab 11): date from the server's HTTP Date header (HEAD request to the page itself), offline = no event. Christmas in December: global.stats.ex_event {canes, perks (limited, until Jan 1 UTC), ornaments (+1% rewards, max 3), stocking/present}. Bonuses via exHooks.eventBonus. Achievement xmas_spirit at 1,000 spent.
