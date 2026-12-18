<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="104" height="104">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>
<p align="center">Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <a href="https://olearygood.com/">O'Leary Good, LLC</a></p>

Harvest Pod for Homebridge v1.6.0 · 20 read-only MCP tools

**The unofficial UI for Harvest: HARV.**

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Both demos illustrate synthetic readings. Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](docs/CONNECT-YOUR-AGENT.md#connect-your-own-pod).
[Build a synthetic ChatGPT Site or Muse Space](docs/CONNECT-YOUR-AGENT.md#chatgpt-sites-and-muse-spaces).
Household enrollment is closed. Your real Pod can be used locally.

[Your household’s privacy](docs/PRIVACY.md) ·
[Owner guides and evidence](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/index.md)

![Synthetic dashboard showing 32% charge and 49 equivalent gallons](docs/images/thermal-battery.png)

*Your thermal battery, beautifully visible. Synthetic dashboard capture from a [logger fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/TOKENS-REPORT.md). The slider uses separate example settings.*

See your stored heat in Homebridge and Apple Home, or ask your local agent
how much hot water is left. Harv reads your Harvest Pod without changing
its settings or the thermostat.

[Owner guides and evidence](https://danieloleary.github.io/homebridge-harvest-pod/) ·
[Meet Harv](https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html)

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod. It
shows thermal battery charge, hot water temperature and heating system status
in Apple Home (HomeKit), a local dashboard and local agents through the Model
Context Protocol (MCP). It keeps readings local and leaves the Pod and
thermostat settings alone.
## Install
In Homebridge **Plugins**, search for `homebridge-harvest-pod` and choose
**Install**. Use Homebridge 2.5.1 or later in the 2.x series and Node.js
22.23.4 or later in 22.x, 24.22.2 or later in 24.x, or 26.13.0 or later in 26.x.
[Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.6.0) · [Owner guides](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/index.md)
## Setup
**Already paired?** Keep your child bridge identity and Homebridge storage.
For a new installation, you’ll pair in Apple Home using the child bridge QR.
1. Enable **Child Bridge Config** for Harvest Pod in Homebridge.
2. Select **Native Pod** and enter the local Pod address. For a segmented
   network, select **Segmented network** and enter the full path to a local
   logger database.
3. Choose **Test Connection**. Review the reading and source time, save,
   and restart the child bridge when prompted. **Setup progress** shows
   whether the child has received its first fresh reading.
4. In Apple Home, scan the child bridge QR in plugin settings. Then choose
   **Check bridge and pairing** in Homebridge.
[Walk through setup, the six tiles, and recovery](docs/PAIRED-WALKTHROUGH.md).
Both sources wait at least five minutes between scheduled reads and back
off after failures. A successful repeat keeps the original observation time.
[Read about polling and reading health](docs/ACCESSORY-PRESENTATION.md#polling-and-reading-health).
**Setup progress** shows the preview, saved settings, running child,
first fresh reading, and pairing. Choose **Check bridge and pairing** after
scanning the QR. **Reading health** shows sensor coverage and source age.
Both sources wait at least five minutes (300 seconds) between scheduled
cycles and back off after failures. A Native cycle makes four read-only
requests in sequence for the snapshot, properties, profile and software.
I wait a second after each reply before asking for the next one. If you
ask about the schedule, I can check the rate plan with a fifth request
on the next cycle. Until then I may have no rate plan to show.
Even with a plan name, `schedule_read` is partial. I can't read optimization
intervals or schedule reserve. The reserve in my water budget is separate.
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
## Update or remove
Back up Homebridge before updating in **Plugins**. Keep the Harvest Pod child
bridge and its configuration, accessory cache, and persistent storage together.
Update the plugin, restart the child, then check **Setup progress** and the
source age. Leave Apple Home paired. If a rollback is needed, restore the
matching plugin version and private Homebridge backup together.
To stop using Harvest Pod, choose **Uninstall** in Homebridge **Plugins** and
restart Homebridge when prompted. If reinstalling later, keep your private
backup, including the child bridge identity and storage. For permanent removal,
remove the Harvest child bridge from Apple Home and delete its saved settings
from Homebridge if still present. Native history and household keys may remain
in `homebridge-harvest-pod/` under Homebridge storage. Remove that directory
only if you intend to discard that history and all household keys. The external
logger database belongs to your logger and is read-only to this plugin.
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

Put the accessories in a room called **Harvest**. If Home offers **Add to
Favorites**, put Thermal Battery first. Home chooses which services appear.

| Suggested order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank temperature and a second copy of charge. |
| 3 | Hot Water Temp | Mixed hot water temperature. |
| 4 | Water Flow | Measured flow on a valve. |
| 5 | Heat Call | Open while the thermostat asks for heat. |
| 6 | Heat Pump | Measured running state on a status switch. |

Harv shows charge from 0% to 100%. Equivalent gallons measure how much
110 °F water the stored heat can provide. That estimate can exceed nominal
capacity even when the gauge reads 100%. Harv counts showers or shared
baths from all the gallons above reserve.

If **Thermal Battery** says **Not Supported**, open **Tank Temp** details or
check the dashboard. Taps on the valve or switch snap back to the measured
state. When a source observation is more than 15 minutes old, HomeKit reports
a fault and the dashboard frosts the readings with their age. It hides
expired readings at one hour. Keep the pairing while the source recovers.
[Accessory and freshness behavior](docs/ACCESSORY-PRESENTATION.md)
## Dashboard, agents, and the Shortcut
In **Local app, agents, and Siri**, enable local access, generate an owner
key, save, and restart the child bridge. The dashboard and MCP use the
owner key at the local address (default `http://127.0.0.1:8932/`). Generate
a separate revocable household key for the home-screen Harv app or a shared
Shortcut. It opens `GET /tank.json` and `GET /pwa/glance.json` only.
- [Install Harv on your home screen](docs/CONNECT-YOUR-AGENT.md#harv-on-your-home-screen)
  for charge, estimated showers or shared baths, and estimated refill time.
- [Share a Siri Shortcut](docs/CONNECT-YOUR-AGENT.md#share-a-siri-shortcut)
  to speak Harv’s tank summary. Spoken delivery still needs client evidence.
- [Connect Muse, Codex, or another local agent](docs/CONNECT-YOUR-AGENT.md).
  Ask “How much hot water is there?” or “How long until the tank is full?”
Local access starts disabled. Enable LAN access only on a trusted network
when needed. HTTP sends keys and readings in clear text. Keep the owner key,
household keys, and Pod address private and keep the listener off the internet.
[Security and key rotation](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#trust-boundaries)
## Connect your agent
Harv’s tools include the source, UTC observation time, and age. Current
estimates require fresh observations. The [25-case evidence ledger](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-TEST-CASES.md)
records supported questions, partial answers, and planned work.
Native keeps up to 31 days of fresh readings in Homebridge storage for
water-use, runtime, and refill estimates. Give a new installation time to
collect data. The evening forecast needs usable readings from at least
three of the last seven Pacific evenings. Keep history and backups private.
[History storage and limits](docs/ACCESSORY-PRESENTATION.md#native-history)
## Checking names and rooms for Siri
The December 17, 2026 family test from Garage missed the hot-water quantity,
individual temperature, and Harvest summary questions. No native Siri phrase
is verified. [Run the five-minute family test](docs/SIRI-FAMILY-TEST.md) with
your actual accessory names and rooms. For a spoken summary, use the
separate Shortcut setup above.
## Home Assistant
Home Assistant Core 2026.12.1 paired with a disposable plugin 1.4.1 bridge.
The [synthetic test](docs/HOME-ASSISTANT.md#disposable-home-assistant-proof)
saw all seven readings about 12 seconds after the bridge faulted. A manual
reload showed them as unavailable. How long Home Assistant retains them
without reload is unknown. Entity IDs stayed stable and both charge readings
returned about 52 seconds after bridge recovery. Check source age before
using readings in automations. Home Assistant behavior on 1.6.0, Glance,
and household discovery remain unverified. Matter is a goal.
Keep an existing Apple Home bridge paired. [Use a separate unpaired bridge](docs/HOME-ASSISTANT.md)
for Home Assistant testing.
See the [25-case evidence ledger](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-TEST-CASES.md)
for required inputs, partial answers and planned questions.
Ask “How much hot water is there?” Harv’s tools report the
source, observation time in UTC, and age. Current estimates require fresh
readings. [Connect Muse, Codex, or another agent](docs/CONNECT-YOUR-AGENT.md)
## Dashboard units
Choose **Show °C and liters** above the instruments to switch both temperatures,
equivalent hot water and flow. **Show °F and US gallons** switches back.
The dashboard remembers the choice in this browser when storage is available.
The volume estimates hot water at 110 °F (about 43.33 °C). Settings, spoken
guidance and planning inputs stay in US units. Ask your agent for metric
readings from `tank_state` or `hot_water_now`.
Home Assistant Core 2026.12.1 paired with a disposable **plugin 1.4.1**
bridge. In the [synthetic test](docs/HOME-ASSISTANT.md#disposable-home-assistant-proof),
all seven readings across six accessories still appeared about 12 seconds
after the bridge faulted. A manual reload showed them as unavailable.
How long they persist without a reload is unknown. Both charge readings
returned about 52 seconds after bridge recovery. Entity IDs stayed stable.
Check source age independently before relying on charge for automations.
This run leaves 1.6.0, Glance and household discovery unverified. Matter is a goal.
Harv has no direct Alexa or Google Home integration. Voice commands and
third-party bridge routes on those platforms remain unverified.
**Keep an Apple Home bridge paired.** Moving it to Home Assistant can disrupt
rooms and automations. Use a separate unpaired bridge for this test.
[Pair with Home Assistant](docs/HOME-ASSISTANT.md)
## Troubleshooting
- If Test Connection fails, check the local Pod address or the logger
  database path and last write time. For firmware changes, follow the
  [firmware and API playbook](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FIRMWARE-API-BREAKAGE.md).
- If readings are stale, leave the child bridge paired and running. A new
  fresh observation clears the fault. [See how recovery works](docs/SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).
- For water-use estimates, temperature bounds, or missing values, read
  [hot-water safety and missing readings](docs/SAFETY-AND-FAILURE-MODES.md).
  Showers and shared baths share a single volume budget above reserve.
## Meet Harv
**The unofficial UI for Harvest: Harv.**
Both demos use synthetic examples. Keep your Pod address and keys private.
[Meet Harv, the original character](https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html).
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
  baths. Choose **Show °C and liters** on the dashboard to switch the
  instruments from Fahrenheit and US gallons. The temperature
  readings describe separate points in the system.
  [Hot-water safety and missing readings](docs/SAFETY-AND-FAILURE-MODES.md)
## Frequently asked questions
### What is Harv for Harvest Pod?
Harv is an unofficial, read-only Harvest Pod integration for Homebridge. It brings thermal battery charge, temperatures and measured equipment state to Apple Home, a local dashboard and local agents through the Model Context Protocol (MCP).
### Can Harv control the Harvest Pod or thermostat?
Harv reads the system. It cannot change the Pod, thermostat, heat pump or water flow.
### How does Harv handle stale readings?
Harv ages readings from the source observation time. After 15 minutes, HomeKit reports a fault and the dashboard marks readings stale. At one hour the dashboard hides expired readings.
### Can Siri tell me how much hot water is left?
Native Siri answers are unverified. A local household-key Shortcut can read a sentence from Harv. Spoken delivery still needs client verification.
## Community clubhouse
Share questions, variant reports, and what you’ve built with Harv in
[GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions).
Include versions, connection type, and sanitized observations. Use
[GitHub Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues) for reproducible plugin defects or actionable enhancements and
[private reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#report-a-vulnerability-privately) for vulnerabilities.
[Thank you, Harvest team.](https://www.harvest-thermal.com/)
## Building and contributing
Built by Dan O'Leary ([@danieloleary](https://github.com/danieloleary)) · O'Leary Good, LLC.
MIT license. [Contributing guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md) · [Engineering reports](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/reports/index.md) · [Release procedure](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/MAINTENANCE.md#release-checklist)
