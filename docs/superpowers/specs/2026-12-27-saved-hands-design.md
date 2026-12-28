# Saved hands and Hand of the Night — design

**Date:** 2026-12-27 · **Status:** approved 2026-12-27 · **Decision:** D-017 (replaces the "never
saved" half of D-012 for live nights)

## Why

The hands people put into the odds calculator during a night are the ones worth remembering: the big
all-ins. Today they vanish when the next hand starts. Keeping them gives the night its best story, and
later gives the season its luck stats.

## What

On the live screen, once the river is in, the calculator offers **Save hand**.
Saved hands are listed on the live screen and stay on the night's page. A finished night picks one as
**Hand of the Night**.

Goals: save in a couple of taps, see a night's hands, delete one saved by mistake.

Must not happen: a change to buy-ins, cash-outs, settlements or any past night; test hands saved by
accident; a slower or broken live screen.

## Saving

```
Hand odds                                   ×
Bad beat! Beto was 81% before the flop…
-----------------------------------------------
 (cards, board and street table, as today)
-----------------------------------------------
When did the money go in?
[Pre-flop] [Flop] [Turn] [River] [No all-in]
Pot (optional)  $ [      ]
[ Save hand ]
```

- The form takes the card pad's place when the board is full. Tapping any card brings the pad back.
- **When the money went in is required and never preselected.** The calculator cannot know it, and a
  guess would quietly make the story and the later luck stats false. With several all-ins in one hand,
  it is the last one.
- **Pot is optional** and only informative. It must be above zero. A pot larger than the night's total
  buy-ins shows a warning but can be saved, because a rebuy may not be entered yet.
- After saving, the form reads **Saved** and offers a new hand. Changing a card makes it another hand.
- If saving fails, the hand and form stay as they were, with a message and the button ready to retry.
- Only editors see the form. Viewers keep the calculator as it is today.
- `/odds` still saves nothing: it has no night, and it can seat guests.

## Seeing them

One component, **The hands**, on the live screen, the night's page and the settlement page:

```
The hands                               3 saved
-----------------------------------------------
HAND OF THE NIGHT                       $80 pot
Board  K♣ 8♦ 5♠ · 4♥ · 2♣
Hatus  7♦ 6♦   19% → 100%   Straight
Beto   A♠ A♥   81% → 0%     Pair of aces
All in before the flop. Beto got absolutely fucked.
-----------------------------------------------
Sofi beat Carol                       $290  v
All in on the turn · won from 26.9%
(four more like it)
          [ Show all 50 hands ]
```

- Only the Hand of the Night is open. The others are one row each and open on a tap, which is also where
  the delete button is. Five show until "Show all": tried with 50 hands, full cards took 21 phone screens
  and buried the story of the night; this takes one.
- Biggest pots first on a finished night, newest first on a live one.

- Percentages run from the street the money went in to the river. "No all-in" hands start pre-flop.
- With no hands saved, nothing is shown.
- The odds are recounted in the browser from the cards, one hand at a time in the existing worker. The
  cards show at once and the percentages fill in. If counting fails, the cards and pot still show.
- Names come from the server, so a hand still reads correctly if a player leaves the group's roster.
- Editors can delete a hand after a confirmation; deletion is permanent. There is no edit: delete it
  and save it again.

### The line under each hand

The calculator's current line looks at every street, which would be wrong here: being 81% pre-flop is
no bad beat if the money went in on the turn. For a saved hand, only streets **from the all-in onward**
count. Money in on the river gets its own line, since nothing was left to come.

### Picking Hand of the Night

Only on completed nights, and worked out on read:

1. If any hand has a pot, the biggest pot wins.
2. On equal pots, or when no hand has one, the most dramatic wins: the winner with the lowest chance
   when the money went in. "No all-in" hands use pre-flop. Split pots rank last.
3. Still tied: the earliest saved.

## Data

One new table. The migration only creates it; no existing table or row is touched.

| `SavedHand` | |
|---|---|
| `id`, `createdAt` | |
| `sessionId` | cascades only when the night is permanently deleted |
| `board` | text, flop first, e.g. `Kc8d5s4h2c` |
| `seats` | JSON text: `[{ "playerId": "…", "cards": "AsAh" }]` |
| `allInStreet` | `preflop`, `flop`, `turn`, `river`, or null for no all-in |
| `pot` | number or null |

- **Only facts are stored.** Winner, odds, hand names, drama and Hand of the Night are computed.
- Cards are text, not the calculator's internal numbers, so changing the maths never breaks old hands.
- The server puts the flop, each pair and the seats in a fixed order. `sessionId + board + seats` is
  unique, so a retry on bad wifi or two phones saving the same hand yields one row. The second save
  answers "Already saved" and keeps the first one's details.

## API

| | |
|---|---|
| `GET /api/sessions/:id/hands` | the night's hands, newest first, with player names |
| `POST /api/sessions/:id/hands` | 201 when created, 200 when it was already there |
| `DELETE /api/sessions/:id/hands/:handId` | 204; 404 if the hand is not from that night |

- Saving needs a night in progress. Deleting works on live and completed nights, not trashed ones.
- The server rejects anything but 2–10 different players, all from that night, two cards each, five on
  the board, no card twice, a known street, and a positive finite pot or none.
- As everywhere in the app, VIEWER only hides buttons; the server does not enforce it (SECURITY F-06).
- Saving takes a player who has cashed out: they may have played the hand before leaving.
- Writes go through the existing API-key check. The live screen refreshes the list every 30 seconds.

## Backups

Hands are exported and restored. Files made before this change have no hands, so:

- **Merge** accepts them and leaves saved hands alone.
- **Replace** is refused if the group has saved hands, because it would delete them and the file cannot
  bring them back. The message says so and suggests merge.

New exports use version `2.1.0`, where the hands list is required. `2.0.0` files stay valid.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **One table, seats as JSON text (chosen)** | A hand is saved and restored whole; matches how settlements are stored. Per-player questions read all the hands, which is nothing at this size |
| Two tables, one row per seat | Easier to query by player, but more to back up, and a half-restored hand would be possible |
| Inside the night's `notes` (old F-13 idea) | No migration, but mixes data with the user's text and can't be validated |

| How a hand gets saved | Trade-off |
|---|---|
| **A button (chosen)** | One deliberate step; some hands will be forgotten |
| Automatically at the river | Nothing forgotten, but it saves tests and typos, and never knows when the money went in |

## Testing

- Unit: card text both ways, server validation, fixed ordering, the line per all-in street, and the
  Hand of the Night rules, including ties, splits and no pots.
- Integration: save, repeat save, list, delete, each rejection, a trashed night, backup round trip, and
  old-file merge and replace.
- A check that saving and deleting hands leaves entries, rebuys and settlements identical.
- Browser: save a hand in a live night on a phone-sized screen, end the night, see Hand of the Night;
  a viewer sees no save or delete; `/odds` offers no saving.

## Not in this version

- Season stats: unluckiest, luckiest, all-in record, worst bad beat. They need hands first, and would
  wait for about five all-ins per player. "No all-in" and river all-ins would not count towards luck.
- Adding hands to a past night, editing a hand, side pots, running it twice, hands that end before the
  river, and the hand in the WhatsApp message or share image.
