---
title: "Clubhouse lane 15 report | Harv archive"
description: "Archived Harvest Pod engineering report covering “Clubhouse lane 15 report”."
---

# Clubhouse lane 15 report

**2026-12-18 UTC · `clubhouse-15` · base `main` / `v1.4.2`**

Fetched origin and the release tag. Both refs resolve to
`034a6a055156e3fe6316137a54db9af97ec3fa2f`, the base of this branch.

## Delivered

- [Community clubhouse](../../../community/README.md) indexes six standalone
  Discussion seed drafts with their intended GitHub categories.
- [CONTRIBUTING](../../../CONTRIBUTING.md#community-governance) welcomes Harvest
  employees, owners and builders under one evidence and privacy standard.
  Dated replies, versioned reports, evidence tiers and reviewed
  fixture-backed PRs provide a way to update knowledge over time.
- [Clubhouse-first support policy and rota](../../../community/SUPPORT.md) routes
  questions, compatibility reports and early ideas to Discussions,
  actionable plugin work to Issues, and vulnerabilities to private
  reporting. The README, issue chooser, templates and maintainer guide
  carry the same policy. The rota is proposed, with both slots unassigned
  until volunteers accept and the second-maintainer role vacant.
- [Second-maintainer invitation](../../../community/second-maintainer-ask.md) is
  staged and unsent. It describes a sustainable alternating weekly
  commitment, a contribution and review pathway, and the owner approval
  requirement for elevated access.
- The unreleased changelog records the owner-facing documentation change.
  The documentation checker recognizes the GitHub Discussions service
  route and validates the new community Markdown. Its fixture covers both.

## Discussion launch

GitHub GraphQL readback at 02:05 UTC on 2026-12-18 confirmed Discussions
was enabled, with the standard categories and zero discussions. The
welcome seed was attempted using the connected GitHub integration.
GitHub rejected `createDiscussion` with `FORBIDDEN` and
`Resource not accessible by integration`. A retry after an empty
readback returned the same error. No discussion was created. The
remaining seeds are staged for an account with Discussions write access.

| Seed | Category | Status |
| --- | --- | --- |
| [Welcome to the Harvest Pod clubhouse](../../../community/discussions/welcome.md) | General | Staged, posting blocked |
| [Open variant reports](../../../community/discussions/open.md) | Q&A | Staged |
| [Radiant variant reports](../../../community/discussions/radiant.md) | Q&A | Staged |
| [Multifamily variant reports](../../../community/discussions/multifamily.md) | Q&A | Staged |
| [Native-only reports](../../../community/discussions/native-only.md) | Q&A | Staged |
| [Show your Harv](../../../community/discussions/show-your-harv.md) | Show and tell | Staged |

[GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions)

Native-only is a transport cohort that can overlap any hardware variant.
Each thread invites reports, separates absent fields from genuine zeroes,
asks for sanitized evidence and welcomes dated corrections. None claims
variant support without evidence. When the write permission is available,
check the existing titles to avoid duplicates, use each file's first
heading as the title and the remaining Markdown as the body, and read
back the title, category, body and URL. The recruitment draft remains
unsent.

## Gates

Cloud Linux x86-64, Node.js 24.22.3, npm 11.19.1, Homebridge 2.5.1.
Dependencies installed from the lockfile with lifecycle scripts disabled.
All fixture checks ran in disposable storage with UTC enabled.

| Check | Verified result |
| --- | --- |
| `npm run test:coverage` | 179/179 passed, zero failures or skips. Lines 97.98% (floor 97%), branches 96.78% (floor 94%). |
| Pairing and freshness | Coverage suite verified disposable child bridge QR/HAP pairing, persisted IDs across restart and reinstall, stale faults and recovery. |
| `HARVEST_CANARY_DB= npm run test:canary` | 10/10 passed using a generated synthetic SQLite database, including source immutability. |
| `npm run check:docs` | 167 internal documentation links checked. |
| `git diff --cached --check` | Passed. |
| `npm run pack:local` | Built a local v1.4.2 tarball (54 entries) for scanning. |
| Privacy scan | Checksum-verified Gitleaks 8.30.1 found zero leaks in fetched history, staged changes, synthetic sample log, archive and extracted package. The retired credential-claim check passed. |

## Scope and privacy

The candidate changes community documentation, owner-facing support
routing, the changelog, and the documentation checker and its fixture.
The plugin, read-only transport code, package versions, polling
configuration, existing pairing identities and design tokens were
untouched. Native retains the 300-second polling floor and backoff.
Harv reports stale data from the original source observation time
after 15 minutes and discloses unavailable data. No live Pod or installer login was used.
Homebridge configuration and pairing material came from disposable fixtures.

All new examples are labeled synthetic. The drafts link to the existing
canonical Harv model sheet. No new artwork, installation photography or
household readings appear in the candidate. Logs and local packages
remain in ignored disposable build storage. Live hardware and
client-specific evidence are outside this documentation lane.

Public scope authorized for this lane is the six welcome/seed
Discussions and the `clubhouse-15` branch push after gates. The
second-maintainer invitation, volunteer assignments, governance changes on
main, releases and npm publication await their respective approvals.
