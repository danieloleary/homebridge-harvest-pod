---
title: "Harv fault reference"
description: "Match a Homebridge warning, dashboard message or agent answer to the reading that failed and the next check."
---

# Harv fault reference

Start with **Your reading** in Harvest Pod settings. **Test reading**
describes the preview. **Latest bridge reading** describes the running
child when local access is on. Compare the observation time with the
source clock. A successful poll of the same row cannot make it fresh.

Homebridge logs include an event and sometimes a code, message and action.
The same warning can move to debug output for an hour. A new fault or
recovery can change what you see. A service communication fault in Apple
Home can appear as **No Response**. Apple chooses its wording.

## Login and connection

| Message or code | What happened | What to check |
| --- | --- | --- |
| “The Pod now asks for an app password.” `pod_login_required` | A read returned 401 with a login challenge and Harv has no password. A logger can also report this code. | For Direct to Pod, create an app password in the Pod console and paste it into settings. For a logger, update the credentials it uses and wait for a new row. |
| “The Pod refused the login or session.” `pod_login_refused` | Login returned 401 or 403, or a read still returned 401 after one renewal. The logger can report the same fault. | For Direct to Pod, check the Pod username and app password. If set, `HARVEST_POD_APP_PASSWORD` overrides the saved password. The preview says “This check uses a password set outside this page” when it uses that override. Save, restart if prompted and wait for fresh data. |
| “Check the logger’s Pod username and app password. Wait for a new reading.” | A login failure row is at least as recent as the latest measurement. | Check the login in the logger itself. A newer successful row clears the old fault. |
| “Enter a local Pod address without a path or embedded credentials.” | The address failed validation. | Enter the local name or IP under **Pod address**. Remove paths, query strings and credentials. |
| “Select Direct to Pod or enter the full logger database path for Segmented network.” | The source is unknown or the logger path is missing or invalid. | Select **Direct to Pod** or **From a logger file**. Enter an absolute path for the latter. |
| “Harvest Pod settings must be a configuration object.” `setup_required` | The supplied configuration is invalid. | Open the plugin settings and save a valid platform block. |
| “Wait five minutes between Pod checks.” “Wait five minutes before the next Pod check.” “I'm waiting for the next Pod check.” `busy` | A preview or shared read is inside the cooldown and has no reusable fresh sample. | Wait five minutes from the last request. Repeated clicks cannot force a poll. |
| “I can't check when the Pod was last read.” `storage_unavailable` | Harv cannot safely use the shared polling database. It withholds requests. | Check free space, permissions and the health of `homebridge-harvest-pod/spacing.db`. Restore private storage before restarting. |
| “Pod request timed out.” `network_error` | A request, including the reply body, exceeded eight seconds. | Check the Pod and local network. Let the next scheduled retry finish. |
| “Pod request failed” with an optional system code | The connection or response failed. | Check the address, name resolution, network route and Pod availability from Homebridge. |
| “The Pod refused the read. Check access on the Pod network.” “Check the Pod’s network access.” | A read returned 401 or 403 outside the recognized login path. | Verify the local network and firmware. Check the app password if the Pod requires login. |
| “Pod login returned HTTP …” or “Pod login returned no usable session.” | Unexpected login status or missing or malformed session cookies. | Check the address, firmware and login support. Use the Pod console to confirm the account. |

See the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password).
Failed or expired reads double the delay up to one hour. A fresh read
restores the configured interval. A stale reading alone uses the base
interval.

## Readings, clocks and firmware

