---
title: "Upgrade Harvest Pod for Homebridge"
description: "Keep your pairing, choose the right login and check logger compatibility when updating to Harv 2.3.6."
---

# Upgrade to Harv 2.3.6

Keep your existing child bridge. The plugin requires Homebridge
`^2.5.1` and Node.js `^22.23.4`, `^24.22.2` or `^26.13.0`.
Check the [install guide](https://github.com/danieloleary/homebridge-harvest-pod#install)
and [release notes](releases/v2.3.6.md).

1. Back up Homebridge privately. Keep the child bridge username, port,
   pairing code, accessory cache and persistence together. Keep the
   logger database and its sidecars with the logger. Protect any passwords
   and keys in backups.
2. Update Harvest Pod in **Plugins**. Check the source and credentials
   below. Save changes and restart the child bridge. Leave Apple Home paired.
3. Check **Latest bridge reading** and the observation time after the next
   poll. With local access off, check Apple Home and the Homebridge log.
   A successful preview only confirms a preview.
4. Fully quit and reopen agent apps to fetch the current tool list. Repeat
   after a rollback. If you need to roll back, restore the matching plugin
   version and private Homebridge backup together.

## Which settings carry forward?

The changelog dates follow npm in UTC. For example, npm published 2.3.0
on December 27, 2026 UTC, which was December 26 in Pacific time.
The [Home Assistant test](HOME-ASSISTANT.md#what-we-verified-in-home-assistant)
uses the local date.

The platform is `HarvestPod`. An explicit `transport` wins. Without it,
a saved `dbPath` selects `logger-db`. Otherwise the source is `native`.
Keep the old path if you still use a logger. A leftover path does not
override an explicit native choice.

| Release | What to check |
| --- | --- |
| 1.0–1.2 | Remove the retired `labelPassword`. The settings editor drops it when staging changes. A label password cannot sign Harv in. Use the app password below when required. The minimum interval became five minutes in 1.2. |
| 1.3–1.4 | Age readings from the source. The current stale threshold is over 30 minutes. Direct reads share a cooldown between settings and the bridge. Since 1.4.2, Native keeps bounded local history. |
| 1.6.5 to 1.7.x | Keep paired names and accessory IDs. Tank Temp now uses T4. T1 and T10 are pipe probes. A missing verified delivery probe leaves Hot Water Temp unavailable. From 1.7.1 a logger setup can use an optional direct tank-top check. |
| 1.8.x to 2.1 | Use 1.8.1 or later for the packaging correction. The 2.1 catalog adds `glance` and `selftest` to the previous 21 entries. Refresh clients for the changed answer fields. Older Native history is checked and normalized on read. |
| 2.2.0 | Direct login adds optional `podAppPassword` and `podUsername`. A nonempty `HARVEST_POD_APP_PASSWORD` takes precedence for Direct to Pod. |
| 2.2.1 | A logger that reads the password from Homebridge can use the same saved field. A separate logger with its own credentials still needs its own update. |
| 2.3.0–2.3.4 | **From a logger file** replaces the Segmented network label. **Check a reading** replaces Test Connection. The 2.3.4 fixture checks all 23 output schemas against 2.3.3. No new setting is needed for the eight-second Pod deadline. |
| 2.3.5 | Harv tightens permissions on restored private history and polling databases when it opens them. The 2.3.5 fixture checks all 23 output schemas against 2.3.4. |
| 2.3.6 | Fresh charge stays visible during estimate pauses. Homebridge removes Hot Water Temp unless you configure a verified delivery probe. All 23 tools keep their 2.3.5 output schemas. |

## Check the current configuration

- **Direct to Pod** (`native`) uses `host`, a local name or address
  without a path or embedded credentials. On firmware 2.5.24, use the
  [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password).
  If the address differs from the login name, set `podUsername` under
  **Connection help**. Clear the saved password if using the environment.
- **From a logger file** (`logger-db`) uses an absolute `dbPath` on the
  Homebridge computer. If the logger reads Homebridge settings, expand
  **My logger uses a password from Homebridge**, paste the password and
  save once. Otherwise enter it in the logger. Wait for a new row.
  An optional `host` lets the running bridge check a missing T4 without
  signing in. Leave it blank if that Pod requires login. A failed optional
  check leaves the logger reading available. The two times must be within
  ten minutes. When both percentages are known, they must be within five
  percentage points. Look for the direct-reading notice on the bridge.
  The logger preview reads the file alone.
- **Reading schedule** uses integer `pollIntervalSeconds` from 300 to
  3600. Missing or invalid values fall back to 300. At 1800 or more, even
  a short delay can cause a gap. Failed or expired reads double the delay
  up to one hour.
- **Allow local access** is opt-in. Keep `listenerEnabled`,
  `listenerAddress`, `listenerPort` and `agentToken` together if used.
  Defaults are loopback and port 8932. Keep household keys in
  `harvest-pod/access.sqlite`. See [access and rotation](CONNECT-YOUR-AGENT.md#local-access-and-key-rotation).
- **Hot water estimates** use `reserveGallons` (0–2,000), `galPerShower`
  and `galPerBath` (1–2,000 each), and `plannedGallons` (1–10,000).
  A blank reserve uses a Pod value when available, otherwise 60. Preserve
  `pairedDataPath` for local room and cost reports.

## Check the logger database

Harv reads an existing SQLite database. It does not install a logger,
convert its schema or write readings back. Keep the source and active
`-wal` or `-journal` files readable by Homebridge. Use regular files.
Keep the database and those sidecars at or below 128 MiB combined.
Homebridge needs writable private storage for snapshots. Keep the logger
and its password file private. If the separate logger uses a file for its
secret, use owner-only mode `0600` and check its own documentation.

| Table | What the reader expects |
| --- | --- |
| `pod_status` | Required. Use `timestamp` with seconds and a UTC offset or `Z`. For ordinary tables, the latest row uses insertion order by row ID. For a table without row IDs, it uses timestamp order. Use a consistent UTC format. History selects by UTC timestamp text before parsing offsets. |
| `pod_protocol_status` | Optional. Join `observed_at` to the exact status timestamp. Numeric `T4`, `T1`, `T10`, `SOC` and `OUTDOOR_TEMP` in `snapshot_json` supplement the matching row. Invalid JSON or a missing match cannot supply those probes. |
| `failures` | Optional. Harv checks `timestamp` and `error` for `pod_login_required` or `pod_login_refused` followed by a space. A matching fault at or after the latest reading withdraws coverage until a newer row arrives. Raw error text stays out of the answer. |

For a status-only logger, provide usable measurements such as `tank_gal`,
`hot_water_gpm` and `sanco2_w`. Other recognized fields include
`tank_charge_pct`, `thermostat_call`, `circ_pump_gpm`,
`heater_output_btu`, `air_handler_va` and `hpac_va`. A percentage alone
cannot replace stored heat. Logger capacity uses the 218.9 equivalent
gallon reference. A difference over 0.1 gallon between matching SOC and
`tank_gal` withholds charge and gallons. Keep zero readings as zero.
History queries use timestamp bounds, up to 31 days and 50,000 rows.
Flow history needs `hot_water_gpm`.

For a missing file or a bad reading, see [faults and recovery](FAULTS.md).
For the source behind these steps, see the [changelog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CHANGELOG.md),
[settings schema](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/config.schema.json),
[logger reader](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/logger-db.mjs)
and [compatibility tests](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/prev-schema-compat.test.mjs).
