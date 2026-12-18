---
title: "Poller survival 14 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Poller survival 14”."
---

# Poller survival 14

Verified on Cloud Linux x64 with Node 24.22.3 on 2026-12-17 UTC.
Branch `poller-survival-14` starts from `origin/main` at `f080cdb`, which
includes the `v1.3.0` tag at `e335cd1`.

## Findings

- The outer poll could reject before it armed the next timer. A throw from
  the expiry timer could escape the callback. Both paths now record one
  structured `poll_callback_failed` error with the source and phase.
  The callback exception stays out of the log and client responses.
- A failed callback withdraws the current readings and retains the last
  observation time and age. HomeKit reads fault immediately, with a
  best-effort fault push to subscribers. REST and MCP withhold current
  measurements. System health says “I can't confirm a current telemetry
  reading.” A normally expiring reading keeps its original timestamp and
  remains available as dated history under the existing freshness rules.
- Recovery uses the existing capped backoff and keeps a single poll timer.
  With the 300-second base, the first callback failure retries after 600
  seconds. A successful recovery returns polling to 300 seconds. If expiry
  fails during an active read, the active poll owns scheduling the next
  attempt. Shutdown clears both timers and a late rejection stays stopped.

## Evidence

| Check | Verified result |
| --- | --- |
| Rejected refresh and throwing expiry | Synthetic Native fixtures faulted all seven HomeKit measurement reads and all five fault flags. REST and MCP agreed, and the last UTC observation stayed available as provenance. Each failure produced one redacted error. Fresh readings returned after one delayed retry, including a measured zero. |
| Scheduler and shutdown | Mock timers verified the 300-second floor, 600-second retry, cancelled superseded timer, hourly backoff cap, no overlapping read, and no restart after a pending or queued retry was stopped. |
| Coverage | `npm run test:coverage` passed 149 of 149 with 97.66% line coverage and 96.53% branch coverage. The configured floors are 97% and 94%. |
| MCP and Native compatibility | The suite checked all 15 tool names and contracts and graded all 25 catalog questions. The Native loopback read-path fixture exercised polling and settings, and the request fixtures verified the GET-only transport. |
| Homebridge identity | A disposable software HAP client paired with the child bridge, reused that pairing across restart and reinstall, and verified accessory and characteristic IDs, an owner-assigned name, stale faults, and recovery. |
| Read-only logger and package | All nine canary checks passed against a synthetic SQLite logger input whose SHA-256 stayed the same. The local tarball installed in a disposable prefix and passed the packaged worker fixture. |
| Privacy | Gitleaks 8.30.1 scanned the candidate source, Git history, packaged archive, and sampled fixture logs. The callback fixtures also checked that exception text was absent from logs and client payloads. |

## Open questions

- Does the installed Homebridge host show the same fault and recovery to
  Apple Home and Siri? The evidence here comes from disposable software
  clients and synthetic telemetry.
- Do the macOS and Linux ARM64 CI jobs reproduce the local Linux x64
  results? Those environments were outside this verification run.
