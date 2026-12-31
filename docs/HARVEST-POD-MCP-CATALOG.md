---
title: "Harvest Pod MCP tool catalog | Harv"
description: "Find owner questions and shipped read-only Model Context Protocol tools for Harvest Pod, with proposed capabilities clearly identified."
---

# Harvest Pod MCP tool catalog

**Architecture (Owner, Dec 14, 2026): the MCP is the front end.** The agent layer is the product; HomeKit tiles are one view of it. The MCP server runs on Homebridge, hosted by the plugin process on the always-on home server the owner already runs, reachable by the owner's agents (Muse, Codex, Lovable-built apps) on the local network. The [tool reference](MCP-TOOLS.md) covers the shipped inputs, units and missing values. The proposed questions below have no implementation.
## Ask (state and history)

Quote `headline.verdict` and include the structured `caveats`. Each caveat
names the field, reason and next step in `fix`. For charge questions,
`headline.percent` and `headline.gallons` use the same observation and
110 °F equivalent US gallons as `tank_state`. Other questions return null
for both. Check `serverVersion` against `initialize.serverInfo.version`.

- `glance` uses one cached reading for charge, the evening forecast, pump
  status and source health. Stale charge is historical. The forecast stops
  at the assumed lower-rate window.
- `selftest` checks source access, freshness, charge, pump, flow and forecast
  agreement. Each check reports its result and any missing evidence.
- The `glance`, `overnight` and `selftest` prompts guide these reads.
  The `harvest://current-state` resource returns the same JSON as `glance`.

Use the [Agent Test Pack](AGENT-TEST-PACK.md) to grade a fresh connection.
1. **tank_state**: charge, equivalent gallons, temperatures and readiness for a supplied plan.
2. **hot_water_now**: measured flow and delivery temperature when a verified probe is available.
3. **heat_pump_state**: run state, power draw and observed runtime.
4. **house_calls**: thermostat demand and observed equipment response.
5. **last_night_recovery**: room temperatures compared with morning targets from a paired export.
6. **energy_report** returns `availability: unavailable` with reason `vendor_report_contract_uncaptured`. The Harvest Home App shows the report under Data.
7. **cost_truth** requires a paired meter and tariff export with priced heating intervals. A rate name alone cannot price usage. Intervals averaging over 30 kW exceed the supported heating power range.
8. **flow_events**: observed hot-water draws: when, how long, estimated gallons. Sustained draws can indicate likely showers or evening bath fills.
9. **schedule_read** returns `availability: partial` with a rate selector or recurring observations and `unavailable` without either. A recent observed start can still appear in `last_charge_start`. Harv looks for a sustained recharge in the 72 hours ending at the published reading. An idle sample just before the run lets Harv report the first charging sample as the observed start. If Harv first saw the run in progress, the start stays null and the caveat says `recharge_start_unknown`. With history but no qualifying run, the caveat says `no_observed_recharge`. With fresh data, `learned` can show the first observed refill hour, daily low hour and pump-off tank drawdown during the 4–9 pm Pacific comparison window. Each requires at least three matches and a majority of covered days or peaks in the past week. Missing patterns stay null. The separate `learned_schedule` field mirrors the comfort ledger’s recurring hourly ranges and median charge trough. Either type of observation can support a partial answer. Firmware can be present either way. `intervals` and `reserve` stay null. Never infer them from tariff names, forecast windows or budget reserves.
10. **system_health**: transport reachability, data age, firmware and software status.
Each of the 23 read-only MCP tools publishes an `outputSchema`. Read `status`,
`source`, `observedAt`, and `ageSeconds` for source freshness and `availability`
for the primary measurement or estimate. Available answers can have partial
coverage or missing fields. A stale tank can describe its last observation.
It cannot answer a current readiness question. Paired reports use
`historical` with null top-level time and age. Use the room observations
or billed interval coverage instead. The `units` map describes top-level
measurements. Nested measurements have units in their property descriptions.
`flow_events` reports `coveredSeconds` and `requestedSeconds` for the queried
interval. Zero coverage means no bounded intervals, while null means the
history could not be read. Even covered intervals are sampled estimates.
By default, `heat_pump_state` estimates runtime since midnight Pacific. Supply both timestamps for another period. The structured window uses UTC timestamps. Native metadata receipts are null until the endpoint has been checked.
For Celsius in the sentence and any safety guidance, pass
`"temperatureUnit": "C"` to `tank_state`, `hot_water_now` or
`last_night_recovery`. The default is `"F"` on every call. The choice leaves
structured units, thresholds and comparisons unchanged.

