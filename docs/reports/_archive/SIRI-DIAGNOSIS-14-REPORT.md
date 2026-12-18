---
title: "Siri diagnosis for Harvest Pod 1.3.0 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Siri diagnosis for Harvest Pod 1.3.0”."
---

# Siri diagnosis for Harvest Pod 1.3.0

Base `origin/main` at `f080cdb`. The family reported three failures on December 17, 2026. No successful native Siri request has been verified here. The installation’s Home names, rooms, observation age and Siri replies were unavailable. The cache defect below is reproducible, but its role in those failures remains unknown.

## What the questions target

| Family question | Evidence and limit |
| --- | --- |
| “How much hot water is there?” | Battery Level carries a percentage. Neither copy carries gallons, reserve, showers or a sentence. Water Flow reports activity. For an estimate, check the dashboard or use Harv’s tank answer. |
| “What’s the hot water temperature?” | A fresh outlet value has a standard temperature characteristic. This is the closest direct match. Both probes have the same service type. Verify the individual sensor, its Home name and room before testing speech. |
| “How’s the Harvest Thermal?” | None of the six default names is Harvest Thermal. There is no HomeKit service here for overall Pod health. Renaming one sensor would still expose only its readings. Harv’s agent tool `system_health` handles health. |

The [Shortcut instructions](../../../docs/CONNECT-YOUR-AGENT.md#share-a-siri-shortcut) use the `sentence` field of `GET /tank.json`. This path requires separate setup. Test it in Shortcuts before invoking its chosen name. The fixture suite checks the response, including stale wording and expired readings. It cannot establish spoken delivery. Never read an old numeric field aloud as a current value.

## What the bridge publishes

[Instrument catalog](../../../packages/core/presentation.mjs) and [service bindings](../../../packages/homebridge/accessories.mjs), shared by Native and logger-db. Types below are hexadecimal HAP identifiers from the installed HAP-NodeJS 2.3.1 definitions in `dist/lib/definitions/ServiceDefinitions.js` and `CharacteristicDefinitions.js`.

| Accessory | Primary service and default service name | Reading and interpretation |
| --- | --- | --- |
| Thermal Battery | Battery 96, Thermal Battery | BatteryLevel 68, StatusLowBattery and ChargingState. Standalone display and voice support are uncertain. |
| Tank Temp | TemperatureSensor 8A, Tank Temperature | CurrentTemperature 11 in °C at storage. A secondary Battery on this accessory repeats charge and has no separate spoken default. |
| Hot Water Temp | TemperatureSensor 8A, Hot Water Temperature | CurrentTemperature 11 in °C at the mixed outlet. An unavailable probe faults separately. |
| Water Flow | Generic Valve D0, Water Flow | InUse D2 is measured flow activity. Active mirrors it. Neither reports volume. |
| Heat Call | ContactSensor 80, Heat Call | ContactSensorState 6A is open during demand. A contact reading cannot describe heat delivery. |
| Heat Pump | Switch 49, Heat Pump | On 25 reports draw above 100 W. Switch and valve writes snap back to measured state. |

[Apple’s Siri guidance](https://support.apple.com/en-us/105027) describes matching by Home name and location, room context on HomePod and queries about accessory state. It gives no guarantee for these service and phrase combinations. Temperature and on/off status are useful first tests. Open/closed and valve activity need separate client checks. We have no evidence of a native battery quantity intent here. Adding a thermostat, humidity percentage or a control would misrepresent the readings.

## Cache diagnosis and repair

The baseline initialized primary selection and ConfiguredName only for new accessories. Its upgrade fixture even expected ConfiguredName to remain absent. Accessory Information Name and the accessory display name are separate from service Name (23). ConfiguredName (E3) is writable metadata added by the plugin. The HAP library does not include it in the optional lists of these five service classes. A controller can write it, but we cannot infer which label Home stores or Siri indexes.

The patch selects the intended primary in place, including when the tank Battery was primary. Missing or blank ConfiguredName gets the existing service label, expanding the two abbreviated defaults. A nonblank ConfiguredName wins, even if abbreviated. Custom service Name, accessory labels and identity keys stay intact. If the installation already has the expected primary and populated names, expect no naming change. No extra service or accessory was needed. No polling, pairing storage or MCP changes were made.

## Owner checks and open questions

Follow the [iPhone steps in the README](../../../README.md#checking-names-and-rooms-for-siri). [Apple’s Home guide](https://support.apple.com/guide/iphone/set-up-accessories-iph125110541/ios) documents that removing a room moves its accessories into Default Room. The plugin cannot select a Home room. Default Room alone does not establish a cause.

After separate approval for any live installation, keep the existing pairing. Check the following privately.

1. Does Home show fresh individual readings for each probe? Check for duplicate labels, an unexpected room or an old abbreviation. Compare before and after changing one label at a time.
2. On iPhone and then HomePod, repeat each original question and test each probe by its unique Home name with and without the room. When temperatures differ, does Siri identify the right probe? Compare “Is Heat Pump on?” with measured activity as a separate status test.
3. Record the UTC time, client version, question, response category and whether it matched. Distinguish failure to find an accessory, a wrong target and an unavailable reading. Keep household details private. Does a manually run Shortcut return Harv’s sentence even if native lookup fails?

## Local verification

Linux, Node 24.22.3, Homebridge 2.5.1, synthetic fixtures only.

- `npm run test:coverage` passed 145/145 with 97.66% lines and 96.51% branches. The MCP catalog test checks all 15 read-only tool names. Native retains the 300-second minimum.
- [Child bridge tests](../../../test/child-bridge.test.mjs) cover missing and blank names, a custom label, incorrect primary selection and repeat restoration. A disposable paired software controller checked service names, separate probe values, both battery readings, a rename across restart, stable IDs across restart and reinstall, stale read failures and recovery. Readings older than 15 minutes fault based on observation age.
- `npm run test:canary` passed 9/9 with a disposable four-row logger fixture. No Apple client, installed bridge or live Pod was tested.
- The staged diff and sample fixture log passed a targeted pattern scan for addresses, pairing material and common secret formats. The tracked documentation guard passed.
