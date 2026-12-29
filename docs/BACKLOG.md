# Mall Bats backlog

Start with the risks players need to see before they act. Use the [mechanics index](MECHANICS.md) to find each rule and its checks. Remove an entry once its behavior is covered there.

## Warnings and costs

- [ ] **Show which sensors stay live during Lockdown.** The [breaker job](../src/game/defs.ts) and [success banner](../src/game/crew.ts) overstate the outage. Match [detection](../src/game/npc.ts) on both boards. With guards absent and the power out, compare movement at 79 and 80 Suspicion in the concourse, Center Court and Charm. Check the displayed blackout duration against the worker’s actual cut.
- [ ] **Flag eviction risk before a choice.** Check [random events](../src/game/hijinx.ts) and [Charm’s morning aftermath](../src/game/sim.ts) near the Suspicion limit. Account for modifiers, uncertain outcomes and dawn cooling. Distinguish a possible eviction from a certain one. Keep a surprise outcome hidden when the stakes are already clear.
- [ ] **Date the return after bail.** In [events.ts](../src/game/events.ts), include the day as well as the time when a repeat arrest keeps a Bat away overnight. Compare the receipt with the roster for a 32-hour absence.
- [ ] **Show partial demolition results.** Drag across furniture, occupied plywood and the only bridge home. Check which tiles remain and show the actual refund. Use the ordered result of [executeDrag](../src/game/commands.ts) for [desktop input](../src/input/attachInput.ts) and compare it with the [phone quote](../src/ui/placement/phoneQuote.ts).
- [ ] **Check power costs on phones.** Compare a move that trips a store’s power budget with one that disconnects an appliance. Check the [desktop tooltip](../src/ui/hud/Tooltip.tsx) and the phone confirmation against the same forecast. Keep the cost, warning and cancel action reachable together.

## Controls and readability

- [ ] **Keep selection visible.** Select one of two adjacent identical lamps and pan away from the pointer. Keep the selected tile recognizable until the panel closes. Check it against a placement ghost and an inspection footprint in the [renderer](../src/render/renderer.ts).
- [ ] **Make incomplete sets easier to diagnose.** Put every piece of a set down with one just outside its radius. Use [world membership](../src/game/world.ts) to identify the misplaced piece from the [Sets panel](../src/ui/panels/BuildPanel.tsx). Check two sets that share a piece.
- [ ] **Check keyboard focus in menus.** While building, open the [Job Board](../src/ui/jobs/JobsMenu.tsx) or an event. Verify Escape, Tab and Space affect only the topmost view. Preserve shift switching, make assignment and cancellation keyboard reachable and restore focus on exit.
- [ ] **Check alerts and scaling under load.** At 1280 × 720, try a full roster, long names and multiple visits at the largest interface size. Trigger a Hot Tip and a Close Call at 8×. Keep the endangered Bat and available actions easy to find. Repeat with effects off, including the canvas and ending. Use the [phone checklist](MOBILE_PLAN.md#in-game-checks) for touch.

## Copy and continuity

- [ ] **Match announcements to the people on shift.** In [events.ts](../src/game/events.ts), verify who takes the trainee route when Reyes is present. Check the December flicker after Gary quits. His decision to stay should leave his busking whistle as a discovery.
- [ ] **Review four catalogue entries.** In [defs.ts](../src/game/defs.ts), surface the powered Hot Tub’s ongoing smell before purchase. Check the Throne’s skill claim against Mood. Cut the Hot Dog’s bedtime spoiler and the Space Heater’s repeated winter detail.
- [ ] **Trim repeat messages.** Check Halloween with a full stash and with room for candy, the Monday utility review and Madame Zelda’s refund. Remove redundant narration, zero-quantity pickups and any suggestion that the refund grants an inventory item. Follow [VOICE.md](VOICE.md).

## Balance questions to playtest

These are experiments. Compare the same starting saves and change one variable at a time. Record the result before changing a rule. See [paired runs](MECHANICS.md#compare-balance).

- [ ] **Do prepared signs make power management optional?** In the December 27 trial, inspectors found nothing on 29 of 137 standard visits and 121 of 138 visits with forecast-aware sign placement. Both strategies won all six Normal seeds. Repeat at fixed prices with [electricians](../src/game/inspections/types.ts) ignoring signs. Count raccoon diversions separately.
- [ ] **Should moving a raccoon preserve its purchase price?** In `?try=kingdom`, give the room under (12, 16) three successful distractions. Compare buying there for $225 with buying at (10, 16) for $60 and moving immediately. Decide whether the cross-room discount justifies an exception to free corrections.
- [ ] **Can players predict what reaches storage?** Send two collectors toward the last few free spaces. Check incoming reservations, mixed hauls, spills and work resuming after space opens. Compare the crew card and both boards after a recall. Check whether players can distinguish stock at the job from room at home.
- [ ] **Do the main income routes compete?** Compare net cash per staffed hour for theft, workshop production and retail, including travel, rent, unsold stock and the cost of a blackout. Compare one worker with a coordinated crew. Test a Parts reserve only if routine crafting repeatedly consumes planned building materials.
- [ ] **Can a crew recover from a bad week?** Start near 60 Suspicion in November. Compare three quiet days with continued risky work. Track Heat, missed meals, bail, Mood and auction margin for a modest two-Bat home and a crowded six-Bat home. Check that one setback leaves a practical way back.
- [ ] **Does December still offer meaningful choices?** Compare continuing night work with resting once $2,000 ahead. Track voluntary wish purchases, interruptions during fast-forward and time spent waiting. For a crew behind the bid, test whether comparing required daily savings with recent net cash change helps.
