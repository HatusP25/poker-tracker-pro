# Decision Log

Standing product and architecture decisions. Append a new entry when a decision is made or
reversed; don't silently contradict an existing one — supersede it explicitly. Agents should read
this before proposing features so we don't re-litigate settled calls.

Format: `D-NNN — Title (date, status)` then Context / Decision / Consequences.

---

## D-001 — This is a home-game app, not a debt tracker (2026-06-19, accepted)

**Context:** When exploring feature gaps, a cross-session "who owes whom" ledger (carrying unsettled
balances between nights, payment status over time) looked high-value on paper.

**Decision:** Rejected as a product direction. The app is a *fun, social home poker game app* for a
recurring friend group. It is explicitly **not** a debt/collections tracker. Per-session settlement
calculation stays; an optional *per-session* paid/pending status is acceptable (see BACKLOG P1), but
balances do **not** persist across sessions into a running ledger.

**Consequences:** Backlog and Insights are framed around story/bragging-rights, not money owed.
Don't add cross-session debt features without reversing this entry.

---

## D-002 — No grinder/bankroll metrics ($/hour, variance) (2026-06-19, accepted)

**Context:** `startTime`/`endTime` are captured, so $/hour, hourly win rate, and variance/std-dev
were natural "performance analytics" candidates.

**Decision:** Rejected. These are serious-poker/bankroll-management metrics that don't resonate with a
casual home game. The user explicitly disliked the $/hour direction.

**Consequences:** "Performance analytics" for this app means social/competitive storylines (records,
rivalries, form, season recap), not efficiency metrics. Time fields remain stored but unused for $/hr.

---

## D-003 — Insights is a separate area from Analytics (2026-06-19, accepted)

**Context:** The four Insights modules could have been bolted onto the existing `/analytics` page.

**Decision:** Built a dedicated `/insights` area instead. `/analytics` is the *data toolbox* (filter,
compare, drill into numbers); `/insights` is the *story* (records, rivalries, momentum, recap).

**Consequences:** Existing Analytics charts were left untouched. Insights modules are independent,
read-only cards under `client/src/components/insights/`. New chart styling lives in a shared layer
intended to be reusable by Analytics later if desired.

---

## D-004 — Insights is additive & derived; no schema changes (2026-06-19, accepted)

**Context:** Records/rivalries/form/season could have introduced new tables (e.g. stored badges).

**Decision:** All Insights data is computed on read from existing models (`Session`, `SessionEntry`,
`RebuyEvent`, `Player`). No migrations; nothing touches money/settlement logic.

**Consequences:** Zero deployment/data risk for the feature. Computations are pure functions over
fetched rows (`insightsService.ts`), unit-testable without a DB. If a future feature needs persistence
(e.g. stored achievements), that's a new decision.

---

## D-005 — Deployment & workflow discipline (pre-existing, documented 2026-06-19)

**Context:** `main` auto-deploys to Railway production on push.

**Decision:** Never work on `main`; always branch. The full suite (unit + integration + e2e +
typecheck) must be green before any merge/push. Pushing `main` is a production deploy and requires
user confirmation.

**Consequences:** Codified in [CLAUDE.md](../CLAUDE.md) §2. CI enforces the suite on every PR/push.

---

## D-006 — Statistics count only completed sessions (2026-08-31, accepted)

**Context:** An in-progress session stores `cashOut = 0` for everyone still at the table. Nothing in
the stats path filtered on `status`, so the moment a live night started, every player at it appeared
as a catastrophic loss in the leaderboard, player stats, dashboard, streaks, trend, records,
rivalries, form and the season recap. Only `banterService` filtered correctly.

**Decision:** A session counts towards statistics only when it is `status = 'COMPLETED'` and not
soft-deleted. `COMPLETED_SESSION_FILTER` in `server/src/services/statsRules.ts` is the single
definition, applied in SQL by every group-history query.

