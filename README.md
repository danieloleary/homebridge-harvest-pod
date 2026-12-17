<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="120" height="120">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>

<p align="center">How much hot water is left? Check in Apple Home, ask Siri, or ask Harv.</p>

<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · O'Leary Good, LLC</p>

![Dashboard showing 32% charge and 49 equivalent gallons](docs/images/thermal-battery.png)

*Dashboard preview with synthetic data.*

Harvest Pod for Homebridge reads your thermal battery and your heating
system. It keeps readings local and leaves the Pod and thermostat settings alone.

## Install

Use Homebridge 2.5.1 or later in the 2.x series and Node.js 22, 24, or 26.
In Homebridge **Plugins**, search for `homebridge-harvest-pod` and choose
**Install**.

## Setup

1. Enable **Child Bridge Config** for Harvest Pod in Homebridge.
2. In plugin settings, choose **Native Pod** and enter the Pod's local
   address. For a Pod on a separate network, choose **Segmented network**
   and enter the full path to a local logger database.
3. Choose **Test Connection**, review the preview, and save in Homebridge.
   Restart the child bridge when prompted. For Apple Home, scan the
   child bridge QR from plugin settings.

**Setup progress** shows the preview, saved settings, running child,
first fresh reading, and pairing. Choose **Check bridge and pairing** after
scanning the QR. **Reading health** shows sensor coverage and source age.

Both sources wait at least five minutes (300 seconds) between scheduled
cycles and back off after failures. A Native cycle makes four read-only
requests in sequence for the snapshot, properties, profile and software.
I wait a second after each reply before asking for the next one. If you
ask about the schedule, I can check the rate plan with a fifth request
on the next cycle. Until then I may have no rate plan to show.

Test Connection and the bridge share one clock in Homebridge storage.
During the five minutes after the last request, I can reuse a fresh
reading from the same address. Its original observation time stays
with it. If a check is running, failed or was interrupted by a restart,
I wait before trying again. If I can't check the clock, I skip the read.
Separate Homebridge storage directories have independent clocks.

Past 15 minutes, HomeKit reports a fault and the dashboard shows **Stale**.
At one hour the dashboard shows **Expired** and hides the readings.
[Reading and accessory behavior](docs/ACCESSORY-PRESENTATION.md)

## What you get in Apple Home

| Suggested order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank temperature and charge in its details. |
| 3 | Hot Water Temp | Mixed hot water temperature. |
| 4 | Water Flow | On while hot water is flowing. |
| 5 | Heat Call | Open while the thermostat asks for heat. |
| 6 | Heat Pump | Measured running state. A tap snaps back to that state. |

If Apple Home shows **Not Supported** for Thermal Battery, open Tank Temp
for the charge. Try “Is the heat pump on?” in Siri.

## Dashboard, agents, and the Shortcut

Under **Local app, agents, and Siri**, choose **Enable local access**. Open
`http://127.0.0.1:8932/` on the Homebridge computer and use the owner key.
For a shared Siri Shortcut, generate a household key for `GET /tank.json`.
Keep LAN access on a trusted network. It uses unencrypted HTTP.
[Set up a Siri Shortcut](docs/CONNECT-YOUR-AGENT.md#share-a-siri-shortcut)

## Connect your agent

Ask “How much hot water is there?” Harv's 15 read-only tools report the
source, observation time in UTC, and age. Current estimates require fresh
readings. [Connect Muse, Codex, or another agent](docs/CONNECT-YOUR-AGENT.md)

## Home Assistant

Use the child bridge pairing code to try the six readings and Glance card.
[Pair with Home Assistant](docs/HOME-ASSISTANT.md)

## Troubleshooting

- If Homebridge can't reach your Pod, check its address in your router and
  choose **Test Connection**. For a logger, check the database path and
  when it last wrote a reading.
- The forecast needs usable readings from at least three recent evenings.
  Native keeps up to 31 days of observations in Homebridge storage. A new
  installation needs time to collect them.
- Harv uses one budget above your reserve to estimate showers and shared
  baths. The dashboard uses gallons and Fahrenheit. The temperature
  readings describe separate points in the system.
  [Hot-water safety and missing readings](docs/SAFETY-AND-FAILURE-MODES.md)

Thanks to the [Harvest Thermal team](https://www.harvest-thermal.com/) for
helping us keep the Pod happy. [Meet Harv](https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html)

## Building and contributing

MIT license. [Contributing guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md)
