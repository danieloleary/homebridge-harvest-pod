---
title: "Harv on all 15 MCP tools · 1.1.1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harv on all 15 MCP tools · 1.1.1”."
---

# Harv on all 15 MCP tools · 1.1.1

**Candidate ready for owner review.** Pushed implementation commit
`7d9da7244fbe32c88e013bdc1d750aae4f5a109f` to `origin/voice-111` and
verified the remote hash. Base `origin/main` was `56b2779`. This report
follows in a documentation commit. All readings below are synthetic.

## Nine tools lacked a top-level sentence

The native heat-call fixture supplies the temperature, pump, thermostat,
rate plan and connection readings below. The nested shower reply in
`hot_water_now` remains available separately.

| Tool | Fixture state | Harv's new sentence |
| --- | --- | --- |
| `hot_water_now` | Fresh, 120.1 °F, zero flow | I'm seeing hot water at 120.1 degrees Fahrenheit and a flow of 0 gpm. |
| `heat_pump_state` | Fresh, running, 879 W | Yes, the heat pump's running and drawing 879 watts. |
| `house_calls` | Heat requested, tank delivering heat | The thermostat's asking for heat, and I'm sending heat to the house. |
| `last_night_recovery` | One paired morning reading, 67 °F actual and 69 °F target | That morning, I saw 67 degrees Fahrenheit in the room with the thermostat set to 69 degrees Fahrenheit. |
| `energy_report` | Valid range, vendor report unavailable | I can't get the energy report from the Pod yet. |
| `cost_truth` | 2 kWh at 0.4 USD per kWh, half of one hour covered | I counted 0.8 USD in heating costs, but my readings cover only 30 of 60 minutes. |
| `flow_events` | Two observed draws, final draw partial | I saw 2 hot water draws, but I missed part of one. |
| `schedule_read` | Example TOU selected, intervals and reserve unavailable | I can see the Example TOU rate plan, but I can't read the schedule or reserve yet. |
| `system_health` | Native Pod reachable, fresh observation | I can reach the Pod, and my latest reading is fresh. |

The existing replies for `tank_state`, `showers_available`, `shower_in_progress`,
`hot_water_running`, `will_it_last` and `time_to_full` were consistent with
their fixture data and stayed unchanged. Structured readings and reason codes
remain intact.

## Edge cases

| Tool and fixture | Harv's reply |
| --- | --- |
| `heat_pump_state` at 0 W | No, the heat pump isn't running, and I'm seeing 0 watts. |
| `heat_pump_state` with no current wattage, 60 seconds covered and running | I can't tell if the heat pump is running now, but it ran for 60 of the 60 seconds I observed. |
| `heat_pump_state` after 16 minutes | My last heat pump reading is 16 minutes old, so it's stale. |
| `hot_water_now` before the first reading | I can't read the hot water temperature or flow right now. |
| `house_calls` before the first reading | I can't see what the thermostat's asking for right now. |
| `last_night_recovery` with no paired morning | I don't have a morning reading that pairs the room temperature with its target. |
| `cost_truth` without priced intervals | I don't have heating readings paired with rates for that stretch. |
| `flow_events` without logger history | I need the logger's history to see when you used hot water. |
| `flow_events` with no samples | I don't have any flow readings for that stretch. |
| `flow_events` with sampled zero flow | I didn't see any hot water draws in those readings. |
| `schedule_read` without settings | I can't read the rate plan, schedule or reserve yet. |
| `system_health` before the first native check | I haven't checked the Pod yet. |
| Unknown tool via MCP | I don't know how to answer that one yet. |
| Missing required range via MCP | I couldn't get that answer for you. |

## Verification

Cloud Linux, Node 24.22.3. No live installation was used.

| Gate | Result |
| --- | --- |
| Full suite with coverage | 41 passed, 0 failed. Lines 89.61% against 86% and branches 89.21% against 83%. |
| Catalog fixtures | Existing drift and utterance check passed. Its new sibling checked 15 tools before refresh, fresh and stale, for 45 nonblank top-level replies. |
| Logger canary | 9 passed, 0 failed on a synthetic SQLite fixture opened read-only. |
| Packaging | Built 1.1.1 and installed it in a disposable prefix. The lockfile workspace version was aligned from 1.0.1. |
| Gitleaks 8.30.1 | Zero leaks in Git history, the sample log and the package archive. |
| Privacy | Zero findings in the candidate tree, log and archive for address patterns, hardware identifiers, pairing and credential literals, home paths, private data files and PNG metadata. |
| Retired strings | Zero matches across all four checks, including a case-insensitive tracked-tree scan. Two historical references in PIERRE-REPORT.md were reworded. |
