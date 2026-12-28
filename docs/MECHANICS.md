# Changing Mall Bats

Start with the row for the behavior you want to change. Search for the symbol in the file named here. [Systems](SYSTEMS.md) covers ordering, persistence and the rules in play.

| Change | Authority in `src/game/` | Check in `scripts/` |
| --- | --- | --- |
| Time step or pause | `engine/clock.ts` advances time in fixed steps. `sim.ts` orders each step. | `check-architecture.ts`, `check-transitions.ts` |
| Search or movement | `engine/navigation.ts` searches. `world.ts` supplies edges, access and costs. `engine/movement.ts` follows the path. | `check-transitions.ts` |
| Balance bot | `manageGood` in `src/dev/autopilot.ts` stocks up before meals, calls Bats home under alarm and uses `planningShift`, `furnish` and `pickJob` to plan one shift at a time. | `balancePlayer` in `check-diagnostics.ts` covers the first night, rest, recall, Sunday hours and reload. |
| Opening tutorial | `guideStep` in `objectives.ts` selects the goal. `assignJob` in `commands.ts` records the day assignment. `updateObjectives` in `sim.ts` settles rewards and reveals the auction. | `check.ts` → `guide` covers old camera replays, building ahead, both shifts, a reload before the first payout, rewards and Day 4. |
| Opening HUD | `startGame` in `../ui/App.tsx` sets the paused start and panel defaults. `openingPrompt` and `guideShift` in `../ui/opening.ts` point to the next control. `suggestDeck` in `../render/placement.ts` checks the six tiles with `previewDrag`. `attachInput` in `../input.ts` releases the tool after a guided purchase. | `check.ts` → `guide` checks control targets and plays the suggested layout through the auction news. In a new game, press B, pick plywood, drag the outline, then place a bag. Check the clock stays at 9:35 PM and J opens Night. Assign both shifts, start time, then press Tab after the first catch to check the camera returns home. |
| Job unlocks | `JOBS` and `unlocksAt` in `defs.ts` supply the [level menu](../src/ui/panels/Levels.tsx) and level-up banner. Check `execute` in `commands.ts` and `jobBlocked` in `crew.ts` for assignment and work. | `jobs()` in `check.ts`, `campaignPacing()` in `check-transitions.ts`. Compare both shifts against the level list in play. |
| Job duration | `defs.ts` defines cycles. `crew.ts` applies modifiers in `baseCycle`. | `check.ts` |
| eBay sales | `ebay` in `sim.ts` sells the lot and records the receipt. | `ebayReceipts` in `check-encounters.ts` |
| Pay, materials or estimates | `rules/rewards.ts` defines terms. `crew.ts` applies them in `doCycle`. `jobs.ts` formats estimates. | `check-architecture.ts`, `check.ts` |
| Repeat shifts and Heat | `recordFloorShift` and `floorExposure` in `rules/familiarity.ts` share the rates from `JOB` with `detection` in `npc.ts`, `doCycle` in `crew.ts` and `dayHeatLabel` on the board. | `familiarity` in `check-transitions.ts` |
| Night patrols and Knock | `recordRaid`, `patrolStops` and `nightRisk` in `security.ts` track recent targets. In `npc.ts`, follow `patrolDetour` through `updateGuard` and `detection`. The preview and `knockCeiling` share `knockTarget`. | `patrolDetours` and `pursuitKnock` in `check-gary.ts` |
| Sighting alerts | `detection` in `npc.ts` logs sightings and sounds the first alarm. `closeCall` in `security.ts` chooses which Bat to show in `NightWatch` in `src/ui/hud.tsx`. | `check-gary.ts` → `sightingAlerts` and `runIns`. |
| Guard catches and returns | `guardRecord`, `probationUntil` and `nextCatch` in `security.ts` drive `nightWarning` in `../ui/format.ts` and `guardCatch` in `crew.ts`. `applyChoice` in `events.ts` records bail or county. `updateCrew` handles the return and `staffing` in `commands.ts` holds routine slots. | `runIns` in `check-gary.ts` |
| Bat status | The roster and Job Board share `BatMeters`, `SecurityBadge` and `AwayBat` in `../ui/BatStatus.tsx`. `awayStatus` in `../ui/format.ts` supplies the return time. `pickCrew` in `../render/renderer.ts` identifies the Bat for clicks and hover. | `runIns` and `sightingAlerts` in `check-gary.ts`. Pause `?try=kingdom`, hover both bars and compare Energy and Heat with the expanded card and Job Board. |
| Recruitment limit | `MAX_BATS` in `defs.ts`, `crewFull` and `closeLadder` in `recruit.ts`. In `events.ts`, the cap applies to `offerCandidate`. Gary’s separate offer runs through `dailyCandidates` and `applyChoice`. See `restoreGame` in `serialization.ts` for pending offers. | `fullHouse` in `check-encounters.ts` |
| Scheduling | `cancelJob` in `commands.ts` restores the routine for one-off orders and clears regular assignments. `offered` in `commands.ts` filters the board and assignments. `finishNightOrder` in `orders.ts` changes a completed order to Rest for tonight. Assigning another job in `commands.ts` can redirect the trip home. `clearFriesAssignments` retires Gary’s fries run when he joins. `crew.ts` decides what can run now. | `shifts` and `gameplayChecks` in `check.ts`, `check-kingdom.ts`, `calendar` and `campaignPacing` in `check-transitions.ts` |
| Furniture unlocks | `inBuildCatalogue` in `defs.ts` handles gifts and calendar arrivals. `unlocksAt` lists level rewards. `execute` in `commands.ts` checks the catalogue and level on purchase. | `furniturePacing()` in `check-transitions.ts` |
| Furniture prices | `BUILD` in `defs.ts`, `addObject` in `world.ts` and `removalCash` in `rules/construction.ts` preserve the purchase-era catalogue price. | `furnishingPrices` in `check-home.ts` |
| Furniture rotation | `nextRotation` and `mirroredRotation` in `defs.ts` count clockwise turns from the catalogue art. `rotateObject` in `rules/construction.ts` turns a placed item. `furnitureView` in `../render/placement.ts` selects the front or rear and its mirror for placement, hauling and display. | `furnitureRotation` in `check-home.ts`. In `?try=kingdom`, select the PC and press R four times. |
| Hide purchases and signs | `decoyPrice` in `inspections/resolution.ts` quotes each room’s Taxidermy Raccoon. `signCovers` in `inspections/types.ts` is shared by `canPlace` and `forecastInspection`. `removalCash` in `rules/construction.ts` uses remaining sign charges. | `decoys` in `check.ts`, `warningSigns` in `check-inspections.ts` and `hidePrices` in `check-home.ts`. |
| Leaky Bucket | `dripSabotage` and `strainStore` in `sim.ts` push a tenant toward closure. `closeStore` in `events.ts` removes the bucket when the store closes. | `stores` in `check.ts`. |
| Noise insulation | `computeDerived` in `world.ts` picks the strongest insulation on each tile. `computeNoise` in `sim.ts` applies it after sound spreads. | `acousticPanels` in `check-home.ts` checks coverage and overlap with foam after a save. |
| Construction, moves and Wall to Wall | `world.ts` owns occupancy and power. `rules/construction.ts` owns costs, hauling, refunds and `checkWallToWall`. | `check-home.ts` and `playtest` in `check.ts` |
| Equipment upgrades | `EquipmentUpgrade` in `../ui/hud.tsx` shows `UPGRADES` from `defs.ts`. `upgradeObject` and `clearJam` in `rules/construction.ts` charge separately. See `baseCycle` in `crew.ts` and `skimRackets`, `meteredWatts` and `powerProjectRatio` in `sim.ts`. | `equipmentUpgrades` in `check-home.ts` checks the bill preview, repair, prices and reload. |
| Ceiling boundary | `lastCeilingRow` and `ceilingRoomAt` in `layout.ts` keep the doorways clear for shoppers. | `playtest` in `check.ts` and `policeRoutes` in `check-inspections.ts` |
| Electric bills and store names | `billPreview` and `billReview` in `sim.ts` use `roomLabel` in `storefronts.ts` for the current pop-up, tenant or original store. Inspection texts and results use the same name. | `popupBills` in `check-transitions.ts` |
| Food costs | `canAffordFood` and `spendFood` in `needs.ts` cover shortfalls. `foodChoice` and `applyChoice` in `events.ts` handle invitations and holidays. `jobBlocked` and `doCycle` in `crew.ts` handle fries. | `foodCosts` in `check-encounters.ts`, `floorSleep` in `check.ts` |
| Meals and mood | `nextMeal` in `needs.ts` feeds `serveMeal` and `../ui/panels/MoodReport.tsx`. Follow `moodReport` to `hourlyMood` for changes over time. `visitorBody` in `events.ts` shows meal needs when recruiting. | `meals` in `check-dialogue.ts`, `floorSleep` and `playtest` in `check.ts`, `check-transitions.ts` |
| Bat conversations | `updateHomeTalk` in `dialogue.ts` chooses a speaker and saves a possible reply. `homeLine` checks that the speaker is still available. | `conversation` in `check-dialogue.ts` covers a reload, interruptions, a new bed and overtime. |
| Overheard complaints | `complaints` in `sim.ts` and `startVisit` / `finishSale` in `retail.ts` mark lines heard upstairs. See `counterTalk` and `overheardRoom` in `dialogue.ts`. | `storeConversation` in `check-dialogue.ts`. In `?try=kingdom`, pause near 4:17 PM and press Tab to compare both floors at Coles. |
| Speech bubbles | `drawAgentHud` in `../render/renderer.ts` collects speakers and reserves space for name tags and detection. `SpeechTrack` and `placeSpeech` in `../render/speech.ts` handle reading time and placement. | `checkSpeech` in `check-rendering.ts` |
| Shared games and keepsakes | `idleThought` and `pastime` in `downtime.ts` supply personal items and callbacks. `homeActivity` pairs resting Bats with nearby players for `crewThought` in `crew.ts` and `drawCrew` in `../render/renderer.ts`. `deskBreak` uses Gary’s existing patrol stop. | `sharedGames` in `check-home.ts`, `petAndKeys` in `check-gary.ts`. In `?try=kingdom`, watch the card table around 6 PM. |
| Bandit’s activity | `CrewCard` in `../ui/panels/CrewPanel.tsx` uses `crewThought` in `crew.ts` and `BANDIT_SKILLS` in `bandit.ts`. `visibleBandit` supplies the position for the card, map and camera. | `hijinx` and `foodCourtTalk` in `check.ts`. Click Bandit to expand his card. Verify 5/5/0 and an unchanged Bat count. |
| Bandit’s stash | `homeMinute` hides it and `uncover` reveals it in `homeDetails.ts`. The floor, tooltip and click handler share `exposedStash`. Selecting it opens `StashCard` in `../ui/hud.tsx`. | `checkHomeDetails` in `check-home.ts` covers moving furniture, reloading and covering the stash. Click the exposed sock, press Esc and place foam over it. The next click should select the foam. |
| Living standards and downtime | `livingStandards`, `trackWorkload`, `unwind` and `securityStress` feed `moodReport` in `needs.ts`. See `revealInspection` in `inspections/resolution.ts` for evidence. | `livingStandards`, `downtime` and `securityMemories` in `check-home.ts` |
| Tenant reactions | `complaints` in `sim.ts` triggers clerk visits via `checkCeiling` and `updateClerk` in `retail.ts`. Check `StoreComplaint` in `../ui/hud.tsx` and `drawRoomLabels` in `../render/renderer.ts`. | `radioScanner` in `check-kingdom.ts`, `?try=kingdom` |
| Mall PA | `pa` in `ops.ts` logs each call and chimes for special announcements. `LogPanel` in `../ui/panels/LogPanel.tsx` shows the latest activity and History. | `checkMallDetails` in `check-mall.ts` |
| Cellphone and Radio Scanner | [`phone` and `transmit`](../src/game/ops.ts) deliver private texts and powered radio calls. [`Pocket` and `FlipPhone`](../src/ui/panels/LogPanel.tsx) preview and open the latest text. [`Recordings.playPhone`](../src/audio/recordings.ts) plays the buzz synced to `phone-buzz` in `styles.css`. [`rollNightScore`](../src/game/events.ts) sends the Hot Tip from `SCORE_SPECS`. [`scheduleInspection`](../src/game/inspections/scheduling.ts) sends Night shift’s text from `INSPECTORS[kind].message`. In `sim.ts`, `complaints` sends the earlier tenant call. [`RadioScanner`](../src/ui/panels/Scanner.tsx) pairs each channel with the crew’s notes. | `playtest` and `newSystems` in `check.ts`, `radioScanner` in `check-kingdom.ts`, `resumeVisit` in `check-inspections.ts`, `?try=scanner` |
| Following a Bat | `toggleFollow` in `src/app.ts` serves the crew card, Night Watch and F. `updateFollow` in `src/main.tsx` uses `rosterMember` to track a Bat or Bandit across both layers. Only automatic solo trips end on the climb home. | In `?try=kingdom`, follow a Bat with a night job. Watch the descent, call them home and check the camera stays with them upstairs. Pan to release, then toggle F twice. |
| Sprite scale and zoom | `pixelZoom` in `src/render/iso.ts` picks zoom steps for `Renderer.stepZoom`. `drawBentFrame` in `src/render/draw.ts` keeps the feet planted. `padBase` in `scripts/art/prepare.ts` aligns furniture rotations. | `checkSprites` in `scripts/check-sprites.ts`. In `?try=kingdom`, try + and − after wheel zoom, compare walking and working Bats and rotate the futon. |
| Sprite outlines and ladder continuity | `selectiveInk` in `scripts/art/ink.ts` samples each frame independently. `openCounter` in `src/render/renderer.ts` anchors the open food stall labels. | `bun test scripts/art/ink.test.ts` checks outlines and both sides of the hatch. Inspect (9, 3) on both levels and the food court at opening and after close. |
| Art selection and build | `savePick` in `scripts/art/review.ts` and `scripts/art/build.ts` share `selection` and the functions in `scripts/art/prepare.ts`. `checkFurniture` protects rear views and sleeper transitions. See [the art guide](../art/STYLE.md). | `bun test scripts/art/*.test.ts`, `npm run art:build` and `checkSprites`. Compare each bed from both sides in Art Review. |
| Character animation and uniforms | `finishCharacter` in `scripts/art/character.ts` registers the stride and applies local corrections. `uniformPixels` in `src/render/uniformPalette.ts` supplies both Art Review and the game. | `checkCharacterArt` in `scripts/check-character-art.ts`. Scrub the skater, kiosk worker and K9 through eight directions. |
| Building and hauling visuals | `freshView` in `src/app.ts` projects the pointer using the current camera. `onDeck` in `src/render/renderer.ts` and `haulPose` in `src/render/haul.ts` coordinate furniture, occupants and light. `placeNameTags` in `src/render/roster.ts` prioritizes the selected Bat. | `checkRendering` in `scripts/check-rendering.ts`. Zoom over a placement, then buy without moving the pointer. Move an occupied bunk and a powered PC, and reload while the dolly is moving. |
| Camera panning and clicks | `beginPan` and `panDelta` in `src/pan.ts` separate clicks from drags. `attachInput` in `src/input.ts` picks a Bat on press and commits a click on release. Build, move and sell keep the left button. | `checkPan` in `check-rendering.ts` covers jitter, direction changes and tool priority. Drag from a Bat, then click it. With plywood selected, right-drag to pan, left-drag to build and right-click to cancel. |
| Viewing home and night trips | `attachInput` in `src/input.ts` handles H, Home and focus loss. `Renderer.frameHome` fits the deck. `frame` in `src/main.tsx` follows a solo descent when `cameraIsFree`. `src/platform/preferences.ts` reads Settings. | Open J with a bed selected, assign Fountain Fishing, close J and watch the descent. Try H, Home, then Esc in `?try=kingdom`. In Settings, change interface size and compare the Job Board. |
| Construction and fountain feedback | `worldCue` in `ops.ts` takes successful placements, `checkWishes` and `doCycle` payouts to `WorldFeedback.draw` in `src/render/feedback.ts`. | `check.ts` checks coins against the bank and reload. Place a Futon with a drifter, and check the name on the heart and the History location. |
| Shop merchandise | `furnish` in `layout.ts` places fixtures. `fixtureSprite`, `fixtureVariant` and `zellersStock` in `../render/departments.ts` select the room and seasonal artwork. | `art/merchandise.test.ts` checks the placed stock, seasonal slots and clearance bin. |
| Seasonal storefronts | `clearanceSign` in `lastShift.ts` supplies `Renderer.drawSigns`. `shopGarland` in `src/render/mallDetails.ts` uses the Zellers tree season. `announceOpening` in `sim.ts` selects December PA lines. | `checkMallDetails` in `check-mall.ts`. In `?try=kingdom` use Tab to compare Coles and the empty Blockbuster. |
| Inspection camera and slowdown | `frame` and `watchNight` in `src/main.tsx` handle visits and close calls. `currentSpeed` and `selectSpeed` in `src/app.ts` apply the player's override. | In `?try=dale`, start at 8×, check the ladder at 1× and change speed during the search. |
| Evening light | `daylight` in `src/render/daylight.ts` blends the ambient light after sunset. `drawSky` in `src/render/lighting.ts` uses the same timing. | `lighting()` in `check.ts` |
| Inspection triggers | Start at [`scheduleInspection`](../src/game/inspections/scheduling.ts). `rollInspection` handles routine visits there. In `sim.ts`, see `reportStore` for complaints and lockdown, `billReview` for electricity and `heistAftermath` for police. `events.ts` schedules fire and pest visits. | `check-kingdom.ts`, `inspections()` in `check.ts` |
| Inspector rules and movement | [`INSPECTORS`](../src/game/inspections/types.ts) defines each visitor’s search, evidence, distractions and outcome. [`dispatchInspector` and `updateInspector`](../src/game/inspections/lifecycle.ts) take the visit from arrival through departure. | [`resumeVisit`](../scripts/check-inspections.ts) reloads every kind on the way in and on the ladder. `policeRoutes` checks both routes at every ceiling location. |
| Inspection area and consequences | [`searchTiles`](../src/game/inspections/search.ts) → [`forecastInspection`](../src/game/inspections/evidence.ts) → [`revealInspection`](../src/game/inspections/resolution.ts). The board and results share the forecast, including `traceWiring` and `followScent`. Dale also records what passes through his beam in `sweepCrew`. | [`checkInspections`](../scripts/check-inspections.ts), `inspections()` in `check.ts`, [inspection replay](#reproduce-a-run) |
| Random events and closures | In `events.ts`, `rollNightScore` rotates Hot Tips before `planDay` draws an event. `randomHourly` rechecks eligibility, including the gap between Zellers returns. `restoreEventHistory` recovers recent offers from older saves. `rules/nightClosures.ts` tracks inventory and fountain maintenance. | `tipRotation` and `nightClosures` in `check-encounters.ts` |
| Zellers returns | The `clearance` event in `events.ts` adds `ZELLERS_RETURN_PARTS` to Dock Pallets. `activeReturnsPageId` in `jobs.ts` controls the Receiving shortcut and the extra parts label in `StaffCard`. `limitText` shows the remaining parts for every delivery. | `dockReturns` in `check-encounters.ts` |
| Charity Wishing Well | `poolCharityCash` in `events.ts` adds the fundraiser to Fountain Fishing. `hotTipTarget` in `orders.ts` links the phone and board to that job. `cashTerms` in `rules/rewards.ts` sets the rate for both the estimate and `doCycle` in `crew.ts`. | `charityFountain` in `check-encounters.ts` covers regular fishers, the last coin and old orders on reload. |
| Choices and callbacks | `startHijinx` and `resolveHijinx` in `hijinx.ts` handle gifts and skill practice. Only stories with an `encore` can return after `ENCOUNTER_GAP_DAYS`. Arrest warnings and outcomes share `heatGain` in `crew.ts`. `patrolNote` runs at dawn and `pretzelDelivery` at closing. `choices.ts` encodes decisions. | `encounterRotation`, `eventChoices`, `hijinxWarnings` and `favors` in `check-encounters.ts`, `check-gary.ts` |
| Crew photo | [CrewPhoto](../src/ui/CrewPhoto.tsx) opens the print from Pause and the results. [drawCrewPhoto](../src/render/crewPhoto.ts) frames the most furnished area with `Renderer.drawHome` and poses the whole crew. | In `?try=kingdom`, open Menu → Crew photo → Save photo. Check all six Bats, their names, the date and the furniture in the PNG. Close with Esc and compare the paused view. |
| Auction and ownership | `ending.ts`, `storefronts.ts` | `check-transitions.ts` |
| Web analytics | [`startGame` and `returnToTitle`](../src/ui/App.tsx) open and close a play session. [`frame`](../src/main.tsx) reports progress after simulation. [`createAnalytics`](../src/platform/analytics.ts) measures time and sends changes to Umami. | [`checkAnalytics`](../scripts/check-analytics.ts) covers timing, saves, multiple levels, achievements and both endings. |
| Saves | `state.ts` and `serialization.ts` handle the save format and migration. In `../platform/saves.ts`, `trackSave` remembers the loaded slot, `writeSlot` checks for conflicts and backs up the last distinct save, and `readSave` checks portable files. See `SaveProblem` and `LoadMenu` in `../ui/saves.tsx`. | `check-architecture.ts`, `check.ts`, `checkSaveRecovery` in `check-saves.ts`. Open the same save in two tabs, save in one and reload the other. The newer save must survive. |

## Read play sessions in Umami

In Events → Properties, filter to `session-end` for one duration per completed play session. A session starts at `game-start` or `game-load` and ends on return to title, replacement by another game or leaving the page. `durationSeconds` counts visible time including planning and pauses. `runningSeconds` counts only visible time with the simulation running, regardless of speed.

Every five visible minutes and when the tab goes into the background, `session-checkpoint` records the cumulative times in case the browser closes without sending the final event. Don't add checkpoints together. A tab restored from the back/forward cache resumes its session.

`level-up`, `achievement`, `victory`, `defeat` and `keep-playing` include both clocks, difficulty, campaign day, level, crew size and ownership. Filter outcomes by `ending` and unlocks by `achievement`. Gameplay events run on HTTPS builds with developer tools disabled and exclude preview trials.

## Reproduce a run

Run these from the repository root with Bun. The default opening skips the introduction. The inspection fixture puts a sleeping bag above the corridor and schedules Dale for the next minute. The December previews use their original fixed seed.

```sh
bun scripts/scenario.ts inspection --seed 42 --minutes 120 --json
bun scripts/scenario.ts kingdom --save /tmp/kingdom.json
bun scripts/scenario.ts --load /tmp/kingdom.json --minutes 30 --json
```

To replay a sequence, save the following array as `/tmp/inputs.json` and run `bun scripts/scenario.ts opening --seed 7 --inputs /tmp/inputs.json --json`.

```json
[
  {"type":"build","item":"deck","x":10,"y":3},
  {"type":"assignJob","crewId":1,"shift":"night","job":"fountain"},
  {"type":"advance","minutes":42.25}
]
```

The report includes the starting summary, inputs, new entries still in the 120-entry log and final summary. Advance stops at a decision or ending. For a decision, use the modal ID and an enabled action from `after.decision` in a `resolveChoice` command. Use `--save` and `--load` for full checkpoints. The runner accepts the same save format as the developer panel.

To replay a drag, pass the tiles in row order, left to right from the top row. Use one command per gesture so the reward for completing a goal cannot buy extra tiles during that drag.

```json
[
  {"type":"buildArea","item":"deck","tiles":[[10,3],[11,3],[12,3],[13,3],[14,3],[15,3]]},
  {"type":"demolishArea","layer":1,"tiles":[[14,3],[15,3]]}
]
```

## Follow a Bat

```sh
bun scripts/scenario.ts kingdom --minutes 120 --trace Jared --json
```

Use a name, a crew ID or `all`. The optional `trace` array records decisions when a Bat chooses its next activity. Check the assigned job, shift, energy, previous and next states, blocker, thought and any route retry time. A Bat can keep working or sleeping for the entire interval without a new decision. Observers stay with one running game and never enter saves or previews.

## Compare balance

```sh
bun scripts/bot.ts normal 1 --report
bun scripts/compare.ts --baseline HEAD --seeds 6
bun scripts/compare.ts --baseline HEAD --seeds 2 --styles good,bad,chaotic --minutes 1440 --json
```

The bot report samples the crew at noon on November 22 and separates sightings, escorts, probations and arrests. Its `planning` field counts day and night reviews and how many assignments the bot changed or kept, including Rest. Away Bats are excluded.

The Good player checks the board at opening and closing, with a night review on closed days. It compares skills, existing routines, available slots, food, Heat and patrol risk. It uses a fixed home layout and checks supplies and security on the game clock. Win rates describe this one simulated playstyle.

The comparison runner extracts the chosen revision's simulation and autopilot into a temporary directory. It leaves your checkout alone. Use a trusted commit with the same game and autopilot entry points, or pass `--baseline-dir /path/to/snapshot` for an uncommitted baseline. Each side runs its own autopilot with the same seeds from 1 through N. Random planning choices use a separate seeded stream. Difficulty defaults to normal.

The report groups games by style. Win rate counts finished games only. Cash, arrests and inspections use the final state at the ending or requested time limit. First profit means cash rose between two consecutive 6 a.m. checkpoints, excluding the partial opening day. The median includes only runs with a profitable day. The first difference is the earliest observed change in the readings listed in `scripts/compare-pair.ts`, sampled at startup, after planning and after each advance of up to five minutes. Use the JSON pairs to see individual outcomes.

`npm run check` plays short seeded chaotic runs on each difficulty and compares continuations across save and reload. The full balance bot and comparison runner check the working game's resources, energy, suspicion, object placement, hauls and workstation assignments every five game minutes. Failures include the seed and game minute. Add new constraints in `scripts/invariants.ts` and a failing fixture in `scripts/check-diagnostics.ts`.

## Change a rule

- Keep balance values in the rule used by both the forecast and the outcome. Draw randomness only when applying the outcome.
- Use `execute(s, command)` for player actions. It returns null on success or a blocker on failure. Use `preview` to run a command on a fork, or a focused query such as `staffing` for a hot UI path.
- Use `forkGame(s)` from `serialization.ts` for independent experiments. Use `rand(s)` for simulation rolls. Declare persistent flags in `GameFlag` and keep browser APIs outside `src/game`.
- Add a focused check for the changed outcome. Run `npm run check`, then follow [CLAUDE.md](../CLAUDE.md) for the full checks. The balance bot and Good autopilot share a plan and use the same commands as the job board.
