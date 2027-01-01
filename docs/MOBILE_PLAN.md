# Mall Bats on phones

**Portrait only on phones.** The game uses the phone layout at browser widths up to 600 CSS pixels. A coarse pointer and a short landscape viewport keep phones in the same mode through rotation. Electron keeps the desktop layout. Both boards use the Day and Night switch.

![Ceiling, night jobs and the roster at 390 × 844](mobile-overview.png)

## Layout and interaction

The 48 px status bar and 56 px dock leave this much uninterrupted map space before safe-area insets, objectives and temporary notices.

| Usable viewport | Clear map height | Clear share |
| --- | ---: | ---: |
| 320 × 568 | 464 | 81.7% |
| 360 × 740 | 636 | 85.9% |
| 390 × 844 | 740 | 87.7% |
| 430 × 932 | 828 | 88.8% |

- Ceiling and Mall switch floors. Speed and the clock both open the speed picker. Selecting a speed starts the clock. Menu pauses the game and leads to View, which contains Home, zoom, X-Ray and overlays.
- Drag to pan, pinch to zoom. Area tools take two taps for opposite corners. Further taps move the second corner. Reset clears the area. A furniture preview starts on the tile the player taps.
- The Job Board keeps the roster above the scrolling job list. Tap a Bat to price the jobs or a job to compare Bats. Only the final action changes the schedule.
- Turning a phone sideways suspends play. A draft survives a return to the live tab. Reloading restores committed state only.

## In-game checks

Run `npm run check` for [checkPhone](../scripts/check-phone.ts). Use `npm run dev` and a separate browser profile with free slots for the following paths. On a phone, open Menu to reach the DEV button in a development build.

- At 320 × 568, 360 × 740, 390 × 844 and 430 × 932, start a run and follow the guide. Check that the Bat sleeps on one fully visible board beside the clear ladder and the only counter on the TO-DO card reads 0/6. With Plywood selected, check that Build is disabled. Tap a corner for $6, then the opposite corner for $36. After building, tap Cash and check for $10 EARNED. Close the sheet. Select your own bed tile and confirm. Assign Night, return to the map and press Play. Watch the Bat walk to the bag before leaving for work. Leave Day at Rest and finish the opening with a powered bedside lamp.
- At the first close call, find the Bat and guard and use Call home. Repeat at 8× with a placement open. Cancel before acting. At a scheduled visit, follow the notice to the search area. Select exposed equipment and check Move and Sell remain distinct. Cancel the move and resume.
- After breakfast open Cash, the stash and Stock up. Return to Mood after a hot meal. Leave a text unread for 30 and 90 seconds of play, then open Phone and reply to a visitor.
- Open Menu → View → Noise. Close View, switch floors, read both keys and return to Plain. Repeat with Smell and follow a complaint to a powered Hot Plate. Check that the furniture takes the tile colour and the key stays visible.
- With a fresh level 1 save, check both shifts. Day shows Busk at Center Court and Sample Hunter. Night shows Fountain Fishing and Dumpster Dive. Open Levels with all rows folded. Expand level 2, close the menu and reopen it to check the row folds again. Both shifts and Levels preview level 2 jobs only. Check that tapping a preview cannot assign it. In Build, locked items remain in the scrollable list with the required level. Check that a locked item cannot start a placement.
- Switch Ceiling and Mall from the top bar. Check that the one, two and three play arrows select 1×, 3× and 8× from Speed and the clock. The dock should mirror the selected arrows and show Auto during a run to the next event. In Menu → View, check zoom, Home and X-Ray. The tutorial hand should stay out of these panels.
- After the first payout, switch back to Ceiling. Choose spots for the Power Splice and Desk Lamp. Check that the foreclosure story appears after the lamp has power.
- In `?try=kingdom`, select Heather for Charm and Josh for Electrical. Cancel his order to restore Token Shake. Fold the roster and switch shifts. On desktop check Tab and the shift buttons.
- In `?try=kingdom`, let ten game minutes pass. Move the splice from (10, 14) toward (10, 3). Check the preview lists six affected objects including two Desk Lamps. Cancel and verify power and cash are unchanged. Aim at (10, 18) and check that the warning clears.
- Pan, pinch and rotate while aiming. Check that the preview stays on its tile. Cancel a lamp sale, then confirm it. Background the game with a new preview pending. The live tab retains the preview. Reloading restores the sale and drops the draft.
- In `?try=dale`, locate the inspection from the alert. In `?try=scanner`, open Suspicion and check Security, Tenants, Maintenance and Exit. The auction screenshots use a staged winning balance and the game's auction resolution.

Use an isolated save slot. Emulation covers layout and input. Check safe areas, the software keyboard and backgrounding on physical devices when available.

## Entry points and checks

| Path | Functions to reuse | Focused check |
| --- | --- | --- |
| [Shell](../src/ui/App.tsx) and [clock](../src/main.tsx) | startGame, applyUiScale, isRunning, updateFollow | Check 9:35 PM, rotation, pause, interrupted 32× and manual speed override. |
| [Input](../src/input/attachInput.ts), [touch](../src/input/mobileInput.ts) and [map](../src/render/renderer.ts) | attachInput, mobileInput, pickCrew, screenToTile, zoomAt, frameHome | [checkPan](../scripts/check-rendering.ts), pinch after aiming, focus return. |
| [Guide](../src/ui/opening.ts) and [placement](../src/render/placement.ts) | openingPrompt, guideShift, deckTap, suggestDeck, previewPlacement, previewDrag | [guide](../scripts/check.ts) and the first night touch path. |
| [Build](../src/ui/panels/BuildPanel.tsx), [quotes](../src/ui/placement/phoneQuote.ts) and [commands](../src/game/commands.ts) | phoneQuote, previewPower, execute, executeDrag | [check-home](../scripts/check-home.ts), actual cost and removed tiles after partial success. |
| [Roster](../src/ui/panels/CrewPanel.tsx) and [board](../src/ui/jobs/JobsMenu.tsx) | CrewCard, openJobs, JobsMenu, PhoneJobs, StaffCard, shiftJobs, staffing, jobEstimate | [check-gary](../scripts/check-gary.ts), scheduling, paired jobs, reserved and away workers. |
| [Notices](../src/ui/hud/Notices.tsx) and [search](../src/ui/visit.tsx) | MallNotices, NightWatch, locateVisit, forecastInspection | [check-inspections](../scripts/check-inspections.ts), forecast against reveal. |
| [Phone](../src/ui/panels/LogPanel.tsx) and [scanner](../src/ui/panels/Scanner.tsx) | FlipPhone, RadioScanner | [check-kingdom](../scripts/check-kingdom.ts), powered and unpowered scanner. |
| [Recovery](../src/platform/saves.ts) and [ending](../src/ui/ending.tsx) | saveGame, writeSlot, Ending, Results | [check-saves](../scripts/check-saves.ts), [check-transitions](../scripts/check-transitions.ts), cold restart at a pending choice. |
