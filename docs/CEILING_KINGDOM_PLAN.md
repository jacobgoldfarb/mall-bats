# Mall Bats · How much home can you get away with?

Design and implementation plan · December 23, 2026 · Proposed changes

> Playtest update. The worktree supersedes the inspection proposal in Section 2. Dale reports evidence without taking furniture. His visit runs hands-off. See [current rules and preview instructions](SYSTEMS.md).

**The better the Bats get at living upstairs, the harder it should be to keep the downstairs tenants from noticing.** A small, quiet hideout should be viable through New Year's Eve. A six-person household with two workbenches, a hot tub and a retail business should feel glorious, profitable and a little precarious.

The test for this update is whether a player who has enough money to win still has interesting reasons to interrupt a routine in December. Give them time to see trouble coming, a choice worth making, and a world that visibly remembers what they chose.

## The night we want to play

It's Thursday. There are 80 Parts in the stash. The pop-up is almost out of Goods. The crew has been asking for an arcade cabinet. Coles can hear the workbench again.

- Build the cabinet for 70 Parts and improve life upstairs. Where can the Bats play it without driving somebody crazy?
- Turn the 80 Parts into 40 Goods over eight work cycles. Run the bench at night when Coles is empty, or send the tinkerer downstairs to earn cash instead.
- Spend the Parts on two battery banks. Move the workshop off the store's bill and keep it running when the crew cuts power.
- Leave the Parts alone and steal boxed merchandise. Dana knows the usual runner. Who else can do it?

Then the pager goes off. Charm is tonight's Hot Tip. A blackout could make the whole night worthwhile. But if Coles calls Dale, somebody needs to get that bench out of there before morning.

A player should be able to discover every connection in this story from the job board, the ceiling and the people downstairs. No special Thursday event is required.

## Decisions to carry through the whole update

| Question | Where the answer lives | Decision it supports |
| --- | --- | --- |
| What's bothering this store? | Complaints for that tenant | Move, quiet or reschedule the source |
| Who does security recognize? | Heat on one Bat | Rotate workers, take a day upstairs or work a legitimate job |
| How sure is management there's an operation here? | Mall-wide Suspicion | Risk another score or let attention fade |
| How does the crew feel about living here? | One shared Mood | Improve the home, fix a shortage or postpone recruitment |
| Who can work another shift? | Personal Energy | Rest, assign a job or help with a move |
| What can we build? | Parts | Furnish, upgrade, repair or manufacture |
| What can we sell? | Goods | Choose a sales channel and staff it |

**Let activity change the relevant meter. Let that meter drive the response.** A drill makes noise. Staff hear it. Complaints rise. A store calls. Dale looks. What he finds can raise Suspicion. A good intervention anywhere along that chain should matter. Never add a hidden global penalty for owning more beds, hiring a Bat or unlocking a level.

Keep the simulation generous early on. Preserve recovery, avoid stacking multiple punishments on one mistake, and change one source of difficulty at a time. The specific numbers and mechanics marked as trials below are starting hypotheses.

## Starting evidence

Baseline from a local snapshot verified against the game simulation, bot and inspection helper in `fd5768a`. Bun 1.3.14, Normal, [current balance bot](../scripts/bot.ts). Cash is the amount left **after buying the mall**. The developer bid ended at $33,200 in each run.

| Seed | Cash left | Inspections resolved | Arrests | Goods crafted |
| ---: | ---: | ---: | ---: | ---: |
| 1 | $20,112 | 14 | 0 | 1,850 |
| 2 | $21,264 | 13 | 0 | 1,990 |
| 3 | $19,078 | 17 | 0 | 1,990 |
| 4 | $22,760 | 14 | 0 | 2,045 |
| 5 | $20,722 | 14 | 0 | 2,000 |
| 6 | $24,121 | 16 | 0 | 2,095 |

Two diagnostic replays per seed in a temporary copy produced the same ordinary bot logs as the original runs. The first sampled state after each five-minute bot step from November 1 until the auction, excluding the terminal step. The second recorded resolved visits and direct pop-up sales of Parts across the full campaign.

