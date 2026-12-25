# Automatic Seasons Implementation Plan

**Goal:** Competitive surfaces default to the current season and roll over on their own.
**Architecture:** Pure rules in `client/src/lib/season.ts`; a `useSeasonScope` hook and one shared
`PeriodSelect`. The server gains a season window for night rankings and optional `from`/`to` on player stats.
**Spec:** [design](../specs/2026-12-25-automatic-seasons-design.md)
**Constraints:** no migration; commit only when the full suite is green (user's rule), so one commit at the end.

## Review focus
- 31 Dec 23:59 vs 1 Jan 00:00 local; a UTC-midnight 1 Jan night west of UTC.
- A custom season that spans or ends at New Year.
- A season with no nights yet, and a brand-new group with none at all.
- Seasons loading after the first render must not pin the wrong default.
- A player with no nights this season but a long career.

## Tasks
- [x] 1. `lib/season.ts`: `currentPeriod`, `listPeriods`, `latestPlayedPeriod`, `inWindow` (unit tests)
- [x] 2. Standings `year` scope + career streak; Standings, Trends and Race for #1 default to the season
- [x] 3. Home and player card; `GET /stats/players/:id/stats?from&to`
- [x] 4. `seasonRangeFor` (server); night rankings within the night's season
- [x] 5. Poker Wrapped default and season kickoff message; UTC year bounds
- [x] 6. e2e with a fake clock, full suite, docs
