---
title: "Harvest documentation re-review | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest documentation re-review”."
---

# Harvest documentation re-review

December 18, 2026 · Harvest Pod for Homebridge team · main v1.5.6 (`1b4a663`)

**Start with the forecast.** A household can see one rate name and hear a
prediction based on another. The next most important distinction is between
a missing reading and equipment trouble. Both improvements can start with
the existing data, without increasing Pod traffic.

We reviewed the [Classic User Manual][welcome] chapters for **Pod S/N
1200–1899, SANCO2**. The [portal], [FAQ], service material and other
editions below provide context only. We compared published text with the
[API census](../../../docs/API-CENSUS.md), [unofficial OpenAPI draft](../../../docs/openapi.yaml),
[MCP catalog](../../../docs/HARVEST-POD-MCP-CATALOG.md) and implementation. The
review found no public developer contract in these sources for report
payloads, rate intervals, equipment codes or maintenance signals. Installer
instructions and the app's labels establish capabilities. They cannot
establish a field name, unit or firmware guarantee. No Pod or household
data was accessed. This branch changes documentation only.

## Ranked gaps and proposed work

Rank reflects the consequence of a wrong answer, then how often it affects
owner questions. Each lane below is proposed, with a test for completion.

### 1. Rate windows and charging predictions

[Leveraging Time-of-Use Rates][tou] describes time, weekday and seasonal
variation. Its PG&E examples are starting points. The [FAQ] also covers
flat rates and monthly solar windows. [Troubleshooting][errors] explains
why daytime off-peak charging is preferred, overnight charging can cover
morning demand and peak operation can protect comfort.

[Native](../../../packages/core/native.mjs) can read a rate selector. [schedule_read][tools]
returns null intervals and reserve. [Forecast](../../../packages/core/forecast.mjs)
and [refill](../../../packages/core/refill.mjs) assume PG&E EV2-A every day from
midnight to 3 p.m. Pacific. The 4 p.m. to midnight history sample is a
draw window. It leaves the first hour after 3 p.m. unmodeled and excludes
space heating and tank losses. A tariff boundary never promises a start.

**Lane — rate context.** Share the plan, source, zone and assumption in
both answers and speech. Suppress conflicting cheap-window predictions
for known different plans. Keep assumptions explicit for unknown plans.
Test flat, solar, mismatched selectors, seasonal and weekday changes,
both DST transitions and the 3–4 p.m. gap. Require documented intervals
before claiming an observed schedule.

### 2. Offline, stale and equipment faults

In [Troubleshooting][errors], Offline means loss of internet connectivity.
Local readings can still work. The SANCO2 display can show E9 (possible
air lock), H7 (sensor wiring), EC or HO (excess outlet temperature with
low flow), or L5 (high current). The [installer guide][installer] describes
a letter and digit, which would miss EC. The [PD2B service manual][service]
discusses H7 connections. None establishes a local fault feed.

[system_health][tools] reports source reachability, observation age,
software and read failures. A readable logger cannot confirm Pod reachability.
The profile's `errors` key in the census has no verified SANCO2 mapping.
A stale HomeKit fault after more than 15 minutes describes data age.

**Lane — health answers.** Explain failed authentication, unreachable
source, invalid payload, stale observation and missing optional metadata
separately. Keep equipment status unknown without direct evidence. Test
fresh local data with unknown internet status, duplicate timestamps,
recovery and unfamiliar codes. Direct owners with displayed codes to
their contractor and Harvest Support. Never infer repairs from watts.

### 3. Reserve source and meaning

The [Harvest Home App][app] tries to protect Hot water reserve even at high
prices. Full charge is a separate owner action. Neither guarantees a number
of showers. [Readiness][model] subtracts reserve once from 110 °F equivalent
gallons, flooring the budget at zero. It prefers a configured override,
then an optional Native `hot_water_reserve_gal` under tank or properties,
then an assumed 60. Logger rows supply no reserve. Parser support does
not verify availability, units or Auto/Manual semantics on this equipment.

**Lane — reserve provenance.** Reconcile “Pod reserve” in capacity answers
with “can't read ... reserve” in [schedule_read][tools]. Distinguish a
budget input from a verified setting. Test explicit zero, missing fields,
override precedence, stale data and both transports. Keep the setting
unknown until its meaning is documented. Never write it.

### 4. Energy Usage Report under Data

[Understanding Energy Usage Reports][energy] defines six sections.
[energy_report][tools] returns `unavailable` with
`vendor_report_contract_uncaptured`. The separate `cost_truth` tool
requires priced heating intervals from a paired export.

| Harvest heading | What an implementation must preserve |
| --- | --- |
| Electricity Used | HPWH, optional estimated A/C heat pump, air handler or radiant circulator, and Pod. A single wattage or VA channel cannot supply this total. |
| Thermal Energy Delivered | Hot water, heating and cooling. Mark A/C estimates, including the guide's SEER2 15.2 and HSPF2 8.4 assumptions. Loop BTU/h is a rate. |
| Heat Pump Water Heater Efficiency | Compare heat produced in water with HPWH electrical input. |
| Hydronic System Efficiency | Account for tank losses and water-system auxiliaries. Exclude A/C heat pump heating and cooling. |
| Whole System Efficiency | Use delivered output and all component inputs. Tank losses do not count as delivered heat. Confirm cooling scope because the guide mentions both heating and hot water alone and delivery including cooling. |
| Heating and Hot Water Time Shifting | Average electricity use and delivered heating and hot water by hour of day across the selected period. Keep charging separate from delivery. |

