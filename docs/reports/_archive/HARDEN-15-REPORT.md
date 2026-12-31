---
title: "HARDEN 15 review | Harv archive"
description: "Archived Harvest Pod engineering report covering “HARDEN 15 review”."
---

# HARDEN 15 review

December 17 review lane · branch `harden-15` · fetched main and tag
`v1.5.3` at `26b8117`. Scope is the repository and disposable fixtures.
No runtime, pairing, installed configuration or Pod changes.

## MCP exposure

- `packages/homebridge/index.mjs` checks strict opt-in and validates the
  endpoint before starting the sole production listener in `http.mjs`.
  Default localhost is 127.0.0.1 port 8932. Numeric loopback and private
  IPv4 are allowed. No wildcard, DNS, IPv6 or public bind. Production
  ports are 1024–65535. The lower-level server permits ephemeral port zero
  for tests. Missing or invalid owner tokens prevent startup (32–256
  characters, letters, digits or `_.~-`). Generate a random key in settings.
- `http.mjs` checks Host and browser Origin before serving even public
  assets. Public files, styles and presentation carry no readings.
  Owner authorization compares SHA-256 digests in constant time before
  MCP dispatch. [Security policy](../../../SECURITY.md#trust-boundaries) lists
  each protected route. Corrected its omission of the household glance.
  `household-keys.mjs` checks a distinct token format against a revocable
  SQLite fingerprint on each scoped GET. Store failure grants no access.
- `query-access.mjs` applies fixed-window limits and keeps a bounded
  in-memory audit. `packages/mcp/index.mjs` and `request.mjs` handle
  authenticated POSTs only, with four concurrent requests and a 64 KiB
  body limit. The SDK handler relies on the outer HTTP gate. No separate
  MCP socket. LAN HTTP still exposes bearer tokens to observers.
- `homebridge-ui/server.js` manages keys and pairing via Homebridge IPC.
  `reads.mjs` checks the enabled endpoint and local interfaces before
  forwarding owner authorization and rejects redirects. Dashboard JS uses
  the owner key and the PWA uses a household key. Protect Homebridge admin
  access. The fake Pod and HA port probe do not serve MCP. The remote
  pilot relay in `test/fixtures/remote-pilot.mjs` uses ephemeral loopback,
  simulated consent and separate scoped grants. No hosted path was tested.

## Documentation and evidence

Reviewed the 17 uppercase guides. [Pages index](../../../docs/index.md) leads with
owner tasks, separates reference and proposed work, and archives early
builder prompts. Historical verification stays at its linked URL with
its original build scope. Added the [breakage playbook](../../../docs/FIRMWARE-API-BREAKAGE.md).
Synced stale version copy and the workspace lock entry to the package.
No dependency resolution changed.

README, Pages, demo and both agent indexes label synthetic examples.
[TOKENS-REPORT](../../archive/TOKENS-REPORT.md) identifies the logger screenshot.
[Demo source](../../../docs/demo.md) shows the slider math and labels the video.
The video and external Sites demo are illustrations. No external service,
live household, Apple client, deployed Pages build or spoken response was
verified here. The 20 registered read-only tools are distinct from the
25 acceptance questions.

## Local checks

Linux, Node 24.22.3. `npm run test:coverage` passed 185/185 with 98.07%
line and 96.80% branch coverage. Added endpoint validation cases in
`test/security.test.mjs`. Credentials, PWA, MCP, log redaction, failure
honesty and disposable child bridge tests cover scope, revocation,
stale faults, recovery and pairing continuity.

`npm run check:docs` and `npm run check:consistency` passed. Added the
exact GitHub Discussions route to the link checker and its fixture.
The packaged README links to repository-only guides on GitHub so the npm
file list stays unchanged. `node --test test/pack.test.mjs` passed.
`node --test test/privacy.mjs` passed both fixture checks without a
socket tracer. A local pattern scan covered the staged changes and the
synthetic log sample. This is a limited check, separate from release CI.
