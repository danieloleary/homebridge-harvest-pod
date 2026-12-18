---
title: "Siri-native HomeKit audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “Siri-native HomeKit audit”."
---

# Siri-native HomeKit audit

Candidate `siri-native-12` is based on `origin/main` at `b90a79e`. Verification used an isolated Homebridge child bridge and synthetic observations.

## Accessory audit

The table lists the primary service's `Name` and `ConfiguredName` defaults for newly registered accessories. The accessory names in Homebridge and the shared instrument catalog retain the canonical spelling.

| Accessory | New service name | HomeKit reading and audit |
| --- | --- | --- |
| Thermal Battery | Thermal Battery | The Battery service supplies `BatteryLevel`, `StatusLowBattery`, and `ChargingState`. The charging flag now uses the shared tank-charging rule. Pump activity alone is insufficient evidence while the tank is serving demand. The same Battery data is now available under the Tank Temp accessory. |
| Tank Temp | Tank Temperature | `TemperatureSensor.CurrentTemperature` reports the tank probe in Celsius for “What's the tank temperature?” Temperature remains the primary service. |
| Hot Water Temp | Hot Water Temperature | `TemperatureSensor.CurrentTemperature` reports the domestic hot water outlet probe in Celsius for “What's the hot water temperature?” An unavailable outlet reading still faults independently of the tank reading. |
| Water Flow | Water Flow | The generic `Valve` reports observed flow on `InUse` and mirrors it on `Active`. Writes to `Active` return to the observed state without operating the Pod. |
| Heat Call | Heat Call | `ContactSensor.ContactSensorState` reports open during a heat request and closed otherwise. “Is Heat Call open?” is the HomeKit phrasing to try if Siri cannot resolve “Is the house calling for heat?” |
| Heat Pump | Heat Pump | `Switch.On` reports whether measured draw exceeds 100 W for “Is the heat pump on?” An attempted write returns to the measured state without operating the Pod. |

The six canonical service types were already appropriate for these readings. The plugin used to reapply default names to the cached accessory, service, and Accessory Information on startup. Each fresh primary service now gets matching `Name` and `ConfiguredName` defaults. A controller write to `ConfiguredName` is saved in the Homebridge cache. An upgrade preserves cached names, including a missing `ConfiguredName`, and retains existing services. The bridge configuration, pairing storage, and all six UUID inputs were left intact.

## Thermal Battery tile verdict

**“Not Supported” is Apple Home's rendering of the standalone Battery service on the reported client.** The plugin sends the standard Battery service (HAP type `96`) with a whole-percent, read-and-notify `BatteryLevel` bounded from 0 to 100, plus both charging and low-battery state. The service is primary and has no linked services on its accessory. The platform accessory already defaults to category Other. The paired HAP accessory directory carries each bridged accessory's ID and services. It has no per-accessory category override for the Home tile. [Apple's Battery service definition](https://github.com/apple/HomeKitADK/blob/master/HAP/HAPServiceTypes.h) · [HAP Battery definition](https://developers.homebridge.io/HAP-NodeJS/classes/_definitions.Services.Battery.html)

The maintainer of homebridge-mqttthing reproduced the same symptom with a standalone Battery service: Home showed “Not Supported” on the tile and displayed percentage and charging state in details. Homebridge reports describe battery information rendering under other supported services on the same accessory. This is consistent with the family's report and the valid characteristic readback from the disposable bridge. [Matching reproduction](https://github.com/arachnetech/homebridge-mqttthing/issues/313) · [Homebridge Battery discussion](https://github.com/homebridge/homebridge/issues/1831)

The candidate exposes the same three measurements as a secondary Battery service on the existing Tank Temp accessory, where Home can display battery information in the temperature sensor's details. It adds no accessory and uses the same source timestamp and stale cutoff for both Battery services. The HAP client read 34% at both locations, received communication failures for both after expiry, then read 44% at both after recovery. A native percentage tile and a natural-language answer about remaining hot water still depend on Apple Home and Siri. HAP carries charge as a percentage.

## Verification

Cloud Linux, Node 24.22.3, Homebridge 2.5.1, HAP-NodeJS 2.3.1.

| Gate | Verified result |
| --- | --- |
| Full fixture suite and coverage | `npm run test:coverage` passed 48 of 48. Lines were 93.49% with an 86% floor. Branches were 89.89% with an 83% floor. |
| Production-format logger canary | `npm run test:canary` passed 9 of 9 against a synthetic SQLite replay using the logger's `pod_status` and `pod_protocol_status` tables. The transport read a read-only snapshot. Cloud had no household database input. |
| Retired strings and credential claims | The case-insensitive scan of the candidate tree and sampled fixture log was clean. The fixture log test also checked redaction. |
| Pairing and names | A paired software HAP client verified the six service defaults, the two Battery readings, stable accessory and service identifiers across restart and reinstall, a controller-set name surviving restart, stale faults, and recovery. A separate cache test verified that existing labels and the temperature service survive the upgrade when the cache has no `ConfiguredName`. |

## Pending family test

After a separately approved install, ask the five original questions on the family's Siri devices using the existing home and its current accessory names. Check that both temperature questions select the right probe, that the heat pump response follows observed activity, and that Heat Call's open and closed states make sense during both a request and idle. Ask “How much hot water is left?” and record whether Siri resolves it to the Thermal Battery. Check the original Battery tile and compare its details with the battery readout in Tank Temp's details. Verify the household's labels, favorites, and automations on the existing pairing. Apple Home rendering and spoken responses await that client check.
