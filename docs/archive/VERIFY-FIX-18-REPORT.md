---
title: "Homebridge verification fix — lane 18 | Harv archive"
description: "A review of Homebridge verification feedback, package keywords, version alignment and CI checks for lane 18."
---

# Homebridge verification fix — lane 18

**2026-12-19 UTC · staged for Muse review**

Base: `main` and tag `v1.6.3` both resolved to
`cc1170c4e44ce93bdbb038fdb506db5c5da7f9a9`.
Candidate branch: `verify-fix-18`. All test inputs were synthetic and all
installations were disposable. The release and resubmission gates belong to Muse.

## Feedback and fixes

The [December 19 Homebridge bot result](https://github.com/homebridge/plugins/issues/1454#issuecomment-7866267134)
reported two failures and 26 passed lines against npm 1.6.3.

| Failed check | Cause | Candidate evidence |
| --- | --- | --- |
| `keywords` must declare a supported transport | The published root manifest is generated from `packages/homebridge/package.json`. It omitted both transport keywords. | Added `supports-hap` beside `homebridge-plugin` in the plugin manifest. Both keywords appear in the staged and installed archive. HAP is the implemented transport. |
| GitHub version must match npm | The private root workspace was fixed at 0.0.0, whereas the plugin and npm were 1.6.3. | Root package and both root lockfile version fields now read 1.6.3, matching the plugin workspace and its lockfile entry. The existing CI consistency command and packer reject drift in any of those fields. The existing post-publication link gate additionally compares GitHub main's root manifest against the intended version. |

The keyword guard rejects either missing keyword, including malformed keyword
metadata. The root remains a private workspace. The new checks run during
normal consistency, packaging and published-link commands. The contributor
checklist requires a synchronized version bump, package review, new npm
publication, matching GitHub main and npm readback, and approval before a
resubmission. The maintenance release checklist links to it.

An independent privacy-gate issue surfaced during local verification. The CI
scanner used the Darwin ARM64 Gitleaks checksum for all platforms. The
Linux x64 download failed that checksum. The workflow now pins the three
platform-specific SHA-256 values from the
[Gitleaks 8.30.1 checksums](https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt).
The Linux x64 checksum and scanner execution both passed. The scanner
version, verification strength and scan targets are retained.

Hosted verification also exposed an existing WebKit test failure in the
synthetic malformed live-estimate fixture. Both
[base main](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50440848341/job/155636488599)
and the [first lane run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50497033068/job/155811892197)
timed out waiting for the injected PWA reading to appear fresh. That test
now blocks service-worker registration in its mocked browser context,
fixes the synthetic browser clock and checks the actual injected response.
The separate end-to-end PWA service-worker test retains its real worker and
offline assertions. No application code or archive bytes changed. Local
WebKit installation was blocked by the Cloud network policy (HTTP 403
from the browser CDN), so the hosted runner supplies WebKit evidence.

## Audit of every previously passed check

All 26 passed lines have candidate or current repository evidence below. The
official Homebridge bot has yet to evaluate the next published release.
The audit uses its [package checks](https://github.com/homebridge/plugins/blob/latest/src/plugin-checks/workspace/index.ts)
and [repository checks](https://github.com/homebridge/plugins/blob/latest/src/plugin-checks/github-repo.ts)
as the reference.

| # | December 19 passed check | Evidence |
| --- | --- | --- |
| 1 | Installation successfully installed | Verified: clean local archive install with strict engines, lifecycle scripts disabled, and the installed-package smoke test passed. |
| 2 | Package JSON homepage exists | Verified: HTTPS project README URL retained in the archive. |
| 3 | Package JSON bugs.url exists and is valid | Verified: HTTPS project issues URL retained and issues page responded HTTP 200. |
| 4 | Package JSON keywords include homebridge-plugin | Verified: installed archive retains the keyword, now alongside supports-hap. |
| 5 | Package JSON engines.node supports Node 22 | Verified: upstream latest Node 22.24.0 satisfies the existing range. |
| 6 | Package JSON engines.node supports Node 24 | Verified: upstream latest Node 24.24.0 satisfies the existing range. Local Node 24.22.3 test run also passed. |
| 7 | Package JSON engines.homebridge supports Homebridge 2.5.1 | Verified: npm latest Homebridge 2.5.1 satisfies the retained range. |
| 8 | Package JSON initializer function found | Verified: installed entry imports and registers the HarvestPod platform in packed smoke. |
| 9 | npm package has not been deprecated | Live readback: npm latest 1.6.3 has no deprecated field. Recheck the next release. |
| 10 | Config Schema JSON exists and parses | Verified: generated archive root config.schema.json parses. |
| 11 | Config Schema JSON contains valid JSON Schema | Verified: AJV draft-07 compilation with upstream settings succeeded. The existing UI password format is ignored as an annotation. |
| 12 | Config schema has valid type | Verified: schema.type is object. |
| 13 | Config schema has valid properties for object | Verified: 14 properties. |
| 14 | Config schema has valid pluginAlias | Verified: HarvestPod. |
| 15 | pluginAlias matches registered platform/accessory | Verified: installed initializer registers HarvestPod. |
| 16 | pluginType is platform | Verified: schema.pluginType is platform. |
| 17 | Config schema contains name property | Verified: populated schema.properties.name. |
| 18 | Dependencies exclude homebridge as runtime/peer/bundled | Verified: absent from runtime, optional, peer and bundle fields. |
| 19 | Dependencies exclude hap-nodejs as runtime/peer/bundled | Verified: absent from runtime, optional, peer and bundle fields. |
| 20 | Security has no known dependency vulnerabilities | Verified: clean consumer npm audit --omit=dev reported zero vulnerabilities across 126 dependencies. |
| 21 | Security has no unsafe code patterns | Verified: upstream static safety patterns scanned all 10 matching JS/TS/JSON files in the archive with zero findings. All runtime source bytes equal the previously passed published archive. |
| 22 | Security has no privilege escalation attempts | Verified: the packed manifest has no lifecycle scripts. Installed privacy checks passed with eight loopback Internet connection attempts and zero non-loopback attempts. |
| 23 | GitHub repository is public | Live readback: GitHub API visibility public. |
| 24 | GitHub repository is not archived | Live readback: GitHub API archived false. |
| 25 | GitHub repository issues enabled | Live readback: GitHub API has_issues true. |
| 26 | GitHub repository contains releases | Live readback: GitHub API releases list includes v1.6.0 and earlier releases. |

## Package and test receipts

- `npm ci --ignore-scripts` installed the pinned workspace dependencies.
- `npm run check:consistency` returned zero diagnostics and
  `npm run check:docs` checked 744 links.
- Focused pack, published-link and release-gate tests: 18 passed, zero failed.
  Regressions cover the 0.0.0 root drift, each lockfile version field, missing
  and malformed keywords, propagation to the staged manifest, and stale
  GitHub root package metadata. In a disposable source copy both the actual
  consistency command and the packer exited nonzero for the original root
  version mismatch and for the missing HAP keyword.
- `npm run test:coverage` on Linux x64, Node 24.22.3: 257 passed, zero failed
  or skipped on the final rerun. Coverage 99.25% lines, 97.63% branches, 97.27% functions.
  This includes software HAP pairing, identity persistence through restart
  and reinstall, stale faulting, recovery and logger rollback.
- `HARVEST_CANARY_DB= npm run test:canary`: 10 passed.
- Local Chromium 156 browser fixture suite, including the real PWA service
  worker and the corrected network mock: six passed, zero failed.
- `npm run pack:local`: exact 73-file inventory. Installed tarball smoke:
  one passed, including the initializer, generated schema and packaged worker.
- Installed privacy fixture under socket tracing: two passed, all eight
  Internet connections were loopback. The test exercised read-only polling,
  settings, REST and MCP with synthetic storage.
- Gitleaks 8.30.1 scans of fetched history (129 commits before the lane
  commit), candidate source, synthetic log, local archive and extracted
  package: zero findings. Linux scanner checksum matched upstream.
- `git diff --check` passed.

The downloaded npm 1.6.3 archive matched the registry-advertised SHA-512.
Comparing extracted file paths and bytes against it showed exactly two
changed files of the same 73-file inventory. Both are manifests containing
one added keyword, supports-hap. The generated config schema, runtime
sources, dependency declarations, README and owner assets match the
published bytes.

Local prepublication test archive, 1.6.3:

```text
SHA-256  4e241fbff5a1038ef1d91d4fc2a0b5bee838bcd6daf2af948df5135d45ae1f0e
SRI      sha512-eESjft5P5p5F8W4lOHA9Q0NBaFxeIdzOGwoonDBO9uLrsQ4OqbP8ssOgh82z/ehPgUg8OCP+Y29bcyGizy+POA==
```

This digest identifies the local metadata-fix test archive. The npm
registry already has an immutable version 1.6.3. The staged version was
intentionally retained to synchronize with the current registry version
as requested. A fresh patch candidate needs its own archive and approval.

## Muse release and resubmission handoff

- [ ] Review this branch and the [prevention checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md#homebridge-verification-prevention-checklist).
- [ ] Choose the next unused patch version (for example, 1.6.4), bump the
  plugin and root versions together, refresh the lockfile, update release
  copy and changelog, and repeat consistency, coverage, pack, exact install
  and privacy gates on the final release revision. Use supported-runtime CI
  evidence for that revision.
- [ ] Obtain approval for the exact new archive and release source. Land the
  matching version on GitHub main, then publish the new npm version under
  the established [maintenance release checklist](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/MAINTENANCE.md#release-checklist).
- [ ] Confirm latest npm version and keywords, verify the approved digest
  with `npm run release:verify`, and verify that the root package.json on
  GitHub main matches npm. Run `npm run check:published-links` after the
  authorized GitHub release and Pages updates.
- [ ] With submission approval, post `/check` on its own line in
  [Homebridge verification issue #1454](https://github.com/homebridge/plugins/issues/1454)
  and record the new official result.

No npm publication, release creation, live installation, or issue comment
was performed by this lane.
