---
title: "How Harv reads a Harvest Pod | Repository guide"
description: "Trace a reading from Native Pod or a local logger database through the Homebridge child bridge to MCP, HomeKit and the dashboard."
---

# Repository guide

Every surface reads the same normalized observation. Native Pod is the default
transport. Logger-db reads a local SQLite database for segmented networks.
The native poller can use an app password for a local session. The session
stays in memory. Login and retry requests share the same cooldown as reads.
A logger can signal an auth fault using a failure row at or after the last measurement. Harv maps the
reason code to fixed wording and keeps raw logger errors private.
The child bridge owns the polling lifecycle and publishes HomeKit, MCP, REST,
and dashboard views of that state.

## Follow a reading

| Module | Responsibility |
| --- | --- |
| [`core/index.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/index.mjs) | Select a transport from saved settings. Native reads share a storage-backed cooldown between the settings process and bridge. |
| [`core/native.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/native.mjs) · [`core/logger-db.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/logger-db.mjs) | Read and decode endpoint responses or logger rows. The logger uses [`logger-snapshot.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/logger-snapshot.mjs) to keep snapshot I/O and WAL sidecars away from the source database. |
| [`core/model.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/model.mjs) | Normalize units, validate measurements, age the source observation and preserve unavailable fields separately from zero. |
| [`core/state.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/state.mjs) | Commit observations and history together, handle duplicate timestamps and clock resets, and serve cached answers. |
| [`core/answers.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/answers.mjs) | Compute owner answers with flow, history, forecast, refill and safety modules. [`core/speech.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/speech.mjs) formats quantities for speech. |
| [`core/telemetry-worker.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/telemetry-worker.mjs) · [`core/native-history.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/native-history.mjs) | Keep SQLite and historical calculations off the bridge event loop. [`core/history-range.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/history-range.mjs) validates shared query time bounds. |

The [`core/index.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/index.mjs) entry point exposes the existing integration API.

## Deliver a reading

| Module | Responsibility |
| --- | --- |
| [`homebridge/index.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/index.mjs) | Register the platform and start its lifecycle. [`polling.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/polling.mjs) owns scheduling, expiry and backoff. |
| [`core/presentation.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/presentation.mjs) · [`homebridge/accessories.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/accessories.mjs) | Keep the six accessory identities, service types, and instrument labels canonical. |
| [`homebridge/http.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/http.mjs) | Limit the local listener to authorized reads and explicitly allowed assets. `query-access.mjs` and `household-keys.mjs` manage request limits, auditing, and household scope. |
| [`homebridge/homebridge-ui/server.js`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/server.js) · [`public/index.html`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/index.html) | Homebridge settings, connection preview, pairing readback, dashboard and home-screen glance. |
| [`mcp/catalog.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/catalog.mjs) · [`mcp/contracts.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/contracts.mjs) | Define tool names, human questions, input and output schemas, instrument associations and units. |
| [`mcp/tools.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/tools.mjs) · [`mcp/index.mjs`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/index.mjs) | Dispatch questions against the shared state, shape answers, and serve the streamable HTTP MCP endpoint. |

The synthetic remote pilot stays in source (`mcp/remote-*` and
`homebridge/remote-connector.mjs`). Its enrollment is closed. The npm package
allowlist in [`scripts/pack-inventory.json`](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/scripts/pack-inventory.json) excludes those modules.

## Make a change

Read the [master plan](HARVEST-POD-MASTER-PLAN.md), [design language](HARVEST-POD-DESIGN.md),
[MCP catalog](HARVEST-POD-MCP-CATALOG.md), and [agent instructions](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/AGENTS.md).
Preserve the read-only route allowlist, source timestamps, accessory keys,
and child bridge identity. Keep installation details and raw captures private.

- Reproduce with the [fake Pod](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/fake-pod/README.md) or synthetic SQLite fixtures in `test/support.mjs`.
- Use `test/brain.test.mjs`, `test/mcp.test.mjs`, `test/polling.test.mjs`, `test/pi-logger.test.mjs`, `test/native-history.test.mjs`, and `test/failures.test.mjs` for decoding, analysis, and freshness. The disposable `test/child-bridge.test.mjs` checks pairing continuity and recovery.
- For UI changes, run `npm run test:ui` against fixture reads. Keep the existing Harv artwork and design tokens. Pages lives in `docs/`. After approved token changes, regenerate `docs/assets/tokens.css` with `node scripts/site-tokens.mjs`.
- Run `npm run test:coverage`, `npm run check:consistency`, `npm run check:docs`, and `npm run pack:local` from the repository root after `npm ci --ignore-scripts`.

See the [contributing guide](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md) and [maintainer checklist](MAINTENANCE.md)
for the remaining install, privacy, pairing, and release checks. Record each
result in its actual environment and keep live and release approvals separate.