| What happened | Where to look first |
| --- | --- |
| 48 of 88 visits were electricians. All 48 took a splice. There were 29 pest visits, 9 fire visits and just 2 visits by Dale. Both were routine. | Test the weekly power decision alongside the flashlight scene. Check why a store never called Dale in this layout. |
| Across 104,568 late-game samples, Suspicion reached Watchful or higher 4.4% of the time. The highest sampled value was 27.7. A Wanted Bat was present 2.0% of the time. | Test a conspicuous operation alongside the bot's insulated layout before touching global decay. Changes confined to the second guard or higher would miss this example entirely. |
| Mood averaged 70.8, never dipped below 30 in the samples and reached 80 in 1.8% of them. | Test whether a player can deliberately build an ecstatic household as well as rescue a miserable one. |
| Parts stayed at or above 100 in every sample. Goods ran out in 11.4% of samples. The holiday pop-up directly sold 2,280 Parts for $7,412 across six runs. | Budget for the income change when closing that shortcut. Check whether the real bottleneck is access to Parts, available workers or time at the bench. |

These runs describe the original automation policy at `fd5768a`. It reassigned jobs hourly, slowed down above 45 Suspicion and automatically cut the lights, packed, tried decoys and even demolished exposed gear. It skipped breaker and Charm jobs. Treat it as a regression check. It cannot tell us whether a player understands an inspection or enjoys an evening at home.

## 1 · Give each warning an owner

Start with visibility. Keep the existing rules for this pass, record what actually happens and check that players can predict the next consequence.

### Downstairs, on the crew card and at the top of the screen

- **Complaints belong to a store.** Show the tenant, the strongest current source, whether the problem is growing or fading and what happens at 100. Clicking the warning should reveal the source upstairs and the shop below. A rope, missing coins or a leak needs its own highlight. Opening the noise overlay for all three sends players looking in the wrong place. Retain a small indicator for other stores while a visit is pending.
- **Heat travels with the Bat.** Keep Noticed at 25 and Wanted at 60. Show the badge next to the person being assigned, with likely direction of change for the selected job. Distinguish a guard seeing someone right now from remembering them tomorrow. Show who can be arrested and which assignments cool them. Switching a job briefly should never buy a whole day of cooling.
- **Suspicion belongs to management.** Keep the existing ladder at 20, 40, 60, 80 and 100. Show the current consequence, the next one, and the largest actual changes since dawn. At high levels surface the daily bid premium alongside security changes. Explain what changed at 6 AM in History, including cooling and clean streaks. A quiet morning should explain a drop as clearly as a bad night explains a rise.

Use one calculation for an applied change, its attributed reason, its preview and its history entry. Preserve fractional amounts internally. Group repeat incidents by source. Separate the gross increases, reductions and net change so rounding never makes a small increase look like a loss. Keep the detail one click deep. Use the pager for decisions that need attention.

### Rules for assigning consequences

| Activity | First consequence | Possible escalation |
| --- | --- | --- |
| Cooking, drilling, noisy leisure, ropes, skimming | Local Complaints where someone can notice | A report at 100, or police under Lockdown |
| Drawing power from a store | That store's metered bill | Monday's review can send an electrician to the worst offender |
| Dubious day work | That Bat gains Heat | Dana recognizes them, eventually making an arrest |
| After-hours sighting | Personal Heat and the existing first-sighting Suspicion cost | Pursuit, escort, probation or arrest |
| Inventory discrepancies | Small, attributed Suspicion when stock is counted | Management increases security |
| Deliberate blackout | Suspicion from the simultaneous loss of security feeds | The usual security thresholds apply |
| Dale sees movement or finds equipment | A named finding and a bounded Suspicion change | Management may order further checks |

Keep store lease strain on the tenant details. It describes whether the business might leave. Keep the wiring bill on the splice and store. Neither needs a new HUD bar. Review scripted exceptions individually. A scheduled fire code visit has its own reason. A reported jewelry break-in can justify police at that exact store. The breaker alone never summons an electrician.

