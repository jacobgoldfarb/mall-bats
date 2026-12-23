# Mall Bats — Master Improvement & Addictiveness Plan

Tracks all bug fixes, balance changes, and new mechanics from the Dec 2026 quirks & addictiveness audit.
Follow `docs/VOICE.md` for all player-facing copy and `docs/SYSTEMS.md` for simulation invariants.

---

## Phase 1: Bug Fixes, Exploits & UX Quirks

- [x] **Fix `Renderer.cones` memory leak** (`src/render/renderer.ts`): round keys and bound the sight polygon cache so moving guards and sweeping cameras don't leak unbounded arrays.
- [x] **Fix Coin Siphons skimming closed stores & own Pop-Up** (`src/game/sim.ts`): `isSkimming` / `skimRackets` skips vacant stores and your own pop-up room.
- [x] **Fix `moveObject` side effects** (`src/game/sim.ts`): release/re-idle any Bat sleeping in or using a moved object, and trigger Furniture Set (Nook) discovery log & SFX on move.
- [x] **Fix `demolishAt` edge cases** (`src/game/sim.ts`, `src/input.ts`, `src/ui/panels/BuildPanel.tsx`): prevent deleting bridge decks that disconnect home, call `markDirty()` before clamping refunded parts, and allow `X` demolish on the Mall floor (`layer === 0`).
- [x] **Fix Gary sleepwalking bug** (`src/game/events.ts`, `src/game/npc.ts`): send Gary into `toNap` before transitioning to `asleep`, and remove dead `garyNapFrom` logic.
- [x] **Fix store-specific hijinx firing on closed stores** (`src/game/hijinx.ts`): gate `mannequin`, `vent` / `ventOfferings`, `furby`, and `ferret` on the store being open.
- [x] **Fix Auction Day exact-tie message** (`src/game/ending.ts`): exact tie explains being `$1 short` instead of `$0 short`.
- [x] **Fix missing work animations** (`src/render/renderer.ts`): added `scrap`, `rig`, `listings`, `zalez`, `doorbuster`, `breakers`, and `score` to `WORK_MOTION`.
- [x] **Fix UI & Job Board quirks**:
  - Removed duplicate Heat bar inside expanded `CrewCard` (`src/ui/panels/CrewPanel.tsx`).
  - Matched `CrewPanel` "All home" button disabled state to `outInTheMall` (`src/game/crew.ts`).
  - Passed `moodStatBonus` to stat dots on Job Board cards (`src/ui/jobs.tsx`).
  - Capped/warned over-assignment beyond `MAX_PER_SPOT` / station count in the Job Board (`src/ui/jobs.tsx`).
  - Included Hot Dog Suit busk bonus, Black Friday multipliers, and Heat cooling in Job Board estimates (`src/game/jobs.ts`).
  - Allowed burnout warnings (`tired_<id>`) to fire per-day instead of once per run (`src/game/crew.ts`).
  - Clamped Halloween `+12` food to `foodCap` with log note (`src/game/events.ts`).
- [x] **Bank cash immediately as Bats earn it** (`src/game/crew.ts`): cash hits `s.cash` and `c.earned` live on every work cycle instead of waiting for the Bat to climb home.

---

## Phase 2: Stealth Stakes, Suspicion Curve & Heist Overhaul

- [x] **Restore the Suspicion escalation arc** (`src/game/ops.ts`, `src/game/npc.ts`, `src/game/inspect.ts`):
  - Removed `-3` Suspicion reduction from Decoy Raccoons.
  - Tuned daily Suspicion decay (Normal: `1.5 + 1.5`, Easy: `2.6 + 1.5`, Hard: `1.0 + 1.5`) and first spotting cost (`+4`).
  - Guard grabs drop half of carried physical loot and add `+2` Suspicion.
- [x] **Fix `Move` inspection exploit** (`src/game/sim.ts`, `src/game/inspect.ts`): blocked free `Move` on non-portable objects inside a scheduled/active inspection zone.
- [x] **Fix Charm Diamond Centres heist & add manual Breaker Trip** (`src/game/npc.ts`, `src/game/inspect.ts`, `src/game/crew.ts`, `src/game/defs.ts`, `src/game/layout.ts`):
  - Charm motion sensors trigger instant alarm when moving while powered.
  - Post-heist Police Sweep no longer grants `-2` Suspicion / `"Must be the pipes"`.
  - Added Level 8 night job **Trip the Breakers** in Electrical Room for a 3-hour blackout (`+6` Suspicion).
- [x] **Rebalance Gary Insider vs. Gary Recruit** (`src/game/inspect.ts`, `src/game/events.ts`, `src/game/world.ts`, `src/game/crew.ts`):
  - Restricted Insider Gary's weekly cover to routine/power/pest inspections (not Fire Marshal or Police Sweep).
  - Gave Recruited Gary the **Master Keyring** (unlocks non-Charm store gates at night) and `-15%` night job cycle times.

