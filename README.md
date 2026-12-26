<p align="center">
  <img src="assets/homebridge-harvest-pod.png" alt="Harv, the smiling Harvest Pod tank" width="100" height="100">
</p>

<h1 align="center">Harvest Pod for Homebridge | Harv</h1>
<p align="center">Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <a href="https://olearygood.com/">O'Leary Good, LLC</a></p>

Harvest Pod for Homebridge v2.2.1 · 23 read-only MCP tools

**The unofficial UI for Harvest: Harv.**

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Earlier synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the synthetic charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](docs/CONNECT-YOUR-AGENT.md#connect-your-own-pod).
This open release starts with one user. You can install Harv locally without an invitation. Remote household enrollment remains closed.

[Your household’s privacy](docs/PRIVACY.md) ·
[Owner guides and evidence](https://danieloleary.github.io/homebridge-harvest-pod/)

![Harv, the original smiling glass tank with a wheat sprout](docs/images/harv/harv.png)

*Your thermal battery, beautifully visible. [Try a synthetic snapshot](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).*

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod. It
shows thermal battery charge, available temperature readings and heating system status
in Apple Home (HomeKit), a local dashboard and local agents through the Model
Context Protocol (MCP). Harv leaves the Pod and thermostat settings alone.
An agent may share answers with its provider.

## Install

In Homebridge **Plugins**, search for `homebridge-harvest-pod` and choose
**Install**. Use Homebridge 2.5.1 or later in the 2.x series and Node.js
22.23.4 or later in 22.x, 24.22.2 or later in 24.x, or 26.13.0 or later in 26.x.

[Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v2.2.1) · [Owner guides](https://danieloleary.github.io/homebridge-harvest-pod/)

## Setup

**Already paired?** Keep your child bridge identity and Homebridge storage.
For a new installation, you’ll pair in Apple Home using the child bridge QR.

1. Enable **Child Bridge Config** for Harvest Pod in Homebridge.
2. Select **Direct to Pod** and enter the local Pod address. On firmware
   2.5.24, follow the [app password steps](#set-up-a-pod-app-password).
   For a segmented network, select **Segmented network** and enter the
   full path to a local logger database. Set up the password in the logger.
3. Choose **Test Connection**. Review the reading and source time, save,
   and restart the child bridge when prompted. **Setup progress** shows
   whether the child has received its first fresh reading.
4. For a new pairing, open Apple Home and scan the child bridge QR in plugin settings. Then choose
   **Check bridge and pairing** in Homebridge.

[Walk through setup, the six accessories, and recovery](docs/PAIRED-WALKTHROUGH.md).
Both sources wait at least five minutes (300 seconds) between scheduled reads and back
off after failures. A successful repeat keeps the original observation time.
[Read about polling and reading health](docs/ACCESSORY-PRESENTATION.md#polling-and-reading-health).
Keep the default five-minute interval. At 30 minutes between checks, even a small delay can leave you with stale readings.

## Set up a Pod app password

Pod firmware 2.5.24 asks for an app password. It takes about two minutes
to set one up. Use the sticker password only in the Pod console.

1. On a phone or computer connected to your home Wi-Fi, open a browser.
   Enter the local address you use for **Pod address** in Homebridge.
2. On the Pod console, leave the username as shown. Log in with the
   default password printed on the label underneath your Pod.
3. When the console prompts you to set up an app password, follow the
   prompt. Save the app password in your password manager right away.
   The console can't show it again after you set it, and you need the
   current password to change it.
4. In Homebridge, open **Plugins** and choose **Harvest Pod** settings.
   Under **Direct to Pod**, paste the app password into **Pod app password**
   and save. Restart the child bridge when prompted. Check the source time
   in **Setup progress** after the next poll.

If you use an IP address or the host name differs from the console username,
enter the name shown on the console in **Pod username**. Otherwise Harv uses
the first part of the host name. Harv uses the app password to read your Pod.
On December 26, 2026, we verified this flow on a production Pod running
firmware 2.5.24. Harv logged in, reused the session across polls, and backed
off after two refusals. If the Pod refuses the password,
Harv reports unavailable readings and waits longer between attempts.

**Segmented network.** If your logger reads the app password from Homebridge,
stay on **Segmented network**, keep the database path, paste the app password
into **Pod app password** and choose **Save** once. Otherwise, enter it in the
logger that talks to the Pod. Harv reads the database. The optional temperature
check uses a reachable Pod without sending the password.

**Keep it local.** Homebridge masks the field on screen and stores the
value in plain text in its local `config.json`. Keep that file and its backups
private. Use owner-only permissions such as `0600`. On HTTP the password
and session travel in clear text to the Pod. Use a trusted home network.

**Headless setup.** Set `HARVEST_POD_APP_PASSWORD` in the Homebridge process
environment for **Direct to Pod**. A nonempty value overrides
`podAppPassword` in the config. Leave the field blank to keep it out of the
file. Keep the environment private and restart the child bridge after a change.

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

## What Harv sends to Apple Home

Put the six accessories in a room called **Harvest**. If Home offers **Add to
Favorites**, put Thermal Battery first. Home chooses which services appear.

| Suggested order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank-top probe (T4 when present) and a second copy of charge. |
| 3 | Hot Water Temp | Unavailable until a delivery probe is verified. |
| 4 | Water Flow | Measured flow on a valve. |
| 5 | Heat Call | Open while the thermostat asks for heat. |
| 6 | Heat Pump | Measured running state on a status switch. |

Harv calculates charge from stored heat (SOC), capped at nominal capacity. The reference tank caps at 218.9 equivalent gallons of water at 110 °F. The dashboard and agents show charge to one decimal place. HomeKit displays a whole percent. Harv uses the same capped gallons for showers and shared baths above reserve. Positive SOC needs a known capacity before Harv displays a capped gallon budget. Disagreeing readings pause estimates and fault HomeKit charge. T1 and T10 remain pipe probes. The tank-top accessory requires T4, and Hot Water Temp requires verified delivery evidence.

If **Thermal Battery** says **Not Supported**, open **Tank Temp** details or
check the dashboard. Taps on the valve or switch snap back to the measured
state. When a source observation is more than 30 minutes old, HomeKit reports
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
collect data. Harv’s evening forecast leads with whether the reserve is likely to last until midnight Pacific on the assumed PG&E EV2-A plan. It needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The estimate excludes home heating and tank heat loss. Harv’s current hot-water budget leads with estimated showers or shared baths.
Keep history and backups private.
[History storage and limits](docs/ACCESSORY-PRESENTATION.md#native-history)

## Checking names and rooms for Siri
Earlier Apple Home tests recognized “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. The temperature answers now depend on verified probe availability.

Siri has no native way to ask how many baths are left. Check the Harv app or ask your local agent for an estimate.

[Check the names and rooms in your Home](docs/SIRI-FAMILY-TEST.md). Spoken Shortcut delivery remains unverified.

## Home Assistant
Keep Apple Home paired. [Home Assistant setup and evidence](docs/HOME-ASSISTANT.md). The native Home Assistant scaffold uses synthetic sandbox data only. The supported Home Assistant route is Homebridge via HomeKit Device, using a separate unpaired child bridge. A synthetic plugin 1.4.1 test found all six accessories. Stale readings lingered until a manual reload. Behavior on 2.2.1 remains unverified. Check source age before automating.

Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof.

Harv has no direct Alexa or Google Home integration. Voice commands and
third-party bridge routes on those platforms remain unverified.

## Dashboard units
Choose **Show °C and liters** above the instruments to switch both temperatures,
equivalent hot water and flow. **Show °F and US gallons** switches back.
The dashboard remembers the choice in this browser when storage is available.
The volume estimates hot water at 110 °F (about 43.33 °C). The dashboard also switches
the temperatures in its safety guidance. Settings and planning inputs stay
in US units.

In the Harv home-screen glance and synthetic demo, choose **Show °C** beside
the temperatures or **Show °F** to switch back. Each starts in Fahrenheit
and remembers its own choice when browser storage is available. Gallons and
use estimates stay the same.

For Celsius in MCP sentences, pass `{"temperatureUnit":"C"}` to `tank_state`,
`hot_water_now` or `last_night_recovery`. Omit it for Fahrenheit. This choice
applies to one request and leaves structured measurement units unchanged.

## Troubleshooting
- If Test Connection fails, check the local Pod address or the logger
  database path and last write time. For firmware changes, follow the
  [firmware and API playbook](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FIRMWARE-API-BREAKAGE.md).
- If readings are stale, leave the child bridge paired and running. A new
  fresh observation clears the fault. [See how recovery works](docs/SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).
- For water-use estimates, temperature bounds, or missing values, read
  [hot-water safety and missing readings](docs/SAFETY-AND-FAILURE-MODES.md).
  Showers and shared baths share a single volume budget above reserve.
  The temperature readings describe separate points in the system.

## Meet Harv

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

## Frequently asked questions
### What is Harv for Harvest Pod?

Harv is an unofficial, read-only Harvest Pod integration for Homebridge. It brings thermal battery charge, temperatures and measured equipment state to Apple Home, a local dashboard and local agents through the Model Context Protocol (MCP).

### Can Harv control the Harvest Pod or thermostat?

Harv is read-only. There’s no boost button. Harv cannot change the Pod, thermostat, heat pump or water flow.

### Which password do I need to connect my Harvest Pod?

Use a Pod app password for Direct to Pod on firmware 2.5.24. On a segmented network, set up the app password in the logger that reads the Pod.

### How often does Harv check for new readings?

Harv waits at least five minutes (300 seconds) between scheduled cycles and backs off after failures. Reading the same observation again does not make it fresh.

### How does Harv handle stale readings?

When the source observation is more than 30 minutes old, HomeKit reports a fault and Harv marks the reading stale. Harv waits for fresh data before estimating capacity or refill time. At one hour the dashboard hides expired readings.

### Can Thermal Battery charge exceed 100%?

Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity.

### Does Harv support HomeKit and Matter?

Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof.

### Can Siri tell me how much hot water is left?

Native Siri can’t count baths. For an estimate, check the Harv app or ask your local agent.

## Community clubhouse
Share questions, variant reports, and what you’ve built with Harv in
[GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions).
Include versions, connection type, and sanitized observations. Use
[GitHub Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues) for reproducible plugin defects or actionable enhancements and
[private reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#report-a-vulnerability-privately) for vulnerabilities.
[Thank you, Harvest team.](https://www.harvest-thermal.com/)

MIT license · [Building and contributing](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md)