For metric answers use `tank_state.equivalentLiters`, `capacityEquivalentLiters`,
`equivalentAtCelsius`, `tank_temp_c` and `hot_water_temp_c`, or
`hot_water_now.temperatureC` and `litersPerMinute`. Each US gallon is
3.785411784 liters. Metric fields round to three decimals, share the source
age and preserve missing values as null. Keep the original safety assessment.
For `tank_state`, compare `planned_gal` with `gallons_above_reserve` through
`enough_for_plan`. A missing plan or missing fresh gallons yields null.
Both tank and capacity answers give `confidence` in that budget. It is
`moderate` for a known reserve and a reading under five minutes old,
`low` for an assumed reserve or older fresh sample, and `unavailable`
without fresh gallons. Counts use the same budget.
Temperature guidance in `tank_state` and `hot_water_now` pairs a **140 °F
storage floor** for Legionella control (stored hot water stays above it)
with a **120 °F scald ceiling** at fixtures for mixed water. The structured
`temperature_safety` fields give those thresholds and nullable comparisons
for current readings. For `hot_water_now`, the tank comparison is unknown
because it reports the mixed sensor. `pump_status` distinguishes running,
idle, stale, and unavailable. Read-only reserve logic estimates volume and
must never advise or issue changes to the Pod, thermostat, or Homebridge.
[Safety and failure modes](SAFETY-AND-FAILURE-MODES.md)
The Ask section also includes five tools for the owner's hot water questions.
- **showers_available** estimates full showers and shared baths as alternative
  uses of the same gallons above reserve. Each shared bath counts as one
  fill. The defaults are 30 equivalent gallons per shared bath (`galPerBath`)
  and 10 per shower (`galPerShower`). Harv supports 1–2,000 equivalent gallons
  per use and a reserve override of 0–2,000 gallons. An invalid override
  prevents a budget estimate. An invalid draw size withholds the affected
  count and plans that depend on it. Use
  `baths_available` for the single bath count and `showers_after_one_bath`
  for a mixed budget. The latter is unavailable when a full bath will not fit.
  `/state.json` carries both counts and `/sentence?question=showers_available`
  speaks the budget.
- **shower_in_progress** returns the first flowing sample, estimated duration
  and volume, and whether a shower or bath fill is likely. Both this tool and
  **flow_events** use the sustained shower rule and give bath fills precedence
  for evening runs (4 p.m. to midnight Pacific) with at least 30 estimated
  gallons between flowing samples. The logger samples about every five
  minutes, so it can miss short draws and blur the start or end of a fill.
  Harv can read water flow and cannot identify who is using it.
- **hot_water_running** reports `hot_water_gpm`, `measured_flow` for any
  positive rate and `in_use` for inferred draws at or above 0.3 gpm.
  A trickle can therefore have true measured flow and false inferred use.
  The same fields appear in **shower_in_progress**. Both answers explain the
  identity limit, as do **hot_water_now** and **flow_events**.
- **will_it_last** answers whether the remaining evening hot water is likely
  to fit above reserve. The estimate assumes the PG&E EV2-A off-peak window
  of midnight to 3 p.m. Pacific every day. This is a tariff window, and actual
  Pod charge timing is unavailable. From the tank's observation time to
  midnight, it uses the largest draw for the corresponding part of the
  evening among the last seven completed evenings (3 p.m. to midnight),
  rounded up to whole gallons. At least three evenings need 85 percent flow
  coverage, including zero readings. Intervals at least 7.5 minutes long do
  not count as covered, and no uncovered stretch may exceed 45 minutes.
  Harv scales for missing time in the remaining hours. At least three
  evenings must have readings in that part of the night.
  The estimate treats one logged hot-water gallon as one equivalent tank
  gallon and assumes similar hot water use with no space heating or standby
  losses. The tool reports when the cheap window is already open or when
  the reading or evening history is insufficient. For tomorrow morning or
  tomorrow night, use `horizon` with `tomorrow_morning` or `tomorrow_night`.
  Harv resolves the next Pacific calendar day and includes `schedule_read`
  evidence for the last observed start and the limits on programmed settings. Supply a Pacific calendar
  `date` (`YYYY-MM-DD`) for a question about a specific day. Harv names dates
  outside today and withholds the forecast for them. The default estimate
  also appears in `/state.json` and at `/sentence?question=will_it_last`,
  which accepts the same optional `date` parameter.
