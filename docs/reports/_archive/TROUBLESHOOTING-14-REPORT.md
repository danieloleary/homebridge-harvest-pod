---
title: "Troubleshooting and support path | Harv archive"
description: "Archived Harvest Pod engineering report covering “Troubleshooting and support path”."
---

# Troubleshooting and support path

Audit item 7 · `troubleshooting-path-14` · 2026-12-17 UTC

Base `origin/main` at `f080cdb432926553c4078b4b9fafe66ff80792ae`, which
includes tag `v1.3.0` at `e335cd1e29880d05b7d2fdeff7955d79968dc628`.

## Findings

- The issue chooser pointed to the removed `#homebridge-onboarding`
  heading. It now opens **Setup**. The documentation home and its agent
  index also point to **Setup**, replacing the obsolete
  `#install-harvest-pod` references.
  [Issue chooser](../../../.github/ISSUE_TEMPLATE/config.yml) · [Setup](../../../README.md#setup) ·
  [Documentation home](../../../docs/index.md) · [Agent index](../../../docs/llms.txt)
- Troubleshooting now directs plugin problems to GitHub Issues and
  security reports to the private reporting instructions. The security
  policy's broken link to the local access section now opens the current
  access, rate limit, and audit guidance.
  [Troubleshooting](../../../README.md#troubleshooting) ·
  [Private reporting](../../../SECURITY.md#report-a-vulnerability-privately)
- The stale-fault example follows a synthetic 12:00 UTC observation.
  HomeKit faults just past 12:15 UTC. A successful 12:19 UTC poll repeats
  that same sample, so the fault stays and Harv says what is stale.
  A fresh 12:24 UTC observation clears the fault and restores current
  answers on the running bridge.
  [Recovery example](../../../docs/SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing)

## Evidence

- `npm run check:docs` passed 93 internal link occurrences across the
  README, repository guides, both agent indexes, and issue chooser. The
  checker resolves candidate files, GitHub heading fragments, Pages paths,
  and local assets. GitHub service routes are checked by URL offline.
  Running the checker on the fetched base found all four broken references.
  The synthetic fixture covers valid links and missing files and fragments.
  The **Verify Harvest Pod** workflow runs the checker after `npm ci`.
  [Checker](../../../scripts/check-doc-links.mjs) ·
  [Link fixture](../../../test/doc-links.test.mjs) · [Workflow](../../../.github/workflows/verify.yml)
- On Linux x64 with Node.js 24.22.3, `npm run test:coverage` passed all
  145 tests with 97.62% line and 96.49% branch coverage. Fixtures verified
  the 300-second Native floor, read-only Native GET requests, the 15 tool
  names, the 25 catalog cases, Harv's stale response and scheduled
  recovery, and child bridge pairing and accessory identities through
  restart and reinstall. The `packages/` tree matches the fetched base.
  [Native recovery](../../../test/failure-honesty.test.mjs) ·
  [Read-only and floor checks](../../../test/security.test.mjs) ·
  [MCP contract](../../../test/mcp.test.mjs) · [Catalog checks](../../../test/reserve.test.mjs) ·
  [Pairing fixture](../../../test/child-bridge.test.mjs)
- `npm run pack:local` and the disposable-prefix install passed. The
  installed fixture registered the Homebridge platform and exercised the
  packaged logger worker and Native reads. The tarball SHA-256 was
  `371b190e58d60612c1ed9d6fd81933c0bde0b22c8ddb4aa5d0f59b14bb8ee7fe`.
  The pinned Gitleaks 8.30.1 scans reported zero findings for the Git
  history, synthetic sample log, tarball, and extracted package.
  [Installed package fixture](../../../test/packed-install.mjs) ·
  [Log fixture](../../../test/logs.test.mjs)
- GitHub returned HTTP 200 for Issues and the security policy. The
  unauthenticated advisory URL returned HTTP 302 to GitHub sign-in.
  [Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues) ·
  [Private advisory form](https://github.com/danieloleary/homebridge-harvest-pod/security/advisories/new)

## Open questions

- Do the deployed GitHub Pages links resolve after publication? The
  cloud proxy returned 403 on requests to the Pages host. The candidate's
  Pages paths passed the local source check.
- Is the private advisory form available from an owner's signed-in
  GitHub session? The observed response stopped at sign-in.
- What are the results of the GitHub-hosted macOS and Linux ARM64 jobs?
  The recorded fixture and package passes are from Linux x64.
