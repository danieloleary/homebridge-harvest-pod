---
title: "Credentials 1.3 report | Harv archive"
description: "Archived Harvest Pod engineering report covering “Credentials 1.3 report”."
---

# Credentials 1.3 report

This lane covers 1.3 must-fix item 4. The candidate is on `credentials-13`
from `origin/main` at `dab31ee`, which matches the remote `v1.2.1` tag.

## What changed

- Homebridge settings can generate, list, and revoke up to 32 named household
  keys. Each key opens only `GET /tank.json`. The generated value is shown
  once. The settings process and child bridge share a private SQLite store
  that retains key fingerprints and list metadata. Revocation takes effect
  on the next request without a bridge restart.
- The owner key still unlocks the dashboard readings, MCP, the audit, and
  existing tank clients. Generate and save a replacement in Homebridge, then
  restart the child bridge and update owner clients. Household keys and
  HomeKit pairing survive owner key rotation.
- The listener enforces one-minute windows with 120 protected owner requests,
  12 tank requests per household key and 120 across household keys, and 30
  failed authorizations before further failed attempts receive HTTP 429.
  Limited requests get `Retry-After`. The existing four-request MCP
  concurrency cap still applies.
- Owner-only `GET /audit.json` returns the most recent 128 query events in
  admission order. Events carry UTC time, level, operation, access scope,
  household key ID where applicable, catalogued tool name when dispatched,
  and HTTP status when sent. The log resets at listener restart. Requests
  stopped by the rate limiter stay out of the audit.
- Settings and the README explain unencrypted LAN traffic and how to share a
  Shortcut with a separate key. The README documents listener binding,
  manual HTTP discovery, HomeKit discovery, and each access boundary.
- The product stays read-only. The credentials flow uses the existing
  telemetry read path and preserves the 15 MCP tool names and the
  300-second Native Pod polling floor with backoff.

## Verified evidence

| Check | Result |
| --- | --- |
| `npm run test:coverage` on Linux, Node.js 24.22.3 | 105 passed. Line coverage 97.10% and branch coverage 95.23%, above the 97% and 94% floors. |
| Scoped HTTP and settings fixtures | A household key reads tank data, including fresh zeroes, stale observations and missing values. It fails on dashboard telemetry, MCP, the audit, and other requests. A revoked key fails on the running listener. The fixtures exercise independent rate limits, reset, and audit retention and redaction. |
| Disposable Homebridge 2.5.1 child bridge | Paired over HAP, then rotated the owner key across restart. The old key was rejected, the new owner and existing household keys worked, and the paired controller kept the same accessory IDs. Reinstall, stale fault and recovery also passed. |
| Settings browser fixture in headless Chromium | Verified the cleartext warning, household generation and one-time display, listing and revocation, owner key generation and show/hide, and Shortcut guidance. |
| `npm run test:canary` | Nine passed with `HARVEST_CANARY_DB` set to a disposable synthetic logger database. |
| Local package and privacy | Local npm pack and disposable install passed. Gitleaks 8.30.1 found no matches in the candidate, checked-out history, synthetic sample log or packed archive. The traced privacy and credentials fixtures used loopback addresses only. |

The unmodified v1.2.1 snapshot failed two documentation checks. The packed
README now points to the contributor guide on GitHub, and the accessory
order check reads the Apple Home table in its current format.

## Open questions

- Would owners need query history to survive a child bridge restart? The
  current audit is bounded in memory.
- The lane verified synthetic fixtures, a disposable child bridge, and
  Chromium. On-device Apple Home and Siri Shortcut readback remain for a
  separately approved live verification.
