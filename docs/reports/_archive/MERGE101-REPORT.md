---
title: "Harvest Pod v1.0.1 candidate | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest Pod v1.0.1 candidate”."
---

# Harvest Pod v1.0.1 candidate

The local `v1.0.1` branch starts at `main` commit `da1a3fd`. The release
changes are at `d98e686`. This report is committed separately.

## Inputs and conflict resolutions

| Input | Verified GitHub tip | Result |
| --- | --- | --- |
| `levelup-101` | `412c0ad440eaae32ba571d3f532496c33cbc8c18` | Already in the base. GitHub records the branch being created at the v1.0.0 commit. There was no separate patch to merge. The candidate implements the five level-up items from the brief. |
| `icon-ui-101` | `e4984d3ac0130327eaf3c37d8b219eae152ac48e` | Fast-forwarded from the requested base. The supplied dashboard, settings layout, and PNG are included. |

There were zero Git merge conflicts. The dashboard used the blue water
palette already described in the app design, while the v2 design document
still assigned the heat gradient to the vessel. The design document and
tokens now use blue for the vessel and reserve amber and coral for heat.
The dashboard uses the supplied PNG as its favicon too, so Chromium no
longer requests a missing icon. A late live response can no longer replace
a connection preview that started after that request.

The candidate adds a configuration guard, SQLite memory-backed temporary
storage, per-accessory HomeKit update error handling, schema field help, the
Harvest Thermal link, and two issue templates. The plugin manifest and
lockfile record 1.0.1. MCP serverInfo reads the plugin manifest directly,
and an SDK client fixture checks the advertised version. The README lists
all 13 read-only tools. The changelog records the release changes. The
private workspace manifests retain their 0.0.0 placeholders.

## Logger reads

SQLite opens a private snapshot of the database and any WAL or rollback
journal. It reconstructs its shared-memory index in private scratch space.
The fixture tests `latest`, `history`, and `flowBefore` against an active
writer and against a copy of the same database and WAL without an index.
The new rows are absent from the checkpointed database. Each read returns
the expected committed data and leaves the external directory listing and
every file's bytes unchanged.

Each read can copy the full database and WAL. This adds synchronous disk
I/O and requires temporary space proportional to their size. If metadata
keeps changing during the copy, the reader retries three times at most and
reports the read as unavailable. The snapshot is removed when the read
closes, including early termination of flow iteration. An abrupt process
termination can leave a private scratch directory behind.

## Verification

| Cloud Linux runtime | Fixtures | Line coverage | Branch coverage |
| --- | ---: | ---: | ---: |
| Node 22.23.4 | 29 passed | 86.29% | 83.10% |
| Node 24.22.2 | 29 passed | 86.29% | 83.10% |
| Node 26.13.0 | 29 passed | 86.29% | 83.10% |

Node's built-in runner measures loaded source under `packages/` and
excludes fixture test files. Browser scripts and other modules that run
only outside the instrumented test processes are outside that total.
The hosted workflow runs the same command with an **86% line** floor and
an **83% branch** floor. The local suite includes disposable Homebridge
pairing, identity across restart and reinstall, stale faults, and recovery.

The synthetic logger canary passed all six checks. The dashboard fixture
passed in Chromium at desktop and mobile widths. The Cloud network
blocked the Playwright WebKit download. Hosted GitHub Actions remains
unverified, pending explicit authorization to push the candidate branch.

Gitleaks 8.30.1 returned zero findings for Git history, the three fixture
logs, and the npm archive. A separate privacy scan returned zero matches
for non-example IPv4 addresses, hardware identifiers, pairing values,
credential literals, street-address patterns, home paths, private data
files, and PNG text or EXIF metadata in the candidate, archive, and logs.
The log fixture also checks for the actual synthetic login and session
values used by that run.

## npm package

`npm run pack:local -- --dry-run` ran npm's dry run against the same staging
tree as the real pack. Both listed the same 51 files and included the PNG.
`docs/BUILDER-PROMPTS.md` and `docs/PAIRED-ANALYSIS.md` remain tracked and
were absent from both file lists. The packed manifest reports 1.0.1.
A disposable prefix install and plugin entry-point import passed. The
release adds zero runtime dependencies.

- File `homebridge-harvest-pod-1.0.1.tgz`
- SHA-256 `53f5cd5fe5799b199f81ca7850afe531281bcaea53151026a26860e87f8a92ec`

## Gate decision

- **Candidate not ready.** Local checks passed. The required hosted
  Node 22, 24, and 26 jobs are unverified. The source branch discrepancy
  and reconstruction are recorded above for review.
- **Conflicts resolved.** Zero Git conflicts. The design discrepancy was
  resolved in favor of the documented blue-water app palette.
- **Coverage.** 86.29% line and 83.10% branch on each runtime, with floors of
  86% line and 83% branch.
- **Ship steps pending.** Remote candidate push and hosted CI, merge to
  `main`, create or push the `v1.0.1` tag, run
  `npm publish homebridge-harvest-pod-1.0.1.tgz` using the mini's npmrc, and
  install or restart the live house bridge and perform its readbacks.
  The npm publication, tag, live install, and house readbacks stay with the
  separate mini ship brief.
