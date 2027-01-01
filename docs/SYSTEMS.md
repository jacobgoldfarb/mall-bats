# Mall Bats Systems

Each run has a serializable `GameState` and a private runtime. The [mechanics index](MECHANICS.md) maps rules to files and checks. Player decisions go through `execute` in `commands.ts`. The browser drives the clock and drains feedback in `main.tsx`. The simulation runs headlessly.

Read this before changing rules. `docs/VOICE.md` still owns copy.

## Play the December scenario

Run `npm run dev -- --host 127.0.0.1` and add `?try=kingdom` to the printed URL. For a local static preview, build with `VITE_KINGDOM_PREVIEW=1 npm run build` and serve `dist`. The scenario opens paused on December 2 in a free slot. Reloading the same tab resumes that save. A new link with no free slot opens the title screen.

Use `?try=scanner` to try the powered Radio Scanner after an overnight run with calls on all three channels.

Check the complaint over Coles and let the clock run until the store calls. To see the visit immediately, use `?try=dale` and press Space. The preview begins downstairs as Dale approaches Coles. For the heist, press P and choose Plan on the Hot Tip or open the night board with J. Assign Jace to Trip the Breakers and Brandon to The Charm Job. The scenario uses the ordinary simulation. `scripts/check-kingdom.ts` exercises both decisions.

## One tick

`tick(s, minutes)` accumulates elapsed time and takes fixed half-minute steps. `pendingMinutes` keeps the fraction across frames and saves. A modal or ending interrupts the advance and discards unused time. The renderer interpolates moving characters between consecutive steps.

Each step, in order:

1. Advance `s.time`.
2. On a phase change, `onPhase` (PA at open, send the crew home at closing).
3. On a new mall-day, `newDay`.
4. On a new hour, `onHour` (mood, inspection roll, meals at 8:00 and 20:00, the scripted calendar, Monday's power bill at 8:00).
5. On a new minute, `perMinute` (noise, smell, complaints, power stolen, eBay, staff, shoppers while the mall is open).
6. Move NPCs, then each Bat (`advanceHaul` or `updateCrew`, then heat cools), then Bandit and detection.
7. Start inspections whose time has come, drop finished ones, then check eviction, an empty crew and the final date. The noon auction runs in the hourly step and can end the run there.

A mall-day turns at 6:00 AM, not midnight. The day key is `dayOf(s.time - 360)`. That is when suspicion decays, a worked night with nobody spotted counts toward the clean streak, food spoils, pools refill, Gary checks for 100 goodwill before affinity slips, store strain fades, rent comes out, the morning report sums yesterday's `tally`, and `planDay` draws the day's random event into `agenda`. `lastDay` stores that key. Set it if you jump the clock, or the day fires again.

Phases come from `phaseAt`: night, morning (from 6:00 until open), open, closing (90 minutes after close). Sunday hours differ. A few calendar days are closed or short. Jobs only run during `open` (day job) and `night` (night job). Morning and closing count as rest. On Black Friday the night ends at 4 AM and the day shift begins at 5 AM. Recalls last through the shift even across the 6 AM report. Doorbuster counts income across the calendar date.

## Dirty derived state

`getDerived(s)` rebuilds the maps the sim reads: what occupies a tile, which objects have power, beds, nooks, insulation, smell fans, signs. The rebuild also writes `powered`, `supplyLoad`, and `tapRoom` back onto the objects.

Each game caches its own derived map. Use `addObject`, `removeObjects`, `relocateObject`, `setDeckTile`, `changeTenant` and `setPopup` in `world.ts` to invalidate it with the mutation. Blackout changes trigger a rebuild automatically. Inspection lighting, deliveries and seasonal changes invalidate with `markDirty(s)`.

## Campaign pacing

New games use `campaignVersion: 2` and open on October 15. Saves without that field load as campaign 1 and keep their October 1 start, level thresholds, visitor schedule and Gary rewards. The save format version is independent.

Keep October 1 as calendar day zero. Save dates, orders, holidays and the December 31 auction use calendar days. Use `campaignDay(s)` for elapsed days since moving in, `afterStart` in the event script for relative dates and `levelInfo(s, level)` for the active earnings curve. The same thresholds drive unlocks and the gradual rise in Heat, inspections and power scrutiny. The job board and Gary's dinner both use `goodwill` in `rules/rewards.ts`.

## What a save keeps

- `SAVE_VERSION` is `7`. Loading a v4, v5 or v6 save moves outstanding job rewards into the stash once, up to installed storage capacity.
- `score` stores the active nightly opportunity. The morning report goes into the log.
- Charity Wishing Well adds its cash to the regular fountain and quadruples each catch until the fountain empties or the night ends. Both fishing spots share the coins. Regular assignments persist. Older saves move the remaining hauls into the pool once and keep any one-night assignment until dawn.
- `auctionHistory` records cash after rent and the developer’s bid each morning until the auction. Older saves retain up to eight cash readings. Bid history starts with the first recorded price. The HUD shows the bid and up to seven days of net cash change throughout the campaign. In December it also counts down to the auction. The panel warns when buying a wish would forfeit a lead. Ties go to the developer.
- `dayJob` and `nightJob` store the routine. Optional `dayOrder` and `nightOrder` carry a specific date and job. Hold a Spot in Line is available only while the mall is open on Black Friday. The regular day job resumes afterward. Hot Tips and breaker trips expire at morning turnover. On the last haul of a Hot Tip or a completed breaker trip, the order becomes Rest for that night. The player can replace it immediately. A Bat still downstairs can go straight to the new job. If left alone, the normal routine resumes the next night. Older saves with a special job in a routine slot fall back to Rest after that order.
- `recentScoreIds` keeps the last two Hot Tip offers, newest first, even if the crew ignored them. The draw skips those offers. If that would leave no eligible tip, the oldest available one returns first. Zellers returns are at least seven days apart and cannot coincide with the Zellers trailer. Older saves recover this history from retained messages.
- At level 9, The Charm Job joins the Hot Tip rotation while the store is open and its display case is full. A missed tip can return. The heist uses the `zalez` job for its longer work cycle and Stealth payout. It requires a Rope Drop even with Gary and a blackout to disable the sensors. While the tip is live, the board pairs Charm and Electrical. Each role has its own Bat. Trip the Breakers stays on the ordinary night board at other times.
- `workedNight` on a Bat marks a completed night cycle downstairs. A return to the ceiling records the night in `flags.safeReturn`. At dawn a clean crew earns one credit or, if still out, waits for its first safe return. An assignment alone earns nothing.
- Crew carry `xp` (`{ stealth, charm, handy }`) for organic stat level-ups and a personal `wish` (`BuildId`) + `wishDone`.
- Furniture replacements keep the placed object ID, position, rotation and occupants. Saves keep the new type and catalogue price. Add-ons use `upgraded?: boolean`. Existing `tv` objects keep their PS2. A plain TV uses `crt`.
- Room states support `tenant?: string` for Endless Mode custom tenants (`leaseTenant`), which override room noise/smell/sensitivity and daily rent.

The random generator advances `s.rng` on every draw. Saves retain the interrupted thought, duck timing and the sampled noise and danger fields. These fields can differ from current positions until the next minute. Older saves start with empty fields. `forkGame` copies those readings into a new runtime.

Browser slot management lives in `src/platform/saves.ts`. Each active session remembers the exact contents it loaded or last wrote. A changed slot blocks the next save, including on unload. Each slot retains one prior distinct readable save. Deleting the slot removes its backup. The UI, transient feedback, navigation scratch space and derived maps stay out of saves. Each game has its own feedback queues. `clearFeedback(s)` discards pending presentation events.

`GameFlag` in `state.ts` lists the persistent flags and allowed dynamic keys. Modal actions use `ChoiceAction`. Only the save codec converts parameterized actions to and from v6 strings. Resolution checks the active modal and uses the stored enabled option.

## Crew

Six Bats including the player fill the crew. Away Bats still count. Filling the crew clears waiting visitors and stops new ladder arrivals and their texts. At 100 goodwill Gary can always join, even as the seventh Bat, or stay on patrol as an insider. Existing larger crews keep everyone.

`updateCrew` is one function and the first thing it matches wins. An early return skips everything below it. Order:

1. `away` — wait out `awayUntil` (`Infinity` until the modal resolves), then appear at the hatch. Escorted Bats resume their regular assignments. After bail or five days in county, both shifts return to Rest and the Bat starts probation.
2. Energy. Sleeping restores it. Anything else drains it, faster while `toWork` or `working`, and faster still after a missed meal.
3. `fleeing` — run for the ceiling. Climbing up counts as escaped.
4. During a visit, Bats upstairs enter `evacuating`. They run for cover on the ceiling, duck in place if the ladder arrives first, then call `decide` once the visit ends.
5. On the mall floor, not mid-climb, once `detect` passes 0.22. A watcher within 4.5 tiles and `detect` at or under 0.75 is a duck. `detect` above 0.75, or a close watcher they fail to duck, sends them home. Otherwise they hold still. A duck already in progress skips this until `detect` passes 0.75.
6. Travel states move along `path`: `toWork`, `toHome`, `toBed`, `toLeisure`, `toErrand`, `ducking`. On the way they wait for a guard, a camera, or someone under the next ceiling tile. Arriving switches to the matching activity.
7. Activity states spend `timer` or `workTimer`: `working`, `errand`, `eating`, `sleeping`, `leisure`, `idle`. `idle` calls `decide`, which picks the next state.

`working` runs the job in `activeJob` for `workTimer` minutes, then `doCycle`. Every completed cycle pays cash, food, parts and goods immediately, including Hot Tips and the Charm Job. A chase or arrest can interrupt the next cycle but cannot take back a completed payout. Each job trains the skill it uses. The job board and work cycles share the effects in `jobSkill`. If the assigned job changed, or the cycle says stop, `decide` runs again.

Level 2 adds Read at Coles by day and Vending Jiggle and Leave Gary NY Fries by night. Level 3 pairs Stockroom Pilfer with Sears Returns and introduces Hot Tips. Level 4 adds Token Shake and Dock Pallets at night and Tinker at Workbench on both shifts. The board and the level list use the job definitions in `defs.ts`. A sun and moon mark jobs available on both shifts.

Home adds the Lava Lamp and Bean Bag at level 3 and the Card Table and CRT TV at 4. The Bunk Bed and Space Heater unlock at level 6, the Dartboard at 7 and the Disco Ball at 8. String Lights join the catalogue when Mall Santa arrives and stay available afterward. Furniture already placed in older saves can still be used and moved.

`offered` and `staffing` govern scheduling. A job may be scheduled while blocked. `jobBlocked` checks the conditions to work now. `jobUnavailable` adds exhaustion, lying low and cooldowns. `planJob` picks the active job or rest. An exhausted Bat sleeps and can return to work after recovering enough Energy. Only an explicit recall sets `calledOff` to `shiftKey(s)`, suspending work and delivery errands until the shift changes.

A new game starts paused with Build and the Bat’s details folded. The first Bat sleeps on one plywood tile beside the hatch. The free tile does not count toward the six the player lays. Removing it clears `flags.starterBoard`, so a replacement counts. Reloading a guided game still at its opening time also starts paused. The six steps cover decking, a bed, a night assignment, first night pay, a Power Splice and a powered Desk Lamp. Camera movement and visiting the mall are optional. Old `guideAction` commands still replay. Hiding hints turns off the suggested layout, control highlights and automatic tool release. Hold Shift when finishing a guided purchase to keep placing. The original four paid goals keep their saved indices and rewards. The foreclosure story runs when those goals are complete or on Day 4. The first morning offers an optional look at day work.

The [onboarding guide](ONBOARDING_PLAN.md) uses the same controls after the opening. The first actionable guard warning and the first scheduled visit can each pause once. The game waits while a placement, gesture or panel is active. Play resumes without choosing an action. Turning off hints disables these pauses. A saved pause and dismissed suggestions survive reload.

Each cycle checks available storage at completion. Single-output collectors come home once the remaining space is filled. Mixed-output jobs can keep going while they have a useful output. The first after-hours cash payment completes the night objective.

Jobs with `home` run beside one of those objects in the ceiling. They skip "lying low", and a day job at home cools Heat as fast as Rest. Jobs with a `spot` take at most `MAX_PER_SPOT` Bats.

States: `idle`, `toWork`, `working`, `toHome`, `sleeping`, `eating`, `leisure`, `toLeisure`, `toBed`, `fleeing`, `evacuating`, `ducking`, `hauling`, `toErrand`, `errand`, `away`.

Risky day jobs remember the first completed cycle per Bat, job and date. The board previews the current or next open day. Shifts 1–2, 3–4 and 5+ use the three Heat rates in `JOB`. Each skipped date erases one previous shift. Returns also apply Heat per refund.

### Night jobs and power

Raids on two distinct nights in four raise the location’s risk on the job board and put it on the patrol route. Guards also check the most recent sighting for two days. Guards vary their direction and waits, spot Bats faster while investigating or searching and look around corners near the last sighting.

Knock picks the nearest eligible guard who can reach the tile. A guard in pursuit has to lose sight of the Bat first. The guard who answers hears subsequent knocks at half range for one hour. The usual 20-minute cooldown and local complaint cost still apply.

A sighting adds Heat. A physical catch by any night guard advances that Bat’s record. The first escort lasts 12 hours and adds 2 Suspicion. The second lasts 24 hours and adds probation, 25 Heat, 5 Suspicion and a two-day Mood penalty of 5. The third triggers arrest, as does reaching 100 Heat on a catch. One offence clears per seven days without another catch. Each catch restarts the clock.


From level 4, Zellers returns add 50 parts to the Dock Pallets stock for the night. Assign in Receiving’s text opens the night board. The regular Dock Pallets card highlights the remaining stock. The shortcut and highlight expire when the dock empties or the night shift ends.

When a breaker worker heads to Electrical, the Charm runner can wait at the rope for the sensors to go dark. The job board estimates the cut time from the route and work time. During the actual outage, the stockroom, electronics, pallet, arcade and vending raids work 40% faster. Splices stop supplying the home. Batteries keep nearby gear running. Listings pause while the phone lines are down. A store that closes drops out of the weekly power review. A new tenant starts with a fresh meter.

### Stock and shared Mood

A completed workbench batch grants XP only if the parts and storage space are still available. Parts go into construction, upgrades and workbench production. Retail consumes Goods. The stock report shows available stock and capacity.

New crews start at 40 Mood. Reading at Coles refreshes one shared six-hour memory worth 3 toward the target. The Hot Plate is available at level 2 for $85 and 5 Parts.

`moodReport` computes the target for current residents. The report shows current Mood and contributing conditions. The target stays internal. Furnishings contribute per resident. Count the best sleeping places up to the number of residents, splitting bunk quality across two slots. Each missing bed lowers the shared Mood target. Floor sleepers recover Energy at the ordinary bed rate. Once the clock runs, they walk to a free spot in a reachable bed unless they are due to wake or start work. In winter a powered heater removes the 14-point cold penalty. Additional heaters give no extra Mood. Each Bat below 20 Energy contributes a proportional share of the fatigue penalty. The penalty reaches 22 points if everyone is completely exhausted. Sets and recent events also count. Energy remains personal. Every hour the crew moves 10% toward its Mood target.

Living standards rise gradually with lifetime earnings. With only sleeping bags and no other modifiers, the Mood target is 55, 48, 38, 27 and 18 at the earnings thresholds for levels 1, 3, 5, 7 and 9. A placed item retains its original catalogue price for resale. Older saves use the old price list. A used Asbestos Warning Sign sells for half the usual refund.

Travel to work and work add to each Bat’s workload. Time off reduces it minute for minute. Above 13 accumulated hours, overtime lowers shared Mood by up to 14 points across the household. Recreation relieves workload faster and lifts Mood for up to 12 hours. Probation, arrests, police raids and serious evidence leave separate two-day memories with a combined penalty capped at 15.

Holiday choices and Gary’s fries use stashed food first. Each missing unit costs $2. If the full cost cannot be covered, the action spends nothing. The fries cost is charged when the Bat completes the job. Saved and queued choices refresh their availability before play resumes.

At 08:00 and 20:00, the crew uses its food and buys any missing portions it can afford for $3 each. A completely missed meal immediately costs 30 Mood, then 40 for another empty meal. Partial meals scale the loss by the fraction missing. Mood cannot recover toward its target until everyone eats a full meal.

The stash and Mood panels use the same `nextMeal` calculation as the kitchen, with the crew, stash and cash on hand when viewed. The actual meal bill is saved in `lastMeal` and purchases appear in History. `updateHomeTalk` uses current conditions to choose Bat dialogue without advancing the simulation RNG. The save includes the speaker, pending reply and recent topics. Conversations normally start at least two game hours apart. A full meal, enough beds or relief from the cold can prompt an earlier response to a recent complaint.

If the crew stays miserable, the least rested Bat present packs up first. Choosing “one more week” protects the last Bat from leaving over low Mood for seven game days. Other game-over conditions still apply.

## Storefronts

`storefronts.ts` measures the shortest public walk from the south doors to each shop when the layout loads. Stores at least 26 steps away keep the $1,500 pop-up lease and $90 daily rent. Each threshold crossed at fewer than 26, 20 and 14 steps adds $75 up front, $5 a day, 8% of base walk-in traffic and 3% of base staffed sale value. The Work tab estimates a full day of hourly walk-ins at current mall health. Closed days still cost rent.

Once the crew owns the mall, each tier adds 5% of the base cost to bring in a new tenant and 6% of base daily tenant rent. Location comes from the room, so existing saves use the same rates.

## Weather and closing time

`weatherAt(time, seed)` samples two six-hour weather fronts and blends them over 45 game minutes. The weather, outside traffic and seasonal ground cover are cosmetic. They use no simulation RNG. The renderer and the sound effects bus use the same storm clock. The sky settles into muted indigo after sunset. Stars brighten as the sky and ambient light fade to night from 7:15 to 8:45 PM. Store lighting follows mall hours.

Shoppers leave at closing. Store clerks stay for 24–40 minutes and food staff for 42–58 minutes before heading to an exit. The two janitors finish 112 and 131 minutes after closing and return to their closet. Their shift ends are absolute times so a late shift can cross midnight.

## Building and moving

A successful build, move or demolition settles objectives immediately. For a drag, `executeDrag` applies all affordable tiles in the same retry order used by the placement preview, then settles objectives once. Rewards become available on the next action. Record the entire drag as one `buildArea` or `demolishArea` command.

`deck` stores 0 for bare ceiling, 1 for plywood, and 2–4 for the carpet colours. Any positive value is walkable flooring. Carpet costs $19, including $6 for the deck, and reduces noise on its tile by 35%. Stronger egg-crate insulation takes precedence.

Wall to Wall checks every open ceiling tile except the hatch on placement and load. The ceiling ends one row before the South Entrance doors. Older saves keep any flooring and furniture over those doors. Once removed, it cannot be rebuilt there.

Build sells the base piece only. Select it on the map to upgrade it in place. Upgrade an Igloo Cooler to a Mini-Fridge at level 3 or a Sleeping Bag to a Futon at 4. Add a PS2 to a CRT TV at 5 and replace Egg-Crate Foam with Acoustic Panels at 8. Pay the difference in cash and parts. The fridge needs a free 20W without disconnecting other gear. A replacement still fits its original sets. A Futon can belong to Movie Night and a Bunk Room at once. Each piece counts only once per set type.

Stacked crates double storage at level 4. A double burner halves the time the Hot Plate gives off smells at level 5. A carbon filter doubles a Box Fan’s contribution at 6. A powered Hot Tub gives off chlorine even when empty. Broadband at 8 cuts 30 minutes off each eBay sale, including above EB Games. A second joystick at 10 lets two Bats take different spots beside one Arcade Cabinet.

Portable gear and corrections within ten game minutes of purchase move instantly for free. Other moves reserve the destination and charge 10% rounded up. A Bat walks to the old tile and carries the item to the destination for 5 energy. The source remains occupied until delivery. The reservation, fee and carrier survive saving. Interrupted moves refund the fee.

## Recruitment and messages

Visitors show base skills, traits, meal needs and the deadline to reply. Visitors can join with no food, cash or spare bed. They count toward the next meal. Visitors wait at the ladder for exactly three days. “Not yet” keeps the offer open until the deadline. “Get lost” ends the visit immediately. Only deliveries already arranged in older saves can still arrive.

History keeps the last 120 events in one timeline. PA announcements share the activity line above the phone and carry a gold PA tag in History. Routine opening, half-hour and closing calls are silent. Special announcements keep the chime. Major events such as the three-day crackdown also get a banner.

The flip phone stores 24 private texts in the existing `pager` save field. Night shift sends confirmed visits with the store, date and time even during a blackout. Press P or click the phone to open the newest unread text or the latest text if all have been read. The counter starts at 1 for the oldest text. Only the selected message is marked read. New arrivals leave it in place. History opens the chosen text directly. Locate jumps to the linked tile. Incoming texts use two recorded vibration pulses, timed to the movement of the phone. Simultaneous texts sound once and the outer screen shows the latest sender. The closed phone repeats the buzz after 30 and 90 active seconds with unread texts. Menus and background time suspend reminders. Danger and gestures defer them. Inside the phone, Hot tip opens tonight’s offer and Assign opens the night job board. Ladder opens a waiting visitor’s text. Reply opens the recruitment decision. Waiting visitors keep their messages even when the inbox fills up. The tip and visitor store their message IDs so expired messages cannot act on later offers.

The Suspicion meter shows the tier and value. Hover for the main cause since 6 AM and the next threshold. A powered Radio Scanner (level 6, Hide) replaces the meter with a clickable receiver showing the same reading. The receiver displays overheard calls from security, tenants and maintenance. The Bats keep their tally, tenant complaints and projected Monday bills on the sheet below the receiver. Each channel holds the last call it received for one game day. Losing power cuts reception and the scanner’s existing Suspicion reduction. A battery can keep it running during a blackout. Inspection warnings still go to the phone.

## Complaints, Heat and inspections

Staff and shoppers react at 30 Complaints. At 50 a clerk can check the source. At 70 the tenant calls Maintenance and at 90 asks for the manager. Select the store for Complaints. Noise and Smell show live intensity over the whole ceiling, including furniture. Downstairs they show tenant tolerance from the same cover and sensitivity used by complaints. Grey marks areas without a tenant affected by the ceiling. At 100 the store files a work order. The call strains its lease. While that visit is pending the same store cannot file additional reports against the same problem. The call itself adds no Suspicion. Heat belongs to one Bat, who becomes Noticed at 25 and Wanted at 60. Suspicion measures evidence against the whole crew.

At 6 AM, Suspicion falls by the difficulty allowance (2.6 Easy, 1.5 Normal, 1 Hard) plus 5% of current Suspicion. With no sightings, add 1.5 and another 5% of the portion above 15, capped at 2 extra points. On Normal, a crew at 60 with no new evidence can fall below Concerned in three quiet mornings. The security report estimates the next drop from current Suspicion. Further evidence and separate streak rewards can change the result.

Visits use the phone and a small status line. An insider Gary can still bury a work order through the phone. When the ceiling opens, Bats seek cover on their own. One Bat at home can stash eligible portable gear. Old saves still honour packing, cover and lights-out orders.

Dale sweeps a 90-degree arc over 50 minutes. The beam and simulation share the sightlines in `forecastInspection`. Crates block the beam. A Bat on the hatch is safe. A sighting takes eight consecutive minutes of exposure. Findings survive a save during the search.

Dale files one report when he leaves. A workbench adds 2 Suspicion, a PC adds 4, a bed adds 6, two distinct domestic items add 8, and a sighting adds 10. Only the strongest finding counts. A clear search cools Suspicion by up to 2. The report shows the actual change after difficulty, mitigation and limits.

- An Asbestos Warning Sign covers a 7×7 square. Post it before Dale, Pest Control or the electrician sets out. It lasts two visits. A Periscope now needs a hauler after the usual ten-minute correction window and stays in place during a search.
- A Taxidermy Raccoon costs $60, $100, $150 or $225 based on successful distractions in that room since Monday’s bill review. Pet Palace stays at $60.
- Dale accepts a visible raccoon until he spots someone or something, unless he finds evidence right at the ladder.
- The electrician follows the largest draw in a 5×5 area to its actual splice. Batteries are off grid. If there’s no trace, the closest local splice goes. Only one splice can be lost.
- Pest control checks food and storage in a 7×7 area, then follows the strongest smell up to three steps uphill. The crate that holds unrefrigerated food counts. A raccoon must be at least as close as the nearest exposed evidence.
- The fire marshal reports heat sources and splices in a 9×9 area and follows local loads to any splice running at capacity. The power allocator prevents loads above capacity.
- Two police officers approach from different doors and wait for each other before searching one 11×11 area. Only police confiscate furniture or tear up decking. Saved visits with one officer still resolve once.

The board outlines all searched tiles. Dashed lines connect appliances to splices. Only the endpoints are checked along a wire outside the local search. A scent trail adds every step to the search. See `searchTiles` and `forecastInspection` in the [mechanics index](MECHANICS.md).

## Camera and time controls

The automatic camera follows a solo Bat heading downstairs to work at night. Opening the Job Board puts away active construction tools. H pauses the world while the interface is hidden. Home frames the deck. Settings can disable automatic camera changes and pausing on focus loss.

When an inspector opens the ceiling, the camera centers on the ladder unless the player is busy with another view, action or panel. All five inspection types slow the clock to 1× during the search. Every sighting goes in the log. Only the first each night sounds the alarm. The HUD shows an active guard chase or a Bat a guard is at least halfway to spotting who can still be called home. The first high-speed guard chase each night slows the clock for up to four seconds, ending when the chase clears. The previous speed resumes afterward unless the player chooses a speed with the buttons or number keys. A manual choice overrides the current slowdown only. Pause stays available. The December button runs the ordinary simulation at 32× in chunks of at most one game minute. It stops for decisions, new tips and visitors, active inspections, police sweeps, danger, a lost auction lead or the start of auction day. The clock continues to charge rent and run every job during the advance.

## Endings

`s.over` ends the run. `src/game/ending.ts` writes the auction and eviction endings. Each one carries `scenes`, the cutscene captions, and each scene names a panel in `src/assets/cutscene/`. Consecutive scenes with the same art share one picture. The HUD plays the scenes and then shows the results card.

The noon auction settles before the noon pop-up sale and ends that simulation step. Winning the auction pays the developer's bid plus a dollar. The rest stays in cash. A win sets `over.endless`, and "Keep Playing" calls `keepPlaying`, which sets `flags.owner` and clears `over`. As owners:

- The run goes past Dec 31. `TIME UP` only fires without `flags.owner`.
- Each morning, after the day's income is recorded, `collectRent` collects location-adjusted rent from every open tenant. The developer's bid stops rising.
- Suspicion still ends the run. At 100 it's `CONDEMNED` instead of `EVICTED`, with no endless option.
- Choosing Main Menu or New Game after a win saves the endless run in its current slot before leaving the results screen. Losing clears the save.

## Small details and callbacks

The encounter picker uses the saved `hjx_` dates. One-time scenes retire as soon as shown. Stories with an `encore` wait at least 21 days. Each gets one follow-up before the auction, tracked in `hjx_repeat_`. In owner mode these stories can recur at the same interval. The oldest eligible scenes take priority, with unseen ones first. An empty pool gives the crew a quiet hour.

These use ordinary sim time and the existing log and speech bubbles. They don't pause play or roll extra random numbers. `scripts/check-encounters.ts`, `check-gary.ts`, `check-home.ts` and `check-mall.ts` run with the main checks.

- `encounters.ts` remembers the wallet owner and schedules feedback when a parcel sells. The message reflects the crew on shipping day. A wheel left in the fountain comes out on the first fishing cycle after two days. The auction remembers a successful Voice of the Ceiling even after the offerings stop.
- `gary.ts` shares his walk to work between sound and drawing. He learns the busker's tune on two separate evenings. His Tamagotchi stays with him if he joins. Returning taps and feeding happen on his usual route. His cookies and the auction cake are scenery.
- `lastShift.ts` supplies scheduled closures to the calendar, clerks and lighting. The last clerk looks back before leaving and does not clock in the next morning. A farewell note stays for a week. Slush records actual foot traffic. The daytime mop and off-duty Gary cannot spot anyone.
- A Leaky Bucket costs $125 and 10 Parts. It leaves with the store below it, including on a scheduled closure. A Wet Floor Sign stays past expiry while there's a Leaky Bucket directly above it. Each Bat remembers a seat by object ID for each type. An occupied favourite never blocks another choice. The last Bat home tiptoes when the others are asleep. Switching off the lamp changes its glow, leaving the power allocation alone.
- `homeDetails.ts` tracks the first plywood date, Bandit's stash and the blackout clock. Furniture records the time of its last completed move. A month on the same carpet leaves a mark that fades over four days. Old saves use purchase time if available. When the original board survives, loading restores the campaign start date on it. Saves without a starter board keep their recorded plywood date.