**First playable milestone.** Put a workbench above Coles in a November save. Run it while the shop is open. Follow the warning, stop the work, see the rate reverse, then let the same scenario reach a report. The player can explain why Dale came and why mall Suspicion has or hasn't changed.

Repeat with the same crew, opening hours and output above Galaxy, where the bot puts both benches. Compare insulation, staff presence, crowd masking, active minutes, daily cooling and actual reports. Good placement should buy quiet. If both stores make the same call, investigate why before raising complaint rates.

## 2 · Make the inspection a scene in the player's home

Most decisions happen between the phone call and the ladder going up. During the visit the player watches the plan succeed or fail. Every response should use something they already understand about the world.

### Before the visit

**Give the electrician equal attention.** Before Monday, show the projected bill, biggest tap and appliances on that circuit. Preview what moving the load, adding a battery or assigning Rig the Meters would change. Keep power already consumed on the original bill. Once a visit is scheduled, show exposed wiring and the rooms that would lose power if the splice went. A player can decide that losing a cheap splice is acceptable, then see the effect on their kitchen, workshop or sales.

1. Send a work order with the store, reported problem, inspector and arrival time. Locate it from the pager or the compact HUD strip. Keep the search anchored to the reported site when the offending object moves.
2. Draw the relevant tiles on the ceiling. Highlight specific exposed objects and any Bats currently in danger separately. Hovering an object explains what conceals it. Show conditional outcomes when helpers are away, a haul is in progress or a room could lose power.
3. Let players use normal Move, construction, work assignments and Gary's existing relationship. Enter Move directly by selecting an exposed object. Preview cost, carrier, destination, time and whether it'll be clear by arrival. Keep the choice to sacrifice an inexpensive item.
4. Use the existing physical hauling system first. If playtests show resettling a large room is tedious, add a temporary storage errand from an object's own menu. It needs a real carrier, a real place outside the search area and time away from normal work. Avoid a second inventory system.

### During and after

| Current panel action | Proposed home for the decision |
| --- | --- |
| Pack heavy gear | Move specific gear before arrival. Retire automatic highest-value packing after hauling proves usable. |
| Lights out | Remove the universal safety switch. Test whether normal cover and preparation suffice before adding any local light interaction. A flashlight still works in the dark. |
| Take cover | Bats upstairs seek shelter on their own. Show their route and ducking animation. |
| Knock | Keep one deliberate, spatial distraction during Dale's visit. Preview his new arc and the local complaint cost. |
| Place raccoon | Buy and position it through Build. Show whether Dale can see it before the evidence. |
| Ask Gary | Reply to the work order through the pager when his weekly favour is available. Keep his existing limits. |

Preserve the crate sightlines, automatic portable stash with a helper home and the ordinary one-item confiscation cap in the first trial. Keep the current 50-minute sweep and eight-minute continuous exposure grace period as initial timing. Make the beam, impending sighting and cover readable while paused. Before retiring the cover button, verify that ordinary Bats can actually reach safety on common layouts.

Dale follows the complaint. Electricians follow splices. Pest control checks food equipment. The fire marshal checks fire hazards. Only police tear up decking. Teach these differences through what each inspector looks at and takes. At the end, report what happened to **people and possessions** separately. A clear room with a witnessed Bat is a close call.

Let Dale remember previous finds in dialogue and work orders. Trial a little more weight for repeat physical evidence only if the later balance pass calls for it. Keep the inspector's memory out of the HUD.

**Acceptance.** A player who understands their layout can prepare, let the entire visit play out hands-off and understand the result. The player who improvises with Knock can still pull off a memorable save. No sequence of universal buttons solves every visit.

## 3 · Give the household one Mood

Mood is the only household score players manage. Energy belongs to individual Bats. Keep wishes, favourite seats, and little personal rituals. Drop generic “+Comfort” copy everywhere, including furniture, set bonuses, help, recruitment and tooltips. No personal happiness bars.

