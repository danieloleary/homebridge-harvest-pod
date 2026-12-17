<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="120" height="120">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>

<p align="center">Check your hot water in Apple Home.</p>

<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · O'Leary Good, LLC</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3065A8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js%20CI-22%20%2F%2024%20%2F%2026-3C6E47" alt="CI matrix for Node.js 22, 24, and 26">
  <img src="https://img.shields.io/badge/Homebridge%20tested-2.5.1-5D488B" alt="Tested on Homebridge 2.5.1">
</p>

**How much hot water is left?** The local dashboard shows charge,
equivalent gallons and how old the reading is. With local access enabled,
your Homebridge child bridge also offers 15 read-only tools over the Model
Context Protocol (MCP). Ask your agent whether the heat pump is running
or how many showers you can plan for.

![Synthetic logger example showing 32% charge and 49 equivalent gallons](docs/images/thermal-battery.png)

*Dashboard preview with synthetic data.*

[Troubleshooting](#troubleshooting) · [FAQ](#faq)

[Harvest Thermal](https://www.harvest-thermal.com/) · [Companion app design](https://danieloleary.github.io/homebridge-harvest-pod/app-design.html)

## Thank you, Harvest

This plugin exists because the [Harvest](https://www.harvest-thermal.com/) team built a remarkable piece of tech and then treated a customer like a partner. When our Pod dropped off WiFi, their support told us exactly what was wrong and exactly how to keep the Pod happy, and asked us to make this plugin a better citizen of their system. We did, and it is better for it. If you are here because you own a Harvest, you already know. If you are thinking about one: it is the smartest device in our house, and this family is a happy customer.

## Install Harvest Pod

Use Homebridge 2.5.1 or later in the 2.x series and Node.js 22.23.4, 24.22.2,
or 26.13.0 or later within the corresponding major version. In Homebridge
UI, open **Plugins**, search for `homebridge-harvest-pod`, and select
**Install**. Follow the [pairing and setup steps](#homebridge-onboarding).

## Build from source

From the repository checkout, install the workspace dependencies, run the
fixture tests, and pack the release artifact.

```sh
npm ci
npm test
npm run pack:local
```

The tarball lands in `.local-build`. It includes the shared core and MCP
implementation. Homebridge loads both from the plugin package and serves
MCP from the child bridge process when local access is enabled.

In the workspace, run `npm run fake-pod -- --scenario normal` to serve the
synthetic routes on loopback.
[Fake Pod routes and scenarios](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/fake-pod/README.md)

## Contributing a read-only tool

After `npm ci`, run `npm test` for the fixtures or `npm run test:coverage`
for the same suite with coverage floors. Both use synthetic data and run
without a Pod. For a focused example, run `node --test test/brain.test.mjs`.

Follow `showers_available` from the tank to the owner. In
[`packages/core`](packages/core/index.mjs), `podState` holds the observation
from either transport. [`ownerAnswers`](packages/core/answers.mjs) turns it
into estimates and sentences. [Homebridge](packages/homebridge/index.mjs)
owns the polling loop. HomeKit reads measurements from that state, while
REST and MCP can serve the same answer without polling again.

1. For a new shared question, add the rule and sentence to `ownerAnswers`.
   Its key also selects the answer at `/sentence?question=…`.
2. In [`packages/mcp/tools.mjs`](packages/mcp/tools.mjs), add a `makeTool`
   entry with the [catalog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-CATALOG.md)
   phrases, instrument fields and input schema. Add its name to the shared answer
   cases in `askTools` so the response keeps the source and observation time.
3. Exercise the rule in `test/brain.test.mjs` and the tool in
   `test/mcp.test.mjs`. Include stale data, missing fields and valid zeroes.

## Apple Home accessories

| Suggested order | Accessory | HomeKit service | What it shows |
| --- | --- | --- | --- |
| 1 | Thermal Battery | Battery | Charge percent. The low indicator starts below 25%. |
| 2 | Tank Temp | Temperature Sensor | Tank supply temperature and charge in details. |
| 3 | Hot Water Temp | Temperature Sensor | Mixed domestic hot water when the sensor is available. |
| 4 | Water Flow | Valve | `InUse` follows measured hot-water flow. |
| 5 | Heat Call | Contact Sensor | Open means the thermostat is requesting heat. |
| 6 | Heat Pump | Read-only Status Switch | `On` means measured draw exceeds 100 W. A write snaps back to the measured state. |

Keep the accessories in one room, such as **Garage**. Choose the room
at pairing or in **Accessory Settings > Room**. Apple Home decides which
services get tiles. If **Thermal Battery** says **Not Supported**, look in
**Tank Temp** details for charge. You can also put the local dashboard
on a wall iPad.

[Accessory presentation](docs/ACCESSORY-PRESENTATION.md) · [Apple Home layout](https://support.apple.com/en-md/guide/iphone/iph22d98bbca/ios) · [Apple Home room assignment](https://support.apple.com/guide/iphone/set-up-accessories-iph125110541/ios)

## Homebridge onboarding

1. In Homebridge, open Harvest Pod's **Child Bridge Config** and enable the
   child bridge. Preserve its identity and storage when upgrading.
2. In plugin settings, choose **Native Pod** for a directly reachable Pod.
   Enter its local address.
3. Click **Test Connection**. Check the source and age in the
   preview. Save the settings in Homebridge.
4. Apply the settings and restart the child bridge when prompted. In Apple
   Home, tap **Add Accessory** and scan the child bridge QR in plugin settings
   or Homebridge's pairing panel. Use the numeric code when scanning is
   unavailable. [Homebridge child bridges](https://github.com/homebridge/homebridge/wiki/Child-Bridges)

For a segmented network, choose **Segmented network** and point the plugin
at the local Harvest logger SQLite database using an absolute path (`dbPath`). The logger
collects data from the Pod's reachable segment. Homebridge opens the
database read-only and uses the same six accessories and freshness contract.
An observation more than 15 minutes old is **Stale**. Its source and age
remain visible in the app and MCP. HomeKit measurements fault while stale.

Homebridge polls every five minutes by default. A failed or empty poll doubles
the wait up to one hour. A usable observation restores your usual interval.
Set `pollIntervalSeconds` to a whole number from 300 to 3600 for Native Pod
or from 5 to 3600 for the local logger. Values outside your transport's range
use the five-minute default.

Keep the Pod and optional app listener on a trusted local network, off the public internet.

## Open the app, connect an agent, or set up Siri

In **Local app, agents, and Siri**, enable local access and generate an owner
access key. Save the settings and apply them to the child bridge. Use the
loopback default for agents on the Homebridge computer. To use the app or
Siri from another device, set **Local service address** to the Homebridge
computer's private IPv4 address. Replace `127.0.0.1` in
the examples below with that address and use your configured port. HTTP sends
the key in clear text. Keep the listener private.

- Open `http://127.0.0.1:8932/` on the Homebridge computer and enter your
  owner access key. The app opens on the vessel with the quiet instruments
  underneath. The same view appears in the plugin settings.
- For Muse or another Streamable HTTP MCP client, use
  `http://127.0.0.1:8932/mcp` and send `Authorization: Bearer OWNER_ACCESS_KEY`.
  For Codex, use the configuration below and set the environment variable to
  your key. Use a trusted encrypted connection if traffic leaves your host
  or private network.
  [MCP transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

```toml
[mcp_servers.harvest_pod]
url = "http://127.0.0.1:8932/mcp"
bearer_token_env_var = "HARVEST_OWNER_ACCESS_KEY"
```

### Make a Shortcut speak the tank state

1. Check the sentence below the vessel. In **Siri**, copy the
   displayed `/tank.json` endpoint. Use an address your phone can reach.
2. In Shortcuts, add **URL**, then add **Get Contents of URL** using GET.
   Add an `Authorization` header with `Bearer`, a space, and your key.
3. Add **Get Dictionary Value**. Set the key to `sentence`. Then add **Speak
   Text** and select the returned value.
4. Name and run the shortcut “How much hot water is there?” Share it from
   Shortcuts with family members you trust with the embedded key. Each
   recipient can rename it to their own phrase.

Use **Planned hot water use** to get a readiness judgment against your own
expected draw. The Shortcut, paired Apple Home phrasing, and family sharing
still need Apple device evidence.

## Troubleshooting

### Homebridge can't reach my Pod

Check that the Pod is online in your router's device list. In **Native Pod**,
enter its current local address without a page path or password. Click
**Test Connection** in Homebridge. A phone on another network can give you
a different result. If the address keeps changing, reserve it in your router.
If the two devices are deliberately on separate networks, use the
[logger setup](#homebridge-onboarding). Check that Homebridge can read the
database and the logger is still adding readings.

### The connection drops when the mesh hands the Pod to another node

Compare the drop times in the Homebridge log with the mesh's roaming
history. If they line up, try setting a preferred node for the Pod with a
steady signal, if your router allows it. Test again and watch for a newer
reading. The next automatic retry can take up to an hour after repeated failures.

### The numbers haven't changed

If you see **Preview**, choose **Back to live**. Check the age beside the
vessel. A new reading can have the same numbers. Reading the same timestamp
again never resets the clock. After more than 15 minutes the dashboard marks
the reading **Stale** and HomeKit reports a communication error. Check the
Pod connection or the newest logger timestamp. A fresh observation clears
the fault. You can leave the bridge paired.

### My tank says more than 100% in the source data

Charge compares available hot water with a reference capacity. Equivalent
gallons can exceed that reference. Native Pod caps the displayed charge at
100%. If the logger sends an invalid percentage, the plugin uses valid
gallons and an assumed capacity of 218.96 equivalent gallons to calculate
charge, capped at 100%. When charge is unavailable, the dashboard shows a
dash. Check the source and timestamp before comparing readings.

## FAQ

### Why does Thermal Battery say “Not Supported” in Apple Home?

Home can show that label for a battery on its own. Open **Tank Temp** in
your Pod's room and look in its details for the same battery percentage.
The label alone doesn't mean the Pod is offline. For gallons, use the dashboard.

### What should I ask Siri?

Try “What's the tank temperature?”, “What's the hot water temperature?” or
“Is the heat pump on?” For heating demand, try “Is Heat Call open?” Open
means the house is asking for heat. Use your names in Home if you renamed
anything. Upgrades keep existing names.

For charge and gallons together, run the [Shortcut](#make-a-shortcut-speak-the-tank-state)
once and ask for it by name, “How much hot water is there?” Siri may not
understand that question from the battery service alone.

### Can I use liters and Celsius?

HomeKit gets both temperatures in Celsius. Your Home app controls how it
displays them. Water Flow shows activity and the battery shows percent.
The dashboard, settings, Shortcut summary and agent answers use US gallons,
gallons per minute (gpm) and Fahrenheit even outside the US. There's no
metric switch for those surfaces. Enter planned use, shower size and reserve
in equivalent US gallons. These estimate how much hot water you could use
at 110 °F, which can differ from the physical size of the tank.

### Why won't I get a forecast for tonight?

“Will it last?” needs a fresh gallon reading and at least **three of the
last seven evenings** in the logger. Native Pod alone has no evening history.
Each evening runs from 4 pm to midnight Pacific. At least 85% must be covered
with no gap longer than 45 minutes. Check that the logger keeps recording
flow, even when it's zero. Partial evenings are flagged.

The forecast assumes PG&E EV2-A. From midnight to 3 pm Pacific it tells you
the cheap window is already open. Otherwise it estimates whether you'll
keep your reserve until midnight, assuming similar use and leaving out
space heating and standby losses.

### When will the tank be full?

**Refill time is estimated.** The logger needs at least one charging run
lasting ten minutes or more with a net gain in the last week. The estimate
uses the total gallons gained divided by the total time across those runs.
If charging hasn't started, the minutes count from when it starts.
The plugin treats the tank as full when its unrounded charge reaches 98%.

## Ask in plain English

With local access enabled, the following 15 tools are registered.
`flow_events`, `will_it_last` and `time_to_full` use logger history.
`last_night_recovery` and `cost_truth` use a paired analysis export.
`energy_report`, schedule intervals and the reserve in `schedule_read` are
unavailable. Shower estimates use your override, the Pod reserve when
available, or a fallback of 60 equivalent gallons.
[Paired export format](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/PAIRED-ANALYSIS.md)

| Human says | MCP tool |
| --- | --- |
| "How much hot water is there?" | `tank_state` |
| "Is the hot water hot right now?" | `hot_water_now` |
| "Is the heat pump running?" / "What's it drawing?" | `heat_pump_state` |
| "What's the house asking for, and how's the Pod handling it?" | `house_calls` |
| "Was the house warm when we woke up?" | `last_night_recovery` |
| "Show me the Pod's energy report for last month." | `energy_report` |
| "What did heating actually cost us in November?" | `cost_truth` |
| "When did we use hot water today?" / "How long was that shower?" | `flow_events` |
| "What schedule is it on, and how much hot water is it holding back?" | `schedule_read` |
| "Is everything ok with the system?" | `system_health` |
| "Can we all shower tonight?" / "Can we do a bath and showers tonight?" / "How many baths are left?" | `showers_available` |
| "Does the flow look like a shower?" | `shower_in_progress` |
| "Is the hot water running?" | `hot_water_running` |
| "Will it last until the next cheap charge?" | `will_it_last` |
| "What’s the estimated refill time?" | `time_to_full` |

Flow can suggest a shower or bath. It can't identify who used the water.
For a past trip, ask for flow events over those dates. Automatic away
alerts, seasonal grades, cost projections and controls are plans in the
[tool catalog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MCP-CATALOG.md)
and [scorecard](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/SCORECARD.md).

## Compatibility

### What works today

The release suite verifies software HomeKit pairing, accessory identity
across restarts and reinstalls, stale faults, and recovery on a disposable
Homebridge 2.5.1 child bridge. Tests use a loopback Pod and a
read-only SQLite logger fixture and cover the dashboard, Siri response, and
owner-local Streamable HTTP. Local reads on hardware and Apple Home camera
pairing still need client evidence.

### What is a goal

- **Home Assistant.** The HomeKit Controller check is planned. Pair the
  Homebridge child bridge, read all six accessories, and check their
  dashboard presentation. Homebridge is the intended supported route.
- **Matter.** Evaluate the end-to-end route through a Home Assistant Matter
  bridge. Track Homebridge's Matter support. Native Matter via `matter.js`
  is a v2 goal.
- **Official Homebridge verification.** The dynamic child bridge, settings
  UI, pairing and identity continuity, stale fault and recovery, and clean
  structured log tests are release checks.
  [Verification checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOMEBRIDGE-VERIFICATION.md)

## Source and builder references

| Path | Purpose |
| --- | --- |
| [Core](packages/core/package.json) | Shared native and logger transports, normalization, and freshness. |
| [Homebridge](packages/homebridge/package.json) | Dynamic child bridge, settings, and the local MCP host process. |
| [MCP](packages/mcp/package.json) | Owner-local tool definitions over the shared core. |
| [Fake Pod](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/fake-pod/README.md) | Runnable server and smoke tests in the source repository. |
| [Docs index](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/llms.txt) | Evidence, design, tool catalog, and prompts for builders. |

[Master plan](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-MASTER-PLAN.md) · [Design language](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-DESIGN.md) · [Design tokens](design-tokens.json) · [MIT license](LICENSE)

**O'Leary Good, LLC**
