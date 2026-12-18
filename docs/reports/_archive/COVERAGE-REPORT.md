---
title: "Coverage pass on coverage-12 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Coverage pass on coverage-12”."
---

# Coverage pass on coverage-12

Linux cloud workspace, baseline `origin/main` at `bee9d14`. The same
`npm run test:coverage` package selection and exclusions apply throughout.
Only tests, this report and the two thresholds changed.

| Run | Passing fixtures | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Main, Node 24.22.3 | 48 | 93.49% | 89.89% | 82.72% |
| Candidate, Node 22.23.4, 24.22.2 and 26.13.0 | 68 | 97.03% | 94.10–94.19% | 94.39% |

The line floor rose from 86% to **97%** and the branch floor from 83% to
**94%**, just below the lowest measured results. Repeated runs varied in the
branch count for `native.mjs` across all three runtimes. Forecast and refill both
reach 100% lines and branches. Forecast already had that score on main.
The boundary assertions below check calculations that the score alone cannot distinguish.

## What the 20 new fixtures protect

### Ask contracts in `test/ask.test.mjs`

The first four tests cover all 15 tools. An absent reading, a stale reading
and an unavailable capability have different meanings for an agent.

1. **Before the first logger sample** a readable empty database gives
   `system_health` a successful logger check and unknown Pod reachability.
   `tank_state`, `hot_water_now`, `heat_pump_state` and `house_calls` lack
   measurements. `flow_events` reports zero samples and unavailable history.
   `schedule_read` has no rate plan, intervals or reserve. Shower counts,
   active draws, running water, forecast and refill remain unknown.
   Missing exports and unsupported reports carry distinct reasons.
2. **Aging measurements and history** checks the observation stamp and age
   at zero and 16 minutes. `tank_state` retains 50% and 110 gallons,
   `hot_water_now` retains 118 °F and 3 gpm, `heat_pump_state` retains
   1 watt and off, and `house_calls` retains no demand or delivery.
   These and `system_health` tell the owner how old the reading is.
   `flow_events` preserves a partial 30-gallon bath. `showers_available`
   withdraws five showers or two after a bath, `shower_in_progress` withdraws
   the bath inference, and `hot_water_running` withdraws the live flow.
   `will_it_last` withdraws a positive 40-gallon forecast and `time_to_full`
   withdraws the 110-minute estimate. A valid `energy_report` request always
   explains the missing vendor capability, including with fresh data.
3. **Native schedule** keeps the readable rate plan when telemetry expires,
   carrying the old observation time and both schedule and reserve limits.
4. **Independent paired evidence** works before a poll, with fresh telemetry
   and after expiry. `last_night_recovery` uses the latest valid reading
   per room, skips future readings, counts equality as meeting target and
   ages each room. `cost_truth` groups unordered intervals, counts zero use
   toward full coverage and charges 0.50 USD once.
5. **Invalid requests and exports** reject invalid demand, date and reversed
   range, a directory or broken JSON as evidence, and overlapping charges.
6. **Split draws** count 15 gallons over exactly 15 minutes. An intervening
   unknown sample separates two incomplete draws with unknown volumes.
7. **House calls** distinguish fan demand with unknown heat delivery from
   second-stage cooling with measured power and no heat delivery.

### Forecast in `test/forecast.test.mjs`

8. **One second outside the limits** disqualifies the third evening when
   coverage falls below 85% or either edge gap exceeds 45 minutes.
9. **Null versus zero** removes both intervals touching a missing endpoint.
   The forecast drops from 36 to 25 gallons and discloses partial coverage.
10. **Mid-draw observation** uses the three remaining minutes at the reading,
    even when asked five minutes later. Six gallons at 90% coverage rounds
    up to seven, exceeding the six gallons above reserve.

### Refill and SDK in `test/mcp.test.mjs`

11. **Interrupted charging** excludes null flow and a 7.5-minute sample gap.
    One valid episode yields 18 gallons per hour and 134 minutes. Unknown
    current flow with the pump running withholds the estimate.
12. **Week boundary** ignores the earlier gain and includes exactly ten
    minutes from the cutoff. A 0.93-gallon deficit rounds up to one minute.
13. **Lost logger over HTTP** gives the SDK matching safe text and structured
    errors. Health reports failed access while the last 48.6-gallon reading
    remains fresh at its original age of 60 seconds.

### Faults in `test/failures.test.mjs`

14. **Logger inputs** distinguish missing files, corrupt bytes and a non-file
    sidecar without creating a database or exposing the directory.
15. **Bad rows** retain the prior gallons and age on invalid time. Recovery
    with broken protocol JSON preserves measured zero gallons and zero flow
    while leaving temperatures unknown.
16. **History outage** preserves current tank and flow readings while
    withholding trend, sustained draw, volume, forecast and refill estimates.
17. **History limits** accept 31 days, reject one extra millisecond and
    reject 50,001 samples instead of reporting an incomplete result.
18. **Native clock drift** permits 15 seconds of skew, rejects a missing
    timestamp or one extra millisecond, keeps the last valid reading and
    clears the warning on recovery.
19. **Native read failures** distinguish an oversized reply, interrupted
    stream and failed connection through safe health diagnostics.

### HomeKit in `test/child-bridge.test.mjs`

20. **Outage and recovery** faults pump reads and writes, warns on incomplete
    listener setup and recovers on retry. A write snaps back to measured
    pump state. Tank temperature and low battery recover while the missing
    hot water temperature still faults independently.

## Verification and remaining gaps

- The full suite passed at the new floors on all three Node versions above.
- `npm run test:canary` passed 9 of 9 on Node 24.22.3. No external canary
  database was configured. The disposable SQLite replay used `familyRows`
  plus three 1,000-watt readings at 60, 55 and 50 minutes before
  `familyTime`, with 90, 95 and 100 gallons respectively.
- The candidate and synthetic log samples passed the banned-string scan.
- A successful vendor energy payload has no captured contract. The paired
  reports have their own evidence and no Pod stale flag. Inventing either
  response would mislead agents.
- SQLite copy races and coincident scratch and source directories remain
  unforced. They depend on filesystem timing or machine layout. The tests
  exercise actual storage failures and committed WAL reads instead.
- Fake-server CLI startup failures, pairing UI fallbacks, listener bind
  failures and rare HomeKit update exceptions remain outside this pass.
  They need separate process, pairing or host fault scenarios. No live
  installation, Apple client or macOS CI result is claimed.
