# Mall Bats · Mechanics audit

January 1, 2027 · Campaign 2 · [Mechanics index](MECHANICS.md) · [Evidence and replay notes](#evidence-and-replay-notes)

**The best reason to rob the mall is to give somebody upstairs a better life.** Mall Bats is strongest when the same improvement makes home more comfortable and harder to hide. A Workbench turns dock scrap into goods for the kiosk. The clerk beneath it can hear the work. Lose the store and you can lose the power running the bench.

The auction gives all of this a deadline. Its weakness is that a successful crew can finish the financial game weeks before the calendar does. The game already has a better finale within reach. In two December saves, buying Santa a Hot Tub and retiring nearly erased a comfortable win. Those crews also faced eight or nine more inspections than their counterparts who retired without the tub. I would build the last act around **what the crew is willing to risk keeping**.

## What to change first

| Order | Decision | Design call | Check for success |
| --- | --- | --- | --- |
| 1 | Risk the whole run on Charm | Warn when a successful job could evict the crew at dawn. Keep the police search uncertain. | A player can identify the eviction risk before assigning either role. |
| 2 | Choose what to hide from Dale | Give the most consequential evidence priority in the first inspection. Show what stays exposed during a move. | A player can predict which of two moves will improve the report. |
| 3 | Spend a winning lead | Give one unfinished wish a moment when the crew first gets ahead. Make the ending remember what survived. | Players with a lead voluntarily take one more risk or deliberately settle for less. |
| 4 | Spend time after the plan is settled | Let a crew that has called it quits pass on optional work without repeatedly stopping the clock. | The number of interruptions that produce no action falls, with no missed threats. |
| 5 | Sign a lease or hire another Bat | Test the value of stock and special recruits before adjusting prices or pay. | Players can name a situation where they would reverse their last choice. |

I used Jesse Schell’s *The Art of Game Design*, second edition, as a set of questions. Which decisions make me feel like I live in a ceiling (Essential Experience, p. 22)? When would I reverse a choice (Meaningful Choices, p. 211)? What makes a dangerous job worth doing (Triangularity, p. 212)? What do I still want money for (Economy, p. 236)? Where does the story peak for the player (Interest Curve, p. 287)?

## The first night earns the premise

The sleeping Bat on a single board gives the player a good reason to build before they know anything about the economy. In desktop play I laid six boards, bought a bag, sent Jace fishing and came home to put a light beside the bed. The foreclosure notice arrived with **$114 in cash against a $49,500 bid**. The absurd distance between those numbers works because the player has just made an uninhabitable space into a bedroom.

The first Job Board offers two credible survival activities, but only Fountain Fishing can pay the night cash goal at level 1. Dumpster Dive can bring back food and Parts. A player who chooses food has done something sensible and can still spend a whole night waiting for progress.

| Guided Fountain Fishing, 30 seeds each | Paid by 6 AM | First pay, median among paid nights | Fountain cash by dawn |
| --- | ---: | ---: | ---: |
| Normal | 30/30 | 195.5 game minutes from start | $12–62 |
| Hard | 29/30 | 197 game minutes from start | $0–62 |

**Keep the first pay and the lamp.** I would leave the payout alone. On Normal, 19 nights brought in at least $58 and 11 brought in $29 or less. That makes the next morning different without usually blocking the opening. The more important test is whether someone who took food, recalled Jace or got escorted can find another way to spend the day. The Day 4 news fallback protects the story, but it cannot give that first morning back.

Try Hard seed 26 and a voluntary Dumpster Dive. Before adding a prompt, watch whether the player can distinguish an active routine, a missed shift and a job that pays in supplies. If they cannot, keep the existing cash objective visible when comparing the two jobs and point to the relevant yield. Leave both choices open.

[Opening goals](../src/game/objectives.ts) · [Job definitions](../src/game/defs.ts) · [Morning and escort lessons](../src/ui/lessons.ts) · [First-play study](ONBOARDING_PLAN.md#first-play-study)

## The first inspection can teach the wrong lesson

I forked the December 2 kingdom trial 25 game minutes after it opened. Over Coles, Dale could see the Workbench, a Power Splice and the PC. The map marks exposed items. The visit strip names the first item, and the first-visit guide looks for the first exposed item that can reach safety in time. The report weights what Dale actually sees.

| Action before Dale sets out | Cash spent | Result at 8:52 AM | Suspicion from Dale |
| --- | ---: | --- | ---: |
| Leave the room alone | $0 | Workbench and PC | +4 |
| Move the Workbench to (10, 18) | $30 | PC | +4 |
| Move the PC to (10, 18) | $95 | Power Splice | +2 |
| Move the PC and the Workbench | $125 | Power Splice | +2 |
| Place a raccoon at (14, 15) | $60 | Raccoon taken | 0 |
| Post a sign at (12, 14) | $240 | One use left | 0 |

The $30 move succeeds. The player loses time, money and a worker, then sees the same penalty. This is a problem with the order in which the game directs attention. The bench caused the complaint. The PC is stronger evidence. That distinction is worth learning.

**Keep the difference between cause and evidence.** When previewing a move, leave the remaining threats lit and dim only the evidence the move would clear. For the guide, prefer an affordable, timely move that improves the likely report. If none does, point to the area and let the player choose. Use the same search and evidence rules after simulated delivery. A crate can change the beam, and a Bat can still be seen.

**Keep cheap, situational defenses.** A $60 raccoon beating a $95 haul here is good. A $240 sign covering two visits from three kinds of inspector warrants scrutiny. The [earlier sign experiment](BACKLOG.md#balance-questions-to-playtest) recorded 29/137 empty reports under ordinary play and 121/138 with prepared signs. That statistic counts signs as empty searches. Raccoon diversions have their own counter. Neither a sign nor a raccoon earns the cooling from a genuinely clear search, and a utility complaint can already have strained the lease.

Before changing signs, compare preparing one, rigging the meter and accepting a lost splice over two Monday reviews. A replacement splice costs $25 and 5 Parts. Count time without power, lease strain, Suspicion and displaced labor. If a sign consistently wins even on a lightly loaded line, try letting electricians follow the wiring past it. Keep the same prices for that test.

[Visit strip](../src/ui/visit.tsx) · [searchLesson](../src/ui/lessons.ts) · [forecastInspection](../src/game/inspections/evidence.ts) · [finding and revealInspection](../src/game/inspections/resolution.ts) · [Coles fixture](../scripts/check-kingdom.ts)

## A great heist needs an honest price

The Charm Job is the strongest night assignment. Two named Bats, a rope, a timed outage and a police search all depend on one plan. Turning off the cameras also cuts power to the home the player has spent weeks building. The ordinary routine returns tomorrow. This is a useful model for future jobs.

In the desktop trial, I assigned Jace to Electrical and Brandon to Charm. The board showed a 180-minute blackout, +6 Suspicion, affected appliances, a police sweep and $2,340–2,860 plus 10 goods. In the matching simulation Jace cut power at 3:06 AM, Brandon took $2,589 at 5:01 and the store reported the break-in at 6. No Bat was spotted. By 9 AM the crew had **46.3 Suspicion**, against **25.6** with the same ordinary shifts. The police were still to come.

The board conveys the sweep. The more urgent danger is that the report can end the run before the police arrive. In a controlled Normal dawn with no mitigation or sightings, a successful break-in at **94 pre-dawn Suspicion** left 99.3 after cooling and the report. At **95**, the crew was evicted. The boundary moves with the night’s events and protections.

**Warn about possible eviction on the paired decision.** Reuse the dawn calculation, including difficulty, cooling and the protection actually available when the report lands. Separate a possible outcome from an unavoidable one. Keep future patrols and the police footprint uncertain. Apply the same test to irreversible event choices that can end a run.

For the player who is behind on December 29, this is exactly the kind of gamble the game needs. Check how often that player has a credible offer. The tip can recur, but depends on level, store, case and the draw. If players have the crew, rope and time but never get to make the choice, test letting them retain one unclaimed lead until the next night. Preserve the option to decline.

[Paired roles](../src/ui/jobs/jobOffer.ts) · [Blackout estimate](../src/game/jobs.ts) · [doCycle](../src/game/crew.ts) · [newDay and heistAftermath](../src/game/sim.ts) · [Hot Tips](../src/game/events.ts)

## Where the auction stops asking questions

I ran four Normal campaigns, then branched each at the first December morning with cash more than $2,000 above the current bid. The table shows **cash above the developer’s final bid at noon, before purchase**. A tie loses. The crew keeps one dollar less than the amount shown.

| Seed | Fork | Lead at fork | Keep both shifts | Rest at night | Rest both shifts | Inspections after retiring |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 17 | Dec 14 | $2,332 | $21,833 | $8,757 | $3,744 | 8 |
| 23 | Dec 13 | $2,572 | $20,130 | $8,721 | $3,366 | 9 |
| 42 | Dec 12 | $2,752 | $25,140 | $8,864 | $3,758 | 10 |
| 81 | Dec 16 | $2,418 | $16,613 | $6,911 | $3,621 | 9 |

**All 12 outcomes were wins.** The biggest difference was how much cash would carry into ownership. This is a reward for a good opening and a productive November. It is also 15–19 days in which doing no more jobs was a winning plan. Meals, rent, passive sales, inspections, purchases and event choices continued.

The developer’s bid fell to $34,700 in every row. On Normal, ordinary deterioration removes about $105 from the underlying bid per dawn and each closure removes another $1,350 before rounding, above the health floor. In these runs the five closures and normal decay did more for the crew than the developer’s Suspicion premium did against them. The baseline crews never triggered that premium.

There is a tension worth keeping here. Closing a store can bring the purchase within reach but cost a source of power, a job, customer traffic and future rent. A $125 Leaky Bucket plus 10 Parts can start that process. Test a struggling crew that sacrifices a store it actually uses. Give the closing clerk, the dead splice and the changed bid a chance to tell the same story. **I would leave the auction price alone** until a less efficient player has tried this comeback.

### The best late-game experiment is already in the catalogue

I placed Santa’s $3,000 Hot Tub within reach of power at (27, 2) and immediately rested both shifts. Only two crews had the 85 Parts required at the fork.

| Seed | Rest without tub | Rest with tub | Inspections without → with |
| --- | ---: | ---: | ---: |
| 17 | +$3,744 | +$730 | 8 → 17 |
| 23 | +$3,366 | +$459 | 9 → 17 |

Both purchases temporarily surrendered the lead, which also made 32× unavailable until the crew got back ahead. The other crews had 32 and 21 Parts. Suddenly a run to the dock has a purpose again. The extra visits are observed outcomes from two branches. The tub draws 80W and smells while idle, and random events diverge as play changes. These counts do not isolate a single cause.

**Prototype one change at a time.**

1. At the first December lead, bring one already-known unfinished wish into the ordinary home scene. Let that Bat linger by the intended spot or bring it up during downtime. Use the existing wish picker, price, Parts and lead warning. No new currency or mandatory wishlist. Compare with the current auction panel alone.
2. Keep the memory of a gift. Check that the physical object still exists for a scene that uses it. In a level 10 fixture I bought the tub, demolished it for $1,800, then won. Santa still watched the fireworks from inside it. Test sale, police seizure and temporary loss of power separately. Avoid taking away a Bat’s earned gratitude for an involuntary loss.
3. Test an optional quieter finish for crews that have set both shifts to Rest. Let new job tips accumulate without stopping 32×. Preserve stops for danger, inspections, consequential decisions, losing the lead and auction day. Compare how often the player resumes immediately. A player who is still fishing for Charm should retain the ordinary stops.

The existing auction graph, wishes, fast-forward and ending callbacks are good foundations. Ask which Bat the player remembers making a sacrifice for.

[Bid](../src/game/ops.ts) · [Dawn, bills and sabotage](../src/game/sim.ts) · [Store closures](../src/game/events.ts) · [Auction panel](../src/ui/auction.tsx) · [Clock stops](../src/main.tsx) · [Wishes and refunds](../src/game/rules/construction.ts) · [Ending and ownership](../src/game/ending.ts)

## The middle game rewards a good manager

November steadily adds new decisions for this playstyle. The four crews reached level 4 on October 24–25, had their first completed inspection by the November 10–16 morning reports, filled the sixth bunk on November 18 and reached level 8 around Black Friday. They became eligible for Charm on December 2–6. Level 10 arrived on December 11–14, within a day of the first morning lead in every case. The end of the unlocks and the end of financial pressure land almost together.

Two risks remain untested by those wins. First, [lifetime earnings](../src/game/ops.ts) raise pressure even if every dollar goes back into the home. A builder can face the same scrutiny as a saver with much less cash for a setback. Second, the four baselines recorded 123 sightings and 16 escorts, but only one arrest. From November on, no sample had Mood below 30. This planner tells us little about recovery.

**Test recovery before increasing pressure.** Branch a November save at 60 Suspicion after a costly arrest. Compare three days of home work, complete rest and business as usual with the same pantry. Track the first day the crew can afford food, field a rested night worker and get below 40 Suspicion together. Repeat in a two-Bat household. If the only viable response is waiting, improve the value of quiet work before adjusting penalties.

### Gary deserves a real comparison

The game introduces Gary as the person to fear, then asks who should eat the last fries. Eventually he can be a seventh Bat with master keys and shorter night cycles, or stay downstairs and look the other way. Keep that choice. It changes the meaning of every earlier encounter with him.

I changed only the answer to Gary’s offer in the standard plan. The insider runs left the weekly inspection cancellation unused. Figures cover the whole campaign, including the shared time before the decision.

| Seed | Lead if Gary joins | Lead if he stays | Sightings, joins → stays | Inspections, joins → stays |
| --- | ---: | ---: | ---: | ---: |
| 17 | $21,833 | $37,400 | 36 → 12 | 27 → 13 |
| 23 | $20,130 | $30,556 | 33 → 23 | 20 → 15 |
| 42 | $25,140 | $28,862 | 24 → 15 | 25 → 16 |
| 81 | $16,613 | $15,720 | 30 → 27 | 25 → 24 |

The insider can protect the crew twice. Gary spots them more slowly and positive Suspicion gains shrink. Lower Suspicion also lets the planner send more Bats downstairs. Meanwhile the standard home already has three Rope Drops, reducing the appeal of master keys. That layout could favor the insider. Repeat with a compact home, few ropes and a short roster. If recruiting still loses in the very situation that favors keys, improve the routes those keys enable before changing Gary’s stats.

[Gary’s offer](../src/game/events.ts) · [Detection and Knock](../src/game/npc.ts) · [Route access](../src/game/world.ts) · [Suspicion](../src/game/ops.ts) · [Autopilot](../src/dev/autopilot.ts)

### The pop-up competes for stock before it competes for staff

A December seller can attempt three sales per cycle. A full sale takes five goods. One successful cycle can consume 15 goods. A Tinker cycle makes five from ten Parts. Kiosk sales, refunds, automatic eBay sales, staffed listings and hourly walk-ins can all want the same stock. This is an interesting production problem when the player can see what happened to yesterday’s work.

In the standard runs the stash held less than one good in **33–46% of five-minute samples from November onward**. This includes nights and time before the pop-up opened. Empty shelves can mean excellent turnover. Skipping just the pop-up lease changed final leads by **+$1,379, +$11,264, −$2,416 and +$318** in seed order. All four still won. That spread is too wide to justify a rent cut.

Test two sellers competing for the final five goods. Ask the player who got the stock and which shift they would change. Then compare a staffed pop-up against the same team selling online with ample stock and with scarce stock. Count goods sold by channel, unfilled attempts, staffed hours, rent and cash left. If demand is genuinely competing, try a player-set stock reserve for one outlet. If the issue is comprehension, start with yesterday’s sales by outlet in History.

[Sale terms](../src/game/rules/rewards.ts) · [Job estimates](../src/game/jobs.ts) · [Work and sales](../src/game/crew.ts) · [Automatic sales and rent](../src/game/sim.ts)

### Protect the choices that use both floors

| Mechanic | What to preserve | Where to watch a player |
| --- | --- | --- |
| Repeat work | Repeating risky day work raises a particular Bat’s Heat. Raiding the same spot repeatedly can change where guards walk. Swapping workers solves only one problem. | After two raids on the same spot, see if the player changes the destination or only rotates the crew. |
| Recall and Knock | A payout already earned is safe. Staying out risks the next cycle. Keeping somebody upstairs also makes a rescue possible. | Present a close call with and without a Bat at home. Check if a player can act before flight starts at 8×. |
| Building | Crates store stock and break sightlines. A rope shortens a trip and leaves evidence. Power follows the store below. | Ask the player to fit a second workstation above a sensitive tenant. See whether they change the room, the schedule or the route. |
| Recruitment and care | A free recruit changes the next meal, beds and the value of time off. One household Mood makes overworking a specialist everyone’s problem. | Offer a sixth Bat just before dinner. Compare taking them now with waiting overnight. A full roster ends ordinary visitor offers. |
| Ownership | A storefront the player once wanted empty can now earn rent. The auction surplus becomes useful again. | Start from a victory with under $500 left. Can the player make a first leasing decision and keep home safe? |

The standard planner changed **319–353 individual assignments across 152 shift reviews**. I would watch how often people reopen the board to repair routines. The planner does not use Knock or pair the Charm roles. Its success tells us that active rescues and the showcase heist are optional. Check whether those actions make a player feel clever before making them more necessary.

[Heat](../src/game/rules/familiarity.ts) · [Patrol memory](../src/game/security.ts) · [Household Mood](../src/game/needs.ts) · [Recruitment](../src/game/recruit.ts) · [Ownership](../src/game/ending.ts)

## The next playtest

Use the existing five-player first-play study for the opening. Give returning players the scenarios below in alternating order. Ask for a prediction before each decision and a short retelling afterward. Keep the mechanics hidden until the player has answered.

| Save | Question for the player | Record |
| --- | --- | --- |
| Coles, both machines in sight | “What will Dale find if you do that?” | First object, cost, predicted consequence and actual report |
| Charm, close to eviction | “What could go wrong before breakfast?” | Whether the player anticipates eviction separately from the police sweep |
| December, $2,500 ahead with Santa | “What do you still want to do?” | Voluntary spending, jobs taken, last meaningful choice and stops dismissed without action |
| December, $2,500 behind | “How could you still buy Northgate?” | Viable plans identified, including a sale, sabotage or a heist, and whether a plan can actually start |

Have each person mark the most tense moment and the moment they felt finished on a blank timeline. If those fall a week apart, ask what they were doing in between. A player happily furnishing a home and a player repeatedly restarting fast-forward can post the same winning score. The design response should differ.

## Evidence and replay notes

This is an expert audit with desktop play at 1360 × 820, simulation experiments and rule inspection. It contains no human cohort, physical-device testing or production telemetry. The dates and amounts describe these runs. They cannot estimate a human win rate. The [balance planner](../src/dev/autopilot.ts) has a fixed layout, buys food, reviews every shift, usually accepts recruits and manages risk more consistently than a new player is likely to.

- **Version.** Working tree based on `03bcf99`, including the in-progress opening and bed-routing changes. I isolated the campaign simulation while other edits were underway. Its `crew.ts` Git blob started with `fcdc941`. Even a routing change can move later random draws. Compare policies on the same revision.
- **Opening.** For each seed 10–39, start Jace on Normal and Hard. Use [openingDeck and suggestFurnishing](../src/render/placement.ts), buy the bag and assign Fountain Fishing while paused. Advance one minute at a time. Place the splice and lamp on first pay. Resolve prompts with the Good policy and stop at 6 AM. No manual recalls.
- **Coles and Charm.** Use [kingdomTrial](../src/dev/kingdom.ts) or open `?try=kingdom`. Leave the original shifts intact for the inspection table. Advance 25 minutes, branch with `forkGame` and use `execute` for each alternative. In the two-item move, send the Workbench to (11, 18). For Charm, assign Jace and Brandon at the start and leave the room alone. Advance in one-minute steps to 9 AM on December 3. The eviction boundary was a separate synthetic 5:59:30 AM test with a pending break-in report, a quiet night and no mitigation.
- **Campaigns.** Start with `bun scripts/bot.ts normal 17 --report` and repeat for 23, 42 and 81. The stock report shows the baseline. For the table, use [seededPlayer](../scripts/play.ts) with five-minute ticks and [invariant checks](../scripts/invariants.ts). Fork just after the first qualifying December dawn. On each subsequent shift review, use `assignJob` to replace the relevant assignments with Rest for every present Bat. Keep all other management. No working activity was sampled in the full-Rest branches. Compare pre-purchase cash with the final bid, or add $1 to the winner’s remaining whole dollars.
- **Other policies.** Start from the same seeds. In separate temporary copies of the planner, skip only the `openPopup` purchase in `furnish`, or choose `gary_insider` instead of `gary_join` in `resolveModals`. Keep all other decisions unchanged. Simulation rules were identical. The same seed gives a shared starting point, but the world can diverge after an action changes.
