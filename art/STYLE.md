# Mall Bats — Art Style Guide

**One line:** a dying 2004 shopping mall drawn like a cozy late-era SNES/GBA isometric sim — warm, slightly shabby, a little ridiculous.

## Pillars

1. **Mall nostalgia, not mall glamour.** Northgate Mall peaked in 1996. Teal and mauve, brass trim, terrazzo, fake palms, fluorescent hum. Everything is a little scuffed, faded, taped up.
2. **One joke per room.** Save a distinctive detail for one bench or one endcap. Give the eye a quiet stretch of material between accents.
3. **Two worlds, one palette.** The mall floor is bright, clean-ish and corporate. The ceiling is the squatters' world: plywood, extension cords, salvaged junk, warm lamp light. Same palette, different temperature.
4. **Readable at a glance.** Silhouette first. A player at 1x zoom must tell a vending machine from an arcade cabinet from a payphone in one look.

## Technical rules

| Rule | Value |
| --- | --- |
| Projection | 2:1 dimetric ("isometric"), tile = 64×32 px |
| Pixel density | 1 art pixel = 1 world unit at zoom 1. Never mix densities. |
| Light | Key light from the upper-left. Left faces mid, right faces dark, tops lightest. |
| Outline | Use the local material ramp at the silhouette. No continuous dark contour. Save the deepest colours for recesses, facial features and contact points. |
| Shading | Medium: 3–4 tones per material. No dithering gradients, no anti-aliased soft edges. |
| Palette | `art/palette.hex` only. Every sprite is snapped to it at build time. |
| Background | Transparent. No floor tile, no cast shadow, no drop shadow under props. |
| Text | **No legible text or logos.** AI lettering is mush. Use color blocks that read as signage; real text stays procedural (`isoText`). |

### Sizes (art pixels)

| Category | Footprint | Typical sprite |
| --- | --- | --- |
| Small prop (trash can, payphone, lamp) | < 1 tile | 16–36 wide |
| Standard prop (shelf, cabinet, counter) | 1 tile | 44–64 wide, up to 80 tall |
| Large prop (fountain, prize counter, service desk) | 2 tiles | 96–128 wide |
| Character | 1 agent | 48×48 human source, regular Bats 44–48 visible pixels in the south idle including gear |
| Floor texture | 1 tile | 32×32 or 64×64 top-down, baked into the iso diamond at runtime |

**Anchoring:** a prop's base diamond is assumed to be inscribed in its sprite width. The renderer places the sprite so its bottom pixel sits at `tileCenterY + baseWidth / 4`, horizontally centered on the footprint. Tall or wide-topped props (palms, lampposts) declare a smaller `base` width in `art/assets.ts`.

Check the grid with + and − in play. Wheel zoom and automatic framing can land between whole-pixel steps. For work poses, `drawBentFrame` in `src/render/draw.ts` moves strips of the sprite at native size. Use `drawPixelPatch` in `src/render/sprites.ts` for small props that need rotation or resizing before camera zoom.

## Color language

- **Mall teal `#2aa6a0` + bubblegum `#dc348c`** are the brand of Northgate Mall: fountain, court, food court, kiosks.
- **Warm neutrals** (terrazzo, plaster) for public space; **steel/concrete** for back-of-house.
- **Neons** (`#2bfff0`, `#ff2bd6`, `#c6ff2b`) are reserved for things that glow: arcade, blacklight, screens, lava lamps.
- **Wood/cardboard** dominates the ceiling: plywood decks, milk crates, boxes.
- **Faded denim and khaki** ramps exist for 2004 clothing; characters read best in them.
- Characters keep a personal palette: animation frames are snapped to the colors of the character's own standing rotations so walk cycles don't flicker.
- Each store keeps its accent from `layout.ts` (West 49 black/yellow, The Source red/white, Blockbuster navy/yellow...).

## HUD

The HUD reads as mall signage: dark plum backlit panels, teal header bars with the magenta + gold "mall stripe" underneath.

