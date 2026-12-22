# Mall Bats gameplay audit

December 22, 2026 · Local working tree based on `76cbff5` · Normal difficulty

**Make it easier to trust a standing order, then give players a reason to interrupt it.** The best decisions connect the two floors. A rope shortens a dangerous trip but leaves evidence. The store powering a bedroom can close. Gary can become an ally. Keep those tradeoffs. Cut the work of remembering which jobs expired, what a warning meant, and whether a Bat actually did anything.

## First changes to ship

### 1. Let a Bat take a one-off job without losing their routine

Hot Tips disappear from the board when depleted or expired, but the Bat keeps the generic `score` assignment. They can sit idle on ordinary nights and automatically pursue a future high-risk tip the player never chose. Black Friday work can similarly replace a regular day job before and after the event. A standing breaker assignment can trip the power again after it comes back.

Keep one regular job per shift. Treat a Hot Tip, Black Friday, the Charm heist and a breaker trip as one-off orders. Show the regular job underneath. Restore it for the next shift of that type, with no new backup slot to manage. A player who deliberately cancels a job should stay off it. Reserve at most the remaining number of attempts for a limited job.

**Test** — Give a fountain worker a Hot Tip, save and reload, then let it expire. They should fish the following night and ignore the next tip unless asked.

See [job assignment and filtering](../src/ui/jobs.tsx), [tip expiry](../src/game/events.ts) and [job planning and work cycles](../src/game/crew.ts).

### 2. Make the first night easy to see

The game starts at 9:35 PM during closing. Opening the board immediately showed Day shift and a picked-clean Sample Hunter. Night starts at 10:30 PM. Once Jace went downstairs, the camera stayed on the empty plywood. The existing Find button helps if you know to look for it.

Open the upcoming shift during closing and morning. On the first descent, offer a prominent **Follow Jace** action using Find. Show the destination and first payout on the mall floor. Keep the camera under player control after that.

In 50 opening simulations, the first Fountain Fishing payment arrived between 12:53 and 1:02 AM, roughly 40 seconds from game start at 1× excluding menus. All 50 completed the “bring home” objective while still downstairs. In a separate seed 1 run, a Bat who rested all night and collected free samples by day also completed it.

Use a specific first-night success condition such as **Earn your first dollar after closing**. Keep immediate cash payouts. Teach physical delivery when someone first carries food, goods or parts. Update tutorial progress immediately when building while paused. Currently the counter can change while the next step waits for the simulation clock.

See [objectives](../src/game/objectives.ts), [cash and deposits](../src/game/crew.ts), [simulation clock](../src/game/sim.ts) and [board entry](../src/ui/panels/CrewPanel.tsx).

### 3. Stop sending Bats out for things they cannot keep

In the sample run above, Jace brought home 36 food and discarded 28. The initial food cap is 12. The card describes supply at the job site, so a player can read it correctly and still waste most of a shift.

For single-output collection, send the Bat home when carried stock fills the space available, counting other Bats' incoming hauls. Resume when space opens. For mixed jobs, continue while another output is useful. Show **8 fit at home** beside the available supply. Do not ask players to set quotas.

On the board, distinguish **working**, **waiting** and **off this shift**. After calling a Bat home I could assign a new job that showed no blocker, while the simulation still planned Rest. Keep advance scheduling and label when it takes effect. Use the same status calculation for the board and crew card.

See [capacity](../src/game/world.ts), [job availability and deposits](../src/game/crew.ts) and [board cards](../src/ui/jobs.tsx).

## Give the player better decisions

### 4. Put the consequence beside the choice

| Decision | Hidden complication | Smallest useful change |
| --- | --- | --- |
| Send someone to Charm | A rope satisfies the job check. Moving inside with live sensors triggers immediate detection. | Show sensor state and remaining blackout time on the heist card. Offer to wait for the blackout. |
| Put a heater beside a fridge | Large loads get power first. The placement ghost looks powered even when the new layout loses service. | Preview the affected appliance and store bill before placement. |
| Compare sellers | The December pop-up gets three attempts per cycle. Its estimate uses two, different prices and odds, and omits comfort. | Share the payout calculation. Show the expected cash per lot and the stock needed. |
| Pick a specialist | Sample Hunter displays Charm and Dumpster Dive displays Handy. Both train that skill, but neither directly scales its haul with it. | Label training separately from bonuses. Show dots as a hiring cue only where skill changes the outcome. |
| Respond to danger | The expanded crew card can say Noticed at 5 Heat, while the badge starts at 25. The HUD says Cooling Off whenever Suspicion is at least 2 without a spotting, even as theft raises it. | Keep personal Heat and mall Suspicion distinct. Use the actual threshold and show the largest recent cause with its amount. |

