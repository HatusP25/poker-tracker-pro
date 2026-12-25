# Hand Odds — design

**Date:** 2026-12-24 · **Status:** built · **Decision:** D-012

## Why

When a big hand happens, everybody turns their cards over and argues about who is winning. The app
is already open on somebody's phone on the live screen. It should settle the argument, show the
percentages move street by street like on TV, and roast whoever got unlucky.

## What

A **Hand odds** strip on the live session screen opens a full-screen panel (a dialog on desktop):

1. Tap the players in the hand, two or more, from those still at the table.
2. Enter each player's two cards, then the board as it is dealt.
3. As soon as every hand is known, each player shows their chance of winning. It updates on the
   flop, turn and river.

Each player also shows their current hand ("Two pair, aces and kings") and, on the flop and turn, how
many next cards would put them ahead. A street-by-street table keeps the whole swing. One line on top
tells the story and roasts the loser.

## Rules

- **Cards-up only.** There are no odds until every player in the hand has two known cards. There is
  no "me against unknown hands" mode: at a table with money on it, that is a cheating aid.
- **Exact, not simulated.** Every possible runout is counted, so the same hand always gives the same
  number. The headline is pot share (a win counts 1, an n-way split 1/n). Splits are shown when
  they matter.
- **0% and 100% mean certainty.** Anything short of that reads `<0.1%` or `>99.9%`.
- **An incomplete flop is not a street.** With one or two flop cards in, the pre-flop odds stay up.
- **Nothing is stored** and no API is called. The hand survives closing the panel, not leaving the page.
- **Viewers can use it too**, since it changes nothing.
- Texas Hold'em only, up to 10 players.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Exact count in the browser, in a Web Worker (chosen)** | No server load, works on bad wifi; worst case is ~1.7M boards, so it must run off the main thread |
| Monte Carlo in the browser | Simpler, but the number wobbles between identical hands, which starts arguments |
| Server endpoint | Puts CPU-heavy work on the single production box for something the phone can do |
| npm odds library | A dependency for ~150 lines of testable maths; the popular ones are slow or unmaintained |

| Placement | Trade-off |
|---|---|
| **Panel opened from the live screen (chosen)** | One tap away; the standings stay uncluttered |
| Always-open card on the live screen | Card entry needs the whole phone; pushes the standings down |
| Its own page | One more nav entry (D-008), and leaves the live night. Added as well on 2026-12-25, as `/odds` |

## Card entry

A 52-card grid gives ~26px targets on a phone. Instead: a pad with 13 ranks and a delete key (two rows
of seven) above four suits. Rank, then suit, and the cursor moves to the next empty slot. Cards already
in play cannot be picked again. Any slot can be tapped to correct it.
A line above the pad says whose card is next, and Undo brings back a hand cleared by mistake. On a
keyboard, typing `a` then `s` enters the ace of spades.

## Not in this version

Omaha, folded (dead) cards, saving hands to the night (see BACKLOG F-13).
