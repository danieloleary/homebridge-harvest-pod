---
title: "Privacy and security review · December 18, 2026 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Privacy and security review · December 18, 2026”."
---

# Privacy and security review · December 18, 2026

**Staged on privacy-16** from main v1.5.6 (`1b4a663`). Remote enrollment
remains closed. No live installation, release, account, pairing or service
change. [Owner privacy guide](../../../docs/PRIVACY.md) ships in the package.

## Threat model and decisions

Treat the bridge account, Homebridge administrators and configured storage
as trusted. A network observer, a curious household client, an agent acting
on hostile instructions and a compromised dependency have different access.
A compromised bridge process can read both settings and telemetry.

| Boundary | Exposure and decision |
| --- | --- |
| Pod → bridge → clients | Native uses credential-free GETs with redirects disabled. The listener defaults off, then loopback. Private IPv4 binding exposes plaintext HTTP. An on-path peer can read, replay or alter traffic including the dashboard itself. Prefer loopback or isolate trusted hosts. Numeric Host and matching browser Origin constrain rebinding and cross-origin use but provide no encryption. |
| Settings and bearer keys | Owner access covers full state, MCP, history and audit. The owner secret is recoverable from config and potentially backups. Household keys open only the two exact tank/glance GETs. Up to 32 random keys have SHA-256 fingerprints and separate metadata. Revocation checks the next read. Keys lack automatic expiry. Use one per client and rotate after exposure. |
| Browser and agent | Dashboard uses a page variable. Harv stores a household key and last tank sample in origin storage. Any script on that origin is trusted. Sign out and clear site data on shared devices. Chat providers, Shortcuts, Apple Home and backups have independent copies and policies. |
| Flow and history | Flow timing and repeated tank samples can reveal routines, including likely absences. Avoid identity or occupancy decisions. Household scope excludes raw history but polling can reconstruct patterns. Native SQLite caps each address at 8,928 rows and 31 days relative to its newest sample, pruning on flush. Idle and former sources persist. Logger snapshots can contain more than the requested range. Logger originals and optional paired exports remain owner-managed. See the guide for deletion. |
| Audit and availability | Listener memory holds 128 admitted events for known operations. Times, scopes, key IDs, tool names and status can reveal behavior. Restart clears them. Unknown paths, early rejects and throttles are omitted. HTTP success can include a tool error. Fixed minute windows allow 120 owner, 120 household total, 12 per household key and 30 denied attempts before 429. Public assets bypass these counters. Authentication precedes throttling. Shared budgets, window boundaries and 32 sockets leave denial-of-service risk. |
| MCP | Owner-only POST, 20 read-only tools, four in flight, 64 KiB JSON cap, bounded nesting, method and schema checks. Schedule reads can reach the configured Pod. Paired reports can expose room and cost information from an owner-selected file. A misled agent with the owner key can still export sensitive results. Restrict clients and review agent permissions. No Act tools or remote connector in the archive. |

## Changes and limitations

- `packages/homebridge/http.mjs` rejects ambiguous Host, Origin, Authorization
  and Content-Type fields. Audit reads, including denied reads within budget,
  now leave an event visible on the next read. Only fixed operation names
  enter the log. Dashboard state requests refuse redirects, omit ambient
  credentials and clear the input before awaiting authentication.
- `household-keys.mjs` checks the directory, rejects linked key files,
  creates mode 0600 files and tightens older permissive files. SQLite
  trusted schema is off. Existing installations using a symlink for the
  key directory should move it to private storage before upgrading.
  The checks assume a trusted parent and cannot prevent a privileged
  filesystem race. Native history and key stores enable SQLite secure
  deletion for future row removals. This cannot erase backups, journals,
  old freed pages or storage-device remnants.
- The Actions workflow already pins checkout and setup-node by commit,
  grants read-only contents and disables credential persistence. It now
  pins the Gitleaks macOS archive digest in Git instead of fetching the
  expected hash at runtime. Verified the archive against the release
  checksum. Review both on upgrades. npm CI uses the lock and disables
  install scripts. Direct runtime dependencies are exact. Consumer
  transitive versions can vary. Registry audit and pattern scans cannot
  rule out malicious packages, unrecognized secrets or personal data.

## Verified locally

Linux x64, Node 24.22.3, synthetic inputs only.

- Clean locked install with scripts disabled. npm audit reported zero known
  vulnerabilities in the workspace graph. Consistency and documentation
  checks passed.
- Coverage suite passed 203/203, 98.15% lines and 96.20% branches, including
  25 catalog questions plus ten additions, disposable bridge tests,
  scoped revocation, rate limits, audit, header and storage regressions.
  SQLite canary passed 10/10. System Chromium 156 passed 3/3 UI tests.
- Packed 68 files, installed with scripts disabled and passed the packaged
  worker check. Both packed privacy fixtures passed under strace. Observed
  Internet socket addresses were loopback only and the fake Pod received
  five GETs without authorization or cookies in the polling scenario.
- Gitleaks 8.30.1 with redaction and inline allowances disabled found no
  matches in available Git history, candidate files, fixture log or
  packaged contents. The scan covers the local checkout and fetched refs.

The Playwright CDN returned HTTP 403. Pinned browser builds, WebKit,
macOS, ARM64 and the full Node matrix remain unverified locally. No live
client, user network, external provider or published artifact was tested.

To roll back this candidate, restore the base code and restart only with
owner approval. No schema migration or pairing reset is needed. Keep
private file permissions. Rollback cannot restore deleted data.
