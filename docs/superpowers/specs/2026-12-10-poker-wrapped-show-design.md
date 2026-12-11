# Poker Wrapped: the show

**Date:** 2026-12-10 · **Status:** approved to build ("just dive in"; "make it look best on my
personal Mac, dependencies are fine")

## Intent

A year-in-review for the poker group in the spirit of Spotify and YouTube Wrapped: full-screen,
animated, one reveal at a time. Primary screen is the owner's 14" MacBook Pro (M3 Pro, 1512×982pt
@2x, 120 Hz), played full-screen. It must still work on a phone, because links get shared.

## Goals

- A show, not a dashboard: auto-advancing slides, one idea each, with a build-up to the champion.
- One memorable device: **480 3D poker chips** persist across the whole show. They pour, spell
  numbers and names, stack into charts, topple, and turn gold. Everything else stays quiet.
- **Two shows.** The group's Wrapped plays first. Its last slide is the roster, and picking a
  player opens that player's own shorter Wrapped at its own link. No login.
- A link that opens the show directly, without picking a group first.

## Non-goals

- No persisted state, no schema change (D-004). No $/hour or variance metrics (D-002), no debts
  (D-001). 

## Approaches considered

| Approach | Trade-off |
|---|---|
| CSS-only story cards | Tiny, but looks like every other Wrapped clone. Rejected. |
| Motion library + 2D SVG | Good polish, flat. Rejected once dependencies were allowed. |
| **GSAP timelines + three.js + Rapier physics** | ~1 MB, loaded only on `/wrapped`. **Chosen.** |

## Data

`GET /api/stats/groups/:groupId/wrapped?year=2026` or `?seasonId=…`; with neither, the most recent
year that has nights. Pure rules in `server/src/services/wrappedRules.ts`, fetching in
`wrappedService.ts`. Facts only, the client owns the copy (D-007). Active roster only for player
callouts, night totals stay whole (D-010), completed sessions only (D-006). Year bounds are UTC,
matching how session dates are stored.

## Slides

**Group** (`/wrapped/:groupId`): intro → nights → the year as a drum solo → pot → rebuys ("last one")
→ best night → everybody point → worst night (the tower freezes mid-fall) →
rivalry → belt → champion, counted out in the dark → flashback (the race, rewound) → last place's ten
chips (big screens only) → the charges (everyone roasted, one at a time) → total take → the deck → credits → your seat, with a QR code made of chips.

The champion is kept back until the lights come on, so nothing before it may give the ending away.

**Personal** (`/wrapped/:groupId/:playerId`): your name in chips → nights → your year in money →
best and worst night → nemesis and favourite opponent → your card, with a share image.

A slide whose data is missing is left out rather than shown empty.

## Controls

← → / space / click edges, `P` or hold to pause, `F` full screen, `M` mute, `Esc` exit. Chip sounds
are synthesised; the soundtrack is four mixes of one eight-bar loop. Under `prefers-reduced-motion`, physics and auto-advance are off and every
slide lands on its final frame. Without WebGL the slides still play over a plain felt.

## Entry points

A "Play" button on the Insights Poker Wrapped section and a December/January dashboard banner.
Both routes take `?year=…` or `?season=…` and sit outside `AppLayout`.
