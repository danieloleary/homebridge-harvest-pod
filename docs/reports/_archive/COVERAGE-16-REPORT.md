---
title: "Coverage 16 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Coverage 16”."
---

# Coverage 16

Dec 18, 2026. Candidate branch `coverage-16` starts at release 1.5.6,
`origin/main` commit `1b4a663`. Linux x64 fixture runs use the existing Node
coverage inclusion and exclusion patterns.

## Changes

- Share the legacy transport selection between the bridge, settings preview,
  saved-settings comparison and decoder factory. A saved SQLite path implies
  Logger-db when the transport field is absent. An explicit Native selection
  still overrides a leftover path.
- Remove a repeated empty-charge branch in `describeTank`. Its condition
  already returns earlier, including when the reading is stale. Speech and
  measurement behavior are unchanged.
- Explain the late Native lease-owner check, retryable history batch, and
  persisted paired-client precedence at the points where those invariants matter.

## Synthetic regression fixtures

The thirteen added tests and the expanded saved-settings test exercise these
contracts through local HTTP, SQLite, HAP and the existing fixture harnesses.

- **Native lease fencing.** Pause a real loopback response at the initial
  snapshot and final metadata request. Allow a second reader to claim the
  expired cycle, then verify the first reader cannot issue another GET or
  replace the new cached observation. Absent, relative and corrupt spacing
  storage fail before any Pod request.
- **Atomic history writes.** A SQLite trigger rejects the second insert in a
  batch. The first insert rolls back, in-memory history retains the batch,
  the write cooldown elapses, and the next flush commits every retained sample.
- **Native decoder.** A synthetic heat-call snapshot changes from stage one
  to stage two with boost and withdraws the call when the thermostat disconnects.
  The local Siri state payload reflects the same states.
- **Pairing and registration.** The settings view distinguishes setup, pending,
  ready and paired using disposable persisted files. Bad PIN metadata,
  category or setup ID withholds the QR. Paired status takes precedence and
  leaves the file intact. The real Homebridge API registers the platform,
  restores a cached tank probe, serves the same logger reading locally and
  denies a remote pilot on that source.
- **Household access.** The SQLite store rejects invalid names and revoke IDs,
  keeps existing keys usable, revokes a generated key, and refuses an
  incompatible schema. A repaired test database reopens empty.
- **Listener failures.** A real port collision emits a safe structured event
  while the original listener remains usable. An unexpected read error gives
  a generic 500 and normal reads recover without a restart.
- **Synthetic remote lab.** Withdrawing the connector between authorization
  and activation invalidates the code and removes the grant. The replay fails.
- **Paired cost evidence.** Partial USD coverage and a fractional CAD total
  exercise currency phrasing and retain the measured interval coverage.
- **Fake Pod.** A fixture without a multiplier displays the correct updated
  charge and timestamp. Writes remain denied during an outage, reads recover,
  and unknown routes stay unavailable. The executable also documents its
  arguments and fails on an actual occupied loopback port.

## Coverage and checks

The thresholds increase from 97% lines and 94% branches to **99% lines and
97% branches**. No coverage exclusions or test-selection patterns changed.

| Run | Passed | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Base, Node 24.22.3 | 201 | 98.14% | 96.17% | 95.72% |
| Candidate, Node 22.23.4 | 214 | 99.67% | 97.82% | 97.39% |
| Candidate, Node 24.22.2 | 214 | 99.62% | 97.82% | 97.62% |
| Candidate, Node 24.22.3 | 214 | 99.67% | 97.86% | 97.39% |
| Candidate, Node 26.13.0 | 214 | 99.67% | 97.87% | 97.62% |

Each candidate run passed `npm run test:coverage` at the raised floors,
including the three exact CI Node versions. Small variations in listener
exception and callback coverage leave room above both thresholds. On the
baseline runtime, line coverage increased by 1.53 percentage points and
branch coverage by 1.69 points.

The Native model, Native history, spacing, storage, pairing view and household
key store now reach 100% line coverage across the four candidate runs. Native
history reached 98.08% branches, spacing 97.44%, pairing 95.24%, and the key
store 100%.

- `npm run check:consistency` passed with zero diagnostics.
- `npm run check:docs` checked 404 candidate links.
- `HARVEST_CANARY_DB='' npm run test:canary` passed 10/10 on Node 24.22.3,
  including byte-for-byte preservation of the disposable logger database.
- `npm run pack:local` passed the exact package inventory check.
- Gitleaks 8.30.1 (checksum verified) reported zero findings on repository
  history, the staged candidate, the four synthetic structured-log samples,
  and the packed archive. The log fixture also asserts redaction directly.
- `git diff --check` and the retired credential wording guard passed.

## Remaining gaps

Coverage is aggregate across the same package set. The remaining branches
include logger copy races and I/O exceptions, rare worker cleanup failures,
and HTTP failures after response headers have already been sent. These
remain untested under realistic filesystem and network failure scenarios.

All evidence here is from synthetic local fixtures. The disposable child
bridge test covers pairing, identity across restart and reinstall, stale
faulting, recovery and logger-source rollback. No installed owner bridge,
Apple client or public release is modified or claimed.
