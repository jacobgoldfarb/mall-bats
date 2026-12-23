# Mall Bats marketing kit

## Room for One More?

Kayla sends a page that turns one sleeping bag above the food court into a whole ceiling hideout. Rain gives way to a full moon over the parking lot, sunrise lights up the fountain, and snow falls as the crew faces the December auction. This 52.8-second trailer uses staged in-engine shots, custom pager graphics and a new score at 100 BPM. The picture lives in `one-more.ts` and the music and effects in `one-more-score.ts`. Each beat lasts 18 frames at 30 fps.

Run `npm run dev -- --port 5190 --strictPort --host 127.0.0.1` in one terminal, then run `bash scripts/marketing/one-more.sh` in another. The script uses Google Chrome on macOS and FFmpeg. For an existing server, set `GAME_URL` to its URL. Use `--encode-only` to reuse the local frames and audio.

The script writes `Mall-Bats-Room-for-One-More.mp4` (1080p), `Mall-Bats-Room-for-One-More-720p.mp4` and a matching PNG thumbnail to the ignored `marketing/` directory. It leaves the original trailer files intact.

Run `bash scripts/marketing/one-more.sh --steam` for the wishlist ending and store poster under `release/steam/video/`. Both editions use `bedroom.ts` for the starter layout, drag gestures and purchases. The sequence uses the game's placement previews and checks that the completed lounge has power and earns the Movie Night bonus. The later wide shots reuse those furniture positions and rotations. After changing the sequence, refresh both editions before repacking the store ZIP.

## Original campaign

The footage comes from the game's own renderer and simulation, staged shot by shot and recorded frame by frame. The music is synthesized from the game's own audio engine, and the event cards are the game's own UI. One piece of art is new: the developer portrait on the auction card, made with PixelLab in the same style as the in-game modal art.

**Play it** at https://mallbats.ca

## Footage

| File | What it is |
| --- | --- |
| `trailer.mp4` | The trailer. 67 seconds, 1920×1080, 30 fps, with music and sound. For YouTube, Steam and press. |
| `trailer-720p.mp4` | The same cut, smaller, for chat, email and Discord. |
| `trailer-vertical.mp4` | The same cut at 1080×1920 for TikTok, Reels and Shorts. |

The trailer in order:

1. **0:00** Northgate Mall on a Friday afternoon. The PA welcomes shoppers.
2. **0:05** "The mall closes at 9." The muzak tape-stops and the lights go out. Three Bats climb down out of a ceiling hatch. "That's when the Bats come out."
3. **0:10** Drop. The x-ray view pulls back from a hot tub to the whole kingdom: three hot tubs over the food court, four arcade cabinets over Galaxy, a throne, a home theater, the hot dog.
4. **0:13** Build timelapse: "Lay plywood over the tiles." "Add a hot tub."
5. **0:18** "Friday at the food court." A packed food court. "Above the food court." The same spot through the ceiling. Then hard cuts between the mall and the ceiling on the beat.
6. **0:25** Night jobs: fountain fishing, the vending machine, "Leave Gary some fries," the stockroom.
7. **0:32** "Don't get caught." Gary spots a Bat at the fountain and chases them up the hatch. "Where...?"
8. **0:37** An inspector climbs a ladder into Galaxy's ceiling. The PA: the noises were a RACCOON. "It was raccoons."
9. **0:41** Event cards: the hot dog suit (then the hot dog, busking in the crowd), Bandit the ferret, the Furby, the Ceiling Speaks.
10. **0:49** The developer, the auction, and a SOLD stamp: "Buy the mall."
11. **0:53** Logo, tagline, and where to play.
12. **0:58** Stinger. Gary stops under the food court: "...did that ceiling just creak?" The x-ray shows the whole crew frozen right above him.

## GIFs

All loop, 480–540px wide, 2–7 MB.

| File | Post it with |
| --- | --- |
| `gifs/above-the-food-court.gif` | The Friday food court, then the hot tub above it. |
| `gifs/mall-vs-ceiling.gif` | Galaxy, then the rumpus room on top of it. |
| `gifs/kingdom-reveal.gif` | The whole kingdom, x-ray, at night. |
| `gifs/cutaway.gif` | The mall and the ceiling in one shot, split down the concourse. |
| `gifs/build.gif` | Plywood, splices, hot tub, everything else. |
| `gifs/chase.gif` | Gary, a flashlight, and a sprint to the hatch. |
| `gifs/it-was-raccoons.gif` | The inspection and the raccoon. |
| `gifs/hot-dog.gif` | A six-foot hot dog busking at Center Court. |
| `gifs/frozen.gif` | The crew, frozen, right above Gary. |

## Stills

`stills/` has twelve clean 1920×1080 screenshots with no captions. Use them for the store page, press and wallpapers. `12-cutaway.png` and `04-above-the-food-court.png` show the mall and the ceiling together.

## Store art

