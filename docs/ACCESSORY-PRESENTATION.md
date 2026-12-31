---
title: "Harvest Pod HomeKit accessory guide | Harv"
description: "Understand the five default Harvest Pod accessories, the optional delivery probe and how Apple Home shows measurements and stale readings."
---

# Accessory presentation

The table defines names, service types, and icons for both transports.
The runtime map supplies these rows to HomeKit, MCP, the Homebridge settings
and dashboard. The order is a suggestion for clients that offer favorites.
Apple Home chooses which services get tiles and icons. Homebridge
settings and the companion app draw the specified neutral line icons.
MCP carries the name and icon key for clients with a display.

| Order | Name | HomeKit service | Apple Home icon family | Settings and app icon |
| --- | --- | --- | --- | --- |
| 1 | Thermal Battery | Battery | Battery | Battery outline with a charge fill (icon key `vessel`) |
| 2 | Tank Temp | Temperature Sensor | Temperature | Thermometer with a tank outline (`tank-thermometer`) |
| Optional | Hot Water Temp | Temperature Sensor | Temperature | Thermometer with a water drop (`water-thermometer`) |
| 3 | Water Flow | Valve | Valve | Water drop above a flow line (`water-flow`) |
| 4 | Heat Call | Contact Sensor | Contact | Open pair of electrical contacts (`heat-call`) |
| 5 | Heat Pump | Read-only Status Switch | Switch | Heat pump fan in a rounded housing (`heat-pump`) |

[Runtime map](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/presentation.mjs) · [Design language](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-DESIGN.md)

- Apple Home may label the standalone **Thermal Battery** tile **Not Supported**.
  Look for the same charge under **Tank Temp** in sensor details.
  Check the Home tab, **Climate**, and the chosen room on the target client.
- Display **Water Flow** as measured valve activity, **Heat Call** as a
  request, and **Heat Pump** as machine activity. Heating demand and
  delivered heat have distinct meanings. Snap status writes back to the
  measured state.
- Show charge percent, equivalent gallons, and a unit on every measurement.
  Preserve sensor availability and valid zero readings. HomeKit receives
  Celsius and the client chooses display units. The dashboard starts in
  °F, equivalent US gallons and gallons per minute. **Show °C and liters**
  switches the instruments to Celsius, liters and liters per minute.
  The browser remembers your choice when local storage is available.
  The dashboard converts the displayed safety temperatures too. The underlying comparisons stay the same.
- Render each measurement's source and observation time. At 5 minutes and
  exactly 30 minutes the reading is fresh. Past 30 minutes, mark it **Stale**,
  frost the last values and fault HomeKit from the observation's expiry.
  At 60 minutes, show **Expired** with the age and withdraw the old values.
  Use **Unavailable** when the source supplies no usable reading.
- Tank Temp uses the tank-top T4 probe when present. T1 and T10 remain separate pipe readings for diagnostics and flow calculations. To add Hot Water Temp, verify that your logger records the delivery probe in `pod_status.delivery_temp_f` in °F and set `deliveryTemperatureSource` to `"delivery_temp_f"`. A missing sample faults this sensor. Compare only measurements from the same observation.
- Cap SOC and use the same nominal capacity to calculate charge and usable gallons. A logger disagreement over 0.1 gallon withholds both charge and gallons. A reported percentage more than one point from the calculated percentage, or cool probes with near-full charge, pauses reserve and refill estimates. HomeKit and the optional Matter bridge still show fresh measured charge during that pause.
  [Data quality details](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md#plugin-reading-contract)
- Set the accessory firmware revision from a confirmed version. Keep
  reserve, optimization schedule, history, and energy reports in details
  where the source provides them.

## Hot-water estimates

Your house draws on the same thermal battery for heating and hot water.
Harv expresses the stored heat in equivalent gallons and sets aside the
reserve before estimating showers or baths. You can set **Water to leave in
reserve** to zero. If you leave it blank, Harv uses the Pod’s reserve when
available and otherwise assumes 60 gallons. The estimate uses 10 gallons
per shower and 30 per shared bath until you set your household's amounts. Each amount is
expressed in equivalent US gallons at 110 °F.

Harv labels estimates less certain with an assumed reserve or an observation
at least five minutes old. It needs fresh gallons to estimate what is left.
Refill time uses measured charging history and treats 98% unrounded charge
as full. The evening forecast uses an assumed Pacific tariff window and
returns the boundary in UTC.

## Polling and reading health

Both **Direct to Pod** and **From a logger file** wait at least five minutes
(300 seconds) between scheduled cycles and back off after failures.
A normal Direct to Pod cycle reads snapshot, properties, profile and software in sequence. A login or session renewal can add requests. A schedule question can request the rate plan on the next cycle. Until then the rate plan can be unavailable.

**Check a reading** and the bridge share one clock in Homebridge storage. During
the five minutes after the last request, a fresh reading from the same
address can be reused with its original observation time. A check in progress,
a failed check, or one interrupted by a restart still requires waiting. If the
clock cannot be checked, Harv skips the read. Separate Homebridge storage
directories have independent clocks.

Intervals of 1800 seconds or longer are unsuitable for continuous HomeKit
availability. Even a shorter interval can exceed freshness when the source
is already delayed, the read takes time, or a failure triggers backoff.
Advanced settings shows the source deadline and estimates lag, read time,
and retry delays from **Check a reading**, starting at the configured interval.
**Reading health** shows sensor coverage and source age.

## Native history

Native retains fresh observations for water use, runtime, refill time,
and the evening forecast. A forecast needs sufficient coverage from at
least three of the last seven Pacific evenings. If history is unavailable,
Harv says so while a fresh tank reading still works.

For each Native address, history retains up to 31 days from the latest
observation and at most 8,928 readings. The SQLite database uses up to 16 MiB
under `homebridge-harvest-pod/` in Homebridge storage. It contains household
usage patterns. Keep the directory and backups private.

To limit SD card writes, history is saved in batches of 12 readings or on the
next new reading after an hour, and pending readings are saved at normal
shutdown. Sudden power loss can lose a pending batch. A history question
neither triggers a Pod read nor flushes the batch.

## Pairing continuity

Start onboarding with the child bridge QR, then offer the numeric fallback.
Retain the bridge's username, pairing code, port, storage directory,
persistence, and UUID input `homebridge-harvest-pod:<existing accessory key>`.
Use a disposable bridge for tests. Measure service and characteristic
identity across a restart and reinstall, especially when migrating a legacy
service to the canonical type. A later approved upgrade needs paired-client
readback.
[Verification checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOMEBRIDGE-VERIFICATION.md)
