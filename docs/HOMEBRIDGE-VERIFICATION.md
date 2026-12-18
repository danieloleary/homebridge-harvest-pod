---
title: "Harvest Pod Homebridge verification checklist | Harv"
description: "Review historical Homebridge integration checks and their stated scope. The checklist records dated evidence for specific builds."
---

# Homebridge verification checklist

This historical review covers the release below. It does not confer official
Homebridge verification or extend the results to later builds.

Evidence for **homebridge-harvest-pod v1.4.1** reviewed on **2026-12-17 UTC**.
The tag and the release-day `main` run both point to
`f7e92b3be007e52e942fbe36153a85b69d0f39b9`. **Verified** means a named
check passed in the stated environment. **Live** means a readback from the
identified release or installed target. **Staged** means a check or draft
awaits evidence or approval. Homebridge grants the official Verified
Plugins designation. [v1.4.1 release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.4.1) · [Homebridge requirements](https://github.com/homebridge/plugins/wiki/Verified-Plugins)

## Candidate evidence

For every subsequent candidate, attach the source commit, approved exact
archive SHA-512 and SHA-256, reviewed file inventory, disposable install and
supported-runtime receipts, privacy scans, and authorized registry and
published-link readbacks to its own release report. All following checkmarks
refer to v1.4.1. See the [maintenance release checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/MAINTENANCE.md#release-checklist).

## Release evidence

| Status | Check and evidence |
| --- | --- |
| Live on npm | v1.4.1 was published at 20:48:07 UTC. The downloaded 51-file tarball matched npm’s SHA-512. A source rebuild had the same file paths and bytes. [Published package](https://www.npmjs.com/package/homebridge-harvest-pod/v/1.4.1) · [Tarball audit](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/VERIFICATION-CLOSEOUT-14-REPORT.md#published-tarball-audit) |
| Verified on hosted CI | The `main` run finished at 20:56 UTC. macOS jobs passed the fixture suite, coverage, fresh-prefix installs, and Gitleaks scans of history, synthetic logs, and the rebuilt archive. [Node 22.23.4](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763/job/154657174605) · [Node 24.22.2](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763/job/154657174494) · [Node 26.13.0](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763/job/154657174393) |
| Verified on hosted CI | Linux ARM64, Node 24.22.2, installed a rebuilt archive and exercised platform registration and the packaged SQLite worker. [ARM64 job](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763/job/154657174046) |
| Tag run incomplete | GitHub marked the `v1.4.1` run failed at 21:01 UTC. Linux ARM64 and macOS Node 24.22.2 passed. The Node 22.23.4 and 26.13.0 jobs were canceled before any steps ran. The complete evidence for the identical commit is the `main` run above. [Tag run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153517106) |
| Verified locally | Linux x86-64, Node 24.22.3 and npm 11.19.1. The published archive installed in two disposable prefixes, including an offline replay from cache. The plugin and 125 dependencies ran zero install hooks. Packed fixture traces covered outbound traffic and plugin file writes. [Published tarball audit](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/VERIFICATION-CLOSEOUT-14-REPORT.md#published-tarball-audit) |

## Fixture checks

All checks below use synthetic data and disposable storage. The hosted
fixtures run on Homebridge 2.5.1. Local runs used the same Homebridge version
and Node 24.22.3. [Main CI run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50153512763) · [Local checks](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/VERIFICATION-CLOSEOUT-14-REPORT.md#fixture-and-compatibility-checks)

- [x] **Verified** — The dynamic `HarvestPod` platform starts on a disposable
  child bridge with standard Homebridge flags and no TTY. A software HAP
  client paired using the code decoded from the generated child bridge setup
  payload. It read the same accessory and service IDs using the same pairing
  after restart and reinstall. It saw communication faults when data exceeded
  15 minutes and read fresh values after recovery.
- [x] **Verified** — Chromium exercised the custom settings and dashboard at
  phone and desktop widths, including Pod address, Test Connection, and a
  separate settings process over disposable IPC.
- [x] **Verified** — An unconfigured packed platform starts no polling or
  listener. A denied Native snapshot makes one credential-free GET and ends
  the attempt. A saved five-second interval still has a 300-second floor.
- [x] **Verified** — Native and legacy logger configurations provide the same
  six instruments. The logger source is read-only. The worker’s snapshot and
  SQLite sidecars stay under Homebridge storage. Zero and missing readings
  stay distinct, and repeated observations do not clear stale status.
- [x] **Verified** — Structured fixture logs cover startup, denied reads,
  polling, source drift, stale faults, and recovery. The synthetic error body
  and credential canaries stay out of the sample. Hosted and local scans are
  listed above and in the report.
- [x] **Verified** — MCP exposes the 20 existing tool names. The
  [25-question fixture grades](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/VERIFICATION-CLOSEOUT-14-REPORT.md#original-25-mcp-questions)
  record which answers are supported, which need more inputs, and which
  contracts remain pending or gated.

## Hardware and client evidence

- [ ] **Staged** — Authorized hardware readback for Native and logger-db.
- [ ] **Staged** — Apple Home camera pairing, accessory categories and tiles,
  favorites, and Control Center eligibility. The software HAP test verifies
  the accessories and pairing protocol.
- [ ] **Staged** — Successful native Siri answers and spoken Shortcut delivery.
  The [family test](PAIRED-WALKTHROUGH.md) failed on three native questions.
- [x] **Verified** — [Disposable Home Assistant proof](HOME-ASSISTANT.md#disposable-home-assistant-proof)
  on Core 2026.12.1 with plugin 1.4.1 covered pairing and seven readings
  across six accessories. Stale values persisted until a manual reload
  during the test. Recovery kept entity IDs. Automatic expiry remains open.
- [ ] **Staged** — Household discovery and Glance rendering.

- [ ] **Staged** — An end-to-end Home Assistant Matter bridge run. Matter
  remains a goal.

## Muse gates

- [ ] Review the exact candidate and privacy evidence. The closeout uses
  synthetic fixtures. Any live check requires separate owner approval and an
  identified target, identity plan, and rollback plan.
- [ ] Review the [verification request draft](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/VERIFICATION-CLOSEOUT-14-REPORT.md#draft-homebridge-verification-request)
  and its equivalence search. Obtain approval for submission and record the
  designation when Homebridge grants it.
