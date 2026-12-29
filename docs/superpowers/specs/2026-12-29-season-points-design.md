# Season points, with the leader hunt

**Status:** built (approved by the owner 2026-12-29). Ships together with the
[annual prize pool](2026-12-28-annual-prize-pool-design.md).

## Why

The group wants its yearly league to be a race, like the Premier League or Formula 1, instead of a sum
of money won. One huge night should not decide the year, every night should count, good or bad, and the
lead should change hands.

## Goals

- In a season scored by points, points decide the standings, the champion and the prize pool.
- The rules fit in two sentences at the table.
- Everyone sees who leads and is being hunted before the night starts.

**Not goals:** changing money, settlements, the zero-sum check, The Belt, records, rivalries or streaks;
rescoring past seasons; quarters, dropped nights or double nights (the owner rejected the first two).

**It fails if** two screens name different champions, or a past season's result changes.

## The rules (decided by the owner)

1. **Places.** Rank the night by cash-out minus everything bought in. First earns as many points as there
   were players, each place below earns one fewer, and last earns 1. Five players: 5-4-3-2-1.
2. **Leader hunt.** If the season's leader is playing, everyone who finishes the night above them earns
   1 extra point.

Every completed night counts. A missed night earns 0.

### Details (my calls, please check)

| Case | Rule |
|---|---|
| Tied on the night | Share the average of the places they occupy: two tied for first of five get 4.5 each |
| Level with the leader | No hunt point |
| Who is the leader | Whoever is first before that night, by the tiebreaks below. No minimum of nights |
| When the hunt starts | On the season's 11th night, so that a real leader exists |
| First place still tied after every tiebreak | No hunt that night |
| Tied on points over the season | More nights won, then more money won. A shared first counts as a night won |
| Two nights on one date | Counted in the order they were created |
| Guests | They score, and count towards the size of the table |
| Deactivated players | Leave the board, as today, but nobody else's points change |
| A past night is corrected, added or deleted | The season is recounted from there, so later hunt points can change |

## Approaches

1. **A setting on each season, points counted on read (chosen).** `Season.scoring` is `MONEY` or `POINTS`.
   History cannot change by accident, other groups are unaffected, and nothing derived is stored (D-004).
2. **A fixed date in the code.** No setting, but it would change every group and need a deploy each time.
3. **Storing points on each night.** Fast to read, but correcting an old night would leave wrong points
   behind, and it writes to history.

## How it works

**Database.** One added column: `Season.scoring`, text, default `MONEY`. Existing seasons stay on money and no
row is rewritten. Backups carry it; a backup without it restores as `MONEY`.

**Server.**
- `seasonPointsRules.ts`: pure functions for a night's places, the hunt and the season's table. They take
  nights already fetched and are written test-first.
- `GET /api/stats/seasons/:seasonId/points`: the table (points, nights won, hunt points, money, nights),
  each night's points, and the current leader.
- It is the only place points are counted. The client shows these figures and never recounts them.

**One champion everywhere.** In a points season these all use that table: Standings, the Dashboard's
standings, a player's rank, the ranks after each night, the Race for #1, the season recap and Poker Wrapped.
A money season, a calendar year without a season, "This month" and "All time" keep ranking by money.

**Prize pool.** Ranks by points when its first day falls in a points season, using the same functions over the
pool's own nights. The minimum of a third of the nights stays, and so does sharing prizes, now only between
players level on every tiebreak. The pool form already proposes the current season's dates; keep them equal,
or the two tables can differ.

**Screens.**
- **Settings, seasons:** "Decided by: Points / Money", with the two rules underneath. A new season copies the
  latest one's choice. Changing it warns that the whole season is recounted.
- **Standings:** points first, money beside them, and a "Points" order that is the default. The podium shows points.
- **Live night:** "Leader to hunt: <name>, 34 points" when the leader is at the table and the hunt has started.
- **After the night:** what each player earned, such as "4 + 1 hunt".

## What to expect

A replay of a past season under these rules changed leader 17 times after night 10, against 3 without the
hunt and 9 by money. In repeated random draws of the same nights, the leader at three quarters of the season
lost the title about a third of the time, against a fifth without the hunt.

Known costs, accepted: turning up often still matters most; last place still earns a point; winning a big
table is worth more than winning a small one.

## Tests

- **Unit:** places for 2 to 9 players, ties for first, middle and last, the hunt (leader absent, level, last,
  first ten nights, tied leaders), tiebreaks, deactivated players, two nights on one date.
- **Integration:** the endpoint, a corrected night, the pool in both kinds of season, backups with and without
  the column, and that a money season's results do not move.
- **E2E:** switch a season to points, finish a night, and see the same leader on Standings, the night summary
  and the prize pool.

## Before building

`main` gained "a night belongs to one season", which this depends on, so it is merged into the branch first.
Its decision took the number D-018; the prize pool's becomes D-019 and this one D-020.
