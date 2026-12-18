---
title: "Release gate 14 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Release gate 14”."
---

# Release gate 14

Audit item 5 · 2026-12-17 UTC · Linux x64 · Node.js 24.22.3 · npm 11.19.1

## Findings

- The prior checklist asked for an npm readback. The new command gives
  maintainers a repeatable gate. The Pages demo now points readers to the
  release notes.
- `npm run release:verify -- <version>` checks the public npm `latest` tag,
  hashes the downloaded tarball, and installs the exact version from npm
  with its own cache. It checks the installed manifest and lockfile, then
  reads the tag again before printing a UTC receipt. A failed check leaves
  the release unverified.
- The README links the v1.3.0 release and the maintenance procedure. It
  lists the Node.js minimum for each supported series, 22.23.4, 24.22.2,
  and 26.13.0. Changelog dates come from the npm registry's publication times
  in UTC.
- The branch starts from `origin/main` at
  `f080cdb432926553c4078b4b9fafe66ff80792ae` and changes the maintainer checks
  and documentation. The fixture suite covers read-only readings,
  the 300-second Native poll floor, stale answers, all 15 MCP tool names,
  and child-bridge pairing and accessory identity.

## Evidence

| Check | Result |
| --- | --- |
| Public npm readback | `npm run release:verify -- 1.3.0` passed at `2026-12-17T18:00:41.494Z`. `latest` matched before and after the clean npm install. The archive digest and the installed package receipt agreed. |
| GitHub release readback | The v1.3.0 release link returned HTTP 200. [GitHub release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.3.0) |
| Negative CLI check | `npm run release:verify -- 9.8.7` exited 1 against public npm and emitted no current receipt. |
| Synthetic release fixtures | 9 passed. Cases cover the success receipt, wrong or moving tag, missing integrity, changed bytes, install failure, and a version, source, or integrity mismatch in the consumer. |
| Coverage | `npm run test:coverage` passed all 153 tests. Package coverage was 97.62% lines and 96.49% branches. The disposable Homebridge child paired through a software HAP client, kept its identities through restart and reinstall, faulted stale reads, and recovered. |
| Local candidate package | `npm run pack:local` and the disposable tarball-install smoke test passed. The installed plugin registered with Homebridge and exercised logger history and Native fixture reads. |

The [public npm tarball](https://registry.npmjs.org/homebridge-harvest-pod/-/homebridge-harvest-pod-1.3.0.tgz)
matched this SHA-512 integrity value.

`sha512-FfCSYf9LCIjgGwscK3yUDzmKAJ3E+F/+11c6iothn0cCMpqq6AC1isR7j9eG7uo8rGiu1mJmSiwBC0htFqrPgA==`

The local candidate tarball had SHA-256
`22473eda5c7a91e2caa764a9a8c8079b6d1db4b0797d71eda8ea46bd213a98df`.
Gitleaks 8.30.1 reported no matches in the candidate source, repository
history, synthetic log sample, package archive, or extracted package.

## Open questions

- The local evidence is from Node.js 24.22.3 on Linux x64. The hosted
  minimum-version matrix and native Linux ARM64 job still need their
  own receipts for this branch.
- The registry receipt covers the already published npm package. Muse
  still owns review and approval for any future publication or live
  installation, including client checks on approved hardware.
