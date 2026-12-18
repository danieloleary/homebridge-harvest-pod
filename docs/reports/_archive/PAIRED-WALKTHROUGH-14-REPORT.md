---
title: "Paired walkthrough · audit item 1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Paired walkthrough · audit item 1”."
---

# Paired walkthrough · audit item 1

Branch `paired-walkthrough-14` from `origin/main` at `f7e92b3` (plugin
v1.4.1). [Owner walkthrough](../../../docs/PAIRED-WALKTHROUGH.md) and
[README](../../../README.md#what-harv-sends-to-apple-home) cover setup, Harvest
room assignment, six readings, charge fallback, taps, faults and recovery.
The local pack list and its test include the guide and both synthetic SVGs.

## Verified locally

Linux, Node 24.22.3, synthetic inputs only. The fresh illustration uses
the [child bridge fixture](../../../test/child-bridge.test.mjs). UTC times illustrate
the sequence. Both SVGs were rendered and inspected.

- `npm run test:coverage` passed 173/173 with 97.85% lines and 96.67%
  branches. Tests cover all 20 read-only MCP names, Native pacing, packaged
  guide links and structured logs.
- The disposable software controller retained IDs across restart and
  reinstall, read 25% twice, saw all seven stale reads fail and read 44%
  twice after recovery. Five non-battery fault flags cleared.
- `npm run test:canary` passed 9/9 with four synthetic logger rows.
  `npm run check:docs` checked 103 links.
- Targeted scan of added lines and the generated structured log sample
  found no pairing values, network addresses, credentials or session data.

## Evidence owed

The December 17, 2026 Garage failures are family-reported. The Harvest
room step is a test suggestion. Actual Apple Home grouping, charge fallback,
tap display, stale and recovery presentation, native Siri responses,
Shortcut speech and Home Assistant behavior still need client evidence.
Record client version, UTC time and redacted outcomes privately.

No installed system was accessed. No runtime, identity, pairing storage,
authentication or polling change. Native retains its 300-second floor.
Rollback is a revert of this documentation and packaging commit. No bridge
action is needed. No release or deployment.
