# Automatic seasons — design

**Approved by the user 2026-12-25.** On 1 January 2027 the race starts over, without losing 2026.

## Why
The group plays in yearly seasons, but almost every surface defaulted to all-time, so 2027 would
have been stacked on top of 2026.

## Approaches
- **Derived current season (picked).** A group-defined season covering today, else the calendar year.
  Nothing to set up, no schema change, nothing written; works for 2028 too.
- Create "2027" by hand in Settings: must be remembered yearly, and surfaces still default to all-time.
- Archive or wipe 2026: endangers the history.

## Behaviour
| Starts over each season | Stays career-long |
|---|---|
| Standings and podium | Hall of Fame |
| Home: top of the table, your balance | Achievements |
| Race for #1, Money Race and the other Trends-over-time charts | Rivalries |
| Player card: balance, record, arc | Stories, streaks, form |
| "Standings after this night" | The Belt (user's decision: the champion carries it over) |

- Surfaces on the left offer past seasons and all-time, except Home and the night summary.
- Before a season's first night: say it is about to start and name last season's champion. Poker
  Wrapped stays on the last season that has nights.
- A night belongs to the season of its stored date, so New Year's Eve counts for the old year.
- The rollover follows the viewer's clock, not the server's (UTC), which turns over hours early.

## Constraints
No migration, no writes to existing data (D-004). Settlement logic untouched.

## Builder's calls
- A calendar year is offered in pickers only when some night in it is outside every custom season.
- "Last season's champion" comes from the Poker Wrapped recap, so there is one definition.
- The current streak is counted across the season boundary; it stops at the end of a past season.
- "Made it to top 3" is not awarded on a season's opening night, when everyone would earn it.
