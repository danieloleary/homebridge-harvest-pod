---
title: "VERIFY-16 · Homebridge evidence refresh | Harv archive"
description: "Archived Harvest Pod engineering report covering “VERIFY-16 · Homebridge evidence refresh”."
---

# VERIFY-16 · Homebridge evidence refresh

**2026-12-18 UTC · H2 remains open · draft unsent**

[Candidate checklist](../../../docs/HOMEBRIDGE-VERIFICATION.md) ·
[Release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.5.6) ·
[npm 1.5.6](https://www.npmjs.com/package/homebridge-harvest-pod/v/1.5.6)

## Archive and registry comparison

Fetched main and tag v1.5.6 agree at `1b4a6631250de8d52218b9d93927e4a4d324e9af`.
No independently approved 1.5.6 digest was available in the reviewed records.
The following values identify the 1,276,328-byte npm download. Using npm's
own value as the approval input would defeat the independent check.

```text
SHA-256  9b5365d2d0e41479028f9fc244e13fa6aa44f4161ef0b196f9dc2ab4cbbbc567
SRI      sha512-zRzRUbZ1T6aPTAE2SZvNuN5/EFpS8laus3KGXemx6fKEvFuy44VOjExd4u6usUws/obzb1SaxWcgOpgQgJtWmw==
```

npm latest pointed to 1.5.6. The computed SRI matched dist.integrity and
all four install locks. All 67 installed files matched the extracted download byte for byte in each prefix. npm recorded publication at 2026-12-18T07:22:25.819Z.
[Changelog](../../../CHANGELOG.md) lists December 17. Reconcile that date separately.
Run `npm run release:verify -- 1.5.6 "$APPROVED_SRI"` only with the original
review receipt. That approval-dependent gate was not run.

`npm run pack:local` enforced the [67-file allowlist](../../../scripts/pack-inventory.json).
Review covered root metadata and generated UI schema, documentation and
assets, core and worker, platform and UI, and MCP. No lab, test, local
storage or report files shipped. The initial private workspace pack used
0600 modes. Its paths and contents matched npm's 0644 entries.

On a disposable git export with files set to 0644 and umask 022, Node
26.13.0 and npm 11.20.0 produced a 1,275,908-byte archive with SHA-256
`dc495654154bd883e1c908a7ddd53df61c2d73df7ef890e185c57199b20b58cb`.
The decompressed tar was byte-identical to npm's. Recompressing that
local tar with Python gzip using zlib 1.3.2, level 9, mtime 0 and gzip
OS byte 255 reproduced the entire download. This explains the compression
difference without establishing prior approval.

## Exact install and runtime matrix

Each Linux x64 row used a new prefix, npm 11.19.1, the unmodified npm
download and `node test/packed-install.mjs "$prefix"`. Each lock contained
the plugin and 125 dependencies. Smoke exercised platform registration
and logger history through the packaged SQLite worker. Separately, Node
26.13.0 with npm 11.20.0 installed by exact registry spec with an empty
cache and passed the same smoke test. Lifecycle scripts were disabled.

```sh
npm install --prefix "$prefix" --ignore-scripts --engine-strict --no-audit --no-fund "$archive"
npm install --prefix "$other" --cache "$fresh_cache" --registry=https://registry.npmjs.org --ignore-scripts --engine-strict --save-exact --no-audit --no-fund homebridge-harvest-pod@1.5.6
```

Source suite after `npm ci --ignore-scripts`, Homebridge 2.5.1,
`npm run test:coverage`. No failures or skips.

| Node | Tests passed | Lines | Branches | Functions | Download smoke |
| --- | ---: | ---: | ---: | ---: | --- |
| 22.23.4 | 201 | 98.14% | 96.17% | 95.72% | Passed |
| 24.22.2 | 201 | 98.14% | 96.21% | 95.49% | Passed |
| 26.13.0 | 201 | 98.14% | 96.22% | 95.72% | Passed |

The [main](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247267524)
and [tag](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275)
job readbacks each showed seven successes. Hosted installs used rebuilds.
The disposable [child bridge test](../../../test/child-bridge.test.mjs) used staged
source and a software client. No household or physical client was tested.

## Privacy and documentation

- Branch checks on Node 24.22.3 passed coverage (201 tests), consistency and local documentation links.
- Checksum-verified Gitleaks 8.30.1, full redaction, inline allowances ignored.
  Git scan with `--log-opts=--all` covered 95 fetched commits. Directory
  scans covered the source export, downloaded gzip at archive depth two,
  extracted package and HARVEST_LOG_SAMPLE outputs on all three matrix
  versions plus Node 24.22.3. All returned zero findings.
- [Log assertions](../../../test/logs.test.mjs) verified events and rejected synthetic
  body and authorization leakage. On Node 24.22.3, `HARVEST_AUDIT_PREFIX`
  pointed at the exact 24.22.2 install for [privacy tests](../../../test/privacy.mjs).
  Both passed. The fixture observed five credential-free GETs. Following
  child processes with `strace -f -e trace=connect` showed eight Internet
  socket calls, all loopback. This observation covers only those exercises.
- `npm run check:published-links` failed at fetch. A curl fallback confirmed
  HTTP 200 for the release and main README including its release link and
  version summary. The proxy denied Pages home, demo and llms.txt with
  CONNECT 403. Deployed copy remains unchecked.
- The three Markdown changes are outside the package inventory. No release,
  live configuration, pairing state or service was changed. To undo the
  documentation refresh, revert the evidence commit.

## Homebridge submission draft

**Unsent.** A preliminary npm search for `homebridge-harvest-pod` found
this package and no clear equivalent among the Harvest or SANCO name
matches. Complete the equivalence review and resolve the open checklist
items before seeking Muse and owner authorization to submit.

> Please review [homebridge-harvest-pod 1.5.6](https://www.npmjs.com/package/homebridge-harvest-pod/v/1.5.6)
> for Homebridge verification. The HarvestPod dynamic platform presents six
> read-only instruments from Native or logger-db telemetry. Stale readings
> fault after 15 minutes. A disposable Homebridge 2.5.1 child bridge retained
> pairing and accessory identities across restart and reinstall in software
> HAP tests. We installed the published package on Linux x64 with Node
> 22.23.4, 24.22.2 and 26.13.0. The [release CI results](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275)
> cover additional platforms. These results use synthetic data. Physical
> equipment and Apple Home camera pairing remain unconfirmed for this review.
