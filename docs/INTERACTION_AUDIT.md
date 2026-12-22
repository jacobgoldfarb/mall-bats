# Mall Bats interaction audit

December 22, 2026 · Local working tree

**Players should be able to tell what will happen before they click.** Take the Power Splice at level 1. With $12 and three parts, it used to look much like the locked Rope Drop underneath it. The splice now keeps its art, explains the missing $13 and two parts, and lets the player try a location. The rope shows a lock and the level it needs. Finding more money will only change the first card.

## Changes in this pass

| Player question | Visual feedback | Where to check |
| --- | --- | --- |
| Can I use this yet? | Locked items have muted art, a padlock and a level. A built unique item shows a check. A selected item keeps its outline on hover. | [Build](../src/ui/panels/BuildPanel.tsx) |
| What am I missing? | Gold marks only prices the player cannot cover. A tag gives the difference. Immediate purchases stay disabled with the difference on the button. Food distinguishes cash from storage space reserved for incoming hauls. | [Purchases](../src/ui/widgets.tsx), [costs](../src/ui/format.ts) |
| Can I buy a wish and still win? | The auction separates what the item needs today from the gap to a winning bid after purchase. Owned gear points to its power problem. | [Auction](../src/ui/auction.tsx) |
| Will it go here? | Teal tiles can be built, gold tiles need resources, red tiles fail placement. The first tooltip line gives the price, shortage or location problem. Moves cost nothing. Repeat decoy prices follow the room. | [Placement](../src/render/placement.ts), [HUD](../src/ui/hud.tsx) |
| What will a drag do? | Deck and foam previews use the same order as release. Disconnected decks drop out of the price. Remove shades the target area red. Hovering one tile shows its cash refund or the reason it must stay. | [Cursor](../src/render/renderer.ts), [input](../src/input.ts) |
| Which tool is active? | The bottom bar names the item and mode, including a hint when the player switches floors. Both Remove controls clear Move and Knock. Panning changes the cursor. | [Tools](../src/app.ts), [HUD](../src/ui/hud.tsx) |
| Will the Bat work now? | Assign and Schedule have distinct labels. Full, reserved and ineligible one-off jobs lose the drop highlight. Hovering an assigned portrait shows removal, including the selected portrait. Crew cards and the board call out waiting or called-off Bats. | [Job Board](../src/ui/jobs.tsx), [crew](../src/ui/panels/CrewPanel.tsx) |
| Can I click this? | Food, rank and expandable crew cards have disclosure arrows. Knock and Feed show blockers. Disabled choices keep readable explanations. Native buttons get a visible focus outline. | [HUD](../src/ui/hud.tsx), [styles](../src/ui/styles.css) |
| Will this erase a game? | Empty slots look available when saving and inactive when loading. Starting over an occupied slot changes the action to a red “Erase and start.” | [New Game](../src/ui/App.tsx), [saves](../src/ui/saves.tsx) |
| Can I follow feedback without flashing? | Reduced motion keeps key warnings visible, makes the fleeing outline steady and quiets HUD popups and level effects. Error toasts and negative traits use light text on red. | [Styles](../src/ui/styles.css) |

## Next changes to test

These are recommendations. Each has a specific situation to try before extending it across the game.

1. **Make the selected object visible on the map.** Select one of two adjacent identical lamps, then pan. The object panel identifies the room but the hover diamond follows the pointer. Keep a small outline under the selected lamp until the panel closes. Check that it remains distinct from the placement ghost and an inspection footprint. See [renderer](../src/render/renderer.ts).
2. **Explain partial removal.** Drag across furniture, a bridge and occupied plywood. A red rectangle shows the requested area. The simulation checks tiles in sequence and can leave some behind without a message when others succeeded. Briefly mark the skipped tiles on release and show the actual refund. A precomputed sum can be wrong as connectivity and storage capacity change. See [input](../src/input.ts) and [demolition](../src/game/sim.ts).
3. **Preserve context during danger.** Compare a Hot Tip and a Close Call at the same time. Both use the score banner. Give the Close Call a static danger edge and a detection symbol that matches the Bat on the map. Keep the current slowdown label and the player’s Follow control visible. Check at 8× with the inspection panel open. See [Night Watch](../src/ui/hud.tsx).
4. **Show why a set is incomplete.** Put all the pieces of a furniture set down with one outside its radius. The Sets panel marks completion but gives no clue which piece to move. Mark owned pieces, then offer a distance preview from the anchor. Verify two sets sharing a piece with the existing membership calculation. See [Sets](../src/ui/panels/BuildPanel.tsx) and [world](../src/game/world.ts).
5. **Keep input focus inside menus.** Open a job board or event while building, then use Escape, Tab and Space. Game shortcuts and native controls share those keys. Give the topmost menu priority, preserve shift switching, and make crew chips and job actions keyboard reachable without nesting buttons. Check focus restoration on exit. See [input](../src/input.ts) and [Job Board](../src/ui/jobs.tsx).
6. **Make small text and motion adjustable.** Check a late run at 1280×720 with a long name, a full roster and several inspections. The whole HUD scales down with the viewport. Test a larger text option with wrapping in the crew tray, job limits and item tags. Review the canvas and ending separately from CSS motion preferences. See [scaling](../src/main.tsx) and [ending](../src/ui/ending.tsx).

## Regression checks

- At level 1, compare $12 and three parts, $25 and four parts, then $25 and five parts. The splice should move from two shortages to one to ready. The rope should stay locked.
- With $12, drag four connected decks out from the hatch. Only two should be teal and placed. Try a detached rectangle, an occupied tile, and a free move at $0.
- Hover the middle and end of a three-tile plywood run in Remove mode. The middle should warn about cutting off home and the end should show $3.
- Fill Fountain Fishing, drag a third Bat onto it, then move an assigned Bat elsewhere. Call someone off and compare a regular routine with Trip the Breakers.
- Select an occupied slot in New Game, then an empty slot. The danger treatment should clear. Inspect this in a temporary browser profile without confirming the overwrite.

The deterministic cost and placement checks live in [scripts/check.ts](../scripts/check.ts). The visual checks above use the live HUD. Balance bots exercise the simulation and cannot verify the styling.
