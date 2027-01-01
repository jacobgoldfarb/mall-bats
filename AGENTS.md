# Mall Bats

Read README.md first. Follow CLAUDE.md for project checks and docs/VOICE.md for any player-facing writing.

## Check the game design before implementing

- **Walk through the choice as a player.** Where will they first see it, how will they know what to do next, and what will they see after acting?
- **Revisit existing mechanics.** Identify what the change replaces, duplicates or makes obsolete. Check every way to reach the same outcome, including shortcuts, menus and rewards.
- **Challenge the design.** State the strongest objection to the proposed approach and address it before coding. Check the resulting choice in play.

## Design for the next agent

Start with [the mechanics index](docs/MECHANICS.md). An agent should be able to find a mechanic’s entry point, follow the rule to its outcome and reproduce it with a focused check. When you add or move a mechanic, name the relevant function or definition and its check in the index.

Apply these ideas from Robert Nystrom’s *Game Programming Patterns* where they make a change easier to follow.

- **Keep engine and rules separate.** Put reusable timing, movement and search algorithms in `src/game/engine/`. Keep game rules with the mechanic. For example, `world.ts` decides which routes a Bat can take.
- **Type Object.** When variants differ by values, group those values in a typed definition like `JOB`. If adding one inspector requires editing several parallel switches, bring the differences together. Use a named function for genuinely different behavior.
- **State.** Represent mutually exclusive phases with one state field. Keep the transition and its one-time effects together. Check what happens when a save resumes mid-phase.
- **Command.** Route player actions from the UI, bots and replays through `execute`. Keep the whole action together, including costs and rewards. A drag is one action.
- **Share the rule.** Have previews and outcomes call the same simulation code. For inspections, draw the tiles from `forecastInspection`. Test that the predicted loss matches what `revealInspection` removes when nothing intervenes.

Prefer a local function or table while it stays easy to follow. Introduce an abstraction when you can name the duplication or coupling it removes.

## Design for portrait phones and desktop

- Start UI changes on the portrait phone layout. Keep the map clear during play and the active floor, speed and pause controls easy to find. Preserve mouse and keyboard controls on desktop.
- Check both paths for a shared change. `PhoneHud` and `PhoneJobs` use the same rules, prices, availability and commands as the desktop HUD and Job Board. Keep the layouts separate where touch needs different controls.
- Make actions discoverable without hover, hotkeys or a precise drag. Aim for 44 × 44 CSS pixel touch targets. Keep the action, cost, blocker and way back reachable with long labels, a full roster and safe-area insets.
- Keep camera gestures separate from actions. A pan, pinch, interrupted touch or rotation must never spend or commit. Guide hands point to visible controls or tiles. Let players choose and confirm their own placements.
- For affected UI, play the changed path at 320 × 568 and 390 × 844 with touch and at a desktop size. Check opening, acting, cancelling and returning. Use the relevant [phone checks](docs/MOBILE_PLAN.md#in-game-checks). Distinguish emulation from physical-device testing.

## Keep changes easy to review

- Keep tuning values near the rule they affect. Use names that show units when timing, rates or distances could be ambiguous.
- Prefer early returns to deep nesting. Name a condition or extract a helper when it makes a decision easier to follow.
- Keep related data together. Skip comments that repeat the code. Explain surprising constraints or ordering.
- Format the files you touch with `npm run format -- <paths>` and run `npm run review`. Keep unrelated cleanup out of gameplay changes.

## Let players discover the rules

**Apply the player-facing writing rules to proposals in chat as well as shipped code.** Never append a mechanical explanation to a line that already implies its effect. Trust the player to make the connection. Before presenting copy, check whether the final sentence or clause can be deleted.

Show what is happening, what a choice costs, and what is at risk. Let players infer the mechanic from changes in the world, the numbers and the characters’ reactions. Never use a panel, item description or character line to explain how the simulation is implemented.

Before shipping UI, read it in play. Cut any line that explains a nearby reading, gives unsolicited strategy, or sounds like a code comment. If removing it leaves a specific ambiguity that would mislead the player, put one short hint on the relevant control’s tooltip. Keep blockers, irreversible costs and serious dangers visible before the player acts.