| Message or code | Cause | Next step |
| --- | --- | --- |
| “No current tank reading. Check the Pod or logger connection in settings.” “No reading.” “I can’t see the tank right now.” `reading_unavailable` | No usable current observation. An empty logger can be reachable. | Check the source, last write and log. Wait for a usable row or Pod sample. |
| “The tank reading is stale. Apple Home readings are unavailable until a fresh observation arrives.” `stale_fault` | The observation is over 30 minutes old. | Check the Pod clock or logger write time. Restore updates. A last reading is historical. |
| **Expired** or “My last reading has expired.” | The sample is at least 60 minutes old. | Restore the source and wait for a new observation. Old values are hidden. |
| “The observation clock is more than 15 seconds ahead.” “Waiting for a new observation after the source clock stepped ahead.” | The source timestamp is too far in the future or the same rejected reading returned. | Check the Homebridge and source clocks. Wait for a different valid observation. |
| “The observation clock moved backward. Waiting for a newer reading.” `source_clock_reset` | A timestamp went backward or has yet to advance past the reset candidate. | Check the source clock and wait for a later sample. |
| “Installer data is missing data.snapshot.TS.” “Observation has no valid source timestamp.” | Missing Pod timestamp or invalid source time. | Check firmware, logger time format and clock. Use a valid Pod millisecond timestamp or an offset-bearing logger timestamp. |
| “The observation has no usable telemetry.” | All supported measurement fields are absent or invalid. | Check the source format and sensor values. A valid zero counts as data. |
| “Firmware changed.” `api_drift` | Two recognized version strings differ. | Compare the installed version with the [firmware watch](FIRMWARE-CHANGE-WATCH.md). A version change alone need not stop readings. |
| “returned HTTP …”, “returned invalid JSON”, “response exceeded the size limit” or “returned no usable metadata” | A Pod endpoint returned an unexpected status, invalid JSON, a body over 512 KiB or unusable details. | Check the named endpoint, address and firmware. A `metadata_failure` can leave the main reading usable. Verify the missing profile, properties or software separately. |
| “A telemetry callback failed.” `poll_callback_failed` | A polling or update callback failed. | Check the child bridge log, then confirm recovery on a later poll. |
| “The telemetry read failed.” “Harvest Pod needs attention.” `read_failed` | An unexpected error or an event without specific wording. | Use the event and source to narrow the check. Keep raw errors private. |
| “Apple Home may show No Response between checks. Try 300 seconds.” “A retry could leave a gap in Apple Home.” | The selected interval or the preview's projected age can reach the freshness limit. | Use 300 seconds. Check the delay between the source sample and the poll. |

## Files and history

