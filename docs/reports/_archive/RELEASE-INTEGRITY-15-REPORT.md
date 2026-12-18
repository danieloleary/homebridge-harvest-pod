---
title: "Release integrity 15 | H1, H2, M4 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Release integrity 15 | H1, H2, M4”."
---

# Release integrity 15 | H1, H2, M4

**Staged for Muse review.** The three release-integrity findings have local
fixture evidence. Publication, verification submission and live installation
remain gated. Remote enrollment and poller cutover remain closed.

Base `main` and tag `v1.5.5` both resolve to
`bb3f0a098faf95e574a42af6a70ac03a8f3b248c`. Reviewed `REDTEAM-15-REPORT.md`
from branch `redteam-15` at `fbe1f12e41ea1e501ccc503b7863477e3edead1d`
before making changes. This branch retains the base version for comparison.
A subsequent public release needs its own authorized version and exact archive.

## Findings and changes

- **H1.** The plugin manifest, workspace lock entry, changelog head, README,
  Pages landing and demo, both agent indexes and intended release-notes URL
  agree on 1.5.5. Historical receipts retain their original versions. The
  report index covers all root reports, including REMOTE-BUILD-15 and this
  report. Candidate consistency and documentation checks run offline before
  approval. `npm run check:published-links` separately reads back the exact
  tagged GitHub release, published README link and version, and the Pages
  landing page, demo and agent index after authorized publication. Synthetic
  fixtures reject unavailable destinations, stale copy and wrong README links.
- **H2.** `npm run release:verify -- <version> <approved-sha512-integrity>`
  requires the independently recorded SHA-512 SRI from the reviewed archive
  before any registry lookup. It compares the npm latest metadata, downloaded
  bytes, exact-version install lock and final latest lookup to that identity.
  A fully self-consistent alternate registry archive fails before download;
  missing or malformed approved integrity fails before npm access. The receipt
  carries the approved and observed digest and UTC check time. The release
  checklist requires the source revision, archive, inventory, install, supported
  runtime matrix and privacy receipts for each candidate. The v1.4.1 checklist
  remains historical evidence.
- **M4.** `scripts/pack-inventory.json` is the reviewed, sorted 66-path
  allowlist. Packaging copies the named files individually, generates the root
  manifest and schema, then checks the npm pack receipt against the full list.
  The connector, relay and remote job contract remain source-tree lab modules.
  The synthetic platform test explicitly supplies its connector factory, so the
  shared-state and shutdown proofs still run. The installed plugin has no lab
  implementation, and the only shipped schema is the root schema with
  `customUiPath` set to `packages/homebridge/homebridge-ui`. Tests check the
  packaged settings server and public entry, and the CI consumer smoke test
  uses an installed archive with lifecycle scripts disabled.

## Exact candidate evidence

Candidate source commit `2274fa4283d0911666aca28f668c80df7f830e4c`.
Repacking that committed tree produced a byte-for-byte match with the local
archive used for installation and privacy scans. The evidence follow-up
changes only this report, which is outside the npm inventory.

Local archive `homebridge-harvest-pod-1.5.5.tgz`, 1,274,366 bytes, 66 regular
files. Independent tar member listing matched all 66 reviewed paths and the
SHA-512 independently computed from the archive matched npm's packing receipt.

- SHA-256 `7607cee01e627447ec9b6260443d405a2f71214f56891f68510a3e5d8e5d3a45`
- SHA-512 SRI `sha512-iPlvPEypVACsb9obqj0BT2IHziXlEiHk3FYWZgd3RGXtiOhYdm9uZkbFveKjCWVpNrML6VMcmK3oJ4p8Ce2MzA==`

These are the recorded local candidate digests, pending Muse approval.

Linux x64, Node 24.22.3, npm 11.19.1, Homebridge 2.5.1. Dependency install
used the locked workspace with lifecycle scripts disabled. No live Pod or
household bridge was used.

| Check | Local result |
| --- | --- |
| `npm run check:consistency` | Pass, zero diagnostics |
| `npm run check:docs` | Pass, 389 candidate links |
| `npm run test:coverage` | Pass, 195/195, zero skipped; 98.13% lines, 96.21% branches, 95.68% functions |
| Focused release, published-link and pack fixtures | 15/15 including rejected alternate artifact and missing approved digest |
| `npm run test:canary` | 10/10 synthetic SQLite, source unchanged |
| `npm run test:ui` | 3/3 Chromium 156.0.8078.79 |
| `npm run pack:local` and independent archive audit | 66/66 inventory paths and matching SHA-512 |
| Exact tarball install in disposable prefix with scripts disabled | Pass, 126 packages installed; `node test/packed-install.mjs .local-build/consumer` 1/1, Homebridge registration, UI path, Native and SQLite worker, local PWA and scoped key |
| Gitleaks 8.30.1, checksum-verified | Pass on fetched history, candidate source, 15-line synthetic fixture log, exact compressed archive and extracted contents, no findings |
| `git diff --check` | Pass |

The disposable child bridge coverage fixture paired through HAP, kept
accessory and service IDs through restart and reinstall using retained
storage, faulted at stale age, and recovered. Other coverage fixtures exercised Native and
logger-db read-only shared telemetry and distinguished stale, unavailable
and valid zero observations. No accessory naming, UUID, pairing identity,
source freshness or polling policy was changed. No real credentials or
household records were used. The lab exercised only synthetic loopback.

## Remaining gates and rollback

The release and published-link verifiers were exercised with offline fixtures.
Public npm equality and published destination readback for this candidate
are pending an approved publication. The supported Node/macOS and Linux
ARM64 hosted matrix, authorized firmware checks, Apple Home camera pairing,
Siri, Home Assistant and Matter client proof remain separate evidence. The
historical 1.4.1 receipts do not qualify this candidate. No publication or
live configuration change was attempted.

For branch rollback, revert the release-integrity changes while retaining
Homebridge storage and pairing identity. Any later release must be a new
approved exact artifact and follow the maintenance checklist; a household
rollback or service restart requires separate authorization. Other red-team
lanes remain open.
