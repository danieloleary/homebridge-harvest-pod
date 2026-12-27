---
title: "Harvest Pod local API census | Harv"
description: "Review the dated Harvest Pod API evidence, observed routes and response shapes used to develop the read-only integration."
---

# Harvest Pod local API census

The base census covers app build 2.5.22 and evidence reviewed December 14, 2026. See [firmware 2.5.24 authentication](#firmware-2524-authentication) for the December 26 production check.
The census uses logger protocol evidence and published user and field service manuals. Pod hardware, configuration, and firmware can change which reads are available.

## Evidence and counting

- **verified** means a prior logger or HTTP receipt shows the operation, or
  the captured app names it. Each row says whether the transport response or
  just the reference was seen.
- **documented** means the vendor describes the capability. The manuals
  reviewed describe user-facing behavior but give no additional literal API
  endpoints.
- **reported** means an owner or independent field report describes the
  behavior. These sources did not supply a reproducible route.
- **guessed** means the evidence is insufficient to support a route or method.
  Keep these out of runtime code and the OpenAPI operations.

The census contains 41 verified route references and 1 guessed route.
Six verified entries have successful responses in prior evidence. The
other verified entries are app references. The manuals and owner reports
add capability evidence and zero literal routes. The count includes exact
paths with an unknown method and the one evidenced charging-evaluator
target. It excludes nine shared route templates, two rejected aliases,
static assets, and capabilities with no known path.

| Source | Evidence |
| --- | --- |
| S1 | Logger source, read-only SQLite replay, and the direct reader. They establish the sampled fields and units. |
| S2 | HTTP evidence for the landing page, Data page, installer data, system profile, and software status. The HTML identifies the app build as 2.5.22. |
| S3 | Captured 2.5.22 app modules `lib-api.js`, `lib-configuration.js`, `lib-data.js`, `lib-helpers.js`, `lib-tabs.js`, `lib-ui.js`, plus selected Data-module lines and the captured HTML. These provide static call and response-use evidence. |
| S4 | Historical logger evidence names the `/user/status` and `/user/data` browser routes. |

## Firmware 2.5.24 authentication

The December 24, 2026 owner report recorded a local HTTP 401 challenge with
`X-Harvest-Login: required`. On December 26, 2026, we verified app password
access on a production Pod running firmware 2.5.24. The owner created an app
password at the console prompt. A form POST to `/login` with the username
and app password returned a session that Harv reused across polls.
The table records session access. Anonymous access remains unknown.
The earlier evidence grades apply to their original builds.

| Local GET | Authentication on 2.5.24 |
| --- | --- |
| `/api/installer-data` | **Verified** December 26, 2026. The production Pod returned data with the session. Harv decoded tank state, including the tank-top temperature. |
| `/api/properties` | **Verified** December 26, 2026. The production Pod returned properties with the session. |
| `/get-system-profile` | Unknown until tested |
| `/get-software-status` | Unknown until tested |
| `/charging-evaluator?api_path=/api/v1/settings/tou-rate` | Unknown until tested |
| `/system-timezone` | Unknown until tested |

The session's full scope, lifetime and revocation need separate evidence.
See the [firmware watch](FIRMWARE-CHANGE-WATCH.md#firmware-2524).

## Data and diagnostics

| Operation | Tier | Evidence and read contract |
| --- | --- | --- |
| `GET /api/installer-data` | verified | S1, S2, S3. JSON `data.snapshot` has Pod clock `TS` (Unix milliseconds), temperatures, flow inputs, power, tank state, and mode. `data.thermostat_call_mapping` maps call codes. The browser also reads `data.actual_data` and `data.base`. |
| `GET /api/properties` | verified | S1, S3. The logger needs successful reads here to produce direct samples. JSON `data` supplies system type, configured tank volumes, and the charge multiplier. The app reads configuration and installed-sensor lists. Take a field allowlist before returning data to clients. |
| `GET /get-system-profile` | verified | S2, S3. The 200 body has top-level `version`, `system`, `hardware`, and `errors`. The UI reads `version`. Use only a confirmed software version for accessory information. A whole profile can contain installation details. |
| `GET /get-software-status` | verified | S2, S3. JSON `data` contains software component status, update activity, and `reboot_pending`. The software status is distinct from the version. The response also contains a device identifier to omit from output. |
| `GET /system-timezone` | verified | S3, app call. The Data page uses the system time zone for report date conversion. Response shape requires a receipt. |
| `GET /charging-evaluator?api_path=/api/v1/settings/tou-rate` | verified | S3, app call. The Data page reads the returned `value` and displays a rate name. This establishes a rate selector, with the interval schedule and tariff details still unconfirmed. The query's inner path is part of the known request. |
| `unknown /htphysics/control-state` | verified | S3, app reference. The UI caches a control-state response locally. The module does not establish its method or which fields, if any, represent reserve. |
| `GET /htapi/sync-status` | verified | S3, app call. Customer sync status. Outside v1 telemetry. |
| `unknown /api/snapshots` | guessed | S3, an error log comment references the path. The current call uses `/api/installer-data`. Leave the old name out of clients. |

Native Pod reads only what the Pod makes available on the local network.
If the snapshot is blocked, use a read-only logger database where available.
Keep the Pod off the public internet.
[Harvest Classic Home App manual](https://docs.harvest-thermal.com/classic/user/user-manual/the-harvest-home-app/)

## Browser navigation

| Operation | Tier | Evidence |
| --- | --- | --- |
| `GET /` | verified | S2, 200 HTML with owner and installer entry points. |
| `GET /user/data` | verified | S2, 200 HTML. The Energy Usage Reports form offers Last Month and date selection, with a generated report image in the result view. Report delivery and any machine-readable response still need a capture. |
| `GET /user/pod-status` | verified | S3, the shared tab navigator builds this owner status path. The census did not exercise it. |
| `GET /user/internet` | verified | S2, owner entry link on landing page. |
| `GET /installer/internet` | verified | S2, installer entry link on landing page. |
| `GET /user/settings` | verified | S3, owner settings tab. |
| `GET /user/control` | verified | S3, owner control tab. Inventory only. |
| `GET /user/docs` | verified | S3, shared navigation. |
| `GET /user/hot-water-reserve` | verified | S3, common tab path generated in user mode. The observed Data page points owners to Settings for reserve. Availability of a separate page is unconfirmed. |

The shared navigation code also constructs paths under `/user` and
`/installer` from these tab slugs. The visible entry points depend on
mode, commissioning state, and running services. Treat this as code
inventory, with no assumed method response or reachability for the
combinations.

| Shared navigation template | Tier | Evidence |
| --- | --- | --- |
| `/{mode}/customer-profile` | verified | S3, customer profile tab. |
| `/{mode}/setup` | verified | S3, commissioning tab. |
| `/{mode}/hardware` | verified | S3, hardware tab. |
| `/{mode}/system-checks` | verified | S3, diagnostics tab. |
| `/{mode}/air-handler` | verified | S3, air-handler tab. |
| `/{mode}/radiant` | verified | S3, radiant tab. |
| `/{mode}/harvesting` | verified | S3, harvesting tab. |
| `/{mode}/debug` | verified | S3, debug tab. |
| `/{mode}/charge-now` | verified | S3, charge-now tab. |

### Rejected aliases

| Operation | Tier | Evidence |
| --- | --- | --- |
| `GET /user/status` | verified | S2 returned 404. S4 used this older alias. Use the observed app naming when describing status. |
| `GET /user` | verified | S2 returned 404. The captured landing page links to `/user/internet`. |

## Write and service-management surface

These app references are outside v1. Method alone is insufficient to decide
whether a route is read-only. The app's service restart uses a GET. The
inventory omits bodies and operational parameters.

| Operation | Tier | Evidence |
| --- | --- | --- |
| `GET /restart-harvester` | verified | S3, service restart. |
| `POST /api/set-mode` | verified | S3, mode selection. |
| `PATCH /api/system-type` | verified | S3, equipment configuration. |
| `POST /api/restore-previous-mode` | verified | S3, mode reversion. |
| `POST /api/set-heat-pump` | verified | S3, heat pump control. |
| `POST /api/config_booster` | verified | S3, booster configuration. |
| `POST /api/reset-mode-timer` | verified | S3, mode timer reset. |
| `POST /api/properties` | verified | S3, settings write. |
| `POST /api/control/D2` | verified | S3, service control. |
| `POST /api/control/D3` | verified | S3, service control. |
| `POST /api/control/D4` | verified | S3, service control. |
| `POST /api/config_ahu` | verified | S3, air handler configuration. |
| `POST /api/config_t7` | verified | S3, climate sensor configuration. |
| `POST /api/properties/t7` | verified | S3, climate sensor configuration. |
| `POST /api/set-commissioning` | verified | S3, commissioning state. |
| `POST /customer-profile-data` | verified | S3, private profile write. |
| `POST /htapi/sync-customer` | verified | S3, private profile sync. |
| `POST /htapi/check-and-sync` | verified | S3, sync action. |
| `POST /log-ui-action` | verified | S3, app diagnostic write. |
| `POST /log-ui-banner` | verified | S3, app diagnostic write. |
| `POST /log-ui-message` | verified | S3, app diagnostic write. |
| `unknown /connect-to-wifi` | verified | S3, route name in write logging rules. |
| `unknown /prepare-network` | verified | S3, route name in write logging rules. |

## Plugin reading contract

The source observation clock determines age. Native uses the snapshot's
`TS` in Unix milliseconds. Segmented network uses the logger row's
`timestamp`. The plugin emits timestamps in UTC. A timestamp more than
15 seconds ahead of the reader is unusable. Within that tolerance future
age displays as zero. At least one supported measurement must also pass
validation. Missing, nonnumeric, or out-of-range values are unavailable
field by field. Valid zeroes remain measurements.

| Source age | Structured status | Current reading and presentation |
| --- | --- | --- |
| Up to 30 minutes, including 5 and exactly 30 minutes | `fresh` | Valid fields drive accessories and current answers. Derived answers still require their own evidence. |
| Over 30 minutes and under 60 minutes | `stale` | The dashboard and tank summary label the last measurements as stale. Current judgments and HomeKit reads fault or report unavailable. |
| 60 minutes or more | `dead` | Current values are withdrawn and the dashboard shows Expired. Source, last observation time and age remain available. |
| No usable observation from the latest read | `unavailable` | Current values are withdrawn. The last accepted timestamp and its age are retained when available. |

A duplicate or a correction at the same timestamp preserves observation
age. HomeKit publishes a fault at the first millisecond past the inclusive
30-minute window, even when the next poll is scheduled much later.
Scheduled Native telemetry cycles stay at least five minutes apart and
back off on unusable results. Segmented network polls read local SQLite.

**Sensor agreement.** The logger can supply equivalent gallons in the
status row and raw Pod `SOC` in the protocol row at the exact same
timestamp. Both are 110 °F equivalent gallons. The
`tankGallonsAgreement` field reports `agree` within 0.1 gallon,
`disagree` above that tolerance, `single` with one valid value, and
`missing` with neither. With agreement the raw Pod SOC takes precedence. With disagreement both equivalent gallons and percent are withheld, and independent measurements remain eligible. The nominal capacity is floored to a tenth of a gallon (218.9 for the default logger tank). Equivalent gallons equal valid SOC capped at that capacity, and charge is the ratio of the same gallons to capacity. The published percent rounds to one decimal, while thresholds use the unrounded ratio. A valid reported percentage differs by more than one percentage point from that ratio when the capacity assumption or readings disagree. Harv shows a notice and pauses estimates. A reported percentage alone supplies neither gallons nor calculated charge. When Native properties are missing, preserve positive source SOC as diagnostic evidence and withhold the capped gallons and percentage until capacity returns. Valid zero SOC remains zero.

Tank supply (`T1`), cold inlet (`T2`), hydronic return (`T3`) and the optional `T10` pipe probe measure different plumbing points. The December 21 replay identifies `T4` as the tank-top channel. Harv 2.2.1 uses a valid T4 for Tank Temp. It retains T1 and T10 as pipe evidence, and withholds Hot Water Temp until there is a verified delivery measurement. Confirm the T4 mapping for other hardware and firmware families before live use. Native flow uses the existing mixing estimate when the pipe temperatures support it, including the 125 °F fallback for flow math. The fallback never supplies an owner-facing temperature. Near-full charge (at least 95%) alongside a pipe reading below 100 °F or tank top below 110 °F pauses use/refill estimates. A difference of at least 30 °F between tank top and a pipe probe gets a notice because the locations may legitimately differ.

**Optional metadata.** The native poll reads properties, profile, and
software serially after the snapshot. Each route has its own eight-second
deadline for headers and body. The sample still advances on a metadata
timeout, HTTP error, or invalid payload. Fields requiring that route's
data become unavailable. In local state and `system_health`, each
`metadata` entry contains `checkedAt` (last completed attempt),
`observedAt` (last successful receipt), and `failure` (code and message,
or null). An entry is null until its first attempt. A failed primary read
leaves the metadata timestamps at their last attempt. Metadata receipt
never renews the source observation age.

**Clock recovery.** A backward source timestamp faults the current reading
and reports `source_clock_reset`. A repeat of the rolled-back timestamp
stays faulted. The next distinct, advancing, valid timestamp can restore
fresh readings below the former head. An excessively future observation
faults with `api_drift`. A different valid observation clears that fault,
even if the rejected reading remains in the database. The reader rebuilds
trend and active draw from accepted observations and keeps automatic
logger history estimates outside the overlapping timestamp range.
Explicit history requests remain timestamp-based. For ordinary append
logs the last inserted row is the current candidate. A logger table
without SQLite rowids uses timestamp order and can recover when the
offending head is replaced or removed, or a valid observation overtakes it.

## Signal and feature behavior

- **Tank charge.** The current logger uses `SOC` as equivalent hot-water
  gallons and divides by configured capacity times the SOC multiplier for
  percent. The captured sidebar labels the gallons as 110 °F equivalent.
  Present reserve separately. Water temperature and a reserve setting are
  separate measurements. (S1, S3.)
- **Temperatures.** S1 retains `OUTDOOR_TEMP` and `T1`, `T2`, `T3`,
  `T6`, and `T10` in Fahrenheit. Phase 1 observed `T1` at the tank supply at the Pod and `T10` at the domestic-water pipe. Neither verifies delivery or tank-top temperature. Standing pipe water can
  cool at rest. T-DHW is hardware-dependent and a sensor can be absent.
  [PD2A field service manual](https://docs.harvest-thermal.com/assets/HT%20Service%20Manual%20-%20PD2A.pdf#page=41),
  [PD2B field service manual](https://docs.harvest-thermal.com/assets/HT%20Service%20Manual%20-%20PD2B.pdf#page=46),
  [PD2B-i field service manual](https://docs.harvest-thermal.com/assets/HT%20Service%20Manual%20-%20PD2B-i.pdf#page=35),
  [Harvest FAQ on T-DHW availability](https://docs.harvest-thermal.com/support/faqs/)
- **Flows and power.** S1 uses `DF1`, `T1`, `T2`, and `T10` for an
  estimate of mixed hot-water flow. It uses `DF2` for hydronic circulation.
  Keep the heat-pump loop unreported when its meter is absent. `P1` is
  SANCO2 power in W on the measured system. The Open logger treats `P2`
  and `P6` as VA. The heat-output field is a rate in BTU/h. Keep apparent
  power, real power, and report energy separate. (S1, S3.)
- **Read timing.** Use the device's UTC snapshot time. S1 accepts a snapshot
  up to three minutes old and 15 seconds ahead. Phase 1 marks HomeKit
  readings unavailable after 30 minutes of source age. S3 anticipates roughly 64 seconds
  between sensor snapshots and a further publication delay. A freshly fetched
  duplicate does not reset observation time. (S1, S3.)
- **Optimization schedule and reserve.** Both features are **documented**
  via Settings. The TOU rate-selector GET is app-backed. The interval
  schedule, reserve read route, units, and Auto/Manual response must be
  captured before advertising those reads. [Harvest settings FAQ](https://docs.harvest-thermal.com/support/faqs/),
  [Harvest Open Home App manual](https://docs.harvest-thermal.com/open/user/user-manual/the-harvest-home-app/)
- **Energy usage.** Classic and Open document electricity, delivered heat,
  efficiency, and time shifting under Data. The documented A/C contribution
  includes estimates. S2's form and S3's timezone and rate reads establish
  the report UI. The report operation and response type still need a receipt.
  Instantaneous VA or sparse logger samples are insufficient to reproduce the
  vendor report. [Classic report guide](https://docs.harvest-thermal.com/classic/user/user-manual/understanding-energy-usage-reports/),
  [Open report guide](https://docs.harvest-thermal.com/open/user/user-manual/understanding-energy-usage-reports/)
- **Product/firmware scope.** Classic remains a supported offering for
  heating and hot water. Open can pair with third-party ducted equipment
  for cooling or supplemental heating. Radiant serves hydronic heating.
  Harvest publishes separate legacy and current equipment documentation,
  including equipment options such as Reclaim and SANCO2. Keep variant
  detection capability-based. The Open manual describes cloud-delivered
  software updates. The FAQ says some Pod Wi-Fi controls appear after an
  update. S2 shows 2.5.22 locally. A public 2.5.22 release note or version
  support matrix was unavailable in the reviewed sources.
  [Harvest support and variants](https://www.harvest-thermal.com/support),
  [Open upgrade announcement](https://www.harvest-thermal.com/news/the-smartest-heating-on-earth-now-plays-well-with-others-2),
  [Harvest docs portal](https://docs.harvest-thermal.com/),
  [Open user manual](https://docs.harvest-thermal.com/open/user/user-manual/welcome/),
  [Harvest FAQ](https://docs.harvest-thermal.com/support/faqs/)

## Owner reports

- **reported**. A 2024 owner describes in-person Pod firmware updates on an
  earlier installation and a heating-only setup with night cooling. The
  comment gives no firmware version or API path. This is historical context
  for hardware and update differences. [Harvest owners discussion](https://www.reddit.com/r/heatpumps/comments/1gp29cj/harvest_thermal_customers/)
- **reported**. The independent pilot evaluation quotes one early
  participant asking for system statistics in an app. That observation
  predates the current locally hosted app documentation.
  [Independent Harvest pilot evaluation, printed page 66](https://library.peninsulacleanenergy.com/m/18f5ffa02aa0f10b/original/Harvest-Thermal-Pilot-Independent-Verification-Report.pdf#page=73)
- **reported**. An early owner describes a vendor-supplied household
  energy report. Its delivery does not establish a local report API.
  [Owner discussion archive](https://groups.io/g/GGEVA/topics?after=1678411227701150394&page=49)

## Capture compatibility evidence in an approved session

1. Record the hardware family, system variant, firmware version, and which
   user-mode screens are available. Keep host, serial, account, home network,
   and household observations private.
2. Check which reads are available on the trusted subnet. Record denied
   access without trying to bypass it.
3. Observe the app's existing requests during ordinary viewing of **Pod
   Status**, **Settings**, and **Data**. In Settings, read the selected rate
   and reserve without clicking Save. Identify which read, if any, supplies
   schedule intervals and reserve mode and units. For a report, establish
   the operation and side effects from the app before requesting data.
4. Record method, path, query parameter names, status, media type, response
   key names and units, and the source screen. Create synthetic fixtures
   for the response shapes. Keep house values, downloaded reports, raw
   network exports, IP addresses, cookies, and identifiers off the repo.
5. Check the same automatic reads on an authorized Classic and current
   system when available. Capture the difference between an unsupported
   field, a genuine zero, and an unavailable reading. Keep unverified
   behavior out of the OpenAPI operations and the plugin feature list.

The capture uses existing owner navigation. It avoids path scans, guessed
requests, installer pages, restart, charge-now, and configuration changes.
