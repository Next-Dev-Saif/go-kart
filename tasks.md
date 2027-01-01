# Racing refinement plan

Updated: 2027-01-01

## Combat revision 4
- [ ] Restore classic pickups and specials, keep the missile dive, and add moving shots, impacts and counterplay. Update training, AI, multiplayer and replay. Syntax checks only.

## Direct combat controls
- [x] Afterburn Gates and Frost Wake now activate directly. Updated bot decisions, removed the Z/Ctrl charge input and gauges, and replaced the opening drill with steering practice. Preserved normal cornering and the existing replay format.
- [x] Syntax parsing passed for edited TypeScript, TSX and CSS. No tests, type check, build or browser run.

## Trackside greeters and signage
- [x] Adapted the five player characters into [shared greeter models](public/models/tandem/README.md) with player textures, clothing tints and baked wave poses. Added trackside terraces, barriers and focus-based animation across all seven maps.
- [x] Reworked driver signs with kart previews, names and abilities for all eight drivers. Added a separate wide layout for course names and remaining distance. Angled boards toward approaching racers and added deck supports.
- [x] TypeScript and Blender script syntax passed. No automated tests, type check, browser run or build.
- [ ] Manual review pending for crowd poses, texture alignment, sign readability at speed, and frame rate in the focus sphere.

## Combat rollout, revision 3
- [x] Implemented Smoke Canister, Magnetic Snare, Air Cannon, Pit Drone, two-charge Nitro and dodgeable missile dives. Added Burst Lance, Rebound Plate, Ghost Convoy, Draft Sling, Afterburn Gates, Split Salvo and Frost Wake.
- [x] Added three [CC0 props](public/models/combat/CREDITS.md), updated HUD controls, previews, bot decisions and training drills. Added room validation, one-use plate deflection and replay reconstruction for the new actions.
- [x] Syntax parsing passed for changed combat TS and TSX files. No automated tests, type check, build or browser run.
- [ ] Manual review pending for lane warnings, defense ordering, direct activation, online latency, performance and replay seeks. See [combat plan](Weapons-and-Abilities-Plan.md).

## First playable combat set
- [x] Implemented Interceptor Drone, Skip Disc and Rail Return with [CC0 props](public/models/combat/CREDITS.md), new launch cues, bot decisions, pickup weights and training drills. Retained inventory slot IDs for older recordings and added separate combat revision 2 flight events.
- [x] Added server-side one-use interception, client-owned disc and rail collisions, and flight reconstruction on replay seeks. Syntax-only parsing passed for the edited TS and TSX files. No tests, type check, build or browser run for this pass.
- [ ] Manual driving review pending per the [rollout plan](Weapons-and-Abilities-Plan.md). Check one save against a twin salvo, skipping a trap before a disc hit, catching versus missing the banked blade, and replay seeks.

## Roadside scenery and combat planning

- [x] Added terrain grounding, denser placement, distance budgets and cloud banks across seven maps.
- [x] Replaced crossed foliage cards and procedural trees with five textured CC0 models. [Asset sources and Blender reductions](public/models/trees/CREDITS.md) document the three mesh levels. The renderer caches models for races and map previews. Midnight Horizon keeps its open skyline.
- [x] Wrote the [weapons and abilities plan](Weapons-and-Abilities-Plan.md) covering all eight pickups, eight drivers, counterplay and rollout.
- [x] Checked TypeScript syntax with esbuild. No automated tests, type check, build or browser verification for this revision per request.
- [ ] Manual follow-up when requested — review close passes, tree transitions, preview loading and frame rate on each quality preset.

## Active Task: Interactive Mock-Race Proving Ground Tutorial (17 Live Drills)

