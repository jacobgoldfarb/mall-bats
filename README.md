# Mall Bats

A mall-squatter tycoon. Build a kingdom in the ceiling of a dying 2004 mall. Come out at night. Don't get caught.

**[Play it in your browser](https://mall-bats.vercel.app)**. Free, no install.

![Mall Bats title screen](docs/title.png)

Northgate Mall goes to auction on December 31, 2004. You and a crew of misfits live above the drop ceiling, running night jobs past Gary the security guard, stealing power from the stores below, and hoarding cash. Have more than the developer bids by New Year's Eve and the mall is yours.

## Running it

```sh
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck and build the web version into `dist/` |
| `npm run check` | Deterministic checks for placement, jobs, suspicion, inspections, and saves ([Bun](https://bun.sh)) |
| `npm run desktop` | Build and open the Electron app |
| `npm run dist:mac` / `dist:win` | Package desktop builds into `release/` |
| `npm run steam:run` | Refresh the production game, rebuild the local Steam package if stale, and open it standalone |
| `npm run steam:check` | Compare both unpacked Steam games with a fresh production build |
| `npm run steam:build -- --win --mac` | Build Windows x64 and universal macOS [Steam depots](scripts/steam/README.md) on a Mac |
| `npm run build:sync` | On a Mac, refresh `release/mall-bats-web.zip` and the two desktop ZIPs in `release/steam/` |
| `npm run balance -- normal <seed>` | Play a full game with the balance bot ([Bun](https://bun.sh) required) |
| `bun scripts/compare.ts --baseline HEAD --seeds 6` | Compare balance against a Git revision with [paired runs](docs/MECHANICS.md#compare-balance) |

## Reviewing a change

`npm run review` checks formatting, lint and game types without writing files. Run `npm run format -- src/game/jobs.ts` to format one file, or `npm run format` for all TypeScript and JavaScript. dprint wraps long lines at about 140 columns and keeps related values together. Oxlint checks for mistakes like duplicate imports and redundant branches. Both tools are installed locally. Nothing runs on commit.

Use [the mechanics index](docs/MECHANICS.md) to find a rule, its checks and a replay example. For Fountain Fishing, tune the duration in [the job definitions](src/game/defs.ts) and the payout in [cashTerms](src/game/rules/rewards.ts). Both the board and the work cycle read those terms. See [One tick](docs/SYSTEMS.md#one-tick) for update order.

## Layout

| Path | Contents |
| --- | --- |
| `src/game/` | The simulation: crew AI, NPCs, inspections, economy, events. No DOM. |
| `src/render/` | Isometric canvas renderer |
| `src/input/` | Keyboard, mouse, touch gestures and camera panning |
| `src/ui/` | Preact views and actions grouped under `hud/`, `jobs/`, `placement/` and `panels/` |
| `scripts/scenario.ts` | Replay commands, branch a save and compare results as JSON |
| `scripts/bot.ts` | Headless bot that plays whole runs for balancing |
| `scripts/check.ts` | Short deterministic checks. Run before changing rules |
| `scripts/art/` | Sprite pipeline (generate, review, palette-snap) |
| `art/` | Art style guide, palette, asset specs and raw candidates |
| `art/review.html` | [Art Review](http://localhost:5173/art/review.html) on the dev server |
| `electron/` | Desktop app and preload script. Packaging uses the icon in `art/desktop/`. |
| `scripts/steam/` | Steam packaging, verification and the local development app ID |
| `docs/VOICE.md` | How the game talks. Read it before writing copy. |
| [Backlog](docs/BACKLOG.md) | Open issues and balance questions to playtest |
| `docs/SYSTEMS.md` | How a tick, a save, and a Bat actually work. Read it before changing rules. |

## Art

The sprites were generated with [PixelLab](https://pixellab.ai), then curated by hand and snapped to a fixed palette. `art/STYLE.md` has the rules. Regenerating art needs a `PIXELLAB_SECRET` in `.env`. Playing and building the game do not.

## Contributing

Issues and pull requests are welcome. Before opening a PR, run `npm run build` and `npm run check`.

Run the six balance bot seeds below only when a change affects gameplay rules, simulation logic, or the economy. Skip them for art, rendering, UI layout, copy, or documentation changes alone.

```sh
for s in 1 2 3 4 5 6; do bun scripts/bot.ts normal $s & done; wait
```

## License

The code and writing are licensed under the [GNU GPL v3.0 or later](LICENSE). The art in `art/` and `src/assets/` is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

Northgate Shopping Centre is a real mall in North Bay. The auction, the crew, and the ceiling kingdom are not.
