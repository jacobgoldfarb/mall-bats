# Mall Bats

Read README.md first. Follow CLAUDE.md for project checks and docs/VOICE.md for any player-facing writing.

## Keep changes easy to review

- Keep tuning values near the rule they affect. Use names that show units when timing, rates or distances could be ambiguous.
- Prefer early returns to deep nesting. Name a condition or extract a helper when it makes a decision easier to follow.
- Keep related data together. Skip comments that repeat the code. Explain surprising constraints or ordering.
- Format the files you touch with `npm run format -- <paths>` and run `npm run review`. Keep unrelated cleanup out of gameplay changes.

## Let players discover the rules

Show what is happening, what a choice costs, and what is at risk. Let players infer the mechanic from changes in the world, the numbers and the characters’ reactions. Never use a panel, item description or character line to explain how the simulation is implemented.

Before shipping UI, read it in play. Cut any line that explains a nearby reading, gives unsolicited strategy, or sounds like a code comment. If removing it leaves a specific ambiguity that would mislead the player, put one short hint on the relevant control’s tooltip. Keep blockers, irreversible costs and serious dangers visible before the player acts.
