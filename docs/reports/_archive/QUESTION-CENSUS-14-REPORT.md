---
title: "Question census 14 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Question census 14”."
---

# Question census 14

Branch `question-census-14` starts from `origin/main` at `d792749`, plugin
1.4.0. [The census](../../archive/QUESTION-CENSUS.md) maps 97 synthetic questions to
the original 15 tools. On that baseline 51 were answered, 24 partial and
22 missing. Seven partial questions now have direct bounded answers
(rows 18, 20, 21, 25, 57, 81 and 83). Sampled persistence while away
remains partial because readings can miss intervening stops.

## What changed

All 15 names and inputs remain available in their original order. The
[20-tool catalog](../../../docs/HARVEST-POD-MCP-CATALOG.md) and the
[Family Question Set](../../../docs/HARVEST-POD-DESIGN.md#family-question-set)
include the five additions. Each returns a Harv sentence, structured
measurements, units and source freshness.

- `guests_tonight` combines planned showers, optional shared baths and
  other equivalent gallons against today's fresh reserve budget.
  `laundry_ok` checks an owner-supplied hot water estimate including zero.
  Neither assumes a refill or knows an appliance's program.
- `yesterday_summary` and `week_summary` use the last complete UTC day
  and Monday-through-Sunday week. Sample-based gallons and pump runtime
  have independent coverage. Gaps over 15 minutes are excluded.
- `leak_watch` checks one specified interval for positive hot flow,
  including trickles. It reports the longest observed span and cannot
  confirm or exclude a leak. It runs no background job.

The existing `heat_pump_state` already reports runtime from midnight UTC.
A morning guarantee would require future draws and charging start times.
The captured settings provide no away flag or confirmed schedule intervals.
Filter life, freeze risk, noise, carbon and savings versus gas all lack
necessary inputs. The census records those limits.

## Verified locally

Linux x64, Node 24.22.3, synthetic fixtures and disposable storage only.

- `npm run test:coverage` passed 173 of 173 tests with 97.85% line and
  96.67% branch coverage. This includes the original 25-question contract
  check, all 20 schemas, SDK calls, pairing persistence across restart and
  reinstall, stale faults and recovery.
- `node --test test/census.test.mjs test/privacy.mjs` passed six checks
  including the 300-second native polling floor. No installer login,
  pairing change, Pod write or polling change was added.
- `npm run check:docs` passed. The locally packed tarball installed in a
  disposable prefix and passed `test/packed-install.mjs` with its worker.
- Checksum-verified Gitleaks 8.30.1 found no leaks in the base history,
  sample log, staged candidate diff or extracted package.

No live target was accessed. No release, client voice recognition or
live household results are claimed. Reverting the branch change restores
the previous catalog without any pairing or storage migration.