---

## Phase 3: Economy, Storefronts, Furniture Sets & Penthouse Tiers

- [x] **Fix the Parts → Goods → Storefront economy** (`src/game/sim.ts`, `src/game/crew.ts`, `src/game/defs.ts`, `src/game/jobs.ts`):
  - Slowed passive eBay to 180 min (144 min above EB Games) and reserved 10 goods when a Kiosk or Pop-Up is open.
  - Made `Sell on eBay` (`listings`) respect blackouts and pay significantly more than passive eBay.
  - Boosted December Pop-Up sales (3 attempts/cycle) and let Pop-Ups sell excess Parts directly in Nov/Dec.
  - Added part-sink **Upgrades** on selected `Workbench` (Overclocked), `Power Splice` (Shielded), and `Coin Siphon` (Tuned).
- [x] **Connect the Ceiling Kingdom to Winning** (`src/game/needs.ts`, `src/game/defs.ts`, `src/game/world.ts`, `src/game/crew.ts`, `src/game/ops.ts`, `src/render/renderer.ts`):
  - Added 3 **Kingdom Comfort Tiers** (*Cozy Hideout*, *Livin' Large*, *Plenum Royalty* / The Throne) granting sleep, energy drain, all-stat, sales, and Heat cooling bonuses.
  - Upgraded Furniture Sets with mechanical perks (Movie Night Heat cool, Kitchenette warmer meals, Rumpus Room +15% night cash, Spa Night rapid rest) and added **Command Center** (`pc + scanner + periscope`).

---

## Phase 4: High-Leverage Addictiveness Features

- [x] **Nightly "Scores" / Hot Tips** (`src/game/state.ts`, `src/game/events.ts`, `src/game/defs.ts`, `src/game/crew.ts`, `src/ui/jobs.tsx`, `src/ui/hud.tsx`, `src/render/renderer.ts`): timed nightly scores on the mall floor with HUD banner, map marker, and dynamic `score` night job.
- [x] **Crew Progression: Skill-Ups & Ceiling Wishes** (`src/game/state.ts`, `src/game/recruit.ts`, `src/game/crew.ts`, `src/game/sim.ts`, `src/ui/panels/CrewPanel.tsx`): per-stat XP leveling up to 5 + personal Ceiling Wishes granting `+10%` speed & Mood boost.
- [x] **Store-Specific Ceiling Perks & Active Sabotage** (`src/game/defs.ts`, `src/game/world.ts`, `src/game/sim.ts`, `src/game/inspect.ts`, `src/game/crew.ts`, `src/render/objects.ts`, `src/ui/hud.tsx`): spatial perks over EB Games, Pet Palace, Spencer's, Coles, Electrical Room; visible 4-pip Lease Strain; **Leaky Bucket** sabotage item.
- [x] **6 AM Morning Receipt + Clean Streak Juice** (`src/game/sim.ts`, `src/ui/hud.tsx`, `src/ui/App.tsx`, `src/ui/styles.css`): dismissible 2004 thermal-receipt daily briefing + 5-night clean streak Mood/Suspicion bonus.
- [x] **Endless Mode: Secret Landlord Tenant Re-Leasing** (`src/game/ending.ts`, `src/game/defs.ts`, `src/game/sim.ts`, `src/render/renderer.ts`, `src/ui/panels/BuildPanel.tsx`): re-lease vacant storefronts to *Frag Shack LAN*, *Laser Quest*, *Sleep Kingdom*, or *24h Donut Hut*.

---

## Phase 5: Tests, Docs & Balance Verification

- [x] Bumped `SAVE_VERSION = 6` with seamless v4/v5 save upgrade (`src/game/create.ts`).
- [x] Updated `docs/SYSTEMS.md` and `scripts/check.ts` with deterministic checks for all new systems.
- [x] Verified `npm run build`, `npm run check` (91/91 passing), and balance bot seeds 1–6 (`easy`, `normal`, `hard`).
- [x] Copy & icon polish pass (`Easy`/`Normal`/`Hard`, `Start`, store-name cleanup, inline resource icons on Job Board & action buttons, removed Morning Receipt popup).
- [x] Rebalanced Level 1–10 unlock thresholds, item levels, and job level/stat spread (`The Source` → Stealth, `Vending` buffed).
- [x] Job punch list: cut `Sort the Haul`, buffed `The Source Salvage`, `Read at Coles`, `Sample Hunter`, `Dumpster Dive`, made `Rig the Meters` target hottest bill, clarified `Sell on eBay` copy.