- **Fonts** are self-hosted via `@fontsource`. Use `Jersey 10` for headings, names and big numbers, `Pixelify Bats` for body copy and `VT323` for all-caps labels, key hints and LED readouts. Keep `VT323` at 12px or larger so 8 and 2 stay legible. Canvas text uses `BODY_FONT` or `DISPLAY_FONT` from `src/render/draw.ts`.
- **Inline symbols** fall back to `Pixelify Bats`. Add missing glyphs to `SYMBOLS` in `scripts/fonts/patch-digits.py` and run it to rebuild both weights in `src/assets/fonts/`. The script also redraws 2 and 5 in Pixelify Sans.
- **Shapes**: no rounded corners or gradients-as-gloss. Panels and buttons use the notched pixel outline (`--outline`, `--outline-3`), a 2px top highlight, a darker bottom edge, and a hard offset drop shadow.
- **Buttons**: `.btn` is teal, `.on` magenta, `.danger` red, `.ghost` plum. Show hotkeys with `<kbd>`.
- **Icons**: no emoji. Use `icon.*` assets via `<Icon name>` (`src/ui/icons.tsx`), 32px native (16px for inline); modal art is 64px shown at 128px.

## What stays procedural

Pixel sprites replace geometry, not systems. These stay drawn in code so they stay dynamic:

- Walls, storefront gates and glass, store signs and all text
- Lighting, darkness, guard/camera cones, overlays, cursor, HUD bubbles
- Tiny motion effects layered on top of sprites: fountain spray, steam, sparks, screen glow, blinking lights

## Northgate reference sheet

[Open the labeled 2× guide](reference-guide.png) or [download the transparent 1× sprite sheet](reference.png). The sheet contains 20 reference sprites in five columns and four rows of 96 × 72 px cells. The guide gives each sprite's visible dimensions at native scale.

Use the approved sprites at 1× first. Check the silhouette against the neighbours below before zooming in to fix individual pixels. One connected patch of colour should carry the main plane of a material. Use the second and third shades for form and a small highlight for the edge that catches the light.

| Compare | References in `src/assets/sprites` | What to check |
| --- | --- | --- |
| Faces | `char.crew.drifter`, `char.crew.searz`, `char.crew.gary` | Eye line, fringe shadow, one nose highlight, clear silhouette around the neck. Vary the face and build. |
| Movement | `char.crew.skater`, `char.npc.janitor`, `char.npc.dog` | Compare the idle frame to a planted foot. Follow the board, mop and harness in every direction. |
| Room scale | `fixture.bench`, `fixture.counter`, `build.futon`, `fixture.car.4` | Put a Bat on the same diamond. Check hips against the seat, hands against the counter, head against the car window. |
| Materials | `floor.terrazzo`, `floor.deck`, `fixture.pallet`, `build.lamp`, `floor.arcade` | Keep the mall cool and the deck warm. Reserve the brightest values for faces, active screens and lights. |

### Edges at game scale

`selectiveInk` in `scripts/art/ink.ts` shades edges from the surrounding material on the native grid. It keeps hard alpha, reads each character cel independently and leaves interior facial details alone. The bed sets have their edge colours painted in the source so a moving blanket never changes the adjacent frame. Compare both sides of the ladder at (9, 3). The gold hooks and the first rungs are the same pixels on both levels.

`bun test scripts/art/ink.test.ts` checks each pose, icon, front and rear. It flags groups of four or more touching silhouette pixels with weighted brightness at most 55 and an adjacent fill at least 55 levels lighter. This catches heavy outlines. It cannot judge an interior seam. Check those at 1× on the pale delivery truck, on the store shelving and at the checkout lanes. The truck passes the loading dock between 2:07 and 2:45 PM.

### Repeated props and state changes

