---
title: "Bounded Native history for 1.4 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Bounded Native history for 1.4”."
---

# Bounded Native history for 1.4

Branch `native-history-14` starts at `origin/main` revision `f7e92b3` (v1.4.1).
This is a private candidate for Muse review. All readings came from fixtures.

## What changed

Homebridge already passed its storage path to the Native worker in 1.4.1.
This change keeps its SQLite format, address hash and batching rules. It
applies retention to saved and pending observations together before selecting
a requested period. A correction replaces one timestamp and revises the
charging estimate without making the reading younger.

Each configured Native address gets a private file under
`<Homebridge storage>/homebridge-harvest-pod/native-<sha256>.db`. History
covers up to 31 days from the newest source observation, capped at 8,928
rows. Pruning runs on commit. The database page budget is 4,096 pages of
4 KiB each (16 MiB), excluding the transient rollback journal. A normalized
sample has a 4 KiB limit. Observations and query boundaries use UTC.
Evening forecasts retain the existing Pacific tariff assumption.

At the 300-second floor the simulated day produced 24 history commits
for 288 readings plus 288 repeats. The worker flushes at 12 pending readings,
on a new or corrected sample after an hour, and on orderly shutdown. A failed
write backs off for an hour and keeps only the newest batch. A hard stop can
lose that batch. Commit counts exclude the separate Pod spacing clock and
do not measure physical SD writes.

The worker checks SQLite on open and validates stored rows against the
normalized model and database timestamp. A damaged row makes its requested
span unavailable. Harv can still report current readings. Estimates that
depend on unreadable history report `history_unavailable`. No automatic
deletion or repair occurs. Consistent but inaccurate measurements cannot
be detected by structural validation.

## Verification

On Linux x64 with Node.js 24.22.3, `npm run test:coverage` passed 179 of
179 tests with 97.98% line coverage and 96.72% branch coverage.
`npm run check:docs` and `npm run pack:local` passed. Gitleaks 8.30.1
found no secrets in the candidate, synthetic fixture log or packed archive.

- `test/native-history.test.mjs` covers pending bounds, restart with three
  saved evenings, refill, flow, runtime, stale age, corrected charge, invalid
  JSON, mismatched clocks and derived fields, oversized rows, a broken file
  and incompatible SQLite pages. No logger database is supplied.
- `test/pi-logger.test.mjs` checks committed retention, batching, missing and
  zero values, clean shutdown, isolation and write failure backoff.
- The catalog checks cover all 20 read-only MCP names and grade 25 questions
  plus ten additions. Paired energy and room evidence still require their
  own inputs.
- A disposable Homebridge child tested pairing, identity across restart and
  reinstall, stale faults and recovery. Apple Home, Siri and Home Assistant
  remain unverified on clients. No live installation or release was attempted.

## Operational scope and rollback

The Pod request sequence, 300-second floor, credentials, pairing material,
accessory UUIDs and bridge configuration are unchanged. No installer login
or Pod setting changes. To roll back the code, restore v1.4.1 while retaining
the existing Homebridge configuration, persistence and history files. That
version reads the same schema. Any live change requires separate approval.
