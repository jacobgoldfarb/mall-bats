# Player copy audit

December 25, 2026 · Reviewed against [AGENTS.md](../AGENTS.md) and the [voice guide](VOICE.md).

The bed preview compared the crew’s internal Mood target with and without the proposed bed. “Mood trend” could read as an immediate gain. The same calculation surfaced during recruitment. The price displays had a simpler problem. The player could already see both numbers.

## Changes in play

| Surface | What changed | What stays visible |
| --- | --- | --- |
| [Placement and selected gear](../src/ui/hud.tsx) | Removed Mood projections, repeated room descriptions while placing, duplicate bed capacity and instructions to move or fix gear. | Price, location, occupancy, placement errors, outages, disconnections and refunds. |
| [Build](../src/ui/panels/BuildPanel.tsx), [purchases](../src/ui/widgets.tsx) and [dragging](../src/render/renderer.ts) | Removed the extra dollar and Parts differences. A gold price marks resources the player lacks. | Full prices, lock levels, storage limits, drag totals and tile colours. |
| [Life upstairs](../src/ui/hud.tsx) and [visitors](../src/game/events.ts) | Removed target values, projected changes and the second fatigue reading. | Current Mood, tired Bats, missed meals, sleeping arrangements, food commitments and roommate reactions. |
| [Levels](../src/ui/hud.tsx) and [jobs](../src/game/defs.ts) | Cut earnings arithmetic, repeated costs, Heat advice and recipes already on cards. | Unlocks, rates, batch costs, current blockers, the Charm sensors and the police sweep. |
| [Help](../src/ui/App.tsx), [objectives](../src/game/objectives.ts) and [map](../src/game/layout.ts) | Removed repeated gestures, the TV placement solution and advice on where to build. | Controls, the first task, room conditions and inspection risks. |
| [Crew](../src/ui/panels/CrewPanel.tsx), [scanner](../src/ui/panels/Scanner.tsx) and [logs](../src/game/crew.ts) | Cut kiosk advice, the dawn forecast, scanner advertising and tips about solving hunger, cold and spoilage. | Actual incidents, Heat, arrest risk, upcoming inspections and power bills. |
| [Gary](../src/game/events.ts), [bail](../src/game/crew.ts) and [events](../src/game/hijinx.ts) | Shortened the note, moved the tradeoffs to Gary’s choices and removed repeated costs from disabled buttons. | Patrol changes, bail cost and time, five days in custody and permanent dismissal. |
| [Auction](../src/ui/auction.tsx) and [results](../src/ui/ending.tsx) | Cut shortfall and daily targets, duplicate wish messages and the rounded victory percentage that could show a win by 0%. | Both totals, a cash history, December countdown, a warning when a wish would lose the lead, the tie outcome and the final transaction. |

## Remaining risks

These choices still need clearer stakes. Keep warnings specific to the decision and avoid giving away the outcome.

- In [Window Dressing and Runaway Pretzel Cart](../src/game/hijinx.ts), offering photos or diving for the cart can lead to an arrest at high Heat. Flag the risk only when the selected Bat could reach 100.
- [Bandit and the Mallwalkers](../src/game/hijinx.ts) omit some prices. Keeping the ferret can cost five Parts, the reward is $25 and losing to Doris can cost $8.
- Several [event choices](../src/game/hijinx.ts) can put Suspicion over the eviction threshold. The [Charm aftermath](../src/game/sim.ts) can also do so the next morning. The increase varies and morning cooling matters.

## Verification

Walked through the UI in Chrome at 1366 × 768 using a temporary profile and staged game states. Checked title, setup, load, pause, settings, save, Help, both job shifts at levels 2–4, the unlock list, all six Build tabs, bed placement with and without enough cash, selected gear, crew and household reports, scanner, inspection, pager, history, recruitment, Gary, bail, all 14 random event prompts and auction loss, tie and win. Reviewed conditional copy in the input, rendering and simulation code. Some outcomes were reviewed only in source. Earlier saves may retain text already recorded in their logs or open prompts.

For a quick regression pass, hover a Sleeping Bag with $15 and again with $3. Both previews should show $15 and the room. Compare the two prices on a Power Splice with $12 and three Parts, then $25 and three Parts. Only the Parts price should stay gold. Check a visitor with no spare bed, then a December purchase that would turn a lead into a tie. Keep the floor sleeping arrangement and the lost-lead warning.
