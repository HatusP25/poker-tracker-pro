# Backlog

The single **live** prioritized list of future work. When asked "what's next", pull from here.
When an item ships, remove it and add a [CHANGELOG.md](CHANGELOG.md) entry. When an item is
deferred mid-flight, give it a self-contained file in `docs/follow-ups/` and link it here.

> **Sources folded in here:** the production-hardening backlog
> ([docs/BACKLOG.md](docs/BACKLOG.md), PH-* — kept as history) and the detailed feature backlog
> ([docs/ai-audit/improvement-backlog.md](docs/ai-audit/improvement-backlog.md), IMP-*). Open items
> from those are listed below with their original IDs. This root file is the one to keep current.

**Filter every idea through the product north star:** this is a *fun, social home poker game app*
for a recurring friend group — not a debt tracker, not a grinder/bankroll tool. See
[docs/DECISIONS.md](docs/DECISIONS.md). Ideas that don't add real value to that audience don't belong here.

Legend: `P0` before anything else · `P1` now-ish · `P2` soon · `P3` someday. Effort: S/M/L.

> **2026-07-30 refresh.** Repopulated from a full codebase analysis
> ([docs/ai-audit/2026-07-30-codebase-analysis.md](docs/ai-audit/2026-07-30-codebase-analysis.md))
> and the feature plan derived from it
> ([docs/superpowers/specs/2026-07-30-feature-roadmap.md](docs/superpowers/specs/2026-07-30-feature-roadmap.md)).
> F-* ids below refer to that roadmap, which carries the full rationale, scope and risk for each.

---

## P0 — Data-safety

*(empty — F-01, F-02 and F-03 shipped 2026-07-30, see [CHANGELOG.md](CHANGELOG.md))*

> **Deploy action still outstanding:** `API_KEY` must actually be set in Railway for the gate to
> do anything, and the rollout is two-step — set `VITE_API_KEY` in the client build and confirm
> the header is sent *before* setting `API_KEY` on the server, or every write 401s. See
> [docs/SECURITY.md](docs/SECURITY.md#deploying-the-api-key).

## P1 — High value, ready to pick up

*(F-04, F-05, F-06 shipped 2026-07-30 and F-07 shipped 2026-08-02, see [CHANGELOG.md](CHANGELOG.md))*

> **No operator action required.** Rebuy counts are correct on read for every session, including
> old ones that never recorded rebuy events — recorded rows win, and sessions with none fall back
> to the derivation. `server/scripts/backfill-rebuy-events.ts` optionally *persists* that
> derivation (dry-run by default, `--undo --apply` to reverse); it changes no displayed number.

## P2 — Worth doing, not urgent

*(The stats restructure shipped 2026-09-01 — see [CHANGELOG.md](CHANGELOG.md). It closed the
"limited mobile charts" gap from the old product-gap analysis and the never-built IMP-002
day-of-week analytics, which now exists as one of three per-player splits.)*

- **[P2·S] Avatar uploads.** Split out of F-10, which shipped nicknames. Blocked on the same
  storage decision as F-12.
- **[P2·L] F-12 Photo upload + gallery.** `Session.photoUrls` has always been inert.
  **Blocked on a storage decision** (Railway volume vs external object store) — that call is the
  user's, and it's why this is L.

## P3 — Someday / ideas

- **[P3·M] F-14 Luck across a season.** Unluckiest, luckiest, all-in record and worst bad beat, from the
  saved hands (D-017). Wait until players have about five all-ins each; "no all-in" and river all-ins
  don't count towards luck. Also open: the hand in the WhatsApp message.
- **[P3·M] Achievements / badges** as persisted unlockables (currently computed live, not stored).
- **[P3·L] Tournament mode** (placements, blind structures) — only if the group actually plays tournaments.
- **[P3·M] Export to PDF reports** (season recap, player cards).
- **[P3·M] PWA / offline** — revisit *after* F-06, not before.
- **[P3·S] Multi-group comparisons.**

## Hygiene

*(cleared 2026-08-02 — Vite scaffold deleted, dead trend endpoints retired, stale ai-audit docs
marked superseded)*

Opened by the 2026-09-01 stats restructure:

- **[P3·S] `client/src/lib/locationStats.ts` is orphaned.** Its only consumer was the venue chart,
  which was replaced by the per-player split matrix. Keep or delete — it is unit-tested either way.
- **[P3·S] Orphaned `dark:` variant pairs in `players/TrophyCase.tsx`.** The app is hard-locked
  dark, so the light half of each pair can never render. Cleared everywhere else.
- **[P3·S] `/angles` takes no window.** Story angles are career-wide, so a season- or
  timeframe-scoped standings board says so rather than qualifying every chip. Only worth doing if
  season-scoped stories are actually wanted.

---

## Explicitly NOT doing (rejected — don't re-add without re-deciding)

- **Cross-session debt ledger / "who owes whom over time."** Out of product scope. (DECISIONS §D-001)
- **$/hour, variance, std-dev, and other grinder/bankroll metrics.** Wrong audience. (DECISIONS §D-002)
- **Full auth / multi-user (IMP-011).** F-03 buys the actual safety for ~2% of the cost. Revisit
  only if a second, non-friend group is onboarded.
- **Redis / backend caching / leaderboard pagination.** Imaginary at home-game scale; F-08 covers
  the real (code-clarity) problem.

See [docs/DECISIONS.md](docs/DECISIONS.md) for the reasoning behind the first two.
