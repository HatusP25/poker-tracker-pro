# Season Points Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a season be decided by points (5-4-3-2-1 by table size, plus a leader hunt) and charge the prize pool $0.50 for every $10 bought in.

**Architecture:** One added column, `Season.scoring`. Pure functions in `seasonPointsRules.ts` count every point on read; `seasonPointsService.ts` fetches and delegates. Every server surface that names a season leader uses them, and the client shows the server's figures.

**Tech Stack:** Express, Prisma, PostgreSQL, React, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-season-points-design.md`

## Global Constraints

- Never change `settlementService.ts`, profits, the zero-sum check, The Belt, records, rivalries or streaks.
- Production data is untouched: the only migration adds `seasons.scoring TEXT NOT NULL DEFAULT 'MONEY'`. No backfill. Never run `prisma migrate reset`; never write `.env.local`.
- Only COMPLETED, non-deleted nights count (`COMPLETED_SESSION_FILTER`).
- Points are counted only in `seasonPointsRules.ts`. The client never recounts or re-ranks them.
- Night place = cash-out minus total buy-in, compared in whole cents. First earns N points at a table of N, last earns 1. Ties average their places.
- Hunt: from the season's 11th night, +1 to everyone whose result is strictly above the leader's, if the leader plays. Leader = first before that night by points, nights won, money. Still level on all three: no hunt.
- Nights are ordered by `date`, then `createdAt`, then id.
- Money seasons, calendar years without a season, "This month" and "All time" must behave exactly as before.
- App text is in English. The repository is public: no real player names or results in code, tests, docs or commits.
- **Commit gate (user's rule):** the whole suite is green before every commit. Run the gate script named in the dispatch. Do not merge or push.

## Review Focus

1. Deactivating a player must not change anybody else's points, only hide that player (Task 2, 3).
2. Two nights on one date: the leader for the second is taken after the first (Task 2).
3. A pool and its season with the same dates must name the same first three when they all meet the minimum of nights (Task 3).
4. The live screen while the night is in progress must show the leader from completed nights only, and nothing in a money season (Task 5).
5. Switching a season back to money must restore every old figure (Task 3, 4).

## Files

| File | Responsibility |
|---|---|
| `server/src/services/seasonPointsRules.ts` + `.test.ts` | All points arithmetic, pure |
| `server/src/services/seasonPointsService.ts` | Fetch a season's nights and delegate |
| `server/prisma/schema.prisma`, new migration | `Season.scoring` |
| `seasonService`, `statsController`, `routes/stats` | Setting and endpoint |
| `prizePoolRules`, `prizePoolService` | Charge by total; rank by points |
| `sessionSummary*`, `insightsService`, `wrapped*` | Same leader everywhere |
| `client/src/hooks/useSeasonPoints.ts`, `client/src/lib/seasonPoints.ts` | Query and wording |
| `client/src/components/season-points/` | `LeaderHuntCard`, `NightPointsList` |

---

### Task 1: Charge the pool by the night's total

**Files:** Modify `server/src/services/prizePoolRules.ts`, its test, `prizePoolService.ts`, the integration tests that rely on the old count, `client/src/components/prize-pool/PrizePoolManager.tsx`, `DOCS.md`, `docs/DECISIONS.md` (D-019), `docs/superpowers/specs/2026-12-28-annual-prize-pool-design.md`, `CHANGELOG.md`.

The owner charges **$0.50 for every $10 bought in**. Today each live rebuy counts one whatever its size, so two $5 rebuys pay $1.

**Interfaces**
- Produces: `countBuyIns(buyIn: number, baseBuyIn: number): number` = the total divided by the base, rounded up, at least 1, in whole cents.
- `PoolNightRow` loses `rebuyEvents`; stop fetching them in the pool service.

- [ ] **Step 1:** Replace the `countBuyIns` cases with, at base 10: 5→1, 10→1, 15→2, 20→2, 20.01→3, 3→1, 0→1; and at base 5: 17→4. Replace the live-rebuy cases of `nightContributions` with one: a night typed as $20 and one made of four $5 live rebuys owe the same.
- [ ] **Step 2:** Run `cd server && npx vitest run src/services/prizePoolRules.test.ts`. Expect failures.
- [ ] **Step 3:** Implement; remove the rebuy plumbing and any import left unused.
- [ ] **Step 4:** In the Settings form rename "Standard buy-in" to "For every" with the help text "Bought in on the night, rebuys included. Part of one counts as a whole one." Keep the group's buy-in as the proposal. Update the tests that find the old label.
- [ ] **Step 5:** Docs: `$10.50 handed over, $10 in chips`; describe counting by total; delete the claims about live rebuys and about typed-in nights counting differently.
- [ ] **Step 6:** Gate green, then commit `fix(prize-pool): charge by the night's total, not by rebuy`.

### Task 2: The points

