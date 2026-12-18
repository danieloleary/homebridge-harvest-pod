---
title: "Remote MCP pilot 15 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Remote MCP pilot 15”."
---

# Remote MCP pilot 15

**Verified locally with a synthetic Pod. Household connections remain blocked.** No public endpoint, deployment, compatibility claim or live installation change.

Branch `remote-pilot-15` starts at `034a6a0`, the fetched main and remote v1.4.2 tag. The [design](../../../docs/REMOTE-PILOT-15.md) specifies outbound-only transport and owner authorization. The [privacy and liability gate](../../../docs/REMOTE-PILOT-PRIVACY.md) covers occupancy inference, recipients, retention, deletion, incident response and approvals. The connection guide removes premature setup instructions.

## Local evidence

On Linux with Node 24.22.3 and UTC, install with `npm ci --ignore-scripts`. Run `node --test test/remote-pilot.test.mjs` to repeat the two synthetic tests.

* Discovery starts from an HTTP 401 challenge. Authorization uses S256 and a one-minute code. Tests reject wrong verifier, downgrade, redirect, client and resource substitution, replay, expiry, scope escalation and use at a second relay.
* A local SDK client initializes, lists and calls through the relay. The connector pulls work outbound and returns Harv's answer. Only the approved tool appears. Tank access cannot call history, derived leak reports or controls. An offline connector returns an error. Separate approval returns one synthetic draw. Revocation suppresses an in-flight reply and rejects reuse while tank access continues.
* Five-minute tokens expire independently of the observation clock. Three Native cycles began at offsets 0, 300 and 1260 seconds. Calls caused no extra polls. The Pod received credential-free GETs only. A duplicate kept its UTC timestamp and Harv reported the reading stale at 960 seconds.
* `npm run test:coverage` passed 181 tests with zero skipped, including all 25 catalog questions, ten additions and disposable child bridge pairing, restart, reinstall, stale fault and recovery. Package coverage was 97.98% lines and 96.78% branches. The test-only relay is outside the package coverage denominator.
* `npm run check:docs`, Git whitespace checks and Gitleaks 8.30.1 scans of the candidate changes and generated fixture log passed. The coverage log scan also found no leaks.

## Limits and rollback

The relay and simulated approval controls exist only under test. Plain HTTP on ephemeral loopback, one trusted connector, a manual callback and memory-only grants exercise the protocol locally. Production identity, encrypted transport, signed job enforcement, isolation, privacy operations and external clients remain unverified. No runtime package, Homebridge configuration, pairing identity, UI or artwork changed. Revert the branch commit to remove the lab and documentation. No service or pairing rollback is needed.
