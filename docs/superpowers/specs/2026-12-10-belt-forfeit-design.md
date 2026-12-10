# The Belt: show up or lose it — Design Spec

**Date:** 2026-12-10
**Status:** Approved by user (option 1, three nights, applied to the full history)
**Amends:** the belt rule in [2026-07-12-banter-pack-design.md](2026-07-12-banter-pack-design.md)

## Why

The belt was only at stake when the holder played. A guest who won it once and never came back
held it forever, and kept earning "nights held" while absent.

## The rule

- Head-to-head is unchanged: when the holder plays, whoever out-profits them by the most takes it.
- **New:** when the holder misses **three nights in a row**, the biggest winner of that third night
  takes the belt. Playing any night resets the count.
- If nobody who counts finished that night in profit, the holder keeps it and it stays up for grabs
  on the next night they miss.
- Tie-breaks are unchanged: profit, then fewest rebuys, then name.
- "Nights held" counts only nights the holder played.
- It applies to the whole history. The belt is computed on read, so no stored data changes.

A missed night is a completed, non-deleted session with at least one active player and without the
holder.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Forfeit after three misses (chosen)** | Also covers a regular who quits; the belt can idle two nights |
| Regulars only (minimum nights to hold it) | A newcomer who beats the champ gets nothing; a regular who quits still freezes it |
| At stake every night | Duplicates Shark of the Night; absent champs lose without playing |

## API

`BeltReign` gains two fields:

- `wonByForfeit: boolean` — the previous holder lost it by not showing up, so copy must not say
  they were beaten. `takenFromPlayerName` is still the previous holder.
- `missedInARow: number` — consecutive nights this holder has missed, 0 when they played the last one.

## UI

Every place that says "took the belt from X" gets a forfeit wording. The Belt card states the rule
and, when the holder is missing nights, how many. No new components.
