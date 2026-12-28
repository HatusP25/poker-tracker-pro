# Annual Prize Pool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Count $0.50 per buy-in into a yearly pool and show who would win it.

**Architecture:** One new table holds each pool's settings. Pure functions in `prizePoolRules.ts` compute every figure from saved nights on read; a service fetches rows and delegates to them. The client only displays server figures.

**Tech Stack:** Express, Prisma, PostgreSQL, React, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-28-annual-prize-pool-design.md`

## Global Constraints

- Contributions are paid on top. Never change `settlementService.ts`, `resolveRebuyCount`, profits or any existing statistic.
- The migration only creates `prize_pools`. No existing row is written. Never run `prisma migrate reset` or touch `.env.local`.
- Defaults: contribution 0.50, trophy cost 0, split 50/30/20. Splits are whole percentages totalling 100.
- Minimum nights: `ceil(nights / 3)`, at least 1.
- Only COMPLETED, non-deleted nights count towards the pool (use `COMPLETED_SESSION_FILTER`).
- Money arithmetic is in whole cents; API values are in currency units.
- App text is in English. Nothing here tracks who has paid.
- **Commit gate (user's rule):** every commit step means running the whole suite first and committing only if all of it is green:
  run server typecheck, server unit, server integration, client typecheck and client unit at the same time in one command, checking each exit code; then `npm run test:e2e` from the root on its own, since it is timing-sensitive. Do not merge or push without the user's word.

## Review Focus

1. A pool created in late December for 2027 must not default to 2026 and sweep in a year of old nights (Task 5).
2. On the evening of 31 December in the Americas it is already January in UTC; the pool must not read "Final" yet (Task 5).
3. A finished night whose total buy-in was edited below its recorded rebuys must still count at least one opening buy-in (Task 1).
4. An old backup restored in `replace` mode drops the pool's settings; the user must be warned first (Task 3).
5. A group without a pool must see no new block anywhere (Tasks 4 and 5).

## Files

| File | Responsibility |
|---|---|
| `server/prisma/schema.prisma`, new migration | `PrizePool` table |
| `server/src/services/prizePoolRules.ts` + `.test.ts` | All arithmetic, pure |
| `server/src/services/prizePoolService.ts` | Validation, CRUD, fetching |
| `server/src/controllers/prizePoolController.ts`, `server/src/routes/prizePools.ts` | HTTP |
| `server/src/services/backupService.ts`, `backupRows.ts` | Export and restore |
| `client/src/lib/prizePool.ts` + `.test.ts` | Default dates, final state |
| `client/src/hooks/usePrizePool.ts` | Queries and mutations |
| `client/src/components/prize-pool/` | `PrizePoolNightCard`, `PrizePoolManager`, `PrizePoolCard` |

---

### Task 1: The arithmetic

**Files:** Create `server/src/services/prizePoolRules.ts`; test `server/src/services/prizePoolRules.test.ts`.

**Interfaces**
- Consumes: `deriveRebuyAmounts(buyIn, defaultBuyIn): number[]` from `utils/rebuys`.
- Produces:

```ts
export interface PoolTerms { contribution: number; baseBuyIn: number; trophyCost: number; firstPct: number; secondPct: number; thirdPct: number }
export interface PoolEntryRow { playerId: string; playerName: string; isActive: boolean; buyIn: number; cashOut: number }
export interface PoolNightRow { sessionId: string; entries: PoolEntryRow[]; rebuyEvents: { playerId: string; amount: number; derived: boolean }[] }
export interface PlayerContribution { playerId: string; playerName: string; buyIns: number; amount: number }
export interface NightContributions { total: number; players: PlayerContribution[] }
export interface PoolRow { playerId: string; playerName: string; balance: number; nights: number; nightsShort: number; place: number | null; prize: number }
export interface PoolStanding { total: number; prizeMoney: number; unassigned: number; nights: number; minNights: number; ranked: PoolRow[]; short: PoolRow[] }

export function countBuyIns(buyIn: number, observedRebuys: number[], baseBuyIn: number): number
export function nightContributions(night: PoolNightRow, terms: PoolTerms): NightContributions
export function minimumNights(nights: number): number
export function computePoolStanding(nights: PoolNightRow[], terms: PoolTerms): PoolStanding
```

`players` keeps entry order. `ranked` holds active qualifiers by balance, then name. `short` holds active players below the minimum, with `place: null` and `prize: 0`.

- [ ] **Step 1: Write the failing tests**

```ts
it.each([
  [5, [], 1], [10, [], 2], [15, [5], 3], [25, [20], 2], [17, [], 4],
  [3, [], 1],
  [5, [5], 2],   // total edited down to its rebuys: still one opening buy-in
  [4, [5], 2],
])('countBuyIns(%d, %j) at base 5 is %d', (buyIn, observed, expected) =>
  expect(countBuyIns(buyIn, observed, 5)).toBe(expected));

