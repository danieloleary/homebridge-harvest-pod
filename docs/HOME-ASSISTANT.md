# See your Thermal Battery in Home Assistant

Open the Harvest Pod child bridge QR in Homebridge. For Home Assistant,
you’ll use the pairing code beside it. Leave the QR unscanned in Apple Home.

**Untested in live Home Assistant.** The steps follow the
[HomeKit Device guide](https://www.home-assistant.io/integrations/homekit_controller/).
The table pairs verified plugin behavior with expectations from Home Assistant
Core 2026.1.0. Use the checks below to see what your version shows.

## Pair the child bridge

1. Start with an unpaired Harvest Pod child bridge. If Apple Home already
   owns the pairing, discovery in Home Assistant needs you to remove that
   bridge from Apple Home first. Stop here if you depend on that setup.
   Removing it can disrupt rooms and automations. Keep the Homebridge
   identity and saved data intact.
2. In Homebridge, enable **Child Bridge Config** for Harvest Pod. Choose
   **Native Pod**, enter the local Pod address, and run **Test Connection**.
   Check the preview and save. Native polling cycles start at least 300 seconds apart.
   For a separate network segment, use **Segmented network** with a local
   logger database. Both paths offer the same six accessories.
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

## What to look for

| Accessory | What Homebridge sends | Expected HA entity | Device class | Native unit |
| --- | --- | --- | --- | --- |
| Thermal Battery | Battery · rounded `BatteryLevel`, `ChargingState` and `StatusLowBattery` | Diagnostic `sensor` | `battery` | % |
| Tank Temp | Temperature Sensor · `CurrentTemperature` plus a second Battery service | `sensor` plus possible duplicate charge sensor | `temperature`, `battery` | °C, % |
| Hot Water Temp | Temperature Sensor · `CurrentTemperature` | `sensor` | `temperature` | °C |
| Water Flow | Generic Valve · `InUse` and `Active` both follow draw above zero | `switch` from `Active`, with `in_use` from `InUse` | No explicit class | On/off, unitless |
| Heat Call | Contact Sensor · `ContactSensorState` is 1 for a heat request | `binary_sensor` · on means open | `opening` | On/off, unitless |
| Heat Pump | Status Switch · `On` when power exceeds 100 W | `switch` | No explicit class | On/off, unitless |

Check temperatures against the plugin preview after converting units if
needed. Run a hot tap through a fresh observation and compare Water Flow
and `in_use` while water runs and again after it stops. Check Heat Call
against a thermostat request and Heat Pump against measured power. A call
for heat and a running pump are two different readings.

**Charge can appear twice or be hard to find.** Standalone Battery
rendering is untested. Look under both Thermal Battery and Tank Temp.
If both show charge, compare them on the same sample and pick one.
If neither appears, use the Harvest Pod dashboard. Low charge uses the
unrounded calculation below 25%. The referenced integration skips a
separate low-battery binary sensor when the level is present.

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
[Harvest Pod dashboard](../README.md#dashboard-agents-and-the-shortcut)
for all three. Only uncomment the last two entries if you already have
matching sensors with reliable freshness checks. Replace both IDs and set
`columns: 3`. Rounded charge alone can’t tell you how many baths are left.
Check the preview against the dashboard before saving. Read left to right
as charge (%), equivalent gallons (gal), then baths tonight (count).

## Check the limits on a disposable setup

These Home Assistant display checks are **untested**. Use a disposable
child bridge with synthetic readings and no linked automations.

- **Switches only report status.** While measurements are steady, toggle
  Heat Pump and Water Flow once each. The plugin restores measured `On`
  and `Active` after a fresh write and sends no command to the Pod. Compare
  States with the measurements and check whether each tile snaps back
  immediately or needs a refresh. Keep both out of control automations.
- **Old readings can linger on screen.** Hold the source timestamp fixed
  for more than 15 minutes while polling continues. A duplicate never
  renews it. Check States and the card after the next poll, then reload
  the integration to compare a new read. Record whether HA retains a
  value, shows a fault or marks it unavailable. A visible number alone
  can’t prove freshness. Check the source age in Harvest Pod.
- **Recovery.** Supply a newer, current sample with changed values. Check
  that the entities and card follow it after the next successful poll.
  Stale or missing measurements fail HomeKit reads with
  `SERVICE_COMMUNICATION_FAILURE`. Non-Battery services also expose
  `StatusFault`. Battery relies on failed reads. Treat missing data as
  unknown, even if a client still shows zero or off.
