# A better home above Northgate

The first room should make a difference by breakfast. A player who improves it again should be able to see both the benefit upstairs and any trouble brewing downstairs. A quiet home is a valid outcome. The guide never schedules a complaint or an inspection.

## First room and first night

The free board at (9, 4) stays under the sleeping Bat. The six suggested boards start at (10, 4) and end at (12, 3), beside that board and clear of the hatch. They cost $36 before the reward. The player can build elsewhere.

**TO-DO** shows one task at a time. The plywood counter tracks boards laid. The opening has six steps. Lay plywood, set up a bed, choose a night job, earn night pay, install a splice and power a Desk Lamp. The original four rewards and Day 4 fallback remain. After breakfast the day shift is optional. Rest is a valid choice.

Later suggestions keep the **TO-DO** heading and pointing hand. Skip dismisses that suggestion. Settings can hide hints and disable the two first-time pauses. The game remembers completed and skipped suggestions per save. Established saves skip past unlocks. Returning to a saved warning keeps the game paused.

| First encounter | What the player can do |
| --- | --- |
| A guard is close to spotting a Bat | Inspect the guard, Bat and detection meter. Use Call home on the existing warning or resume the clock. A chase is too late for recall. |
| A guard catches up | Find the guard and location in History, the return time in Bats and the next catch risk on the night board. |
| An inspection is scheduled | Follow the visit notice or the text’s Locate button. Check the actual search area, evidence and value at risk. When an exposed item can reach safety in time, select it and use Move. The player picks the destination. |
| Breakfast or a shortage | Open the stash. Check the next meal, portions on hand, automatic purchases at $3 each and any missing portions. Stock up costs $2 per portion. Last meal shows unexpected charges and hunger losses. |
| A hot meal | Open Mood to see the contribution from the meal alongside beds, furnishings and fatigue. |
| A store complains | Pick the store on the Mall floor, follow the source upstairs and compare both floors. A store can still be upset after a signal has faded. |
| A visitor or Hot Tip | Open the phone. Ladder and Hot tip are inside the phone. The newest unread text opens first. Reading a page leaves other unread pages alone. |

The handset repeats its movement and sound after 30 and 90 seconds of active play with unread messages. Reading, menus and background time stop the timer. Danger and gestures defer reminders. Expired offers stay in the inbox without prompting a response. The reminders respect motion and sound settings and use no system notifications.

## Two floors, two readings

Noise and Smell tint the entire map, including furniture. The key follows the floor and stays on the phone map when View closes. Plain clears the overlay.

- **Ceiling** shows current activity. Quiet is blue. Clear air is green. Strength is measured against a fixed scale of 4 Noise or 120 Smell. The key names the peak room when available.
- **Mall** shows tolerance. Each occupied room uses the tenant’s cover and sensitivity from the complaint calculation. Noise cover varies with mall conditions. The fraction that gets through, multiplied by sensitivity, gives the impact. Below one third is Tolerant, below two thirds is Moderate and the rest is Sensitive. Grey marks areas without an affected tenant.

## One opportunity per level

A suggestion waits for a relevant opportunity and yields to danger. Skipped levels never create a queue. The guide spends nothing, chooses no placement and assigns no one.

| Level | Opportunity |
| --- | --- |
| 1 | Furnish the first room and earn night pay. |
| 2 | Serve a hot meal when a Hot Plate is affordable and can get power. |
| 3 | Follow a live Hot Tip through Phone and Jobs. |
| 4 | Set up a Workbench and make goods with spare Parts and storage. |
| 5 | Set up a TV or inspect Noise from powered equipment. |
| 6 | Lease and staff the kiosk with goods to sell. |
| 7 | Use a PC to sell goods on eBay. |
| 8 | Plan a blackout and pair it with a raid when crew and timing allow. |
| 9 | Open a pop-up in an affordable vacancy. |
| 10 | Review the bid before the auction. |

## Tuning and checks

New crews start at 40 Mood. Existing crews retain their value. A session at Coles gives skill practice and refreshes one shared six-hour reading memory worth 3 toward the crew’s Mood target. The Hot Plate unlocks at level 2 for $85 and 5 Parts. The hourly recovery rate stays at 10% of the gap.

Two controlled comparisons in [check-home.ts](../scripts/check-home.ts) use a single resting starter. Results in play vary with the crew and layout.

| First breakfast | Mood |
| --- | ---: |
| Bare boards | 31.8 |
| Sleeping bag | 50.3 |
| Bag and powered bedside lamp | 53.0 |

| Same meal test through noon | Peak West 49 Complaints |
| --- | ---: |
| Cold meal | 0.01 |
| Hot Plate over the corridor | 8.9 |
| Hot Plate over West 49 | 27.6 |

The two hot meals produced the same Mood. Only the last placement crossed 15 Complaints and made the source traceable. Neither caused an inspection by noon. Test visits separately with [check-lessons.ts](../scripts/check-lessons.ts) and [check-inspections.ts](../scripts/check-inspections.ts). See the [mechanics index](MECHANICS.md) and [phone checks](MOBILE_PLAN.md#in-game-checks).

## First-play study

Give five fresh players ten minutes to make a home above the mall without coaching. Use matched saves for encounters they miss. Repeat with hints hidden. Aim for four of five to do each of these unaided on the second encounter.

- Predict whether the next meal needs food, cash or more of both.
- Recall a Bat before a chase and find an escorted Bat’s return time.
- Find a waiting visitor through unread mail.
- Choose a lasting home improvement and describe what Coles offers.
- Compare store tolerance with a current signal, find its source and return to Plain.
- Trace a complaint, locate a search and explain what the inspector found.

Record where they hesitate, voluntary home purchases, first payday, breakfast Mood, escorts, complaints, time paused and reminders ignored. Repeat the opening without a placement hint if everyone builds the same room.
