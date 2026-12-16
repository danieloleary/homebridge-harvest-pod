# Harvest Pod MCP tool catalog

**Architecture (Owner, Dec 14, 2026): the MCP is the front end.** The agent layer is the product; HomeKit tiles are one view of it. The MCP server runs on Homebridge, hosted by the plugin process on the always-on home server the owner already runs, reachable by the owner's agents (Muse, Codex, Lovable-built apps) on the local network. Read tools are v1. Watch tools are agent standing jobs. Act tools are gated: opt-in per install, safety review first, per the master plan.

## Ask (state and history)

1. **tank_state**: charge %, gallons, trend, and the judgment ("enough for tonight's showers and the morning warm-up").
2. **hot_water_now**: live DHW temperature and flow.
3. **heat_pump_state**: running or idle, power draw, stage, runtime so far.
4. **house_calls**: the current thermostat call and how the Pod is serving it (tank discharge, SANCO2 run, or A/C supplement).
5. **last_night_recovery**: did the house make its morning target, per room where paired ecobee data exists (logger mode).
6. **energy_report**: the Pod's own Energy Usage Reports for any range (label-auth route).
7. **cost_truth**: a period priced at actual draw times, split by TOU window.
8. **flow_events**: every hot-water draw event: when, how long, estimated gallons. Showers are visible in this data.
9. **schedule_read**: optimization schedule, hot water reserve, firmware, in plain words.
10. **system_health**: Pod reachable, data age, firmware versus known fixtures, logger alive. The one-call "is it ok."

The Ask section also includes three tools for the owner's hot water questions.

- **showers_available** estimates the number of full showers and shows the
  reserve, gallons above reserve, and estimated gallons per shower.
- **shower_in_progress** estimates whether the current draw is a likely shower
  and returns its first observed sample, duration, and volume.
- **hot_water_running** reports whether the latest sample shows a draw and
  returns its flow rate.

## Understand (analytics from the measured truth library)

11. **recovery_grade**: the season's morning recovery score against the climate baseline.
12. **coast_grade**: peak-window glide performance, degrees lost across the window versus plan.
13. **free_cooling_share**: ventilator hours versus compressor hours (paired ecobee, logger mode).
14. **shifting_value**: the honest dollars the dispatch earned. Usually near zero, said proudly; the tool that kills the savings myth with the owner's own data.
15. **compare_periods**: this month versus last, weather-normalized.
16. **anomaly_scan**: long runs, odd flows, sensor disagreement flags (the multi-voice humidity rule).
17. **carbon_mix**: run timing weighted by grid carbon intensity, estimated.
18. **what_if**: simulate a setpoint or schedule change against logged history before touching the real house.

## Watch (agent standing jobs)

19. **away_watch**: arm and check the empty-house watch; hot-water flow while away is a leak alarm.
20. **morning_brief**: the daily one-line thermal brief, written for the owner's agent to deliver.
21. **drift_check**: firmware and API shape drift versus the pinned fixtures (the maintenance lane, exposed as a tool).
22. **freeze_guard**: before a cold night, charge plan plus recovery risk, stated plainly.
23. **guest_ready**: can the tank cover N guests tonight and tomorrow morning, and when should it charge to be sure.

## Act (gated: opt-in, safety-reviewed, later)

24. **boost_hot_water**: request a charge cycle ahead of demand (guests arriving, early morning).
25. **set_reserve**: adjust the hot water reserve within owner-set bounds.

## What humans actually say

Every tool ships with the normal-English versions too. These utterances are part of the tool definitions (they are how agents learn to route), and the README prints them side by side with the tool names.

| Human says | Tool |
|---|---|
| "What's the hot water?" / "How much hot water is there?" / "Can we all shower tonight?" | tank_state |
| "Is the hot water hot right now?" | hot_water_now |
| "Is the heat pump running?" / "What's it drawing?" | heat_pump_state |
| "What's the house asking for, and how's the Pod handling it?" | house_calls |
| "Was the house warm when we woke up?" | last_night_recovery |
| "Show me the Pod's energy report for last month." | energy_report |
| "What did heating actually cost us in November?" | cost_truth |
| "When did we use hot water today?" / "How long was that shower?" | flow_events |
| "What schedule is it on, and how much hot water is it holding back?" | schedule_read |
| "Is everything ok with the system?" | system_health |
| "How many showers could I take?" | showers_available |
| "Is someone in the shower?" | shower_in_progress |
| "Is the hot water running?" | hot_water_running |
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
