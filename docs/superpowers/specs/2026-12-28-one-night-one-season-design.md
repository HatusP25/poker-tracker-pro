# One night, one season — design

**Approved by the user 2026-12-28.** The group starts its 2027 season on 28 December 2026.

## Why
A group-defined season may start before New Year, but the calendar year still counted every night up to
31 December. A night in the overlap counted for both years and could change the old year's champion.

## Approaches
- **A calendar year leaves out nights a group-defined season covers (picked).** One entry in Settings is
  enough, and it holds everywhere a year is totalled.
- Also define a "2026 season" ending the day before: fixes the boards, but Wrapped and the recap still
  offer the plain year with the extra nights in it.
- Store a season on each session: a migration and writes to history, against D-004.

## Behaviour
- Applies to standings, charts, player card, recap, Wrapped and the night summary's ranks.
- A past year's streaks and belt stop where its season does: the day before a season that runs over
  31 December.
- When seasons cover all of a year's nights, asking the recap or Wrapped for that year gives the season
  that ends in it. Otherwise the December 2027 Wrapped banner would find nothing.
- With no period given, Wrapped opens on the latest year played. A season counts as the year it ends in,
  and not before that year begins: 28 December 2026 still opens on 2026.

## Constraints
Computed on read. No migration, no writes to sessions. Settlement logic untouched.

## Tasks
1. Server: `seasonRules` predicates, then recap, Wrapped, player stats (`?year=`) and night summary.
2. Client: `yearWindow` takes the group's seasons; standings scope and player stats use it.
3. Full suite, docs.
