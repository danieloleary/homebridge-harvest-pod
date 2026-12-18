<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="120" height="120">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>

<p align="center">Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>

<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · O'Leary Good, LLC</p>

Harvest Pod for Homebridge v1.5.6 · 20 read-only MCP tools

**The unofficial UI for Harvest: HARV.**

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Both demos illustrate synthetic readings. Keep your Pod address and keys private.
[Owner guides and evidence](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/index.md)

![Synthetic dashboard showing 32% charge and 49 equivalent gallons](docs/images/thermal-battery.png)

*Synthetic dashboard capture from a [logger fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/TOKENS-REPORT.md). The slider uses separate example settings.*

Harvest Pod for Homebridge reads your thermal battery and your heating
system. It keeps readings local and leaves the Pod and thermostat settings alone.

## Install

Use Homebridge 2.5.1 or later in the 2.x series. Use Node.js 22.23.4
or later in 22.x, 24.22.2 or later in 24.x, or 26.13.0 or later in 26.x.
In Homebridge **Plugins**, search for `homebridge-harvest-pod` and choose
**Install**.

[Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.5.6) ·
[Release procedure](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/MAINTENANCE.md#release-checklist)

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

Intervals of 900 seconds or longer are unsuitable for continuous HomeKit
availability. Even a shorter interval can exceed freshness when the source
is already delayed, a read takes time, or failures trigger retries. Advanced
settings shows the source deadline and estimates lag, read time and retry
delays from Test Connection, starting from the configured base interval.
Past 15 minutes, HomeKit reports a fault and the dashboard shows **Stale**.
At one hour the dashboard shows **Expired** and hides the readings.
[Reading and accessory behavior](docs/ACCESSORY-PRESENTATION.md)

## Native history

I keep fresh readings in Homebridge storage so I can answer questions about
water use, heat pump runtime and refill time without a separate logger.
To estimate whether the tank will last until the next cheap window, I need
enough readings from at least three of the last seven Pacific evenings.
If I can't read the history, I'll tell you. A fresh tank reading still works.

For each Native address, I keep up to 31 days from the latest observation
and at most 8,928 readings. The SQLite database uses up to 16 MiB under
`homebridge-harvest-pod/` in Homebridge storage. It contains household
usage patterns, so keep that directory and its backups private.

To limit SD card writes, I save a batch after 12 readings or on the next
new reading after an hour. I also save pending readings on a normal shutdown.
A sudden power loss can lose the pending batch. Asking a history question
doesn't trigger a Pod read or flush the batch.

## What Harv sends to Apple Home

[Walk through setup, six tiles and recovery](docs/PAIRED-WALKTHROUGH.md)
with synthetic screenshots. In Home, put the six accessories in a room
called **Harvest**. If Home offers **Add to Favorites** for **Thermal
Battery**, put it first. Home may group sensors or hide individual tiles.

| Suggested order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank temperature and a second copy of the charge reading. |
| 3 | Hot Water Temp | Mixed hot water temperature. |
| 4 | Water Flow | Measured flow. A valve tap snaps back to that state. |
| 5 | Heat Call | Open while the thermostat asks for heat. |
| 6 | Heat Pump | Measured running state. A tap snaps back to that state. |

Apple Home chooses which readings to show. If **Thermal Battery** says
**Not Supported**, look in **Tank Temp** details or check the dashboard.
I only read the Pod. Tapping a valve or switch can't change it. If the
source goes quiet for over 15 minutes, I fault the reads. Check **Reading
health** for a newer, fresh observation, then reopen Home. Keep the pairing.

## Checking names and rooms for Siri

The family test from Garage on December 17, 2026 got no answer for hot water quantity,
hot water temperature, or a Harvest Thermal summary. No native Siri phrase
is verified. HomeKit gets individual readings. For gallons or a spoken
summary, see the separate Shortcut setup below. Spoken delivery is unverified.

[Run the five-minute family test](docs/SIRI-FAMILY-TEST.md) to try names and rooms.
The cause of the misses is unknown. Renaming is an experiment.

1. On iPhone, open **Home** and select the right home under **…**. Check
   the accessory’s room, including **Default Room** if it appears. For
   temperature sensors, also check **Climate → Temperature**.
2. Touch and hold the accessory tile and tap **Accessory Settings**. For
   a sensor in a list, open the individual sensor and tap the settings gear.
   Tap **Room** and choose **Harvest**. If needed, choose **Create New**,
   enter **Harvest** and save. Return to settings.
3. Tap the name at the top, enter a unique name such as **Outlet Probe**
   for Hot Water Temp or **Storage Probe** for Tank Temp, then tap **Done**
   and close settings. Reopen each sensor to check its name, room and reading.
   Repeat for the other accessories. Keep the existing bridge paired.
4. With fresh readings, test “What’s the temperature of Outlet Probe in
   Harvest?” using your actual name and room. Compare with the
   individual outlet reading. A room average or the tank reading doesn’t
   count. If Home shows **No Response**, check the source and reading age first.

[Apple’s room instructions](https://support.apple.com/guide/iphone/set-up-accessories-iph125110541/ios)

## Dashboard, agents, and the Shortcut

Local access starts off. Under **Local app, agents, and Siri**, choose
**Enable local access**, generate an owner key, save and restart the child
bridge. The default bind is localhost (`http://127.0.0.1:8932/`) on the
Homebridge computer. The dashboard readings and `POST /mcp` require the
owner bearer token. A revocable household key opens only `GET /tank.json`
and `GET /pwa/glance.json`. It cannot call MCP.

For another device, explicitly select the Homebridge computer's private
IPv4 address. HTTP exposes keys and readings to anyone who can observe
the traffic. Never forward this port to the internet.
[Security and key rotation](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#trust-boundaries)

For a shared Siri Shortcut, generate a household key for `GET /tank.json`.
Pass `sentence` to **Speak Text** and run it manually before testing by voice.
Spoken delivery still needs client verification.
[Set up a Siri Shortcut](docs/CONNECT-YOUR-AGENT.md#share-a-siri-shortcut)

For Harv on your home screen, open the same local address ending in
`/pwa/` and connect with a household key. The glance shows charge,
estimated showers or baths, and estimated refill time.
[Install Harv](docs/CONNECT-YOUR-AGENT.md#harv-on-your-home-screen)

## Connect your agent

See the [25-case evidence ledger](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-TEST-CASES.md)
for required inputs, partial answers and planned questions.

Ask “How much hot water is there?” Harv’s tools report the
source, observation time in UTC, and age. Current estimates require fresh
readings. [Connect Muse, Codex, or another agent](docs/CONNECT-YOUR-AGENT.md)

## Home Assistant

Home Assistant Core 2026.12.1 paired with a disposable **plugin 1.4.1**
bridge. In the [synthetic test](docs/HOME-ASSISTANT.md#disposable-home-assistant-proof),
all seven readings across six accessories still appeared about 12 seconds
after the bridge faulted. A manual reload showed them as unavailable.
How long they persist without a reload is unknown. Both charge readings
returned about 52 seconds after bridge recovery. Entity IDs stayed stable.
Check source age independently before relying on charge for automations.
This run leaves 1.5.6, Glance and household discovery unverified. Matter is a goal.

**Keep an Apple Home bridge paired.** Moving it to Home Assistant can disrupt
rooms and automations. Use a separate unpaired bridge for this test.
[Pair with Home Assistant](docs/HOME-ASSISTANT.md)

## Troubleshooting

If readings changed or stopped after an update, follow the
[firmware and API playbook](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FIRMWARE-API-BREAKAGE.md).

- If Homebridge can't reach your Pod, check its address in your router and
  choose **Test Connection**. For a logger, check the database path and
  when it last wrote a reading.
- If a reading is stale, leave the child bridge running. The fault
  clears when a scheduled poll gets a fresh, usable observation.
  [See how a stale fault clears](docs/SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing)
- The forecast needs usable readings from at least three recent evenings.
  Native keeps up to 31 days of observations in Homebridge storage. A new
  installation needs time to collect them.
- Harv uses one budget above your reserve to estimate showers and shared
  baths. The dashboard uses gallons and Fahrenheit. The temperature
  readings describe separate points in the system.
  [Hot-water safety and missing readings](docs/SAFETY-AND-FAILURE-MODES.md)

### Comparing Harv with the Harvest Home App

For **Classic SANCO2 systems with Pod S/N 1200–1899**, the
[Harvest Home App](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/the-harvest-home-app/)
is where you manage Hot water reserve, Full charge and the optimization
schedule. Harv's reserve override changes only the estimate. Without an
override, Harv uses a reserve value from Native Pod properties if available,
otherwise it assumes 60 equivalent gallons.

Harv's evening and refill estimates assume the PG&E EV2-A lower rate
from midnight to 3 p.m. Pacific every day, even if Harv can read a different
plan name. The pump can run at peak prices to keep up with demand.
For the [Energy Usage Report](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/understanding-energy-usage-reports/),
open **Data** in the Harvest Home App.

A stale reading tells you how old Harv's data is. If the SANCO2 display
shows a code, note it and consult [Harvest troubleshooting](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/troubleshooting/)
or your contractor. Harv can't tell when a filter needs changing.
See [Harvest maintenance](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/maintenance/)
for filter and service intervals.

## Community clubhouse

Come to the clubhouse to ask about your setup, share a variant report, or
show what you've built with Harv. Share your versions, connection type and
sanitized observations. Use labeled synthetic examples and keep household
readings and installation details private.

Open a GitHub issue for a reproducible plugin defect or actionable
enhancement and link the discussion if there is one. Security reports go
straight through the private form.

[GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions) ·
[GitHub Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues) ·
[Report a vulnerability privately](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#report-a-vulnerability-privately)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)

[Meet Harv](https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html)

## Building and contributing

[Engineering reports](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/reports/index.md)

MIT license. [Contributing guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md)
