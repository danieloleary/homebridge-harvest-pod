<p align="center">
  <img src="assets/logo.svg" alt="Harvest Pod logo" width="120" height="120">
</p>

<h1 align="center">Harvest Pod for Homebridge</h1>

<p align="center">Check your hot water in Apple Home.</p>

<p align="center">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · O'Leary Good, LLC</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3065A8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js%20tested-22%20%2F%2024%20%2F%2026-3C6E47" alt="Tested on Node.js 22, 24, and 26">
  <img src="https://img.shields.io/badge/Homebridge%20tested-2.5.1-5D488B" alt="Tested on Homebridge 2.5.1">
</p>

**Your thermal battery, beautifully visible.** The vessel shows charge,
equivalent gallons, and the age of the reading. This example uses synthetic
data.

**Ask your agent about the house.** How much hot water is there? Is the heat
pump running? Did hot water move while we were away? The Homebridge child
bridge hosts 15 read-only tools over the Model Context Protocol (MCP). Apple
Home, Siri, and the companion app read the same telemetry.

![Thermal Battery vessel at 32 percent charge and 49 equivalent gallons](docs/images/thermal-battery.png)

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
MCP from the child bridge process.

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
   entry with the [catalog](docs/HARVEST-POD-MCP-CATALOG.md) phrases,
   instrument fields and input schema. Add its name to the shared answer
   cases in `askTools` so the response keeps the source and observation time.
3. Exercise the rule in `test/brain.test.mjs` and the tool in
   `test/mcp.test.mjs`. Include stale data, missing fields and valid zeroes.

## Apple Home accessories

| Favorites order | Accessory | HomeKit service | What it shows |
| --- | --- | --- | --- |
| 1 | Thermal Battery | Battery | Charge percent. The low indicator starts below 25%. |
| 2 | Tank Temp | Temperature Sensor | Tank supply water at the Pod. |
| 3 | Hot Water Temp | Temperature Sensor | Mixed domestic hot water when the sensor is available. |
| 4 | Water Flow | Valve | `InUse` follows measured hot-water flow. |
| 5 | Heat Call | Contact Sensor | The thermostat is requesting heat. |
| 6 | Heat Pump | Read-only Status Switch | `On` means running. A write snaps back to the measured state. |

