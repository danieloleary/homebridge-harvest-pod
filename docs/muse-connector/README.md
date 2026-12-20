---
title: "Harv for Muse | Staged synthetic connector"
description: "Review and rehearse the staged Harv custom connector using two synthetic installations."
published: false
---

# Harv for Muse

![Harv, the smiling glass Thermal Battery](harv.png)

Ask about hot water, the Thermal Battery, the heat pump and recent observations.
Harv has 21 read-only tools. This is a **staged synthetic connector package**
for review by Muse. Household enrollment is closed. The package uses the
canonical Harv icon and the existing [Harv design language](../HARVEST-POD-DESIGN.md).

## Try the local synthetic demo

From the repository root on the supported Node.js version:

```sh
npm ci --ignore-scripts
node docs/muse-connector/demo.mjs
node --test test/muse-connector.test.mjs
```

The demo uses the actual shared Harv answer logic, a fixed synthetic clock
and two separate in-memory installations. Nothing listens on a port or
connects to a household. The display stream is labeled **Synthetic demo**;
the diagnostic event stream contains fixed event fields and no readings
or credentials.

| Step | Expected owner-facing result |
| --- | --- |
| Select Demo A and ask “How much hot water is there?” | 32%, about 48 US gallons equivalent at 110 °F, source synthetic, age zero |
| Add another installation, select Demo B, repeat | 74%, about 111 US gallons, source synthetic, age zero |
| Move the synthetic clock forward 16 minutes | Demo A stale, observed at the original UTC time, past-tense reading |
| Advance Demo A's observation | Demo A fresh, age zero at its new observation |
| Stop sharing Demo A, ask again | Connection needs attention |
| Select Demo B | Its own stale 74% reading remains visible; Demo A's withdrawal has no effect |

The complete test suite also calls every approved tool on both installations,
checks current zero flow versus unknown flow, dead/expired data, unavailable
vendor and paired reports, scope, offline denial, revocation and expiry.

## Submission inventory

| File | Purpose |
| --- | --- |
| [DESIGN.md](DESIGN.md) | Connector architecture, permissions, data flow, consent and second-household install design |
| [manifest.json](manifest.json) | Draft connector identity, exact origin, per-install vault binding, runtime, 21 allowed tools and file references |
| [schemas/tools.json](schemas/tools.json) | Snapshot of the 21 canonical tool definitions, including input and output JSON Schemas, titles, descriptions, utterances and read-only annotations |
| [schemas/request.json](schemas/request.json) | Closed JSON request envelope, with one argument schema per allowed tool |
| [schemas/response.json](schemas/response.json) | Synthetic result envelope; also validate against the called tool's output schema |
| [helper.mjs](helper.mjs) | Script entrypoint, input/response validation, fixed HTTPS request descriptor and deadline |
| [harv.png](harv.png) | Exact square export of the canonical Harv portrait |
| [demo.mjs](demo.mjs) | Offline, source-tree rehearsal with two installations and the shared telemetry model |
| [generate-schemas.mjs](generate-schemas.mjs) | Reproducible schema export from the actual local MCP catalog |
| [SECURITY.md](SECURITY.md) | Trust boundaries, security and privacy requirements, reporting and gate checklist |
| [ACCEPTANCE.md](ACCEPTANCE.md) | Client test card for the 25 original questions and additional flows |

To regenerate the schemas after an explicitly reviewed catalog change:

```sh
node docs/muse-connector/generate-schemas.mjs
node --test test/muse-connector.test.mjs
```

The generator fails on manifest/catalog name, order or read-only drift.
Tests compare the entire generated catalog against the wire definitions.
The helper uses the repository-pinned Ajv and ajv-formats versions specified
in the manifest. The demo uses the repo's core and MCP modules, so run the
rehearsal from the source tree with its lockfile.

## Map this package into Muse

The JSON manifest and JavaScript dispatcher interface are proposed
submission scaffolding based on the owner's Muse rules. Confirm the exact
import schema and script host ABI against the intended Muse build. The
example hostname `harv-demo.example.invalid` intentionally cannot resolve.
A separately reviewed synthetic-only named HTTPS host and its matching
manifest and transport allowlist are required for actual client validation.

Configure the trusted adapter for **Harv** with the named HTTPS destination,
POST route, generated tool descriptors and read-only hints. Create a
per-installation vault slot with surrogate name `harv_connector_bearer`.
The trusted Muse host binds that surrogate to the installation's private
credential and resolves it only at the outbound request. Configure the
trusted transport and the grant scope when instantiating the script, outside
model control. The helper does not have a secret-reading interface.

The adapter interface (JavaScript pseudocode for a trusted Muse host) is:

```js
import { createHelper } from './helper.mjs'

const harv = createHelper({
  request: installationBoundVaultHttpDispatcher,
  approvedTools: verifiedGrantToolNames,
})
const definitions = harv.listTools()
const answer = await harv.callTool('tank_state', {})
```

The actual Muse adapter owns both variables. It must make a bounded,
cancellable HTTPS request to the exact allowed host and path, resolve the
surrogate in the selected installation, set the private Authorization
Bearer header, enforce TLS/DNS/no redirects and return only
`{ status, contentType, body }`, where body is a bounded UTF-8 JSON string.
It must fail if a vault slot is missing. It must not expose its internal
credential, request headers, full errors or redirect target. The deadline
signal and response byte limit apply at the transport itself. The helper
also enforces the three-second deadline, 64 KiB limits and schema checks.

Example **synthetic** request body to the fixed endpoint:

```json
{"name":"tank_state","arguments":{}}
```

On HTTP 200 the body is `{"mode":"synthetic","result":{...}}`, where result
matches the named tool's complete outputSchema; preserve its sentence and
structured fields. A 401 means reconnect, 403 means scope denied, and
429/503 means busy. Other HTTP or transport failures give an unavailable
answer. There is no redirect, retry, arbitrary request tool or access to
the local Homebridge HTTP service. Each connector instance uses its own
grant and vault binding, with explicit instance selection in Muse.

For a second household follow the [install experience](DESIGN.md#installation-experience-for-a-second-household)
and [acceptance card](ACCEPTANCE.md). In a future approved real-household
flow, the owner enrolls separately through Harv's authenticated local
controls. Never paste an existing local owner key or Pod credential into Muse.

## Status

The offline demo and tests are the staged package's evidence. Actual Muse
import, TLS/vault behavior, hosted demo, real household enrollment and
submission require their respective review and approval. See
[security](SECURITY.md) and the repository's [Muse gates](../../AGENTS.md).
