---
title: "SIM-SUITE-17 · Deterministic Harvest Pod simulation | Harv archive"
description: "Repeatable synthetic Harvest Pod scenarios for storage, reserve, hot water estimates and sensor failures."
---

# SIM-SUITE-17 · Deterministic Harvest Pod simulation

Dec 18, 2026 UTC. Base `origin/main` at `5463a4a`, plugin v1.6.0.
Branch `sim-suite-17`. All results below are verified locally with synthetic
fixtures on Linux x64, Node 24.22.3. The test clock and observation timestamps
are UTC. Pacific times are given only to explain the existing EV2-A and bath
classification behavior.

## Simulator

`test/fixtures/simulator.mjs` builds repeatable snapshots and history at
300-second intervals from an initial equivalent-gallon SOC, measured domestic
flow, scripted charging gain, space-heating use and standing loss. Each
interval integrates the previous measured rates. Temperatures, thermostat
calls and equipment watts are explicit synthetic inputs. The simulator
exercises the real telemetry decoders and answer model through an isolated
loopback fake Pod and disposable SQLite fixtures. Logger reads are checked
against the original database bytes. The Native fixture checks the number,
method and allowlist of requests, including after agent and dashboard reads.

A volume budget cannot predict temperatures, actual compressor behavior,
controller optimization or building heat loss. These scripted scenarios
verify interpretation, arithmetic, limits and honest reporting of evidence.

## Scenario table

The nominal reference is 218.96 equivalent gallons of 110 °F water
(119 physical gallons × 1.84). The default reserve is 60 equivalent gallons,
with 10 per shower and 30 per shared bath. The counts are alternative full
uses. Mixed plans spend the bath first. All values are synthetic.

| Scenario | Synthetic input | Verified result |
| --- | --- | --- |
| Empty | SOC 0 | 0%, 0 gal above reserve, 0 showers and 0 baths |
| Below reserve | SOC 44 | 20%, 0 gal above reserve, 0 showers and 0 baths |
| Reserve floor | SOC 60 | 27%, 0 gal above reserve, 0 showers and 0 baths |
| Half | SOC 109.48 | 50%, 49.48 gal above reserve, 4 showers or 1 bath, 1 shower after one bath |
| Full | SOC 218.96 | 100%, 158.96 gal above reserve, 15 showers or 5 baths, 12 showers after one bath, refill 0 min |
| 113% regression | SOC 249.2, logger reports 113% | 100% display, raw 249.2 gal, 189.2 gal above reserve, 18 showers or 6 baths, 15 showers after one bath, refill 0 min |
| Above capacity, logger under-reports gauge | SOC 249.2, logger reports 97% | Same 100% display and uncapped raw gallons and budget |
| Logger-only percent | 113, −1, missing with no gallon reading | 100%, 0%, unavailable respectively. Gallons and use/refill estimates remain unavailable |
| Guest plan | Two showers and one shared bath | Requires 50 gal above reserve. Half charge falls 0.52 gal short. Full and overfull pass |
| Flow idle | 0 gpm for 10 min | No measured flow, no draw or leak-watch positive samples |
| Shower | 1 gpm for 10 min | Likely shower, 10 gal observed, SOC 150 → 140 |
| Bath | 3 gpm for 10 min from 00:00 UTC (16:00 Pacific) | Likely bath fill, 30 gal observed, SOC 150 → 120 |
| Possible leak | 0.1 gpm for 10 min | Measured trickle, below 0.3 gpm use threshold. Three positive samples, 600 s observed span, 1 gal estimated. Harv cannot diagnose a leak |
| Late-morning refill | 19:00 UTC (11:00 Pacific), 100 → 105 → 110 gal, 1200 W, idle competing loads | 60 gal/hour measured, 108.96 gal to full, 109 min active charging, assumed cheap window open |
| Idle after refill | 115 gal, 0 W after measured charge run | 104 min once charging starts, with no promised start time |
| Competing pump loads | Heat pump 1200 W with domestic flow, stage 1 heat call or hydronic circulation | Charging inference false, no clean charging-rate estimate |
| Peak coast, 15–21 Pacific | 23:00 UTC Jan 5 → 05:00 UTC Jan 6, 72 intervals, idle pump, scripted 2.4 gal/hour loss | SOC 170 → 155.6, covered 21,600 s and runtime 0 s, assumed cheap window closed until 08:00 UTC. Forecast withholds judgment without sufficient evenings |
| Peak coast forecast | Three complete prior evenings with 20 gal later draw | 20 gal expected. SOC 155.6 is sufficient above reserve, SOC 70 is insufficient. Space heating and standing losses remain caveats |
| Vacation hold | 60 °F target and actual in a synthetic paired room observation, idle equipment for one hour | Historical 60 °F / 60 °F, difference 0, target met. Current heat call and heat pump idle. Schedule intervals and vacation control unavailable |
| Pump watts | 0, 100, 101, 1200, missing | Off at ≤100 W, on above 100 W, unknown if missing. Compressor stage unavailable |
| Heat call | Off, stage 1, stage 2 (boost), disconnected | False, true, true, unknown respectively. Circulation is independent of pump watts and domestic flow |
| Open/closed system | Open fixture 130 VA air handler, 20 VA cooling, closed fixture same raw probes | Open reports measured VA, closed withholds those fields |
| Native mixing | Tank 145 °F, inlet 55 °F, delivery 115 °F with 0/1/3/0.1 gpm mixed flow | Decodes 1.5 mixing ratio with all modeled rates, no domestic draw inferred from loop circulation |
| Temperature optimal band | Tank 145 °F, delivery 115 °F | 62.778 °C and 46.111 °C, storage-floor and delivery-ceiling flags false. 110 °F equivalent = 43.333 °C, 110 gal = 416.395 L |
| Temperature thresholds | 140/120, 140.01/120.01, 105/130 °F (tank/delivery) | At storage floor flagged, at delivery ceiling clear, above ceiling flagged, low storage flagged. Probes retain original precision |
| Invalid/missing temperature | −41/251 °F; missing; measured 0/0 °F | Implausible and missing probes unavailable, zero remains zero, safety comparisons unknown without readings |
| Missing sensors | Unknown SOC, probes, watts, flow, call and circulation | Unavailable estimates and current activity, never replaced with idle zero. Native negative watts rejected |
| Stale, duplicate and expired | Same 249.2-gal observation at the 15-minute limit, 1 ms later, then age >60 min | Fresh at the limit, stale after it with prior percent/gallons and age, no current capacity/refill/pump judgment. Duplicate refresh does not change source time. Expired values suppressed |
| Shared outputs | Each SOC row and stale/expired readings through actual loopback MCP, `/state.json`, `/tank.json`, `/pwa/glance.json` and `/sentence` | Equal bounded displayed gauge and raw valid gallons, identical Harv tank sentence across MCP and REST/Siri. PWA capacity and refill agree with the shared state |

