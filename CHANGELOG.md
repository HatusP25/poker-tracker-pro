# Changelog

High-level record of what shipped, newest first. Continuous deployment (push to `main` → Railway
prod), so entries are dated rather than versioned. Add an entry whenever something ships.

> For **engineering detail** (files touched, verification output) of each change, see the detailed
> log at [docs/WORKLOG.md](docs/WORKLOG.md). This file is the summary view of the same events.

---

## [Unreleased]

### 2026-12-29 — Who put it in the pool

- The prize pool card lists what each player has put in over the year, rebuys included, with the buy-ins
  it comes from. Everyone who paid is there, so the list adds up to the pool.

### 2026-12-29 — A season decided by points

- **A season can be decided by points instead of money.** First earns a point for every player at the
  table, each place below one fewer, and last earns 1. Every finished night counts.
- **Hunt the leader.** From the season's 11th night, everyone who finishes above the season's leader earns
  1 extra point. The live night shows who to hunt when the leader is playing.
- Standings, the Dashboard, player cards, the Race for #1, the recap, Poker Wrapped and the prize pool all
  name the same leader. The night's page shows what each player earned.
- Existing seasons stay by money until someone switches them in Settings. A new season copies the latest
  one's choice.
- When the seasons or the points can't be loaded, pages say so instead of ranking by money.
- **A season's Poker Wrapped stays shut until the season is over.** That covers the show, its links and the
  recap on Insights, which stay on the last finished season. Calendar years work as before.
- Long names no longer hide the amounts on a phone or run off the shared images.
- After an update, phones get the new version the next time they open the app, not up to a day later.
- Restoring a backup from before this in replace mode warns that its seasons go back to money.

### 2026-12-28 — A yearly prize pool

- **Buy-ins can add to a pot for the year.** Set it up in Settings: $0.50, unless you change it, for
  each "For every" amount bought in, which starts at the group's buy-in. Rebuys count, and part of an
  amount counts as a whole one. It is paid on top, with a trophy cost and a 50/30/20 split that you can
  edit.
- The live night and the settlement show what each player owes, apart from the payments.
- Standings shows the total and who would be paid today. A player needs a third of the year's nights,
  and ties share.
- The app only counts; someone in the group keeps the cash. A group with no pool sees only the new
  Settings card.
- Backups include pools. A backup without them warns that a replace restore removes the group's pools.

### 2026-12-28 — A season can start before New Year

- **A night counts for one season only.** Add a season in Settings that starts on 28 December and its
  nights no longer count for the old year too: not in the standings, charts, player cards, recap or
  Poker Wrapped.
- Poker Wrapped still opens on the old year until New Year. Once a season covers all of a year's nights,
  that year's Wrapped is the season's.

### 2026-12-27 — Save the big hands, and a Hand of the Night

- **Save hand** appears in the live odds calculator once the river is in. Say when the money went in and,
  if you like, how big the pot was.
- **The hands** of a night show on the live screen, the night's page and the settlement page, with how the
  odds swung and who got fucked. When the night ends, the biggest pot is the **Hand of the Night**; with
  no pots, the longest shot that came in.
- A night with dozens of hands stays short: one row per hand, biggest pots first, and a tap for the cards.
- Saving the same hand from two phones keeps one. Editors can delete a hand.
- Hands are in backups. A "replace" restore from an older file is refused if it would delete hands.

### 2026-12-25 — Poker Wrapped waits for its release

- **The show ships hidden.** Until someone presses "Release it" on the Poker Wrapped card in Settings,
  it has no banner or buttons, and its links only say "Not yet". It can be hidden again at any time.
- **Preview it first** from the same dialog, without anyone else seeing it.
- A phone already waiting on a Wrapped link opens by itself within about ten seconds of the release.

### 2026-12-25 — Hand odds has its own page

- **Odds is now in the menu** (under More on a phone, `G` then `O` on a keyboard), so you can use the
  calculator any time, with no live night.
- Pick players from the group or add guests. Guests exist only on that page, and nothing is saved.

### 2026-12-25 — Seasons start over by themselves

- **On 1 January the race resets to zero; nothing is deleted.** Standings, the money and #1 races, your
  balance on Home, player cards and "standings after this night" now cover the current season. Past
  seasons and all-time are one pick away.
- The current season is the calendar year, or a season defined in Settings when one covers today.
- Before a season's first night, the board names last season's champion, and Poker Wrapped stays on
  last season.