### 🟢 Completed
- [x] Replaced modal UI tutorial with an in-engine **Interactive Mock-Race Proving Ground** in [tutorial.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/tutorial.ts) + [tutorial.test.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/tutorial.test.ts): 1 General Mechanics drill (`Steering basics`), 8 individual Track Weapon mock drills (`rocket`, `turbo`, `sonic`, `shock`, `oil`, `ice`, `mine`, `repair`), and 8 individual Special Ability mock drills (`gatling`, `ramPlow`, `sawblade`, `cloakSpike`, `harpoon`, `napalm`, `mortar`, `cryoNova`).
- [x] Implemented live mock-race simulation in [GameEngine.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/GameEngine.ts): `startTutorialRace()`, `skipTutorialDrill()`, `exitTutorialRace()`, dynamic Training Drone target formations (`open`, `ahead_far`, `ahead_close`, `flank_near`, `chase_behind`), live kart/driver rig switching for all 8 abilities with original customization restoration, track loop safety, and post-action showcase dwell timer.
- [x] Built lightweight [TutorialRaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/TutorialRaceHud.tsx), wired into [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx), auto-launched first-visit players straight into the mock race in [App.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/App.tsx) (bypassed on `?autostart=1`), wired `Guide` replay in [TitleScreen.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/TitleScreen.tsx), removed old modal `TutorialOverlay.tsx` / `RaceCoachPill.tsx`, and added responsive styles in [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (68/68 pass, 0 failures).

### ⚪ Pending (Manual Verification by User)
- [ ] Clear `apex_ridge_tutorial_v1` in `localStorage` (or launch in a fresh browser profile / click `Guide` on the Title screen) to drive through the live 17-stage mock race (Mechanics → 8 Weapons → 8 Special Abilities) and test `Next` / `Exit` / `Start Real Race`.

### Previous Task: Immersive 3D Holographic Crystal Weapon Pickup Pods

### 🟢 Completed
- [x] Upgraded `buildSharedBoostPadsAndCrates` in [worldBuilder.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/worldBuilder.ts) from opaque crates into translucent beveled glass-armored containment pods housing a glowing dual-layer octahedral energy crystal, two orthogonal additive orbital gyro rings, 8 glowing vertex energy nodes, double concentric ground holo-rings (`padRing` + `innerPad`), and taller vertical light beacons across all biomes.
- [x] Enhanced deterministic hover bobbing, pod rotation/tilt, counter-rotating inner crystal + gyro core, and pulsing ground holo-ring animation in [GameEngine.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/GameEngine.ts) (with `reducedMotion` support and seek-safe `visualTime`).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Drive through pickup lanes across maps in the browser (and inspect in Replay) to verify the glowing crystal-core containment pods, rotating gyro rings, and ground holo-pads.

### Previous Task: Creative Split-Screen Podium & Broadcast Race End Redesign

### 🟢 Completed
- [x] Redesigned [ResultsMenu](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceDialogs.tsx) and [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css) into an asymmetric widescreen split-layout podium broadcast sheet (`880px` desktop, responsive mobile stack): left 3D map + 3D kart victory showcase with oversized editorial `P01` rank, `ResultsCrestVector`, and `New Record` badge; right 2×2 telemetry bento (`Race Time`, `Top Speed`, `Course Best`, `Hits Landed`), staggered 3D-thumbnailed standings cards, and action footer.
- [x] Added `ResultsCrestVector` in [HudVectors.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/HudVectors.tsx), `bare` / `className` props in [Modal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/Modal.tsx), and wired `kartThumbnails`, `mapThumbnails`, and `abilityThumbnails` from [App.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/App.tsx).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Finish a race to inspect the new split-screen podium broadcast Results sheet across desktop and mobile viewports.

### Previous Task: Broadcast Ribbon Redesign for Top-Center HUD Info Messages

### 🟢 Completed
- [x] Redesigned top-center `.hud-ribbon` (`pickup`, `boost`, `warn`, `hit`, `info`), `.driver-reaction`, and `.voice-callout` in [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx) and [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css) to match `AbilityBurst`'s skewed parallelogram motorsport broadcast ribbon (`rgba(0,0,0,0.86)`, tone-coded bottom accent rule, trailing speed slashes, skewed icon/3D-weapon badge, and two-line italic broadcast typography).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Trigger pickups, boost pads, hazards, hits, and voice callouts in a race to verify the unified top-center motorsport broadcast ribbons alongside `AbilityBurst`.

### Previous Task: Authentic 3D Map/Weapon/Ability Renders & Uncluttered Pit Garage Overhaul

### 🟢 Completed
- [x] Created [studioThumbnails.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/studioThumbnails.ts) to render real 3D WebGL photographs of all 7 Three.js maps (`pinecrest`, `cyberpunk`, `volcano`, `ice`, `air`, `desert`, `horizon`), transparent 3D studio renders of all 8 real weapon props (`heldWeaponMeshes`), and transparent 3D studio renders of all 8 special ability models (`gatling`, `ramPlow`, `sawblade`, `cloakSpike`, `harpoon`, `napalm`, `mortar`, `cryoNova`).
- [x] Wired `captureWeaponAndAbilityThumbnails` and progressive `captureMapThumbnailsAsync` into [GameEngine.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/GameEngine.ts) and [App.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/App.tsx) without stalling boot or dropping gameplay frames.
- [x] Updated [GameIcons.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/GameIcons.tsx) (`WeaponIcon`, `AbilityIcon`, including 3D-accurate `shock` capacitor fallback SVG) and wired real 3D renders across [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx), [AbilityBurst.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/AbilityBurst.tsx), [TitleScreen.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/TitleScreen.tsx), [LobbyOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/lobby/LobbyOverlay.tsx), [MapSelectorModal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/MapSelectorModal.tsx), and [GarageOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/garage/GarageOverlay.tsx).
- [x] Eliminated the compressed Garage summary strip and 2-row dock squeeze ([GarageOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/garage/GarageOverlay.tsx), [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css)): moved Driver stats + 3D Ability readout to a spacious floating left panel (`.garage-hud-panel`) and turned `.garage-dock` into a clean single-row carousel leaving the 3D kart center stage unobstructed.
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Inspect the authentic 3D WebGL map photos (Title, Lobby, Track Selector), 3D weapon & ability renders (Race HUD, Pickup Notice, Combat Feed, Ability Burst, Garage), and the uncluttered Pit Garage layout in the browser.

### Previous Task: Full UI Width & Content-Fit Audit (Fixing Button/Card Squeeze Across All Screens)

### 🟢 Completed
- [x] Fixed `.title-mode-row` equal-width grid squeeze (seen on `"MULTIPLAYER"` in screenshot) in [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css) by switching to content-aware flex sizing (`flex: 1 0 auto; white-space: nowrap`) with widened `.title-launch-deck` (`496px`) and `.title-track-card` (`460px`).
- [x] Fixed Pit Garage card grids (`repeat(auto-fit, minmax(168px, 1fr))`), `.garage-tab` (`flex-shrink: 0`), `.garage-mini-stats` (`min-width: 82px`), and `.garage-body-split` breakpoint (`1180px`) so part/driver cards never crush text.
- [x] Fixed Race HUD `.loadout-slot` truncation (`min-width: 224px; max-width: 276px`), widened `.classification-timing` (`186px`) for long track names, and widened `.speed-telemetry-wing` (`140px`) clear of the overlapping dial.
- [x] Fixed `.action` (`white-space: nowrap`), `.action-row > *` (`flex: 1 0 auto`), Lobby `.lobby-layout` (`minmax(340px, 440px)`), Modal `.race-dialog` (`480px`), `.track-entry-footer .action` (`flex-shrink: 0`), Replay `.menu-heading` wrapping & `.replay-tag` truncation, and `.ridge-status` gap in [loading.css](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/loading.css).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Visually inspect `.title-mode-row` (`Garage`, `Multiplayer`, `Replay`), Pit Garage grids, Race HUD loadout slots, Lobby, Modals, and Replay headers across desktop and mobile viewports.

### Previous Task: Yellow-Orange Color Mixing, Logo Redesign, Spacious Typography & Copy Declutter

### 🟢 Completed
- [x] Redesigned [apex-ridge-mark.svg](file:///Users/saifsapple/Documents/Work/go-kart/public/apex-ridge-mark.svg) and `TitleEmblem` ([GameIcons.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/GameIcons.tsx)) around the molten yellow-to-orange (`#ffd23f` → `#ff6b1a`) smoked-carbon identity.
- [x] Updated [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css), [loading.css](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/loading.css), [HudVectors.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/HudVectors.tsx), and [Minimap.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/Minimap.tsx) with warm yellow-orange color mixing, 8px-grid breathing room, clean rounded corners (eliminating curved border-left hooks and nested sub-boxes).
- [x] Decluttered text and removed AI jargon (`CALLSIGN // SPEC`, duplicate subtitles, redundant card indices) across [GarageOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/garage/GarageOverlay.tsx), [TitleScreen.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/TitleScreen.tsx), [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx), [LobbyOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/lobby/LobbyOverlay.tsx), and [MapSelectorModal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/MapSelectorModal.tsx).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Visually inspect the redesigned yellow-orange logo, Pit Garage spec panel spacing, decluttered Title/Garage/Lobby cards, and Race HUD in the browser.

### Previous Task: Creative Editorial Motorsport UI Overhaul (Depth, Asymmetry, Bespoke Vector Art & Kinetic Polish)

### 🟢 Completed
- [x] Replaced generic uniform boxes in [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css) with asymmetrical chamfered motorsport geometry (`--cut-sm`..`--cut-xl`), subtle SVG film-grain texture (`--noise-svg`), specular rim highlights over `rgba(0, 0, 0, 0.8)` carbon-glass surfaces, overlapping editorial typography (`.card-ghost-index`), and staggered cascade animations (`card-cascade`).
- [x] Expanded [HudVectors.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/HudVectors.tsx) with 16 unique engineering blueprint vectors (one per Wheel, Spoiler, Exhaust, and Livery part), `SectorChevronBar`, sculptural `TachometerGauge`, `AbilityChargeRing`, `WeaponReticleFrame`, `CountdownGantryVector`, and `ViewfinderBrackets`.
- [x] Overhauled [TitleScreen.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/TitleScreen.tsx), [GarageOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/garage/GarageOverlay.tsx) (asymmetric `.garage-spec-wing` + vivid 3D kart cards with angled `rgba(0,0,0,0.82)` nameplates), [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx) (sculptural overlapping tachometer dial + protruding loadout pods + chevron sector bar), [LobbyOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/lobby/LobbyOverlay.tsx), [MapSelectorModal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/MapSelectorModal.tsx), and [ReplayOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/replay/ReplayOverlay.tsx).
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Visually inspect the redesigned Title masthead, Pit Garage asymmetric spec wing & 16-part vector blueprints, Race HUD overlapping tachometer + loadout pods, Lobby, Track Selector, and Replay viewfinder in the browser.

### Previous Task: Immersive Vector HUD, Alpha Glass Surfaces, Tactile Micro-Interactions & Game Card Art Redesign

### 🟢 Completed
- [x] Updated global CSS design tokens and component rules in [src/index.css](file:///Users/saifsapple/Documents/Work/go-kart/src/index.css), [loading.css](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/loading.css), and [ability-burst.css](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/ability-burst.css) so every UI panel, card, button, badge, input, modal, and HUD module uses `rgba(0, 0, 0, 0.8)` / dark alpha glass surfaces (`backdrop-filter: blur(12px)`) with tactile hover/active animations, specular sheen sweeps, and `prefers-reduced-motion` support.
- [x] Created modular vector HUD artwork ([HudVectors.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/HudVectors.tsx)) and shared card texture registry ([CardBackgrounds.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/CardBackgrounds.ts)).
- [x] Redesigned [RaceHud.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceHud.tsx), [Minimap.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/Minimap.tsx), [VoiceCalloutPill.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/VoiceCalloutPill.tsx), and [ReplayOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/replay/ReplayOverlay.tsx) with custom vector telemetry (240° radial tachometer + redline + boost turbine, checkered rank crest, radial ability charge ring, weapon targeting reticle, countdown gantry ring, GPS radar minimap with directional chevron) and `lucide-react` icons (replacing Unicode arrows and raw glyphs).
- [x] Redesigned [GarageOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/garage/GarageOverlay.tsx), [TitleScreen.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/TitleScreen.tsx), [LobbyOverlay.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/lobby/LobbyOverlay.tsx), [MapSelectorModal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/MapSelectorModal.tsx), [RaceDialogs.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/race/RaceDialogs.tsx), [LoadingSplash.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/page-sections/title/LoadingSplash.tsx), [Modal.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/components/core/Modal.tsx), and [App.tsx](file:///Users/saifsapple/Documents/Work/go-kart/src/App.tsx) with full-bleed background imagery on all Garage/Title/Lobby/Track cards, `rgba(0, 0, 0, 0.8)` scrims, `data-lenis-prevent="true"` scroll safety, and `lucide-react` icons.
- [x] Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Inspect Title, Pit Garage (Driver, Paint, Wheels, Spoiler, Exhaust, Livery cards), Multiplayer Lobby, Track Selector, Race HUD (Tachometer, Loadout Rings, Radar Minimap, Countdown Gantry), Pause/Results dialogs, and Replay Director in the browser across desktop and mobile viewports.

### Previous Task: Realistic 3D Human Driver & Tandem Passenger Models

### 🟢 Completed
- [x] Created [humanAnatomy.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/humanAnatomy.ts) (`buildHumanAnatomyBase`) replacing blocky/cartoon limbs & mascot rigs with anatomically proportioned seated human rigs (`driver` and `gunner` postures): compound-lofted chest/ribcage/waist/pelvis with suit zipper placket, waist race belt & 4-point harness, seated thighs + kneepads + shins + laced motorsport boots (`seatedLegs` / `boots`), contoured bicep/forearm sleeves (`upper`/`lower`), articulated multi-finger gloved hands (`glove`/`fingers` + opposable thumb), anatomical neck, and sculpted human skull/jawline/chin/nose/mouth/ears/eyes/eyebrows/hair (`humanHead` / `racerFace`).
- [x] Created [characterGear.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/characterGear.ts) (`attachCharacterRaceGear`) building realistic human-scaled Snell full-face and open-face racing helmets (`hood`) with translucent polycarbonate visors revealing real eyes, padded interior brow rims/chinstraps, and character-specific race gear/hair (`kira`, `bram`, `niko`, `sora`, `tessa`, `dax`, `mila`, `reno`).
- [x] Wired both modules into [kartModel.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/kartModel.ts), synced driver/gunner resting positions in [GameEngine.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/GameEngine.ts), and updated [racingAssets.test.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/racingAssets.test.ts) to verify `humanHead`, `hood`, `boots`, GLB chassis/wheel mounts, and full tandem animation fidelity. Verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### Previous Task: Missile Velocity Alignment, Air-Map VFX Altitude Sync & Slope-Adaptive TPP Camera

### 🟢 Completed
- [x] Fixed 3D missile attitude & climb/dive physics via C1-smooth `stepLoftedRocketFlight` ([physics.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/physics.ts)) and velocity-aligned quaternion orientation `orientRocketAlongFlight` with slerp smoothing ([GameEngine.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/GameEngine.ts)) + synchronized `replay.ts` & `replay.test.ts`.
- [x] Synchronized all Air-map kart-attached & weapon VFX (`shield`, `discharge`, `rocket` launches/impacts, `sonic`, `shock`, `turbo`, `repair`, `gatling`, `ramPlow`, `harpoon` cables, `napalm` flames, `cryoNova`, cornering smoke, `respawn`, `wall` sparks, and obstacle hits) to the flying kart's live hover height via `getKartHoverHeight` & `racerWorldPos` in `src/game/GameEngine.ts`.
- [x] Upgraded `RaceCamera.update` ([raceCamera.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/raceCamera.ts)) to sample vertical road `slope` & `slopeCurvature`, separate vertical chase tracking damping (`22/s`), enforce road-clearance minimums, and apply flying `hoverOffset` from `GameEngine.updateRaceCamera`.
- [x] Added slope & hover camera regression tests in [raceRefinement.test.ts](file:///Users/saifsapple/Documents/Work/go-kart/src/game/raceRefinement.test.ts) and verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (67/67 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Launch a race or Replay on **Stratosphere Skyway (`air`)**, fire Sonic Horn, Shock Nova, shields, harpoons, and twin Homing Rockets to inspect velocity-aligned climb/dive orientation and mid-air weapon VFX alignment.
- [ ] Drive across steep uphill climbs, crests, and downhill plunges to confirm the TPP camera maintains balanced vertical road visibility.

### Previous Task: Unique Sonic/Electric VFX, Air & Desert Maps, and Dual Top-Attack Missiles

### 🟢 Completed
- [x] Separated **Sonic Wave VFX** (`createSonicWaveTexture` / `sonicWaveMap` concentric chartreuse acoustic compression rings + `spawnSonicWave` forward-travelling pressure cones) from **Electrical Weapon VFX** (`createElectricArcTexture` / `electricArcMap` + `electricArcStreaks()` forked lightning bolts + `spawnElectricArc` + `rig.discharge` limited to `shock`, `emp`, `laserGate`, `harpoon`, and `skyMine`) across `src/game/textures.ts`, `src/game/combatVisuals.ts`, `src/game/physics.ts`, and `src/game/GameEngine.ts`.
- [x] Added **Stratosphere Skyway (`air`)** and **Redrock Dunes (`desert`)** maps in `src/game/maps.ts`, `src/game/biomeEnvironment.ts`, `src/game/textures.ts` (`airDeckMap`, `desertSandMap`), `src/game/inFocusShader.ts` (`sand` & `skydeck` modes), `src/game/themedWorlds.ts` (`buildAirWorld` with cloud sea, tethered hot-air balloon & helium lift-pod road supports, `skyMine` & `gustRing`; `buildDesertWorld` with wind-rippled dunes, sandstone canyon arches, `duneBoulder` & animated `dustDevil`), `src/game/worldDetail.ts`, `src/game/roadsideModels.ts`, `src/game/focusScenery.ts`, `src/game/focusCrowdAndBanners.ts`, `src/game/crash.ts`, `src/game/combatFeed.ts`, `src/game/audio.ts`, `src/components/page-sections/race/RaceHud.tsx`, and custom SVG banners ([map_air_banner.svg](file:///Users/saifsapple/Documents/Work/go-kart/public/map_air_banner.svg), [map_desert_banner.svg](file:///Users/saifsapple/Documents/Work/go-kart/public/map_desert_banner.svg)).
- [x] Implemented **Hovering / Flying Kart mode** on `air` in `src/game/kartModel.ts`, `src/game/kartMotion.ts`, and `src/game/GameEngine.ts` (wheels fold flat into horizontal spinning hover pods, downward cyan anti-grav thruster cones ignite, and chassis floats smoothly above the sky deck across Title/Lobby showcase, Racing, and Replay).
- [x] Upgraded Homing Rockets into a **Twin Skyward Top-Attack Salvo** via `pickRocketTargets` and `stepLoftedRocketFlight` in `src/game/physics.ts`, `src/game/replay.ts`, `src/game/protocol.ts`, and `src/game/GameEngine.ts` — firing 2 missiles locking 1st & 2nd ahead (or double-locking 1st if solo target), boosting forward, climbing steeply into the sky (~25m–30m), diving down onto targets, and pitching Replay `Missile Cam` along the true 3D arc.
- [x] Updated/added unit tests in `src/game/maps.test.ts`, `src/game/combatVisuals.test.ts`, `src/game/physics.test.ts`, `src/game/replay.test.ts`, and verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (66/66 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Select **Stratosphere Skyway (`air`)** in Track Selector / Title / Race to verify flying hover-karts (folded thruster wheels, glow cones, floating bounce), tethered hot-air balloons supporting the sky deck, and cloud sea.
- [ ] Select **Redrock Dunes (`desert`)** to verify sand dunes, sandstone arches, cacti, boulders, and spinning dust devils.
- [ ] Fire Sonic Horn (`sonic`) vs Shock Nova (`shock`), and launch Homing Rockets (`rocket`) in-match & in Replay (`7 · Missile Cam`) to inspect unique acoustic vs lightning VFX and twin forward → skyward → dive missile paths.

### Previous Task: Wide-Radius 3D Missile Screech & Audio/Camera Sync

### 🟢 Completed
- [x] Added `computeMissileWarningGain` in `src/game/spatialAudio.ts` extending continuous incoming missile warning reach to `560m` (~5.4s warning at ~103 m/s closing speed) with strong mid-range swell (`0.72` at `<=18m` tapering via `Math.pow(1 - norm, 1.35)`).
- [x] Eliminated Web Audio `PannerNode` double-attenuation in `src/game/audio.ts` (`rolloffFactor = 0` on `updateMissileScreech` and `disablePannerRolloff` for `playWeaponFire('rocket')` at `280m` range) so `PannerNode` handles pure 3D HRTF directionality while the warning curve owns volume, and made Doppler frequency shift frame-rate-independent via `dtAudio` (`prevTime` tracking in `ActiveMissileAudio`).
- [x] Replaced inline projectile audio updates with `syncActiveMissileAudio()` in `src/game/GameEngine.ts`, running directly after camera updates and `this.audio.updateListener(...)` inside `tick()` to eliminate 1-frame audio/camera desync during gameplay and replay.
- [x] Added unit tests for `computeMissileWarningGain` in `src/game/voices.test.ts` and verified `npm run lint`, `npm run build`, and `node --import tsx --test src/game/*.test.ts` (62/62 pass).

### ⚪ Pending (Manual Verification by User)
- [ ] Race against rivals or launch a Replay and verify that distant incoming Homing Rockets emit a clearly audible, smoothly swelling 3D-panned screech several seconds before impact with synchronized Doppler pitch drop on pass/detonation.

### Previous Task: Realistic Spinning Missile, Fire/Smoke Tail & 3D Screech Audio

### 🟢 Completed
- [x] Added procedural Mach-diamond `rocketFlameMap` (`128×256` supersonic exhaust jet) and multi-octave volumetric `rocketSmokeMap` (`256×256` sunlit/soot billowing cloud puff) textures in `src/game/textures.ts`.
- [x] Implemented continuous 3D HRTF spatialized missile screech + thruster roar (`updateMissileScreech`, `stopMissileScreech`, `stopAllMissileScreeches`) in `src/game/audio.ts` with Doppler pitch shift and 175m approach swell.
- [x] Upgraded `spawnRocket`, `smokeSprites` (`144`-sprite pool), `stepRocketVisualTrailAndAudio`, `stepRaceSimulation`, `stepReplayProjectiles`, and cleanup paths (`pause`, `setMode`, `stopReplay`, `setReplayPlaying`, `clearTransientCombatActors`) in `src/game/GameEngine.ts` with mid-air barrel spin (`spinGroup` + spiral ribs + alternating fins), flickering crossed `rocketFlameMap` firetail plumes, and continuous corkscrew smoke + ember trail.
- [x] Verified `npm run lint`, `npm run build`, and 61/61 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Fire a Homing Rocket in-match and view it in Replay (`7 · Missile Cam`) to verify the mid-air spin, Mach-diamond firetail, dense volumetric smoke plume, and incoming 3D spatialized missile screech.

### Previous Task: Cinema Missile-Cam Attachment in Replay

### 🟢 Completed
- [x] Added `'missile'` (`7 · Missile Cam`) to `REPLAY_CAMERAS` and `extractReplayMissiles(replay)` in `src/game/replay.ts`.
- [x] Implemented Missile Cam choreography (`updateReplayCamera`), post-detonation impact hold (`replayMissileImpactHold`), `focusReplayMissile(eventId)`, and `N` shortcut in `src/game/GameEngine.ts`.
- [x] Wired `onSelectMissile` in `src/App.tsx` and added the `.replay-missile-bar` selector chips + `7 · Missile Cam` button in `src/components/page-sections/replay/ReplayOverlay.tsx` and `src/index.css`.
- [x] Added `extractReplayMissiles` unit tests in `src/game/replay.test.ts` and verified `npm run lint`, `npm run build`, and 61/61 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Fire missiles during a race, open Replay, and test `7 · Missile Cam`, clicking missile chips in `.replay-missile-bar`, pressing `N` to cycle missiles, and combining with `Hide UI` (`H`) for full cinema shots.

### Previous Task: Replay Hide-UI Toggle

### 🟢 Completed
- [x] Added a `Hide UI` / `Show UI` toggle (`EyeOff` / `Eye` icons + `H` keyboard shortcut) in `src/components/page-sections/replay/ReplayOverlay.tsx` and `src/index.css` so replay controls, camera tag, and subtitles can be hidden for unobstructed 3D playback and cleanly restored via `Show UI` or `H`.
- [x] Verified `npm run lint`, `npm run build`, and 60/60 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Open a replay and test `Hide UI` / `Show UI` (both button click and `H` key) across desktop and mobile viewports.

### Previous Task: Focus-Sphere Trackside Banners & Cheering Crowds (All Maps)

### 🟢 Completed
- [x] Added `bannerAtlasMap` (`1024×1024` 10-slot atlas texture with 2 Apex Ridge logo banners + 8 driver portrait & Garage 3D kart photo cards) in `src/game/textures.ts` and wired `upgradeBannerAtlasWithThumbnails(...)` after `captureKartThumbnails()` in `src/game/GameEngine.ts`.
- [x] Built `src/game/focusCrowdAndBanners.ts` generating trackside banners, across-road overhead banner arches, crowd safety barriers, and GPU-animated cheering spectators strictly gated inside spatial `THREE.LOD` Focus-Sphere zones across all 4 maps (`pinecrest`, `cyberpunk`, `volcano`, `ice`).
- [x] Wired `installFocusCrowdAndBanners` into `buildWorldByMapId` (`src/game/themedWorlds.ts`) and updated `updateFocusSceneryLodTier` (`src/game/focusScenery.ts`) so `Crisp / Balanced / Ultra` quality presets adjust banner & crowd LOD thresholds.
- [x] Added clearance and Focus-Sphere LOD tests in `src/game/focusScenery.test.ts` and verified `npm run lint`, `npm run build`, and 60/60 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Drive across `pinecrest`, `cyberpunk`, `volcano`, and `ice` in the browser to inspect the Apex Ridge logo + Garage kart/character banners, across-road arches, cheering spectators, and `In-focus realism` quality toggle.

### Previous Task: Distributed Title / Pre-Race Perimeter UI

### 🟢 Completed
- [x] Replaced the single cramped bottom-left menu card in `src/components/page-sections/title/TitleScreen.tsx` and `src/index.css` with a distributed perimeter layout: top-right interactive driver/ability/record chip + Controls keycap popover (`#title-controls-popover`), bottom-left visual Course Card (`.title-track-card`) with hazards & `Switch` affordance, and bottom-right Mode & Launch Deck (`.title-launch-deck` with `Garage`, `Multiplayer`, `Replay`, and `Race Offline` CTA), keeping the center 3D kart showcase unobstructed and responsive on mobile/landscape.
- [x] Verified `npm run lint`, `npm run build`, and 58/58 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Visually inspect the distributed pre-race Title UI on desktop, narrow mobile (375px), and short landscape, and test the Controls keycap popover and Track/Garage/Multiplayer/Replay/Race Offline triggers.

### Previous Task: Replay Audio, Voices & Weapon/Projectile/Effect Playback

### 🟢 Completed
- [x] Extended `ReplayData` & `ReplayRecorder` (`src/game/replay.ts`) to record character voices (`ReplayVoiceEvent`), all in-match SFX (pickups, boosts, weapon fire, abilities, impacts, wall bumps, respawn shields, finish), full weapon/ability lifecycles (rockets, sawblades, mortars, harpoons, oil/ice/mine/caltrop/napalm traps), `gatlingTimer`/`harpoonTimer`, and crate pickup states with deterministic seek reconstruction (`computeReplayCrateRespawns`, `computeActiveReplayEntities`).
- [x] Added `SpatialAudioOptions` (`maxDistance`, `minGain`) in `src/game/audio.ts` for wide replay cameras (`trackside`, `heli`).
- [x] Wired full in-match recording (singleplayer & multiplayer) and synchronized replay playback (focus/rival spatial engines, BGM, 3D spatial voices & SFX, live homing missiles, sawblades, mortars, harpoons, road traps, crate respawns, Vulcan muzzle flashes, and seek reconstruction) in `src/game/GameEngine.ts`.
- [x] Extracted shared `VoiceCalloutPill` (`src/components/core/VoiceCalloutPill.tsx`) and surfaced voice callout subtitles + mute toggle in `src/components/page-sections/replay/ReplayOverlay.tsx` and `src/App.tsx`.
- [x] Added replay voice/weapon/seek reconstruction tests in `src/game/replay.test.ts` and verified `npm run lint`, `npm run build`, and 58/58 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Play a race using weapons (especially Homing Rocket), Death Race abilities, traps, pickups, and voice callouts, then launch Replay to verify voices, engine/BGM/weapon/impact audio, missile flight + detonation, traps, and timeline scrubbing.

### Previous Task: Refined Tandem Passenger Seat & Icon-Driven Combat Feed

### 🟢 Completed
- [x] Sculpted a dedicated recessed rear cockpit bay (`cowlStations`), outer carbon bucket shell, contoured quilted cushion pan & headrest (`ExtrudeGeometry`), winged hip/rib bolsters, painted rim collars, and grip-aligned steel grab handles in `src/game/kartModel.ts`, repositioning twin shoulder fins, airbox, cam covers, diffuser, FIA rain light, exhausts, and rear spoilers cleanly behind the passenger (`z >= 1.06`) and aligning `gunnerGroup` (`0, 0.62, 0.78`) in `kartModel.ts` and `GameEngine.ts`.
- [x] Added structured `source` (`CombatBroadcastSource`) and `outcome` (`'fired' | 'hit' | 'blocked' | 'phased'`) fields to `CombatFeedItem` in `src/game/combatFeed.ts` and `GameEngine.ts`, and updated `src/game/combatFeed.test.ts`.
- [x] Replaced combat feed text verb/weapon labels in `src/components/page-sections/race/RaceHud.tsx` and `src/index.css` with crisp action + SVG weapon/ability/hazard icons (`CombatActionIcon`, `CombatSourceIcon`, `.cf-action-badge`, `.cf-source-badge`) while preserving descriptive `aria-label` / `title` summaries.

### Previously Completed: Tandem Rear Gunner Seat & Weapon-Handling Animations

### 🟢 Completed
- [x] Added a dedicated tandem rear gunner bucket seat behind the main driver roll hoop in `src/game/kartModel.ts` via a shared `buildCharacterFigure` factory (`driverGroup` pilot + paired rear `gunnerGroup` partner + `gunnerWeaponMount`).
- [x] Mounted all `heldWeaponMeshes` directly onto `rig.gunnerWeaponMount` so the rear character visibly holds, aims, and swings picked-up weapons (`rocket`, `oil`, `ice`, `mine`, `sonic`, `turbo`, `shock`, `repair`).
- [x] Added dedicated weapon-use & backward-throw kinematics (`weaponAnimTimer`, `weaponAnimKind`) in `physics.ts`, `replay.ts`, `driverAnimation.ts`, and `GameEngine.ts`, plus rear-gunner pose tests in `physics.test.ts`.

### Previously Completed (Focus-Sphere Trees & Mountains, Track Rollers, Combat Feed, Death Race Abilities)
- [x] Added procedural organic bark (`barkMap`), alpha-tested pine/hemlock frond cards (`needleBranchMap`), and cyber-sakura blossom cards (`blossomBranchMap`) in `src/game/textures.ts`, plus the GPU wind-sway & snow-frosted `'foliage'` mode in `src/game/inFocusShader.ts`.
- [x] Built `src/game/focusScenery.ts` providing ~32 spatial `THREE.LOD` clusters per map with gnarled trunks, crossed foliage cards (or cyber planters / scorched volcanic deadwood snags / frosted Arctic hemlocks), and rocky foreground mountain cliff buttresses inside the Focus Sphere, plus an upgraded asymmetric ridged distant massif ring.
- [x] Wired `installBiomeFocusScenery` and `updateFocusSceneryLodTier` across `worldBuilder.ts`, `themedWorlds.ts`, and `GameEngine.ts`, replacing flat cone pines & uniform cone peaks, and added unit tests in `src/game/focusScenery.test.ts`.

### Previously Completed (Track Elevation Rollers, Combat Broadcast Feed, Death Race Abilities)
- [x] **Multi-Crest Elevation Rollers Across All Maps:** Resculpted vertical `CONTROL_POINTS` in `trackMath.ts` (`SAMPLE_COUNT = 960`) with genuine uphill climbs, arched camelback bridges, lakeview overlook crests, and steep canyon plunges; updated `physics.ts` to bidirectional slope gravity (`slopeAssist = -sample.slope * 22`) and added climb/plunge slope tests in `trackMath.test.ts`.
- [x] **Weapon Use & Flip Broadcast Feed:** Created `src/game/combatFeed.ts` and wired live broadcasts across singleplayer & multiplayer in `GameEngine.ts` and `App.tsx` (passing `ownerId` through `applyRemoteHit`) whenever players/rivals fire/lock weapons & abilities or flip/hit/shield/hit obstacles; styled `.combat-feed` cleanly in `RaceHud.tsx` & `index.css` with flat opaque white + saturated pink accents, and added unit tests in `src/game/combatFeed.test.ts`.

### Previously Completed (Death Race Abilities, Pink UI, In-Focus Realism)
- [x] Replaced all 8 passive character abilities with visceral **Death Race** combat contraptions across `catalog.ts`, `crash.ts`, `physics.ts`, `kartModel.ts`, `GameEngine.ts`, `audio.ts`, `protocol.ts`, `multiplayerClient.ts`, `replay.ts`, `raceCamera.ts`, `driverAnimation.ts`, and `GameIcons.tsx`:
  - **Kira (`gatling`):** Twin Hood Vulcan barrels & rapid lane rounds.
  - **Bram (`ramPlow`):** Pop-out spiked Dreadnought Wedge plow that catapults collided karts skyward.
  - **Niko (`sawblade`):** Ricochet Ripper buzzsaw bouncing off guardrails.
  - **Sora (`cloakSpike`):** Caltrop Phase cloak + 3-lane steel tire-shredding caltrops.
  - **Tessa (`harpoon`):** Winch Harpoon tether slingshotting past & yanking rivals into a spin.
  - **Dax (`napalm`):** Scorch Flamethrower leaving blazing napalm fire traps.
  - **Mila (`mortar`):** Shockwave Mortar arcing shell `26m` ahead with warning reticle & radial blast.
  - **Reno (`cryoNova`):** Shatter Mortar Beam `14m` cryo shockwave + trailing frost trap.
- [x] Added unique crash kinematics per weapon in `crash.ts` + Death Race combat unit tests in `physics.test.ts`.

### Previously Completed (Saturated Pink Solid UI & In-Focus 3D Realism)
- [x] Updated UI primary accents, active selection pills, primary buttons (`#db2777` / `#be185d`), focus outlines, progress bars, and scoreboard player highlights in `src/index.css` from blue to flat solid saturated pink (`#ec4899`, `#db2777`, `#fce7f3`).

### 🟢 Completed
- [x] **Phase 1 (Core In-Focus Sphere):** Created `src/game/inFocusShader.ts` (`createFocusUniformState`, `updateFocusUniforms`, `applyInFocusMaterial`, `computeFocusWeight`, `computePresetRadii`) using Three.js `onBeforeCompile` (`cameraPosition`-centered sphere `uFocusCenter`, smooth `smoothstep(uFocusInner, uFocusOuter)` falloff, deterministic `customProgramCacheKey`, speed-adaptive forward stretch, and `Crisp / Balanced / Ultra` presets).
- [x] **Phase 2 (PBR Grounding, IBL & Shadows):** Created `src/game/biomeEnvironment.ts` (`generateBiomeEnvironmentTexture`) for cached per-biome PMREM environment probes (`pinecrest`, `cyberpunk`, `volcano`, `ice`); upgraded anisotropy cap to 16x in `src/game/textures.ts`; tightened kart-follow directional shadow frustum (`2048x2048`, `d = 38`, texel snapping + ahead offset) in `src/game/GameEngine.ts`.
- [x] **Phase 3 (Map-Specific Realism):** Wired in-focus surface modes across `worldBuilder.ts`, `themedWorlds.ts`, and `worldDetail.ts` — triplanar cliffs & slope moss (`pinecrest`), clearcoat rain-slick asphalt puddles (`cyberpunk`), triplanar volcanic strata & pulsing ember cracks (`volcano`), and clearcoat black-ice + micro-diamond snow glints (`ice`).
- [x] **Phase 4 (LOD & Quality Scaling):** Added spatial `THREE.LOD` roadside micro-prop clusters inside `roadsideModels.ts`, chalet `THREE.LOD` in `worldBuilder.ts`, and the Pause Menu `In-focus realism` quality toggle in `RaceDialogs.tsx` & `App.tsx`.
- [x] Added unit tests in `src/game/inFocusShader.test.ts`.

### 🟢 Completed
- [x] Removed all `linear-gradient` backgrounds and gradient image fades across `src/index.css` so panels, HUDs, modals, cards, progress bars, and buttons use flat solid opaque colors (`#ffffff` panels/buttons, `#dbeafe` active/selected states, `#2563eb` primary CTAs).

### Previously Completed
- [x] Removed decorative "AI bluff" dots from `TitleScreen.tsx` (replaced `.course-dot` with the actual map banner thumbnail `.course-thumb`), `RaceHud.tsx` (removed `.voice-dot`), and `LobbyOverlay.tsx` / `index.css` (replaced `.connection-status::before` dot with `Wifi` / `WifiOff` icons).
- [x] Updated all UI buttons (`icon-button`, `action`, `action--primary`, `course-picker`, `grid-start`, `nav-pill`, `loadout-slot`, `garage-tab`, `garage-card`, `lobby-random-btn`, `lobby-course-card`, `track-select`, `replay-speeds`, `camera-options`) in `src/index.css` to use white-pink-blue gradients with prominent shadowed text.

## Previous Task: 3D Spatial Audio Positioning (Voices, Weapons, Impacts & Rival Engine)

### 🟢 Completed
- [x] Created pure 3D spatial cue & attenuation math (`computeSpatialCue`) in `src/game/spatialAudio.ts` computing inverse-distance rolloff, stereo pan, air-absorption lowpass cutoff, and directional cues (`left` / `right` / `ahead` / `behind`).
- [x] Added 3D `AudioListener` syncing (`updateListener`), HRTF `PannerNode` spatial routing (`createSpatialOutput`), external-air lowpass differentiation for rival voices, and spatialized nearest-rival engine buzz (`updateRivalEngine`) in `src/game/audio.ts`.
- [x] Wired camera listener sync and 3D world positions for rival voices, weapons, abilities, impacts, and nearest rival kart engine in `src/game/GameEngine.ts`, plus directional indicators (`◀` / `▶` / `▲` / `▼`) in `src/components/page-sections/race/RaceHud.tsx`.
- [x] Added spatial audio unit tests in `src/game/voices.test.ts` and verified `npm run lint`, `npm run build`, and 36/36 tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Play-test with headphones/speakers in the browser to verify rival voices, rival kart engines, and distant explosions pan accurately in 3D space.

## Previous Task: CC0 Racing Background Music (BGM)

### 🟢 Completed
- [x] Downloaded *Midnight Cruiser* (Zane Little Music, CC0 1.0 Universal) from OpenGameArt, loudness-normalized and encoded to `public/audio/bgm/race_theme.mp3` (144.4s, 1.7 MB) with `public/audio/bgm/CREDITS.txt`.
- [x] Implemented seamless looping Web Audio BGM playback with smooth fade-in/fade-out (`setRaceBgmActive`, `setBgmEnabled`) in `src/game/audio.ts`, balanced at `0.24` gain under engine, SFX, and voice callouts.
- [x] Wired race BGM lifecycle in `src/game/GameEngine.ts` (starts on race GO / resume, stops on pause / gameover / replay / menu / dispose) and added `Race music (BGM)` toggle to `PauseMenu` in `src/components/page-sections/race/RaceDialogs.tsx`.
- [x] Added BGM asset verification test in `src/game/voices.test.ts` and verified `npm run lint`, `npm run build`, and 35/35 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Play-test a race in the browser to verify the BGM volume mix, loop transition, and pause/resume fade.

## Previous Task: Character Voices, Funny Speeches & Pakistani Meme Audio Support

### 🟢 Completed
- [x] Created unique voice profiles, classic + Pakistani-meme-inspired catchphrases (`Take that!`, `Oh yeah!`, `Ouch!`, etc.), and cooldown/priority-gated `VoiceDirector` in `src/game/voices.ts`.
- [x] Downloaded, normalized, and encoded 59 verified CC0 1.0 Public Domain voice clips (Kenney Voiceover Pack #1, AuraVoice Female Hurt Grunts, HaelDB Male Grunts & Yells) into `public/audio/memes/` (453.8 KB total) with `CREDITS.txt`.
- [x] Paired every driver line in `src/game/voices.ts` (`{ text, clip }`) to real CC0 recordings with distinct per-character `playbackRate` signatures and custom `manifest.json` override support in `src/game/audio.ts`.
- [x] Verified all 59 clip references on disk in `src/game/voices.test.ts` along with `npm run lint`, `npm run build`, and all 34 unit tests.

### ⚪ Pending (Manual Verification by User)
- [ ] Play-test race audio in the browser to hear player and opponent CC0 voice callouts on hits, taunts, boosts, abilities, overtakes, and finish.

## Previous Task: Unique Weapon/Obstacle Crash Effects, Garage Simplification & Prominent Lobby Map Selection

### 🟢 Completed
- [x] Fixed guardrail boundary collision in `src/game/physics.ts` so wall rubs scrub speed (`0.96`) instead of triggering full ejection crashes on normal cornering.
- [x] Implemented unique per-weapon & per-obstacle crash profiles (`CRASH_PROFILES` & `computeCrashPose` in `src/game/crash.ts`) covering all 7 weapons (`rocket`, `oil`, `shock`, `emp`, `ice`, `mine`, `sonic`) and all 6 track obstacles (`laserGate`, `cyberPylon`, `volcanoRock`, `lavaGeyser`, `iceBoulder`, `blackIce`), separating kart and driver in distinct trajectories on the road.
- [x] Added distinct crash limb/head animation families (`tumble`, `frozen`, `electro`, `skid`) in `src/game/driverAnimation.ts`, per-impact audio + `playRespawnShield` in `src/game/audio.ts`, and ongoing crash trails/emissive tints + respawn shield burst/shockwave in `src/game/GameEngine.ts`.
- [x] Verified slowdown on impact (`speedRetention` + crash deceleration + `respawnSpeed`) and respawn with temporary shield (`RESPAWN_SHIELD_SECONDS = 2.4`, 0.5s post-respawn grace) in `src/game/physics.ts`.
- [x] Redesigned `src/components/page-sections/garage/GarageOverlay.tsx` and `src/index.css` into a single compact bottom dock with direct 1-click category tabs, inline driver/stat summary, and unobstructed 3D kart view.
- [x] Redesigned `src/components/page-sections/lobby/LobbyOverlay.tsx`, `src/App.tsx`, and `src/index.css` to showcase a prominent 2×2 track selector with banners, difficulty/hazards, Random toggle, guest Hero Course card, and live 3D map preview.
- [x] Added behavioral unit tests in `src/game/physics.test.ts` and verified `npm run lint`, `npm run build`, and all 32 tests via `node --import tsx --test src/game/*.test.ts`.
- [x] Redesigned the entire game UI (`TitleScreen`, `RaceHud`, `GarageOverlay`, `LobbyOverlay`, `MapSelectorModal`, `Modal`, `RaceDialogs`, `ReplayOverlay`, `src/index.css`) to a unified, minimalistic frosted-glass aesthetic with soft rounded geometry, refined spacing, direct 1-click controls, and mobile responsiveness.

### ⚪ Pending (Manual Verification by User)
- [ ] Visually inspect the redesigned UI across Title, Garage, Lobby, Race HUD, Modals, and Replay, plus weapon/obstacle crash separation and respawn shield in the browser.

## Scope and status

Implementation authorized on 2026-12-26, including a full UI redesign.

## Implementation status

- [x] Implemented steering geometry, wheel contact, close chase, driver gestures and replay support.
- [x] Refined the kart axle, bearings, visor, wheel materials and shared pickup model.
- [x] Added course-specific roadside models, shared verge details and continuous road geometry at bridge transitions.
- [x] Simplified the title, lobby and race controls after design feedback. The selected course and race action share the foreground with the live kart. Driving help expands on demand.
- [x] Added the Apex Ridge monogram and pastel mint, peach and periwinkle interface colors.
- [x] Connected all eight driver powers to situational AI use. Magnet drafting needs a rival ahead in the same lane, and Mirage breaks rocket lock.
- [x] Installed four local CC0 material sets with diffuse, normal and roughness maps. Verified all twelve files against Poly Haven’s manifests and applied them to course surfaces, kart hardware, held props and deployed weapons. Added a lid gasket and metal latches to pickup crates.
- [x] Type checking, production build and 29 behavioral tests passed.
- [ ] Manual acceptance remains open for appearance, input feel, two-client play and GPU frame time. Inspect the kart through a turn, collect a crate, and check the new landmarks on all four courses. Review the race controls at 375px width and in short landscape.

Direction: a grounded arcade kart racer, with believable proportions, tire contact,
steering, materials, and driver reactions. Preserve the eight character identities,
four map themes, customization options, race rules, and replay flow.
Use procedural Three.js assets first; tune detail visible from the racing camera
before adding distant geometry.

## Completed

- [x] Read `agent-guiders/Agent-Guidance.md` and relevant guidance: personality,
  execution, UI/UX, creative UI/UX, accessibility, React architecture, state management,
  refactoring, performance, testing, API integration, and security.
- [x] Review game architecture, kart rig, driving physics, chase cameras, maps,
  world/pickup construction, textures, HUD, overlay structure, multiplayer contracts,
  replay data, and existing behavioral tests.
- [x] Check declared dependencies and installed versions. Installed: React/React DOM
  19.3.1, Three.js 0.187.0, Vite 8.4.6, Tailwind 4.3.5, TypeScript 7.1.2,
  tsx 4.23.16. `package.json` uses version ranges; check the lockfile and exact
  version documentation before introducing version-sensitive APIs during implementation.
- [x] Establish baseline: `npm run lint` passes; all 21 existing tests pass with
  `node --import tsx --test src/game/*.test.ts`.
- [x] Write ordered implementation steps and acceptance criteria below.

## Current findings

| Area | Evidence in current code | Planned response |
| --- | --- | --- |
| Steering | `GameEngine.syncRacerTransforms` gives both front wheels the same angle; wheel spin uses a shared 0.35 radius despite differing tire sizes | Derive steering and tire rotation from shared dimensions and actual motion |
| Ground contact | Wheel pivots live inside the rolling/pitching `bodyGroup` | Separate contact transforms from chassis motion; keep tires on the sampled road |
| Driver | Arms are fixed curved tubes; `headPivot` is internal and absent from `KartRig` | Expose articulated arm/head joints and compose steering with gestures |
| Camera | Chase starts 7.9 units back, 3.55 high; speed adds up to 11 degrees of FOV and boost adds 12 more | Bring chase closer, reduce perspective distortion and boost pullback |
| Pickups | Alpine crate construction duplicates the shared themed builder; held props bob/rotate above the rear | Consolidate construction, improve presentation and attachment |
| HUD | Fixed minimum widths compete on small screens; utility buttons are 36px and race controls have `tabIndex={-1}` | Responsive race layout, accessible controls and visible focus |
| Motion | Camera shake uses random offsets; several cosmetic effects use wall time | Add comfort controls and race/replay-time animation |
| Replay/network | Replay stores driving poses but has no gesture events; network state has no gesture payload | Keep cosmetic animation out of physics and explicitly support repeatable gestures |

## Original implementation checklist and acceptance criteria

### 1. Establish shared tuning and safe module boundaries

- [ ] Add focused configuration for kart dimensions, wheel radii, steering limits,
  camera presets, gesture timings, and effect limits under `src/game/`.
- [ ] Extract only touched responsibilities from the large `GameEngine.ts` and
  `kartModel.ts`: steering calculations, camera controller, driver animation, and
  shared pickup construction. Keep structural refactors separate from behavior changes.
- [ ] Keep simulation and per-frame animation in the engine; use React for bounded
  HUD snapshots and local settings. Do not send joint transforms through React state.
- [ ] Document each new module and retain explicit resource ownership/disposal.

Acceptance: existing tests and type checking remain green after structural changes;
race, garage, and replay continue to use the same kart factory and dimensions.

### 2. Refine steering and tire contact

- [ ] Replace equal front-wheel angles with inner/outer steering angles derived
  from wheelbase, track width, and a clamped steering target (Ackermann geometry).
- [ ] Match visual steering to the existing lateral-motion model. Tune input smoothing,
  high-speed authority, grip, and slip together so the kart points credibly along
  its path and remains responsive during countersteering.
- [ ] Calculate tire rotation per wheel radius, including the offroad size multiplier;
  retain stationary calipers and spinning tire/rim/disc assemblies.
- [ ] Separate tire contact and wheel placement from cosmetic chassis pitch/roll.
  Sample the road beneath the wheels and use restrained chassis flex/compliance;
  a kart should not acquire the long suspension travel of a road car.
- [ ] Reconcile normal road contact with deliberate rocket flips, spin-outs, banked
  track sections, braking, boosts, and post-finish coasting.

Acceptance: left/right steering signs agree across input, wheel angle, steering wheel,
and motion; inside wheel turns farther; straight-line tires roll at distance/radius;
no tire hovering or road penetration in ordinary driving. Existing collision,
finish and ability behavior remains covered by tests.

### 3. Build a closer, calmer racing camera

- [ ] Start close-chase tuning around 4.8–5.8 units behind and 2.0–2.5 above the kart,
  with a 55–60 degree base FOV. These are tuning ranges, not final visual measurements.
- [ ] Frame the full kart in the lower portion of the screen and preserve sight of
  the approaching corner. Adapt framing to aspect ratio and available HUD space.
- [ ] Replace aggressive yaw swing, lateral lag, banking, and boost zoom with bounded,
  frame-rate-independent damping. Start boost FOV expansion around 3–5 degrees.
- [ ] Resolve camera obstruction against nearby road/terrain, guardrails, bridge,
  and tunnel geometry using bounded candidates or dedicated collision proxies;
  shorten the boom quickly and restore distance smoothly.
- [ ] Keep far/hood options; make view changes and race/replay resets predictable.
- [ ] Respect reduced motion in Three.js as well as CSS, and expose shake reduction
  and a stable horizon option. Cosmetic comfort settings must not change physics.

Acceptance: kart remains visibly prominent, fully framed, and unobstructed during
corners/boosts; camera clears tunnel/terrain/rail obstacles; pause/resume, restart,
and camera cycling produce no stale lag or jumps.

### 4. Polish kart and character models for the new camera

- [ ] Refine silhouette, body-panel thickness, seat/driver fit, helmet scale,
  steering column, axle/hub connections, and visible mechanical attachments.
- [ ] Tune paint clearcoat, rubber roughness, metal response, suit fabric and visor
  appearance under each map's lighting. Check texture scale and color-space roles.
- [ ] Use restrained edge wear and dirt variation where visible; prioritize material
  response and coherent construction over adding more tiny meshes.
- [ ] Create shoulder/elbow/wrist pivots and expose the existing head pivot through
  typed rig handles. Keep hands attached to the steering wheel in the driving pose,
  using a lightweight arm solver or constrained joint poses.
- [ ] Preserve all eight character silhouettes and all wheel/spoiler/exhaust/trim
  combinations; invalidate garage thumbnails when their rendered appearance changes.

Acceptance: no detached hands, disconnected hubs, clipped suits/helmets, or accessory
intersections in standard driving and customization poses; models read consistently
in garage, close chase, and replay.

### 5. Add occasional character gestures and reactions

- [ ] Build a driver animation controller with driving, waving, angry/cursing,
  hit-reaction, and celebration poses, blended over the steering/lean base pose.
- [ ] Use a brief raised fist, head shake, and optional censored symbol callout for
  cursing. This plan assumes visual, censored expression; voiced dialogue is a
  separate content decision.
- [ ] Combine occasional seeded idle gestures with contextual reactions to nearby
  rivals, overtakes, hits, and finishing. Use per-character timing/personality weights
  and cooldowns so racers do not perform in unison or continuously.
- [ ] Allow waves mainly on safe straights; prioritize hit/flip recovery over gestures;
  blend back to steering without snapping. Gestures never take away player control.
- [ ] Drive animation from race/replay time. Record timestamped cosmetic gesture
  events with racer ID, type, seed, and duration; evaluate poses directly when seeking.
- [ ] For consistent multiplayer viewing, send validated, rate-limited cosmetic events
  through the existing client/protocol/server boundary. Use deduplication and bounded
  durations; preserve compatibility with messages and saved replays lacking gestures.

Acceptance: steering poses remain coherent, random gestures stay occasional,
interruptions return smoothly to driving, pause freezes animation, and replay seeking
reconstructs the same pose. Cosmetic events cannot affect pickups, damage, or rankings.

### 6. Refine map elements and environmental realism

- [ ] Pinecrest: improve road/shoulder transitions, rock/grass scale, tree variation,
  rail/post grounding, tunnel entrances, and bridge connections.
- [ ] Neo District: improve facade scale, structural bases, roadside layering,
  controlled emissive brightness, and readability of moving laser hazards.
- [ ] Obsidian Caldera: improve basalt/lava boundaries, rock grounding, lava brightness,
  and clear visual anticipation for erupting hazards.
- [ ] Glacier Summit: improve snow/ice/asphalt boundaries, ice roughness variation,
  grounded boulders, and readable black-ice patches.
- [ ] Improve contact shadows, fog and exposure balance while keeping the road,
  opponents, crates, and hazards distinct from background scenery.
- [ ] Keep repeated props instanced; introduce distance/quality detail only where it
  improves the close-camera view. Any new collidable object must share its location
  and active timing with gameplay collision data.

Acceptance: no floating props, visible surface gaps, excessive texture repetition,
or hazards hidden by effects; track layout and pickup locations retain parity across
single-player and multiplayer.

### 7. Refine pickups and race feedback

- [ ] Consolidate the duplicate alpine/shared crate builders without changing crate
  indices, collection bounds, cooldowns, respawn timing, or item probabilities.
- [ ] Improve crate proportions, bevels, material contrast, modest beacon treatment,
  contact cues, and bounded rotation/bobbing.
- [ ] Add brief collection and respawn transitions driven by lifecycle state rather
  than visible state alone; use pooled effects and race-time timing.
- [ ] Make held weapon props appear securely attached and correctly scaled behind
  the driver; avoid intersecting spoilers or blocking rear-camera visibility.
- [ ] Coordinate world pickup feedback, item socket, and one transient notification
  so the same event does not overwhelm three parts of the screen.

Acceptance: all eight item types stay recognizable; unavailable crates cannot be
collected; effects reset correctly on restart/map change and remote pickup events.

### 8. Refine UI and HUD hierarchy

- [ ] Retain the amber/dark motorsport identity and existing typefaces/copy. Centralize
  surface, text, spacing, focus, and status treatments in existing design tokens.
- [ ] Give position and speed clear hierarchy, with time/progress secondary. Keep the
  kart, upcoming road, and aiming space free of persistent UI.
- [ ] Reflow bottom sockets and utilities for narrow/short screens instead of relying
  on fixed minimum widths; respect safe areas and keep critical values readable.
- [ ] Unify item/ability ready, active, empty, and cooldown states with icon-plus-text
  feedback and explicit available/unavailable semantics.
- [ ] Restore keyboard navigation and visible focus; reconcile Enter/Space activation
  with global racing shortcuts so focused controls do not trigger duplicate actions.
  Increase touch targets to 44–48px and ensure focus rings survive clipped HUD shapes.
- [ ] Use restrained event announcements, accessible contrast, tabular numbers, and
  reduced-motion treatments. Avoid announcing speed/timer changes continuously.
- [ ] Apply the same hierarchy and responsive standards to title, garage, lobby,
  map selection, pause/results, and replay overlays. Make modals scroll safely on
  short screens, trap/restore focus, and handle Escape consistently.
- [ ] Keep new race UI components in
  `src/components/page-sections/race/` and reusable controls in the appropriate
  shared component folders. Extract touched page sections from `App.tsx` as needed.

Acceptance: no HUD overlap at 375px width or short landscape viewports; all actions
are reachable by keyboard, key presses act once, and dialogs remain dismissible
and readable at increased text size.

### 9. Validate, tune, and document

- [ ] Add meaningful tests for steering geometry/signs, wheel-radius rotation,
  animation priorities/cooldowns, deterministic gesture playback/seeking, cosmetic
  event validation, and pickup lifecycle behavior.
- [ ] Run type checking and the complete behavioral test suite after relevant changes;
  run the production build when requested and consult exact-version documentation
  before using unfamiliar APIs.
- [ ] Prepare manual scenarios for all four maps, eight characters, customization
  extremes, every camera, boost/brake, hit/flip recovery, pickups, pause/restart,
  multiplayer, replay seeks/speeds, keyboard focus, and reduced motion.
- [ ] Leave browser verification to the user unless explicitly asked to perform it,
  as required by `Agent-execution-guide.md`. Visual acceptance criteria remain
  unverified until that manual review occurs.
- [ ] Measure frame time, draw calls, triangles, texture/resource counts, and scene
  transitions once visual verification/profiling is requested. Target a 16.7ms frame
  budget on agreed reference hardware; baseline hardware is not yet specified.
- [ ] Use shared geometry/materials, bounded particles, distance detail, and quality
  settings to keep visual improvements within measured budgets. Verify disposal
  across repeated map/race/garage transitions.
- [ ] Update this ledger after each completed stage, including checks and remaining
  visual tuning needs; do not mark planned work as implemented.

## Dependency and content decisions

- Keep the existing Three.js engine and native CSS/React workflow. No new dependency
  is needed for the planned procedural rig, damping, or HUD transitions.
- Advanced animation option suggested by the creative UI guide: GSAP could coordinate
  complex UI timelines; React Three Fiber could support a future declarative scene
  workflow. Neither is planned here, and either requires explicit user approval
  before installation under that guide. They would add integration scope to this engine.
- Use existing textures first. Any later asset additions must have appropriate usage
  rights, consistent scale, bounded texture sizes, and graceful loading fallbacks.
- First implementation milestone: stages 1–3 (shared dimensions, steering/contact,
  close camera), followed by model/gesture, world/pickup, and UI passes.

## Out of scope for this planning pass

- Full rigid-body simulation replacement, new tracks, new race rules, voice recording,
  and framework migration. These are unnecessary for the requested refinement plan.
- Browser review and hardware profiling remain pending.

## Tandem character pass
- In progress — reshape both riders, restore visible facial anatomy, fit limbs to controls and seats.
- Pending — check all character pairs, animation, type checking and production bundling.

## Imported kart and rider models
- Completed — adapted Kenney Car Kit 3.1 (CC0) to a shared chassis, rally wheel and five riders for the eight racer presets. Source and license are in public/models/tandem.
- Completed — integrated rigid parts with existing steering, gestures, weapon and crash poses. The procedural rig remains available during loading or on asset failure.
- Verified — checked front, side and rear software renders, all eight rider variants, 48 tests, TypeScript, production build and packaged model files.
- Pending — live WebGL race and garage review. This environment denied the Vite server permission to bind a local port.

## Map clearance and focus scenery
- Completed — moved background mountain footprints clear of the entire course, opened the runoff valley and tightened roadside clearance.
- Completed — improved scenery transitions, ground cover, lighting, sloped shoulders, cliff shapes, snow, asphalt wear and shader precision at the finish.
- Verified — 53 tests, type check and production build passed. Checked four WebGL maps at the start and finish and sampled five paths near the finish for intersections. No full timed race or frame-rate benchmark performed.

## Starting grid introduction
- Completed — each driver and rear rider walks up and boards during a dedicated camera shot. Bot and multiplayer races return to the local chase view for the three starting lights.
- Verified — 55 tests, type check and production build passed. Checked WebGL boarding and bot race start. Simulated the server countdown with 2–4 clients in memory. Live network play remains untested.

## Intro music and combat effects
- Completed — race music starts during boarding. Fitted shield plates, branching electrical discharges, ballistic sparks, gun flashes, smoke, and revised weapon models replace generic effects.
- Verified — 57 tests, type check and production build passed. Verified continuous Web Audio playback through GO and inspected combat effects in WebGL. Live multiplayer was not tested.

## Obsidian Caldera
- [x] Added cratered basalt peaks with animated lava channels, cooling edges, arcing ejecta, ash and warm spill light. Anchored the main channels at the existing trenches using nearest-road clearance. Preserved race hazards and collision rules.
- [x] Replaced three scroll updates on a shared lava texture with a single clock-based update. Scaled particle counts by quality, culled distant fountains and kept reduced-motion scenery static.
- [ ] Source review only. In-game river alignment, shader appearance and frame rate are unverified. No browser or automated checks performed.

## New Year sky show and dark interface
- [x] Added paired fireworks, trails, willow and ring bursts, and five sky formations. The start and finish read Happy New Year 2027 for this edition. The finish stays lit. Wishes, signs and HUD greetings follow the race edition and the existing UTC event window.
- [x] Restyled title, loading accents, course selector, lobby, garage, instruments, dialogs and replay controls with 70% black panels, white text, gold highlights and separate warning colors.
- [ ] Source review only. Live shader appearance, performance and contrast across maps remain unverified. Automated tests and browser checks skipped per request.

## Driver ability effects
- [x] Added 1.8-second player callouts with driver colors, ability names, action text and eight edge motifs. Harpoon feedback reflects actual target acquisition. Preserved warnings, pause timing and reduced-motion text.
- [x] Shared the eight silhouettes with pooled in-world bursts for local drivers, AI, remote drivers and replays. Registered their textures for startup and disposal.
- [ ] In-game timing, narrow-screen fit and graphics performance remain unverified. No automated tests or browser review performed.

## Weapon detail and startup
- [x] Refined all eight in-engine weapon props with fitted hardware and added eight release textures to the existing pooled sprites. Wired live, remote hazard and replay events.
- [x] Gated title, shortcuts and direct starts on crew, surface and effect loading, thumbnail creation and first render. Added an alpine splash with item-based progress and a retry action. Missing required assets now keep the splash visible instead of silently replacing the crew.
- [ ] Live WebGL appearance, timings and network error recovery remain unverified. Source review only per user instructions.

## Nitro and hover firetails

- [x] Replaced flat cones with textured, nozzle-anchored jets. Each uses a shared turbulence map, crossed ribbons and an end glow in one draw. Animation follows race, replay or showcase time.
- [x] Added speed-dependent exhaust length and rearward sweep beneath folded wheels. Aligned preview wheel height with hover races.
- [ ] In-game appearance and performance remain unverified. No automated tests or browser review performed.

## Realism correction

- [x] Reviewed the MakeHuman source renderer, original inverse bind matrices, Blender simplification, material depth handling, two-joint IK and vehicle construction references.
- [x] Restored original mesh attributes and embedded texture payloads for all five humans. Removed unused animation and facial target data during packaging.
- [x] Corrected joint orientation using rest transforms and two-joint IK. Separated skin, eyes, hair and clothing materials. Added fitted harnesses and rebuilt the tandem bodywork, controls, suspension and wheels.
- [x] Manually reviewed posed geometry in Blender across three crew pairings. Adjusted seat clearance, hand placement and rail mounts. The supporter’s fingers still sit loosely around the rail in the last close-up.
- [ ] In-game movement, WebGL materials and performance remain unverified. Five higher-detail crew files total about 21.5 MB across eight presets. No automated checks run at the user's request.

## New Year event and graphics

### Implementation status
- [x] Reviewed camera-centered material detail, speed stretch, instanced scenery LODs, ACES, shadow tracking, environment lighting and existing PBR assets.
- [x] Implemented Midnight Horizon, a separate 4.91 km layout, and seasonal lighting and countdowns across all six existing maps. New races use the annual December 26 – January 7 UTC window. The server sets the edition for multiplayer and replays store it.
- [x] Added camera-distance ambient occlusion, motion-sensitive peripheral blur, adaptive pixel budgets, focus-dependent detail, shadow and PBR refinements. Crisp and software rendering bypass the HDR screen pass.
- [x] Added a cable-stayed night course, rooftop firework launches, colored light spill, spatial reports, finish drones and foil showers.
- [x] Adapted five CC0 MakeHuman avatars to eight presets using Blender. Added seated skeletal animation, walking and boarding, headsets, gesture and weapon targeting for the driver and supporter. Updated kart seat edges, diffuser, fasteners, and brake LEDs.
- [ ] Visual review of rider fit, lighting, replay and performance remains pending. Earlier TypeScript and 67 tests passed before later changes. Per user request, automated testing stopped before the avatar and venue refinements. No browser review performed.

### Completed

- [x] Reviewed the six-map catalog, shared course geometry, Stratosphere Skyway hover behavior, track selection, multiplayer countdown, and replay setup. Documented the proposed event and implementation sequence below.

### Player experience

**Midnight Horizon** is the working name for a new point-to-point hover-kart race above a cloud sea. The grid faces a distant city skyline at blue hour. The course climbs through a gap in the clouds, crests into a wide horizon reveal, sweeps around a distant fireworks display, then descends toward an illuminated “Happy New Year” finish. Use broad turns and shallow grades for the initial layout. Set the published distance after measuring and playtesting the graybox. Keep the existing steering, boost, combat, and recovery controls.

Use the existing starting lights as the in-race countdown. On GO, a distant first burst signals midnight and the skyline shifts to its celebration lighting. At the finish, steady gold arches and a recurring distant display give every racer a view of the finale. Match the visual treatment to each existing map.

| Map | Celebration treatment |
| --- | --- |
| Pinecrest Pass | Lodge string lights and gold pennants around the grid and finish |
| Neo District | Rooftop countdown screens and a coordinated skyline light sweep |
| Obsidian Caldera | Gold rim lanterns and a finish marquee visually distinct from geysers |
| Glacier Summit | Warm lantern arches and snow-lit banners with clear ice-patch visibility |
| Stratosphere Skyway | Illuminated balloon envelopes and distant fireworks below the deck |
| Redrock Dunes | Finish-village lanterns and banners across the canyon overlook |

### Original implementation plan and acceptance criteria

- **Separate course geometry from scenery.** Extract a shared, versioned course definition from `src/game/trackMath.ts` with samples, distance, start and finish, bounds, boost pads, and pickup anchors. Keep all six current maps mapped to the existing course. Pass the active course through the world builders, physics, bots, cameras, minimap, progress, recovery, combat placement, and replay. Check multiplayer rules that use course-relative distances or pickup indices. Establish legacy parity before introducing the new route.
- **Build and tune Midnight Horizon.** Register the new map in `src/game/maps.ts`. Graybox its own route and tune the grid, lines of sight, overtaking widths, camera clearance, and finish runoff with bots. Reuse the sky-deck geometry helpers and model hover capability as map data so both aerial maps use the same kart, camera, and weapon-height behavior. Build a dedicated night world with cloud layers, city silhouettes, edge lights, and a finish arch. Add the map preview and derive its published length from the measured route.
- **Add one reusable celebration layer.** Store per-map decoration anchors and colors in data. Attach the layer to the world lifecycle in `buildWorldByMapId` so it disposes on map changes. Place decor and particles outside the playable corridor and keep existing hazard cues readable. Use instanced props, bounded particle pools, distance culling, and restrained exposure. Offer a static-light version for reduced motion and a lower effects tier for constrained devices. Keep audio within existing volume controls if celebration sound effects are added.
- **Wire event availability into the existing flow.** Use a shared event definition with a stable edition ID and a configured UTC window. Treat the multiplayer room server as authoritative and use the same published window for offline availability. Feature the course in the track selector and lobby during the event and keep it an explicit choice. Use the existing typed WebSocket flow to validate availability at race start and freeze the map, course revision, and event edition for the race. If the event ends in the lobby, return the selection to a standard course with a clear status message. Let active races and race restarts retain their frozen context. Fall back to Pinecrest for an expired saved event selection.
- **Keep races and replays consistent.** Drive visual cues from a seeded timeline anchored to race start. Use the multiplayer start timestamp and replay clock so seeking, pause, restart, and repeated countdown messages produce consistent cues. Store the course revision and event context with new replays and resolve older replays through the existing course. Keep historical content available for playback after the event ends. Provide a visible, keyboard-accessible event entry and clear availability text in the existing UI.
- [ ] **Verify before release.** Cover legacy course parity, start and finish, world/physics/minimap alignment, hover and combat placement, event-window boundaries, room validation and synchronization, old replays, and deterministic replay seeking. Run `npm run lint` and `node --import tsx --test src/game/*.test.ts`. Prepare manual checks for solo and multiplayer starts and finishes, all six decorated maps, expiry during a lobby or race, reduced motion, and narrow screens. Compare frame time, draw calls, and resource use with Stratosphere Skyway on agreed hardware, including repeated map changes. Reserve browser verification for a user request.

### Proposed launch defaults and decisions

- Limited-time access for new races, with completed event replays available afterward. The annual window uses UTC and the year displayed is the incoming year.
- The first release uses standard race rules and existing vehicle controls. Free flight, event rewards, and leaderboards are outside this plan.
- The existing Three.js and React stack supports the proposed effects. GSAP is an option if a later UI pass needs coordinated timelines and would require approval to add.
