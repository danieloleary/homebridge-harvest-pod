---
title: "FIX-16 merge-train repair | Harv archive"
description: "Archived Harvest Pod engineering report covering “FIX-16 merge-train repair”."
---

# FIX-16 merge-train repair

December 18, 2026 · Gate clone `main` · Base `5aa6b7c` · Node.js 26.13.0,
npm 11.20.0

The local candidate passes all 220 fixture tests, both coverage thresholds,
and the consistency check for 1.5.6 and 20 read-only MCP tools.

## Baseline

The clean merge-train checkout at `5aa6b7c` reproduced the following failures.

| Check | Result |
| --- | --- |
| `npm run test:coverage` | 201 passed, 19 failed. 99.17% lines, 97.30% branches. |
| `npm run check:consistency` | Three diagnostics (changelog and both agent indexes). |
| `npm run check:docs` | 17 missing-anchor diagnostics in the README. |

## Repairs

- The sweep merge `13e436d` selected older MCP tool and schema implementations.
  Restored the contracts and response logic from `a9a9cfb` together with the
  metric fields and partial-schedule contract from `e6fe354`. Stale schedule
  sentences report source age, flow results report covered and requested
  intervals, runtime answers explain coverage, and absent metadata remains
  nullable. Input schemas require paired runtime bounds and preserve bounded
  error explanations.
- The coverage merge `23d66c8` lost the saved platform name comparison.
  Restored the comparison with the default Harvest Pod name and retained the
  shared transport selection.
- Restored README Markdown boundaries so the six-accessory table and guide
  anchors render. Reconciled the duplicated demo markup with one vessel,
  the external slider script, the token stylesheet, SEO metadata, and the
  synthetic and local setup disclosures. Repaired front matter and evidence
  markup in the related Pages entry documents.
- The consistency checker now accepts an optional leading `Unreleased`
  heading and still requires the next heading to match the package version.
  Restored independence, synthetic-use, and local-enrollment copy in both
  identical `llms.txt` files. Indexed this receipt.

## Local evidence

| Check | Result |
| --- | --- |
| Focused affected fixture tests | 89 passed, zero failed. |
| `npm run test:coverage` | 220 passed, zero failed, zero skipped. 99.24% line coverage, 97.56% branch coverage, 97.00% function coverage. |
| `npm run check:consistency` | Zero consistency diagnostics. |
| `npm run check:docs` | Passed. 694 candidate documentation links checked, including the receipt. |
| Pages metadata and parsed body | Valid for the home, demo, character, and reports entry pages. |
| Structured log fixture | Passed startup, denied read, stale fault, recovery, and secret redaction checks. |
| Bounded privacy scan | Zero sensitive-pattern matches in added candidate text and 15 synthetic structured log records. |

The fixture suite retains its original assertions, test selection, and
coverage floors of 99% lines and 97% branches.

## Gate scope

Evidence comes from local synthetic fixtures and static documentation checks.
The demo fixture exercises all 101 charge values with the restored markup.
Managed Playwright browser binaries and Gitleaks were unavailable in this
checkout environment. Browser rendering and a full release privacy scan
remain open for the release gate.

This receipt covers the local merge-train fix. Live installation and public
release remain subject to the separate Muse approvals in `AGENTS.md`.