**Consequences:** A live night is invisible to every aggregate surface until it is ended, which is
the only honest reading of a night with no results yet. Single-session endpoints
(`/stats/sessions/:id/stats`, `/stats/sessions/:id/balance-check`) are deliberately exempt — they
are asked about that one session, and the live table depends on the zero-sum check. Any new
group-history query must use the shared filter rather than re-deriving it.

---

## D-007 — Every player gets a story, and the server scores it (2026-08-31, accepted)

**Context:** Every headline metric in the app was a superlative exactly one person owned. A player
down $60 across 20 nights opened the app and found nothing about themselves.

**Decision:** The server derives a catalogue of per-player angles (rivalries, attendance, droughts,
splits, rebuy dollars, departures, night ranks, form) and scores them for specificity, evidence and
recency, returning the best few as **structured facts**. The client owns every word of the copy; the
server never returns prose. Losing/absent angles are weighted as highly as winning ones, and a
guaranteed career fallback means the list is never empty.

**Consequences:** New angles are added to `anglesRules.ts` with a weight, a strength function, a
minimum sample and a family; the family dedupe keeps the returned set from repeating itself. Because
the payload is facts rather than sentences, tone and wording stay a client concern and can change
without a server deploy.


## D-008 — The stats hub narrows, but does not reverse, D-003 (2026-08-31, accepted)

**Context:** D-003 split the app into `/analytics` (a data toolbox) and `/insights` (the story). In
practice the toolbox spread across four pages — Dashboard, Rankings, Analytics and the player page —
with enough overlap that "biggest win" appeared four times under three different definitions, three
separate components drew a cumulative-profit line, and five drew a streak. "Where do I find X?" had
no answer because X was in three places.

**Decision:** The toolbox stops being its own page and becomes `/stats`, a hub of four routed tabs
(Standings, Trends, Rivals, Player). `/rankings`, `/analytics` and `/players/:id` redirect into it,
so existing links, bookmarks and e2e deep-links keep working. **Insights stays a separate area and
does not absorb the charts** — D-003's actual intent, the separation of story from toolbox, is
preserved. The Dashboard stops being a fourth copy of the toolbox and becomes a home screen.

**Consequences:** The tab lives in the URL, so it is linkable and survives a reload. A new numeric
surface belongs in a hub tab, not a new top-level route. The nav has one Stats entry instead of two,
which is also what let the eight-item header stop overflowing at 1440px.

## D-009 — Player colour is assigned across the roster, not hashed per player (2026-08-31, accepted)

**Context:** Player identity colour was a hash of the player id against a nine-hue palette. With five
players that collides about three times in four, and it did: two of five shared a hue in every chart,
chip and avatar. Charts that used `assignPlayerColors` over their own subset also disagreed with
chips that used the raw hash, so one player could be two colours on a single screen.

**Decision:** The roster is registered once at the layout level and `playerColor(id)` reads that
assignment, falling back to the hash for anyone outside the current group (a departed player still
in the history keeps a stable colour). Each player still starts from their hashed preference and only
moves if it is taken, so adding a member rarely disturbs anyone else.

**Consequences:** Colour is group-scoped, not global — the same person in two groups may differ, which
is the right trade for never colliding inside the group people actually look at. Past nine players the
palette is exhausted and colours repeat by design; inventing a tenth hue would collide with the
profit/loss semantics the palette deliberately avoids.

---

## D-010 — Deactivated players are invisible on derived surfaces (2026-09-07, accepted)

**Context:** `Player.isActive` was a roster flag, not a visibility flag. It gated the picker for new
sessions and nothing else. Deactivated players kept a place in the standings, in group records, in
season recaps, in the rivals grid and in every player's story angles — and, because the belt only
changes hands when the holder is beaten on a night they play, a deactivated player could hold The
Belt permanently. Root cause was architectural: the rule functions read `SessionEntry` rows and join
only `player.name`, so `isActive` was never in scope.

**Decision:** a deactivated player is **absent from every derived surface** and **fully present in
every record of a night that actually happened**. Four sub-decisions:

- **D-A — session records stay whole.** Session detail, entries, settlements and pot totals are
  unchanged. Those `SessionEntry` rows are load-bearing: `settlementService` validates buy-ins equal
  cash-outs, so hiding them would make past nights fail zero-sum. Deactivation is an aggregate-level
  concept, not a data-level one.
- **D-B — night-level totals stay whole.** Pot size, players-per-night, average session size and the
  group's night count describe *the night*, not the roster. Only per-player callouts go active-only.
- **D-C — fully retroactive.** Derived surfaces compute as if the player never played. Accepted cost:
  a completed season's story can change. Chosen over a "current standings only" split for one rule
  and one filter point rather than a per-surface policy.
- **D-D — the session summary splits by rule.** The three cross-night rules filter *both* of their
  inputs, so the ranks they quote match the standings. Highlights, night titles, player count and pot
  keep the whole entry list.

**Consequences:** No schema change and no persisted derived state, consistent with D-004 — everything
is computed on read, so reactivating restores every surface exactly. The behaviour lives in one pure
function, `filterRowsToActive` (`server/src/services/activeRoster.ts`); every `compute*` rule kept
its signature and its tests.

Two deliberate exceptions on the client. The **Players tab** stays unfiltered — it is where players
are managed. **`AppLayout`'s roster stays unfiltered** because it feeds the colour registry from
D-009: colours are assigned across the whole roster, so filtering it would re-shuffle or strip the
colour of a deactivated player on the historical session detail that D-A says must not change.

The filter's `dropEmpty` option exists for one genuine conflict between D-B and the belt. A night
only departed players attended empties out; `computeBeltLineage` must not see it (it banks
`nightsHeld` before checking attendance, so it would award a free reign defence), while the angles
engine must (it is the denominator for every attendance rate).

Full design: [docs/superpowers/specs/2026-08-24-deactivated-player-visibility-design.md](superpowers/specs/2026-08-24-deactivated-player-visibility-design.md).

---

## D-011 — The Belt is forfeited after three missed nights (2026-12-10, accepted)

**Context:** The belt was only at stake when its holder played. A guest who won one night and never
returned held it indefinitely.

**Decision:** Head-to-head succession stays. In addition, a holder who misses three nights in a row
loses the belt to that third night's biggest winner. If nobody finished in profit, it stays up for
grabs on the next missed night. "Nights held" counts only nights the holder played. The rule applies
to the whole history.

**Alternatives rejected:** a minimum number of nights before a player can hold it (a newcomer who
beats the champ gets nothing, and a regular who quits still freezes it); putting it at stake every
night (duplicates Shark of the Night).

**Consequences:** Past reigns recompute; no stored data changes (D-004). D-010's reason for dropping
emptied nights from the belt changes: such a night would now count as missed, rather than inflate
`nightsHeld`.

Full design: [docs/superpowers/specs/2026-12-10-belt-forfeit-design.md](superpowers/specs/2026-12-10-belt-forfeit-design.md).

---

## D-012 — Hand odds are cards-up only and never saved (2026-12-24, accepted)

**Context:** The live screen gained an odds calculator for big all-in hands. Most calculators also
offer "my hand against unknown opponents".

**Decision:** Odds appear only once every player in the hand has two known cards. There is no
unknown-hands mode, because during a real-money hand that is help the rest of the table doesn't have.
The maths is an exact count in the browser, not a simulation, and nothing is stored or sent.

**Consequences:** It is a spectator toy for showdowns, in line with D-002, not a study tool. Saving
a hand to the night would be a new decision (see BACKLOG F-13). Texas Hold'em only.

**Amended 2026-12-25:** the calculator also has its own page, `/odds`, at the user's request. It is a
tool rather than a statistic, so it is a top-level route and not a Stats tab (D-008). The cards-up and
never-saved rules apply there too.

**Amended 2026-12-27:** hands can now be saved to a live night. See D-017.

Full design: [docs/superpowers/specs/2026-12-24-hand-odds-design.md](superpowers/specs/2026-12-24-hand-odds-design.md).

---

## D-013 — The current season is derived, and competitive surfaces default to it (2026-12-25, accepted)

