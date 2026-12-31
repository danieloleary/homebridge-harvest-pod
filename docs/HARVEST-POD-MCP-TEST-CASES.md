---
title: "Harvest Pod MCP acceptance questions | Harv"
description: "Review the 25 Harvest Pod owner questions, dated test evidence, required inputs, partial answers and planned capabilities."
---

# Harvest Pod MCP: The 25 Questions as Test Cases

Harv 2.3.6 registers 23 read-only tools. The 25 questions below include proposals. Cases 11–25 return `unknown_tool` under those names. Case 6 is unavailable. Case 9 can be partial with rate or pattern evidence. The historical grades describe earlier evidence. Use the Agent Test Pack to check a specific client. [Tool catalog](HARVEST-POD-MCP-CATALOG.md#what-humans-actually-say).

## Agent-Proof fixture grades

The [contract tests](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/reserve.test.mjs)
exercise all 25 cases and the 13 additional registered entries. Cases 1–5, 7–8 and 10
have fixture answers with the evidence requirements below. Case 6 reports
unavailability and case 9 reports a partial schedule in the fixture. Cases 11–25 return
`unknown_tool`. The `glance` and `selftest` tools have separate SDK checks for a single
observation, missing inputs and structured errors. Use the
[Agent Test Pack](AGENT-TEST-PACK.md) for client grading.

## Version 1.5.5 evidence ledger

These grades cover the [registered contracts](HARVEST-POD-MCP-CATALOG.md)
and local synthetic fixtures in `test/ask.test.mjs`, `test/brain.test.mjs`
and `test/mcp.test.mjs`. **Client result for every row is unverified.**
Calling a tool directly does not demonstrate that an agent routes the
question correctly. Current judgments require fresh source observations.
An old measurement may describe the past. Missing readings stay unknown.

| Case | Question or capability | 1.5.5 result | Required evidence or limitation |
| --- | --- | --- | --- |
| 1 | tank_state | Fixture | Charge and equivalent gallons. Readiness depends on reserve and plan. |
| 2 | Is someone in the shower? | Fixture, inference | `shower_in_progress` uses sustained flow. It cannot identify a person. `hot_water_now` reports temperature and flow. |
| 3 | heat_pump_state | Fixture | Run state and power where measured. Missing power cannot establish idle. |
| 4 | house_calls | Fixture | Compare demand with observed equipment response. |
| 5 | last_night_recovery | Conditional fixture | Requires a paired thermostat export with room readings and targets. |
| 6 | energy_report | Unavailable | Registered, but no supported vendor report contract. |
| 7 | cost_truth | Conditional fixture | Requires paired meter and tariff data with priced heating intervals for the requested period. |
| 8 | flow_events | Fixture, estimate | Sampled draws with estimated volume. Short draws can fall between samples. |
| 9 | schedule_read | Partial fixture | Rate selector and firmware when available. Reserve and optimization intervals are null. |
| 10 | system_health | Fixture | Source age and reachability distinguish unavailable telemetry from idle equipment. |
| 11 | recovery_grade | Absent | No morning target grading. |
| 12 | coast_grade | Absent | No peak and overnight comparison. |
| 13 | free_cooling_share | Absent | No cooling runtime share calculation. |
| 14 | shifting_value | Absent | No comparison dispatch pricing. |
| 15 | compare_periods | Absent | No weather-normalized comparison. |
| 16 | anomaly_scan | Absent | No recurring anomaly scanner. |
| 17 | carbon_mix | Absent | No grid intensity join. |
| 18 | what_if | Absent | No scenario simulator. |
| 19 | away_watch | Absent | `leak_watch` reviews past flow only. No continuous watch. |
| 20 | morning_brief | Absent | No scheduled morning summary. |
| 21 | drift_check | Absent | `system_health` exposes metadata. No standing drift check. |
| 22 | freeze_guard | Absent | No freeze forecast. |
| 23 | guest_ready | Absent | `guests_tonight` estimates a current budget. No predictive watch. |
| 24 | boost_hot_water | Gated, absent | No control. Requires opt-in and safety review. |
| 25 | set_reserve | Gated, absent | No write. Requires opt-in and safety review. |

Both transports exercise the storage floor, scald ceiling, zero readings,
and missing or stale sensors for cases 1–3. Case 10 reports unreadable
telemetry separately from an observed idle heat pump. Temperature guidance
pairs the 140 °F Legionella storage floor (keep stored hot water above it)
with the 120 °F scald ceiling for mixed water at fixtures.
[Safety and failure modes](SAFETY-AND-FAILURE-MODES.md)

## Dec 18 comfort ledger candidate

The fixture-backed `comfort_ledger` extends questions 9, 12 and 20 with observed
daily refill, trough and peak coast patterns, an evening hot-water reserve
estimate and estimated morning pump energy. Programmed schedule/reserve,
room comfort grades, vacation hold and a scheduled daily delivery remain
unavailable. See the candidate's [comfort ledger report](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/archive/COMFORT-LEDGER-18-REPORT.md).

## Historical data feasibility

The December 14, 2026 review below counted 17 validated, 4 partial and
4 blocked cases. Validated meant the reference data supported an analysis.
Use the versioned ledger above for build coverage. The historical names
and inputs can differ from today's contracts.

## Ask

1. **tank_state** ("How much hot water is there?") — VALIDATED. The logger supplied charge percent, equivalent gallons, observation time, and charge direction.
2. **hot_water_now** ("Is someone in the shower?") — VALIDATED. The logger supplied flow and the earlier status payload labeled a pipe temperature as mixed hot water. The corrected decoder withholds delivery temperature pending probe verification. Keep each observation time.
3. **heat_pump_state** ("Is the heat pump running?") — VALIDATED. Power and daily runtime were available in the logger.
4. **house_calls** ("How’s the Pod serving the call?") — VALIDATED. The logger recorded a heat call alongside the tank and heat-pump activity serving it.
5. **last_night_recovery** ("Was the house warm when we woke up?") — VALIDATED against historical mornings. A nightly beestat refresh can add up to a day of lag until the live ecobee route lands.
6. **energy_report** ("Show me the Pod's energy report") — NOT YET. No supported local read for these reports has been verified.
7. **cost_truth** ("What did heating cost in November?") — VALIDATED. The analysis priced heating at draw times using meter intervals joined to runtime history.
8. **flow_events** ("When did we use hot water today?") — VALIDATED. The logger supported event extraction with observed intervals, flow, and estimated draw volume.
9. **schedule_read** ("What schedule is it on?") — PARTIAL. Recurring tank patterns are observations. The rate selector and firmware may be available separately. Intervals and schedule reserve remain unknown.
10. **system_health** ("Is everything ok?") — VALIDATED. Source freshness, reachability, and a firmware change were observable.

## Understand

11. **recovery_grade** — VALIDATED. Historical morning samples and outdoor temperatures supported grading misses against the morning target.
12. **coast_grade** — VALIDATED. Historical temperatures and heating duty supported a comparison across the peak and overnight windows.
13. **free_cooling_share** — VALIDATED. Ventilator and compressor runtimes supported the cooling device-hour calculation.
14. **shifting_value** — VALIDATED. The analysis priced the same demand under observed and comparison dispatch. A near-zero result is valid.
15. **compare_periods** — VALIDATED. Meter intervals supported period comparisons and the setpoint model supplied the weather-normalization method.
16. **anomaly_scan** — PARTIAL. The proposed scanner should flag recurring low flow, sensor disagreement, and implausible readings. The standing scanner logic is open.
17. **carbon_mix** — NOT YET. Run-timing data exists; the grid carbon intensity series (CAISO) was never pulled. Source identified, feed not wired.
18. **what_if** — PARTIAL. The raised-setpoint scenario was modeled. The general simulation engine is open.

## Watch

19. **away_watch** — PARTIAL. Data and thresholds were validated. The first owner-approved away-watch run remains pending in the historical grading.
20. **morning_brief** — VALIDATED. Every input exists today: overnight recovery (beestat), tank at wake (logger), setpoints (portal record).
21. **drift_check** — VALIDATED. Prior firmware and route evidence supports detecting a version or availability change.
22. **freeze_guard** — PARTIAL. Recovery scores and local climate normals can inform the risk model. The forecast feed remains open.
23. **guest_ready** — VALIDATED. Draw volume, full-tank capacity, and recharge time supported the guest-demand estimate.

## Act (gated by design)

24. **boost_hot_water** — NOT YET, intentionally. Read-only era; no control path exists and none was attempted. Passes only after the control safety review.
25. **set_reserve** — NOT YET, intentionally. A water budget reserve does not establish a schedule reserve read. A write needs the same gate as 24.

*Grading owner: Muse, for O'Leary Good, LLC. Evidence classes: logger telemetry, thermostat runtime, utility intervals, and private analysis. Re-grade after verification of report reads, the first away-watch run, and the Phase 2 build.*
