# Evolve verification

Run `npm test` and `npm run build` from this directory.

## Automated checks

Eight regression suites exercise production modules or production functions with isolated state, UI and network boundaries.

- Permanent shop costs, challenge exclusions, Spire selection without Blood Stones, unlimited tier progression and champion housing.
- Skilled Run prestige isolation and restoration, construction limits, captured combat supplies through ten stages, new species counts, native and expansion tier-five trait values, and gene-point exclusion.
- Actual Pyramid room completion and return to the maze, stale room callbacks, third-depth Pharaoh requirements, conservation of reinforced soldiers and HP, expedition returns and casualty accounting.
- Legacy Void migration with an active deployed army, removal of the old arena and run-specific research, preserved shards, returned Blessed Essence and idempotent reload.
- Registered power-generator actions, output and counts, Eclipse floor/building research gates, and alternative-path research prerequisites.
- Actual ARPA purchase functions at a construction limit, combat-income enforcement, capped-project completion and repeat attempts.
- Mocked boss network requests with delayed old-season success/failure, single outstanding request, participant versus observer rewards, duplicate reward checks, and deployed attrition.
- Save-slot naming, save/load round trip, preservation of the current game as a backup, cancellation, empty slots, name limits and storage failures.
- Save cleaning with unsupported active species, ancestors, genera, traits and queued ARPA projects, including restoration of sealed Skilled Run prestige and maximum achievement ranks.

- Wiki references read the actual shop, power, Tower and challenge definitions, with coverage for every displayed localization key. The latest changelog must match the source version. Live and calculator Apotheosis results match at all ten stars in Standard, Micro, Antimatter and Heavy universes; all produce positive Phage.

- The complete production building renderer initializes all eight expansion structures before binding, preserves owned counts and power settings, respects path gates, and continues from Alpha Centauri into later Interstellar regions.

- Events redraws retain only the current view’s timers and reject stale queued callbacks. Arena summaries respect their frame cap in Lite, hidden and animation-disabled modes; detached canvases stop scheduling, and unavailable 2D contexts retain text summaries. New building tooltips use live modifiers while wiki values remain unmodified.

## Browser observations

The new session used an isolated localhost origin, leaving existing user saves untouched. It verified startup at version 3.0.22, ordinary Sentience, an old-ending Void fixture with a deployed Abyss army, the migration story message and restored Blessed Essence, 10x speed in Lite mode, hidden SVG artwork, Temple building counts on the Hell map, and saving/loading a named slot after the browser-discovered missing-import fix. The repaired slot operation produced its success message and retained its name after load, with no new browser errors. Earlier error entries remained in the browser's historical log.

The preceding session also imported a cleaned save into the original v1.4.10 game and exercised a Human campaign victory through the normal controls.

The 3.0.23 browser audit checked the current Challenges reference, changelog, reset count, new-genus species labels and combined Apotheosis widget without console errors. At ten stars the widget displayed 343 Supercoiled Plasmids and 14 Harmony in Standard, and 49 Supercoiled Plasmids and 3.5 Harmony in Micro; Phage was positive. A wiki achievement-message initialization error found during the first pass was fixed and rechecked in a fresh tab.

The 3.0.24 browser audit reproduced the reported 3.0.23 failure using an isolated Human save without the new structure entries: only Alpha Centauri rendered, header bindings remained raw, and the console reported a missing `on` field. The rebuilt game loaded that same fixture with Alpha Centauri, Proxima Centauri, Helix Nebula, Neutron Star, Black Hole and Sirius visible, a working Stellar Collector, and no console errors. Repeated reloads passed. A second fixture retained seven collectors with three powered; its power controls and reload preserved those values. City Wind Farm and System views also rendered without errors. These fixtures do not replace validation against the user’s exact save.

The 3.0.25 browser audit loaded an isolated advanced save, displayed all six Interstellar regions, switched repeatedly between Events and Civilization, and toggled battle animations off and on without console errors. With animations disabled, both event canvases were hidden and their status summaries remained available. Automated scheduling tests reproduce the old leaks: 21 Events redraws previously retained 42 refresh intervals; the fix retains two. At 60 simulated animation frames per second, the old Lite summary code performed 53 updates in one second; the repaired summary respects its 8 Hz cap. Simulation timing and combat conservation remain covered by the existing suites.

## Arena stress measurement

`node tests/arena-benchmark.cjs` reproduces the stress scenario: add 500 identical reinforcements individually, add 30 opponents, then simulate twenty accelerated ticks. Before the fix it retained 500 allied figures and took approximately 3,984 ms. Immediately after the fix it retained 48 figures representing the same 500 soldiers and took approximately 232 ms on the same Mac. These are individual local measurements, not a Chromebook FPS or general game-speed guarantee.

## Remaining validation limits

Physical Chromebook performance, a complete late-game playthrough, challenge balance across every difficulty, live multiplayer behavior and reliable global first-two admin allocation have not been established. Shared-counter tests use mocked responses and do not consume admin claims or send damage to the live boss. Existing token/seal protections are unchanged by this follow-up. Source and generated builds are included for review. No deployment was performed.
