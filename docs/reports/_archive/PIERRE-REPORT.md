---
title: "Pierre fixes for 1.0.1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Pierre fixes for 1.0.1”."
---

# Pierre fixes for 1.0.1

**Ready for candidate review.** Branch `pierre-101` starts at
`v1.0.1-candidate` commit `11bddc934dc309e5eb914a9df365156dc6ae45bd`.
All local checks requested in the brief passed on Linux with Node 24.22.3.

## How the plugin reads your Pod

Native Pod remains the default and makes only unauthenticated GET requests to the configured local address.
If the Pod denies the snapshot, that poll fails after one attempt, while denied optional reads leave the corresponding fields unavailable.
For a segmented network, select `logger-db` to read SQLite in read-only mode, or keep an existing `dbPath` without an explicit transport to select it automatically.

## 1. Address-only setup

Removed the installer request, session storage, cookie handling and renewal
from `packages/core/native.mjs`. Removed the obsolete password field from
`packages/homebridge/config.schema.json` and
`packages/homebridge/homebridge-ui/public/index.html`. Owners upgrading
should remove that obsolete field from saved settings. The plugin ignores
it and does not rewrite existing files. The separate listener still uses
`agentToken` to protect the app, MCP and Siri.

Removed the simulated credentials, session and `--auth` option from
`packages/fake-pod/server.mjs` and updated `packages/fake-pod/README.md`.
The synthetic rate selector is available through its exact GET query.
Replaced login-only cases with denied-read and redaction checks in
`test/core.test.mjs` and `test/logs.test.mjs`. Updated `test/brain.test.mjs`,
`test/mcp.test.mjs` and `test/ui.mjs` to use just the address.

Updated `README.md`, `CHANGELOG.md` and these files under `docs/` —
`API-CENSUS.md`, `openapi.yaml`, `HARVEST-POD-MCP-CATALOG.md`,
`HARVEST-POD-MCP-TEST-CASES.md`, `HARVEST-POD-DESIGN.md`,
`HARVEST-POD-MASTER-PLAN.md`, `BUILDER-PROMPTS.md`,
`HOMEBRIDGE-VERIFICATION.md` and `SCORECARD.md`.

## 2. Plain local reads

Removed the custom source header from `packages/core/native.mjs`, request
recording in `packages/fake-pod/server.mjs`, the smoke fixture in
`packages/fake-pod/test/smoke.test.mjs`, `docs/API-CENSUS.md` and
`docs/openapi.yaml`. The core fixture verifies that the only header the
client explicitly supplies is Accept.

## 3. Five-minute default and backoff

Changed the schema, settings placeholder and runtime fallback from 60 to
300 seconds. Valid explicit `pollIntervalSeconds` values from 5 to 3600
still apply. Both transports start immediately in `packages/homebridge/index.mjs`.
After each failed poll the wait doubles up to one hour. A successful read
restores the configured interval. Waiting from completion prevents overlapping
polls. Duplicate observations retain their original age.

`test/polling.test.mjs` verifies waits of 300, 600, 1200, 2400, 3600,
3600 and 300 seconds, plus cancellation during shutdown.

## 4. Evidence and scope

- `npm test` and `npm run test:coverage` each passed 33/33 fixtures,
  including the 13-tool catalog drift check, disposable child bridge
  pairing, restart, reinstall, stale faults and recovery.
- Coverage reached 86.94% lines and 84.71% branches against floors of
  86% and 83%. Function coverage was 83.67%.
- `npm run test:canary` passed 6/6 on a synthetic three-row SQLite replay.
- The standalone UI fixture passed 1/1 at desktop and mobile widths using
  installed Chromium through a temporary runner. WebKit was unavailable.
- Local pack and disposable consumer install passed. Gitleaks 8.30.1 found
  zero leaks in Git history, the fixture log and the npm archive.
- The separate source, archive and log privacy scan found zero private
  values or files. It checked network and hardware identifiers, pairing
  and credential literals, street and home paths, private file extensions
  and PNG metadata. The npm lockfile's cookie dependency version was
  reviewed and excluded by exact match.

The brief supersedes earlier setup guidance and the expectation of Pod
authentication logs. A denied read now produces a sanitized poll failure.
The draft needed three context adjustments for this base in the schema,
settings HTML and MCP fixture. Existing candidate changes were preserved.
No runtime dependencies were added. No live Pod, installed bridge or
hosted CI result is claimed.
