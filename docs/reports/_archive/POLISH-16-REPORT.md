---
title: "POLISH-16 · Whole-tree polish | Harv archive"
description: "Archived Harvest Pod engineering report covering “POLISH-16 · Whole-tree polish”."
---

# POLISH-16 · Whole-tree polish

December 18, 2026 (UTC) · branch `polish-16` · base `main` v1.5.6,
`1b4a6631250de8d52218b9d93927e4a4d324e9af`.

## Candidate

The requested maintenance lane starts from the fetched v1.5.6 release.
The package version, twenty-tool MCP contract and six HomeKit instruments
keep their existing identities. The candidate uses synthetic fixture reads
and disposable storage. Design implementation follows the existing Muse
source and tokens. The local interface, packaging and Pages source are
staged for review, with no npm release, Pages deployment, or live-install
change authorized by this lane.

- **Owner documentation.** The README starts with the vessel, installation,
  QR pairing and the first reading. Detailed polling, freshness, retention,
  and safety guidance sits with the accessory and owner guides. The Siri and
  Home Assistant sections retain the actual scope of prior client evidence.
- **Pages.** The storefront leads with the 32% synthetic vessel capture and
  install action. It shows the six Apple Home instruments as an illustration
  and the fresh and offline Harv fixture screens side by side. The demo
  presents an interactive vessel, a labeled reserve and alternative shower
  and bath counts, with a keyboard-accessible slider. Existing canonical
  Harv art and the earlier synthetic concept video are retained and labeled.
  The shared layout provides navigation, responsive styling and a skip link.
- **Code.** `core/index.mjs` is the stable facade over transport selection,
  `state.mjs` and shared model/error handling. `logger-snapshot.mjs` owns
  read-only snapshot I/O and WAL handling. `history-range.mjs` contains shared
  calendar and time-window validation. The bridge scheduler now lives beside
  the polling policy in `homebridge/polling.mjs`. `mcp/catalog.mjs` owns the
  definitions and input validation, with dispatch in `mcp/tools.mjs`.
  Existing integration exports stay available. Removed the unused internal
  `observedFlow` export, a redundant retry wrapper and assignment, and an
  unused test import. Clarified local names and comments around timing and
  logger queries. The package allowlist includes the five new implementation
  modules and keeps the synthetic remote pilot out of the npm archive.
- **Maintenance.** The [repository guide](../../../docs/architecture.md) maps the
  reading lifecycle and test entry points. The Pages index reaches every
  current top-level guide, the report index lists all historical lanes, and
  both agent indexes are identical. Consistency checks enforce published
  version/count, canonical Harv spelling, generated Pages token CSS,
  guide/report indexing and distinct release entries. The link checker now
  includes community and GitHub template Markdown alongside other docs.
  Changelog records this work as unreleased and preserves the previous
  release dates.

## Local proof

Linux x64, Node.js 24.22.3, locked npm dependencies. The base passed the
same fixture suite before edits. Coverage floors remain 97% lines and 94%
branches.

| Check | Result |
| --- | --- |
| Base `npm run test:coverage` | 201 passed, 0 failed, 98.14% lines, 96.22% branches. |
| Candidate `npm run test:coverage` | 201 passed, 0 failed, 98.15% lines, 96.22% branches. |
| `npm run check:consistency` | Passed. v1.5.6 and 20 read-only tools, zero diagnostics. |
| `npm run check:docs` | Passed, including community and template links. |
| `npm run test:ui` (Chromium 156.0.8078.79) | 3 passed. Settings, first run, and companion app at desktop/mobile widths. Harv installs its shell, ages offline, expires, and handles key revocation. |
| `HARVEST_CANARY_DB= npm run test:canary` | 10 passed. Synthetic SQLite calculations and source bytes unchanged. |
| `node --test test/privacy.mjs` | 2 passed. Denied Native read stopped at the first GET. The polling/UI/REST/MCP fixture observed exactly five credential-free GETs after the optional rate-plan read. |
| `npm run pack:local` and disposable consumer install | Passed. Reviewed 72-file archive, packaged worker, SQLite history, local PWA and scoped read, including zero charge. |
| Static analysis | Unused binding, unused assignment and unreachable-code rules passed across package, script, test and Pages JavaScript after cleanup. |
| Pages source preview | Liquid/Markdown renderer with Pages project subpath and Chromium verified five routes at 1280, 390 and 320 px, no horizontal overflow or page errors, image loading, owner navigation and keyboard slider endpoints. Inspected desktop and phone captures. |