**Context:** The group plays yearly seasons, but almost every surface defaulted to all-time, so 2027
would have been added on top of 2026.

**Decision:** The current season is the group-defined season covering today, else the calendar year.
Standings, Trends over time, the Race for #1, Home balances, player balance/record/arc and the night's
standings default to it. Records, achievements, rivalries, stories, streaks and **The Belt** span
seasons; the group's champion carries the belt into the new year.

**Alternatives rejected:** creating each season by hand (someone has to remember); archiving the old
year (endangers the history).

**Consequences:** No stored state (D-004): the turn of the year needs no job or deploy. "Today" is the
viewer's clock; a night's season comes from its stored date. Any new competitive surface should use
`useSeasonScope`.

Full design: [docs/superpowers/specs/2026-12-25-automatic-seasons-design.md](superpowers/specs/2026-12-25-automatic-seasons-design.md).

---

## D-014 — Poker Wrapped may spend bytes the rest of the app may not (2026-12-10, accepted)

**Context:** The app has kept a tight dependency budget (no animation library, Recharts kept off the
home route). Wrapped was asked to look amazing on a MacBook Pro, with dependencies allowed.

**Decision:** GSAP, three.js, the Rapier physics engine, a QR encoder and about 1.4 MB of music are
allowed, **on the `/wrapped` routes only**. It is lazily loaded and watched once or twice a year. Nothing outside
`client/src/components/wrapped/` and `pages/Wrapped.tsx` may import them.

**Consequences:** The rest of the app keeps its budget: everyday screens still use CSS and the small
hand-written helpers. Wrapped computes on read like every other surface (D-004), shows active
players only (D-010), and leaves all copy to the client (D-007).

---

## D-015 — Wrapped's roast may swear (2026-12-10, accepted)

**Context:** The owner asked for a properly funny section, "banter between friends", with cursing.

**Decision:** The charges section (`client/src/lib/wrapped/roast.ts`) swears freely. Two limits: every
charge must be true, quoting the numbers that earned it, and it goes after how somebody plays poker
and nothing else. Everyone is charged, the champion included, so nobody is singled out.

**Consequences:** Anyone who opens a group's Wrapped link sees the language; there is no clean mode.
Copy elsewhere in the app stays as it was.

---

## D-016 — Poker Wrapped is released by hand, per group (2026-12-25, accepted)

**Context:** The owner wants Wrapped live in production but unseen until they show it to the group.

**Decision:** A per-group switch in Settings, off by default. It is one additive column holding
something a person decided, so it fits D-004. The show's own numbers are still computed on read.

**Consequences:** This hides a surprise; it is not access control. The app has no logins, so anyone in
Editor mode can press the switch or preview the show. The older recap card on Insights stays visible.

---

## D-017 — Hands can be saved to a live night, by a person (2026-12-27, accepted)

**Context:** The hands put into the odds calculator are the night's best stories, and D-012 threw them
away.

**Decision:** An editor can save a finished hand to a night in progress. `saved_hands` holds what only
people know: the cards, when the money went in, and optionally the pot. Winners, odds, the line under
the hand and the Hand of the Night are worked out on read (D-004). When the money went in is always
asked, never guessed.

**Alternatives rejected:** saving every hand automatically (keeps tests and typos, and can't know about
the all-in); the session's `notes` field (mixes data with the user's text).

**Consequences:** Replaces the "never saved" half of D-012 for live nights. Its cards-up rule stands, and
`/odds` still saves nothing. The pot is a label: it never enters buy-ins, cash-outs or settlements.
Luck stats across a season would rest on hand-picked hands, so they are banter and not a measure of skill.

Full design: [docs/superpowers/specs/2026-12-27-saved-hands-design.md](superpowers/specs/2026-12-27-saved-hands-design.md).

---

## D-018 — A night belongs to one season (2026-12-28, accepted)

**Context:** The group starts 2027 on 28 December 2026. D-013 made that the current season, but the
calendar year still counted every night to 31 December, so one night could decide two seasons.

