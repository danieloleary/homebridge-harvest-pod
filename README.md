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

| Accessory | Shows |
| --- | --- |
| Thermal Battery | Charge percent. Low below 25%. |
| Tank Temp | Tank temperature, plus charge in its details. |
| Hot Water Temp | Hot water temperature. |
| Water Flow | On while hot water is running. |
| Heat Call | Open while the thermostat asks for heat. |
| Heat Pump | On while the heat pump draws power. Read-only; a tap snaps back. |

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
3. Restart the child bridge when prompted. In Apple Home, tap
   **Add Accessory** and scan the QR code in plugin settings.

Pod on a different network segment than Homebridge? Choose
**Segmented network** and point the plugin at a local logger database
instead. Same accessories, same freshness rules.

Polling is every five minutes by default and never faster for a Native
Pod. Failed polls back off up to an hour. A reading older than 15 minutes
is marked **Stale** and HomeKit reports a fault until a fresh one lands.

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

Every answer carries Harv's plain-English sentence plus the numbers, the
source, and how old the reading is. Estimates say "estimated." Flow can
suggest a shower or a bath; it cannot tell who used the water.

## Troubleshooting

**Homebridge can't reach my Pod.** Check the Pod in your router's device
list, enter its current local address with no path or password, and click
**Test Connection**. If the address keeps changing, reserve it in your
router.

**It drops when the mesh moves the Pod to another node.** Compare drop
times in the Homebridge log with your mesh's roaming history. Pin the Pod
to a nearby node with a steady signal if your router allows it. Ethernet
works too. This one bit us; the fix was a node 15 feet from the Pod.

**The numbers haven't changed.** Check the age beside the vessel. After
15 minutes the reading is **Stale** and HomeKit faults until a fresh poll
lands. No re-pairing needed.

**Charge over 100% in the source data.** Equivalent gallons can exceed the
reference capacity; the displayed charge caps at 100%.

## FAQ

**Why does Thermal Battery say "Not Supported"?** Apple Home does that to
a standalone battery service. Tank Temp's details show the same charge.

**Liters and Celsius?** HomeKit temperatures follow your Home app's units.
The dashboard and agent answers use gallons and Fahrenheit for now.

**Why no forecast for tonight?** "Will it last?" needs a logger with at
least three of the last seven evenings recorded. Native Pod alone has no
evening history yet. That changes in 1.3.

**When will the tank be full?** Estimated from your logger's recent
charging runs. Full means 98% unrounded charge.

## Privacy

No analytics, no cloud, no accounts. The plugin talks to your Pod and,
only if you enable it, serves your own devices on your own network.

## Building and contributing

See [CONTRIBUTING.md](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md). MIT license.

**O'Leary Good, LLC**
