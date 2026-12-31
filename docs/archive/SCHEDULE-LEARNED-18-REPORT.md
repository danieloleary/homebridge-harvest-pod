---
title: "Harv · Schedule learned · Dec 18 | Harv archive"
description: "Synthetic logger evidence and demo screenshots for learned charging schedules in Harv."
---

# Harv · Schedule learned · Dec 18

The synthetic logger shows a 7–8 am refill and daily low on three mornings, followed by three 4–9 pm coasts with the heat pump off. All times are Pacific. This is a **partial** answer to “What schedule is it on?”

## Scope and evidence

Branch `schedule-learned-18` starts at `cc1170c` on main, v1.6.3. This lane extends the existing read-only `schedule_read` tool. The comfort ledger is separate. No version change, publication, live Pod access or control.

- The existing weekly history read supplies `learned` for fresh readings. Native and logger-db share the calculation. The tests replay synthetic SQLite rows and check that the database bytes remain unchanged.
- Each pattern needs three matches and a strict majority of its covered days or evenings. The response gives counts and the time zone. A gap of 7½ minutes or more or unknown gallons disqualifies that window. The rolling read may cover fewer than seven complete local days.
- `refill_window` gives the hour of the first observed qualifying charging run. The pump must run for at least ten minutes with net tank gain and no competing draw or heat demand. `daily_trough` gives the hour of minimum equivalent gallons. A minimum spanning hours has no unique hour.
- `peak_coast` requires falling net gallons and measured pump-off samples across 4–9 pm. This comparison window comes from the master plan. It can qualify at 9 pm independently of full-day coverage. It says nothing about room temperature, tariff enrollment or a future charge.
- A missing pattern is null. Stale readings withhold learning. Without patterns or a selector the answer is unavailable. The configured `intervals` and `reserve` remain null in all cases. The slider's assumed reserve is independent.

## Local verification

Node 24.22.3 on Linux. All 256 tests passed under `npm run test:coverage` with 99.27% line and 97.56% branch coverage. New logger cases include spring forward, expiration, partial evening evidence, missing samples, unknown power and pump activity. Existing gauge saturation and independent gallon-budget tests passed. All 10 synthetic canaries passed, as did documentation links, consistency (20 read-only tools), structured log checks and local packing.

Gitleaks 8.30.1 found no leaks in the sample log or unpacked archive scan. Used the published Linux x64 checksum because the workflow pins the Darwin ARM64 digest. No workflow changes.

Against the [25 acceptance questions](../HARVEST-POD-MCP-TEST-CASES.md), cases 1–4, 8 and 10 have fixture support, 5 and 7 require paired exports, 6 is unavailable and 9 remains partial with recurring observations. Cases 11–23 remain absent as defined, including room-based coast grading. Cases 24–25 remain gated and absent. Client routing and installed behavior are unverified.

## Synthetic demo

Local Chromium renders of the [demo glance](../demo.md) with the repository stylesheet and script at 390 and 1280 CSS pixels. The history stays fixed as the slider changes. Neither width overflowed horizontally.

### Phone

![Synthetic Harv demo at phone width](../images/schedule-learned-18/390.png)

### Desktop

![Synthetic Harv demo at desktop width](../images/schedule-learned-18/1280.png)
