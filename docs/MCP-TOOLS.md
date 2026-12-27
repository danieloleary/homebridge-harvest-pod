---
title: "Harv MCP tool reference"
description: "Inputs, units and missing readings for all 23 read-only tools in Harv 2.3.5."
---

# Harv MCP tool reference

Harv 2.3.5 offers 23 read-only tools through `POST /mcp` with an owner
bearer key. See [local setup](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
Use `tools/list` for the live input and output schemas. Reopen the client
after upgrading. Check `initialize.serverInfo.version` against
`serverVersion` in each answer.

The tools read the bridge's published state, local history or an optional
paired export. They cannot change appliance state, schedules or settings.
A schedule question can mark the rate selector for a read in a later
permitted poll. It cannot force a poll. The `glance`, `overnight` and
`selftest` prompts and the `harvest://current-state` resource are separate
from the 23 tools. The resource returns the `glance` answer.

## Read the result

Use `structuredContent` or parse the same JSON in `content[0].text`.
Quote `headline.verdict` and include the `caveats` with their field, reason
and fix. `sentence` carries the verdict. Headline charge and gallons come
from the tank reading for `tank_state`, `showers_available`, `will_it_last`,
`time_to_full`, `guests_tonight`, `laundry_ok`, `comfort_ledger`, `glance`,
`system_health` and `selftest`. Either can be null. Other tools return
null for both.

- **Absent** means the response omitted the field. For example, without
  a retained observation, `tank_state` omits `percent`, `exactPercent`,
  `equivalentGallons`, `capacityEquivalentGallons` and `capacitySource`.
  Without fresh data, `hot_water_now` omits `active` and
  `gallonsPerMinute`, and `heat_pump_state` omits `watts` and `running`.
  Unavailable reports can omit their payload. A call error can return
  just the common fields, `reason`, `fix` and `message`.
- **Null** means the field is present but has no value to report. A missing
  measurement, an unverified probe, a missing plan or an unchecked
  condition can produce null. A passing self-test also has null reason
  and fix. Keep zero, false and empty lists distinct from null.
- **Availability** describes the answer. `available` can include historical
  evidence, gaps or nulls. `partial` applies to `glance`, `schedule_read`
  and `comfort_ledger`. `unavailable` comes with a reason and a next step.
  Read all caveats. If a guest or laundry plan is missing its main
  input, Harv gives `input_needed` first. An ordinary unavailable answer can have
  `isError: false`. Unknown tools and caught call errors set `isError: true`.

`status` describes source freshness. `observedAt` is source time and
`ageSeconds` is elapsed whole seconds. `fresh` lasts through 30 minutes,
`stale` starts just after that and `dead` starts at 60 minutes. A failed
or missing read can be `unavailable` with a last timestamp. Stale charge
describes the past. A history question can still have data during a live
fault. Successful paired reports use `historical` with null top-level
time and age. Check the individual rooms or interval coverage.

## Inputs and units

Pass an object. Use `{}` for defaults. Extra fields and null inputs fail
validation. **Range** means both `from` and `to` in ISO 8601 with seconds,
a zone (`Z` or signed offset) and optional one to three fractional digits.
The start is inclusive, the end exclusive. Use a positive span up to
31 days. For logger history, store row timestamps consistently in UTC. Dates use `YYYY-MM-DD`. **Speech** means optional
`temperatureUnit` of `F` (default) or `C`. It changes the sentence and
spoken safety guidance. Structured units stay fixed.

The `units` map covers top-level numeric measurements including age.
Look at the item schema for nested units. Counts are integers. Tank
budgets use equivalent US gallons at 110 °F (about 43.33 °C). Flow
volumes are US gallons of water. Rates are US gallons per minute (gpm).
Temperatures are Fahrenheit unless marked C. The clock for daily periods
and patterns is Pacific time. Timestamps identify instants.

## Current measurements and plans

| Tool | Inputs | What to read |
| --- | --- | --- |
| `tank_state` | Speech. Optional `plannedGallons` from 1 to 10,000 overrides the saved plan. | `percent` rounds to one decimal, `exactPercent` retains the calculated percent. Stored and capacity gallons also have liter equivalents. T4 is tank top. T1 and T10 are pipe readings. A missing plan or usable budget leaves `enough_for_plan` null. |
| `hot_water_now` | Speech | Domestic flow in gpm and liters/minute, delivery in °F and °C, safety flags and nested draw evidence. Flow alone can make the answer available. Delivery stays null without verified evidence. A pipe temperature cannot establish tap temperature. |
| `hot_water_running` | None | `measured_flow` means positive flow. `in_use` starts at 0.3 gpm. A trickle can be true for the first and false for the second. Both are null without fresh flow. |
| `shower_in_progress` | None | Flow, first sample time, elapsed minutes, sample count and approximate gallons. One qualifying sample can show zero minutes with null volume. No qualifying draw gives zero samples and null start, minutes and volume. A second uninterrupted sample supports an estimate. The logger's nominal interval is five minutes. Native gives null for that interval. |
| `heat_pump_state` | Optional range. Default is midnight Pacific to now. | Watts and running state, with running above 100 W. `stage` is always null. Runtime and covered time are seconds. Without a supported interval both `runtime` and `runtimeWindow` are null. Historical runtime can support an available answer even when current power is missing. |
| `house_calls` | None | Thermostat call, heat request, circulation, pump state and cooling in volt-amperes. The call determines availability. A known demand alone cannot establish runtime. |
| `showers_available` | None | Separate whole shower and shared bath counts. `showers_after_one_bath` is null if a bath cannot fit or the calculation lacks evidence. A known zero count means no full use fits. |
| `guests_tonight` | `showers` 1–10,000, optional `baths` 0–10,000, both whole counts. Optional `extraGallons` 0–10,000. Extras default to zero. | Combined equivalent gallons and `enough_for_plan`. Omitting showers asks for a count. |
| `laundry_ok` | `hotGallons` 0–10,000 | Compare the supplied equivalent gallons with the budget. Omitting the amount asks for it. |

The budget uses a configured reserve, then the Pod's reserve if present,
then 60 equivalent gallons. Default uses are 10 gallons per shower and
30 per shared bath. Counts and plans assume no refill. Stale data and
conflicting readings can withhold estimates even when a measurement
remains visible. The two plan tools accept an empty object to ask for
missing input. An unavailable plan has null readiness.

Draw labels are estimates. A gap of 7.5 minutes or more breaks a run.
After at least three minutes, a run of 30 gallons or more starting at
or after 4 pm Pacific can qualify as a likely bath. Other qualifying
runs can suggest a shower. Flow cannot identify a fixture or a person.

## Forecasts and checks

| Tool | Inputs | What to read |
| --- | --- | --- |
| `will_it_last` | Optional `date` or `horizon` of `tomorrow_morning` or `tomorrow_night`. Use one at most. | Tonight's estimated draw and reserve in equivalent gallons, time of the assumed cheaper window, evening counts and percent coverage. `lasts_to_next_charge` is null when the estimate is unavailable. |
| `time_to_full` | None | Charge percent, remaining equivalent gallons, minutes, equivalent gallons/hour and number of charging episodes. At 98% unrounded charge or higher, Harv can report zero remaining time and gallons with a null rate. Missing rate or current charging evidence can leave time null. |
| `schedule_read` | None | Rate selector, firmware, last observed charge start, learned hours and day counts. `intervals` and `reserve` are always null. Keep both limits codes. A start alone does not make the answer partial. |
| `comfort_ledger` | Optional `focus: "vacation"` changes the spoken answer. | Pump kWh from midnight to the earlier of the observation or noon Pacific, covered and requested minutes, evening outlook, peak pump minutes and change in equivalent gallons, recurring hours and trough percent. Missing periods can be null. `vacation_hold` is always null. Activity cannot establish occupancy. |
| `glance` | None | One snapshot of charge, gallons, evening forecast, pump watts and health. Availability requires both charge measures, an outlook, known pump state, a reachable source and estimates in use. Charge or known pump state alone can give a partial answer. |
| `system_health` | None | Source reachability, firmware, metadata receipts, software and pump status. Availability follows the presence of a retained observation. A logger read leaves `podReachable` null. Direct reads leave `loggerReadable` null. Unknown firmware differs from a missing version. |
| `selftest` | None | Six checks on cached data. Source, freshness, charge, pump, flow and forecast. Read `passed`, `total`, `ok` and each failed check's reason and fix. The report itself is available even when all checks fail. |

For `schedule_read`, the rate selector or a supported pattern can make
the result partial. A missing rate is null. A run observed in progress
can leave `last_charge_start` null. `learned` can be null while
`learned_schedule` still gives the coverage counts. A logger-only
installation has no direct rate selector.

For `time_to_full`, Harv uses gains in qualifying runs over the last
seven days. It needs at least ten minutes of rising charge, gaps under
7.5 minutes and evidence of charging without competing draws or heat
demand. An idle estimate gives charging time alone. A fresh pump state
can be known while `charging` is null.

The forecast assumes PG&E EV2-A with a lower rate from midnight to 3 pm
Pacific. It estimates the wait to midnight, using at least three qualifying
evenings from the last seven. Each qualifying evening needs at least 85% coverage from 3 pm to
midnight and no gap longer than 45 minutes. The estimate uses the
remaining part of each evening. It excludes home heating and tank losses.
The lower rate is no promise of charging.
A date outside today returns `forecast_horizon`. Relative horizons also
include `schedule_read` evidence or its failure. A plain date does not
request that extra field. See [coverage and schedule rules](HARVEST-POD-MCP-CATALOG.md#ask-state-and-history).

## History and exports

| Tool | Inputs | What to read |
| --- | --- | --- |
| `flow_events` | Range | Sample count, requested and covered seconds, events with first and last flowing sample, estimated seconds and gallons, classification and partial flag. An event with no bounded duration has null gallons. Zero coverage means no bounded interval. Unreadable history can give null coverage. |
| `leak_watch` | Range | One look at positive samples including trickles. `longest` gives start, last positive time and seconds, or null without a supported span. Gaps can hide flow. This is neither a standing watch nor a leak diagnosis. |
| `yesterday_summary` | None | Last completed Pacific day. Flow coverage in seconds, estimated US gallons, pump runtime and coverage in seconds. |
| `week_summary` | None | Last completed Pacific Monday through Sunday. Same units and gaps as the daily summary. |
| `last_night_recovery` | Speech and optional `date` | Most recent valid paired morning by default. Each room has its time, age in seconds, target, actual and difference in °F and a target comparison. Missing pairs leave the report unavailable. |
| `cost_truth` | Range | Fully contained priced heating intervals in the paired export. Currency, cost, kWh by window, requested and covered seconds. Without any priced intervals the report is unavailable. A rate name alone cannot price use. |
| `energy_report` | Optional range | Always unavailable with `vendor_report_contract_uncaptured` for a valid call. Check the vendor app. No vendor report or energy total is returned. |

Omitting a range on `flow_events`, `leak_watch` or `cost_truth` asks for
a period. For summaries, flow and runtime have independent coverage.
Zero flow seconds can accompany null gallons. A runtime of zero within
covered time means no observed running. Samples at most 15 minutes apart
can support interval estimates. The shorter draw classification limit
still applies. A single sample can support a flow event with null
volume when no interval bounds it. See [paired export requirements](PAIRED-ANALYSIS.md).

## Check the contract

The [catalog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/catalog.mjs)
defines the inputs. [Output schemas](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/contracts.mjs)
define units and optional fields. [Answer handling](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/tools.mjs)
and [caveats](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/envelope.mjs)
explain the evidence behind each result. Use the [fault reference](FAULTS.md)
when a reading is missing.