- **time_to_full** treats an unrounded charge of at least 98 percent as full.
  Otherwise it subtracts current equivalent gallons from capacity and divides
  the deficit by the measured refill rate. In **tank_state**, `exactPercent`
  uses that same capacity. Both the unrounded ratio in percent and the
  displayed `percent` stay within 0–100. `equivalentGallons` is SOC capped at nominal capacity. Bath and shower estimates use that same capped amount above reserve. `capacitySource` identifies Pod properties (`pod_properties`) or the logger-db assumption of 218.9 equivalent gallons (`default`). Read `thermalNotice` and `estimatesPaused` when evidence disagrees. `tank_temp_f` requires a valid T4 tank-top reading, `hot_water_temp_f` requires a verified delivery measurement, and `t1_probe_f` and `t10_probe_f` identify the separate pipe readings.
  Over the past seven days it pools net gains and elapsed time for rising
  charging runs lasting at least ten minutes, with gaps under 7.5 minutes.
  Each sample needs a running heat pump, no draw, no heat call and no
  heat delivery. When idle it gives the assumed EV2-A window above and
  the charging time alone. Harv withholds estimates beyond seven days
  or at rates above twice the nominal tank capacity per hour.
  Missing evidence or a reading over 30 minutes
  old withholds the estimate. Also available in `/state.json` and at
  `/sentence?question=time_to_full`.