**Files:** Create `server/src/services/seasonPointsRules.ts` and `seasonPointsRules.test.ts`.

**Interfaces** — Produces:

```ts
export const HUNT_STARTS_AFTER = 10;
export interface PointsNightRow { sessionId: string; date: Date; createdAt: Date; entries: { playerId: string; playerName: string; buyIn: number; cashOut: number }[] }
export interface PlayerNightPoints { playerId: string; placePoints: number; huntPoints: 0 | 1; points: number }
export interface NightPoints { sessionId: string; huntedId: string | null; players: PlayerNightPoints[]; order: string[] }
export interface PointsRow { playerId: string; playerName: string; points: number; huntPoints: number; nightsWon: number; balance: number; nights: number }
export interface SeasonPoints { nights: NightPoints[]; table: PointsRow[]; huntedId: string | null }
export function comparePoints(a: PointsRow, b: PointsRow): number; // points, nightsWon, balance; 0 when level on all three
export function computeSeasonPoints(nights: PointsNightRow[]): SeasonPoints;
```

- `NightPoints.huntedId`: who was hunted that night, only if they played it; else null. `order`: player ids in table order after that night.
- `SeasonPoints.huntedId`: who is hunted on the next night, or null (fewer than 10 nights so far, or first place level on all three).
- `table` is sorted by `comparePoints`, then name. A shared first counts as a night won for each.

- [ ] **Step 1:** Tests, with invented names, asserting exact values:
  - places at 2 to 9 players: first gets N, last gets 1; a table of five gives 5, 4, 3, 2, 1
  - ties for first of five give 4.5 each; for last of five 1.5 each; three level in the middle of five give 3 each; everyone level gives the average to all
  - results a floating-point error apart (0.1 + 0.2 against 0.3) tie
  - nights 1 to 10 give no hunt points; night 11 does
  - hunt: above the leader +1; level with the leader 0; the leader 0; leader absent, nobody; leader first, nobody; leader last of five, four players
  - the leader is taken before the night, so a player who takes the lead tonight is hunted from the next one
  - tiebreaks: points, then nights won, then balance; level on all three gives `huntedId` null
  - two nights on one date follow `createdAt`, whatever order they arrive in; the input array is not mutated
  - an empty season gives empty lists and null
- [ ] **Step 2:** Run the file; expect it to fail to import.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run; expect all to pass.
- [ ] **Step 5:** Gate green, then commit `feat(points): count places and the leader hunt`.

### Task 3: One leader on the server

**Files:** Modify `schema.prisma` + new migration `20261229120000_add_season_scoring`, `seasonService.ts`, `seasonRules.ts`, `routes/stats.ts`, `statsController.ts`, `prizePoolRules.ts`, `prizePoolService.ts`, `sessionSummaryService.ts`, `insightsService.ts`, `types/insights.ts`, `wrappedService.ts`, `wrappedRules.ts`, `types/wrapped.ts`. Create `seasonPointsService.ts`. Tests: beside each rules file; `server/tests/integration/seasonPoints.test.ts`; backup test.

**Interfaces**
- Consumes: Task 2.
- Produces:
  - `Season.scoring: 'MONEY' | 'POINTS'`; accepted by season create and update, any other value is a `ValidationError`. On create without it, copy the scoring of the group's season with the latest start, else `MONEY`.
  - `seasonPointsService.forSeason(season): Promise<SeasonPoints>`, over all players, active or not.
  - `GET /api/stats/seasons/:seasonId/points` → `{ seasonId, nights, table, hunted: { playerId, playerName, points } | null }`. `table` rows add `isActive`. Unknown season: the same error as other season endpoints. It answers for money seasons too.
  - Pool standing adds `scoring`, and `points: number | null` on each row. Points when the pool's `startDate` is inside a points season. Places compare with `comparePoints`; players level on all three share a place and its prizes, as money ties do today. Points are counted over every player, then inactive players are left out.
  - Night summary: in a points season, `rankingChanges` come from `order` before and after this night, with the same nights floor and roster filter as now, and the response gains `points: { huntedId, players: PlayerNightPoints[] } | null`.
  - `SeasonRecap` adds `scoring`; in a points season `champion.value` is points and `biggestMover` ranks each season by its own scoring.
  - `WrappedData` adds `scoring`; `WrappedPlayer` adds `points: number | null`; in a points season player order, `rank`, `championId` and `championIds` follow the points table (level on all three shares a rank). Personas that quote money keep quoting money; `boss` goes to rank 1 only if in profit, as now.