Keep all six accessories in one room, such as **Garage**. At pairing choose
that room, or assign it from **Accessory Settings > Room**. In Home, use
**More > Edit Home View** to put **Thermal Battery** first and arrange the
others in the table's order. Use the same Home view on a wall iPad. Apple
chooses the category icons and which tiles appear in **Climate**, **Water**,
Control Center, and Lock Screen on your device.
[Accessory presentation](docs/ACCESSORY-PRESENTATION.md) · [Apple Home layout](https://support.apple.com/en-md/guide/iphone/iph22d98bbca/ios) · [Apple Home room assignment](https://support.apple.com/guide/iphone/set-up-accessories-iph125110541/ios)

## Homebridge onboarding

1. In Homebridge, open Harvest Pod's **Child Bridge Config** and enable the
   child bridge. Preserve its identity and storage when upgrading.
2. In plugin settings, choose **Native Pod** for a directly reachable Pod.
   Enter its local address.
3. Click **Test Connection**. A current reading fills the
   vessel. Save the settings in Homebridge.
4. Apply the settings and restart the child bridge when prompted. In Apple
   Home, tap **Add Accessory** and scan the child bridge QR in plugin settings
   or Homebridge's pairing panel. Use the numeric code when scanning is
   unavailable. [Homebridge child bridges](https://github.com/homebridge/homebridge/wiki/Child-Bridges)

For a segmented network, choose **Segmented network** and point the plugin
at the local Harvest logger SQLite database using `dbPath`. The logger
collects data from the Pod's reachable segment. Homebridge opens the
database read-only and uses the same six accessories and freshness contract.
An observation more than 15 minutes old is **Stale**. Its source and age
remain visible in the app and MCP. HomeKit measurements fault while stale.

Homebridge polls every five minutes by default. Each failed poll doubles the
wait up to one hour. A successful read restores your usual interval. If you
already set `pollIntervalSeconds`, Homebridge keeps that setting.

Keep the Pod and optional app listener on a trusted local network, off the public internet.

## Open the app, connect an agent, or set up Siri

In **Local app, agents, and Siri**, enable local access and generate an owner
access key. Save the settings and apply them to the child bridge. Use the
loopback default for agents on the Homebridge computer. To use the app or
Siri from another device, set **Local service address** to the Homebridge
computer's address on a trusted private network.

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

1. In the app's **Siri** section, check the sentence preview and copy the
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

## Owner jobs

| Job | Evidence the owner should see |
| --- | --- |
| Know the tank at a glance | Charge, equivalent gallons, and reading age before showers, guests, or a trip. |
| Check water while away | Hot-water flow events during an owner-declared or clearly labeled inferred away window. |
| Grade morning recovery | Actual room temperatures against paired morning targets, with climate context. |
| See the evening coast | Temperature change and heating duty during the peak-price window. |
| Price warmer evenings | The cost of a warmer setpoint using draw times and the home's tariff. |

The companion dashboard covers the Harvest Pod instruments. The Home Palantir
uses the same presentation for its planned map and scorecard.
[Scorecard definitions](docs/SCORECARD.md)

## Ask in plain English

This build exposes the first 15 Ask tools below. The other entries describe
planned work. `flow_events`, `will_it_last` and `time_to_full` use logger history.
`last_night_recovery` and `cost_truth` use a paired analysis export.
`energy_report`, full optimization intervals, and reserve report
unavailable pending the vendor response contracts.
[Paired export format](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/PAIRED-ANALYSIS.md)

| Human says | MCP tool |
| --- | --- |
| "How much hot water is there?" / "Can we all shower tonight?" | `tank_state` |
| "Is the hot water hot right now?" / "Is someone in the shower?" | `hot_water_now` |
| "Is the heat pump running?" / "What's it drawing?" | `heat_pump_state` |
| "What's the house asking for, and how's the Pod handling it?" | `house_calls` |
| "Was the house warm when we woke up?" | `last_night_recovery` |
| "Show me the Pod's energy report for last month." | `energy_report` |
| "What did heating actually cost us in November?" | `cost_truth` |
| "When did we use hot water today?" / "How long was that shower?" | `flow_events` |
| "What schedule is it on, and how much hot water is it holding back?" | `schedule_read` |
| "Is everything ok with the system?" | `system_health` |
| "How many showers could I take?" / "Can we do a bath and showers tonight?" / "How many baths are left?" | `showers_available` |
| "Is someone in the shower?" | `shower_in_progress` |
| "Is the hot water running?" | `hot_water_running` |
| "Will it last until the next cheap charge?" | `will_it_last` |
| "How long is it going to take to refill the tank?" | `time_to_full` |
| "How's our morning warm-up doing this winter?" | `recovery_grade` |
| "How do we hold up through the expensive hours?" | `coast_grade` |
| "How much cooling did the night air give us free?" | `free_cooling_share` |
| "Is the time-of-use shifting actually saving us anything?" | `shifting_value` |
| "Are we using more than last month, weather aside?" | `compare_periods` |
| "Anything weird going on with the system?" | `anomaly_scan` |
| "Are we running when the grid is clean?" | `carbon_mix` |
| "What if we raised the morning target a degree?" | `what_if` |
| "Watch the house while we're away. Water moving means trouble." | `away_watch` |
| "Give me the one-line house brief with my morning news." | `morning_brief` |
| "Did a firmware update change anything under us?" | `drift_check` |
| "Cold night coming. Are we ready?" | `freeze_guard` |
| "Six guests this weekend. Will the hot water hold?" | `guest_ready` |
| "Heat extra water before everyone gets home." | `boost_hot_water` |
| "Keep more hot water in reserve from now on." | `set_reserve` |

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
  [Verification checklist](docs/HOMEBRIDGE-VERIFICATION.md)

## Source and builder references

| Path | Purpose |
| --- | --- |
| [Core](packages/core/package.json) | Shared native and logger transports, normalization, and freshness. |
| [Homebridge](packages/homebridge/package.json) | Dynamic child bridge, settings, and the local MCP host process. |
| [MCP](packages/mcp/package.json) | Owner-local tool definitions over the shared core. |
| [Fake Pod](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/fake-pod/README.md) | Runnable server and smoke tests in the source repository. |
| [Docs index](llms.txt) | Evidence, design, tool catalog, and prompts for builders. |

[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Design language](docs/HARVEST-POD-DESIGN.md) · [Design tokens](design-tokens.json) · [MIT license](LICENSE)

**O'Leary Good, LLC**