- The Belt, Hall of Fame, achievements, rivalries, stories and streaks carry over.
- **Fixed:** Home's "top of the table" ignored the nights floor, so it could disagree with Standings.

### 2026-12-25 — One error no longer takes down the whole app

- **Fixed:** any drawing error used to leave a blank screen. Now only the part that failed shows a
  message with Reload or Try again, and the navigation keeps working.
- **Hand odds can't take the live screen with it.** If the calculation fails or hangs, it says so and
  offers Try again. Fast edits no longer queue up calculations nobody needs.

### 2026-12-25 — Live screen buttons no longer hidden on phones

- **Fixed:** Rebuy, Add Player and End Session sat underneath the bottom tab bar on a phone. They now
  stay pinned just above it.

### 2026-12-24 — Hand odds on the live screen

- **All in? Tap Hand odds on the live session screen.** Pick who is in, enter everyone's cards, and
  each player shows their exact chance of winning. It updates on the flop, turn and river.
- Shows each player's current hand, the cards that would put them ahead, and how the hand swung
  street by street. One line on top roasts whoever got unlucky.
- Works only with every hand face up, so nobody can use it to cheat mid-hand. Nothing is saved.

### 2026-12-21 — Night standings match the Standings board

- **Fixed:** "Standings after this night" ranked everyone, including players under the nights floor,
  so it could call a player 6th while the Standings board had them 3rd. It now uses the same floor
  and tie-break. Players under the floor read "unranked", and "new" the night they qualify.

### 2026-12-10 — Poker Wrapped, the show

Poker Wrapped stops being a card at the bottom of Insights and becomes a full-screen, animated
year in review.

- **The group's show first.** About three minutes, built out of 480 3D poker chips: they pour onto
  the felt with real physics, spell out the year's numbers, stack into charts, and turn gold to spell
  the champion's name.
- **Now, the charges.** After the champion, every player is charged with something true and
  unflattering (nineteen possible offences, worst saved for last) and stamped GUILTY, which smashes
  their name to pieces. It swears, because the group asked it to.
- **Then everyone's own.** The last slide is the roster. Picking a name opens that player's shorter
  show: nights, money, best and worst, nemesis, and a persona card ("The ATM", "The Ghost") to
  share. Each has its own link, and player pages have a Wrapped button.
- **Links just play.** `/wrapped/…` opens the show for someone who has never used the app.
- **Where to find it:** "Play the show" on Insights, and a Dashboard banner in December and January.
- **A heist-funk soundtrack** that reacts: it goes muffled for the quiet moments, and bursts back in
  on the champion's name. Mixed from GarageBand loops (`client/scripts/mix-wrapped-music.py`; mixes only are committed).
- **Seven big moments:** the year as a drum solo, Everybody Point and the tower frozen mid-fall, a
  podium counted out in the dark, the race rewound, last place throwing chips at the champion's name,
  the crew's combined take of zero, and a QR code made of chips (`/w/:groupId`).
- Podium ties share a place, and the worst-night tower now falls on phones too.
- Arrow keys or click to move, hold or `P` to pause, `F` for full screen, `M` to mute. Honours
  reduced motion, and falls back to plain felt without WebGL.

### 2026-12-10 — The Belt: show up or lose it

- **Miss three nights in a row and you lose the belt.** It goes to the biggest winner of that third
  night. Before, a guest who won it once and never came back kept it forever.
- Beating the champion head-to-head works as before, and playing any night resets the count.
- "Nights held" now counts only nights the champion played.
- Applies to the whole history, so some past reigns change. Recorded nights are untouched.
- The Belt card explains the rule and counts down while the champion is away.

### 2026-11-30 — Insights: the Race for #1 shows the top 5

- **Only the current top 5 get a line.** Every player who had ever played used to get one, so a
  bigger group turned the chart into a tangle with an axis running to #10+. The rest sit below a
  dashed **6+** row, and the legend says "+N others below".
