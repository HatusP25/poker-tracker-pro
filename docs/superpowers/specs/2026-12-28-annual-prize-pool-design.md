# Annual prize pool — design

**Approved by the user 2026-12-28.** Nothing is built yet.

## Why
Dylan wants the 2027 season to end with something to win. Every buy-in puts $0.50 into a pool that
buys a small trophy and pays first, second and third at the end of the year.

## Decided by the user
- $0.50 per buy-in, across the year. It is paid **on top**: a player hands over $5.50 and gets $5 in chips.
- Prizes go to first, second and third, and there is a trophy.
- To win, a player must have played **a third of the year's nights**.

## Goals
- Anyone can see how much is in the pool and who would win it today.
- On the night, the table can see what each player owes the pool.
- Correcting an old night corrects the pool by itself.

## Non-goals
- Tracking who has paid, or carrying an unpaid contribution to another night (D-001).
- Moving or holding money. A person in the group keeps the cash; the app only counts.
- Adding the pool to share cards, the WhatsApp message or Poker Wrapped.

**It has failed if** contributions change a player's profit, the settlement or the zero-sum check,
or if any 2026 night changes.

## Approaches
1. **Compute from saved nights, store only the settings (picked).** Cannot go stale when a night is
   edited, reopened or deleted. It assumes contributions were collected.
2. **Store each contribution as a payment.** Shows who paid, but must be kept in step with every
   buy-in edit and drifts towards the debt ledger D-001 rejects.
3. **Type in a total each night.** Quickest to build, easiest to forget or get wrong.

The user was told 1 was the pick and carried on with it.

## Rules

### Counting buy-ins
For each player on a night, with `base` = the pool's standard buy-in:

- `units(x) = 1 + deriveRebuyAmounts(x, base).length`, and 1 when `x <= base`.
- Rebuys observed live (`derived = false`) count one each, whatever their amount. The opening buy-in
  is `buyIn - sum(observed)` and counts as `units(opening)`.
- With no observed rebuys, the count is `units(buyIn)`. Derived rows are ignored, since they only
  restate the total.

| Night, base $5 | Buy-ins | Pool |
|---|---|---|
| Opens with $5 | 1 | $0.50 |
| Opens with $10 | 2 | $1.00 |
| Opens with $10, live rebuy of $5 | 3 | $1.50 |
| Opens with $5, live rebuy of $20 | 2 | $1.00 |
| Typed in later as $17 | 4 | $2.00 |

This is separate from `resolveRebuyCount`, whose results must not change. Known limit: a night typed
in later only has a total, so a single $20 rebuy there counts as four.

### The pool total
Sum of buy-ins × contribution over nights that are COMPLETED, not deleted (D-006) and dated within
the pool. It includes players who have since been deactivated: their money is in the pool.

### Who wins
- Ranked by net balance over the pool's dates, active players only (D-010).
- Minimum nights = `ceil(nights / 3)`, at least 1, over all completed nights in the pool's dates.
  During the year it uses the nights played so far, so it rises as the year goes on.
- Players below it are listed with how many nights they are short today.
- The normal Standings keep their own floor, so the two podiums can differ. The card says why.

### Paying out
- Prize money = pool − trophy cost, never below zero. Default split 50/30/20; it must add up to 100.
- Tied players share the prizes for the places they occupy equally. Standings breaks ties by name,
  which must never decide money.
- Work in whole cents; leftover cents go to the highest place.
- With fewer than three qualifiers, the unclaimed prize is shown as unassigned for the group to decide.
- A negative balance can still place. The ranking decides, not whether the player is up.

## Data
One new table, `PrizePool`: `id`, `groupId`, `startDate`, `endDate`, `contribution` (0.50),
`baseBuyIn`, `trophyCost` (0), `firstPct`, `secondPct`, `thirdPct`, timestamps.

- One row per year, so changing 2028 cannot rewrite 2027. Pools in a group may not overlap.
- `baseBuyIn` is copied from the group at creation, so changing the group default later does not
  recount the year.
- The migration only creates this table. No existing row is written.
- **Backups:** export and restore the table and add it to `BACKED_UP_MODELS`, but not to the
  required `V2_ARRAYS`: existing v2 files lack it and must still import. A `replace` restore from
  such a file removes the pool's settings, so validation must warn about that first.

## Server
- `prizePoolRules.ts`: pure functions for counting, total, ranking and payout. Reuses
  `normaliseRange` and the overlap rule from `seasonRules.ts`.
- `prizePoolService.ts`, a controller, and routes under `/api/prize-pools`: list, create, edit and
  delete settings; a pool's standing; one night's contributions (null outside every pool).
- The client displays these figures and never recounts them.
- `settlementService.ts` is not touched.

## Screens (the app's text stays in English)
- **Settings:** a Prize pool card beside Seasons, editable in Editor mode. It defaults to the season
  being set up, and warns that editing an active pool recalculates it.
- **Live night and settlement:** a block apart from the payments, refreshed after every rebuy change.

  ```
  Prize pool · collect $1.50 tonight
  Ana    2 buy-ins   $1.00
  Luis   1 buy-in    $0.50
  ```
- **Standings:** a card for each pool that shares a day with the selected season, oldest first.
  When its dates are not the season's, it says which it counts.

  ```
  2027 prize pool                    $87.50
  1  Ana    +$64   $43.75
  2  Luis   +$31   $26.25
  3  Marta  +$12   $17.50
  Needs 7 of 20 nights · Pedro is 2 short
  ```
  After the end date it reads "Final". It is still computed, so a later correction still shows.

## Testing
- Unit: every row of the counting table, `ceil` at 1/3/4/20 nights, ties, cents, trophy above the
  pool, fewer than three qualifiers, deactivated contributor.
- Integration: settings validation and overlap; editing, reopening and deleting a night moves the
  pool; old and new backups import; settlements and stats are identical with and without a pool.
- E2E: set up a pool, play a live night with a rebuy, see the contribution and the Standings card.

## Rollout
No deadline on 1 January: once shipped, a pool starting 2027-01-01 counts from the first night. The
group must collect the cash from that night. On shipping, record the decision as D-018.

## Builder's calls, for the user to check
Ties share, a negative balance can place, unclaimed prizes stay unassigned, the trophy comes out
first, and contributions are assumed collected.
