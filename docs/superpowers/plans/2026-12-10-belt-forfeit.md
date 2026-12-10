# Belt Forfeit Implementation Plan

**Goal:** The belt passes to the night's biggest winner when its holder misses three nights in a row.

**Architecture:** One change in the pure `computeBeltLineage`; two new fields on `BeltReign`, mirrored
in the client types; copy changes wherever a title change is announced. No schema change.

**Spec:** [2026-12-10-belt-forfeit-design.md](../specs/2026-12-10-belt-forfeit-design.md)

## Review focus

- Holder returns after two misses: the count resets.
- Nobody in profit on the third missed night: the holder keeps it, and the next miss still forfeits.
- Nights with no active players never count as missed.
- Forfeit copy never claims the old holder was beaten.

### Task 1: the rule
- [x] Failing unit tests in `banterService.test.ts`, integration test in `banter.test.ts`
- [x] `BELT_FORFEIT_AFTER = 3` and the rule in `banterService.ts`; types in `server/src/types/banter.ts`
- [x] Correct the now-stale `dropEmpty` comment in `activeRoster.ts`

### Task 2: the copy
- [x] Failing tests for `deriveBeltLine`, `beltSummary` and `buildBeltCardScene`
- [x] Types, then `beltLine`, `pulseCopy`, `LastNightHero`, `BeltPanel`, `BeltCard`, `shareCard`

### Task 3: docs and the full suite
- [x] CHANGELOG, WORKLOG, DECISIONS (D-011), DOCS
