---
title: "Comfort ledger · lane 18 | Harv"
description: "Staged Dec 18 comfort ledger candidate with synthetic logger evidence, MCP contracts, and responsive dashboard and demo screenshots."
---

# Comfort ledger · Dec 18 master build

**Staged candidate** on `comfort-ledger-18`, based on fetched `origin/main` at
`cc1170c4e44ce93bdbb038fdb506db5c5da7f9a9` (v1.6.3). The branch adds a
read-only ledger and observed schedule learning using the shared telemetry brain.
All measurements here are synthetic. The package version remains 1.6.3. Design source was amended before the surfaces. No new token values were needed, and the canonical vessel mark is retained.

## What is implemented

| Owner question | Candidate evidence and limits |
| --- | --- |
| Warmth bought this morning | Estimated heat pump electricity in kWh from covered power intervals from local midnight to noon Pacific, or the latest accepted morning sample. Missing intervals stay uncovered. Monetary cost, total system electricity and room warmth require independent evidence. |
| Coast tonight | Existing evening reserve forecast leads with the favorable outcome when supported. The elapsed 4–9 pm Pacific peak also has observed pump runtime, coverage and signed equivalent gallon change when continuously covered. The remaining hot-water estimate excludes space heating and standing tank losses. The tariff is an assumed EV2-A window. |
| Vacation hold | The controller hold is unknown. Current pump, demand and heat-delivery observations are available when fresh. The existing synthetic 60 °F paired room example demonstrates an observed historical room target. It cannot prove a controller vacation mode. |
| Learned schedule | Refill window, trough and peak coast are derived from hourly observations of completed Pacific days. Each participating hour has at least 85% joint coverage at the logger cadence. At least three of the last seven completed days are needed, with a majority agreeing for each recurring run. DST transition days are excluded. |
| Harv voice and MCP | `comfort_ledger` adds a 21st local, read-only tool with typed coverage, nullable evidence and human utterances. `schedule_read` returns the learned pattern, while configured intervals and schedule reserve remain null. The ledger is shared by the owner dashboard, `/state.json` and `/sentence?question=comfort_ledger`. |

Schedule learning selects the longest recurring hourly refill run with net
charge gain and charging for at least half of covered time. Trough is the
lowest median hourly charge when the typical daily range is at least one
percentage point. Peak coast is the longest recurring range inside the assumed
4–9 pm peak with positive charge, at least 90% observed idle time and no net
charge gain. These times summarize observed behavior and make no promise
about a future controller action. Sparse history, missing fields and stale or
unavailable readings withhold the applicable answers. Same-timestamp
corrections update derived evidence without refreshing the source clock.
Pacific midnight rolls daily measurements over even when the previous sample
is still fresh.

The prior paired room and priced meter tools remain available. An optional
extension that would have included their underlying owner exports in the
ledger was rejected by the automatic approval review because this lane is
authorized for fixture-only reads. The ledger reports the associated fields
as unknown and uses only the already-supported normalized telemetry.

## Fixture receipt

Synthetic logger file constructed from [daily-pattern fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/fixtures/comfort.mjs)
at 18:00 Pacific, January 4, 2026. The three prior days repeat a charge cycle,
with power and flow recorded at five-minute intervals.

| Measurement | Result |
| --- | --- |
| Thermal Battery | 79%, 172.9784 equivalent US gal, approximately 113 gal above the assumed 60 gal reserve |
| Morning pump energy | 3.01 kWh, 720 of 720 minutes covered |
| Remaining hot-water draw | 20 US gal from three comparable evenings. Forecast supports reserve at midnight Pacific under the same routine. |
| Elapsed peak | 0 pump runtime minutes, 120 of 120 elapsed minutes covered, tank change −17.02 equivalent US gal |
| Refill window / trough / peak coast | 06:00–09:00 / 05:00 at 22.84% / 16:00–21:00 Pacific |
| Vacation hold | Null. Pump resting, no heat call or observed heat delivery. |
| Programmed schedule | Intervals and schedule reserve null. `availability: partial` from learned patterns. |

The demo uses the same illustrative three-day pattern and 20-gallon evening
estimate. Its charge slider changes the budget and verdict. At 79% the whole
gallon budget is 112 with 3 shared baths or 11 showers as alternatives. At low
charge the verdict changes to below reserve. The slider rejects missing or
out-of-range input, and the normalized model still clamps displayed percent
to 0–100 while preserving valid above-capacity equivalent gallons.