- **Contenders keep their whole history.** On nights a top-5 player was further down, their line
  rests on the 6+ row and climbs off it when they break in. Hovering still shows the real rank
  (e.g. #8).
- **Easier to read with big groups** (after a design review):
  - Each line is named at its right end, so you no longer match lines to the colour legend.
  - Tap or hover a name to follow just that player.
  - The leader's line is drawn on top.
  - The 6+ row is a shaded band. Time a contender spent there is a faint dotted line, so several
    players parked on the floor no longer hide each other.
  - Lines use bump-chart curves.
  - The headline credits a returning leader with all their nights at #1 ("Tomi is back on top · #1
    on 6 of 30 nights").
  - The chart has a screen-reader summary.

### 2026-10-04 — Live session start: editable buy-ins, real default buy-in

- **Buy-in fields can be cleared and retyped.** The start form threw away any keystroke that wasn't
  already a valid amount, so erasing the field to type a custom value did nothing. Buy-ins are now
  kept as typed and validated on Start, with an inline message under any empty/invalid one.
- **The group's default buy-in is used.** The selected group was a snapshot saved in the browser
  when it was picked, so a default changed later in Settings never reached the form (it kept
  showing the old value, typically the $5 creation default). The selected group now refreshes from
  the server.

### 2026-09-14 — Night-level totals really do stay whole (F-14 fix)

F-14 promised that "a six-player night is still a six-player night with the same pot". On three
surfaces it wasn't: deactivation narrows the entry list before the rules run, and those three
summed or counted the entries that were left. A five-handed $100 game read as a three-handed $60
one the moment two of its players left the group.

- **Hall of Fame "Biggest Pot"** and **Poker Wrapped's season total** shrank by the departed
  players' buy-ins.
- **The table-size split** on every player card relabelled historical nights — "5-handed" became
  "3-handed" — so a player's short-handed record changed retroactively when somebody else left.

`filterRowsToActive` now records the night's real pot and seat count on any row it narrows, and the
three rules read those in preference to the entries. Only on rows it actually narrowed: where
nothing was removed the entries are already whole. The dashboard and session-summary paths were
already correct and are untouched.

The same flaw had a second route in. When *every* player on a night has since been deactivated the
row empties out and was dropped entirely, taking the night's pot and the group's night count with
it — a $900 pot hid behind a $20 one, and Poker Wrapped reported one night where the group had
played two. Insights now keeps emptied nights, as the angles engine already did; only the belt
genuinely needs them dropped, because `computeBeltLineage` banks a reign before checking whether
anyone played.

### Tests
+9 server unit (`activeRoster`, `insightsService`, `anglesRules`) and +3 integration on the real
endpoints. Server unit 354 → 363, integration 174 → 177.


### 2026-09-07 — Deactivated players leave the story (F-14)

Deactivating a player only ever stopped them being added to *new* nights. They kept a place in the
standings, owned group records, turned up in season recaps and the rivals grid, carried story angles
on other people's cards — and could hold The Belt forever, because the belt only changes hands when
the holder is beaten on a night they play.

- **Gone from every derived surface**: standings, records, rivalries, form, trends, achievements,
  season recaps, story angles and the co-attendance grid. The belt now passes to the most recent
  active winner instead of freezing.
- **Nights they played are untouched.** Session detail, entries, settlements and pot totals still
  show them, because that money is real and the night still has to balance.
- **Night-level totals stay whole.** A six-player night is still a six-player night with the same
  pot, and it still counts toward everyone's attendance. Only per-player callouts go active-only —
  including the Dashboard's recent-night winner, which now names nobody when no active player played.
- **Fully reversible.** Everything is computed on read, so reactivating restores every surface
  exactly as it was.

The Players tab is the one place they still appear — that is where you manage them. Their own player
card also still opens from there, noting they are no longer on the active roster.

Design and rationale: [D-010](docs/DECISIONS.md).

### 2026-09-01 — The stats restructure

The numbers were right and almost nobody could get anything out of them. Every headline metric was
a superlative exactly one person owned — balance, rank, biggest win, champion — so a player down $60
across twenty nights opened the app and found nothing about themselves. Four pages told the same
story four times: "biggest win" appeared in four places under three different definitions, three
components drew a cumulative-profit line, five drew a streak. And the whole thing looked unfinished,
because `--card` and `--background` were set to the same colour, so every card in the app was the
same shade as the page behind it.

**Every player has a story.** The server now derives a catalogue of per-player angles — rivalries,
attendance, droughts, day/venue/table-size splits, rebuy dollars, early departures, night ranks,
form — scores them for specificity, evidence and recency, and returns the best few as *structured
facts*. The client writes every word. Losing and absent angles are weighted as highly as winning
ones, and a guaranteed fallback means the list is never empty. On the real group, the player who is
down $55 leads with *"Lucho has finished ahead of Muel on 13 of their 19 nights together — that is a
nemesis, not a coincidence."*

**Four stats pages became `/stats`, a hub of four tabs.** Standings (a board, not a table — the
champion on a podium, a story line on every row, and the players who don't clear the minimum still
on the page). Trends (fewer, bigger charts: the Money Race as a hero, each night's swing, and a
day/venue/table-size matrix drawn for the first time). Rivals (every head-to-head record in the
group on one grid, plus who owns whom). Player (the card — identity, headline, story, then detail).
`/rankings`, `/analytics` and `/players/:id` redirect in, so existing links keep working. Insights
stays the story feed and keeps its own area.

**The Dashboard stopped being a fourth copy of the toolbox** and became the pulse: what happened
last night, who holds the belt, who's hot, and — since there is no login — a "take your seat" pick
so the page can talk to *you* instead of about whoever is winning.

**Data that was already there, finally on a screen.** Nemesis and favourite victim were computed,
shipped over the wire and rendered nowhere. So were rebuy dollars, attendance, the co-attendance
matrix, and profit by day, venue and table size. Splits are per player, not per group — summed
across the table they are always ~$0, because poker is zero-sum.

**Presentation.** A real elevation ladder so cards are objects; three-way profit/loss tokens
(an exact $0.00 is no longer green); a display type scale with `tabular-nums` on every figure;
per-player identity colour used consistently everywhere; one chart theme driven by CSS variables
instead of three competing systems; nine new primitives replacing markup that was copy-pasted
fifteen times; and a mobile navigation, where below 768px there had been none at all — every page
was a dead end on a phone.

### Fixed
- **In-progress sessions counted as catastrophic losses in every group statistic.** A live night
  stores `cashOut = 0`, and no stats query filtered on `status`, so everyone at the table appeared
  to have lost their whole buy-in in the leaderboard, records, form and the season recap.
- **"Last 5 games" was not ordered** — `recentFormWinRate` sliced an array fetched with no
  `orderBy`, so recent form was whatever order Postgres happened to return.
- **`cn()` was silently deleting the new type scale.** tailwind-merge classifies `text-*` by
  pattern, so `text-display-2` and `text-stat` were filed as colours and dropped whenever a colour
  shared the call — every hero numeral rendered at inherited size.
- **Recharts was on the critical path of every route.** `manualChunks` in object form pulled `clsx`
  into the recharts chunk; `clsx` is both a recharts dependency and what `cn()` uses, so all 18
  route chunks imported the 415 kB bundle and it was preloaded in `index.html`.
- **Player colours collided** — nine hues hashed per id is a ~74% collision at five players, and two
  of five shared a hue in every chart, chip and avatar.
- **Fractional rebuys on the client.** `SessionDetail` and the data-entry row hardcoded a $5 buy-in
  and did arithmetic on it, rendering "6.0x" for what was one recorded $30 rebuy. F-07 made
  `RebuyEvent` the single source of truth on the server; the client never got the memo.
- **A live night was accused of being unbalanced** in loss-red, when of course it is short by the
  whole pot until cash-outs are recorded.
- `getDashboardStats` threw on a session with no entries (`reduce` with no initial value);
  `PlayerDetail` divided by `totalGames` with no zero guard and printed `NaN%`; Analytics seeded
  `biggestWin` at 0 so an all-losses range read "+$0.00", and keyed participation by player *name*
  so duplicates merged; two components sorted the query cache in place; the leaderboard's client
  sort desynchronised from the server's rank column; `tailwindcss-animate` was never installed, so
  every dialog animation class in the app generated no CSS.

### Tests
Server unit 262 → **344** (+35 `statsRules`, +47 `anglesRules`), integration 138 → **163**
(+11 in-progress sessions, +14 angles), client unit 106 → **412**, e2e 18. Both typechecks clean.


### 2026-08-31 — Stats correctness + the angles engine

- **A live night no longer wrecks every statistic.** An in-progress session stores no cash-outs, so
  everyone at the table was showing up as a total loss in the leaderboard, player stats, dashboard,
  streaks, records, rivalries, form and the season recap. Statistics now count completed nights
  only. The live table's own session view and zero-sum check are unchanged.
- **"Last 5 games" is actually the last 5 games.** Recent form sliced an unordered list, so it was
  whatever order the database happened to return.
- **A session with no players no longer breaks the dashboard.**
- **New: the angles matrix** (`GET /stats/groups/:groupId/angles`) — day-of-week, venue effect on
  profit, table size, attendance rate and streak, longest drought, rebuy dollars, early departures,
  best-night ranking, the full co-attendance matrix, and nemesis / favourite victim. All derived
  from data already stored; no schema change.
- **Every player gets a story.** The server scores each player's candidate angles for specificity,
  evidence and recency and returns the best few as structured facts — weighted so that a player who
  is down, new, or has stopped showing up gets a real line about themselves, not the winner's
  leftovers. Nobody ever gets nothing.
- `statsService`'s formulas moved into tested pure functions (`statsRules.ts`).

### 2026-08-03 — Configurable seasons (F-11)

Poker Wrapped was hardcoded to the calendar year, but groups think in seasons that start when they
decide — after a roster change, at the start of a new run.

- **Define seasons in Settings**: a name and an inclusive date range. New additive `Season` model;
  no existing row is touched.
- **Poker Wrapped recaps a season or a year.** One picker offers the group's seasons first, then
  calendar years. A group that defines no seasons sees exactly what it saw before.
- **"Biggest mover" compares against the previous season**, not the previous year. A group's first
  season has nothing to compare against, so that superlative is simply absent rather than wrong.
- **Seasons can't overlap** — a night has to belong to just one, or "this season" is ambiguous.
  The error names the season you'd collide with. Back-to-back seasons are fine.
- **Deleting a season removes only the label.** No session, entry or result is touched.

Seasons round-trip through backup automatically. Adding the model *failed the build* until backups
accounted for it — F-08's exhaustiveness guard doing exactly its job.

### Tests
- +24 server unit on the date rules, +20 integration (CRUD, overlap, recap boundaries, backup
  round trip, scoped replace), +1 E2E covering define → reject overlap → recap.

### 2026-08-03 — Player nicknames (F-10)

Home games run on nicknames, and the Belt and trophy case were personality features with no
personality attached to them — a player was a name and an unused avatar URL.

- **`Player.nickname`** (additive, nullable). Set it from Add/Edit Player; clear it by emptying the
  field. Capped at 24 characters so it still fits on a share card.
- **Shown where the app is telling a story**: the Belt, night titles, the player page, the players
  list, and the shared images — rendered as `Lucho "The Closer"`.
- **Not shown where it would cost a column**: leaderboard, ranking tables, charts and records keep
  the plain name.
- A nickname that just repeats the name is ignored rather than rendered as `Ana "Ana"`.
- The belt share card steps its font size down for long names, so a name plus a nickname can't run
  off the edge of an image people post.

Nicknames flow through backup/restore with no backup-code change at all — the schema-driven row
mapping from F-08 picked the new column up automatically, which is the first real proof that fix
works.

### Tests
- +9 client unit on the display rule, +2 on hero sizing, +8 integration (CRUD, trimming, clearing,
  the length cap, carriage on session entries, and a backup round trip).

### 2026-08-03 — Shareable image cards (F-09)

"Copy for WhatsApp" was the right instinct, but text gets skimmed in a group chat — images get
forwarded. Three cards, one tap each, rendered client-side. **Zero schema and zero new data**:
every input already existed.

- **Night result card** — results in profit order with night-title emoji, the settle-up transfers,
  and the belt line. Built from the *same* input object as the WhatsApp text (extracted to
  `nightShareData.ts`), so the two can never disagree about who won or who owes whom.
  On the settlement screen and session detail.
- **Belt card** — the new holder, who they took it from, nights held and defenses. On the Belt card
  in Insights.
- **Season Wrapped card** — champion, best night, most nights, biggest mover, most rebuys.
  Superlatives with no winner are skipped rather than printed blank. On the Poker Wrapped card.

Sharing uses the OS share sheet where it exists (every phone, which is where forwarding actually
happens) and falls back to a download. Dismissing the share sheet is treated as a cancel, not a
failure — no surprise download.

### Tests
- +23 client unit on the layout (ordering matches the text message, colour by sign, sections
  omitted when empty, nothing laid out beyond the card), +1 E2E that generates a real PNG in a
  browser and checks the file signature.

### 2026-08-02 — Session summary refactor + schema-driven backup (F-08)

Internal; no user-visible behaviour change, verified by the integration suite staying green.

- **Backup import no longer hand-lists columns.** It listed each model's fields explicitly in its
  create and update calls, so *every new column was a silent data-loss bug on restore*. That
  happened three times running — `status`/`settlements`/`completedAt`/`deletedAt` (F-01),
  `cashedOutAt` (F-04), `derived` (F-07) — each caught by luck. Row shaping is now driven off
  Prisma's schema, so a new column is carried automatically, and a test asserts every scalar field
  survives for every model. `BACKED_UP_MODELS` is asserted against the schema too, so adding a
  model without deciding whether it belongs in backups fails the build.
- **`sessionSummaryService` fetches once instead of per player.** It ran one full-history query per
  player in the session, plus a complete ranking recomputation nested inside that loop. Measured on
  an 8-player night with 12 nights of history: **25 queries → 2**, and now constant regardless of
  table size. The rules moved to a pure `sessionSummaryRules` module (+29 unit tests) — previously
  the milestone and streak logic had none at all.
- Sessions sharing a date now sort deterministically by `createdAt`; previously the ordering was
  undefined and streak results could vary between calls.

- **Dead code removed.** The untouched Vite scaffold (`client/src/main.ts`, `client/src/counter.ts`
  — a "Vite + TypeScript" click counter, unreferenced since the project began), plus the
  `/stats/groups/:groupId/trends` and `/aggregates` endpoints and their services, hooks and API
  methods. `/trends` served the zero-sum quantity whose chart was deleted on 2026-07-12 and had no
  consumer; neither did `checkBalance`.

### Tests
- +51 server unit (185 → 236).

### 2026-08-02 — Wave 2: one definition of a rebuy (F-07)

**The Banter Pack's brags were wrong for half the group's history.** `RebuyEvent` rows were only
ever written by the live-session path, so a night typed in by hand had none — and ATM, Houdini,
Phoenix, Rebuy Royalty, "most rebuys" and "biggest comeback" all count those rows. A group that
logs some nights live and enters others afterwards got awards silently biased toward the
live-tracked nights. Separately, four different formulas for "rebuys" coexisted, and
`PlayerStats.totalRebuys` summed *fractional* rebuys — three $7 buy-ins at a $5 default reported
"1.2 rebuys".

- **`RebuyEvent` is now the single source of truth.** `statsService`, `sessionService`,
  `sessionSummaryService` and the live view all count rows. `calculateRebuys` is retired from
  production paths.
- **Hand-entered sessions get the rebuys their totals imply.** The excess over one standard buy-in
  is split into full-size rebuys plus a remainder — $17 at a $5 default becomes `[5, 5, 2]` — and
  the amounts always sum back to the recorded total, so a reconstruction can never disagree with
  the money.
- **Reconstructed rows are labelled.** New `RebuyEvent.derived` distinguishes a reconstruction from
  an observed live rebuy. Only derived rows are ever rewritten, so editing a completed live session
  can't destroy real, timestamped history.
- **Old sessions are correct with no migration step.** Recorded rows always win; a session with
  none — hand-entered, imported, or predating rebuy events entirely — derives its count on read.
  So the numbers are right immediately, on real history, without anyone running anything.
- **Optional backfill** (`server/scripts/backfill-rebuy-events.ts`) *persists* that derivation for
  anyone who prefers stored rows: dry-run by default, idempotent, reversible with `--undo`, refuses
  to run unless `--expect <db>` matches the connection string, and only ever *inserts*
  `rebuy_events` rows. It changes no displayed number. Not run against production.

### Tests
- +33 server unit (152 → 185), +18 integration (92 → 110).

### 2026-07-30 — Wave 1: the live night

Everything shipped in the previous two waves happened *after* the game. This wave is the screen
used with people actually at the table. Plan:
`docs/superpowers/plans/2026-07-30-wave-1-live-night.md`.

- **Early cash-out (F-04).** People leave home games early, constantly, and the app had no concept
  of it — the departing player's stack had to be remembered in someone's head until the final
  cash-out. You can now cash a player out mid-session: their result is recorded and locked, they
  stay visible in standings, and End Session stops asking for a number it already has. Undoable
  while the session is live. Rebuys are refused for a cashed-out player. The last player at the
  table can't leave early — that's End Session, the only path that computes settlements. Additive
  nullable `SessionEntry.cashedOutAt`; no existing row is touched.
- **Reconciliation helper (F-05).** Chip counts never match to the cent, so the zero-sum error was
  a routine end-of-night event handled as a form error the user resolved by nudging an arbitrary
  number until the app relented. End Session now shows the difference and offers to split it across
  the table or pin it on whoever miscounted. Cent-exact, refuses rather than clamping when someone
  would go below zero, and **the server's zero-sum validator is untouched and still authoritative**.
  Also fixed: the dialog previously allowed a 1% tolerance the server would reject, so a big pot
  could pass the client check and fail the request.
- **Phone-first live session (F-06).** The live view was a desktop data table. Standings are now
  cards, the Rebuy / Add Player / End Session actions stick to the bottom of the viewport under a
  thumb, every money field raises the numeric keypad, and the End Session dialog no longer
  overflows a phone screen. One layout for both phone and desktop.

### Tests
- +19 server unit (133 → 152), +18 integration (74 → 92), +18 client unit (54 → 72),
  +5 E2E (11 → 16, including a 390px-viewport pass over the whole live flow).

### 2026-07-30 — Wave 0: data safety

Found by a full codebase analysis (`docs/ai-audit/2026-07-30-codebase-analysis.md`): the app
shipped two ways to destroy the history it exists to protect. Both are closed. Plan:
`docs/superpowers/plans/2026-07-30-wave-0-data-safety.md`.

- **Backups are no longer lossy (F-01).** v1 exported only groups/players/sessions/entries, so an
  export → replace-restore round trip permanently destroyed every rebuy event, player note and
  template, threw away each session's status/settlements/completedAt, and dropped `deletedAt` —
  silently resurrecting soft-deleted sessions into the live statistics. **Format v2** covers all
  seven models and every session lifecycle field. A round-trip integration test asserts a restored
  group matches the original exactly.
- **`Replace` restore is scoped and fenced (F-02).** It ran `deleteMany({})` — wiping *every*
  group in the database regardless of what the backup file contained. It now deletes only within
  the groups the file covers; other groups are provably untouched. It is refused for v1 files
  (which cannot restore what the delete removes) and for files naming no groups. New
  `GET /backup/export/:groupId` produces a single-group backup. The UI now opens a dialog listing
  the exact groups that will be deleted and requires the group name to be typed back.
- **Mutating endpoints are gated (F-03).** The app auto-deploys to a public domain with no
  server-side authorization, and CORS constrains browsers but not `curl` — so
  `POST /api/backup/import` with `mode: "replace"` was an unauthenticated remote wipe. `X-Api-Key`
  is now required on `POST`/`PATCH`/`PUT`/`DELETE` when `API_KEY` is set; reads stay open and the
  gate is a no-op when unset, so dev and CI are unchanged. **Not** the auth epic: no `User` model,
  no login. See `docs/SECURITY.md` for the mandatory two-step rollout.

### Tests
- +39 server unit (94 → 133), +23 integration (51 → 74), +11 client unit (43 → 54), +2 E2E (9 → 11).

### 2026-07-12 — Chart truth & polish

- **The Money Race** — Analytics' "Profit Over Time" summed profit across all players per
  session, which is always ~$0 in a zero-sum game (it was plotting data-entry drift).
  Replaced with the chart a poker group actually wants: cumulative profit per player over
  the selected date range, one line per friend.
- **Player Comparison** now shows all players (top-5 cutoff removed).
- **Belt timeline** — proportional reign bands per holder inside the Belt card.
- Removed four dead chart components (DayOfWeek, Sessions, WinRateDistribution,
  dashboard ProfitTrend). Net −156 lines.

### 2026-07-12 — The Banter Pack

Bragging-rights features, all **derived-on-read from existing history — no schema changes,
no writes to session data** (design: `docs/superpowers/specs/2026-07-12-banter-pack-design.md`).

- **The Belt 🥇** — championship belt with full retroactive lineage. Succession rule
  (group-ratified): the belt is only at stake when the holder plays; whoever out-profits
  them that night takes it. Belt card + expandable lineage on Insights.
- **Night Titles** — Shark of the Night, Donation of the Night, ATM, Houdini — auto-crowned
  per session, shown on the settlement screen and session detail.
- **Achievements & Trophy Case** — 10 stake-agnostic badges (Hat Trick, Comeback Kid,
  Phoenix, Giant Slayer, Iron Man, Regular, Veteran, Rebuy Royalty, Double-Up, Untouchable),
  retroactive over the whole year; trophy case on player pages, recent unlocks on Insights,
  one-time unlock toasts (localStorage-tracked, no server state).
- **Copy for WhatsApp** — one-tap formatted night summary (results, titles, transfers,
  belt line) from the settlement screen and session detail.
- Tests: +37 server unit, +6 integration, +14 client unit, +3 e2e.

In the working tree, verified green, awaiting review/commit (2026-07-12):

### Added
- **Leaderboard timeframes** — Rankings can now be filtered to All Time / This Year / This Month /
  This Week (`?timeframe=` on the leaderboard endpoint). Metric formulas unchanged; default stays all-time.
- **Edit/undo rebuy in live session** (PH-16/IMP-008) — inline edit and delete (with confirmation)
  for rebuys during a live session, with atomic buy-in recalculation. EDITOR-only.
- **Settlement paid tracking** (BACKLOG P1) — mark each settlement transfer paid/pending within a
  night ("N of M settled"), in the post-game settlement view and a new Settlement card on session
  detail. Per-session only (DECISIONS D-001); stored in the existing settlements JSON, no migration.

### Fixed
- **Reopen-window timestamp** (PH-10) — sessions now record `completedAt` (additive migration);
  editing a completed session no longer silently re-extends its 24h reopen window.
- **Role-gating consistency** — live-session Add Rebuy / Add Player / End Session actions are now
  hidden for VIEWER, matching the rest of the app.

### Added (second batch, 2026-07-12)
- **Template quick-start** — load a saved template on the live-session start page to prefill
  lineup/location/time in one tap (inactive/removed players skipped with a warning); save the
  current setup as a template from the same page.
- **Player notes & tags** (PH-14/IMP-003) — full CRUD API for the previously-orphaned `PlayerNote`
  model plus a Notes card on player detail: banter/reads with tag chips, EDITOR-only editing.
- **Pot by location chart** (PH-15/IMP-001) — average pot per session by location on Analytics,
  client-side aggregation respecting the page's date-range filter.

### Performance
- **Client code-splitting** (P1 follow-up) — route-level `React.lazy` + vendor `manualChunks`;
  initial chunk ~1,118 kB → ~170 kB (gzip ~54 kB), Recharts loads only on chart routes, Vite
  >500 kB warning gone.

### Tests
- +17 server unit tests (57 total), +28 integration tests (45 total), +5 client unit tests
  (21 total). Full suite green including E2E against the code-split production artifact.

---

## 2026-06-19 — Insights: The Story of Your Game

A new narrative-first **Insights** area (`/insights`, shortcut `G+I`), separate from the
Analytics toolbox. All read-only and derived from existing data — **no schema changes**, nothing
touches money/settlement logic.

### Added
- **Hall of Fame & Records** — biggest win/loss/comeback, longest win/loss streaks, most rebuys in
  a night, best ROI night, biggest pot; each links to its session.
- **Rivalries / Head-to-Head** — pairwise record, profit differential, current streak; auto-surfaced
  biggest rivalry plus per-player bogey / favorite victim.
- **Form & Momentum board** — hot/cold trajectory, heater/slump badges, momentum sparklines.
- **Season Recap ("Poker Wrapped")** — champion, biggest mover, attendance king, best single night,
  most rebuys for a chosen year.
- **Shared chart layer** — chart theme, momentum sparklines, and a rank-over-time "Race for #1"
  bump chart.
- Four `/stats` endpoints: `/groups/:id/records`, `/head-to-head`, `/form`, `/season`.
- Nav item, `G+I` keyboard shortcut, and command-palette entry.

### Tests
- Unit (`insightsService.test.ts`), integration (4 endpoints), and E2E (`insights.spec.ts`).

### Docs
- Design spec + implementation plan under `docs/superpowers/`. DOCS.md and README updated.

---

## 2026-06-16 — Money-input guardrails (PH-17)

### Added / Fixed
- Block nonsensical buy-in / cash-out amounts at data entry (negative values blocked, explained,
  and clamped on blur) across live and completed-session forms. E2E coverage in
  `money-guardrails.spec.ts`. Design spec at
  `docs/superpowers/specs/2026-06-16-money-input-guardrails-design.md`.

---

## Earlier — Production hardening (PH-01…PH-13)

Pre-changelog work, reconstructed from git history. Established the current production baseline:

- **Money-logic correctness:** fixed settlement bugs; added Vitest harness; zero-sum validation.
- **Live session robustness:** input validation + atomic session-end (PH-04/05/06).
- **API security:** CORS allow-list, helmet, rate limiting (PH-07/08/09).
- **E2E + CI:** Playwright against the production artifact; GitHub Actions pipeline running
  typecheck + unit + integration + E2E on every PR and push to `main` (PH-11/12/13).
- **Live session UX:** End Session / Force End flows, auto-open end dialog via `?autoEnd=true`.

Baseline feature set (v2.0.0): groups, players, sessions (historical + live with rebuys and
mid-game joins), transaction-minimizing settlement calculator, session-summary analytics,
leaderboard/ROI/win-rate stats, 7 Analytics charts, CSV import/export, soft delete (30-day),
VIEWER/EDITOR roles, command palette + vim-style shortcuts. Full detail in [DOCS.md](DOCS.md).