it.each([[0, 1], [1, 1], [3, 1], [4, 2], [20, 7], [40, 14]])(
  'minimumNights(%d) is %d', (nights, expected) => expect(minimumNights(nights)).toBe(expected));
```

Also, one test each, with these assertions:

| Test name | Assertion |
|---|---|
| ignores derived rebuy rows | buyIn 10 with a derived row of 5 gives `buyIns: 2`, `amount: 1` |
| keeps a deactivated player's money but not their place | their contribution is in `total`; they are in neither list |
| pays 50/30/20 | total 87.50, trophy 0 gives prizes 43.75 / 26.25 / 17.50 |
| takes the trophy out first | total 20, trophy 10 gives `prizeMoney: 10`, prizes 5 / 3 / 2 |
| never pays below zero | total 5, trophy 10 gives `prizeMoney: 0`, all prizes 0 |
| gives leftover cents to first | prize money 0.99 gives 0.51 / 0.29 / 0.19 |
| shares a tie for first | prize money 10 gives 4 / 4 / 2, places 1 / 1 / 3 |
| shares third among those tied for it | prize money 10, two tied third gives 5 / 3 / 1 / 1, places 1 / 2 / 3 / 3 |
| leaves prizes unassigned | two qualifiers, prize money 10 gives 5 / 3, `unassigned: 2` |
| lets a negative balance place | third qualifier at −4 has `place: 3` and a prize |
| says how short a player is | 20 nights, played 5 gives `nightsShort: 2` |
| handles a pool with no nights | total 0, `ranked: []`, `minNights: 1` |

- [ ] **Step 2:** Run `cd server && npx vitest run src/services/prizePoolRules.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement the file.** Second and third prizes are `floor(prizeCents * pct / 100)`; first takes the rest. Players tied on balance in cents occupy consecutive places: add up the prizes of those places that are third or better and split equally, with spare cents going one each in name order.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit gate, then commit as `feat(prize-pool): count contributions and rank winners`.

### Task 2: Table and API

**Files:** Modify `server/prisma/schema.prisma`, `server/src/app.ts`, `server/tests/integration/setup.ts`. Create the migration, `prizePoolService.ts`, `prizePoolController.ts`, `routes/prizePools.ts`. Test `server/tests/integration/prizePools.test.ts`.

**Interfaces**
- Consumes: Task 1; `normaliseRange` from `seasonRules`; `COMPLETED_SESSION_FILTER` from `statsRules`.
- Produces, under `/api/prize-pools`:

| Route | Returns |
|---|---|
| `GET /groups/:groupId` | `PrizePool[]`, newest first |
| `POST /` with `groupId, startDate, endDate` and optional terms | 201, `PrizePool` |
| `PATCH /:id`, `DELETE /:id` | `PrizePool`; 204 |
| `GET /:id/standing` | `PoolStanding` |
| `GET /sessions/:sessionId` | `NightContributions`, or `null` outside every pool |

```prisma
model PrizePool {
  id           String   @id @default(cuid())
  groupId      String
  startDate    DateTime
  endDate      DateTime
  contribution Float    @default(0.5)
  baseBuyIn    Float
  trophyCost   Float    @default(0)
  firstPct     Int      @default(50)
  secondPct    Int      @default(30)
  thirdPct     Int      @default(20)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  group Group @relation(fields: [groupId], references: [id], onDelete: Cascade)

  @@index([groupId, startDate])
  @@map("prize_pools")
}
```

- [ ] **Step 1: Write the failing integration tests**

| Test | Assertion |
|---|---|
| creates with defaults | 201; contribution 0.5, split 50/30/20, `baseBuyIn` equal to the group's default |
| keeps its base buy-in | raising the group default to 10 leaves the standing's `total` unchanged |
| rejects bad settings | 400 for split 50/30/30, contribution 0 or negative, negative trophy, `baseBuyIn` 0, reversed dates, fractional percentage |
| rejects an overlap | 400 when two pools share one day; back-to-back is 201 |
| counts only its own nights | nights on 2026-12-31 and 2027-01-01 with a 2027 pool: `nights: 1` |
| follows corrections | editing a buy-in, soft-deleting and reopening a night each change `total` |
| shows a live night but does not bank it | `/sessions/:id` has contributions while `standing.total` is 0 |
| returns null outside a pool | body is `null`, status 200 |
| leaves the money alone | the ended night's `settlements` and the leaderboard response are deep-equal with and without a pool |

