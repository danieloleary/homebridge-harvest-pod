---
title: "Pi logger and Homebridge verification | Harv archive"
description: "Archived Harvest Pod engineering report covering “Pi logger and Homebridge verification”."
---

# Pi logger and Homebridge verification

Candidate branch `pi-logger-13`, based on `main` at `dab31ee` (v1.2.1).

## Changes

- Homebridge gives the bridge worker and Settings preview their storage path. The plugin keeps SQLite scratch in `<Homebridge storage>/homebridge-harvest-pod/snapshot-<pid>-<uuid>/`. Each bridge owns one snapshot. Client questions reuse it. The Settings preview removes its copy before returning.
- Shutdown discards the bridge snapshot, including when a worker is stopped during a read. Startup reaps snapshot directories owned by exited processes. An active sibling bridge and unrelated files survive the sweep.
- An unchanged logger file set is reused without copying. On a change, the worker compares 64 KiB blocks and writes changed regions in 4 KiB pieces. The copied database, WAL and rollback journal are limited to 128 MiB combined. SQLite builds any WAL index beside the private copy. External logger data stays read-only.
- Native Pod history keeps fresh normalized observations and preserves missing values and measured zeroes. It commits up to 12 pending observations per batch, with an hourly flush threshold checked on the next fresh observation and a final flush on orderly shutdown. SQLite syncs at transaction boundaries. Retention is 31 days from the latest stored observation, up to 8,928 stored rows and 16 MiB of database pages per configured Native address. SQLite reuses pages freed by pruning. A hard stop can lose the pending batch. Native history feeds the existing forecast and history tools.
- Both connection types poll at intervals of at least 300 seconds and back off to one hour after failures. Saved shorter intervals use 300 seconds. The 15 MCP tool names are compatible, and HAP, REST and MCP continue to serve read-only telemetry.

## Write measurements

One synthetic day on Linux x64 at the five-minute floor.

| Fixture | Observations | Activity in Homebridge storage |
| --- | ---: | --- |
| Native history | 288 distinct plus 288 repeats | 24 batch commits. The Linux syscall trace counted 292 positioned writes totaling 611,500 bytes across the database and rollback journal, with 50 sync calls across initial schema creation and the batched commits. |
| Segmented logger with a 1 MiB padded rollback-mode source | 288 changed polls plus 288 unchanged repeats | The cold copy wrote 1,073,152 bytes. Warm refreshes wrote 6,062,080–6,078,464 bytes in 1,480–1,484 write calls across the pinned Node versions. Unchanged polls wrote zero snapshot bytes. |

`node --test test/pi-logger.test.mjs` reproduces the transaction counts, snapshot write counts, and retention assertions. The figures count application or SQLite writes in the fixture. They exclude filesystem metadata, device write amplification, external logger writes, and WAL index activity.

## Event-loop measurements

The fixture compares the same reader inline and in a worker using an approximately 28 MiB source and 50,000 telemetry rows. The worker query includes flow aggregation and returns the summary to Homebridge.

| Linux x64, Node 24.22.2 | Time before yielding to the event loop | End-to-end time |
| --- | ---: | ---: |
| Inline cold copy and latest reading | 124.45 ms | 129.29 ms |
| Inline 50,000-row history query | 653.97 ms | 654.91 ms |
| Worker cold copy and latest reading | 2.75 ms | 212.05 ms |
| Worker 50,000-row flow query and aggregation | 0.08 ms | 950.53 ms |

These are individual measurements from an isolated run of the synthetic timing fixture. Scheduling and worker startup affect wall time. The fixture observed a main-loop turn before either worker operation completed. Homebridge also delegates draw reconstruction, runtime calculation and recent-history summaries to the worker.

## Verification

- All 109 tests passed on Linux x64 with Node 22.23.4, 24.22.2 and 26.13.0. Each run reached 97.67% line and 95.59% branch coverage against floors of 97% and 94%. The disposable Homebridge 2.5.1 child verified software HAP pairing, stable identity across restart and reinstall, stale faults, recovery and shutdown cleanup.
- The storage fixtures exercised the Homebridge path, unchanged snapshots, WAL reads across checkpoint and truncation, byte-for-byte preservation of the source, oversized-input rejection, shutdown with a queued read, and recovery after `SIGKILL` with a live sibling. Native cases covered missing observations, valid zeroes, stale data, same-timestamp correction, storage failure and retention after reopening.
- The synthetic input passed all nine canary checks with `HARVEST_CANARY_DB`. The polling, Settings, REST and MCP privacy fixture passed. The browser fixture passed in headless Chromium. The environment blocked the WebKit download. The candidate, sample logs and tarball passed the pinned Gitleaks scan.
- The installed tarball smoke verified Homebridge registration, packaged logger-worker reads and Native history on Linux x64 with Node 24.22.3 and emulated Linux ARM64 with Node 24.22.2 under QEMU. The native `ubuntu-24.04-arm` job is staged in `.github/workflows/verify.yml`.
- The v1.2.1 README changed the accessory table and moved builder instructions to a separate file. The candidate updates the order assertion and links the packed README to the repository copy of the contributing guide.

## Open questions

- How do write amplification, WAL indexing and event-loop tail latency look on a physical Pi with a representative production-sized logger? The current measurements use synthetic data and host storage.
- How should owners clear history for retired Native addresses? The current retention limit is per address.
- A re-used PID can postpone orphan cleanup. Should PID reuse or shared storage across PID namespaces merit a stronger owner identifier?
- Official Homebridge acceptance and client hardware checks remain separate verification steps.
