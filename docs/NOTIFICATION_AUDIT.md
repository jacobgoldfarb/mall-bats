# Mall Bats notification audit

December 27, 2026 · [Writing rules](VOICE.md) · [Mechanics and checks](MECHANICS.md)

## Changes in play

A phone text should sound like someone passing word to the crew. Night shift names the visitor, place and time. Follow-ups stand on their own when read out of order. The first text and the third can now read like this.

> heads up. pest control’s checking above Coles. Sat, Dec 11 at 7:00 AM.

> pest control’s coming back Mon, Dec 13 at 7:00 AM. this time they’re above Dairy Queen.

- [Inspection texts](../src/game/inspections/types.ts) drop the references to schedules, lists and desk logs. A complaint can still identify a leak, noise or a rope. The electrician uses the same power budget as the scanner.
- [Hot Tips and Receiving](../src/game/events.ts) use the sender’s own words. The job board keeps the job name and description. Gary’s pillow and “Quiet night anticipated” stay. The ladder texts are unchanged.
- [Tenant warnings](../src/game/sim.ts) identify the mall manager. The three level warnings about purchases and hiring are gone.
- [History](../src/game/sim.ts) keeps the full eBay listing on the first sale. Later receipts show the item, lot size and proceeds. The sample History had 26 copies of “L@@K!! RARE” in 120 entries.
- The [arrest decision](../src/game/events.ts) still warns that dropping a Bat is permanent. The banner and History say who left.
- The [KB Toys PA](../src/game/layout.ts) keeps the Furbies and drops the sale offer after closing.

## Remaining findings

| Where | Risk | Recommendation |
| --- | --- | --- |
| [Breaker banner](../src/game/crew.ts) and [job board](../src/game/defs.ts) | “Cameras and sensors are off” promises safe passage through Lockdown. [Detection](../src/game/npc.ts) still picks up movement in the concourse and Center Court. | Name the affected sensors in both places. “Cameras and Charm sensors off for 180 min.” Use the actual duration. During Lockdown, keep “Concourse and Center Court sensors live” visible before assignment. |
| [Trainee PA](../src/game/events.ts) | The PA welcomes Kyle even when [staffing](../src/game/npc.ts) puts Officer Reyes on that route. Players may expect a third guard. | Welcome Kyle only when he takes the shift. |
| [Gary stays](../src/game/events.ts) | “Whistles before corners” invites players to wait for a warning. [Gary whistles](../src/game/gary.ts) near the busking spot after hearing the musician. | “Gary slipped his patrol map under the ladder.” Keep the whistle as a discovery. |
| [Bail receipt](../src/game/events.ts) | A clock time alone is ambiguous. Repeat arrests can keep a Bat away for 32 hours. | “Bail posted. Bev will be back Sat, Dec 11 at 8 PM.” Use the actual return date and time. |

## Jokes and repetition

| Where | Editorial call |
| --- | --- |
| [December flicker](../src/game/events.ts) | Gary still smacks the breaker panel after he quits security. “The concourse lights flickered. The guard made a note of it.” |
| [Halloween](../src/game/events.ts) | “The candy counts” repeats the food reading. Keep the amount and Dana walking past the masked Bat. Skip “grabbed 0 food” when the stash is full. |
| [Monday review](../src/game/sim.ts) | “Nice.” adds a narrator to an otherwise plain report. “All stores stayed within their power budgets.” |
| [Madame Zelda](../src/game/hijinx.ts) | The crystal sounds like an inventory item. Keep the refund and lose the prop. “Madame Zelda turned over the Tower and gave you your $20 back.” |

**Keep** the pretzel cart PA, Gary’s twelve-cookie note and the janitor checking under the Wet Floor Sign. Each gives the player a scene they can picture. The janitor’s reaction also answers why the sign stayed put.

## Verification

- I advanced a copy of a December 10 save from 5:42 AM through the 9 AM event. Night shift sent three Pest Control texts for December 11–13. The locations varied from the screenshot. The original repeated ending came from `closeKB` in [events.ts](../src/game/events.ts).
- I tested [`detection`](../src/game/npc.ts) at night with a moving Bat in the concourse, no staff and a blackout. At 79 Suspicion there was no sighting. At 80, a motion sensor spotted the Bat.
- I ran the trainee event at 0 and 45 Suspicion. Both announced Kyle. Only the first spawned him. I also ran the flicker event with Gary replaced and still got his clipboard line.
- The checks include [`radioScanner`](../scripts/check-kingdom.ts) and [`popupBills`](../scripts/check-transitions.ts). I checked the new messages in the [flip phone](../src/ui/panels/LogPanel.tsx). Older messages keep their original wording.