| Message or code | Cause | Next step |
| --- | --- | --- |
| “The logger database could not be found.” `logger_unavailable` | The database path or source is missing. | Check the full path in **From a logger file**, mount and read access. |
| “The Homebridge storage directory for logger snapshots could not be found.” | The private copy location disappeared. | Restore Homebridge storage and its write access. Keep your logger path if it is correct. |
| “Homebridge storage is required for local telemetry files.” “Harvest storage needs a private directory inside Homebridge storage.” | Storage is missing, relative or unsuitable. | Check the private Homebridge storage directory and ownership. |
| “The logger database and its sidecars must be regular files.” “The logger database has no pod_status table.” `logger_unreadable` | The path points to an unsuitable file or the database lacks the status table. | Select the logger's SQLite database and check the [required format](UPGRADE.md#check-the-logger-database). |
| “Logger database: …” “Logger database could not be read.” `sqlite_error` | SQLite failed. A short reason may identify a bad file, lock or missing column. | Check permissions, schema, available space and database health. Check which store failed before changing any files. |
| “The logger database changed or disappeared while it was being copied.” | Three attempts failed to get a stable copy. | Check logger rotation, active writes and the mount. Retry after a stable write. |
| “Waiting for a logger snapshot.” “The logger reader is unavailable.” | There is no usable retained copy or the worker stopped. | Wait for a successful poll. Check the source and Homebridge storage if it repeats. |
| “The logger database and its sidecars exceed the 128 MiB snapshot limit.” | The database plus its write-ahead log and journal exceed the copy limit. | Use the logger's own retention process to reduce the source. A shorter query alone cannot shrink it. |
| “Request up to 31 days at a time.” “Shorten the requested history range.” | The range exceeds 31 days or the query exceeds 50,000 rows. | Use a shorter interval. Supply both timestamps with offsets and put the end after the start. |
| “Local Pod history could not be read.” “I can't read my local Pod history.” “Local Pod history is unavailable.” | The history reader failed or a stored sample failed validation. | Check storage and the source history. A current measurement can still work. |
| “That reading is too large for my local history.” `history_write_failed` | A normalized record exceeds 4,096 bytes or saving failed. | Check storage capacity and the source. For an oversized record, report the version and a synthetic example. |
| “Could not clean up the temporary logger copy.” `snapshot_cleanup_failed`, `storage_shutdown_failed` | Scratch cleanup or worker shutdown failed. | Check storage permissions. With all bridges stopped, follow the [privacy guide](PRIVACY.md#remove-access-and-copies) for abandoned copies. |

When settings give a short instruction, use the code to find the
specific cause. “Check that Homebridge can open this file” points to the
logger path or its reader. “Check Homebridge storage, free space and write
access” points to the private storage used for local files. “Check the
logger schema. The database needs a pod_status table” means the table is
missing. “Choose the logger database and check that it and its sidecar
files are regular files” points to the file type. “Check the logger
database schema, file health and read access” covers SQLite errors.
“Check the reading time and Homebridge log” covers malformed, missing or
out-of-date source data.
“Check the connection” on expiry means restore updates. For a stale logger
check the last write. For a stale Pod check its clock. “Check the time on
the Pod” can also mean the Pod has stopped sending new observations.

## Measurements and estimates

| What you see or hear | Meaning and action |
| --- | --- |
| “The stored-heat readings disagree.” | Logger gallons and matching SOC differ by over 0.1 gallon. Check the matching timestamps and source units. Harv withholds charge and gallons. |
| “The reported charge percentage is invalid.” “Reported charge and stored heat disagree at the assumed capacity.” | Check the source percentage, tank volume and multiplier. A difference over one percentage point pauses estimates. |
| “Nominal capacity is unavailable. I need it to report capped stored heat and charge.” | For positive stored heat, check the Pod's tank properties. Zero gallons can still be known without capacity. |
| “Reported stored heat exceeds nominal capacity. Showing the capacity limit.” | Harv caps the displayed gallons. Check the tank size and source. Values over twice the capacity are rejected. |
| “The reading did not include the tank-top temperature.” “The tank-top and pipe probe readings differ substantially.” | Check T4 and the individual pipe probes. A difference of at least 30 °F triggers the spread notice. T1 and T10 cannot substitute for tank top or verified delivery. |
| “A nearly full charge conflicts with cool probe readings.” “Hot-water estimates are paused until the readings agree.” | At 95% or more, T4 below 110 °F or a pipe below 100 °F can conflict with charge. Check the probes and capacity. Wait for agreement before using the estimate. |
| “Tank at or below 140 °F.” “Mixed water above 120 °F.” | A fresh temperature crossed a storage or delivery threshold. Check storage with a qualified technician. Check the mixing valve and delivery temperature before use. These readings cannot certify safety. |
| “I can't measure the temperature at your tap.” “I don't have a flow reading.” | Verify delivery separately. If flow is also missing, check the domestic flow sensor first. Zero flow is a valid reading. |
| “I can't tell if the heat pump is running.” “I don't have a current power reading.” | Check source age and pump watts. A missing measurement is unknown. Fresh power of 100 W or less reads idle. |
| “I need a valid reserve” or “I need valid gallon estimates” | Check **Water to leave in reserve**, **Water per shower** and **Water per shared bath**. See [settings limits](UPGRADE.md#check-the-current-configuration). |
| “I need another reading while the water is flowing” | One sample cannot establish duration or volume. Wait for another qualifying sample. Flow cannot identify a person. |
| “I don't have enough readings” or “I can't estimate refill time.” | Check fresh charge, pump state and recent charging runs. A gap can leave the rate or activity unknown. |
| “I need 3 evenings of flow readings to forecast tonight.” or an insufficient evening history reason | Collect at least three qualifying evenings from 3 pm to midnight Pacific. Check flow gaps and coverage. |
| “The lower rate period is already open” or “My outlook only reaches the next assumed low-rate window.” | There is no wait to estimate or the requested date is outside the forecast. Check the actual tariff, charge, pump and flow. A lower rate cannot guarantee a refill. |

Apple Home faults only the affected measurements when other readings
remain usable. Check T4 for Tank Temp, verified delivery for Hot Water
Temp, domestic flow for Water Flow, demand for Heat Call and watts for
Heat Pump. Check charge agreement for Thermal Battery. For
`homekit_update_failed`, check the named accessory and child bridge.
See [safety and missing readings](SAFETY-AND-FAILURE-MODES.md).

## Missing evidence in a reading

- **No tank reading yet. Check the source and try again.** The sample
  has no charge, gallons or tank top. **Tank charge unavailable** can
  appear with a valid T4 alone. Check stored heat and nominal capacity.
- **Observation time unavailable** or **age unavailable** means the
  display cannot establish age. Check the source time and device clock.
  **Offline** means Glance has lost its connection. Reconnect to
  refresh the reading. “My last reading is stale. I need a fresh one
  for estimates.” means the last charge is historical. “Temperatures
  unavailable” and “Charge unavailable” point to missing, expired or
  invalid fields. Check T4, verified delivery and stored heat.
- “I can't read the hot water temperature or flow right now.” Check
  domestic flow and delivery evidence separately. “I can't see what
  the thermostat's asking for right now” points to missing demand.
  Check the thermostat readout. If Harv cannot tell whether heat is
  reaching the house, check circulation.
- “I need covered morning power readings to estimate the warmth bought.”
  Check pump watts from midnight Pacific onward. “I need a fresh reading
  to show the learned schedule” means wait for a new source sample.
  “I can't read a vacation hold or tell whether the house is occupied”
  means check those facts separately.
- “I need a tank reading at or after 3 pm Pacific” means the evening
  forecast lacks a suitable starting observation. “I need flow readings
  for the remaining time before midnight” means check the corresponding
  hours of at least three covered evenings.
- “I can't estimate refill time without a current heat pump power
  reading” means check watts. “I need more recent charging history to
  measure my refill rate” means wait for qualifying runs. Harv also
  withholds implausible rates and estimates longer than seven days.
- “I don't have any flow readings for that stretch” means check the
  period and logger. “I don't have any bounded intervals” means there
  are too few usable endpoints. “I missed part of it” means check the
  gaps before using a draw total.
- “I can't read the configured rate plan, schedule or reserve.”
  Check the vendor app. A direct rate read may still be pending.
  “I couldn't read schedule or recharge history” means check
  `schedule_read` and local history. A missing start does not mean
  the tank never charged.

## Settings, keys and pairing

| Message | Cause and action |
| --- | --- |
| “Settings changed. Check a reading again.” “Check the settings above before saving.” | The preview is old or the form needs input. Correct the highlighted field, check again and save. |
| “Enter a value from 1 to 2,000 gallons.” | Use that range for a shower or shared bath. Clear the field for its default. |
| “Homebridge couldn’t accept this change. Reopen settings.” “Couldn’t check saved settings.” “Couldn’t load settings.” “Couldn’t check a reading.” | The editor, saved configuration check or preview request failed. Reopen settings, check Homebridge and retry. |
| “Choose Save in Homebridge.” | The draft differs from disk. Save once. For a logger password, wait for a new row. |
| “Couldn’t check pairing. Try again.” “No pairing code available here.” | The settings request failed or pairing data is incomplete. Check the existing child bridge and retry **Check pairing again**. |
| “In Homebridge, enable Child Bridge for Harvest Pod.” | The child identity is missing or invalid. Check **Child Bridge Config**. Preserve any existing pairing. |
| “Local access is off.” | The listener is disabled. Enable **Allow local access** only for the dashboard, agents or household clients. Apple Home works independently. |
| “Enable Harv with a valid Homebridge network address, app port and owner access key.” | Invalid listener settings. Check the numeric IPv4 address, port and key format. |
| “The local MCP and app listener could not start.” | A bind failed. Check the local interface and whether another service has the port. |
| “Couldn’t check Harv.” “Harv didn’t respond.” “Bridge reading unavailable.” “Check the child bridge in Homebridge.” | The saved settings check failed or the child listener did not return a usable response. Check saved access, address, key and running child. Restart after saving. |
| “Harv lost the connection.” “I can’t connect right now.” | The page could not complete a read. Check the network and local access. A saved Glance can show a stale copy. |
| “Check your owner key.” “That household key no longer opens Harv.” | HTTP 401. Verify the key type. Replace a revoked household key. |
| “Check the saved address against the Harv link in Homebridge.” | HTTP 403. Check the saved address first. Open the link from Homebridge so the host and origin match the listener. |
| “Enter a household key from Homebridge settings.” | Glance needs a household key. Generate one for that device. |
| “The household key store could not open.” “Household keys are unavailable.” “Could not update household keys.” | Check `harvest-pod/access.sqlite`, storage access and file integrity. A store that fails to open disables household access. Owner access can still work. |
| “Enter a key name of 1 to 48 characters.” “Choose a household key to revoke.” “Revoke a household key before adding another (limit 32).” | Use a nonblank label without control characters, select a listed key or revoke an unused key. |
| “Too many attempts. Try again in a minute.” | Glance hit a request limit. Wait for the window to reset. |
| “Offline installation is unavailable in this browser.” | Check the browser's installation support and secure context. Plain LAN HTTP can still display Glance and remember a reading locally. |

## Agent and HTTP errors

Use the [tool reference](MCP-TOOLS.md) for units and missing fields.
For unavailable answers, read every `caveats` entry. An answer can have
several separate causes.

| Code or message | Action |
| --- | --- |
| `invalid_arguments`, “Use the input fields listed in the tool definition.” or “Invalid …” | Harv names the invalid field when it recognizes it. For example, “For temperatureUnit, I need F for Fahrenheit or C for Celsius.” For extra fields or a malformed request, check the tool definition. Use a single date or horizon. |
| `invalid_range`, “Use ISO timestamps with offsets and put the end after the start.” | Supply both bounds with seconds and zone offsets. |
| `unknown_tool` | Choose a registered tool. Proposed questions have no callable implementation. |
| `period_required`, “What period should I check …?” | Supply a range for costs, flow or unexpected use. |
| `input_needed`, “How many showers should I plan for?” or “How many gallons of hot water should I plan for that wash?” | Give the number of showers in `showers` or the hot water estimate in `hotGallons`. Harv asks for this first, even when the reading or reserve is unavailable. |
| `evidence_unavailable`, “Use an owner-local analysis export up to 8 MiB.” “The paired analysis export changed during the read.” “The paired analysis export could not be read as JSON.” | Check the configured path, read permissions and stable UTF-8 JSON file. |
| `overlapping_intervals`, `invalid_evidence_amount` | Remove duplicate or overlapping meter periods. Check kWh, price, precision and the 30 kW average power limit. |
| `no_paired_morning`, `no_priced_heating_intervals` | Pair room temperatures with targets, or supply fully contained heating intervals and rates. |
| `vendor_report_contract_uncaptured` | Use the vendor app. Harv has no vendor report reader. |
| `logger_history_required`, `logger_history_unavailable`, `history_unavailable`, `insufficient_samples` | Check the source history and period. Collect more samples. A gap can hide flow or runtime. |
| `schedule_intervals_uncaptured`, `reserve_read_contract_uncaptured`, `rate_plan_unavailable` | Check programmed settings in the vendor app and the rate with your utility. An assumed reserve or learned pattern is separate. |
| `recharge_start_unknown`, `no_observed_recharge`, `pattern_unavailable`, `insufficient_complete_days` | Check for an idle sample before charging and a sustained run in the last 72 hours. Collect at least three complete Pacific days for recurring patterns. |
| `firmware_unavailable`, `unknown_firmware`, `software_unavailable`, `reboot_pending`, `logger_only` | Check the Pod profile, software and update status directly. Logger access proves only the file was readable. |
| `stage_unavailable`, `occupancy_unavailable`, `vacation_hold_unavailable`, `flow_cannot_identify_people` | Check the equipment display, app or household directly. These facts cannot be inferred from activity. |
| `flow_unavailable`, `single_flow_sample`, `delivery_probe_unverified`, `tank_probe_unavailable`, `supply_probe_unavailable`, `pipe_probe_unavailable` | Check flow, wait for a second sample, or check the delivery, T4, T1 or T10 probe respectively. |
| `thermostat_unavailable`, `delivery_state_unavailable`, `pump_power_unavailable`, `cooling_power_unavailable` | Check demand, circulation, pump watts or cooling power respectively. |
| `missing_readings`, `budget_unavailable`, `reserve_unavailable`, `assumed_reserve`, `tank_gallons_unavailable`, `capacity_unavailable` | Check the required readings, planned use, reserve, stored heat and capacity. A default reserve is an assumption. |
| `thermal_notice`, `reading_disagreement`, `storage_at_or_below_floor`, `delivery_above_ceiling` | Compare the source readings and use the temperature checks above. |
| `partial_history`, `insufficient_evening_history`, `insufficient_charging_history`, `charging_unknown`, `schedule_unavailable` | Check gaps, evening coverage, charging runs, current pump state and programmed settings. |
| `assumed_rate_and_usage`, `cheap_window_open`, `forecast_horizon` | Check the actual tariff and use a fresh reading within the forecast window. |
| `source_unreachable`, `charge_unverified`, `pump_unverified`, `flow_unverified`, `forecast_disagreement` | Read the corresponding self-test check. Verify source access, freshness, capacity, power, flow and forecast coverage. |

For a rejected tool call, check the indicated argument first. A plan
needs a valid amount, a guest question needs a whole shower count and
a dated question needs a valid calendar date. A range needs both bounds.
“I couldn't read the file with the readings for that question” points to
the paired export. “I couldn't read the logger's saved readings” points
to SQLite. “I couldn't read the data I need for that question” is the
generic fallback. Use the code and message for the next check.

For HTTP clients, **401** “Owner access key required” or “Tank access
key required” means the key is missing, invalid or outside the route's
scope. **403** “Local address required” means the host or origin failed.
**429** “Too many requests. Try again shortly” includes `Retry-After`.
**404** “Unknown operation” means check the path and method. **500**
“Dashboard asset unavailable” or “Request could not be completed” means
check the installation or child log. **503** can mean four MCP requests
are already active. Retry after one finishes.

For **Invalid request**, **Invalid JSON**, **Invalid parameters**,
**Method not found**, **Unknown prompt** or **Unknown resource**, use the
current client list and check the request. Use POST with uncompressed JSON
for MCP. **POST required**, **Expected uncompressed JSON**, **Unsupported
protocol version** and **Request too large** point to the method, encoding,
protocol or 64 KiB limit. For **Unknown question** or **Expected one
question**, use a supported sentence question and only supply a Pacific
date for `will_it_last`.

The synthetic pilot's “The remote pilot request was denied” belongs to
the test harness. Check the test grant and connector. Household enrollment
is closed.

## Source notes

The [bridge log](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/index.mjs),
[settings and dashboard](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/dashboard.js),
[Glance](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/pwa/glance.js),
[Pod reads](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/native.mjs),
[logger reads](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/logger-db.mjs)
and [MCP caveats](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/envelope.mjs)
supply the messages. For help, use the [support guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/community/SUPPORT.md)
with synthetic examples.