### Make the direction of change trustworthy

- Keep current Mood, gradual hourly movement and existing work and skill effects for the first test. Derive the direction and the explanation from the same calculation. Show the number, a short description and an arrow. Expand it to see a few reasons grouped under home, people and recent events. Each fixable problem leads to the relevant object, store, crew member or build category.
- Treat beds, working appliances, usable common space, meals, cold and exhaustion as living conditions. Compute them for Bats actually living there. Avoid charging the same missing bed twice through crowding. Trial usable deck area per resident only if bed capacity and furnishing variety fail to distinguish cramped layouts. Exclude disconnected flooring.
- Give repeated decorative items diminishing value. Trial full value for the first, half for the second, a quarter for subsequent copies with a per-type cap. Preserve each bed slot, watt, storage slot and functional use. A second bedroom should work. A corridor full of clip lamps should have limited appeal.
- Make completed sets the largest furnishing milestones. Preview the missing pieces, placement radius and marginal Mood effect before purchase. Movie Night should provide more enjoyment than its scattered pieces. Retain distinct functional perks such as the Kitchenette reducing smell. Test powered membership and make an outage explain any suspended perk.
- Show whether accepting a visitor leaves enough beds and whether the household will feel more crowded. Living standards rise gradually with lifetime earnings. Furnishings scale with the number of residents. Winter changes the need for heat. The calendar never creates a luxury quota.

### Hunger hits immediately

**A missed meal takes a steep bite out of current shared Mood at the table.** Today a shortage lowers the hourly target, so the player can miss the moment the crew goes hungry. Keep gradual change for everyday living conditions. Make hunger the clear exception.

- At 8 AM and 8 PM, count portions actually served, including emergency purchases. An empty stash warns the player before mealtime. If everyone eats, nobody goes hungry.
- Trial **−30 Mood** when nobody eats and **−40** for each consecutive completely missed meal. Scale a partial shortage by the fraction of portions missing. Apply the loss once per meal, regardless of crew size. Only a full meal earns the hot meal bonus.
- Show the immediate loss beside Mood and record portions served in History. Show the shortfall ahead of the next meal and point to stocking up, Sample Hunter or Dumpster Dive.
- Replace the existing missed-meal target deduction with the immediate hit. Keep Mood from drifting back up toward a comfortable home's normal level while the crew is still hungry. A full meal ends the streak and resumes normal recovery. Review the existing work and Energy penalties together so a hungry crew can still gather food.

### Give the crew a short memory

Start with a handful of named, expiring effects. A big score, a wish fulfilled or someone's return lifts the crew. An arrest or the loss of a favourite object stings. Trial one to three mall-days, with a shared cap, and refresh repeated instances of the same event. Show who or what mattered and when the effect expires. Never reward repeatedly buying and selling a wish item.

Use one mechanism per effect. Replace equivalent instant Mood changes when introducing memories. Reconcile existing meal and leisure gains with the trend arrow. Keep the permanent benefit of a furnished room distinct from the brief delight of getting it. Avoid punishing one confiscation with a lost set, a lost appliance and several stacked memories.

Audit `comfortSalesMult`, `comfortRestMult`, wish speed bonuses and the Throne. Hidden benefits from total furniture count can make Mood misleading even after the label disappears. Move benefits to shared Mood or a named perk, then compare sales and rest against the baseline before changing rates. Preserve a fulfilled wish in existing saves.

**Show it in the room.** A Bat returns to their favourite chair, grumbles about the drafts or celebrates a friend's return. Let these details ride on existing activity and speech bubbles. No new prompts, simulation randomness or compulsory chores.

**Acceptance.** Two Bats can be happy through December with a modest warm home. Packing six into the same space produces a visible, fixable problem. A player can name the biggest cause and see the effect of fixing it before the entire Mood bar moves.

## 4 · Make every crate a choice

**Parts build things. Goods sell. Cash buys the mall.** Keep direct cash jobs and food scavenging. Give each job a dependable main output and describe exceptions in the world.

