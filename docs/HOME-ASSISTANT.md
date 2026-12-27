---
title: "Harvest Pod in Home Assistant | Harv"
description: "Review a disposable synthetic Home Assistant pairing test, its stale-reading limitations and scope before using a separate unpaired bridge."
---

# See your Thermal Battery in Home Assistant

Keep Apple Home paired. For Home Assistant, use a separate, unpaired Homebridge child bridge with HomeKit Device. A synthetic test on plugin 1.4.1 found all six accessories. Stale values lingered until the test reloaded the integration. Check source age before automating. Home Assistant behavior on 2.2.1 remains unverified. The native component is a synthetic sandbox outside the npm package.

[Disposable proof](#disposable-home-assistant-proof) · [Native scaffold sandbox evidence](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/HA-NATIVE-17-REPORT.md).

Harv supports HomeKit through a Homebridge child bridge using HAP. Matter pairing is parked and unproven. Harv 2.2.1 ships HAP only.

**Keep any existing Apple Home pairing.** HomeKit Device discovery needs
an unpaired bridge. Removing a bridge from Apple Home can disrupt rooms
and automations. Leave its identity and saved data intact.

[HomeKit Device guide](https://www.home-assistant.io/integrations/homekit_controller/)

## Pair the child bridge

1. Use a separate unpaired Harvest Pod child bridge. Leave its QR unscanned
   in Apple Home. Use the code beside the QR for Home Assistant.
2. In Homebridge, enable **Child Bridge Config** for Harvest Pod.
   For **Direct to Pod**, enter the local Pod address. On firmware
   2.5.24, follow the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password).
   In Harv 2.3.0, **Segmented network** is called **From a logger file**. Open **My logger uses a password from Homebridge** if your logger reads it there.
   For **Segmented network**, keep or enter the full path to the local
   logger database. If the logger reads its password from Homebridge,
   paste it into **Pod app password** and choose **Save** once. If the
   logger manages its own password, enter it there.
   Choose **Check a reading** (formerly **Test Connection**), check the source time and save. Both paths offer the same six accessories.
3. Restart the child bridge when prompted. Reopen plugin settings and find
   the child bridge QR and code. Wait for startup if pairing is pending.
   Keep that code private. The main Homebridge QR belongs to another bridge.
4. In Home Assistant, open **Settings → Devices & services**. Find the
   discovered Harvest Pod child bridge under **HomeKit Device** (HomeKit
   Controller, `homekit_controller`). Choose **Configure**, enter the child
   bridge code, pick an area and finish. HomeKit Bridge goes the other way.
5. Open the new integration entry and inspect its devices and entities,
   including diagnostics and disabled entries. In **Developer Tools → States**,
   look up each entity ID. Compare its state, `unit_of_measurement` and
   `device_class` with the table. Use the IDs you find for your card.

If discovery stalls, check that the child is running and still unpaired.
Put Home Assistant and Homebridge on the same local network, check that
Zeroconf is enabled and that multicast DNS and the child bridge port can
pass between them. The Pod itself can stay on the logger side.

## What the 1.4.1 test showed

In 2.2.1, Tank Temp uses T4. Hot Water Temp needs a verified delivery probe. The old test used a 15-minute cutoff. Harv 2.2.1 faults readings over 30 minutes old. Disputed charge faults the battery. Your entity IDs can differ.

| Harvest accessory | Entity ID from the proof | 1.4.1 fixture reading | Device class |
| --- | --- | --- | --- |
| Thermal Battery | `sensor.thermal_battery` | 25% | `battery` |
| Tank Temp | `sensor.tank_temp_tank_temperature` | 59 °C | `temperature` |
| Hot Water Temp | `sensor.hot_water_temp_hot_water_temperature` | 48.9 °C | `temperature` |
| Water Flow | `switch.water_flow` | On, `in_use: true` | None |
| Heat Call | `binary_sensor.heat_call` | On (open) | `opening` |
| Heat Pump | `switch.heat_pump` | On | None |

**Charge shows up twice in this run.** Both the standalone Thermal Battery
and `sensor.tank_temp_battery` were enabled battery diagnostics and read
25% on the same sample. Pick either for your card. Home Assistant also
registered five Problem diagnostics, one for each of the other accessories.

A call for heat and a running pump are two different readings. Home
Assistant exposes Water Flow and Heat Pump as switches. Keep them out of
control automations. Harvest Pod restores the measured HomeKit state and
sends no command to the Pod.

With draw and pump power steady, an HA turn-off action showed **Off** for
both switches immediately. Heat Pump was back **On** at the three-second
check. Water Flow still showed **Off** at that check, with `in_use: true`.
Use `in_use` for measured water flow and check the reading's age in
Harvest Pod.

## A Glance card for charge first

Edit your dashboard, add a **Manual** card and paste this
[Glance card](https://www.home-assistant.io/dashboards/glance/).
Replace the first example ID with your charge sensor. Leave the other
two entries commented for a HomeKit-only setup.

```yaml
type: glance
title: Thermal Battery
columns: 1
entities:
  - entity: sensor.example_thermal_battery
    name: Charge
  # - entity: sensor.example_equivalent_gallons
  #   name: Equivalent gallons
  # - entity: sensor.example_baths_tonight
  #   name: Baths tonight
```

HomeKit carries neither equivalent gallons nor the bath estimate. Use the
[Harvest Pod dashboard](https://github.com/danieloleary/homebridge-harvest-pod#dashboard-agents-and-the-shortcut)
for all three. Only uncomment the last two entries if you already have
matching sensors with reliable freshness checks. Replace both IDs and set
`columns: 3`. Rounded charge alone can’t tell you how many baths are left.
Check the preview against the dashboard before saving. Read left to right
as charge (%), equivalent gallons (gal), then baths tonight (count).

## Disposable Home Assistant proof

On 2026-12-17 UTC, Home Assistant Core 2026.12.1 paired through HomeKit
Device with a Harvest Pod 1.4.1 child bridge fed by a synthetic logger.
The runner held the source timestamp fixed as the reading aged past
15 minutes. Home Assistant still showed its last values about 12 seconds
after the bridge faulted. All five Problem diagnostics showed **On**.
After reloading the integration while the same sample was stale, HA
reported all seven readings as `unavailable`. The Problem diagnostics
stayed **On**.

**Check the source age in Harvest Pod.** A number, switch state, or
`in_use` value can linger in HA after the reading expires. The separate
Problem sensors raise a fault for the non-Battery services. Both Battery
services rely on failed HomeKit reads. Neither has a Problem flag.
Avoid automations based on charge alone. Require independent evidence
that the source observation is at most 30 minutes old. The reload ended
the observation, so 12 seconds is no upper bound on stale display time.

A newer source sample reached the bridge on its next scheduled poll.
Both temperatures recovered to 60 °C and 43.3 °C, Water Flow went Off
with `in_use: false`, and Heat Call and Heat Pump went Off. The Problem
diagnostics cleared. Both charge sensors recovered to 44% about 52 seconds
after the bridge recovered. All seven kept their entity IDs, and recovery
required no further reload or re-pairing.

The evidence covers the metric entity registry and States API on an
isolated network. Glance rendering, household network discovery, Apple
Home, Siri, and Matter remain unverified by this run.

### Run the proof yourself

From the repository checkout, with a supported Node version and a running
Linux Docker engine, run the fixture below. Allow about six minutes after
the first bridge reading, plus image downloads and Home Assistant startup.

```sh
npm ci --ignore-scripts
bash scripts/ha-proof/run.sh
```

The runner pairs a fresh Home Assistant instance with a synthetic child
bridge on an internal Docker network. It prints UTC evidence from Home
Assistant's entity registry and States API. It generates disposable pairing
material and a local Home Assistant owner account in Docker volumes, then
removes the containers, network, and volumes when it exits. Everything
runs against the fixture and the instance created for this proof.