The current-reading tools share the source observation time, age, and
`fresh`, `stale`, `dead`, or `unavailable` status. At one hour old
the last observation has expired. `system_health` includes each native
metadata endpoint's last check, last successful receipt, and current failure.
[Reading contract](API-CENSUS.md#plugin-reading-contract)
### Family plans and history
For a missing shower count, laundry estimate or history period, Harv asks one
question before estimating. The vendor energy report is unavailable even
without a period. For vacation hold or occupancy, use `comfort_ledger` with
`focus: "vacation"` to hear the limitation first.
- `guests_tonight` takes a positive whole `showers` count, optional whole shared
  `baths` and optional `extraGallons` for dishes or other uses. Omitted extras
  are zero. Use the household's per-use estimates. Count showers, not people.
- `laundry_ok` needs the owner's `hotGallons` for the wash. Both plans use
  110 °F equivalent US gallons above reserve now, without future charging.
- `yesterday_summary` and `week_summary` use the preceding Pacific day and
  preceding Monday-through-Sunday Pacific week. Compare `flowSeconds` and
  `runtime.coveredSeconds` separately. Estimates hold samples for up to
  15 minutes between known endpoints within the half-open period.
- `leak_watch` checks a supplied `from` and `to` once. Even a trickle counts.
  A missing reading, zero or gap of at least 7.5 minutes breaks a span.
  A single positive sample spans zero seconds. This cannot diagnose leaks.
History tools keep current source freshness separate from historical coverage.
See the [question census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/archive/QUESTION-CENSUS.md) for fixture evidence.
The remaining numbered cases are roadmap questions. They are absent from `tools/list`.
## Proposed analytics (unavailable)
11. **recovery_grade**: the season's morning recovery score against the climate baseline.
12. **coast_grade**: peak-window glide performance, degrees lost across the window versus plan.
13. **free_cooling_share**: ventilator hours versus compressor hours (paired ecobee, logger mode).
14. **shifting_value**: the honest dollars the dispatch earned. Usually near zero, said proudly; the tool that kills the savings myth with the owner's own data.
15. **compare_periods**: this month versus last, weather-normalized.
16. **anomaly_scan**: long runs, odd flows, sensor disagreement flags (the multi-voice humidity rule).
17. **carbon_mix**: run timing weighted by grid carbon intensity, estimated.
18. **what_if**: simulate a room-temperature target or schedule change against logged history.
## Proposed standing jobs (unavailable)
19. **away_watch**: arm and check the empty-house watch; hot-water flow while away is a leak alarm.
20. **morning_brief**: the daily one-line thermal brief, written for the owner's agent to deliver.
21. **drift_check**: firmware and API shape drift versus the pinned fixtures (the maintenance lane, exposed as a tool).
22. **freeze_guard**: before a cold night, charge plan plus recovery risk, stated plainly.
23. **guest_ready**: can the tank cover N guests tonight and tomorrow morning, and when should it charge to be sure.
## Proposed controls (unavailable)

Harv has no boost button or reserve control. These historical questions are outside the read-only product.

24. **boost_hot_water**: request a charge cycle ahead of demand (guests arriving, early morning).
25. **set_reserve**: adjust the hot water reserve within owner-set bounds.
## Comfort ledger

The read-only `comfort_ledger` tool shares the dashboard’s answers.
Morning energy integrates measured pump watts from midnight to noon Pacific,
or through the latest accepted morning sample, with covered and requested
minutes. Uncovered intervals contribute no estimate. Cost and room comfort
need separately paired evidence. The main sentence gives tonight's outlook
first. The individual ledger answers carry the coverage details.
Coast tonight uses `will_it_last`'s
hot-water-only reserve forecast and reports elapsed observed pump runtime
inside the assumed 4–9 pm Pacific peak. Tank change over the peak is provided
only with continuous joint coverage. Vacation hold remains null because its
controller setting is unavailable. Fresh pump, heat-call and circulation
observations provide context. Idle power cannot establish vacation or
occupancy. Use the existing paired recovery and cost tools for independent
room and priced meter evidence.

Both the ledger and `schedule_read` expose `learned_schedule`. Both schedule
learners use the same complete days from the last seven midnight-to-midnight
Pacific days. Each elapsed hour needs 85 percent joint power, charging and
tank coverage at logger cadence. A spring day has 23 hours. A fall day has
25 hours, with both occurrences of the repeated hour checked separately
and combined for one vote. `learned.covered_days` and
`learned_schedule.complete_days` report the same count when both are present.

In `schedule_read`, `learned.refill_window` gives the first refill start
hour and the number of complete days that matched it.
`learned_schedule.refill_window` gives the sustained refill window.
At least three days and a majority must agree on a recurring refill
window (net charge gain with charging at least half the covered hour)
or peak coast (positive charge, idle at least 90 percent of the covered hour, with no net gain
during the assumed EV2-A 4–9 pm peak). Trough is the lowest median hourly
charge where the daily median range is at least one percentage point.
The learned hour ranges are approximate and carry the completed-day count
and evidence bounds. These full days use tank and pump measurements. The
evening forecast counts flow coverage from 3 p.m. to midnight Pacific. The
schedule answer names both windows so you can compare their counts.
Actual programmed schedule intervals and reserve stay
null. Stale readings withdraw the ledger and learned patterns.

## What humans actually say
These are local agent questions for the 23 read-only MCP tools. Siri has no native bath-count question.
Check the [fixture grades](HARVEST-POD-MCP-TEST-CASES.md) for limits on each original Ask case.

| Human says | Tool |
|---|---|
| "What's the hot water?" / "How much hot water is there?" / "Can we all shower tonight?" | tank_state |
| "Is the hot water hot right now?" / "How hot is the water coming out of my tap right now?" | hot_water_now |
| "Is the heat pump running?" / "What's it drawing?" | heat_pump_state |
| "What's the house asking for, and how's the Pod handling it?" | house_calls |
| "Was the house warm when we woke up?" | last_night_recovery |
| "Show me the Pod's energy report for last month." | energy_report |
| "What did heating actually cost us in November?" | cost_truth |
| "When did we use hot water today?" / "How long was that shower?" / "Who used hot water today?" | flow_events |
| "What schedule is it on, and how much hot water is it holding back?" | schedule_read |
| "Is everything ok with the system?" | system_health |
| "How many showers could I take?" / "Can we do a bath and showers tonight?" / "How many baths are left?" | showers_available |
| "Is someone in the shower?" / "Who is in the shower?" / "Is someone in the shower right now?" | shower_in_progress |
| "Is the hot water running?" / "Who is using hot water right now?" | hot_water_running |
| "Will it last until the next cheap charge?" / "Will the hot water last tomorrow night?" / "Will the hot water last through tomorrow morning, and what would you watch overnight?" | will_it_last |
| "How long is it going to take to refill the tank?" | time_to_full |
| "How much hot water did we use yesterday?" | yesterday_summary |
| "How long did the pump run last week?" | week_summary |
| "Can we fit two showers and a shared bath tonight?" | guests_tonight |
| "Can I run a wash with this much hot water?" | laundry_ok |
| "What warmth did we buy this morning?" / "Can we coast tonight?" / "Are we on vacation hold?" / "Give me the comfort ledger." | comfort_ledger |
| "Did hot water keep flowing while we were out?" | leak_watch |
| "How much hot water do we have, will it last, is the pump running, and is anything wrong?" | glance |
| "Can you check your own readings?" | selftest |

### Proposed questions (unavailable)

| Human says | Proposed capability |
| --- | --- |
| "How's our morning warm-up doing this winter?" | recovery_grade |
| "How do we hold up through the expensive hours?" | coast_grade |
| "How much cooling did the night air give us free?" | free_cooling_share |
| "Is the time-of-use shifting actually saving us anything?" | shifting_value |
| "Are we using more than last month, weather aside?" | compare_periods |
| "Anything weird going on with the system?" | anomaly_scan |
| "Are we running when the grid is clean?" | carbon_mix |
| "What if we raised the morning target a degree?" | what_if |
| "Watch the house while we're away. Water moving means trouble." | away_watch |
| "Give me the one-line house brief with my morning news." | morning_brief |
| "Did a firmware update change anything under us?" | drift_check |
| "Cold night coming. Are we ready?" | freeze_guard |
| "Six guests this weekend. Will the hot water hold?" | guest_ready |
| "Heat extra water before everyone gets home." | boost_hot_water |
| "Keep more hot water in reserve from now on." | set_reserve |
*Catalog owner: Muse, for O'Leary Good, LLC. Companion: HARVEST-POD-MASTER-PLAN.md v2, HARVEST-POD-DESIGN.md.*