| Route | What it earns | What it costs |
| --- | --- | --- |
| Break down pallets, salvage broken returns at The Source | Parts for construction, repairs, upgrades or manufacturing | A worker, travel and varying exposure |
| Stockroom pilfer, raid Lost & Found | Saleable Goods, occasional cash where plausible | Personal exposure and missing inventory |
| Tinker at a powered bench | 10 Parts become 5 Goods | A Bat's time, power and noise while working |
| Sell through Returns | Quick cash for Goods | Heat |
| Staff a kiosk or pop-up | Cash for Goods, a chance to cool off | Rent, stock, location and a day worker |
| Use eBay | Cash for Goods while the household works elsewhere | PC, electricity and slower throughput |
| Take a Hot Tip | A specific, limited haul | A plan for that night and the advertised risks |

1. Remove the November and December pop-up fallback that sells Parts. Update eligibility, repeated work cycles, estimates and idle reasons together. Offer a link to Tinker or a Goods job when stock runs out. Replace the recruit contact's automatic sale of excess Parts with a pending delivery when space is available. Bound the pending amount to that gift and prevent repeated collection.
2. Make stockroom boxes a clear source of Goods. Keep The Source focused on Parts. Preserve occasional surprises for salvage and tips where the object explains the reward. Reprice the pools before making every stockroom draw a full lot of Goods. The current chance is only one in five. Changing the output alone would flood the early economy.
3. Show the Workbench recipe, free capacity, actual incoming stock and why work has stopped. Preserve reservations for loot in transit, partial lots and eBay's storefront reserve. Add an optional Parts reserve for a selected build only if testing shows routine work eats planned purchases too often.
4. Trial shifting some advanced construction costs toward Parts. Make the arcade cabinet, batteries, noise control and workshop upgrades compete with tomorrow's sales. Keep early necessities accessible. Keep the shared Milk Crate unless separate storage proves an interesting space decision.
5. Compare **net cash per staffed hour** across theft, manufacturing and retail. Include collection, crafting, selling, lost trips, rent and competing uses of a Bat. Verify that direct theft, a quiet workshop over the right tenant and retail with a reliable supply each have a reason to exist. Players can combine all three.

**Acceptance.** A store with zero Goods and hundreds of Parts stops selling. The player can explain how to restart it. A burglary supplies stock without crafting. A crew that rarely steals finished stock can still make the auction through manufacturing. The spare Parts that once sat untouched now fund real decisions.

## 5 · Turn the blackout into a crew plan

Keep **one-time scores in Hot Tips**, including Charm, which already uses the tip rotation. Keep a regular assignment underneath every dated order. Breakers are a reusable support action booked for one night at a time. Black Friday remains a scheduled calendar opportunity. No standing order should silently attempt a future score.

### On the job board

- With a Bat selected for Electrical, preview the estimated cut time, duration by Handy, expected Suspicion change after modifiers and affected assignments. Explain the cost through the security desk losing its feeds. Show which home equipment would stop and which battery-backed equipment would keep running.
- On eligible jobs, show normal output and the extra expected **during the overlap**. Mark it conditional until the breaker actually trips. A late, interrupted or cancelled attempt changes the preview. Let players see when spending one worker on Electrical is a poor trade.
- Charm's tip shows rope access, live sensors, who will cut the power, the opportunity window and the aftermath of an actual break-in. A naturally occurring blackout can satisfy the sensor requirement. A missed tip leaves the case intact and eligible to return.

### In the simulation

Trial a modest increase in work speed on selected after-hours jobs where darkness lets Bats grab more, such as stockroom boxes, The Source and cash from machines. Apply it only to productive minutes in darkness. Keep guards, route risk, finite pools, carrying limits and the existing disabled cameras and sensors. Exclude fixed Hot Tip prizes, food, relationship jobs and passive sales from the multiplier.

Start with the existing base +6 Suspicion for a deliberate cut. Charge it once on success. Natural outages have no sabotage cost. Prevent stacking cuts or triggering another trip automatically. Test the additional yield against the safety benefit already provided by dark cameras.

