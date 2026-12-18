---
title: "Safety bounds and failure messages for 1.3 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Safety bounds and failure messages for 1.3”."
---

# Safety bounds and failure messages for 1.3

Candidate branch `safety-bounds-13`, based on `origin/main` at `dab31ee` (v1.2.1).

## What changed

- Water-temperature sentences in Siri, the dashboard and MCP pair a **140 °F (60 °C) Legionella storage floor** with a **120 °F (49 °C) mixed-water scald ceiling at fixtures**. Storage guidance is above the floor. Fresh readings flag a tank at or below 140 °F and mixed water above 120 °F. Stale or missing readings leave the comparisons unknown. The choice uses the CDC potable-water system storage reference and the CPSC scald alert. [Safety and failure modes](../../../docs/SAFETY-AND-FAILURE-MODES.md)
- Harv distinguishes stale telemetry, a failed Pod or logger read, and a fresh sample with missing pump power. Fresh zero watts stays idle. Siri and MCP share the current pump sentence, and MCP reports logger runtime for its historical window independently. The dashboard keeps stale instruments frosted and labels the pump status. The existing HomeKit communication fault covers missing or stale readings. A nonzero refill estimate requires current pump power evidence.
- Reserve remains an estimate input for showers, baths, and the evening forecast. The no-control rule is explicit beside the reserve and forecast calculations and in the owner docs. The candidate adds no requests to the Pod and retains the 300-second Native Pod polling floor with backoff.
- The coverage run reproduced two v1.2.1 documentation failures on the base. The packaged README now links to the repository's contributor guide, and the presentation test checks the owner's unnumbered Apple Home table.

## Verified locally

| Check | Evidence |
| --- | --- |
| Coverage | `HARVEST_LOG_SAMPLE` with `npm run test:coverage` on Node v24.22.3. All 116 tests passed. Line coverage was 97.45% against a 97% floor. Branch coverage was 95.16% against a 94% floor. |
| Boundaries and failure fixtures | Both transports covered 139.99, 140 and 140.01 °F storage, 119.99, 120 and 120.01 °F mixed, a tank reading in the growth range, and missing and zero measurements. HAP, HTTP, and MCP fixtures covered stale age, source failure, missing power, recovery, and measured idle. |
| MCP compatibility | The listing test matched all 15 names, natural-language utterances, and read-only annotations. Catalog cases 1–5, 7–8, and 10 retain fixture evidence. Case 6 remains unsupported, case 9 retains observed fields and explicit limits, cases 11–23 are roadmap work, and cases 24–25 remain gated. [Acceptance questions](../../../docs/HARVEST-POD-MCP-TEST-CASES.md) |
| Logger canary | `npm run test:canary` passed all 9 checks against a synthetic SQLite fixture provided through `HARVEST_CANARY_DB`. |
| Dashboard | The desktop and mobile browser fixture passed in local Chromium. The fixture covers paired limits, a stale pump, and logger unavailability. The environment denied the WebKit download. |
| Packaging and privacy | `npm run pack:local` and disposable installation passed. Gitleaks v8.30.1 passed on history, the candidate, the packed archive, and the synthetic coverage log. The Native read fixture passed under a socket trace with zero non-loopback IP connects. |

## Open questions

- Can a supported firmware read expose a dedicated heat pump connectivity or fault signal? The candidate reports a loss of telemetry and preserves unknown pump state until there is evidence.
- What exact text do Apple Home and Siri show or speak for the communication fault on the intended client versions? The disposable HAP fixture verifies the bridge response. Apple client wording and installed-target behavior still need client evidence.
