---
title: "Family question census | Harv archive"
description: "A set of 97 synthetic family questions with fixture references, coverage grades and limits for the Harvest Pod tools."
---

# Family question census

These 97 questions are synthetic examples, not household records. The grade
is for the original 15 tools on v1.4.0 (51 answered, 24 partial, 22 missing).
**Answered** includes bounded estimates given the stated inputs. **Partial**
means a useful proxy or personal calculation is available. **Missing** means
the nearest tool lacks the necessary evidence or capability. The last
column identifies what the 23-tool catalog adds. A sampled answer never
guarantees future supply, continuous monitoring or equipment safety.

## Fixture key

Run `npm run test:coverage` from the repository root. These keys refer to
specific synthetic cases. For missing capabilities, compare the stated
fixture with the closed [output schemas](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/contracts.mjs) and
the [catalog check](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/reserve.test.mjs). A nearby measurement is included
to make the gap explicit. The tests exercise tool calls, not language routing.

| Key | Test and case |
| --- | --- |
| B | [brain](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/brain.test.mjs), mid-charge tank with three flowing readings |
| R | [brain](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/brain.test.mjs), native properties, configured overrides and zero above reserve |
| L | [reserve](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/reserve.test.mjs), trickle across all three flow answers |
| H | [ask](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/ask.test.mjs), aging fresh readings to 16 minutes, and [MCP](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp.test.mjs), local Streamable HTTP family answers |
| S | [failure honesty](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/failure-honesty.test.mjs), storage floor and delivery ceiling on both transports |
| C | [ask](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/ask.test.mjs), fan request and staged cooling |
| N | [MCP](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp.test.mjs), native Ask cases including schedule limits, firmware and report availability |
| E | [MCP](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp.test.mjs), paired recovery and priced electricity, plus [ask](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/ask.test.mjs) for window splits |
| F | [MCP](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp.test.mjs), logger draws and runtime with a 19-minute gap |
| T | [MCP](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp.test.mjs), pooled charging episodes and idle refill |
| G | [census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/census.test.mjs), family plans and argument rejection |
| D | [census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/census.test.mjs), completed UTC periods and missing versus zero intervals |
| W | [census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/census.test.mjs), trickles, missing flow, idle and missed samples |
| K | [comfort ledger](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/comfort.test.mjs), named learned patterns, observed peak, morning energy and unknown vacation hold |

Use UTC bounds with an exclusive end. The cheap window is an EV2-A
assumption, not a schedule read. Budget gallons are US gallons equivalent
at 110 °F. Historical flow estimates use sampled US gallons. Check actual
coverage before comparing periods. Stale observations retain age and
cannot support current plans. See the [catalog](../HARVEST-POD-MCP-CATALOG.md).

## Baths, showers and the kids

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 1 | How full is the Thermal Battery? | `tank_state` | answered | B 50%, 110 equivalent gallons |
| 2 | How hot is the water in storage? | `tank_state` | answered | B 140 °F |
| 3 | How hot is the mixed water? | `hot_water_now` | answered | H 118 °F |
| 4 | Is the mixed reading above the delivery ceiling? | `hot_water_now` | answered | S mixed_above_ceiling |
| 5 | Is storage at or below the floor? | `tank_state` | answered | S tank_at_or_below_floor |
| 6 | Is the kids’ bath safe to get into? | `hot_water_now` | partial | S Mixed sensor only. Check the bath itself. |
| 7 | How many showers can we take right now? | `showers_available` | answered | B Five estimated at 10 gallons each |
| 8 | Can the kids share a bath before bed on this charge? | `showers_available` | answered | B One estimated 30-gallon fill |
| 9 | How many showers after that bath? | `showers_available` | answered | B Two |
| 10 | Can we fill two tubs separately? | `showers_available` | answered | B Only one full estimated fill |
| 11 | How many gallons are we holding back? | `tank_state` | answered | B 60 assumed, R 64 from properties |
| 12 | Where did that reserve come from? | `showers_available` | answered | R pod_properties versus configured |
| 13 | Is there anything left above reserve? | `tank_state` | answered | R Zero if reserve exceeds charge |
| 14 | Does a 30-gallon plan fit now? | `tank_state` | answered | N plannedGallons 30 fails at 48.6 on assumed reserve |
| 15 | How much water does our shower actually use per person? | `flow_events` | partial | F Draw estimates lack identity and fixture attribution |
| 16 | Who took the longest shower? | `flow_events` | missing | F No identity field |

