# Poker Tracker Pro - Project Documentation

**Last Updated**: February 9, 2026
**Version**: 2.0.0
**Status**: Production (Deployed on Railway)

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Current State](#current-state)
3. [Tech Stack](#tech-stack)
4. [Getting Started](#getting-started)
5. [Features](#features)
6. [Architecture](#architecture)
7. [API Reference](#api-reference)
8. [Database Schema](#database-schema)
9. [Statistics Calculations](#statistics-calculations)
10. [Deployment](#deployment)
11. [Future Features](#future-features)

---

## Project Overview

Poker Tracker Pro is a full-stack web application for tracking poker sessions, managing players, and analyzing performance statistics. Built for home game enthusiasts who want to keep detailed records of their poker sessions.

### Key Capabilities

- **Group Management**: Create and manage multiple poker groups with custom settings
- **Player Tracking**: Add players, track their stats, and manage active/inactive status
- **Live Session Mode**: Real-time session tracking with rebuy support and settlement calculations
- **Historical Sessions**: Record and review past poker sessions
- **Session Analytics**: Ranking changes, highlights, streaks, and milestones after each session
- **Comprehensive Statistics**: Deep analytics on player performance and group trends
- **Role-Based Access**: VIEWER (read-only) and EDITOR (full access) modes
- **CSV Import/Export**: Bulk data operations
- **Keyboard Shortcuts**: Vim-style navigation and command palette

---

## Current State

### Completed Phases

| Phase | Description | Status |
|-------|-------------|--------|
| Phase 1 | Core Features (12 milestones) | ✅ Complete |
| Phase 2 | Pre-Deployment Hardening | ✅ Complete |
| Phase 3 | Feature Enhancements | ✅ Live Sessions Complete |

### Recent Features (Latest Session)

- **Hand Odds** - Exact Texas Hold'em all-in odds on the live session screen, cards up only
  - Also its own page, `/odds`, with the group's players and unnamed guests
  - Runs in the browser (`client/src/lib/odds/`, in a Web Worker); the odds are never stored
- **Saved Hands** - Keep a finished hand on a live night: cards, when the money went in, optional pot
  - Listed on the live, night and settlement pages; a finished night picks a Hand of the Night
- **Session Summary Analytics** - Shows ranking changes, highlights, streaks, and milestones
  - Displayed on Settlement page after live sessions
  - Displayed on Session Detail page for historical sessions
- **Low-Stakes Optimization** - Profit milestones: $50, $100, $250, $500
- **Enhanced Seed Data** - 15 sessions with active streaks for testing

### Production Deployment

- **Platform**: Railway
- **Database**: PostgreSQL
- **URL**: `https://[your-app].railway.app`
- **Auto-deploy**: Enabled from GitHub main branch

---

## Tech Stack

### Frontend
| Technology | Purpose |
|------------|---------|
| React 18 + TypeScript | UI framework |
| Vite | Build tool and dev server |
| React Router v7 | Routing |
| TanStack Query | Data fetching and caching |
| shadcn/ui | Component library |
| Tailwind CSS | Styling |
| Recharts | Data visualization |
| cmdk | Command palette |
| sonner | Toast notifications |

### Backend
| Technology | Purpose |
|------------|---------|
| Node.js 20.x | Runtime |
| Express.js + TypeScript | API framework |
| Prisma ORM | Database access |
| PostgreSQL (prod) / SQLite (dev) | Database |

---

## Getting Started

### Prerequisites
- Node.js 20.17.0 or higher
- npm 6.14.18 or higher

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd pokerapp

# Install dependencies
npm install

# Set up the database
cd server
npx prisma generate
npx prisma migrate dev
npx prisma db seed  # Optional: Load sample data
cd ..

# Start development servers
npm run dev
```

### Development URLs
- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:3001
- **Health Check**: http://localhost:3001/api/health

### Common Commands

```bash
# Development
npm run dev              # Start both servers
npm run dev:client       # Start frontend only
npm run dev:server       # Start backend only

# Database
npm run db:seed          # Re-seed database
npm run db:studio        # Open Prisma Studio GUI
npm run db:migrate       # Run migrations

# Build
npm run build            # Build both client and server
```

---

## Features

### Live Session Mode

Real-time poker session tracking:

1. **Start Session**: Select players, set initial buy-ins
2. **Track Rebuys**: Add rebuys during the game
3. **Add Players**: Late arrivals can join mid-game
4. **End Session**: Enter cash-outs, view settlements
5. **Settlement Calculator**: Minimizes number of transactions

### Session Summary Analytics

After each session (live or historical), view:

- **Ranking Changes**: How each player's position changed
- **Session Highlights**: Biggest winner, loser, most rebuys
- **Active Streaks**: Win/loss streaks (minimum 2 games)
- **Milestones**: Best session ever, total games (10/25/50/100), profit thresholds ($50/$100/$250/$500), first time top 3

### Prize Pool

A yearly pot: each "For every" amount bought in (it starts at the group's buy-in) adds $0.50 unless
changed, paid on top, and the top three share it at the end. The app only counts the money; see [D-019](docs/DECISIONS.md).

- **Settings** — one pool per year, added, edited and deleted in Editor mode.
- **Live night and settlement** — what each player owes tonight, apart from the payments.
- **Standings** — the total, who would be paid today and who is short of nights. Shown in every
  season or calendar year that shares a day with the pool, and marked "Final" after its end date.

### Season Points

A season is decided by money or by points; see [D-020](docs/DECISIONS.md). [The rules](#season-points-1) are
the same wherever they are used.

- **Settings, seasons** — "Decided by" on a new season, which starts on the latest season's choice, and a
  switch on each existing one. Switching recounts the whole season.
- **Standings, Dashboard, player card, Race for #1, recap, Poker Wrapped** — ranked by points, with the money
  beside them where there is room. Calendar years, "All time" and the other ranges stay on money.
- **Live night** — "Leader to hunt", from the season's 11th night, when the leader is at the table.
- **After the night** — what each player earned, such as "4 + 1 hunt".

### Statistics Dashboard

- Player leaderboards with sortable columns
- ROI, win rate, and streak tracking
- Charts on the Stats hub's Trends tab
- Individual player cards on the Stats hub's Player tab

### The Stats Hub

`/stats` — four routed tabs. The tab is in the URL, so it is linkable and survives a reload.
`/rankings`, `/analytics` and `/players/:id` redirect here.

| Tab | Route | What it answers |
|-----|-------|-----------------|
| Standings | `/stats/standings` | Who is up, and what else is true about each player |
| Trends | `/stats/trends` | The money race, each night's swing, and who wins when and where |
| Rivals | `/stats/rivals` | Every head-to-head record in the group, on one grid |
| Player | `/stats/player/:id` | One player's card — their story, then their detail |

### Insights — The Story of Your Game

A narrative-first area (`/insights`, shortcut `G + I`) separate from the `/stats` hub. All modules are read-only and derived from existing data (no schema changes):

- **Hall of Fame & Records**: biggest win/loss/comeback, longest streaks, most rebuys,
  best ROI night, biggest pot — each links to the session where it happened.
- **Rivalries**: the auto-surfaced biggest feud, told in full. Every other matchup lives on
  the hub's Rivals tab (`/stats/rivals`), which draws the whole head-to-head grid.
- **Form & Momentum**: hot/cold board with trajectory arrows, heater/slump badges, and
  per-player momentum sparklines.
- **Season Recap ("Poker Wrapped")**: champion, biggest mover, attendance king, best
  single night, and most rebuys for a chosen year.
- **Poker Wrapped, the show** (`/wrapped/:groupId`, `/wrapped/:groupId/:playerId`; hidden until released from Settings): full-screen animated
  year in review for the group, then a shorter one per player. Playable from a link. `/w/:groupId` is the
  page the show's closing QR code opens: it asks whose phone it is. A group-defined season has no show and
  no recap here until its last day is over.
- **Signature visuals**: a rank-over-time "Race for #1" bump chart and momentum sparklines,
  on a shared upgraded chart theme.

### Role-Based Access Control

- **VIEWER Mode**: Read-only access, buttons hidden
- **EDITOR Mode**: Full access to create/edit/delete
- Toggle in Settings page

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd/Ctrl + K | Open command palette |
| G + D | Go to Dashboard |
| G + E | Go to Data Entry |
| G + S | Go to Sessions |
| G + P | Go to Players |
| G + R | Go to Standings (`/stats/standings`) |
| G + A | Go to Trends (`/stats/trends`) |
| G + I | Go to Insights |
| G + O | Go to Hand Odds (`/odds`) |
| N + S | New Session |
| N + P | New Player |

### Soft Delete

Sessions moved to trash can be restored within 30 days.

---

## Architecture

### Project Structure

```
pokerapp/
├── client/                    # Frontend React application
│   ├── src/
│   │   ├── components/        # React components
│   │   │   ├── layout/        # AppLayout, NavBar
│   │   │   ├── ui/            # shadcn/ui components
│   │   │   ├── session/       # Session-related components
│   │   │   ├── live/          # Live session components
│   │   │   └── skeletons/     # Loading skeletons
│   │   ├── pages/             # Route pages
│   │   ├── hooks/             # Custom React hooks
│   │   ├── lib/               # Utilities, API client
│   │   ├── context/           # React context providers
│   │   └── types/             # TypeScript types
│   └── package.json
│
├── server/                    # Backend Express application
│   ├── src/
│   │   ├── routes/            # API route handlers
│   │   ├── controllers/       # Request controllers
│   │   ├── services/          # Business logic
│   │   │   ├── statsService.ts          # Statistics calculations
│   │   │   ├── sessionSummaryService.ts # Session analytics
│   │   │   ├── settlementService.ts     # Settlement calculations
│   │   │   └── liveSessionService.ts    # Live session logic
│   │   └── lib/               # Prisma client
│   └── prisma/
│       ├── schema.prisma      # Database schema
│       ├── migrations/        # Database migrations
│       └── seed.ts            # Sample data
│
└── package.json               # Root package with scripts
```

### Data Flow

```
User Action → React Component → TanStack Query Mutation
    → Axios API Call → Express Route → Controller
    → Service Layer → Prisma ORM → PostgreSQL
    ← Response flows back ←
    → Cache Invalidation → UI Update → Toast Notification
```

---

## API Reference

### Base URL
- **Development**: `http://localhost:3001/api`
- **Production**: `https://[your-app].railway.app/api`

### Endpoints

#### Groups
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/groups` | Get all groups |
| GET | `/groups/:id` | Get group by ID |
| POST | `/groups` | Create group |
| PATCH | `/groups/:id` | Update group (`name`, `defaultBuyIn`, `currency`, `wrappedEnabled`) |
| DELETE | `/groups/:id` | Delete group |

#### Players
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/players/groups/:groupId/players` | Get players by group |
| GET | `/players/:id` | Get player by ID |
| POST | `/players` | Create player |
| PATCH | `/players/:id` | Update player |
| PATCH | `/players/:id/toggle-active` | Toggle active status |
| DELETE | `/players/:id` | Delete player |

#### Sessions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/sessions/groups/:groupId/sessions` | Get sessions by group |
| GET | `/sessions/:id` | Get session by ID |
| POST | `/sessions` | Create session |
| PATCH | `/sessions/:id` | Update session |
| DELETE | `/sessions/:id` | Soft delete session |
| PATCH | `/sessions/:id/restore` | Restore deleted session |

#### Live Sessions
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/live-sessions/start` | Start live session |
| POST | `/live-sessions/:id/rebuy` | Add rebuy |
| POST | `/live-sessions/:id/add-player` | Add player mid-game |
| POST | `/live-sessions/:id/cash-out` | Cash a player out early (they're leaving); `{ playerId, cashOut }` |
| DELETE | `/live-sessions/:id/cash-out/:playerId` | Undo an early cash-out, returning them to the table |
| GET | `/live-sessions/:id` | Get live session status |
| POST | `/live-sessions/:id/end` | End session with cash-outs for whoever is still at the table |

**Rebuys.** `RebuyEvent` rows are the single source of truth for every rebuy count in the app —
player stats, session highlights, group records, and the night titles/achievements. A session
entered by hand gets rows *derived* from each buy-in above the group default (the excess split
into full-size rebuys plus a remainder, so `$17` at a `$5` default becomes `[5, 5, 2]`; the
amounts always sum back to the recorded total). `RebuyEvent.derived` distinguishes those
reconstructions from rebuys observed live. Only derived rows are ever rewritten, so editing a
completed live session never destroys real, timestamped history.

Sessions that never recorded any rebuy events derive their count **on read**, so old history is
correct without a migration step. Recorded rows always win: a live night with one $20 rebuy reports
1, not the 4 its total would imply. `server/scripts/backfill-rebuy-events.ts` optionally persists
the derivation (dry-run by default, idempotent, `--undo` to reverse) but changes no displayed
number.

**Early cash-out.** `SessionEntry.cashedOutAt` is null while a player is at the table and set when
they leave mid-session. A cashed-out player keeps their recorded result, is refused further
rebuys, and is skipped by `/end` — which uses their stored `cashOut` and ignores any resubmitted
value for them. The last player still playing cannot cash out early; ending the session is the
only path that computes settlements and enforces zero-sum.

#### Statistics
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/stats/players/:id/stats` | Get player statistics (optional `from` and `to`, inclusive `YYYY-MM-DD`, or `year`, for one season) |
| GET | `/stats/groups/:groupId/leaderboard` | Get leaderboard (active players only) |
| GET | `/stats/groups/:groupId/dashboard` | Get dashboard stats |
| GET | `/stats/sessions/:sessionId/summary` | Get session summary analytics |
| GET | `/stats/groups/:groupId/records` | Get Hall of Fame records |
| GET | `/stats/groups/:groupId/head-to-head` | Get rivalries / head-to-head (optional `playerA`, `playerB`) |
| GET | `/stats/groups/:groupId/form` | Get form & momentum board |
| GET | `/stats/groups/:groupId/season` | Get season recap (optional `year` or `seasonId`; a year leaves out nights in a group-defined season) |
| GET | `/stats/groups/:groupId/wrapped` | Poker Wrapped show data (optional `year` or `seasonId`; defaults to the latest year played; 400 for a group-defined season that isn't over) |
| GET | `/stats/seasons/:seasonId/points` | A group-defined season's points: `{ seasonId, nights, table, hunted }`. Counted whatever decides the season; `table` marks deactivated players with `isActive` |
| GET | `/stats/groups/:groupId/belt` | Get The Belt lineage (derived; head-to-head succession, forfeited after three missed nights in a row) |
| GET | `/stats/groups/:groupId/achievements` | Get per-player achievements + catalog + recent unlocks (derived) |
| GET | `/stats/groups/:groupId/angles` | Get the whole angles matrix: day/venue/table-size splits, attendance, droughts, rebuy dollars, early departures, night ranks, co-attendance, rivalries and each player's scored story angles (derived, one full-history pass; active players only) |

> **Every group-history endpoint counts only `status = 'COMPLETED'`, non-deleted sessions.**
> Single-session endpoints (`/stats/sessions/:id/stats`, `/stats/sessions/:id/balance-check`) are
> deliberately exempt — they are asked about one specific session, including one still in progress.

#### Saved Hands
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/sessions/:sessionId/hands` | The night's hands, newest first, with player names |
| POST | `/sessions/:sessionId/hands` | Save `{ board, seats: [{ playerId, cards }], allInStreet, pot }` on a live night; 201, or 200 if already saved |
| DELETE | `/sessions/:sessionId/hands/:handId` | Delete a hand for good |

#### Seasons
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/seasons` | Create a season; `{ groupId, name, startDate, endDate }`, optionally `scoring` (`MONEY` or `POINTS`; the latest season's when left out) |
| PATCH | `/seasons/:id` | Update the name, dates or `scoring` |

#### Prize Pools
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/prize-pools/groups/:groupId` | Get a group's pools, newest first |
| POST | `/prize-pools` | Create a pool; `{ groupId, startDate, endDate }`, optionally the settings below |
| PATCH | `/prize-pools/:id` | Update dates or settings (the group cannot change) |
| DELETE | `/prize-pools/:id` | Delete a pool's settings; no night is touched |
| GET | `/prize-pools/:id/standing` | `{ total, prizeMoney, unassigned, nights, minNights, ranked, short, contributions }` |
| GET | `/prize-pools/sessions/:sessionId` | One night's `{ total, players }`, live or finished; `null` if no pool covers it or it is deleted |

Settings and their defaults: `contribution` (0.50), `baseBuyIn` (the group's `defaultBuyIn`, copied at
creation), `trophyCost` (0), `firstPct` / `secondPct` / `thirdPct` (50 / 30 / 20). Amounts are whole
cents, `contribution` and `baseBuyIn` at least one cent. The percentages are whole numbers adding up
to 100. Dates are whole UTC days, and two pools of a group cannot share a day.

#### Backup & Restore
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/backup/export` | Export every group (backup format v2) |
| GET | `/backup/export/:groupId` | Export one group — safer to restore, since a replace from it can only affect that group |
| POST | `/backup/validate` | Validate a backup file; returns `{ valid, errors, warnings }` |
| POST | `/backup/import` | Import `{ backup, options: { mode, skipDuplicates } }` |

**Backup format v2** (since 2026-07-30). v1 exported only groups, players, sessions and
entries, so an export → replace-restore round trip permanently destroyed rebuy events, player
notes, templates, settlements and session status — and dropped `deletedAt`, resurrecting
soft-deleted sessions into live statistics. v2 covers every model in `BACKED_UP_MODELS`
(`server/src/services/backupRows.ts`) plus every session lifecycle field:

```jsonc
{
  "version": "2.1.0",
  "exportDate": "2026-07-30T00:00:00.000Z",
  "scope": { "groupIds": ["..."] },   // groups this file covers = blast radius of a replace
  "data": {
    "groups": [], "players": [], "sessions": [], "entries": [],
    "rebuyEvents": [], "playerNotes": [], "templates": [],
    "seasons": [], "savedHands": [], "prizePools": []
  }
}
```

Import modes:
- **`merge`** — upserts rows. `skipDuplicates` leaves existing rows alone instead of updating them.
- **`replace`** — deletes everything belonging to the groups in the file, then imports.
  **Scoped**: groups absent from the file are never touched. Refused for v1 files (they cannot
  restore what the delete removes) and for files naming no groups.

2.1.0 added `savedHands`. A 2.0.0 file is still valid, but `replace` is refused if it would delete saved
hands.

`prizePools` is optional in every version, 2.1.0 included, because files were written before that table
existed. Every other list is required, `savedHands` from 2.1.0 on. Because `replace` deletes a group's
pools, validating a file with no `prizePools` array returns a warning first.

A season without `scoring`, from a file written before points, is restored by `replace` as `MONEY`.
Validating the file returns a warning first.

v1 files still import in `merge` mode; `validateBackup` returns a warning listing everything
they cannot restore.

### API authentication

Mutating requests (`POST`/`PATCH`/`PUT`/`DELETE`) require an `X-Api-Key` header matching the
server's `API_KEY` environment variable. Reads are unauthenticated. When `API_KEY` is unset the
gate is a no-op, so local development and CI are unaffected — see [docs/SECURITY.md](docs/SECURITY.md).

---

## Database Schema

### Models

#### Group
```prisma
model Group {
  id           String    @id @default(cuid())
  name         String
  defaultBuyIn Float     @default(5)
  currency     String    @default("USD")
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  players      Player[]
  sessions     Session[]
  prizePools   PrizePool[]
}
```

#### Player
```prisma
model Player {
  id        String   @id @default(cuid())
  groupId   String
  name      String
  avatarUrl String?
  isActive  Boolean  @default(true)
  group     Group    @relation(...)
  entries   SessionEntry[]

  @@unique([groupId, name])
}
```

#### Session
```prisma
model Session {
  id          String    @id @default(cuid())
  groupId     String
  date        DateTime
  startTime   String?
  endTime     String?
  location    String?
  notes       String?
  status      String    @default("COMPLETED")  // IN_PROGRESS | COMPLETED
  deletedAt   DateTime?
  group       Group     @relation(...)
  entries     SessionEntry[]
}
```

#### SessionEntry
```prisma
model SessionEntry {
  id        String   @id @default(cuid())
  sessionId String
  playerId  String
  buyIn     Float
  cashOut   Float    @default(0)
  session   Session  @relation(...)
  player    Player   @relation(...)

  @@unique([sessionId, playerId])
}
```

#### PrizePool
One year's settings. Nothing that has collected is stored.

```prisma
model PrizePool {
  id           String   @id @default(cuid())
  groupId      String
  startDate    DateTime
  endDate      DateTime
  contribution Float    @default(0.5)
  baseBuyIn    Float
  trophyCost   Float    @default(0)
  firstPct     Int      @default(50)
  secondPct    Int      @default(30)
  thirdPct     Int      @default(20)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  group        Group    @relation(..., onDelete: Cascade)

  @@index([groupId, startDate])
}
```

---

## Statistics Calculations

The formulas are pure functions in `/server/src/services/statsRules.ts` (leaderboard, dashboard,
player stats, session stats, streaks, trend) and `/server/src/services/anglesRules.ts` (the derived
metrics and the story selector). The services in `statsService.ts` / `anglesService.ts` fetch rows
and delegate, so every formula is unit-testable without a database.

### Player Metrics

| Metric | Formula |
|--------|---------|
| Balance | totalCashOut - totalBuyIn |
| ROI | (balance / totalBuyIn) × 100 |
| Win Rate | (wins / totalGames) × 100 |
| Avg Profit | balance / totalGames |
| Cash-Out Rate | (totalCashOut / totalBuyIn) × 100 |
| Rebuy Rate | (totalRebuys / totalGames) × 100 |
| Recent Form | wins in the chronologically last 5 games / games in that window × 100 |

### Angles (derived metrics)

In `/server/src/services/anglesRules.ts`. All derived on read; no schema change (D-004), and no
grinder/bankroll metric (D-002 — no $/hour, variance, std-dev or EV).

| Metric | Definition |
|--------|------------|
| Day-of-week / venue / table-size split | Profit per night bucketed by `Session.date` weekday **in UTC**, normalised `Session.location` (trimmed, case-insensitive, null → "Unspecified"), and `entries.length`. `best`/`worst` are withheld unless two buckets clear `minSessions` |
| Attendance | Nights played ÷ group nights **since that player's first appearance**, plus current/longest attendance streak and nights missed in a row |
| Drought | Nights they played since their last winning night; `never won` is reported as such rather than as an infinite drought |
| Rebuy dollars | Σ `RebuyEvent.amount` — recorded events, or reconstructed from the total buy-in for nights that recorded none (never buy-in arithmetic; F-07) |
| Early departures | `SessionEntry.cashedOutAt`, counted only against nights where someone's exit was actually recorded — the response says how many those were |
| Best-night ranking | Where a night sits in that player's own career, ties to the earlier night |
| Co-attendance | Shared-night count for every pair, computed in one pass |
| Nemesis / favourite victim | Head-to-head record per pair, gated on a minimum shared sample and a 60% dominance floor |
| Story angles | Every candidate above, scored `weight × strength × confidence × recency`, deduped to one per family, best first. Never empty |

### Session Summary Analytics

In `/server/src/services/sessionSummaryService.ts`:

- **Ranking Changes**: Compare rankings before/after session date
- **Highlights**: Biggest winner/loser, most rebuys (calculated as extra buy-ins)
- **Streaks**: Consecutive wins/losses (minimum 2 games to display)
- **Milestones**:
  - Best session ever
  - Games played: 10, 25, 50, 100
  - Profit thresholds: $50, $100, $250, $500
  - First time top 3

### Settlement Calculator

In `/server/src/services/settlementService.ts`:

Minimizes transactions using greedy algorithm:
1. Calculate each player's net balance (cashOut - buyIn)
2. Separate debtors (negative) and creditors (positive)
3. Match largest debts with largest credits
4. Continue until all balanced

### Prize Pool

Pure functions in `/server/src/services/prizePoolRules.ts`, worked in whole cents. The client displays
the results and never recounts them.

**Counting buy-ins** (one player, one night, `base` = the pool's `baseBuyIn`): the entry's total
`buyIn`, rebuys included, divided by `base` and rounded up, at least 1.

| Total bought in, base $10 | Buy-ins | At $0.50 |
|---|---|---|
| $5 | 1 | $0.50 |
| $10 | 1 | $0.50 |
| $15 | 2 | $1.00 |
| $20 | 2 | $1.00 |
| $25 | 3 | $1.50 |

This count is separate from the rebuy counts used by statistics.

**The total** is buy-ins × `contribution` over completed, non-deleted nights dated within the pool,
deactivated players included. A live night shows its own contributions but joins the total only when
it ends.

**Who wins**

- Active players are ranked by net balance over those nights. A negative balance can still place.
- If the pool's first day falls in a season decided by points, they are ranked by points instead, counted
  over the pool's own nights. Keep the pool's dates equal to the season's, or the two tables can differ.
- **Minimum nights** = a third of the pool's nights so far, rounded up, at least 1. Standings has its
  own floor, so the two podiums can differ.

**Payout**

- Prize money = total − `trophyCost`, never below zero, split by the three percentages. Second and
  third round down to the cent; first takes the remainder.
- Tied players share equally the prizes of the places they occupy; spare cents go one each in name
  order.
- With points, tied means level on points, nights won and money.
- A place with no qualifying player is reported as `unassigned`, for the group to decide.

### Season Points

Pure functions in `/server/src/services/seasonPointsRules.ts`. Nothing is stored, and the client displays the
results without recounting them.

- **Places** — by cash-out minus everything bought in, in whole cents. With N players, first earns N and last
  earns 1. Level results share the average of the places they occupy: two tied for first of five get 4.5.
- **Leader hunt** — from the season's 11th night, everyone whose result is above the leader's earns 1 more, if
  the leader plays. The leader is whoever is first before that night; if first is still level after every
  tiebreak, nobody is hunted.
- **Tiebreaks** — points, then nights won (a shared first counts), then money.
- **Order** — nights count by date, then by when they were created, so correcting an old one can move later
  hunt points.
- Every completed night counts, and a missed one earns 0. Guests score. Deactivated players are hidden, but
  nobody else's points move.

---

## Deployment

### Railway Deployment

The app is deployed to Railway with PostgreSQL.

#### Environment Variables

```env
DATABASE_URL="postgresql://..."  # Railway provides this
PORT=3001
NODE_ENV=production
CORS_ORIGIN="https://[your-app].railway.app"
```

#### Deploy Process

1. Push to GitHub main branch
2. Railway auto-deploys
3. Runs build and migrations
4. App available at Railway URL

### Local to Production Migration

```bash
# Export from SQLite (local)
cd server
DATABASE_URL="file:./prisma/data/poker.db" npm run migrate:export

# Import to PostgreSQL (Railway)
DATABASE_URL="postgresql://..." npm run migrate:import
```

---

## Future Features

### Completed
- [x] Player vs Player Head-to-Head Stats (Insights → Rivalries)
- [x] Advanced Analytics Dashboard (Insights area)

### High Priority
- [ ] Session Templates & Quick Start
- [ ] Settlement Payment Tracking (mark as paid/pending)

### Medium Priority
- [ ] Achievement System (badges, unlockables)
- [ ] Photo Gallery per Session
- [ ] Player Notes & Tags
- [ ] Tournament Mode

### Nice to Have
- [ ] Export to PDF Reports
- [ ] Multi-Group Comparisons
- [ ] Smart Suggestions (AI insights)
- [ ] Real-time Sync (WebSockets)
- [ ] PWA (Progressive Web App)

---

## Development Guidelines

### Code Patterns

```typescript
// Components: Arrow functions
const ComponentName = () => {
  return <div>...</div>;
};

// Hooks: TanStack Query pattern
export const useEntity = (id: string) => {
  return useQuery({
    queryKey: ['entity', id],
    queryFn: () => api.get(id),
    enabled: !!id,
  });
};

// Mutations with cache invalidation
export const useCreateEntity = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity'] });
      toast.success('Created successfully');
    },
  });
};
```

### Best Practices

1. **Always read files before editing** - Never modify code you haven't seen
2. **Check TypeScript build** - Run `npm run build` before committing
3. **Test edge cases** - Empty states, no data, error handling
4. **Keep it simple** - Don't over-engineer, add only what's needed
5. **Cache invalidation** - Always invalidate relevant queries after mutations

---

## Troubleshooting

### Common Issues

**Port already in use:**
```bash
lsof -ti:3001 | xargs kill -9
lsof -ti:5173 | xargs kill -9
```

**Database issues:**
```bash
cd server
npx prisma migrate reset  # WARNING: Deletes all data
npx prisma migrate dev
npx prisma db seed
```

**Node version issues:**
```bash
nvm use 20.17.0  # Use .nvmrc version
```

**Build errors:**
```bash
npm run build  # Check for TypeScript errors
```

---

## Resources

- [Prisma Docs](https://www.prisma.io/docs)
- [TanStack Query](https://tanstack.com/query/latest)
- [shadcn/ui](https://ui.shadcn.com)
- [Recharts](https://recharts.org)
- [Tailwind CSS](https://tailwindcss.com)
- [Railway Docs](https://docs.railway.app)

---

**Built with care for poker players, by poker players.**

---

## Deactivated players

`Player.isActive = false` hides a player from every **derived** surface, and from nothing else. The
rule and its rationale are [D-010](docs/DECISIONS.md); the mechanism is the pure `filterRowsToActive`
in `server/src/services/activeRoster.ts`, applied between data access and computation so that every
`compute*` rule stays unaware deactivation exists.

**Excluded when deactivated**

Standings · group records · rivalries and the co-attendance grid · form board · player streaks ·
achievements and trophy case · The Belt (past reigns and current holder) · season recaps · trends ·
story angles, both their own and their appearances on other players' cards · the Dashboard's top
players and recent-night winner · session-summary rank changes, streaks and milestones · every
roster picker.

**Unaffected**

Session detail, entry lists, settlements, and session-summary highlights, night titles, `playerCount`
and `totalPot`. Those entries are load-bearing — settlements validate that buy-ins equal cash-outs —
and a six-player night stays a six-player night. Group-level totals (`netGroupProfit`,
`avgSessionSize`, and the angles payload's `totalSessions`) likewise stay whole, so a night only
departed players attended still counts in everyone's attendance denominator.

The **Players tab** keeps listing everyone; it is where they are managed, and their player card is
still reachable from it, showing their stats plus a "no longer on the active roster" note. The
**player colour registry** (`AppLayout`, D-009) also keeps the whole roster, so a deactivated player
renders in their assigned colour on the historical sessions they played.

Deactivation is **fully retroactive and fully reversible**: past seasons and belt reigns recompute as
if the player never played, and reactivating restores every surface exactly, because nothing derived
is persisted.

**How pickers filter:** `GET /players/groups/:groupId/players?activeOnly=true`.
