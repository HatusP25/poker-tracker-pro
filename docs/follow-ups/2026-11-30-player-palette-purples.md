# Follow-up: three player colours are too close to tell apart

**Created:** 2026-11-30
**Status:** Open / not started
**Owner:** unassigned (safe to pick up cold)
**Triggered by:** Design review of the Race for #1 chart (top-5 rework, 2026-11-30).

---

## Problem

`PLAYER_PALETTE` in `client/src/lib/viz/playerColor.ts` has three hues within ~52° of each other:

| slot | colour | hue |
|------|--------|-----|
| indigo | `hsl(239 84% 74%)` | 239° |
| purple | `hsl(270 95% 75%)` | 270° |
| magenta | `hsl(291 91% 73%)` | 291° |

All three are light, saturated and similar in lightness, so on the dark surface they read as "a purple".
Seen on Insights: in a 12-player test group, Nico (purple) and Juli (indigo) were hard to tell apart.
In an 8-player group, Tomi and Rami (purple vs magenta, 21° apart) were worse.

## What was already done

The Race for #1 no longer depends on colour: lines are named at their right end and tapping a name
isolates that line. Other charts (MoneyRaceChart, player comparison, legends, avatars, chips) still
match by colour.

## Suggested fix

Swap one or two of the three for hues the palette doesn't use yet (e.g. a teal around 165°, or a red-free
warm rose that stays clear of the loss colour at 345–20°). Keep lightness about the same so no player looks
"louder". Update the `--player-N` mirrors in `client/src/index.css` too (a unit test enforces that they
match). Players are assigned by hash, so a swap recolours whoever is in that slot: tell the group.

## Done when

No two palette entries are closer than ~35° in hue at similar lightness, the CSS mirror test passes, and
Insights/Stats charts are checked visually on a group with 9+ players.
