## Version 3.0.23 wiki and changelog audit

The in-game changelog now includes versions 3.0.21–3.0.23, marked Unreleased until reviewed. The current wiki and Veil/Oblivion tooltips no longer claim that entering Void locks Apotheosis, that the Tower has 100 floors, that permanent upgrades reset, or that Apotheosis awards a single Plasmid. The removed Hell Abyss buff buildings and Void Construct mode are no longer described as current content.

Added reference sections for shops, Eclipse/Pyramid progression, ARPA housing and routes, power sources, species, save tools and achievement progress. Shop costs and caps, Tower floor counts, power output and Skilled Run tier tables read the game definitions. The reset introduction counts all 17 endings. The species wiki has names and evolution help for the new genera, and the retired Grand Hotel is omitted from the current ARPA project catalog.

The reward audit found a functional mismatch too. Apotheosis still fell through to the original fallback constants, so its advertised Phage reward was zero. It now shares Ascension base constants before its existing extra Apotheosis multipliers. Explicit calculator inputs now use the same effective-star and Plasmid-cap scaling as the game. A combined Apotheosis calculator estimates all four rewards. Regression checks compare live and explicit-input results at all ten star levels in four universes and require positive Phage.

Older development notes below are historical. Use the current wiki for present rules. No deployment is included.

## Version 3.0.22 verification follow-up

Additional testing found and repaired the following failures.

- Repeated single-soldier reinforcements bypassed the arena's figure limit. Identically equipped, healthy reinforcements now share existing squads after the limit, retaining troop and HP totals while keeping wounded and differently equipped troops separate.
- Snowball battles could return soldiers above garrison capacity. Expedition losses were missing from death accounting. Returns are capped, and expedition casualties are counted once.
- Restarting a legacy Void save could leave a live Abyss arena and strand its deployed soldiers. Migration now recalls the expedition, removes its arena, resets run-specific Void research and structures, and preserves permanent rewards. Running the migration again leaves new progress intact.
- ARPA construction bypassed the Architect construction budget and combat-only income ledger. Successful ARPA segments now consume construction budget, purchases stop at the limit, and unpaid positive resource changes cannot fund ARPA purchases.
- The custom-race score still included stored expansion genes during Skilled Runs. Those inherited points are now suspended too.
- Cleaned saves could retain unsupported ancestor names, genera and queued ARPA projects. These references now convert to original-game equivalents or are removed.
- Responses or failures from an old seasonal boss request could overwrite the new season's state. Stale responses are ignored, and the next season can synchronize immediately. Tests cover duplicate reward checks and casualty accounting without contacting the live shared counter.
- Save slots raised an error because the status-message helper was missing. The helper is imported, names are editable inline, and storage failures are reported. Slot tests preserve a backup before load and cover cancellation and empty slots.

See [TESTING.md](TESTING.md) for reproducible checks, measured performance and the limits of this verification. Source and built game/wiki are included for review. No deployment was performed.

## Version 3.0.21

This update adds the requested progression systems and repairs the expansion's combat, performance, UI, and save flows.

- Three Human-only Skilled Runs, each with five difficulty settings. Storage and campaign runs finish at Bioseed. Architect finishes at MAD within a lifetime construction budget. Campaign has ten stages, captured recruits, fixed rival order, and combat-only supplies. Existing prestige, achievements, genes, Blood upgrades and Pillars are suspended and restored after the run. Field Archives provide an additional Knowledge storage option.
- Every native playable genus has five species, excluding hybrids, custom races, and special scenario species. Crystalline and Aetheric are new genera. New species have functional traits and achievements. Admin trait level five and unlimited laboratory genes are supported outside Skilled Runs.
- Eclipse Stones and Fortress Seals buy permanent upgrades in ARPA Genetics. Champion housing and cost creep constrain Endless Ascent. Eclipse progression requires research and Temple buildings, and Pharaoh reset requires a completed third Pyramid depth. Abyss has paired minibosses on floors ending in five and a boss every tenth floor.
- Oblivion has a longer building and research sequence with story messages. Legacy saves at the old ending restart the Void progression and receive the Blessed Essence needed for Apotheosis. Apotheosis remains available after entering Void. New alternative-path research and buildings distinguish Abyssal and Pilgrim progression. New wind, orbital, stellar, and Hell generators supply MW.
- Dungeon simulation follows the current time speed while visuals render independently. World boss combat uses real time, displays shared HP, loses soldiers, retries network checks, scales without the old tier cap, and awards small permanent bonuses plus participant rewards. Returning expedition, Tower, and boss troops respect garrison capacity.
- Lite mode automatically defaults on for ChromeOS and can be changed manually. Pictures and combat canvases are removed while combat controls and the Pyramid maze remain usable. Animation controls, three named save slots, pet interaction, keyboard shortcuts, map regions, ARPA caps, housing, storage and route improvements are included.
- Achievement progress distinguishes the current and best prior runs, failed conditions and unavailable goals. Saved completion records backfill supported missed achievements. Permanent upgrades and milestones appear with Stats perks. The wiki documents custom resets and Skilled Runs.
- The save editor displays the original decoded save beside a selectable section, repairs accidentally removed fields and writes the edited code to browser storage. The cleaner restores suspended Skilled Run progress, converts unsupported species to Human, removes fork assets and clamps native traits to the original game's limits.

Validation

`npm test` runs focused regressions for dungeon simulation, Pyramid state, boss recall, tier progression, champion housing, permanent shops, Skilled Run isolation and income, all ten campaign stages, five species per genus, tier-five traits, and save cleaning. `npm run build` builds the game and wiki. The browser checks covered normal startup, editing/writing/reloading a save, starting a Human campaign run and winning combat, and importing a cleaned save into the original v1.4.10 game. The compatibility test used that game's original game code with the same dependency versions served locally because its CDN requests stalled.

Limits

Physical Chromebook performance, full end-to-end late-game balance, and live multiplayer synchronization still need playtesting. First-two admin eligibility now triggers at the new Oblivion ending using the existing counter/token integration. The counter provides no transactional, retry-safe allocation guarantee. A client-side save cannot conceal an admin marker from its owner. A trusted service is required for reliable global allocation. No live admin claims were consumed during testing.

## Historical implementation notes

These older notes describe earlier development copies and may name retired content or launch paths.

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