**Decision:** A calendar year leaves out nights a group-defined season covers, everywhere it is totalled.
Its streaks and belt stop the day before a season that runs over New Year. When seasons cover all of a
year's nights, that year's recap and Wrapped are the season that ends in it.

**Alternatives rejected:** also defining a season for the old year (Wrapped and the recap still offer the
plain year); storing a season on each session (writes to history, against D-004).

**Consequences:** Refines D-013. Adding or removing a season changes the year's totals at once. New
queries for a year must use `isYearNight` (server) or `yearWindow` with the group's seasons (client).

Full design: [docs/superpowers/specs/2026-12-28-one-night-one-season-design.md](superpowers/specs/2026-12-28-one-night-one-season-design.md).

---

## D-019 — The prize pool is counted, not collected (2026-12-28, accepted)

**Context:** The owner wants the 2027 season to end with something to win: every $10 bought in adds $0.50 to a
pool that buys a trophy and pays first, second and third.

**Decision:** The contribution is paid **on top** of the buy-in ($10.50 handed over, $10 in chips). It is
charged on the night's total, rebuys included, and part of a ten counts as a whole one. One
row per year stores the settings; the total, the ranking and the prizes are computed on read (D-004).
To be paid, a player needs a third of the pool's nights. Ties share the prizes of the places they
occupy. A deactivated player's contributions stay in the pool, but they cannot place (D-010).

**Alternatives rejected:**
- *Store each contribution as a payment.* It would show who paid, but it has to be kept in step with
  every buy-in edit and drifts towards the ledger D-001 rejects.
- *Type in a total each night.* Easy to forget or get wrong.

**Consequences:** This does not reverse D-001: the contribution is settled on the night and nothing is
carried over. The app moves and holds no money, tracks nobody's payment and assumes the cash was
collected; someone in the group keeps it. Editing, reopening or deleting a night moves the pool, a
finished year's included. Settlements, profit, the zero-sum check and statistics never see the
contributions.

## D-020 — A season can be decided by points, with a leader to hunt (2026-12-29, accepted)

**Context:** The owner wants the season to be a race, like a football league, instead of a sum of money won.
One huge night should not decide the year, and the lead should change hands.

**Decision:** Each season is decided by money or by points (`Season.scoring`). On points, a night with N
players pays N to first, one fewer for each place below and 1 to last; level results share the average of
their places. From the season's 11th night, everyone who finishes above the season's leader earns 1 extra
point, if the leader plays. Level on points, more nights won and then more money decide. Points are computed on read (D-004)
by one set of functions, and every screen that names a season's leader uses them. A prize pool follows the
season its first day falls in. Existing seasons stay on money; a new one copies the latest one's choice.

**Alternatives rejected:**
- *Split the year into quarters, or drop each player's worst nights.* More rules to explain; the owner wants
  every night to count.
- *Store the points of each night.* Correcting an old night would leave wrong points behind it.
- *Switch by a fixed date in the code.* It would change every group.

**Consequences:** Turning up matters most: a missed night earns 0 and last place still earns 1. A big table
is worth more than a small one. Correcting, adding or deleting an old night recounts the season from there,
so later hunt points can move. Switching a season recounts all of it, and switching back restores the money
ranking. Deactivating a player hides them and moves nobody else's points. Money, settlements, The Belt,
records, rivalries and streaks never see points.

---

## D-021 — A season has no Wrapped until it is over (2026-12-29, accepted)

**Context:** After the 2027 season's first night, Wrapped on Insights opened on it and crowned a champion.
The owner wants only 2026 there for now.

**Decision:** A group-defined season gets its show, its links and its Insights recap once its last day is
over. Until then the server refuses the show, preview included, and the pickers leave the season out. The
release switch (D-016) still applies on top.

**Alternatives rejected:** a release switch per season (one more thing to remember every year).

**Consequences:** Calendar years without a season keep working as before, open while they run. Moving a
season's last day into the past opens its Wrapped at once. Standings, the Race for #1 and the recap
endpoint still follow the running season.

---