- Put the story in the placement. `fixtureVariant` in `src/render/objects.ts` assigns the endcap, gum bench and beige coupe. The EB Games slots are full shelf, gaps, mascot. The fifth car is the Sunfire. Check the beam origins in `headlights` after changing its bumper.
- Keep the default table clear. `tableMeals` in `src/render/ambience.ts` clears the abandoned pretzel or tray for a diner. The one-off detail can live on its own layer.
- Start each occupied bed from the approved base at the same bottom centre. Change just the person and covers, keeping the order of sleeping bag variants. Compare both views and each successive bunk state. `scripts/art/continuity.ts` locks every pixel outside the occupant regions. When deliberately redesigning a bed, redraw the complete set and review those regions together.
- `art/rotations.ts` lists required rear views independently of the manifest. Add a directional prop there when adding its front. The floor sleeper, flat details and fixed infrastructure use a single view. A rear file is already in the chosen orientation even when the front is flipped.
- For a local character correction save `retouch.png` in the numbered character directory. Match the entire packed sheet's dimensions. A transparent cel keeps the registered pose. A nonempty cel replaces it in full, including its silhouette. Keep each walking face intact. A fixed horizontal slice of the idle head can cut through a moving eye or mouth. Compare all six frames in each direction. The Theater Kid and Mall Rat walks preserve the full silhouettes of their source frames. Paint at final scale in the master palette. Use `uniformPixels` in `src/render/uniformPalette.ts` for staff colour changes, then inspect the same poses in each shop.

## Prompt recipe

Every prompt is built by `scripts/art/prompts.ts` as:

```
{subject}, {quirk detail}. {category suffix}
```

- **Prop suffix:** `one isolated 2004 American mall prop, cozy GBA pixel art, 2:1 isometric, upper-left light, lineless silhouettes with edges shaded in local material colours, no black borders, broad connected shapes, three flat tones per material, muted colours, no dithering, no lettering, no cast shadow or floor, transparent background`
- **Ceiling prop suffix:** adds `scavenged, makeshift, lived-in`
- **Character suffix:** `pixel art game character, full body, 2004 fashion, cozy quirky`
- **Floor suffix:** `top-down seamless floor texture, flat, no perspective, no objects`

Pixflux uses the category settings in `scripts/art/prompts.ts`. Reference models use the chosen PNG for style. A custom `--prompt` supplies the whole brief.

## Workflow

The PixelLab key lives in `.env` as `PIXELLAB_SECRET`. Bun loads it automatically. Review, sprite builds and tests run offline.

```bash
# Print the target, model, reference, canvas and prompt without submitting.
npm run art:generate -- --exact fixture.table --dry-run
# One shared brief and seed per round, one image from each method.
npm run art:generate -- --exact fixture.pallet --model pro,style,pixflux --n 1
# Edit a single object using the current winner or an explicit PNG.
npm run art:generate -- --exact fixture.table --model edit --n 1 --prompt "Keep all four seats and remove only the object on the table."
npm run art:generate -- --exact fixture.bench --model pro --reference src/assets/sprites/fixture.counter.png --n 2
npm run dev
npm run art:build
bun test scripts/art/*.test.ts
npm run check
```

`--exact` selects a single ID. `--only` includes children, so `--only build.bunk` also targets occupied bunks. Use `--category prop --missing` for a first batch of new fixtures. Check the dry run first. The candidate count applies to each listed still-image model. Each generated image gets a fresh numeric slot, its seed, requested and returned size, model and prompt.

| Model | Where to start | What the comparison showed |
| --- | --- | --- |
| `pro` | Existing props and icons. Supply a neighbour for a new object. | Clean runs of cases, broad tape on cartons and a readable price sticker. A close reference can also lock in unwanted proportions. |
| `style` | Existing floors, materials and alternate shelving | Strong dark arcade carpet and a clear radio display. Check actual output bounds because the model sometimes returns a square canvas. |
| `edit` | One local change | Kept the seats around a cleared table. For the exit scene the edited region was masked back into the existing illustration. |
| `pixflux` | New art without an approved image, or an independent silhouette test | Can change furniture construction. Uses the original category and palette settings. |
| Character V3 | People and K9 | Pass a single front PNG with `--reference` if needed. Check the 36 px dog and 48 px human canvases against their own idle poses. |

For recurring families, [the neighbour list](neighbours.ts) sets the order of the style references in Art Review. Pro uses the first built neighbour by default. A new shelf inherits the game shop's shadow and edge treatment. An edit still starts with the exact object being changed. An explicit `--reference` takes priority. Compare a new family member beside its reference in the left dropdown and beside its previous build at 1×.

These are starting choices from a ten-brief visual comparison. The output still needs curation. Keep an existing winner when it reads better at game scale, as with the parts icon.

### Picking and shipping