Unify power allocation and job checks. Losing mains power should disable dependent splices and consumers while off-grid supply still works within capacity. Decide explicitly which services need the mall's network even with a powered PC. Explain the distinction in the job blocker. Refresh power, active jobs, sales, lighting and previews at both outage boundaries and on reload. Preserve food through a temporary loss of fridge capacity until normal spoilage rules apply.

**Acceptance.** The board can answer “Why would I do this tonight?” with or without Charm. Three coordinated jobs can justify the cut. A solitary fountain runner usually can't. The crew must still get home.

## 6 · Tune pressure last

The old difficulty correction stays in force until the new economy, housing and preparation choices can be measured together. The goal is a slightly tenser November and December, with room to recover after a bad night.

### Trial order

1. **Observe the new costs first.** Real hauling, interrupted work, powering a larger home and keeping a storefront stocked may already supply enough pressure. Split visits by cause and outcome before adjusting their frequency.
2. **Review the cost of an ordinary bad night.** Normal currently removes 1.5 plus 5% of current Suspicion each dawn, plus another 1.5 if nobody was spotted. At 60 a quiet dawn removes 6. Command Center and insider Gary together reduce positive gains by 36.25%. Keep first-sighting protection, current thresholds and the opening difficulty ramp initially.
3. **If repeated evidence still evaporates**, test one bounded change. First try capping the percentage component of daily recovery at high Suspicion while preserving the quiet-night bonus. If the problem is confined to optimized crews, revert that trial and test diminishing returns on stacked mitigation instead. A run that never reaches 40 needs investigation of evidence sources before any high-tier tuning.
4. **If Heat rarely changes assignments**, compare workers who repeat risky day jobs with workers who rotate. Adjust actual exposure or cooling for repeat offenders only after checking the current job estimates. Keep home work, Rest and legitimate retail useful. Never convert passive Heat into automatic mall Suspicion.
5. **If failure snowballs**, first remove overlapping losses and ensure a cheap way to recover. Check arrest plus bail, missed meals plus slow work, and the combined effect of increased security and a rising auction premium. Do not increase the developer's base bid to compensate for one optimized strategy.

**Stop when the next decision is interesting.** Security escalation should be possible for a conspicuous operation, avoidable for a careful one and reversible after deliberate restraint. No quota of arrests or forced inspections.

## Delivery order

Each row should produce a playable build with its own comparison against the last one. Keep the inspection controls available in a development comparison build until the replacements pass the same scenarios.

| Step | Work and starting files | Ready to move on when |
| --- | --- | --- |
| 0 · Record | Add an optional report to [bot.ts](../scripts/bot.ts). Count actual sighting events, reports, inspection reasons, losses, mitigation, working hours and sources of income. Save representative October, November and December scenarios. | Reporting leaves simulation RNG, cash, encounters and ordinary logs unchanged. Distinguish escapes, currently counted by `stats.spotted`, from initial sightings. |
| 1 · Explain | Follow one store and one Bat through [sim.ts](../src/game/sim.ts), [ops.ts](../src/game/ops.ts), [npc.ts](../src/game/npc.ts), [hud.tsx](../src/ui/hud.tsx) and [CrewPanel.tsx](../src/ui/panels/CrewPanel.tsx). Reconcile the morning history. | The Coles and Galaxy comparison works. A first-time player can predict which meter will change. |
| 2 · Investigate | Implement the power review and Dale preparation together. Share [forecastInspection](../src/game/inspect.ts) across the renderer, UI and resolution. Use existing haul reservations and [power allocation](../src/game/world.ts). Update autopilot in the same change. | Prediction, interruption, cover, confiscation and aftermath agree. The bot can use only actions still available to players. |
| 3 · Live upstairs | Move Mood explanation into [needs.ts](../src/game/needs.ts), then change furnishings and sets in [defs.ts](../src/game/defs.ts) and world state. Wire previews through [BuildPanel.tsx](../src/ui/panels/BuildPanel.tsx). Introduce memories separately. | Adding a resident, moving furniture, restoring power and resolving a memory each give the expected change. |
| 4 · Make and sell | Change [work cycles](../src/game/crew.ts), [estimates](../src/game/jobs.ts), [rewards](../src/game/events.ts) and [job cards](../src/ui/jobs.tsx) together. Test price and pool changes separately. | A full production day reconciles from starting inventory through pending hauls, sales, spill and ending inventory. |
| 5 · Coordinate | Share eligibility, time windows and powered state across the board, [orders](../src/game/orders.ts), work cycles, guard detection and natural outages. | A blackout with several jobs makes an observable difference. A failed trip cannot strand a routine or award unearned loot. |
| 6 · Balance and finish | Compare strategies, tune one variable per run, update help, [systems](SYSTEMS.md) and copy using [voice guidance](VOICE.md). Check the desktop and browser layouts at normal and compact sizes. | The pressure and recovery tests below pass. Players can explain a bad night and choose tomorrow's response. |

