---
title: "Harv native Home Assistant proof · lane 17 | Harv archive"
description: "A synthetic Home Assistant sandbox tests native local polling, sensor availability and stale readings."
---

# Harv native Home Assistant proof · lane 17

**Staged on `ha-native-17` from main `5795b4a` (Homebridge v1.6.2).** This is a synthetic sandbox component. No house access, live install, installer login, pairing changes, publication or package version change. The existing HomeKit Device route remains separate.

## What the sandbox proves

[The component](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/custom_components/harvest_pod/manifest.json) loads as a native HA local polling integration with no extra Python requirements. Its manifest uses a development placeholder for the required custom component version. HA discovers the component from its manifest. The user flow confirms one synthetic device, rejects duplicates and stores no connection settings. There is no LAN discovery.

[The generator](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/tests/ha/snapshot.mjs) starts the repository fake Pod on ephemeral loopback, runs one native read cycle through Harv's existing transport and shared state, takes a projection of `podState.read()` and closes the server. The open installer-data GET is unauthenticated. HA reads only `harv-synthetic.json` in a disposable configuration directory. It has no Pod client, services, writes or configurable host. The synthetic marker is a fixture guard, not authentication.

One coordinator schedules cache reads every 300 seconds. All entities share the source timestamp. An expiry callback faults the entities just after 900 seconds even between reads. A duplicate cannot extend that deadline. Missing coverage, invalid JSON, unmarked input and clocks more than 15 seconds ahead fail closed. Missing fields affect only their own entities. Each entity carries source, UTC observation time and the synthetic label.

| Harv name | HA entity | Shared observation or fixture field |
| --- | --- | --- |
| Thermal Battery | Battery sensor, % | ThermalBattery.percent |
| Tank Temp | Temperature sensor, °F native | TankTemp.fahrenheit |
| Hot Water Temp | Temperature sensor, °F native | HotWaterTemp.fahrenheit |
| Water Flow | Binary activity | WaterFlow.active |
| Heat Call | Binary activity | HeatCall.active |
| Heat Pump | Binary activity | HeatPump.running |
| Heat Pump Power | Power sensor, W | HeatPump.watts |
| Synthetic Heat Pump Energy | Energy sensor, kWh, total_increasing | syntheticKwh, fixture only |

Binary sensors preserve measured status without exposing a valve or switch command. Harv supplies the thresholds. The synthetic counter tests HA metadata and zero handling only. Current shared observations lack a cumulative energy meter. Never infer a meter from a single power reading or fill telemetry gaps with zero. No Energy dashboard or long-term statistics claim.

## Verified in disposable storage

From the repository root with Node 24.22.3, Python 3.12.14 and an isolated environment containing Home Assistant Core 2024.12.5, run `python -B tests/ha/proof.py`. [The proof](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/tests/ha/proof.py) creates and removes its own configuration directory. It checks flow creation, duplicate rejection, eight entities, measured on/off, unavailable versus zero, expiry on replay, malformed input, recovery, clean event logs, registry IDs across reload and unload. HA can retain unavailable placeholders on unload. No frontend, physical device, restart or current HA release was verified.

Repository checks passed on Node 24.22.3 after restoring locked dependencies. All 252 tests passed, along with the consistency check, 736 documentation link checks and Ruff lint. A pattern scan of the staged diff and passing test logs found only the fake server loopback address and no credential or pairing values.

## Remaining work and HACS path

Estimates are engineering days for sandbox work. Live and distribution approvals remain separate.

1. **Cache boundary, 2–3 days.** Define a versioned, minimal export from the shared poller with atomic replacement, restricted read access, stable opaque device identity and explicit coverage for native and logger-db. Keep one upstream poller with a 300-second minimum across retries and restarts. Test duplicate, rollback, unavailable and reconnect sequences. No production exporter exists in this proof.
2. **Setup and discovery, 2 days.** Validate the cache schema before creating a real entry. Bind unique IDs to the persistent source ID plus stable field keys. Offer manual local selection first. Add discovery only for an explicitly advertised Harv cache, with user confirmation and duplicate suppression. Prove entry migration, reload, restart and removal with disposable registries.
3. **Energy, 2–4 days.** Establish meter provenance, units, reset semantics and observation time with synthetic contract fixtures. Omit production kWh until verified. Test counter resets, gaps, statistics and the Energy dashboard in an isolated HA instance.
4. **Compatibility and packaging, 2–3 days.** Exercise minimum and current HA Core, translations and config flow errors. Prepare an integration repository with `custom_components/harvest_pod/`, root README, license and `hacs.json` with name Harv and a tested HA minimum. Check branding, hassfest and HACS validation before testing a custom repository of category Integration in a disposable sandbox. Keep release tags and manifest versions aligned only after approval. No HACS submission or listing was made.

Rollback is to discard the temporary sandbox and remove the branch changes. No Homebridge identity, pairing or household state needs restoration.