## Party, laundry and dishes

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 17 | Could we manage a bath plus two showers? | `showers_available` | answered | B Two after one fill |
| 18 | Can we add dishes to those two showers and a bath? | `tank_state` | partial | G → `guests_tonight` answered with extraGallons. Even 0.01 exceeds 50 |
| 19 | Would six guests showering once each fit? | `showers_available` | answered | B Five fit. G `guests_tonight` estimates 60 needed |
| 20 | Can we budget several baths and showers together? | `tank_state` | partial | G → `guests_tonight` answered from counts and per-use estimates |
| 21 | What if our showers are 12 gallons and a bath is 32? | `showers_available` | partial | G → `guests_tonight` answered with configured sizes. 56 needed versus 55 |
| 22 | Will the tank last the whole party tonight? | `will_it_last` | partial | H Evening estimate excludes unusual future activity |
| 23 | Can you guarantee enough for overnight guests all weekend? | `will_it_last` | missing | H No multi-day guest forecast |
| 24 | Can I run the washer on a 50-gallon hot water estimate? | `tank_state` | answered | G `laundry_ok` also checks this exact boundary |
| 25 | Do we have enough for a cold wash with zero hot draw? | `tank_state` | partial | G → `laundry_ok` answered for hot water only, zero accepted |
| 26 | How much hot water does my washer use on warm? | `flow_events` | missing | F No washer program data |
| 27 | Can I run the dishwasher if I know the hot gallons? | `tank_state` | answered | N Supply plannedGallons in equivalent gallons |
| 28 | Was that draw the dishwasher or someone washing up? | `flow_events` | missing | F No appliance labels |
| 29 | Should we do laundry before the kids’ showers? | `tank_state` | partial | G `guests_tonight` can combine the loads. No ordering model |

## Refill, morning and rates

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 30 | How long to refill while charging? | `time_to_full` | answered | T About 89 active minutes |
| 31 | How fast are we gaining hot water? | `time_to_full` | answered | T Estimated 40 equivalent gallons per hour |
| 32 | How much is missing from full? | `time_to_full` | answered | H 108.96 equivalent gallons |
| 33 | Is it charging right now? | `time_to_full` | answered | T Charging versus idle |
| 34 | When will charging start tonight? | `time_to_full` | partial | T Assumed window only |
| 35 | Will it be full by breakfast? | `time_to_full` | partial | T 148 active minutes when idle, unknown start and draws |
| 36 | Could we cover the morning showers with what we have now? | `showers_available` | answered | B Five estimated if nothing else uses water |
| 37 | Did the house meet its morning target? | `last_night_recovery` | answered | E Paired 67 °F versus 69 °F |
| 38 | Which room fell short and by how much? | `last_night_recovery` | answered | E Room A missed by 2 °F |
| 39 | Will the house be warm tomorrow morning? | `last_night_recovery` | missing | E Past room pair only |
| 40 | Will hot water last until the next assumed cheap window? | `will_it_last` | answered | H Estimated 40 gallons, fits |
| 41 | When does the assumed cheap window open in UTC? | `will_it_last` | answered | H 2026-01-05T08:00Z |
| 42 | Is the assumed cheap window already open? | `time_to_full` | answered | T Morning open case |
| 43 | What rate plan can you see? | `schedule_read` | answered | N Example TOU selector |
| 44 | What is the actual optimization schedule? | `schedule_read` | missing | N intervals null. K Observed refill, trough and peak coast are partial evidence |
| 45 | What reserve does the schedule specify? | `schedule_read` | missing | N reserve null. R is a separate budget source |
| 46 | Can we avoid peak prices entirely? | `will_it_last` | partial | H Water budget. K Observed peak runtime with coverage; future dispatch unknown |
| 47 | When should I run the dishwasher for the lowest bill? | `schedule_read` | partial | N Plan name only, no future prices |

## Flow, away and freeze

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 48 | Is hot water running? | `hot_water_running` | answered | B 2 gpm |
| 49 | Is that tiny flow a real draw? | `hot_water_running` | answered | L Positive below 0.3 gpm, inferred use false |
| 50 | Is someone likely showering? | `shower_in_progress` | answered | B Three samples, likely shower |
| 51 | How long has this shower been going? | `shower_in_progress` | answered | B About ten minutes observed |
| 52 | How many gallons so far? | `shower_in_progress` | answered | B About ten |
| 53 | Are the kids likely filling a bath? | `shower_in_progress` | partial | H Likely bath, no identity |
| 54 | When did we use hot water today? | `flow_events` | answered | F startedAt and lastPositiveAt in supplied UTC range |
| 55 | How much did that draw use? | `flow_events` | answered | F About three gallons in 120 seconds |
| 56 | Did hot water keep moving while we were out? | `flow_events` | partial | W → `leak_watch` answers sampled persistence, five positive readings of six |
| 57 | What was the longest run of positive samples including trickles? | `flow_events` | partial | W → `leak_watch` answered, 300 seconds |
| 58 | Could a tap be leaking? | `hot_water_running` | partial | W `leak_watch` shows flow, cannot establish cause |
| 59 | Can you rule out a leak overnight? | `flow_events` | missing | W Even zero positive samples cannot rule one out |
| 60 | Is cold water leaking? | `hot_water_running` | missing | L Domestic hot flow only |
| 61 | Is vacation mode enabled? | `schedule_read` | missing | N No away flag. K Ledger carries current equipment observations and unknown vacation hold |
| 62 | Did the house call for heat while we were away? | `house_calls` | partial | N Current request only |
| 63 | Can you alert me the next time water runs while away? | `flow_events` | missing | F One-shot history only |
| 64 | Is the house asking for heat on this freezing night? | `house_calls` | answered | N Heat requested and supplied |
| 65 | Will the pipes freeze tonight? | `house_calls` | missing | N No pipe sensors or weather forecast |