**Lane — report adapter.** Wait for a verified read contract with period,
zone, units and estimate flags. Test missing A/C, partial days, zero input,
DST and missing versus zero values. Keep the current unavailable response
until that evidence exists. Never reconstruct the report from sparse samples.

### 5. Equipment differences and owner vocabulary

The [system description][system] distinguishes the Heat Pump Water Heater
(HPWH) from the reversible A/C heat pump. [The model][model] combines
primary and secondary tank capacity but uses one P1 or logger SANCO2
power reading. A second tank does not prove a second compressor.

| Scope | Difference and consequence |
| --- | --- |
| [Classic][classic] | AirScape air handler per [portal]. Up to two SANCO2 units and two tanks, with optional ECOer DX. One power channel cannot establish both units' states. |
| [Open][open] | Third-party 24 V DX equipment. Native maps P2 and P6 as apparent power only for OPEN. Logger has separate VA columns. Neither proves cooling delivery. |
| [Radiant][radiant] | Floor heat exchanger and circulation. Avoid assuming a duct fan, filter or cooling stage. |
| [Multifamily][multi] | Separate installer edition permits third-party DX, Modbus CO2 HPWH and up to two tanks. It establishes no per-dwelling allocation for a draw or cost. |
| Native | [Older Classic installation material][native] uses “native” in its path. The [portal] does not establish a separate Native hardware family. Native Pod here means direct local reads. [Current Classic][current] allows Modbus CO2 equipment beyond the legacy manual's SANCO2 scope. |

**Lane — capability fixtures.** Test dual tanks with one known pump,
missing T-DHW, optional DX, radiant-only heat and unknown system type on
both transports. Preserve unavailable channels and avoid household
attribution without evidence. Keep these six names stable across surfaces.

| Plugin name | Owner meaning and limit |
| --- | --- |
| Thermal Battery | State of charge and equivalent hot water, distinct from physical tank volume. |
| Tank Temp | T1 supply at the Pod, a single point in the loop. |
| Hot Water Temp | T10 mixed domestic hot water where available. The [FAQ] calls this T-DHW. Tap temperature can differ. |
| Water Flow | Domestic draw estimate. Heating-loop circulation is separate. |
| Heat Call | Thermostat request. Delivery needs separate evidence. |
| Heat Pump | Water heater running estimate above 100 W. Missing power stays unknown. |

### 6. Night operation

[System Operation][operation] describes a small 2–3 °F nighttime setback.
[Night Cooling][night] uses a thermostat-controlled ventilator and outdoor
air damper. Fan recirculation, overnight tank charging and the paired
`last_night_recovery` analysis each mean something different. The [FAQ]
also describes optional Night Cooling on Open.

**Lane — night questions.** Ask which behavior the owner means. [Call
normalization][model] accepts off, fan, heat and cool with supported stages.
Test fan-only, cooling, overnight pump activity and absent ventilator data.
None alone establishes a Night Mode switch or an open damper.

### 7. Filter and service reminders

[Maintenance][maintenance] defers to the air handler manufacturer and
suggests MERV-13 changes every 12 months for mostly heating or six with
A/C or frequent fan use. The [FAQ] separately calls for an outdoor intake
filter change at cooling season start, more often with heavy use. Keep
outdoor airflow clear. Discuss descaling every 3–5 years depending on
hardness. The ten-year clock battery service requires a Harvest-authorized
professional. Share the System Service Card before plumbing work.

**Lane — optional reminders.** No verified filter-life, service-due or
completion signal appeared in the reviewed contracts. Use owner-entered
dates and equipment choices only. Test absent dates, separate filters,
radiant systems and overdue reminders. Never present a calendar estimate
as a measured fault or acknowledge service on the Pod.

## Scope of the edits

The [owner guide](../../../README.md#troubleshooting) clarifies app settings,
estimates and equipment help. The MCP catalog records actual availability
and evidence requirements. Future lanes should use synthetic fixtures,
share one read-only model and preserve source age across all surfaces.
No new polling, control, live verification or release is part of this review.

[tools]: ../../../packages/mcp/tools.mjs
[model]: ../../../packages/core/model.mjs
[portal]: https://docs.harvest-thermal.com/
[multi]: https://docs.harvest-thermal.com/multifamily/installer/installation-manual/before-you-begin/compatibility/
[welcome]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/welcome/
[tou]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/leveraging-time-of-use-rates/
[errors]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/troubleshooting/
[installer]: https://docs.harvest-thermal.com/sanco2-legacy/classic/installer/installation-manual/troubleshooting/
[service]: https://docs.harvest-thermal.com/assets/HT%20Service%20Manual%20-%20PD2B.pdf
[app]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/the-harvest-home-app/
[energy]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/understanding-energy-usage-reports/
[system]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/how-the-harvest-thermal-battery-system-works/
[classic]: https://docs.harvest-thermal.com/sanco2-legacy/classic/installer/installation-manual/before-you-begin/compatibility/
[open]: https://docs.harvest-thermal.com/sanco2-legacy/open/installer/installation-manual/before-you-begin/compatibility/
[radiant]: https://docs.harvest-thermal.com/sanco2-legacy/radiant/user/user-manual/how-the-harvest-thermal-battery-system-works/
[native]: https://docs.harvest-thermal.com/installation-manual-classic-native/twin-sanco2-additional-setup-information
[current]: https://docs.harvest-thermal.com/classic/installer/installation-manual/before-you-begin/compatibility/
[operation]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/system-operation/
[night]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/night-cooling/
[maintenance]: https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/maintenance/
[FAQ]: https://docs.harvest-thermal.com/support/faqs/
