---
title: "Refill time for Harvest Pod v1.1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Refill time for Harvest Pod v1.1”."
---

# Refill time for Harvest Pod v1.1

**Candidate ready for review** on `refill-time-11`, based on `v1.1-candidate` at `87f22f8`.

Pushed implementation commit `9e5aa2a00765a229aacb5fc174829cafc125773e` contains the brain, MCP tool, catalog, design question and tests. This report follows in a documentation commit.

## Synthetic answers

**Full** at 98 percent and 196 equivalent gallons, exactly 15 minutes old, with no history.

> At 98 percent the tank is already full, so there's nothing to refill.

**Charging** at 80 percent and 160 equivalent gallons, with 40 to go. Two runs gained 6 gallons in 10 minutes and 14 in 20 minutes.

> The tank is charging at an estimated 40 equivalent gallons per hour and should be full in about 60 minutes.

**Idle** at 6 p.m. Pacific with the same 80 percent and 160 equivalent gallons. One run gained 4 gallons in 10 minutes. The six-hour wait is separate from charging time.

> The assumed EV2-A cheap window starts at midnight Pacific, and refilling should take about 100 minutes once charging starts at 24 equivalent gallons per hour.

**Thin history** at 80 percent and 160 equivalent gallons with the pump on. No rising run survived the duration, continuity and load checks.

> I don't have enough recent charging history to measure the refill rate.

## Measured rate

From the seven days ending at the source observation, group consecutive readings with known gallons, a running heat pump, no hot water draw, no heat call and no heat delivery, breaking runs at gaps of 7½ minutes or more.
Keep runs lasting at least ten minutes with a positive net gain, then divide their combined gain in equivalent gallons by their combined hours.
Below 98 percent, infer full capacity from current gallons and charge percent, subtract current gallons and divide by the measured rate, rounding up to whole minutes.

## Local verification

On Node 24.22.3, the full coverage suite passed 35/35, including catalog drift, and the synthetic logger canary passed 9/9 using the family fixture plus a rising ten-minute run.
Package coverage reached 88.27% lines and 86.31% branches against floors of 86% and 83%.
Gitleaks 8.30.1 found zero leaks across Git history, the sample log and the packed plugin.
A separate privacy scan of tracked files, log and archive found zero private data findings after verifying the lockfile cookie entry was a dependency version.
The credential wording guard passed. No runtime dependencies were added.

The cheap window assumes PG&E EV2-A and does not guarantee when the pump will start. No live equipment or household data was used.