- [ ] **Step 1:** Failing unit tests for the pool, recap and Wrapped in a points season where the money leader is **not** the points leader, plus one money-season case each proving nothing moved.
- [ ] **Step 2:** Failing integration tests: create, copy and update scoring; bad value rejected; the endpoint; correcting and deleting an old night recounts it; deactivating a player leaves others' points alone; pool, summary, recap and Wrapped name the same champion; switching back to money restores the old answers; a backup with `scoring` round-trips and one without it restores as `MONEY`.
- [ ] **Step 3:** Migration: exactly `ALTER TABLE "seasons" ADD COLUMN "scoring" TEXT NOT NULL DEFAULT 'MONEY';`. Generate the client.
- [ ] **Step 4:** Implement until green.
- [ ] **Step 5:** Gate green, then commit `feat(points): decide a season by points on the server`.

### Task 4: Settings, Standings, Dashboard, player and race

**Files:** Modify client `types/index.ts`, `lib/api.ts`, `hooks/useSeasons.ts`, `components/seasons/SeasonManager.tsx`, `components/standings/*`, `pages/Stats/StandingsTab.tsx`, `pages/Dashboard.tsx`, `components/dashboard/YourCard.tsx`, `WhereNext.tsx`, `pages/Stats/PlayerTab.tsx`, `components/insights/rankRace.ts`, `charts/RankRaceChart.tsx`, `components/prize-pool/PrizePoolCard.tsx`, `lib/export.ts`. Create `hooks/useSeasonPoints.ts`, `lib/seasonPoints.ts` + test.

**Interfaces**
- Consumes: Task 3's responses.
- Produces: `useSeasonPoints(season: Season | undefined)`, enabled only for a points season, key `['stats', 'season-points', seasonId]`; whatever invalidates `['stats']` or changes nights must refresh it. `formatPoints(value: number): string` → `"34 pts"`, `"4.5 pts"`, `"1 pt"`. `buildStandings` accepts optional `points: SeasonPointsRow[]`; rows gain `points: number | null`; sort key `points` is canonical, "Ranked by points", and orders by the server's table order.

- [ ] **Step 1:** Failing unit tests: `formatPoints`; `buildStandings` with points keeps the server's order for level players and leaves the money order untouched without points; the rank race draws the server's `order`.
- [ ] **Step 2:** Settings: each season row shows "Decided by points" or "Decided by money", and an editor can switch it. Adding a season offers the same choice, proposing the latest season's. Under it: "First earns a point for every player at the table, each place below one fewer. From night 11, finish above the season leader for 1 extra." Switching asks for confirmation: "This recounts the whole season."
- [ ] **Step 3:** Standings on a points season: opens on Points, podium and rows lead with points and show money beside them, "Points" is in the sort picker and the CSV. Other scopes have no Points option. While points load, show the skeleton, never a money ranking; if they fail, say so with a retry.
- [ ] **Step 4:** Dashboard cards, player rank, the Race for #1 and the pool card lead with points in a points season.
- [ ] **Step 5:** Check 375px and desktop with long names: nothing overlaps or scrolls sideways.
- [ ] **Step 6:** Gate green, then commit `feat(points): show the points table`.

### Task 5: The night, the recap and Wrapped

**Files:** Create `client/src/components/season-points/LeaderHuntCard.tsx`, `NightPointsList.tsx`. Modify `LiveSessionView.tsx`, the night story used by `SettlementView.tsx`, `components/insights/SeasonRecapModule.tsx`, `components/seasons/SeasonKickoff.tsx`, `lib/shareCard.ts` where it prints the champion, the Wrapped slides that print the final ranking or champion, `types/wrapped.ts`. Create `e2e/season-points.spec.ts`.

**Interfaces**
- Consumes: `useSeasonPoints`, `formatPoints`, summary `points`, recap and Wrapped `scoring`.

- [ ] **Step 1:** Live night, in an ErrorBoundary like its neighbours: if the night's date is in a points season and `hunted` is at the table, "Leader to hunt: <name>" with their points and "Finish above them for 1 extra point." Otherwise nothing.
- [ ] **Step 2:** After the night, points per player, best first: `5 pts`, or `4 + 1 hunt`. Nothing in a money season.
- [ ] **Step 3:** The recap, season kickoff, share card and Wrapped print the champion's points in a points season. Money slides stay about money.
- [ ] **Step 4:** E2E: switch a season to points in Settings, record 10 nights through the API, play and finish the 11th in the browser with the leader at the table, and see the hunt before it, the `+ 1 hunt` after it, and the same leader on Standings and the pool card. Then a money season shows none of it.
- [ ] **Step 5:** Check 375px and desktop.
- [ ] **Step 6:** Gate green, then commit `feat(points): hunt the leader on the night`.

### Task 6: Docs

**Files:** `CHANGELOG.md`, `DOCS.md` (rules, endpoint, setting), `docs/DECISIONS.md` (D-020), `docs/WORKLOG.md`, `BACKLOG.md` if an item is done, `docs/SECURITY.md` model count, spec status.

- [ ] **Step 1:** Write them. D-020 records: points per season, the hunt, computed on read; rejected quarters, dropped nights and storing points; known cost that attendance matters most.
- [ ] **Step 2:** Gate green, then commit `docs(points): record season points`.