The existing inspection forecast is a good model. It tells you what you stand to lose while there is still time to act. Reuse that pattern in [the HUD](../src/ui/hud.tsx) and [job previews](../src/game/jobs.ts). Compare [work cycles](../src/game/crew.ts), [detection](../src/game/npc.ts) and [power allocation](../src/game/world.ts).

### 5. Make a clean escape count

The streak checks for a non-Rest assignment when night starts. I reproduced a clean night by assigning Tonight’s Score with no active tip. The Bat stayed home and earned nothing. An assignment made after night starts can miss credit. Count a completed mall-floor night action followed by a safe return, including non-cash jobs. Credit the night of the action even if the climb finishes after 6 AM.

Give the player one timely choice on a risky trip. When a Bat carrying valuables is waiting for a guard, briefly offer **Follow**, **Call home**, or **Knock** if someone is upstairs. Reuse current controls and allow the Bat to handle it alone. At 8×, a game hour takes 1.5 seconds. Test a short, optional slowdown for the first close call. Avoid another mandatory popup.

See [night accounting](../src/game/sim.ts), [movement](../src/game/crew.ts) and [Knock](../src/game/npc.ts).

### 6. Give a winning crew a reason to play December

The largest balance finding was how early it paid to stop playing the signature night loop.

| Normal strategy, seeds 1–6 | Wins | Outcome |
| --- | ---: | --- |
| Existing balance bot, hourly job review | 6/6 | 40–46% above the bid |
| Same bot, job review only at 9 AM and 10 PM | 6/6 | 59–94% above the bid |
| Stable roles, continue night work | 0/6 | All evicted Dec 15–29 with more cash than the current bid |
| Same roles, switch nights to Rest once ahead by over $2,000 | 6/6 | Stopped Nov 27–29, finished 68–78% above the bid |

The last pair isolates a useful design question. Lying low is a smart move. But a crew that has secured the bid can spend about **19–20 minutes at maximum speed** waiting through the remaining calendar, with day jobs and inspections still running. A higher bid alone would also punish struggling crews.

**Prototype first** — Use existing wishes and the ending. Let surplus cash buy the crew the home they wanted. Show unfulfilled wishes at the auction meter once ahead, preview how much of the lead a purchase uses, and show the finished hideout and residents in the ending. A last risky trip for Big Lou’s hot tub becomes a personal choice. Preserve a straightforward auction win for players who play it safe.

For crews content to coast, test advancing to the next actionable event with stops for inspections, decisions and danger. Keep simulating costs and risks. For crews behind, show the required daily net savings at the current bid against the last seven days of actual net change. Gross income currently hides rent, food and construction.

## Evidence and limits

I checked the opening and Job Board in local Chrome at 1366 × 768, used the development hooks for placement and time, ran the deterministic checks, and ran 24 headless campaigns plus opening probes. The opening probes used seeds 1–50, a sleeping bag, plywood near the hatch and Fountain Fishing assigned before night. The separate sample run used seed 1 and no night assignment.

The campaign variants used temporary copies of [the balance bot](../scripts/bot.ts). Building, food, recruitment, events and inspection responses stayed automated hourly or as triggered. The bot assigns jobs directly, bypassing UI checks. These runs test incentives, not human win rates. The twice-daily variant still made over 1,000 individual slot changes per run.

The stable roles followed join order. Planned jobs started on Rest until their unlock or station. Later crew rested. The stand-down variant changed only night assignments once the cash buffer was reached.

| Bat | Day | Night |
| --- | --- | --- |
| Founder | Busk | Fountain |
| 2 | Samples | Stockroom, then Arcade |
| 3 | Busk, then Tinker | Pallets |
| 4 | Returns, then Kiosk | Stockroom, then Source |
| 5 | Busk | Stockroom |
| 6 | Pop-Up | Dumpster |
| 7 | Second Tinker | Rest |
| 8 | Rest | Lost & Found |

**Next playtest** — Watch a new player through the first delivery and give a returning player a November save. Can they find their Bat, explain why a job stopped, and tell which action would lower Suspicion? Once ahead, ask what they want to do tonight. That answer is the best test of the December change.
