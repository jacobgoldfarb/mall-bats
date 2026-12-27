# Hide catalogue audit

December 27, 2026 · Normal campaign · [Writing rules](VOICE.md) · [Mechanics and checks](MECHANICS.md)

## What changed

I reviewed the names, descriptions and flavor lines of all 41 build definitions. I checked the ten Hide items in the running catalogue, including the room-specific price, the inspection notice and a partly used sign. The edits focus on Hide.

| Item | Old cash | New cash | Decision |
| --- | ---: | ---: | --- |
| Egg-Crate Foam | $16 | $35 | Keep an affordable way to quiet an early bedroom. |
| Box Fan | $22 | $60 | The hum and power draw still matter in a small home. |
| Taxidermy Raccoon | $25–90 | $60–225 | Name the object. Let Dale supply the punchline. The placement tooltip quotes the actual price. |
| Asbestos Warning Sign | $40 | $240 | Two visits. The selected sign shows its remaining uses and actual resale value. |
| Wet Floor Sign | $15 | $40 | Show the three-day duration. Leave the exception for a wet floor to the janitor. |
| Periscope | $250 | $500 | Uses the standard haul after the ten-minute correction window. It stays exposed during ordinary inspections. |
| Beeping Tamagotchi | $30 | $50 | Keep the nighttime limit and single use visible. The Feed button shows its current blocker. |
| Radio Scanner | $750 | $1,100 | Keep both benefits visible. One is hard to infer from radio chatter alone. |
| Leaky Bucket | $45 | $125 | Show the complaint risk and loss on closure before purchase. The movers take it even on a scheduled closure. |
| Acoustic Panels | $850 | $850 | Keep the existing Parts commitment and coverage. |

Parts costs and unlock levels are unchanged. The catalogue now fits tall Hide sprites inside their icons. The previous crop hid the top of the fan, periscope and warning sign.

## Rules and saves

- The raccoon still uses the saved id `raccoon`. Catalogue, visit notice and hover warning follow the definition. A successful distraction raises that room’s price to $100, then $150 and finally $225. Monday’s review resets it. Pet Palace stays at $60.
- `canPlace` and `forecastInspection` use the same sign coverage test. New signs cannot be posted or moved into range once a qualifying inspector sets out. Previously installed signs remain valid after a reload. The first use takes a new sign’s refund from $144 to $72. An old $40 sign with one use left returns $12.
- `closeStore` removes only the bucket over that tenant. It refunds an interrupted haul. Other stores keep their buckets.
- Focused checks include `decoys` and `stores` in `scripts/check.ts`, `warningSigns` in `scripts/check-inspections.ts` and `hidePrices` in `scripts/check-home.ts`.

## Two open balance findings

**Prepared signs remain powerful.** The standard bot buys foam and raccoons. A second run on each seed bought a sign in the last hour before dispatch whenever a forecast showed exposed gear and a legal placement would protect it. It kept existing signs. The bot knew the forecast and checked every available tile in range.

| Normal seeds 1–6 | Standard plan | Prepared signs |
| --- | ---: | ---: |
| Auction wins | 6/6 | 6/6 |
| Visits recorded as finding nothing | 29/137 (21%) | 121/138 (88%) |
| Successful raccoon diversions, counted separately | 11 | 9 |
| Median sign spending | $0 | $2,520 |
| Median cash left after auction | $14,246 | $28,070 |

The inspection count uses `inspectionsFoundNothing`, which includes signs and counts raccoons separately. Jobs, encounters and income diverge across runs. The cash gap cannot be attributed solely to signs. A useful next test would remove the electrician from the sign’s coverage while keeping prices fixed. That would leave a reason to manage the power bill even with a well-protected home.

**The raccoon price follows the purchase tile.** In `?try=kingdom`, set the room under (12, 16) to three successful distractions. The quote is $225. Buy at (10, 16) for $60 and immediately move to (12, 16). The total stays $60. The ordinary correction rule allows this. Changing it would introduce a separate rule for moves across rooms.

## Other catalogue findings

These are outside Hide and remain unchanged.

- **The Hot Dog** gives away the bedtime salute. The crew already performs it in `crew.ts`. Cut the second sentence from the item description.
- **Space Heater** repeats the same cold-weather detail in the description and flavor line. Give the flavor line one physical detail about the heater.
- **The Throne** suggests that every Bat always works better. The broader skill bonus depends on high Mood in `moodStatBonus`. Its Heat benefit is separate.
- **Hot Tub** mentions jet noise but omits a standing smell risk. A powered tub emits smell even when nobody is using it in `updateSmell`. That can matter before a $3,000 purchase.
