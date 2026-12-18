---
title: "Harvest Pod HomeKit accessory guide | Harv"
description: "Understand the six read-only Harvest Pod accessories in Apple Home and how source age, unavailable readings and measured status are presented."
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
| 1 | Thermal Battery | Battery | Battery | Rounded vessel with a meniscus (`vessel`) |
| 2 | Tank Temp | Temperature Sensor | Temperature | Thermometer with a tank outline (`tank-thermometer`) |
| 3 | Hot Water Temp | Temperature Sensor | Temperature | Thermometer with a water drop (`water-thermometer`) |
| 4 | Water Flow | Valve | Valve | Water drop above a flow line (`water-flow`) |
| 5 | Heat Call | Contact Sensor | Contact | Open pair of electrical contacts (`heat-call`) |
| 6 | Heat Pump | Read-only Status Switch | Switch | Heat pump fan in a rounded housing (`heat-pump`) |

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
  Celsius and the client chooses display units. The dashboard uses Fahrenheit, equivalent US gallons and US gallons per minute.
- Render each measurement's source and observation time. At 5 minutes and
  exactly 15 minutes the reading is fresh. Past 15 minutes, mark it **Stale**,
  frost the last values and fault HomeKit from the observation's expiry.
  At 60 minutes, show **Expired** with the age and withdraw the old values.
  Use **Unavailable** when the source supplies no usable reading.
- Tank and mixed hot-water temperatures come from separate sensors. The tank
  supply temperature can differ from the water at the tap, especially after
  the pipes have cooled. A missing sensor leaves its field unavailable.
- If two logger records disagree on the same tank reading, charge is
  unavailable. Independent readings such as hot-water flow can still update.
  [Data quality details](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md#plugin-reading-contract)
- Set the accessory firmware revision from a confirmed version. Keep
  reserve, optimization schedule, history, and energy reports in details
  where the source provides them.

## Hot-water estimates

Harv starts with measured hot-water equivalent gallons and sets aside the
reserve. It uses your **Hot water estimate reserve override** if set,
including zero. Otherwise it uses the Pod's reserve when available, or an
assumption of 60 gallons. The estimate uses 10 gallons per shower and 30
per shared bath until you set your household's amounts. Each amount is
expressed in equivalent US gallons at 110 °F.

Harv labels estimates less certain with an assumed reserve or an observation
at least five minutes old. It needs fresh gallons to estimate what is left.
Refill time uses measured charging history and treats 98% unrounded charge
as full. The evening forecast uses an assumed Pacific tariff window and
returns the boundary in UTC.

## Pairing continuity

Start onboarding with the child bridge QR, then offer the numeric fallback.
Retain the bridge's username, pairing code, port, storage directory,
persistence, and UUID input `homebridge-harvest-pod:<existing accessory key>`.
Use a disposable bridge for tests. Measure service and characteristic
identity across a restart and reinstall, especially when migrating a legacy
service to the canonical type. A later approved upgrade needs paired-client
readback.
[Verification checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOMEBRIDGE-VERIFICATION.md)