## Machines and maintenance

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 66 | Is the heat pump on? | `heat_pump_state` | answered | N Running |
| 67 | How many watts is it drawing? | `heat_pump_state` | answered | N 879 W |
| 68 | Is that noise the heat pump? | `heat_pump_state` | partial | N Running is observable, sound is not |
| 69 | What compressor stage is running? | `heat_pump_state` | missing | N stage null |
| 70 | How long has it run today? | `heat_pump_state` | answered | H Runtime since UTC midnight or supply bounds, inspect coveredSeconds |
| 71 | Is the tank heating the house? | `house_calls` | answered | N tankDeliveringHeat true |
| 72 | Is the thermostat asking for just the fan? | `house_calls` | answered | C Fan request, delivery unknown |
| 73 | Is cooling equipment drawing power? | `house_calls` | answered | C 700 VA apparent power |
| 74 | Is the Pod reachable? | `system_health` | answered | N Native reachability only |
| 75 | Is my logger readable even when Pod reachability is unknown? | `system_health` | answered | H loggerReadable true, podReachable null |
| 76 | How old is the last reading? | `system_health` | answered | H 960 seconds, stale |
| 77 | Is this firmware recognized? | `system_health` | answered | N Known fixture then unknown version |
| 78 | Is the tank itself healthy? | `system_health` | partial | N Communications and software evidence only |
| 79 | Is it time to change the filter? | `system_health` | missing | N No filter life or maintenance history |
| 80 | Does the tank need flushing or an anode replacement? | `system_health` | missing | N No sediment or anode data |

## History, cost and environmental impact

| # | Household question | Original tool | Base | Evidence and current answer |
| --- | --- | --- | --- | --- |
| 81 | How much hot water did we use yesterday? | `flow_events` | partial | D → `yesterday_summary` estimates five gallons in 300 covered seconds |
| 82 | How long did the pump run yesterday? | `heat_pump_state` | answered | D `yesterday_summary` also gives 300 of 600 seconds |
| 83 | How much water did we use last calendar week? | `flow_events` | partial | D → `week_summary` estimates 15 gallons in 600 covered seconds |
| 84 | How long did the pump run last week? | `heat_pump_state` | answered | D `week_summary` also gives 300 of 600 seconds |
| 85 | Was yesterday typical compared with last week? | `flow_events` | partial | D Different coverage, overlapping periods. No normalized baseline |
| 86 | Did we use more water today than yesterday? | `flow_events` | partial | F Compare equivalent coverage only, gaps can hide use |
| 87 | Did the pump run more than the same day last week? | `heat_pump_state` | partial | F Two ranged reads needed with comparable coverage |
| 88 | How much did measured heating electricity cost? | `cost_truth` | answered | E 0.80 USD for 30 covered minutes |
| 89 | How much of that was peak usage? | `cost_truth` | answered | E Peak interval, 2 kWh at 0.40 USD per kWh |
| 90 | Does the cost cover the whole hour? | `cost_truth` | answered | E 1800 of 3600 seconds |
| 91 | Can you show last month’s vendor energy report? | `energy_report` | missing | N vendor_report_contract_uncaptured |
| 92 | What did a single bath cost us? | `cost_truth` | missing | E No per-draw heat allocation |
| 93 | How much did shifting off peak save? | `cost_truth` | missing | E No alternative dispatch baseline |
| 94 | How much have we saved versus gas? | `cost_truth` | missing | E No gas usage, efficiency or rate baseline |
| 95 | How much carbon did we emit yesterday? | `cost_truth` | missing | E No grid emissions factors |
| 96 | Was the grid clean when we charged? | `heat_pump_state` | missing | F No grid intensity series |
| 97 | How much carbon did we avoid versus gas? | `energy_report` | missing | N No matched fuel or emissions baseline |
