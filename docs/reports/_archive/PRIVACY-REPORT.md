---
title: "Privacy review of Harvest Pod 1.1.3 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Privacy review of Harvest Pod 1.1.3”."
---

# Privacy review of Harvest Pod 1.1.3

Reviewed main at `bee9d14` on Linux with Node 24.22.3 and the workspace lockfile.
**Only the configured fake Pod and enabled HTTP listener appeared in the trace.**
I found no built-in reporting destination. This is evidence for the plugin and
the paths exercised below. It cannot establish that all traffic stays in a home.

**Finding — hostname resolution.** Native mode validates the spelling of a
hostname before fetch. The system resolver can send queries off the LAN,
apply a search suffix or return a public address. The plugin does not check
the resolved address. Use a numeric private address and enforce egress limits
on the host or router if confinement matters. A local address alone also
cannot rule out forwarding, proxies or remote clients.

## Shipped call sites

Scope follows `stagePackage` in `scripts/pack-local.mjs`. Paths below start
under `packages/`. I checked the core, Homebridge plugin, settings and browser
assets, and MCP for network imports, request calls, URLs, resource loads,
listeners and socket use. The fake Pod, tests and build scripts do not ship.

| Site | Destination and trigger |
| --- | --- |
| `core/native.mjs:10–23,52–65` | The single native request function defaults to fetch. GET uses the configured origin, HTTP by default or explicit HTTP/S and optional port. No credentials or redirects. It accepts loopback, private and link-local IPv4, IPv6 loopback, ULA and link-local literals, single labels and one label under .local or .home.arpa. Paths beyond root, user info, queries and fragments are disallowed. See DNS caveat above. |
| `homebridge/index.mjs:41–50,53–79` and `core/index.mjs` | Startup and scheduled refresh use that transport. Logger mode opens the configured read-only SQLite file instead. No logger service connection. |
| `homebridge/homebridge-ui/server.js:14–36` | Settings preview refreshes the submitted Pod or database, even before saving. Dashboard fetches GET /state.json with the owner key only for an enabled, validated listener. HTTP to its numeric host and port, redirects rejected. This checks config, not the identity of the process listening there. |
| `homebridge/http.mjs:17–25,32–100` | One opt-in HTTP server for dashboard, REST, Siri and MCP. Defaults to 127.0.0.1 port 8932. Allows loopback or private IPv4 and ports 1024–65535 in platform config. Host and Origin checked. Assets and /presentation are public, state, sentence, tank and MCP require the key. Replies go to callers. HTTP is unencrypted. |
| `mcp/index.mjs:10–29`, `mcp/tools.mjs` | Server.connect attaches the SDK transport to the incoming /mcp request. No separate socket or agent callback. schedule_read can invoke native settings on the same Pod. History and paired evidence use state or files. |
| `homebridge/homebridge-ui/public/dashboard.js:141–286`, `public/index.html` in the same UI | Standalone fetches /presentation and authenticated /state.json relative to the page origin. Script, CSS and images are relative. The shipped server sets a self-only connection policy. SVG namespace and displayed Siri URL cause no request. Embedded mode uses Homebridge configuration and request APIs. Server handlers use parent IPC. Presentation, new key and pairing use local data, randomness and QR rendering. |

Native route allowlist and successful fixture request counts follow. The first
four routes run for each poll and preview. The last is the schedule tool.

| GET route | Requests |
| --- | ---: |
| `/api/installer-data` | 3 |
| `/api/properties` | 3 |
| `/get-system-profile` | 3 |
| `/get-software-status` | 3 |
| `/charging-evaluator?api_path=/api/v1/settings/tou-rate` | 1 |

No direct DNS queries, HTTPS client imports, raw TCP/UDP or WebSocket calls
were found in plugin code. The two node:net imports validate addresses.
Homebridge handles HomeKit and discovery. Documentation is a separate
surface. Rendering README badges can load images from img.shields.io.

## Runtime evidence

Reproduce from the checkout with strace installed. Port numbers vary.
The tracer follows children and suppresses string payloads.

```sh
npm ci --ignore-scripts --no-audit --no-fund
mkdir -p .local-build
strace -f -e trace=connect,bind,listen,sendto,sendmsg,sendmmsg -s 0 \
  -o .local-build/trace node --test test/privacy.mjs
grep -E 'connect\(|AF_INET|send(to|msg|mmsg)\(' .local-build/trace
```

The fixture started HarvestPodPlatform with Homebridge 2.5.1's API in
process, a fake Pod and disposable settings storage. It waited for two
successful polls five seconds apart, forked the settings server and checked
/preview and /dashboard over IPC. The driver read /presentation, /state.json,
/tank.json and /sentence, initialized MCP, listed 15 tools and called
tank_state and schedule_read. All assertions passed.

| Observed TCP destination | connect attempts by caller |
| --- | --- |
| 127.0.0.1 port 36439, fake Pod | 4 platform, 2 settings child |
| 127.0.0.1 port 35677, enabled listener | 1 settings child, 4 REST/MCP driver |

These are socket attempts, with reuse across requests. All binds were
loopback, including the driver's temporary port probe. No other connect,
sendto, sendmsg or sendmmsg destinations appeared. Numeric HTTP exercised
neither hostname lookup nor TLS. This run excludes a browser, a paired
bridge, external clients, package installation, the Pod's own traffic and
other host processes. The driver shares the platform process. Caller roles
there are attributed by destination and code path.

## Dependency review

The Homebridge manifest has two dependencies. Packaging merges a third
from MCP. I checked installed manifests and runtime sources for install
hooks, telemetry, analytics and networking. None of the three declares
preinstall, install or postinstall. No automatic reporting path was found.

| Locked direct package | Evidence |
| --- | --- |
| @homebridge/plugin-ui-utils 2.3.1 | Server dispatches parent messages and sends replies over process IPC. The npm URL in the UI mock is metadata. prepublishOnly is a maintainer hook. |
| qrcode 1.5.4 | Pairing renders locally to a data URL. No remote QR service. Legacy prepublish runs a Rollup build in source workflows. |
| @modelcontextprotocol/sdk 1.32.2 | Reviewed server and shared Streamable HTTP paths. Client and example code can initiate requests. The plugin uses the server adapter. prepack and spec fetching are development tasks. |

The lockfile's four hasInstallScript entries are dev-only. Dependency
installation used scripts disabled. This review does not certify every
transitive code path or future resolutions in a consumer install.

## Verification and proposed README wording

`npm run test:coverage` passed 48/48 with 93.49% lines and 89.89% branches
(floors 86% and 83%). The separate trace fixture passed. `npm run test:canary`
passed 9/9 using HARVEST_CANARY_DB pointing at a synthetic loggerFixture
with two rows five minutes apart, draws 2 and 1 and initial power 500.
No household database or live installation was used.

README already advises a trusted network and makes no unconditional
confinement claim. Leave it unchanged. Proposed text for review follows.

> In a test with a simulated Pod, the plugin and settings server contacted
> only the configured Pod and the local listener we enabled. Logger mode
> reads a SQLite file. We found no automatic reporting to a third party.
> Hostnames use your system resolver. For tighter control, use a private
> numeric Pod address and keep the optional HTTP listener on loopback.
> Apps and agents with your key can read and forward data. Homebridge,
> your Pod and connected services have their own network behavior.
