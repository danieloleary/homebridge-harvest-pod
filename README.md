<p align="center">
  <img src="https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/assets/homebridge-harvest-pod.png" alt="Harv, the smiling Harvest Pod tank" width="100" height="100">
</p>

<h1 align="center">Harvest Pod for Homebridge | Harv</h1>
<p align="center">Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <a href="https://olearygood.com/">O'Leary Good, LLC</a></p>

Harvest Pod for Homebridge v2.3.6 · 23 read-only MCP tools

**The unofficial UI for Harvest: Harv.**

Your Harvest system is a thermal battery. It stores cheap energy overnight
as heat in a water tank. Your house runs on that stored energy for heating
and hot water. The Harvest Pod manages charging. Harv shows you how much
heat is left.

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Earlier synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the synthetic charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Keep your Pod address and keys private.

**Connect your own Pod:** [Install and pair Harv](#setup) · [Connect an agent](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/CONNECT-YOUR-AGENT.md#connect-your-own-pod).
You can install Harv locally without an invitation. Remote household enrollment remains closed.

[Your household’s privacy](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/PRIVACY.md)

![Harv, the original smiling glass tank with a wheat sprout](https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/docs/images/harv/harv.png)

*Your thermal battery, beautifully visible.*

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod. It
shows thermal battery charge, available temperature readings and heating system status
in Apple Home (HomeKit), a local dashboard and local agents through the Model
Context Protocol (MCP). Harv leaves the Pod and thermostat settings alone.
An agent may share answers with its provider.

## Install

In Homebridge **Plugins**, search for `homebridge-harvest-pod` and choose
**Install**. Use Homebridge 2.5.1 or later in the 2.x series and Node.js
22.23.4 or later in 22.x, 24.22.2 or later in 24.x, or 26.13.0 or later in 26.x.

[Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v2.3.6) · [Changelog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CHANGELOG.md) · [Owner guides](https://danieloleary.github.io/homebridge-harvest-pod/)

[Upgrade guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/UPGRADE.md) · [Fault reference](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FAULTS.md) · [Security and privacy](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md)

## Setup

**Already paired?** Keep your child bridge identity and Homebridge storage.
For a new installation, you’ll pair in Apple Home using the child bridge QR.

1. Enable **Child Bridge Config** for Harvest Pod in Homebridge.
2. For **Direct to Pod**, enter the local Pod address. On firmware
   2.5.24, follow the [app password steps](#set-up-a-pod-app-password).
   For **From a logger file**, keep or enter the full path to the local
   logger database. If your logger reads its password from Homebridge,
   open **My logger uses a password from Homebridge**, paste it into
   **Pod app password** and choose **Save** once. Otherwise enter the
   password in the logger.
3. Choose **Check a reading** (formerly **Test Connection**), check the source time, save and restart the child bridge when prompted.
   Check **Latest bridge reading** under **Your reading** after the next poll.
4. For a new pairing, open Apple Home and scan the child bridge QR in plugin settings.
   Under **Apple Home**, choose **Check pairing again**.

[Walk through setup, the accessories, and recovery](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/PAIRED-WALKTHROUGH.md).
Both sources wait at least five minutes (300 seconds) between scheduled reads and back
off after failures. A successful repeat keeps the original observation time.
[Read about polling and reading health](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/ACCESSORY-PRESENTATION.md#polling-and-reading-health).
Keep the default five-minute interval. At 30 minutes between checks, even a small delay can leave you with stale readings.

## Set up a Pod app password

On firmware 2.5.24, create an app password in the Pod console. Save it right away. Use the sticker password only in the Pod console.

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
   in **Latest bridge reading** after the next poll.

If you use an IP address or the host name differs from the console
username, enter the name shown on the console in **Pod username**.
Find it under **Advanced** → **Connection help**.
Otherwise Harv uses the host name without a final `.local` or `.home.arpa`.

On December 26, 2026, we verified Direct to Pod on one production Pod
with firmware 2.5.24 and Harv 2.2.1. Harv logged in, reused the session
across polls and read `/api/installer-data` and `/api/properties`.
Harv decoded tank-top temperature. Homebridge showed live tank readings.
The Pod refused a wrong password twice and Harv backed off. We observed
no lockout. See the [API census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md#firmware-2524-authentication)
for the reads still awaiting a check.

**From a logger file.** If your logger reads the app password from Homebridge,
open **My logger uses a password from Homebridge**, keep the database path, paste the app password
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
Update the plugin, restart the child, then check **Latest bridge reading** and the
source age. Leave Apple Home paired. If a rollback is needed, restore the
matching plugin version and private Homebridge backup together.
If you use an agent, fully quit and reopen its app after updating so it fetches Harv’s current tool list. Do the same after a rollback.

Revoke household keys in plugin settings before uninstalling. Choose
**Uninstall** in Homebridge **Plugins** and restart when prompted.
For a later reinstall, keep your private backup, child bridge identity
and storage. For permanent removal, remove the Harvest child bridge
from Apple Home and delete its saved settings from Homebridge if present.
Native history and the shared polling sample can remain under `homebridge-harvest-pod/`.
Household key records are separate in `harvest-pod/access.sqlite`. Check
both under Homebridge storage, along with backups and saved copies on
devices. See [how to remove access and copies](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/PRIVACY.md#remove-access-and-copies).
The external logger database belongs to your logger.

## What Harv sends to Apple Home

Put the five default accessories in a room called **Harvest**. If Home offers **Add to
Favorites**, put Thermal Battery first. Home chooses which services appear.

| Suggested order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank-top probe (T4 when present) and a second copy of charge. |
| 3 | Water Flow | Measured flow on a valve. |
| 4 | Heat Call | Open while the thermostat asks for heat. |
| 5 | Heat Pump | Measured running state on a status switch. |

**Hot Water Temp** appears only with a verified delivery probe. If your logger records that probe in `pod_status.delivery_temp_f`, set `deliveryTemperatureSource` to `"delivery_temp_f"` in the platform settings. T1 and T10 measure separate pipes.

Harv calculates your thermal battery’s charge from stored heat (SOC), capped at nominal capacity. The reference tank caps at 218.9 equivalent gallons of water at 110 °F. HomeKit, the dashboard, Glance and spoken answers use whole percentages. Structured charge readings keep one decimal place. Harv uses the same capped gallons for showers and shared baths above reserve. Positive SOC needs a known capacity before Harv displays a capped gallon budget. When logger volumes disagree by more than 0.1 gallon, Harv withholds charge and gallons. A reported percentage more than one point from the calculated value or cool probes with near-full charge pause use and refill estimates. HomeKit still shows the fresh measured charge.

If **Thermal Battery** says **Not Supported**, open **Tank Temp** details or
check the dashboard. Taps on the valve or switch snap back to the measured
state. When a source observation is more than 30 minutes old, HomeKit reports
a fault and the dashboard frosts the readings with their age. It hides
expired readings at one hour. Keep the pairing while the source recovers.
[Accessory and freshness behavior](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/ACCESSORY-PRESENTATION.md)

## Dashboard, agents, and the Shortcut
In **Advanced** → **Harv and local access**, choose **Allow local access**,
generate an owner key, save and restart the child bridge. The default local
address is `http://127.0.0.1:8932/`. Give each shared Shortcut and home-screen app its own revocable household key. The Shortcut reads `GET /tank.json`. Harv’s home-screen glance reads `GET /pwa/glance.json`. Use the owner key for the dashboard and MCP.
- [Install Harv on your home screen](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/CONNECT-YOUR-AGENT.md#harv-on-your-home-screen)
  for charge, estimated showers or shared baths, and estimated refill time.
- [Share a Siri Shortcut](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/CONNECT-YOUR-AGENT.md#share-a-siri-shortcut)
  to request Harv’s tank summary.

Local access starts disabled. Enable LAN access only on a trusted network
when needed. HTTP sends keys and readings in clear text. Keep the owner key,
household keys, and Pod address private and keep the listener off the internet.
[Security and key rotation](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#trust-boundaries)

## Connect your agent
[Connect a local agent](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/CONNECT-YOUR-AGENT.md) and ask “How much
hot water is there?” Try `glance` for charge, the evening outlook, pump
status and source age together. Current readings include source, UTC
observation time and age. For historical reports, check the period and
coverage. Estimates need fresh evidence.

The [23 read-only tools](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/MCP-TOOLS.md) include
`selftest` for checking readings and forecasts. The [25 owner questions](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-TEST-CASES.md)
include proposals. Use the [Agent Test Pack](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/AGENT-TEST-PACK.md)
to check each client separately.

A fresh SDK session checked all 23 tools on 2.1.0. Claude Desktop answered live questions on December 23 with 1.7.1 and 1.8.1. Reopening the app resolved a cached tool list. Dan reported Muse and Codex connections on December 17. MCP Inspector used a simulated Pod. Claude Code and spoken Shortcut delivery remain unverified. Check your own client with the Agent Test Pack.

Native keeps up to 31 days of fresh observations per Pod address, up to 8,928 readings. The window runs back from the newest observation. Give a new installation time to
collect data. Harv’s evening forecast leads with whether the reserve is likely to last until midnight Pacific on the assumed PG&E EV2-A plan. It needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The estimate excludes home heating and tank heat loss. Harv’s current hot-water budget leads with estimated showers or shared baths.
Keep history and backups private.
[History storage and limits](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/ACCESSORY-PRESENTATION.md#native-history)

## Checking names and rooms for Siri
Earlier Apple Home tests recognized “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. The temperature answers now depend on verified probe availability.

Siri has no native way to ask how many baths are left. Check the Harv app or ask your local agent for an estimate.

[Check the names and rooms in your Home](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/SIRI-FAMILY-TEST.md). Spoken Shortcut delivery remains unverified on a device.

## Home Assistant
Keep Apple Home paired. To see your thermal battery in Home Assistant, pair a separate Homebridge child through HomeKit Device. On December 26, 2026, a private Harv 2.3.0 child reading the same logger as production matched all 19 entities. After the 30-minute fault, Home Assistant marked stale readings unavailable without a reload and recovered when updates resumed. Check source age before automating. [Home Assistant setup and evidence](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOME-ASSISTANT.md).

Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification.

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

[Look up the message and next step](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FAULTS.md).

- If the Pod asks for a password or refuses it, check the [app password steps](#set-up-a-pod-app-password). On a segmented network, check the logger’s login and last write time.
- If **Check a reading** fails, check the local Pod address or the logger
  database path and last write time. For firmware changes, follow the
  [firmware and API playbook](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/FIRMWARE-API-BREAKAGE.md).
- If readings are stale, leave the child bridge paired and running. A new
  fresh observation clears the fault. [See how recovery works](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).
- For water-use estimates, temperature bounds, or missing values, read
  [hot-water safety and missing readings](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/SAFETY-AND-FAILURE-MODES.md).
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
plan name. The heat pump can still run at peak prices to keep up with demand.
For the [Energy Usage Report](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/understanding-energy-usage-reports/),
open **Data** in the Harvest Home App.
A stale reading tells you how old Harv's data is. If the SANCO2 display
shows a code, note it and consult [Harvest troubleshooting](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/troubleshooting/)
or your contractor. Harv can't tell when a filter needs changing.
See [Harvest maintenance](https://docs.harvest-thermal.com/sanco2-legacy/classic/user/user-manual/maintenance/)
for filter and service intervals.

## Frequently asked questions
### What is Harv for Harvest Pod?

Harv is an unofficial, read-only Harvest Pod integration for Homebridge. Check your thermal battery’s charge, temperatures and equipment status in Apple Home or on the local dashboard. You can also ask a local agent using the Model Context Protocol (MCP).

### Can Harv control the Harvest Pod or thermostat?

Harv is read-only. There’s no boost button. Harv cannot change the Pod, thermostat, heat pump or water flow.

### Which password do I need to connect my Harvest Pod?

Use a Pod app password for Direct to Pod on firmware 2.5.24. On a segmented network, your logger handles login. If it reads the password from Homebridge, open My logger uses a password from Homebridge under From a logger file, enter the Pod app password and save once. Otherwise, set it in the logger.

### How often does Harv check for new readings?

Harv waits at least five minutes (300 seconds) between scheduled cycles and backs off after failures. Reading the same observation again does not make it fresh.

### How does Harv handle stale readings?

When the source observation is more than 30 minutes old, HomeKit reports a fault and Harv marks the reading stale. Harv waits for fresh data before estimating capacity or refill time. At one hour the dashboard hides expired readings.

### Can Thermal Battery charge exceed 100%?

Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity.

### Does Harv support HomeKit and Matter?

Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification.

### Can Siri tell me how much hot water is left?

Native Siri can’t count baths. For an estimate, check the Harv app or ask your local agent.

## Community clubhouse
Start a [GitHub Discussion](https://github.com/danieloleary/homebridge-harvest-pod/discussions) for setup questions or to share what you built. Use [Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues) for reproducible defects.
Include versions, connection type, and sanitized observations. Use
[private reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md#report-a-vulnerability-privately) for vulnerabilities.
[Thank you, Harvest team.](https://www.harvest-thermal.com/)

MIT license · [Building and contributing](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md)