The fixture suite includes an actual disposable Homebridge child that pairs,
keeps identity across restart and reinstall, faults stale reads, recovers and
rolls back a logger source change. It verifies native five-minute spacing and
backoff, duplicate observation aging, clock reset recovery, read-only switch
and valve behavior, missing probes versus zero, stale HomeKit/MCP/REST/UI
projections, scope and credential handling, and structured log redaction.
The demo fixture exercises all 101 integer charge levels and checks that the
vessel matches the percentage and both capacity counts spend one reserve budget.

### Baseline comparison

Loaded the original core facade and MCP dispatch source from the base Git
revision with the same dependency modules and normalized synthetic inputs.
Compared the candidate's public core and MCP exports and the serialized
MCP tool definitions. The catalog is identical (SHA-256 of its JSON:
`c72c7bfe4c7ecea9d7668be05e61a5605323ad81bbc58ae4e39bb39c022c027b`).

Across Native and logger-db, compared eight stages per transport (empty,
fresh, duplicate, stale, expired, zero-valued recovery, missing probes,
and source failure). All 16 state, Siri projection and event comparisons,
and all 320 complete MCP responses (20 tools at each stage) matched exactly.
The full base and candidate fixture runs independently exercise transport I/O,
worker lifetime, pairing, history and wire contracts.

## MCP acceptance questions

Local fixture grades retain the limits of the
[25-question evidence ledger](../../../docs/HARVEST-POD-MCP-TEST-CASES.md).
The full suite and catalog equivalence establish the same shipped contracts
and current fixture behavior in this candidate. Agent routing and spoken
client results still require client evidence.

| Case | Local result |
| --- | --- |
| 1 `tank_state` | Fixture, charge and equivalent gallons with reserve/plan context. |
| 2 Shower question | Fixture, inference from sustained sampled flow, no person identification. |
| 3 `heat_pump_state` | Fixture, current state where power exists and observed runtime from history. |
| 4 `house_calls` | Fixture, demand and observed equipment response. |
| 5 `last_night_recovery` | Conditional fixture with paired thermostat evidence. |
| 6 `energy_report` | Unavailable, vendor report contract remains uncaptured. |
| 7 `cost_truth` | Conditional fixture with paired meter and tariff evidence. |
| 8 `flow_events` | Fixture, sample-based estimates. |
| 9 `schedule_read` | Partial fixture, observed rate selector and firmware where available. Reserve and intervals remain unavailable. |
| 10 `system_health` | Fixture, source age and reachability. |
| 11–18 | Absent: recovery grade, coast grade, free cooling share, shifting value, period comparison, anomaly scanner, carbon mix and scenario simulator. |
| 19–23 | Absent as standing jobs: away watch, morning brief, drift check, freeze guard and guest-ready watch. Related read tools retain their narrower evidence. |
| 24–25 | Gated and absent: boost hot water and set reserve. |

## Privacy and review boundaries

Gitleaks 8.30.1 (CI version, downloaded asset checksum verified) scanned
fetched Git history, the candidate and its synthetic log sample, and the
actual archive and extracted package. Zero findings. Reviewed the canonical
Harv model and sampled the existing synthetic concept video. No household
footage or new character art was added. Fixture and preview outputs stay
in ignored local storage.

The coverage, canary, browser and install results above are local verification.
The Pages preview used Liquid and Markdown because Jekyll is unavailable in
this environment. GitHub Pages rendering/publication, the other supported Node
versions and WebKit require their respective CI or publication proof. Real
owner pairing and upgrades, Apple Home tiles, Home Assistant client behavior,
Siri routing/spoken delivery and Matter remain outside the fixture evidence.
A separate Muse review and owner approval are required for a live change or
public release.

For review, see the [master plan](../../../docs/HARVEST-POD-MASTER-PLAN.md),
[design language](../../../docs/HARVEST-POD-DESIGN.md), [release checklist](../../../MAINTENANCE.md#release-checklist)
and [Homebridge verification checklist](../../../docs/HOMEBRIDGE-VERIFICATION.md).