### Save and timing safeguards

- Follow [state.ts](../src/game/state.ts) and [create.ts](../src/game/create.ts) for migration. Keep existing balances, furniture, crew, wishes, active Hot Tips, underlying jobs, haul fees and pending visits. Default old saves to an empty mood memory list. Honour already committed inspection protections for that visit or refund the cost and provide a safe preparation window.
- Save and reload during a haul, a sweep, an outage, an expiring memory and a Charm attempt across midnight. Test 6 AM turnover, fresh loads and December advance. Never grant two completions or double-charge an incident. Rebuild derived power on state transitions. UI previews must leave the live board, clocks and RNG untouched.
- Repeat in Endless with replacement tenants, adjusted rents, the owner's auction exemption and condemnation at 100 Suspicion. Use actual tenant names and sensitivities in causes and forecasts.

## Playtest and release gates

Run `npm run build`, `npm run check` and `bun scripts/bot.ts normal <seed>` for seeds 1–6 after each implementation step. Keep the original six as a smoke test. Before final tuning use a wider fixed seed set, check Easy and Hard, and compare the same policies and starting saves. Record time spent in each security tier, days to recover, Mood bands, blocked shifts, lost items, net savings, premium paid, auction margin and endings. Report ranges as well as averages.

| Scenario | What would make us revise the design |
| --- | --- |
| New player, first two weeks | A routine opening causes an unavoidable inspection, arrest or loss of basic shelter. A new source of Goods strands the player before a seller unlocks. |
| Empty pantry at 8 PM | With no cash, a crew at 75 Mood fails to drop immediately to 45 in the first trial. Half the required portions should cost 15 instead. Emergency purchases covering the meal should cost no Mood. Reloading must never repeat the hit. |
| Two or three Bats, modest winter home | Staying small forces luxury purchases, persistent unhappiness or an economically hopeless final month. |
| Six Bats, thriving household | A row of lamps solves every need, or the same schedule stays optimal after doubling production and adding noisy amenities. |
| High-output theft, workshop and retail runs | One route wins on both income and safety regardless of site, staffing or stock. Include a twice-daily manager alongside the hourly bot. |
| Bad November week | From a recoverable save near 60 Suspicion, a deliberate three-day retreat cannot visibly lower attention, or one ordinary miss leads straight to eviction. Compare with continuing risky work from the same save. |
| Inspection without a tutorial | Players hunt for emergency buttons, cannot explain the inspector's destination or have to win a reflex test at high speed. Test a short warning and a worker still away. |
| Already ahead in December | The best response is always to dismantle the house and wait, or always to ignore warnings and keep earning. Watch what players voluntarily protect. |

Give a returning player the Thursday save from the opening. Ask them to decide where the 80 Parts go, whether to cut power, and what has to change before Dale arrives. Let them run the night. At breakfast, ask what actually happened and what they'd do differently. **The update succeeds when two players can choose different plans, understand the consequences and both feel clever.**
