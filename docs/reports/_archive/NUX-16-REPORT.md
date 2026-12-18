---
title: "NUX 16 · Connect your own Pod | Harv archive"
description: "Archived Harvest Pod engineering report covering “NUX 16 · Connect your own Pod”."
---

# NUX 16 · Connect your own Pod

Lane requested by Dan, December 18, 2026. Candidate `nux-16`, fetched
`main` at `1b4a6631250de8d52218b9d93927e4a4d324e9af` (v1.5.6).

**Household enrollment is closed.** The local journey uses disposable
synthetic fixtures. Real household setup, hosted sign-in and external
agent connections require their respective evidence. The branch is staged
for Muse review, with no release or live installation change.

## Walk as a new owner

Grades describe the first-time journey: A = repeatable and verified in the
named test environment, B = clear instructions with partial evidence,
C = discovery or guidance gap, F = blocked or unavailable. Local grades
apply to synthetic fixtures only. Hosted grades apply to the real-Pod
journey unless explicitly marked synthetic.

| Step | Baseline | Candidate | What a stranger can do now and evidence |
| --- | --- | --- | --- |
| Discover Harv and install | B | B | README, Pages and agent index now link directly to local setup and a synthetic builder path. Homebridge plugin search and a real Pod installation were not exercised. |
| Connect the Pod | A | A | Enable the child bridge, choose Native Pod or Segmented network, run Test Connection, save and restart. Baseline Chromium settings test exercised a fake Native Pod and SQLite logger previews. Disposable child bridge proof is in the suite. |
| Get a scoped key | B | A | Enable local access, generate the owner key and complete the save/restart. Generate a named household key for each glance or Shortcut. The settings UI exercises issuance/hide/revoke, and credentials checks verify that a household key cannot authorize MCP or full dashboard reads. |
| Local login | B | A | Dashboard `/` uses the owner key. The public sign-in page now links to the household-key glance `/pwa/` and shows a failed-owner-key message next to Connect. The PWA accepts only a household key and sign-out clears its stored key and reading. |
| First local glance | A | A | The Chromium tests check a 32% dashboard fixture and a separate 68% PWA fixture with capacity and refill estimates, source time, stale/expired handling and offline behavior. Capacity counts are alternatives above reserve. |
| Local agent connection | B | A | The owner MCP address is visible in settings after save/restart. The SDK initializes, lists the catalog, and calls `tank_state` using a disposable owner key. No household key can call it. Named Muse and Codex client connections from Dec 17 remain owner-reported. |

## ChatGPT Sites and Muse Spaces

| Step | ChatGPT Sites baseline → candidate | Muse Spaces baseline → candidate |
| --- | --- | --- |
| Discovery | C → B (synthetic). Public demo link existed. Sites metadata from the owner account says the demo is public, published and remix enabled, with `can_remix` true for this account. It was absent from the accessible featured template gallery. No stranger eligibility was established. | F → C (synthetic). No Harv Space/template URL or verified creation flow in the repo. The guide now distinguishes a local Muse agent from a hosted Space and provides a shared synthetic starter prompt. |
| Create my own | C → B (synthetic instructions). Remix if offered, otherwise start a private Site with the prompt. New Site creation and remix were not exercised. | F → C (conditional synthetic instructions). Creation and template availability unverified. |
| Scoped key | F → F. Household and owner keys are for the local listener; there is no exchange for hosted grants. | F → F. Same scope and enrollment boundary. |
| Login | F → F. Platform sign-in and the proposed Harv owner login are separate. No stranger sign-in or real Harv enrollment UI was exercised. | F → F. No Space sign-in evidence or authorized Harv enrollment UI. |
| First glance and use | F → F (real Pod). B → B (synthetic instructions); the existing demo is labeled in repo copy, but its live page could not be fetched in this environment. | F → F (real Pod). F → C (synthetic instructions). No hosted Space first-glance or use evidence. |
| Agent connect | F → F. The published demo's Sites metadata query for MCP returned “The published Site does not declare an MCP server.” The local SDK cannot establish ChatGPT client compatibility. | F → F (hosted). Local Muse guidance exists and its connection was owner-reported on Dec 17; no hosted Muse Space tool call verified. |

The direct unauthenticated request to the demo failed at the Cloud network
proxy (HTTP CONNECT 403). This is an audit-environment constraint, and
establishes nothing about availability to a real visitor. Sites metadata
is account-scoped and does not prove the visitor UI, login, or any actual
reading. There is no Muse Spaces connector or verified Space URL available
for this audit. A synthetic private build prompt is staged in the owner
guide. No new hosted project, publication, or access change was made; the
lane authorizes the Git branch push and leaves live and public release
changes behind the Muse gates.

