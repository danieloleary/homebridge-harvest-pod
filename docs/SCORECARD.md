---
title: "Harvest Pod scorecard definitions | Harv"
description: "Review the defined Harvest Pod metrics and measurement requirements for disposable tests and private canary evidence."
---

# Product scorecard definitions

Use disposable test runs and authorized private canary receipts. Report the
sample count, time window, firmware, hardware family, and runtime beside
each result. Keep operational measurements local. Report an empty
denominator as unavailable.

| Metric | Definition | Evidence |
| --- | --- | --- |
| Native onboarding completion | Successful local status reads divided by eligible first-time native setup attempts. Count one outcome per setup and record invalid configuration, unreachable Pod, denied access, and unsupported responses separately. | Fake Pod test receipt and later authorized native canary |
| Poll recovery | Check that the normal interval resumes after an outage. | Synthetic outage and recovery |
| Read coverage | Verified supported operations divided by applicable operations in the agreed product scope. Track actual HTTP results separately from static app references and categorize by firmware and variant. | API census and sanitized capability receipts |
| Data freshness | Fresh observed samples divided by eligible poll ticks. For valid observations report median and p95 age between the device observation timestamp and the read. Count stale, missing, malformed, and duplicate observations. | Logger and transport diagnostics |
| Transport parity | Matching normalized fields divided by comparable field pairs at the same device timestamp. Compare units, availability, and activity mapping. Treat an absent sensor as inapplicable for value comparison and test its availability explicitly. | Shared synthetic fixture and optional canary |
| History completeness | Returned observations divided by expected observations for a closed interval with a known logger cadence. Report missing intervals, duplicate events, range limits, and selected transport. | Synthetic DB and read-only private logger |
| Report support | Successful validated vendor report reads divided by eligible report requests on compatible firmware. Measure local history estimates separately from vendor reports. | Captured response contract and synthetic fixtures |
| Pairing continuity | Stable accessory, service, and characteristic identifiers across affected upgrades divided by identifier checks. Count re-pair prompts and test Home app readback separately. | Disposable paired bridge and later authorized Apple Home client |
| Read-only and privacy compliance | Counts of prohibited operations, discovered secrets, and supplied credentials in logs. Acceptance requires zero on the tested cases. | Request recorder, captured plugin logs, scanned tree and tarball |
| Release readiness | Completed applicable evidence checks divided by applicable verification checklist entries. Record incomplete entries and Muse's gate status. | Release receipt and Homebridge checklist |

## Owner scorecard

Use an observation window and disclose missing inputs with every score. These
definitions guide the planned analytics in the MCP and Home Palantir.

| Measure | What to calculate |
| --- | --- |
| Recovery Grade | Compare morning room temperature with its scheduled target. Report the number of mornings and tag cold-weather context. |
| Coast Grade | Measure indoor temperature change across the peak tariff window and compare it with the planned comfort range. |
| Free Cooling Share | Divide true ventilator-only cooling device-hours by total cooling device-hours. |
| Humidity Truth | Show coincident readings from each available instrument, their age, and any disagreement. |
| Tank Discipline | Compare observed charge at wake-up with the scheduled charge target and upcoming demand. |
| Cost Truth | Apply time-of-use rates to observed draw intervals. Include assumptions when comparing a warmer evening room-temperature target. |

For away watch, compare hot-water flow events with the owner-declared or
explicitly inferred away window. Carry the evidence source and the age of
both observations. For a guest-readiness brief, use charge, estimated demand,
and the expected recharge window. Use **Strong**, **Fair**, and **Watch**
after validating the grade thresholds.
[Master plan](HARVEST-POD-MASTER-PLAN.md) · [Acceptance questions](HARVEST-POD-MCP-TEST-CASES.md)
