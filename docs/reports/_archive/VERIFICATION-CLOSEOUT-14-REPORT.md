---
title: "Homebridge verification closeout for v1.4.1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Homebridge verification closeout for v1.4.1”."
---

# Homebridge verification closeout for v1.4.1

**Audit item 3 · 2026-12-17 UTC · branch `verification-closeout-14`**

The branch starts at `f7e92b3be007e52e942fbe36153a85b69d0f39b9`, the
shared `main` and `v1.4.1` commit at fetch. The closeout updates the
[verification checklist](../../../docs/HOMEBRIDGE-VERIFICATION.md) and extends a
synthetic trace fixture that can run against the installed release. The
branch contains documentation, fixture, and link-checker changes. Reverting the closeout
commit is sufficient to undo them. [Release source](https://github.com/danieloleary/homebridge-harvest-pod/tree/v1.4.1)

## Release and hosted CI

| Evidence | Result on 2026-12-17 UTC |
| --- | --- |
| [GitHub release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.4.1) | Published at 20:44:58 UTC with release notes. The public repository has issues enabled. |
| [npm v1.4.1](https://www.npmjs.com/package/homebridge-harvest-pod/v/1.4.1) | Published at 20:48:07.891 UTC. Exact version and tarball read back from the registry. |
| [Verify Harvest Pod on main](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763) | Passed from 20:44:56 to 20:56:36 UTC. On macOS 26, Node 22.23.4, 24.22.2 and 26.13.0 passed docs, coverage, disposable-prefix installation and history, fixture log, and rebuilt package scans. On Ubuntu 24.04 ARM64, Node 24.22.2 passed the rebuilt-package install and worker check. |
| [Verify Harvest Pod on v1.4.1](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153517106) | Overall failure. Linux ARM64 and macOS Node 24.22.2 passed. The Node 22.23.4 and 26.13.0 jobs ended as canceled with no steps. The successful `main` run uses the identical commit. |

## Published tarball audit

Executed on Linux x86-64 with Node 24.22.3, npm 11.19.1 and strace 6.13.
The [published tarball](https://registry.npmjs.org/homebridge-harvest-pod/-/homebridge-harvest-pod-1.4.1.tgz)
contained 51 regular files. Its computed npm integrity was
`sha512-Tc3YzIqgQ+maWvuKay16pHcWdwdCELcewSZO/MsZZjcw9K1lTgG1iNSC4+A8aXXeRiXQHdBf1ApEkqq4mZKnnQ==`
and its SHA-1 was `50949be282ab5cbc34a093e7cb028b41c6e32c24`.
Both matched the registry. The source rebuild matched all 51 paths
and per-file SHA-256 digests. The archive bytes differed. The published
files had mode `0600` and the rebuild had `0644`.

### Install behavior

- A fresh download and install used the exact tarball, a blank npm config
  pair, an empty cache, and a disposable prefix. npm lifecycle scripts were
  enabled, with foreground output and audit and funding requests disabled.
  A second fresh prefix replayed the install offline from the first cache.
- The receipts matched across all **126 installed package entries**, including
  the plugin and **125 dependency entries**. The direct dependencies were
  `@homebridge/plugin-ui-utils@2.3.1`, `qrcode@1.5.4` and
  `@modelcontextprotocol/sdk@1.32.2`. All dependency tarball URLs pointed at
  `registry.npmjs.org`. The package ships without a consumer lockfile.
  Canonical SHA-256 of the observed graph was
  `381456930c5c6e0f9cec3103e5c9e9f5dcd8e76ef165551668575a78c4cc462b`.
  This hashes compact JSON rows sorted by installation path with the path,
  version, integrity and resolved URL, using null for the local plugin URL.
- The root package and installed manifests contained zero `preinstall`,
  `install` or `postinstall` declarations. The lock receipts had zero
  `hasInstallScript` flags. Some dependencies declare packaging and
  source-preparation hooks such as `prepack` and `prepare`. Across both
  installs the only successful executable launches were npm and its Node
  interpreter. No lifecycle command ran. This result applies to the
  registry graph resolved on the audit date.
- npm used the environment’s configured proxy during the online install.
  The offline install made zero IP connections. Install file mutations
  stayed within the disposable prefix, npm cache and test temp directory.
  These are npm’s install operations.

### Outbound calls

The source review covered the packaged plugin entry point, worker, settings,
HTTP/MCP server and browser assets, plus the used runtime entry points of
the direct dependencies. Native uses credential-free GET with redirects
rejected and an eight-second deadline. A poll can call `/api/installer-data`,
`/api/properties`, `/get-system-profile`, and `/get-software-status` in that
order. An explicit rate lookup adds
`/charging-evaluator?api_path=/api/v1/settings/tou-rate`. The packed fixture
observed all five methods and paths, plus a separate denied snapshot that
stopped at the first GET. Settings preview and normal polls share the Native
cooldown. The settings dashboard can read `/state.json` on the enabled
local listener. REST and MCP reply on that listener, and dashboard assets
and browser requests use relative paths. The QR is generated locally.

The runtime trace followed the npm-installed plugin and its settings child
through Native startup, two scheduler cycles, settings IPC, household-key
creation and revocation, REST, MCP, and the explicit rate lookup. IP
connections stayed on numeric loopback. Eight connection attempts covered
the normal Pod fixture, the denial fixture and the enabled listener. The
packaged logger worker used file I/O and made zero
IP connections. The source review found no automatic analytics, update check
or reporting destination in the shipped plugin. The trace covers its fixture
paths. Configured hostnames rely on the system resolver, and the plugin
checks the hostname spelling before resolution. Homebridge HAP and mDNS,
browser background traffic, forwarding by authorized clients, and services
behind a configured address are outside the runtime trace.

### Write locations

Paths are relative to the storage directory Homebridge supplies. The traces
covered the settings credential store, SQLite spacing and Native history,
and the logger snapshot. Per-process scratch names, device endpoints and
keys are omitted from this report.

| Path | Evidence |
| --- | --- |
| `homebridge-harvest-pod/spacing.db` and SQLite journal | Native polling and preview use the same local cooldown database. |
| `homebridge-harvest-pod/native-<hash>.db` and SQLite journal | The packaged worker retained the synthetic observations in Native history. |
| `homebridge-harvest-pod/snapshot-<lease>/logger.db`, `-wal`, `-shm` | The worker uses private snapshots for committed logger rows. The source is opened read-only with query-only mode and the worker removes its snapshot on shutdown. The fixture driver alone writes the source database. |
| `harvest-pod/access.sqlite` and SQLite journal | Settings created and revoked a synthetic household key. The database stores key fingerprints. |
| Homebridge’s `persist/` and accessory cache | The disposable HAP suite exercises pairing and cached accessory identity under standard Homebridge storage. Homebridge manages these files. |

No plugin file mutations were observed outside the disposable Homebridge
storage. The package install, fixture driver, browser, and scanner each
used their own workspace paths. The packed logger check exercised a live WAL
writer owned by the fixture. The source fixture suite also verifies that
external logger files remain byte-for-byte intact across plugin reads.

### Reproduce the packed checks

From the checkout, with workspace dependencies installed using
`npm ci --ignore-scripts` and strace available on Linux, use a fresh
`audit` directory. Inspect the traces locally and retain only sanitized
counts and relative locations in evidence.

```sh
mkdir -p .local-build
audit=$(mktemp -d "$PWD/.local-build/verification-14.XXXXXX")
tarball="$audit/homebridge-harvest-pod-1.4.1.tgz"
registry=https://registry.npmjs.org
curl -fsS "$registry/homebridge-harvest-pod/-/${tarball##*/}" -o "$tarball"
openssl dgst -sha512 -binary "$tarball" | openssl base64 -A
printf '\n'
mkdir "$audit/temp"

for mode in online offline; do
  offline=false
  if [ "$mode" = offline ]; then offline=true; fi
  TMPDIR="$audit/temp" strace -ff -s 0 -e trace=%network,%file,execve \
    -o "$audit/install-$mode.trace" npm install "$tarball" \
    --prefix "$audit/$mode" --cache "$audit/cache" --registry="$registry" \
    --userconfig "$audit/user.npmrc" --globalconfig "$audit/global.npmrc" \
    --no-audit --no-fund --foreground-scripts --ignore-scripts=false --engine-strict \
    "--offline=$offline"
done

HARVEST_AUDIT_PREFIX="$audit/offline" strace -f -s 0 -yy \
  -e trace=%network,%file,ftruncate -o "$audit/runtime.trace" node --test test/privacy.mjs
strace -f -s 0 -yy -e trace=%network,%file,ftruncate \
  -o "$audit/worker.trace" node test/packed-install.mjs "$audit/offline"
```

## Fixture and compatibility checks

- `npm run test:coverage` passed **173 of 173** with **97.85% lines** and
  **96.67% branches**, above the 97% and 94% floors. It exercised standard
  Homebridge 2.5.1 flags without a TTY, QR setup payload and software HAP
  pairing, persisted identity across restart and reinstall, read-only
  accessory behavior, the 15-minute stale cutoff, and recovery. The
  synthetic log fixture checked startup, denial, drift, stale faults and
  recovery, including credential and error body redaction.
- `test/privacy.mjs` checked the exact 20 MCP names over the SDK on the
  installed tarball, a saved five-second configuration respecting the
  300-second scheduler floor, no polling or listener with empty setup,
  no credential fallback on denial, and the shared cooldown across platform
  and settings. The packed worker test checked registration, logger WAL
  reads, Native storage and the distinction between missing and zero values.
- `test/ui.mjs` passed **2 of 2** on Chromium 156.0.8078.79 with
  Playwright Core 1.66.0. The desktop and phone fixture checks exercised
  the custom settings and dashboard with disposable IPC. An initial launcher
  run exceeded Chromium’s Unix socket path limit. It passed with a shorter
  workspace temp path.
- `npm run check:docs` and `git diff --check` passed. Checksum-verified
  Gitleaks 8.30.1 found zero leaks in the fetched history, synthetic log,
  published archive and staged closeout. The npm archive and CI tarball are
  independently scanned. Raw traces and logs stay outside the tracked tree.

## Original 25 MCP questions

These grades describe v1.4.1 fixture behavior. The
[original data grades](../../../docs/HARVEST-POD-MCP-TEST-CASES.md) describe
feasibility and retain their historical meaning. The
[20-name contract](../../../test/mcp.test.mjs) covers ordering, read-only hints, and
Harv’s sentence with fresh, stale and unavailable data.

| # | Question | v1.4.1 evidence |
| --- | --- | --- |
| 1 | `tank_state` | Verified. Charge, volume, reserve budget, trend and age. |
| 2 | `hot_water_now` | Verified. Measured flow and mixed temperature, including zero and missing data. |
| 3 | `heat_pump_state` | Verified. Measured state, watts and covered runtime. Stage remains unknown. |
| 4 | `house_calls` | Verified. Observed call and measured response. |
| 5 | `last_night_recovery` | Verified with synthetic paired thermostat readings and target. Needs a supplied export for an owner’s answer. |
| 6 | `energy_report` | Unsupported response verified. Vendor report contract awaits evidence. |
| 7 | `cost_truth` | Verified with synthetic paired utility rates and runtime. Needs supplied pricing and covered observations. |
| 8 | `flow_events` | Verified. Sampled draws, volume estimates and gaps. |
| 9 | `schedule_read` | Partial. Native rate and firmware are covered. Schedule intervals and schedule reserve remain unavailable. |
| 10 | `system_health` | Verified. Reachability, source age, firmware and software status. |
| 11–15 | `recovery_grade`, `coast_grade`, `free_cooling_share`, `shifting_value`, `compare_periods` | No shipped tool for these contracts. Their historical feasibility grades still apply. |
| 16–18 | `anomaly_scan`, `carbon_mix`, `what_if` | No shipped tool for these contracts. `leak_watch` covers one sampled hot-flow interval. Grid intensity and the general simulation remain open. |
| 19–22 | `away_watch`, `morning_brief`, `drift_check`, `freeze_guard` | No shipped tool for these contracts. The release supplies constituent history and firmware health. A live away run, combined morning brief, dedicated drift check and freeze forecast await evidence or implementation. |
| 23 | `guest_ready` | Partial via `guests_tonight`. Verified against supplied guest demand and current reserve with synthetic inputs. The original name is absent. A morning or charge-time guarantee remains open. |
| 24–25 | `boost_hot_water`, `set_reserve` | Both absent from the exposed tool list and gated behind the control safety review. |

## Remaining approvals and evidence

The equivalent-plugin review on 2026-12-17 UTC checked the Homebridge
verified list for Harvest, SANCO2, Sanden, Thermal Battery and heat-pump
entries. No equivalent appeared. The heat-pump entry reviewed controls
Panasonic AQUAREA equipment. Stable npm versions through v1.4.1 each have
a corresponding GitHub release. The maintainers make the equivalence and
verification decisions. [Verified list](https://github.com/homebridge/plugins/wiki/Verified-Plugins#verified-plugins) · [Panasonic entry](https://www.npmjs.com/package/@hernas/homebridge-panasonic-heat-pump) · [GitHub releases](https://github.com/danieloleary/homebridge-harvest-pod/releases)

Authorized hardware readback, Apple Home camera pairing and presentation,
Siri and Shortcuts on a device, Home Assistant pairing and entity rendering,
and Matter remain staged. The disposable software HAP client verified the
protocol and persisted identity only. The branch touches no Homebridge
configuration or stored identity. The submission awaits Muse review and
separate authorization.

## Draft Homebridge verification request

**Staged · unsent** · [Homebridge request form](https://github.com/homebridge/plugins/blob/latest/.github/ISSUE_TEMPLATE/1_verification-request.yml)

**Issue title** — Verification Request: homebridge-harvest-pod

**Plugin name** — `homebridge-harvest-pod`

**GitHub repository** — [danieloleary/homebridge-harvest-pod](https://github.com/danieloleary/homebridge-harvest-pod)

| Form condition | Proposed answer |
| --- | --- |
| Distinct from existing verified plugins | Yes, based on the dated catalog review. |
| Installs and stays idle without configuration | Yes, based on the published v1.4.1 consumer install and idle fixture. |
| Works with standard Homebridge startup | Yes, based on the Homebridge 2.5.1 child-bridge fixture without a TTY. |
| Free from analytics or tracking calls | Yes, based on the shipped call-site review and packed runtime trace. |
| Keeps plugin file writes under Homebridge storage | Yes, based on the packed worker and settings traces. |
| Catches and logs its own errors | Yes for the exercised startup, read, storage and polling failures. |

**More information**

> I’m requesting verification for Harvest Pod v1.4.1, a dynamic platform
> with a Homebridge settings GUI. It reads a Harvest Pod directly over the
> local network or from a local logger database for segmented networks.
> It brings the Thermal Battery and five read-only instruments into
> Homebridge and offers an optional local MCP reader. The five-minute Native
> polling floor applies to saved settings. When a reading is more than
> 15 minutes old, HomeKit faults the reading and Harv reports its age.
> Native reads use no installer login.
>
> The release commit passed the Homebridge fixture suite on Node 22, 24 and
> 26 and the packed worker test on Linux ARM64. A software HAP client
> paired from the child bridge setup payload and kept its pairing and
> accessory identities across restart and reinstall. The published archive
> installed with no lifecycle scripts executed in the resolved consumer
> graph. The runtime audit observed the configured fixture Pod and the
> enabled local listener, with plugin writes inside Homebridge storage.
>
> Apple Home camera pairing and presentation, Siri and Shortcuts,
> Home Assistant, and Matter are pending client or hardware evidence.
> [npm package](https://www.npmjs.com/package/homebridge-harvest-pod/v/1.4.1) ·
> [GitHub release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.4.1) ·
> [CI at the release commit](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763) ·
> [Verification evidence](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HOMEBRIDGE-VERIFICATION.md)
