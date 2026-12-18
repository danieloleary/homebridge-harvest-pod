---
title: "First run under continuous test | Harv archive"
description: "Archived Harvest Pod engineering report covering “First run under continuous test”."
---

# First run under continuous test

Audit item 4 · 2026-12-17 UTC · `firstrun-ci-14` starts from
`origin/main` and `v1.4.1` at `f7e92b3be007e52e942fbe36153a85b69d0f39b9`.

On pushes and pull requests, Verify Harvest Pod runs the existing first-run
settings and dashboard flows in separate Chromium and WebKit jobs on
Ubuntu 24.04. The lockfile pins Playwright 1.66.0. Each job installs its
selected engine and fails if installation or the test fails. A dedicated
Linux job runs the SQLite canary with a generated database, followed by the
full Homebridge child bridge suite. The macOS Node matrix still enforces
97% line and 94% branch coverage, and the Linux ARM64 packed-worker job
still runs. [Workflow](../../../.github/workflows/verify.yml)

The browser fixtures exercise Test Connection, saved settings, child and
pairing states, the authenticated dashboard, source-age transitions, and
measured zeroes and unavailable readings at phone and desktop sizes.
Tests wait for both setup requests before checking refreshed state.
Browser diagnostics identify the engine and version, and form-action
errors redact generated access keys.

## Hosted gate evidence

GitHub Actions tested commit `6485dbb`. On Ubuntu
24.04 with Node 24.22.2, both Chromium and WebKit installed and passed
the same synthetic settings and dashboard tests. The Linux job passed
both the generated SQLite canary and the full disposable child bridge
suite. The macOS Node 24.22.2 coverage job and the Linux ARM64 packed
worker job also passed.
[GitHub Actions run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50178295974)

## Local gate evidence

Cloud Linux x64, Debian 13, Node 24.22.3, npm 11.19.1, and UTC.
The final fixture runs used `npm ci --ignore-scripts`.

| Check | Result |
| --- | --- |
| Browser fixtures | **Verified** in installed Chromium 156.0.8078.79 using Playwright 1.66.0. Both tests passed. The settings flow exercised the real custom UI process over disposable IPC and used simulated Homebridge editor and pairing state for the five-step layout check. |
| WebKit | **Blocked locally.** `playwright install webkit` exited 1. Both official download hosts returned HTTP 403 `Domain forbidden` for WebKit 27.2, build 2405. The official `v1.66.0-noble` image pull also returned `Forbidden`. Running the suite with `HARVEST_UI_BROWSER=webkit` reported the missing executable. |
| SQLite canary | **Verified.** Ten checks passed using four five-minute fixture observations. They covered charge, hot-water telemetry, flow events, runtime, source health, reserve, forecast, and refill answers. The source database bytes matched before and after the reads. |
| Linux child bridge | **Verified.** All four tests passed with Homebridge 2.5.1. A software HAP controller paired with the code decoded from the disposable child QR payload. It reused the pairing and accessory identities across restart and reinstall, observed stale read faults, and read fresh values after recovery. |
| Coverage | **Verified.** `npm run test:coverage` passed all 173 tests at 97.85% lines and 96.67% branches. |
| Read-only contracts | **Verified.** The catalog fixtures exercised all 20 MCP tool names. The loopback privacy fixture confirmed the 300-second Native floor and the four allowed read routes. Harv wording and stale-source behavior passed their existing checks. |
| Workflow, docs, and package | **Verified.** Actionlint 1.7.12 and `npm run check:docs` passed. The packaged plugin installed in a disposable prefix and read fixture logger history through its worker. |
| Privacy | **Verified.** Checksum-verified Gitleaks 8.30.1 found no leaks in the candidate history, synthetic sample logs, or packed archive. |

## Client evidence

Apple Home camera pairing, Siri, Home Assistant, Matter, and an installed
dashboard remain unverified. The browser and software HAP evidence came
from disposable services with synthetic inputs. The patch touches CI, test
harnesses and maintainer documentation. Reverting it needs no storage or
pairing migration.