- [ ] **Step 2:** Run `cd server && npm run test:integration -- prizePools`. Expected: FAIL with 404s.
- [ ] **Step 3: Add the model** (and `prizePools PrizePool[]` on `Group`), then create the migration without touching a database:

```bash
cd server
git show HEAD:server/prisma/schema.prisma > "$TMPDIR/before.prisma"
mkdir -p prisma/migrations/20261228120000_add_prize_pool
npx prisma migrate diff --from-schema-datamodel "$TMPDIR/before.prisma" \
  --to-schema-datamodel prisma/schema.prisma --script \
  > prisma/migrations/20261228120000_add_prize_pool/migration.sql
npx prisma generate
DATABASE_URL=postgresql://localhost:5432/poker_tracker_test npx prisma migrate deploy
DATABASE_URL=postgresql://localhost:5432/poker_tracker_e2e npx prisma migrate deploy
```

Expected: the SQL has only `CREATE TABLE`, `CREATE INDEX` and `ADD CONSTRAINT` on `prize_pools`.
- [ ] **Step 4: Implement the service, controller and routes** in the shape of the season files. Validation errors are `ValidationError`. Clear `prizePool` before `group` in `setup.ts`. Mount in `app.ts` beside `/api/seasons`.
- [ ] **Step 5:** Add `'PrizePool'` to `BACKED_UP_MODELS`, because its schema test fails as soon as the model exists.
- [ ] **Step 6:** Run the command from Step 2. Expected: PASS.
- [ ] **Step 7:** Commit gate, then commit as `feat(prize-pool): store pools and serve their standing`.

### Task 3: Backups

**Files:** Modify `server/src/services/backupService.ts`; tests `backupService.test.ts` and `server/tests/integration/backup.test.ts`.

**Interfaces:** Produces an optional `data.prizePools` array and a `prizePools` count in both `ImportReport` tallies. `BACKUP_VERSION` stays `2.0.0`.

- [ ] **Step 1: Write the failing tests**
  - A v2 file without `prizePools` is valid, with a warning matching `/does not contain prize pools/i`.
  - A file whose `prizePools` is not an array is invalid.
  - Export, then `replace` restore, returns every pool column unchanged.
  - A v2 file without `prizePools` still imports in both modes.
- [ ] **Step 2:** Run `npm test -- backupService` and `npm run test:integration -- backup`. Expected: FAIL.
- [ ] **Step 3: Implement.** Export, delete before `group`, and import after `groups`. Do not add it to `V2_ARRAYS`. Warning text: `This backup does not contain prize pools. Restoring it in replace mode will remove this group's prize pool settings.`
- [ ] **Step 4:** Run both commands. Expected: PASS.
- [ ] **Step 5:** Commit gate, then commit as `feat(prize-pool): include pools in backups`.

### Task 4: The night's contributions

**Files:** Create `client/src/hooks/usePrizePool.ts`, `client/src/components/prize-pool/PrizePoolNightCard.tsx`. Modify `client/src/types/index.ts`, `client/src/lib/api.ts`, `client/src/pages/LiveSessionView.tsx`, `client/src/pages/SettlementView.tsx`. Test `e2e/prize-pool.spec.ts`.

**Interfaces**
- Consumes: Task 2 routes. Mirror `PrizePool`, `NightContributions`, `PoolRow` and `PoolStanding` in the client types, with dates as strings.
- Produces: `prizePoolsApi` with `getByGroup, create, update, delete, getStanding, getNight`; `useNightContributions(sessionId)`; `<PrizePoolNightCard sessionId currency />`.

- [ ] **Step 1: Write the failing e2e test** `a live night shows what each player owes the pool`. Seed Ana and Luis at $5 with `seedGroup`, create a pool through the API covering today, and start a live night through the API with $5 each. On `/live/:id`, `getByTestId('prize-pool-night')` contains `collect $1.00 tonight`. Add a $5 rebuy for Ana in the UI: it contains `collect $1.50 tonight` and `2 buy-ins`. End the night: the settlement page shows the same block. For a second group with no pool, the test id has count 0.
- [ ] **Step 2:** Run `npm run test:e2e -- prize-pool`. Expected: FAIL, element not found.
- [ ] **Step 3: Implement.**
  - Query key `['live-session', sessionId, 'prize-pool']`, so every existing live mutation already refreshes it; `staleTime: 0`, `refetchInterval: 10000`.
  - The card renders nothing for `null`, loading or error. Heading: `Prize pool · collect $1.50 tonight`; rows show name, `1 buy-in` / `2 buy-ins`, amount. Use `formatMoney`.
  - Place it after Current Standings on the live page, and directly below the Settle up card on the settlement page, never inside it.