| File | Size | Use |
| --- | --- | --- |
| `store/header-capsule.png` | 920×430 | Steam header capsule, itch.io banner |
| `store/small-capsule.png` | 462×174 | Steam small capsule |
| `store/main-capsule.png` | 1232×706 | Steam main capsule |
| `store/vertical-capsule.png` | 748×896 | Steam vertical capsule |
| `store/library-capsule.png` | 600×900 | Steam library capsule |
| `store/library-hero.png` | 3840×1240 | Steam library hero (no text, as Steam requires) |
| `store/library-logo.png` | 1280×720 | Transparent logo for the library hero, and for press |
| `store/page-background.png` | 1438×810 | Steam page background |
| `store/social-card.png` | 1200×630 | Link previews (Open Graph, Bluesky, Discord) |
| `store/twitter-header.png` | 1500×500 | X / Bluesky header |
| `store/itch-cover.png` | 630×500 | itch.io cover image |

The capsules use the cutaway: the Friday crowd below the seam, the ceiling kingdom above it.

## Copy

### The one line

The mall closes at 9. That's when the Bats come out.

### Short

Northgate Mall goes to auction on December 31, 2004. You and a crew of misfits live above the drop ceiling, running night jobs past Gary the security guard, stealing power from the stores below, and hoarding cash. Have more than the developer bids by New Year's Eve and the mall is yours.

### Store page

Mall Bats is a mall-squatter tycoon set in the drop ceiling of Northgate Mall, fall 2004.

Lay plywood out from a forgotten hatch. Splice the power. Move in a futon, a hot plate, a CRT, and eventually a hot tub. Sleep while the mall is open. Come down after close, fish the fountain, and get back up before Gary finishes his round.

The mall is dying. Stores close. The developer wants the land for condos. On December 31 the building goes to auction. Outbid him and you walk out the front doors in daylight. Come up short and the bulldozers arrive in March.

- Build a hidden home above the stores, and mind what they can hear.
- Run day jobs in the crowd and night jobs in the dark.
- Recruit a crew of mall rats, mallwalkers, and one very tired Santa.
- Keep Heat off your Bats and Suspicion off the mall. Buy decoy raccoons.
- Buy the building before New Year's Eve.

### Social posts

One per GIF. Post them on separate days.

- `above-the-food-court.gif`: There's a hot tub above the food court. The shoppers don't know.
- `cutaway.gif`: Twelve people live in the ceiling of Northgate Mall.
- `kingdom-reveal.gif`: My crew's base after a few in-game months, including three hot tubs and a throne.
- `chase.gif`: Gary has a flashlight and a lot of free time.
- `it-was-raccoons.gif`: The inspector found a raccoon. It was a decoy raccoon. It cost $25.
- `hot-dog.gif`: Nobody recognizes a hot dog.
- `build.gif`: Laying plywood over the ceiling tiles and wiring power from the stores below.
- `frozen.gif`: "...did that ceiling just creak?"

Every post ends with: Free in your browser. https://mall-bats.vercel.app

### Trailer description

Northgate Mall, fall 2004. The mall closes at 9. That's when the Bats come out.

Build a kingdom in the ceiling of a dying mall, come out after close, and try to buy the place before the developer bulldozes it. Free in your browser, no install: https://mall-bats.vercel.app

### Press

Mall Bats is a single-player tycoon about living in the ceiling of a dying shopping mall. It is set in a fictionalized Northgate Mall in the fall of 2004, from the first Friday in October to the auction on New Year's Eve. You lay plywood over the tiles, steal power from the stores underneath, and send a crew out after hours to fish the fountain and raid the stockrooms. A night guard named Gary walks the concourse with a flashlight. If your cash beats the developer's bid on December 31, the mall is yours.

| | |
| --- | --- |
| Developer | Jacob Goldfarb |
| Genre | Tycoon, management, stealth |
| Platform | Web browser. Free, no install. |
| Setting | Northgate Mall, North Bay, fall 2004 |
| Source | GPL-3.0. Art CC BY-NC-SA 4.0. |
| Play | https://mall-bats.vercel.app |

## Regenerating

Run these commands from the repository root. Git ignores the entire `marketing/` directory, including the files listed above. Keep a separate copy of any artwork or exports you want to reuse.

For the auction card, restore your local `marketing/art/developer.png`. To generate a new portrait, set `PIXELLAB_SECRET` in `.env`, run `bun scripts/marketing/art.ts`, and copy your preferred image from `marketing/art/raw/` to `marketing/art/developer.png`.

The trailer is code. `scripts/marketing/timeline.ts` holds the shot list, captions and sound cues on a 140 BPM grid. `director.ts` stages each shot inside the running game. `score.ts` renders the soundtrack. Change any of them and re-run:

```sh
mkdir -p marketing/build
./node_modules/.bin/vite --port 5190 --strictPort --host 127.0.0.1 &

node scripts/marketing/capture.mjs --audio marketing/build/trailer.wav
node scripts/marketing/capture.mjs --port 9341
node scripts/marketing/capture.mjs --port 9342 --clean
node scripts/marketing/capture.mjs --port 9343 --w 1080 --h 1920 --out marketing/frames/vertical
node scripts/marketing/capture.mjs --port 9344 --cut cutaway --clean
bash scripts/marketing/cut.sh
bash scripts/marketing/store.sh
```

The four frame captures can run at the same time. Each takes about four minutes. `--at 12.5,30` grabs single frames for a quick look. Don't edit files under `src/` or `scripts/marketing/` while a capture runs: Vite reloads the page.

Frames land in `marketing/frames/` (about 7 GB) and the soundtrack in `marketing/build/`.