## Percent-clamp coordination

`pct-clamp-17` appeared on origin during this work at `6db5cab`. Main remained
at `5463a4a`. The changes to `packages/core/model.mjs`, the fake Pod status
page and its smoke regression are identical to that lane (matching stable
patch IDs). The shared normalization bounds finite charge to 0–100 and uses
100 at or above nominal capacity. Below full, the logger's reported display
value may use its own capacity. Native calculated display is rounded, and
unrounded calculated charge remains available for refill thresholds. Valid
SOC above nominal capacity stays in the gallon and reserve calculations.
Missing or disagreeing data stays unavailable. Existing plausibility checks,
including Native SOC above twice nominal capacity, still apply.

The simulator and the regression checks can merge alongside the percent-clamp
lane. Browser cache and dashboard rendering changes belong to that lane.

## Verification

| Gate | Result |
| --- | --- |
| `TZ=UTC node --test test/simulator.test.mjs` | 13 passed |
| `TZ=UTC npm run test:coverage` | 233 passed, 0 failed. 99.24% lines, 97.57% branches, 97.24% functions. Existing floors 99% lines and 97% branches passed |
| 25-question fixture grade and ten additions | Passed within coverage, including unavailable/stale contract validation |
| Disposable Homebridge child pairing, restart/reinstall identity, stale faults, recovery and rollback | Passed within coverage |
| `npm run check:consistency` | Passed, v1.6.0 and 20 read-only MCP tools |
| `npm run check:docs` | Passed, 695 candidate links checked |
| `git diff --check` | Passed |
| Gitleaks 8.30.1 | Candidate staged diff, existing history and synthetic sample logs scanned, no findings |

## Scope and handoff

The suite runs with fixture-only inputs, disposable storage, numeric loopback
for HTTP, and the existing read-only transports. The poll floor remains
300 seconds. No installer login or live Pod, Homebridge configuration, pairing
identity, npm publication or version bump. The existing product does not expose
Coast Grade or vacation control. The simulation checks observable pump runtime,
forecast inputs and paired thermostat evidence, and explicitly checks that the
unsupported tool names return `unknown_tool`. It makes no installed-client or
physical safety claim. The candidate is prepared for Muse review on the
requested branch. Reverting the candidate commit rolls back this lane.
