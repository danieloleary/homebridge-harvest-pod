---
title: "Polling interval and reading expiry | Harv archive"
description: "Archived Harvest Pod engineering report covering “Polling interval and reading expiry”."
---

# Polling interval and reading expiry

2026-12-17 UTC · Audit item 2 · `polling-trap-14` · Base `origin/main` at `f080cdb` (v1.3.0)

## Findings

The schema accepts polling intervals from 300 to 3600 seconds. HomeKit faults
when an observation is more than 900 seconds old. A duplicate observation
keeps its original timestamp. With instant polls and a new observation at
each poll, an 1800-second interval leaves HomeKit stale for about half the
cycle. At 900 seconds, an observation that arrives already aged or a poll
that takes time to complete can still leave a gap.

Advanced settings recommends the five-minute default and warns at 900
seconds and above. It shows when the displayed bridge reading or preview
goes stale in UTC, using the source timestamp. The schema description gives
the same timing and HomeKit warning. The warning is advisory. Saved settings
remain valid throughout the existing range, and the Native minimum is 300
seconds. HomeKit still faults stale reads and the UI withholds stale
estimates. [Freshness rule](../../../packages/core/model.mjs) · [HomeKit expiry timer](../../../packages/homebridge/index.mjs)

## Evidence

- Verified `npm run test:coverage` on Linux x64 with Node 24.22.3 and UTC.
  All 149 tests passed with 97.62% line coverage and 96.49% branch coverage.
  The suite verified the 15 MCP tool names and read-only contracts, plus the
  disposable child bridge's QR pairing, accessory IDs across restart and
  reinstall, stale characteristic errors, and recovery. [MCP fixtures](../../../test/mcp.test.mjs) · [Child bridge fixture](../../../test/child-bridge.test.mjs)
- Verified the real poller with synthetic observations at 899, 900, and
  1800 seconds. The 899-second poll refreshed before expiry. At 900 and
  1800 seconds, the 500 ms-old first sample stayed fresh through its
  deadline, went stale one millisecond later, and recovered at the next
  fresh poll. [Polling fixtures](../../../test/polling.test.mjs)
- Verified both browser fixtures in headless Chromium. The settings fixture
  covered a saved 900-second interval, draft values on both sides of the
  boundary, live and preview deadlines in UTC, duplicate timestamps, stale
  estimates, and missing readings. [Browser fixtures](../../../test/ui.mjs)
- Verified local tarball installation and packaged logger reads in a
  disposable prefix. The Gitleaks checks covered the candidate, the packed
  artifact, and the synthetic runtime log. [Packed installation fixture](../../../test/packed-install.mjs) · [Verification workflow](../../../.github/workflows/verify.yml)

## Open questions

- How often do 900-second settings show No Response on installed bridges?
  The fixture establishes the mechanism. Observation age and poll duration
  determine the gap on a given installation.
- Would owners who edit Homebridge JSON directly benefit from a startup log
  entry as well as the schema guidance?