- [ ] **Step 4:** Run the command from Step 2. Expected: PASS.
- [ ] **Step 5:** Commit gate, then commit as `feat(prize-pool): show the night's contributions`.

### Task 5: Settings and Standings

**Files:** Create `client/src/lib/prizePool.ts` and its test, `PrizePoolManager.tsx`, `PrizePoolCard.tsx`. Modify `usePrizePool.ts`, `client/src/pages/Settings.tsx`, `client/src/pages/Stats/StandingsTab.tsx`, `e2e/prize-pool.spec.ts`.

**Interfaces**
- Consumes: Task 4's API; `SeasonPeriod`, `seasonWindow` and `inWindow` from `lib/season`; `countSessionsInWindow` from `standingsRules`.
- Produces:

```ts
export function defaultPoolDates(current: SeasonPeriod, now: Date): { startDate: string; endDate: string } // YYYY-MM-DD
export function isPoolFinal(pool: Pick<PrizePool, 'startDate' | 'endDate'>, now: Date): boolean
```

`defaultPoolDates` returns the current season, unless it ends within 60 days. Then it returns the year after it: from the day after its end, for one year.

- [ ] **Step 1: Write the failing unit tests**
  - On 2026-12-28 in the 2026 season: `2027-01-01` to `2027-12-31`.
  - On 2027-01-10 in the 2027 season: `2027-01-01` to `2027-12-31`.
  - A custom season ending 2027-03-31, on 2027-03-15: `2027-04-01` to `2028-03-31`.
  - For a pool ending `2027-12-31T23:59:59.999Z`: not final at local 2027-12-31 21:00; final at local 2028-01-01 00:00.
- [ ] **Step 2:** Run `cd client && npm test -- prizePool`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `lib/prizePool.ts`; run again. Expected: PASS.
- [ ] **Step 4: Write the failing e2e tests**
  - `a pool set up in Settings appears on Standings`: create one in Settings, record a completed night through the API, open `/stats`; `getByTestId('prize-pool-card')` shows the total, the leader's prize and `Needs 1 of 1 night`.
  - `Settings says how many past nights a pool would count`: with one completed night inside the chosen dates, the form shows `1 night already played will count.`
  - `no pool, no card`: the test id has count 0.
- [ ] **Step 5: Implement `PrizePoolManager`** in Settings after `SeasonManager`, following its layout.
  - Fields: start, end, contribution, standard buy-in, trophy cost, three percentages. Create, edit and delete only when `canEdit`; delete asks for confirmation.
  - Always show the past-nights line when the count is above zero. When editing, also show: `Changing this recalculates the whole pool.`
- [ ] **Step 6: Implement `PrizePoolCard`** on Standings, below the summary line and above the podium.
  - Show it only when the scope is a season or year, for each pool whose `startDate` is inside its window.
  - Title `2027 prize pool` from the start year, plus `Final` when `isPoolFinal`. Rows show place, name, balance and prize. Footer: `Needs 7 of 20 nights · Pedro is 2 short`.
  - Add `Regulars only, so this can differ from the podium.` Show the trophy cost when above zero, and `$X unassigned` when there are fewer than three qualifiers.
  - Query keys `['sessions', groupId, 'prize-pools']` and `['sessions', groupId, 'prize-pools', poolId]`, so session edits refresh them; `staleTime: 0`. Pool mutations invalidate the first key and `['live-session']`.
- [ ] **Step 7:** Run `npm run test:e2e -- prize-pool`. Expected: PASS.
- [ ] **Step 8:** Look at Settings, the live night and Standings at 375px and 1440px, in light and dark. Expected: no overflow, and the pool never reads as part of the settlement.
- [ ] **Step 9:** Commit gate, then commit as `feat(prize-pool): set up pools and show who is winning`.

### Task 6: Documentation

**Files:** `CHANGELOG.md`, `docs/WORKLOG.md`, `docs/DECISIONS.md`, `DOCS.md`, `README.md`.

- [ ] **Step 1:** Add D-017, "The prize pool is counted, not collected": paid on top, computed on read, one third of the nights to win, ties share, and why this does not reverse D-001.
- [ ] **Step 2:** Document the routes and counting rule in `DOCS.md`, and add changelog, worklog and README entries.
- [ ] **Step 3:** Commit gate, then commit as `docs(prize-pool): record the prize pool`.
- [ ] **Step 4:** Report to the user. Merging and pushing `main` deploys to production, so ask first.
