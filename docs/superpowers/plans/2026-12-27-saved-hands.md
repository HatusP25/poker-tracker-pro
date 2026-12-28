# Saved hands Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Save big hands from the live odds calculator, list them on the night, and pick a Hand of the Night.

**Architecture:** One additive table holding only cards, all-in street and pot. The server validates and
puts hands in a fixed order; the browser recounts odds in the existing worker and picks the best hand.

**Tech Stack:** as the repo; no new dependencies.

**Spec:** [2026-12-27-saved-hands-design.md](../specs/2026-12-27-saved-hands-design.md)

## Global Constraints

- The migration only creates `saved_hands`. No write touches entries, rebuys, settlements or sessions.
- `/odds` saves nothing. Viewers see no save or delete button.
- The all-in street is required in the form and never preselected.
- Commit only with the whole suite green. Do not push.

## Review Focus

- The same hand entered in another seat or card order: one row, not two.
- A restore of a 2.0.0 file: never wipes hands; a re-saved hand must not abort a merge.
- The line under a hand must not call a bad beat from before the money went in.
- A worker that fails: cards and pots still show.
- A pot that is not a number must not be saved as "no pot" without saying so.

## Tasks

- [x] **1. Server rules.** `server/src/services/handRules.ts`: `parseHandInput(body, nightPlayerIds):
  HandInput` throws `ValidationError`, returns the hand in fixed order. Tests in `handRules.test.ts`.
- [x] **2. Table, service, API.** `SavedHand` in the schema, migration, `handService.ts` (`list`, `save`,
  `remove`), `handController.ts`, three routes in `routes/sessions.ts`. Tests in
  `tests/integration/savedHands.test.ts`.
- [x] **3. Backups.** `savedHands` in export, import, tallies; version `2.1.0`; refuse a replace that would
  lose hands. Tests in `backupService.test.ts` and `backup.test.ts`.
- [x] **4. Client logic.** `lib/odds/savedHand.ts`: `toReady`, `handKey`, `fromAllIn`, `handOfTheNight`;
  `savedVerdict` in `verdict.ts`. Tests beside them.
- [x] **5. Client UI.** `hooks/useSavedHands.ts`, `components/odds/SaveHand.tsx`,
  `components/odds/NightHands.tsx`, wired into the live, night and settlement pages.
- [x] **6. E2E** in `e2e/saved-hands.spec.ts`, screenshots, full suite, docs (D-017, CHANGELOG, WORKLOG,
  BACKLOG F-13, DOCS).
