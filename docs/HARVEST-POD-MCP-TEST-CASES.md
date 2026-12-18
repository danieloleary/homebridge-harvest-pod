# Harvest Pod MCP: The 25 Questions as Test Cases

The first review graded whether available data could answer each catalog question. **Validated** means the data supported an answer. **Partial** identifies a missing input or run. **Not yet** identifies a blocker. A release that regresses a validated case does not ship. The historical grades describe data feasibility. The [catalog](HARVEST-POD-MCP-CATALOG.md) separates shipped Ask tools from planned cases. See the [1.3 fixture grades](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/RESERVE-MODEL-13-REPORT.md#fixture-grades) and [family question census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/QUESTION-CENSUS.md) for build coverage.

Score at first grading, Dec 14, 2026: **17 validated, 4 partial, 4 not yet.**

## v1 release evidence

Fixtures verify Ask cases 1–5, 7–8, and 10. Cases 5 and 7 use synthetic
paired thermostat and utility exports. Case 6 returns unsupported until the
vendor report contract is verified. Case 9 returns the observed rate and
firmware when available. Reserve and optimization intervals still need
evidence. Cases 11–23 are roadmap work. Cases 24–25 remain gated behind the
control safety review.

Both transports exercise the storage floor, scald ceiling, zero readings,
and missing or stale sensors for cases 1–3. Case 10 reports unreadable
telemetry separately from an observed idle heat pump. Temperature guidance
pairs the 140 °F Legionella storage floor (keep stored hot water above it)
with the 120 °F scald ceiling for mixed water at fixtures.
[Safety and failure modes](SAFETY-AND-FAILURE-MODES.md)

## Ask

1. **tank_state** ("How much hot water is there?") — VALIDATED. The logger supplied charge percent, equivalent gallons, observation time, and charge direction.
2. **hot_water_now** ("Is someone in the shower?") — VALIDATED. The logger supplied flow and the status payload supplied mixed hot-water temperature. Keep each observation time.
3. **heat_pump_state** ("Is the heat pump running?") — VALIDATED. Power and daily runtime were available in the logger.
4. **house_calls** ("How’s the Pod serving the call?") — VALIDATED. The logger recorded a heat call alongside the tank and heat-pump activity serving it.
5. **last_night_recovery** ("Was the house warm when we woke up?") — VALIDATED against historical mornings. A nightly beestat refresh can add up to a day of lag until the live ecobee route lands.
6. **energy_report** ("Show me the Pod's energy report") — NOT YET. No supported local read for these reports has been verified.
7. **cost_truth** ("What did heating cost in November?") — VALIDATED. The analysis priced heating at draw times using meter intervals joined to runtime history.
8. **flow_events** ("When did we use hot water today?") — VALIDATED. The logger supported event extraction with observed intervals, flow, and estimated draw volume.
9. **schedule_read** ("What schedule is it on?") — VALIDATED in the reference evidence for the configured rate plan, reserve, and firmware.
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
25. **set_reserve** — NOT YET, intentionally. The reference evidence covers a reserve read. A write needs the same gate as 24.

*Grading owner: Muse, for O'Leary Good, LLC. Evidence classes: logger telemetry, thermostat runtime, utility intervals, and private analysis. Re-grade after verification of report reads, the first away-watch run, and the Phase 2 build.*
