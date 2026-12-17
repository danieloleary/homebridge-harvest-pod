<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="120" height="120">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>

<p align="center">How much hot water is left? Check in Apple Home, ask Siri, or ask your AI agent.</p>

<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · O'Leary Good, LLC</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3065A8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js%20CI-22%20%2F%2024%20%2F%2026-3C6E47" alt="CI matrix for Node.js 22, 24, and 26">
  <img src="https://img.shields.io/badge/Homebridge%20tested-2.5.1-5D488B" alt="Tested on Homebridge 2.5.1">
</p>

![Dashboard showing 32% charge and 49 equivalent gallons](docs/images/thermal-battery.png)

*Dashboard preview with synthetic data.*

Read-only, always. This plugin never changes your Pod, thermostat, or
Homebridge settings. It polls the Pod gently, every five minutes, and when
a reading goes stale it says so instead of guessing.

[Troubleshooting](#troubleshooting) · [FAQ](#faq) · [Harvest Thermal](https://www.harvest-thermal.com/) · [Meet Harv](https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html)

## Thank you, Harvest

This plugin exists because the [Harvest](https://www.harvest-thermal.com/) team built a remarkable piece of tech and then treated a customer like a partner. When our Pod dropped off WiFi, their support told us exactly what was wrong and exactly how to keep the Pod happy, and asked us to make this plugin a better citizen of their system. We did, and it is better for it. If you are here because you own a Harvest, you already know. If you are thinking about one: it is the smartest device in our house, and this family is a happy customer.

## Install

Needs Homebridge 2.5.1 or later (2.x) and Node.js 22, 24, or 26.
In Homebridge UI, open **Plugins**, search `homebridge-harvest-pod`,
click **Install**, then follow [setup](#setup).

## What you get in Apple Home

| Order | Accessory | Shows |
| --- | --- | --- |
| 1 | Thermal Battery | Charge percent. Low below 25%. |
| 2 | Tank Temp | Tank temperature, plus charge in its details. |
| 3 | Hot Water Temp | Hot water temperature. |
| 4 | Water Flow | On while hot water is running. |
| 5 | Heat Call | Open while the thermostat asks for heat. |
| 6 | Heat Pump | On while the heat pump draws power. A tap snaps back to the measured state. |

Keep them in one room, such as **Garage**. If Thermal Battery says
**Not Supported**, that is Apple Home being Apple Home about a standalone
battery. The same charge is in Tank Temp's details.

Ask Siri: "What's the tank temperature?", "What's the hot water
temperature?", "Is the heat pump on?"

## Setup

1. In Homebridge, open Harvest Pod's **Child Bridge Config** and enable the
   child bridge.
2. In plugin settings, choose **Native Pod** and enter the Pod's local
   address. Click **Test Connection**, check the preview, save.
3. Restart the child bridge when prompted. For Home Assistant, [continue here](#home-assistant). For Apple Home, tap
   **Add Accessory** and scan the QR code in plugin settings.

**Setup progress** checks saved settings separately from the preview.
Editing a field clears the preview. With local access enabled, settings
can verify the child bridge and show its first fresh reading since startup.
Choose **Check bridge and pairing** after scanning the QR code.

**Reading health** shows which readings are available, when the source
last observed them, and how many answers were available over the last
five distinct observations. A preview covers only its own sample.

Pod on a different network segment than Homebridge? Choose
**Segmented network** and point the plugin at a local logger database
instead. Same accessories, same freshness rules.

Both connections poll at intervals of at least five minutes. Failed polls
back off up to an hour. A reading is fresh through
15 minutes of source age. After that the dashboard marks it **Stale** and
HomeKit reports a fault at expiry. At one hour the dashboard shows
**Expired** and hides the old values. [Reading and accessory behavior](docs/ACCESSORY-PRESENTATION.md)

## Home Assistant

[Pair the child bridge with Home Assistant](docs/HOME-ASSISTANT.md)
to see your Thermal Battery charge and check what’s running. The guide
includes a read-only Glance card.

## Dashboard, agents, and the Shortcut

In **Local app, agents, and Siri**, enable local access and generate an
owner access key. Then:

- **Dashboard:** open `http://127.0.0.1:8932/` on the Homebridge computer.
  Charge, gallons, refill estimate, baths tonight, at a glance.
- **Agents:** 15 read-only MCP tools at `http://127.0.0.1:8932/mcp` with
  `Authorization: Bearer <your key>`. For Codex:

```toml
[mcp_servers.harvest_pod]
url = "http://127.0.0.1:8932/mcp"
bearer_token_env_var = "HARVEST_OWNER_ACCESS_KEY"
```

- **Shortcut:** in **Household keys**, generate one key per Shortcut or
  family member. Copy it when it appears. Use **Get Contents of URL** with
  GET and the `/tank.json` URL shown in settings. Set the `Authorization`
  header to `Bearer <household key>`, then **Get Dictionary Value** for
  `sentence` and **Speak Text**. Remove the key before sharing the Shortcut
  and give each recipient their own household key.
  **Revoke** in settings blocks the key on its next request.

### Local discovery and access

The optional HTTP listener is off until you enable it. Loopback
(`127.0.0.1` by default) keeps it on Homebridge’s host. To reach it from
another device, set **Local service address** to a private IPv4 address
on the Homebridge host. Enter the numeric address and port on each client.
The plugin makes no discovery announcements for the HTTP listener. Apple
Home discovers the child bridge separately through Homebridge.

**LAN access uses unencrypted HTTP. Anyone who can see the traffic can read
your keys and tank data.** Use a trusted network and keep the listener off
the public internet.

| Who | What they can reach |
| --- | --- |
| Anyone who can reach the configured address and port | Dashboard sign-in page, its static assets, and `GET /presentation`. |
| Household key holder | `GET /tank.json`, the Shortcut reading with its source, age, and sentence. |
| Owner key holder | Dashboard telemetry (`GET /state.json` or `/state`), `GET /sentence`, the 15 read-only tools at `POST /mcp`, `GET /audit.json`, and `GET /tank.json` for existing Shortcuts. |
| Authorized Homebridge settings user | Generate, list, and revoke household keys and change the owner key. |
| Paired Apple Home client | HomeKit readings through the child bridge pairing. |

Protected HTTP routes accept keys in the `Authorization` header. The
listener requires its configured address and port in Host, and a matching
origin when a browser sends one.

Each listener uses one-minute rate windows. The owner gets 120 protected
requests per window. Household keys get 12 tank requests each, with a shared
limit of 120 per window. After 30 failed authorization attempts in a window,
further failed attempts get rate-limited. The listener returns HTTP 429 with
`Retry-After` in seconds. MCP also allows up to four concurrent requests.
Queries use the plugin’s existing read state and polling schedule.

The owner can read the latest 128 query events from `GET /audit.json`, oldest
first. This in-memory log resets when the listener restarts. It records UTC
time, route, access scope, the household key ID where applicable, known MCP
tool names, and HTTP status once sent. The end of each key ID appears next
to the key name in settings. The audit omits request arguments,
keys, IP addresses, payloads, and traffic rejected by the rate limiter.

### Rotate the owner key

In Homebridge plugin settings, open **Local app, agents, and Siri**, click
**Generate owner key**, and use **Show key** to copy it. Save, then restart
the Harvest Pod child bridge. Update the dashboard and each MCP client with
the new key. The old key stops working at restart. Existing household keys
and Apple Home pairing continue to work. Move any Shortcut still using the
old owner key to a household key.

## Ask in plain English

| You ask | Tool |
| --- | --- |
| "How much hot water is there?" | `tank_state` |
| "Is the hot water hot right now?" | `hot_water_now` |
| "Is the heat pump running?" | `heat_pump_state` |
| "What's the house asking for?" | `house_calls` |
| "Was the house warm when we woke up?" | `last_night_recovery` |
| "Show me the Pod's energy report." | `energy_report` |
| "What did heating cost in November?" | `cost_truth` |
| "When did we use hot water today?" | `flow_events` |
| "What schedule is it on?" | `schedule_read` |
| "Is everything ok?" | `system_health` |
| "Can we all shower tonight?" | `showers_available` |
| "Does the flow look like a shower?" | `shower_in_progress` |
| "Is the hot water running?" | `hot_water_running` |
| "Will it last until midnight?" | `will_it_last` |
| "When will it be full?" | `time_to_full` |

Harv gives a sentence alongside the source and available measurements.
A trickle counts as flow. Harv infers use at 0.3 gallons per minute or more.
Flow can suggest a shower or bath, but it cannot identify who used the water.

For planned use and shower counts, Harv first sets aside the Pod's reserve.
If that reading is missing, Harv assumes 60 gallons. Set `reserveGallons`
to override the estimate locally, including zero. Set `galPerShower` and
`galPerBath` to positive amounts for your household. They default to 10
and 30 US gallons of 110 °F equivalent hot water. A shared bath uses one fill.
Choose an amount that reflects your usual shower length and temperature.

Harv is less certain with an assumed reserve or a reading at least five
minutes old. After 15 minutes or without a gallon reading, Harv withholds
the estimate. Historical reports use their own evidence and time ranges.

## Hot-water safety and failure messages

The Legionella storage floor is **140 °F (60 °C)**. Keep stored hot water
above it. The scald ceiling for mixed water at fixtures is **120 °F
(49 °C)**, and water can still burn at that temperature. Monitor both
temperatures as separate readings. [Safety and failure modes](docs/SAFETY-AND-FAILURE-MODES.md)

## Troubleshooting

**Homebridge can't reach my Pod.** Check the Pod in your router's device
list, enter its current local address with no path or password, and click
**Test Connection**. If the address keeps changing, reserve it in your
router.

**It drops when the mesh moves the Pod to another node.** Compare drop
times in the Homebridge log with your mesh's roaming history. Pin the Pod
to a nearby node with a steady signal if your router allows it. Ethernet
works too. This one bit us; the fix was a node 15 feet from the Pod.

**The numbers haven't changed.** Check the age beside the vessel. A repeat
of the same reading keeps its original observation time. HomeKit resumes
readings when fresh data comes back.

**Charge over 100% in the source data.** Equivalent gallons can exceed the
reference capacity; the displayed charge caps at 100%.

## FAQ

**Why does Thermal Battery say "Not Supported"?** Apple Home does that to
a standalone battery service. Tank Temp's details show the same charge.

**Liters and Celsius?** HomeKit temperatures follow your Home app's units.
The dashboard and agent answers use gallons and Fahrenheit for now.

**Why no forecast for tonight?** "Will it last?" needs usable readings
from at least three of the last seven evenings. Native Pod records up to
31 days of observations in Homebridge storage. A new installation needs
time to collect enough readings.

**When will the tank be full?** Estimated from recent measurements
of charging runs. Full means 98% unrounded charge.

## Privacy

No analytics, no cloud, no accounts. The plugin talks to your Pod and,
only if you enable it, serves your own devices on your own network.

## Building and contributing

MIT license. [Contributing guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md)

**O'Leary Good, LLC**
