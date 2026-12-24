# Changing Mall Bats

Start with the row for the behavior you want to change. Search for the symbol in the file named here. [Systems](SYSTEMS.md) covers ordering, persistence and the rules in play.

| Change | Authority in `src/game/` | Check in `scripts/` |
| --- | --- | --- |
| Time step or pause | `engine/clock.ts` advances time in fixed steps. `sim.ts` orders each step. | `check-architecture.ts`, `check-transitions.ts` |
| Search or movement | `engine/navigation.ts` searches. `world.ts` supplies edges, access and costs. `engine/movement.ts` follows the path. | `check-transitions.ts` |
| Job duration | `defs.ts` defines cycles. `crew.ts` applies modifiers in `baseCycle`. | `check.ts` |
| Pay, materials or estimates | `rules/rewards.ts` defines terms. `crew.ts` applies them in `doCycle`. `jobs.ts` formats estimates. | `check-architecture.ts`, `check.ts` |
| Scheduling | `commands.ts` checks staffing. `orders.ts` stores dated orders and routines. `crew.ts` decides what can run now. | `check-kingdom.ts`, `check-transitions.ts` |
| Construction and moves | `rules/construction.ts` owns costs, hauling and refunds. `world.ts` owns occupancy and power. | `check-home.ts`, `check.ts` |
| Meals and mood | `needs.ts` | `check-transitions.ts` |
| Complaints and visits | `sim.ts` files complaints. `inspect.ts` forecasts and resolves evidence. `npc.ts` moves inspectors. | `check-kingdom.ts`, `check.ts` |
| Events and choices | `events.ts`, `hijinx.ts`, `choices.ts` | `check-encounters.ts`, `check-gary.ts` |
| Auction and ownership | `ending.ts`, `storefronts.ts` | `check-transitions.ts` |
| Saves | `state.ts`, `serialization.ts` and `../platform/saves.ts` | `check-architecture.ts`, `check.ts` |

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

## Change a rule

- Keep balance values in the rule used by both the forecast and the outcome. Draw randomness only when applying the outcome.
- Use `execute(s, command)` for player actions. It returns null on success or a blocker on failure. Use `preview` to run a command on a fork, or a focused query such as `staffing` for a hot UI path.
- Use `forkGame(s)` from `serialization.ts` for independent experiments. Use `rand(s)` for simulation rolls. Declare persistent flags in `GameFlag` and keep browser APIs outside `src/game`.
- Add a focused check for the changed outcome. Run `npm run check`, then follow [CLAUDE.md](../CLAUDE.md) for the full checks. The balance bot and Good autopilot share a plan and use the same commands as the job board.
