---
title: "Natural speech for Harv | Harv archive"
description: "Archived Harvest Pod engineering report covering “Natural speech for Harv”."
---

# Natural speech for Harv

Branch `natural-15` starts at `84512ee` (main v1.5.2). Verification used synthetic fixtures in the cloud workspace. No live Pod, installed bridge, pairing data or service was touched.

## What owners hear

The day and week summaries now describe water use and pump operation separately so gaps in one set of readings don't imply coverage in the other. A synthetic day with fractional intervals produced this reply.

> Here's what I saw for yesterday in UTC. I tracked hot water use for 23 hours and 56 minutes and counted about 18 gallons. The heat pump ran for 1 hour during 23 hours and 56 minutes of readings. I left out gaps in the readings.

Spoken durations round to minutes once they reach a minute. Small positive amounts stay distinct from zero. Gallon estimates round for speech only. A wash or guest plan just over the available amount still gets a warning even when rounding makes the two numbers look equal.

Harv names the missing reading, input, or history limit when an answer is unavailable. Error sentences use fixed wording so a failed read cannot put a path or raw exception into speech. For example, a wash with no estimate gets this reply.

> I need a hot water estimate between 0 and 10,000 gallons for that wash.

## Verification

- All 20 read-only tools have sentence checks before the first reading, with fresh data and after 16 minutes. Fixtures reject long decimals, scientific notation, large second counts, technical shorthand and unexplained failures. They pass shower counts to `guests_tonight`, hot water gallons to `laundry_ok` and UTC start and end times to `leak_watch`.
- The long-day test preserves UTC bounds, 17.73 estimated gallons and approximately 86,152 seconds of coverage in the structured answer. It also checks the week, leak, pump and cost replies. Source ages, measurement precision, decision thresholds and pairing behavior are unchanged.
- `npm run test:coverage` passed all 184 tests on Node 24.22.3 with 98.07% line and 96.84% branch coverage. The disposable child bridge paired, retained identity through restart and reinstall, faulted on stale data and recovered.
- An offline speech check captured 602 replies across 99 fixture tests, including all 20 tools and rejection cases. FFmpeg Flite rendered all 249 distinct replies to nonempty audio. This verifies synthesis only. No human listening session or live Siri check took place.
- Gitleaks 8.30.1 found no leaks in the staged changes or synthetic sample log.

## Existing repository checks

The separate consistency and documentation checks still fail. The same checks on an isolated copy of `84512ee` produced identical diagnostics. The 16 consistency messages cover package and documentation versions and three missing report links. The five link warnings concern the repository Discussions URL. This branch adds its own report to the index and leaves the unrelated release and documentation issues unchanged.
