---
title: "Fix 17 · Merge gate repair | Harv archive"
description: "Diagnosis and local verification of the lane 17 merge checks for Harvest Pod."
---

# Fix 17 · Merge gate repair

Branch `fix-17` starts at `merge17` commit `87f5e0f`. Verification used
Linux x64, Node 24.22.3, npm 11.19.1 and synthetic fixtures only.

## Diagnosis and changes

- The root manifest and lockfile already pin the development dependency
  `github-slugger@2.0.0`. After `npm ci`, `npm ls github-slugger` confirmed
  that version. Demo, documentation links and presentation loaded normally.
  The untouched base passed 237 of 239 tests. Loading those three suites
  replaced three file failures with six individual tests.
- The merge dropped the closing YAML delimiters on both Pages indexes
  and left two answers for one FAQ key. Restored the delimiters, matched
  all six README answers to Pages and removed repeated links and guidance.
  Restored the home-screen article with one labeled synthetic figure per state.
- The metadata assertion covers all 93 Markdown files under docs, including
  65 archived reports. Added distinct titles and descriptions from their
  headings. Verified each original report body byte for byte. The underscore
  archive stays outside the Jekyll build.
- Restored the grouped report index, removed obsolete root links and updated
  seven backlog references to the archive. Each report now appears once.

## Local evidence

- `npm ci --ignore-scripts` followed by `npm run test:coverage` passed
  239 of 239 tests, zero skipped, with 99.24% line and 97.58% branch coverage.
- `npm run check:docs` checked 731 links against the checkout and URL patterns.
  `npm run check:consistency` returned zero diagnostics.
- `npm run pack:local` produced 73 entries. The disposable installation
  passed `node test/packed-install.mjs .local-build/consumer`.
- Gitleaks 8.30.1 found no leaks in the staged tree, synthetic sample log
  or extracted local package. The Linux x64 download matched the upstream
  SHA-256 manifest. The existing workflow pins the Darwin ARM64 checksum
  on Linux as well, so its scanner step remains a separate CI risk.

No tests, assertions, workflows, dependency files, runtime behavior or versions
changed. Harv remains read-only. No live access, deployment or publication.