## Responsive evidence

Headless Chromium 156.0.8078.79, desktop 1024 px and phone 390 px. The app was
served locally with a disposable SQLite fixture, and the demo Markdown was
rendered locally with its actual shared stylesheet and script. Screens
capture the content through the ledger, including its synthetic identification.
The dashboard masthead was annotated for this fixture capture. The images
were read back visually, and both viewport runs verified the favorable
outlook and the demo's switch to below-reserve at 30%. No household data,
credentials, installation identifiers or pairing materials appear.

### Synthetic owner dashboard

[Desktop capture](../images/comfort-ledger-18/dashboard-desktop.png) ·
[Phone capture](../images/comfort-ledger-18/dashboard-phone.png)

![Synthetic dashboard at desktop width](../images/comfort-ledger-18/dashboard-desktop.png)

![Synthetic dashboard at phone width](../images/comfort-ledger-18/dashboard-phone.png)

### Synthetic demo

[Desktop capture](../images/comfort-ledger-18/demo-desktop.png) ·
[Phone capture](../images/comfort-ledger-18/demo-phone.png)

![Synthetic demo at desktop width](../images/comfort-ledger-18/demo-desktop.png)

![Synthetic demo at phone width](../images/comfort-ledger-18/demo-phone.png)

## Verification

Linux, Node v24.22.3, disposable fixture and browser processes only.
The targeted ledger and simulator checks verify normal, stale, zero,
missing, below-reserve, same-time correction, coverage gap, DST transition
and midnight rollover cases. They also prove the 60 °F synthetic paired
room example still has an unknown vacation hold setting. The full repository
suite exercises percent clamp and reserve math across native, logger,
HomeKit, REST, PWA, and MCP.

- `npm run test:coverage` verified 258/258 tests, with 99.29% line and
  97.57% branch coverage (thresholds 99% and 97%).
- Final MCP, acceptance and privacy route checks passed 34/34. The local SDK
  audit validated discovery, output schemas, argument rejection and
  fresh/stale/dead responses on both transports. The privacy route recorder
  saw five credential-free GET requests to the synthetic Pod.
- `npm run test:canary` verified 10/10, including that the SQLite source is
  unchanged. The Chromium dashboard/PWA suite verified 6/6.
- `npm run pack:local` verified the 74-entry package inventory. A disposable
  install of the final local tarball passed the installed worker check (1/1).
- `npm run check:consistency` verified 21 tools and the unchanged package version.
  `npm run check:docs` verified 749 candidate links.
- The pinned CI scanner archive downloaded into ignored local scratch had
  SHA-256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`,
  which differed from the workflow's pinned SHA-256. The archive was left
  unexecuted. A targeted added-line and synthetic log scan passed with zero
  matches in seven credential, key, address and pairing categories. The
  pinned scanner gate remains owed.

### Acceptance question grades

The fixture gate validates all 25 original questions and 11 added tools.
Client routing of the utterances has not been verified.

| Original cases | Candidate fixture grade |
| --- | --- |
| 1–4, 8, 10 | Verified fixture measurements and inference boundaries |
| 5, 7 | Conditional paired-export fixture evidence |
| 6 | Unavailable vendor report |
| 9 | Partial. Observed schedule patterns and optional rate selector. Programmed intervals and reserve unknown. |
| 11 | Absent recovery grade. Paired morning exists independently. |
| 12 | Partial via the ledger's observed peak runtime and hot water outlook. Room temperature coast grade remains unavailable. |
| 13–18 | Proposed capabilities remain absent. |
| 19 | Historical flow check only. No standing watch. |
| 20 | Partial on-demand comfort ledger. Scheduled morning delivery remains unavailable. |
| 21–23 | Existing health and guest budget answers give partial context. Standing drift, freeze and guest prediction remain absent. |
| 24–25 | Gated, absent controls. |

## Muse gates

The candidate is staged for review. No live installation, owner household
telemetry, service, pairing, publication, release, or package version change
was authorized or performed. Git fetch of main and a push of the named
comfort branch were authorized. No merge, npm publication, GitHub release,
Pages publication, or hosted demo update is in this lane.

Rollback is the existing main commit above, or revert the lane after merge.
The candidate has no configuration migration or accessory UUID change.
