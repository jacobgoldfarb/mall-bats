# Player copy audit

Reviewed against [AGENTS.md](../AGENTS.md) and [the voice guide](VOICE.md). The Job Board changes below are in the game. The findings that follow are recommendations.

## Changed on the Job Board

Removed the night planning panel, its shorter grid, the drag instruction and the special sorting that paired Charm with the breakers. Charm's Hot Tip describes the scene. The card reports a missing Rope Drop or live sensors and warns about the police sweep. It no longer says a Bat is waiting when nobody is assigned.

The breaker card shows the duration, Suspicion cost, affected equipment and the estimated time once staffed. The other jobs show their adjusted yields when the outage matters. The grid regained 69 pixels at 1366 × 768.

## Put the stakes on the choice first

| Where | What a player can miss | Recommended change |
| --- | --- | --- |
| [Arrest](../src/game/crew.ts#L1412) and [dismissal](../src/game/events.ts#L749) | “Cut them loose” permanently removes the Bat. It sits beside two temporary options and can sound like releasing them from custody. The five-day wait appears twice. | Name the Bat and make the loss explicit, e.g. “Drop Jace from the crew for good.” Put the price and release time on the bail button and the five days on the wait button. |
| [Window Dressing](../src/game/hijinx.ts#L163) and [pretzel cart](../src/game/hijinx.ts#L187) | Offering photos can cause an arrest even on success. Diving for the cart can cause one before the rescue is resolved. Neither choice mentions Heat. | If the action can take that Bat to 100 Heat, show “Risk of arrest” on the choice. Keep the outcome a surprise. |
| [Bandit](../src/game/hijinx.ts#L222) and [Mallwalkers](../src/game/hijinx.ts#L289) | Keeping Bandit takes up to five Parts. Returning him pays $25. Losing to Doris can cost $8. Only the club dues are priced. | Show the actual Parts deduction and reward on the ferret choices. Make the wager “Loser buys Dairy Queen · $8.” |
| [Charm aftermath](../src/game/sim.ts#L529) and [event choices](../src/game/hijinx.ts#L470) | The sweep is visible now, but the break-in also raises Suspicion the next morning. Several events can push the mall to [eviction or condemnation](../src/game/sim.ts#L709), including returning Bandit and teaching the Furby to talk. | Flag the danger on choices that can end the run at current Suspicion. For Charm, account for morning cooling and the variable increase. Avoid promising a fixed number. |
| [Auction fast-forward](../src/ui/auction.tsx#L27) | “Handle the trouble first” leaves the disabled button unexplained. An inspection, a sweep, a fleeing Bat or a temporary slowdown can block it. | Show the current reason beside the disabled button, e.g. “Dale is on the ladder.” |

## Remove the walkthroughs

| Where | What to change |
| --- | --- |
| [Charm room](../src/game/layout.ts#L249) | Cut “Do not build here.” It contradicts the required Rope Drop. Keep the motion sensors in the room description. |
| [Heat warning](../src/game/crew.ts#L1458), [crew tooltips](../src/ui/panels/CrewPanel.tsx#L96) and [Help](../src/ui/App.tsx#L478) | All three prescribe hiding upstairs or working the kiosk. Keep the photo behind the desk, the arrest threshold and the Heat arrows on jobs. Drop the prescription. |
| [Pop-up blocker](../src/game/crew.ts#L199) and [Goods tooltip](../src/ui/hud.tsx#L80) | “Out of Goods” is buried between a zero stock reading and “Tinker or raid the stockroom.” The Goods tooltip lists four places to sell. Keep one empty-stock warning and the missing lease. Drop the shopping list and directions to the Work tab. |
| [Empty pantry](../src/game/needs.ts#L93), [Gary introduction](../src/game/events.ts#L190) and [cold weather](../src/game/events.ts#L235) | A Bat recites both free food sources, the log tells us to give Gary fries, and the cold snap names the Space Heater. Keep the meal shortfall, Gary eating alone and the freezing ducts. The job yields and item descriptions already offer ways to respond. |
| [Auction news](../src/game/events.ts#L340), [meter](../src/ui/hud.tsx#L119) and [Help](../src/ui/App.tsx#L494) | All three explain that closures lower the bid. The [closure notice](../src/game/events.ts#L145) already shows the new bid. Keep the deadline, rival bid and requirement to beat it. |
| [Help](../src/ui/App.tsx#L422) | “Put the TV over Galaxy” solves the noise puzzle. The Levels section spells out the progression rule. Point to the overlay and the level meter once. Keep the controls and inspection risks. |
| [Gary's offer](../src/game/events.ts#L674) | Two paragraphs after the note explain the whole deal. “Stores unlock at night” also overpromises at Charm. Move the permanent tradeoff onto the two choices. Keep the keyring, faster night jobs and new guard on one side, route and weekly inspection cover on the other. |
| [Suspicion report](../src/ui/panels/Scanner.tsx#L61) | “Police Scanner · Build → Hide” advertises an item in a report about current threats. Show “No power” when a built scanner is down. Leave the unlock level in Build. Keep the police and eviction warnings. |
| [Selected equipment](../src/ui/hud.tsx#L731) | Cut “Move it over another store” and “Check supply and range.” Show the actual fault, such as no tenant, no registers, no power or a blackout. Keep the splice's list of equipment that would lose power. |

## Show each reading once

| Where | What to change |
| --- | --- |
| [Job descriptions](../src/game/defs.ts#L198) and [estimates](../src/game/jobs.ts#L80) | Gary's tooltip repeats the two food cost. Tinker's repeats the batch recipe. Coles and the kiosk describe the Heat arrows. Retain the actionable figures on the cards, including batch size versus hourly rate, and the distinct noise and skill effects. |
| [Beds and Rope Drops](../src/ui/hud.tsx#L716) | A selected bunk reads “Sleeps two in the space of one” and “Sleeps 2. Unclaimed.” Show capacity once with occupancy. Use the destination once for the rope. |
| [First objectives](../src/game/objectives.ts#L17), [plywood](../src/game/defs.ts#L93) and [HUD](../src/ui/hud.tsx#L303) | The hatch gesture appears in the hint and item description, then “Drag to build” appears during placement. Teach it once. After scheduling Fountain Fishing, keep its start time and cut the aside about transporting food and gear. |
| [Knock and removal](../src/ui/hud.tsx#L455) and [Build](../src/ui/panels/BuildPanel.tsx#L53) | Knock repeats its tooltip in targeting mode. Keep the target requirement, range and cooldown where each matters. Removal repeats the refund table. Keep the actual refund visible before clicking or dragging. |
| [Blackout](../src/game/events.ts#L299), [breaker trip](../src/game/crew.ts#L674) and [Black Friday](../src/game/events.ts#L269) | The announcement, banner and log repeat the same effects. Give the PA the scene, show duration once and keep a short historical record. Cut the explanation that Charm shares the grid. |
| [Auction](../src/ui/auction.tsx#L42), [wish alert](../src/main.tsx#L163) and [ownership](../src/game/ending.ts#L153) | “Everybody got their wish” appears under 6/6. The toast repeats the lead and tells players where to click. The owner log repeats the victory screen and daily rent meter. Keep the wish count, post-purchase balance, rent and the cake story. |

Two checks currently require the very advice this audit recommends cutting. Update the [pop-up](../scripts/check.ts#L410) and [pantry](../scripts/check.ts#L1474) checks with those changes so they verify the shortage and its consequences.

## Coverage

Read the game in Chrome at 1366 × 768 and 1280 × 720 using new and late-game states. Checked title, setup, pause, settings, save/load, Help, objectives, both shifts, crew, all Build tabs, selected gear, reports, scanner, inspection, pager, history, levels, auction, Gary's offer, arrest, all ten random event prompts and all four ending result screens. Checked Charm with a missing rope, live sensors, a scheduled cut and an active blackout.

Reviewed the remaining conditional text in the UI, simulation, input and rendering code, including map labels, placement previews, story branches, character reactions, alerts and logs. The review sampled game states and inspected the source for other outcomes. It did not play every possible branch. Development tools and marketing copy were out of scope.

Keep save overwrite warnings, money and stock shortfalls, lease terms, refunds, inspection times, arrest and eviction warnings, the auction deadline and the Hot Tip expiry. Those facts change the decision.
