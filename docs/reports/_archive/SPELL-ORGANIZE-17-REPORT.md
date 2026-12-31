---
title: "Spelling and report organization | Harv archive"
description: "Archived Harvest Pod engineering report covering “Spelling and report organization”."
---

# Spelling and report organization

2026-12-18 UTC · Base `5463a4a` · Homebridge plugin v1.6.0

## Owner copy

English dictionary review with nspell and a second pass with codespell found
no clear typos in the guides, website, settings, dashboard, PWA, agent replies
or other owner-facing strings. Owner wording stayed unchanged. Codespell also
checked OCR from the PNG assets and one frame per second of the demo. OCR
can miss small or transient text.

## Archive

Moved 64 reports into `docs/reports/_archive` and grouped the index by lane.
The underscore keeps historical evidence out of the Jekyll page build.
The index links to the files on GitHub. The shipped README links directly
to the [design tokens audit](../../archive/TOKENS-REPORT.md) at the time, so
that report stayed at the root during this pass. No shipped files moved.
The consistency check covered both locations.

## Local verification

- Linux, Node 24.22.3, UTC, synthetic fixtures only. All 220 tests passed
  under `npm run test:coverage` with 99.24% line and 97.56% branch coverage.
- `npm run check:consistency` and `npm run check:docs` passed. The latter
  checked 695 links against the checkout and supported URL patterns.
- `npm run pack:local` produced 73 entries. The exact inventory test passed.
- Gitleaks 8.30.1 found no leaks in the base history, sample fixture log
  or local package. The workflow pins the Darwin ARM64 checksum for every
  platform. For Linux x64, the upstream checksum list and GitHub release
  metadata agreed on the downloaded archive. The workflow remains unchanged.

No live Pod access, pairing changes, version change or publication.