Open [Art Review](http://localhost:5173/art-review.html) on the dev server. Compare the cleaned candidate against the last build, other candidates or the matching sleeper state. Use Blind review to shuffle candidates and hide provenance. Check 1×, 2×, anchors, both views, staff uniforms and complete walking cycles. Dark preview approximates lighting. Confirm the result in a day and night game scene.

**Touches edge** calls for a crop check. **Over target width** calls for a scale check. The build preserves the native pixels. Choose a new candidate or redraw it at target size if it crowds the tile. Save each ordered slot explicitly. A flip affects every front in the group.

The build prepares the full catalogue in a temporary directory, checks required views and bed continuity, then swaps the sprite and icon directories. A failed check leaves the previous game art usable. `npm run check` checks palette membership, hard alpha, registered strides, held items and the built furniture.


The ending cutscene panels are 400×224 illustrations, not game sprites. `scripts/art/cutscene.ts` makes them with PixelLab's Pro image model. Each panel uses the picked auction panel as its style image, so the cutscene matches itself. They are not palette-snapped.

```bash
bun scripts/art/cutscene.ts --only doors --n 2   # more candidates for one panel (about 15 generations each)
bun scripts/art/cutscene.ts --build              # copy the cutscene.* picks in selections.json to src/assets/cutscene
```

Characters made outside the script (PixelLab web UI, or a run that died midway) can be pulled in by id:

```bash
npm run art:generate -- --import char.crew.emo=<character-id>    # download rotations + animations as-is
npm run art:generate -- --animate char.crew.emo=<character-id>   # add the walk cycle first, then download
```

- New asset: add an entry to `art/assets.ts`, generate, pick, build. The renderer looks sprites up by id, so `fixture.<kind>.<roomId>` overrides `fixture.<kind>` for one store, and `build.<type>` covers ceiling buildables.
- `art/raw/<id>/` holds the original PNGs. Generated candidates include their prompt and seed. For hand-drawn props at native size, use `detail` in `art/assets.ts`. That marks them `handDrawn` so `art:generate` skips them. Keep the normal selection and build steps.
- `art/selections.json` holds a number for one pick, an array for variants, or `{ "pick": 2, "flip": true }` to mirror a sprite. Keep `fixture.cctv` in order from front through right to back. `drawCameras` mirrors those views for the other side.
- Set a fixture’s zero-based `variant` in `furnish` in `src/game/layout.ts` when the stock matters. `fixtureVariant` in `src/render/departments.ts` uses the ordered picks. On `fixture.shelf`, the first pair is folded goods and the second pair is boxed appliances. Keep the first slot suitable for the Zellers gift display after a sale. Test with `bun test scripts/art/merchandise.test.ts`.
- Judge a returning sprite alongside its neighbours in the target shop at 1×. Dark supports and recesses can describe construction. Look for a contrasting stroke that follows the outside across different materials. Inspect the stocked and depleted versions together, and check for repeated distinctive details across a whole aisle.
- For four-way furniture, save the chosen half-turn as `art/raw/build.<id>/<pick>.rear.png` beside its front. Use the shipped front and its mirror as references in PixelLab's rotation tool. Check the diagonal by eye, especially the pillow end on beds. The rear should already match the selected front's flip. The art build snaps it to the palette and pads both views to a common bottom centre without stretching either view. To keep intentional padding, match the trimmed front dimensions before padding. Each occupied bed and colour variant has its own pick.
- Concurrency: PixelLab caps concurrent jobs per account. The client retries 429s and animates two directions at a time so several characters can run side by side. `PIXELLAB_MAX_JOBS` limits in-flight image jobs per process.
- Generation is separate from the game build. Commit the shippable output in `src/assets/sprites` with its manifest. Check small props at 1× in daylight and at night. Missing detail sprites can disappear entirely.

## Review checklist

Before picking a candidate, check:

- [ ] Reads as the right object at 1x zoom
- [ ] Correct iso angle (2:1), not top-down or front-on
- [ ] Light from upper-left
- [ ] No baked floor or shadow, no garbled text
- [ ] Unique details appear once in the room
- [ ] Sits next to its neighbors without looking pasted in (density, outline weight, saturation)
