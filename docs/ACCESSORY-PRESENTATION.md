# Accessory presentation

The table defines names, service types, and icons for both transports.
The runtime map supplies these rows to HomeKit, MCP, the Homebridge settings
and dashboard, and the companion app. Use the order shown for Apple Home
favorites. Apple Home draws the native icon for each service. Homebridge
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

- Lead with **Thermal Battery** in favorites and on the wall iPad. Apple
  Home renders battery and temperature values using the service type.
  Check the Home tab, **Climate**, and the chosen room on the target client.
- Display **Water Flow** as measured valve activity, **Heat Call** as a
  request, and **Heat Pump** as machine activity. Heating demand and
  delivered heat have distinct meanings. Snap status writes back to the
  measured state.
- Show charge percent, equivalent gallons, and a unit on every measurement.
  Preserve sensor availability and valid zero readings. Use Celsius for the
  HomeKit temperature characteristic, and use the viewer's unit preference
  where the custom surface can render it.
- Render each measurement's source and observation time. After 15 minutes
  mark it stale and frost custom tiles. Fault stale HomeKit values. Use
  **Unavailable** when the equipment supplies no measurement.
- Set the accessory firmware revision from a confirmed version. Keep
  reserve, optimization schedule, history, and energy reports in details
  where the source provides them.

## Pairing continuity

Start onboarding with the child bridge QR, then offer the numeric fallback.
Retain the bridge's username, pairing code, port, storage directory,
persistence, and UUID input `homebridge-harvest-pod:<existing accessory key>`.
Use a disposable bridge for tests. Measure service and characteristic
identity across a restart and reinstall, especially when migrating a legacy
service to the canonical type. A later approved upgrade needs paired-client
readback.
[Verification checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOMEBRIDGE-VERIFICATION.md)