## What changed

- [README](../../../README.md), [Pages index](../../../docs/index.md), [demo](../../../docs/demo.md)
  and both agent indexes now expose the local path and synthetic-only
  builder guide directly, with the closed enrollment disclosure.
- [Connect your agent](../../../docs/CONNECT-YOUR-AGENT.md) starts with the Pod vs
  Homebridge address distinction, least-privilege key choices, and local
  steps. It gives ChatGPT Sites and Muse Spaces a synthetic-only starter
  prompt, describes the scope of platform sign-in, and names the real
  enrollment blockers. The guide is already in the npm pack inventory.
- Settings show the owner dashboard, glance and owner MCP addresses from
  the draft service address and port, with enable/save/restart instructions.
  The dashboard sign-in directs household-key holders to the glance and
  gives an inline wrong-key or rate-limit message. Existing design tokens
  and vessel layout are retained. The design source describes the updated
  owner guidance. Browser assertions cover the route link, household-key scope error,
  navigating to the glance and signing in and out, whitespace-only owner
  sign-in, default/edited addresses and closed enrollment text.
- The consistency check guards the enrollment disclosure and hosted demo
  guide on each public entry point.

## Privacy and release blockers

The [remote pilot](../../../docs/REMOTE-PILOT-15.md) lab uses loopback only with a
synthetic owner, pre-enrolled disposable certificate and memory-only grant
store. It proves a protocol exercise, with separate `tank.read` and
`flow.history` grants and a signed connector job, but cannot enroll a real
household. Missing production account login, recent reauthentication and
CSRF checks, device enrollment and verified fingerprint confirmation,
certificate rotation, durable cross-household isolation and revocation,
networked acknowledgements and audit/deletion operations remain blockers.
The [privacy and liability gate](../../../docs/REMOTE-PILOT-PRIVACY.md) requires
accountable leads, controller and recipient/processor review, retention,
withdrawal, deletion and breach drills, and security, legal, privacy and
owner approval before any household, including volunteers. Flow history
can expose occupancy and routines. Do not expose the local HTTP listener,
create a tunnel, share keys through a builder, or deploy a remote relay.

## Verification

Linux x64, Node 24.22.3, locked dependencies via `npm ci --ignore-scripts`.
All Pod data, keys, storage and TLS certificates used in the tests were
disposable synthetic fixtures. No real-house or hosted network was used for
the fixture tests.

| Check | Result |
| --- | --- |
| `npm run test:coverage` | Verified 201 passed, 0 failed, 0 skipped. 98.14% lines, 96.21% branches, 95.49% functions. Includes all 25 catalog questions, ten additions, disposable child bridge pairing, identity persistence across restart/reinstall, stale fault/recovery and synthetic remote protocol cases. |
| `HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui` | Verified 3/3 before and after the changes with Chromium 156.0.8078.79. Candidate includes a fresh browser session attempting a household key on the owner form, navigating to the glance, signing in, checking 32% charge and signing out, before owner login. The standalone PWA check verifies 68%, estimates, offline and expiry, and revocation. |
| `node --test test/privacy.mjs` | Verified 2/2 against the settings server and platform with separate storage. Issued and revoked a scoped key, read the glance, initialized the local SDK and checked the tool list and calls. Observed five credential-free GETs on the fixture Pod, with no extra polls from client queries. |
| `npm run check:consistency`, `npm run check:docs`, Git whitespace checks | Passed. Zero consistency diagnostics, 424 candidate internal links checked. |
| `npm run pack:local`, disposable consumer install and `node test/packed-install.mjs` | Passed 1/1 on the candidate tarball. Package inventory, packaged worker, Native/logger reads, zero charge and household glance verified; remote lab modules absent. |
| Privacy scan | Gitleaks 8.30.1 with verified tool checksum and full redaction found no secrets in staged candidate changes, fixture/coverage, UI/privacy and packed-install logs, or the nested package archive. |

No WebKit, Apple Home app, Siri voice, real Pod, stranger account, or new
Site/Space client proof was obtained in this lane. Tests authorize no live
or public release change.

## Rollback and handoff

Revert this branch's candidate commit to restore the earlier owner copy
and settings. No config schema, pairing state, local key permissions,
remote enrollment code, telemetry, design tokens or release version changed.
Review the candidate and test evidence with Muse before any subsequent
release or live installation. For eventual hosted acceptance, use a separate
stranger account, open a private synthetic copy, sign in, verify its label,
ask the example question, log out, then test the consent/revocation and
freshness journey with synthetic fixtures once the privacy gate permits it.
