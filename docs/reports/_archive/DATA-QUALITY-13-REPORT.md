---
title: "Data quality and source recovery for 1.3 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Data quality and source recovery for 1.3”."
---

# Data quality and source recovery for 1.3

Candidate branch `data-quality-13`, based on `main` at `dab31ee` (v1.2.1).

## What changed

- Source age drives the shared reading status. At 5 minutes and exactly 15
  minutes the reading is `fresh`. Past 15 minutes it is `stale`. At 60
  minutes it is `dead` and current values disappear. The timestamp and age
  remain visible. HomeKit pushes its stale fault from observation expiry
  and clears it when fresh evidence returns.
- The logger compares status gallons with same-timestamp raw Pod `SOC` in
  110 °F equivalent gallons. The 0.1 gallon tolerance allows display
  rounding. A disagreement withholds tank percent and gallons. Independent
  fields and genuine zeroes remain usable. Temperature probes represent
  distinct plumbing points. Stratification and thermal recovery lag remain
  outside the model.
- Properties, profile, and software have independent receipt and failure
  records in local state and `system_health`. A valid primary reading survives
  timeouts, HTTP failures, and malformed metadata. Derived fields that require
  the failed endpoint become unavailable.
- A rollback faults the current reading until a distinct valid timestamp
  advances beyond the rolled-back sample. The new timestamp can be below
  the former high-water mark. A rejected future observation stays rejected
  on repeat. A corrected append can restore current readings while the old
  row remains in SQLite.
- The v1.2.1 README rewrite broke checks for packaged links and the documented
  accessory order. The README now links to the repository's contributor guide
  and lists the canonical accessory order.

[Reading contract](../../../docs/API-CENSUS.md#plugin-reading-contract) · [Accessory behavior](../../../docs/ACCESSORY-PRESENTATION.md)

## Verified locally

| Check | Evidence |
| --- | --- |
| Coverage | `npm run test:coverage` on Linux with Node 24.22.3 and `HARVEST_LOG_SAMPLE` set. 114 passed. Lines 97.50% against 97% and branches 95.61% against 94%. |
| Canary | `npm run test:canary` passed 9 of 9 with `HARVEST_CANARY_DB` pointing to a scratch SQLite fixture generated from `familyRows`. |
| Native read isolation | A real stalled fake Pod response hit the eight-second properties deadline. A profile HTTP error and unusable software response occurred in that same poll. REST, MCP, and HAP kept the valid current readings and showed the missing dependent fields. Successful metadata retries advanced only metadata time on the duplicate observation. |
| Source boundaries and agreement | Fake Pod and scratch SQLite held the same timestamp across 5, 15, and 60 minutes. Fixtures checked zero, missing, single, rounded agreement, and disagreement cases, including separate supply and mixed temperatures. |
| Clock recovery | Scratch SQLite rolled back, held a duplicate, resumed below its old head, then recovered from a future row that remained in the database. HAP faults and fresh reads, safe structured logs, and derived draw continuity were checked. |
| HomeKit expiry and continuity | A HAP fixture observed `StatusFault` pushed at 15 minutes plus 1 ms without another native request. The disposable Homebridge 2.5.1 child paired from its QR payload and kept identifiers across restart and reinstall. It faulted on stale data and recovered on a fresh logger write. |
| Dashboard | Headless Chromium 156 showed stale values and their age, withdrew values at 60 minutes, and displayed 0% after a fresh zero reading. |
| Package and privacy | Packed and installed to a disposable prefix. Gitleaks 8.30.1 passed the candidate, history, packed archive, and synthetic log sample. |

## MCP acceptance

The fixture suite exercised the same 15 registered MCP names and schemas.
The catalog's original 25 acceptance cases retain these candidate grades.
[Catalog test cases](../../../docs/HARVEST-POD-MCP-TEST-CASES.md)

| Cases | Candidate grade |
| --- | --- |
| 1–4, 8, 10 | Verified in fixtures for tank, domestic water, heat pump, thermostat call, flow history, and health. Pump stage remains unavailable. |
| 5, 7 | Verified with synthetic paired thermostat and meter exports. Both require paired evidence from the owner. |
| 6 | Unavailable pending a verified vendor report read. The tool reports that limit. |
| 9 | Partial. The fixture shows rate plan and firmware. Schedule intervals and reserve remain unavailable through this tool. |
| 11–15 | Roadmap. Recovery grade, coast grade, free cooling, shifting value, and period comparison have no registered tool. |
| 16–18 | Roadmap. This lane supplies a tank disagreement signal. Anomaly scanning, carbon mix, and simulation remain open. |
| 19–23 | Roadmap. Away watch, morning brief, drift check, freeze guard, and guest readiness have no registered tool. Health reports firmware and metadata failures. |
| 24–25 | Gated. Boost and reserve setting are outside the read-only product scope. |

## Open questions

- Do approved Pod and logger exports justify the 0.1 gallon agreement
  tolerance across firmware and logger builds? The fixture proves the rule,
  while production rounding and backfill practices still need field evidence.
- Do any supported loggers backfill status rows after the current sample, or
  use tables without SQLite rowids? Current selection uses insertion order
  for ordinary append tables. A table without rowids can require its bad
  timestamp head to be replaced, removed, or overtaken.
- Could the logger provide a persistent observation sequence? Automatic
  history estimates currently exclude timestamps through the last known
  discontinuity. A large forward clock step can delay those estimates even
  after live fields recover. Explicit history remains timestamp-ordered.
- Live Pod reads and Apple Home, Siri, and Home Assistant client evidence
  remain open. Pairing was verified with a disposable child bridge and
  software HAP client.
