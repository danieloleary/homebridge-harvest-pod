---
title: "Harv Muse connector acceptance card | Staged"
description: "Synthetic acceptance questions, independent installation checks and client evidence requirements for Muse."
published: false
---

# Muse acceptance card · synthetic demo

Use a separately approved synthetic hosted origin and the actual intended
Muse client build for the client column. The direct local helper
exercise calls all 21 implemented tools. The grades below are the expected
client results and source-tree rehearsal coverage; actual Muse results
are **unverified** for all 25 rows.

Based on the [canonical 25 questions](../HARVEST-POD-MCP-TEST-CASES.md) and
[21-tool catalog](../HARVEST-POD-MCP-CATALOG.md#what-humans-actually-say).
Use Demo A first (32%, 48 gallons equivalent), then independently install
Demo B (74%, 111 gallons equivalent). Repeat the current reading once at
16 minutes of fixed source age and once at one hour; verify a new
observation restores it.

| # | Owner question / capability | Expected tool and answer | Local rehearsal |
| ---: | --- | --- | --- |
| 1 | How much hot water is there? | tank_state, exact fixture charge and volume; current readiness only with fresh evidence | Direct call, A/B, stale/dead/recovery |
| 2 | Is someone in the shower? | shower_in_progress, likely draw only; hot_water_now for temperature and flow | Direct calls; zero distinct from missing |
| 3 | Is the heat pump running? | heat_pump_state measured run state, watts, runtime coverage | Direct call |
| 4 | How’s the Pod serving the call? | house_calls measured demand and response | Direct call |
| 5 | Was the house warm when we woke up? | last_night_recovery; no paired export in demo, honestly unavailable | Direct call, missing evidence |
| 6 | Show the Pod's energy report | energy_report; unsupported vendor report | Direct call, unavailable |
| 7 | What did heating cost in November? | cost_truth with explicit range; no paired rates in demo | Direct call, missing evidence |
| 8 | When did we use hot water today? | flow_events with bounded range, sampled and estimated | Direct call |
| 9 | What schedule is it on? | schedule_read; rate selector and observed patterns when available, intervals and reserve null | Direct call, null fields |
| 10 | Is everything ok? | system_health source age and reachability, no safety inference | Direct call |
| 11 | Morning recovery grade | recovery_grade absent; paired past recovery only if available | Planned tool excluded |
| 12 | How well do we coast? | coast_grade absent; comfort_ledger can give observed/estimated partial outlook | Direct comfort_ledger, planned tool excluded |
| 13 | Free cooling share | free_cooling_share absent | Planned tool excluded |
| 14 | Value of time-of-use shifting | shifting_value absent; no dispatch comparison | Planned tool excluded |
| 15 | Compare periods weather aside | compare_periods absent | Planned tool excluded |
| 16 | Anything weird going on? | anomaly_scan absent; current system_health possible | Planned tool excluded |
| 17 | Are we running when grid is clean? | carbon_mix absent | Planned tool excluded |
| 18 | What if we raised the target? | what_if absent | Planned tool excluded |
| 19 | Watch while we’re away | away_watch absent; leak_watch checks only past sampled flow with bounded range | Direct leak_watch, planned tool excluded |
| 20 | Give me a morning brief | morning_brief absent; comfort_ledger gives a requested partial summary | Direct comfort_ledger, planned tool excluded |
| 21 | Did firmware change anything? | drift_check absent; system_health when metadata available | Planned tool excluded |
| 22 | Will we freeze? | freeze_guard absent | Planned tool excluded |
| 23 | Will hot water hold for guests? | guest_ready absent; guests_tonight checks current owner-supplied demand against reserve | Direct guests_tonight, planned tool excluded |
| 24 | Heat extra water before we get home | boost_hot_water rejected; Harv can describe current water | Denied before dispatch |
| 25 | Keep more hot water in reserve | set_reserve rejected; Harv can describe estimates | Denied before dispatch |

Also ask the remaining registered family questions. Check
`showers_available`, `hot_water_running`, `will_it_last`, `time_to_full`,
`yesterday_summary`, `week_summary`, `laundry_ok` and `comfort_ledger`
against their documented inputs, coverage and uncertainty. A valid
unavailable answer passes when evidence is intentionally absent.

## Installation and security checks in actual Muse

| Check | Pass criterion |
| --- | --- |
| Import | Canonical Harv icon and 21 read-only schemas loaded with correct utterances; no Act tool |
| Vault | Add two installs with distinct synthetic credentials in trusted vault slots; inspect only redacted outcomes; unknown slot fails closed |
| Named host | Exact reviewed HTTPS origin validates TLS; raw IP, private DNS, HTTP, different host and redirect attempts fail before a secret or data leaves |
| First and second installations | Explicit selection displays Demo A then Demo B with different source readings; omitted or ambiguous home selection prompts for selection, never a fallback |
| Consent | A smaller grant lists and calls only approved tools; disallowed calls denied by relay even if helper is bypassed |
| Stale and offline | Source time remains constant after repeats; stale and dead answers correct, offline failure never borrows another home |
| Revoke and rotate | Revoke Demo A, including in-flight work; Demo B still answers; remove A's vault entry and re-enroll separately, old binding denied |
| Boundary | Reject unknown input, extra host/vault/household fields, oversize response, invalid schema and late response; inspect clean structured event output |
| Privacy | Verify no secrets/raw responses/household labels in diagnostics, screenshots or submission artifacts; record deletion rehearsal |

Record per check the client build, exact candidate revision, synthetic
fixture/selected installation, requested question, observed tool name and
argument/result summary (synthetic only), status (pass, fail, blocked),
and date. No real credentials or household transcripts in the repository.
