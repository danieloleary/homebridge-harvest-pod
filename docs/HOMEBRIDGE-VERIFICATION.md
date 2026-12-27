---
title: "Harvest Pod Homebridge verification checklist | Harv"
description: "Review historical Homebridge integration checks and their stated scope. The checklist records dated evidence for specific builds."
---

# Homebridge verification checklist

Homebridge verified the plugin on December 23, 2026. See [verification #1454](https://github.com/homebridge/plugins/issues/1454). The evidence below is the December 18 review of 1.5.6. Its open gates and 15-minute test describe that build. Harv 2.2.1 uses a 30-minute freshness window. The plugin list icon is pending separately.

**homebridge-harvest-pod 1.5.6 · 2026-12-18 UTC · submission staged**

This review covers only [v1.5.6](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.5.6).
Homebridge decides [Verified Plugin status](https://github.com/homebridge/plugins/wiki/Verified-Plugins).
No request was sent. [Detailed receipts and draft](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/reports/_archive/VERIFY-16-REPORT.md)

## Candidate evidence

Fetched main and the peeled tag both resolved to
`1b4a6631250de8d52218b9d93927e4a4d324e9af`. The evidence commit is separate.

| Gate | Result |
| --- | --- |
| Approved archive | **Staged.** No independent approval receipt located. Obtain the recorded digest and compare it before closing this gate. |
| Registry | **Live.** npm latest was 1.5.6. [Downloaded archive](https://registry.npmjs.org/homebridge-harvest-pod/-/homebridge-harvest-pod-1.5.6.tgz), npm integrity and exact-install locks agree. |
| Source comparison | **Verified.** All 67 paths and file bytes matched the reviewed inventory and source build. With standard permissions the tar streams matched. Direct Linux npm gzip output differed. |
| Exact install | **Verified.** Three clean Linux x64 prefixes installed the download with scripts disabled and strict engines. A fresh-cache registry install of `homebridge-harvest-pod@1.5.6` also passed registration and packaged SQLite worker checks. |
| Published links | **Partial.** GitHub release and main README responded. Pages readback was blocked. npm publication was December 18 UTC, while the changelog said December 17 at the time of this review. |

Observed registry archive digests, pending independent approval comparison

```text
SHA-256  9b5365d2d0e41479028f9fc244e13fa6aa44f4161ef0b196f9dc2ab4cbbbc567
SRI      sha512-zRzRUbZ1T6aPTAE2SZvNuN5/EFpS8laus3KGXemx6fKEvFuy44VOjExd4u6usUws/obzb1SaxWcgOpgQgJtWmw==
```

## Runtime and fixture evidence

Homebridge 2.5.1. Local coverage used tagged source and synthetic fixtures.
The installed smoke test used the downloaded archive. Hosted jobs built their own packages.

| Node | Linux x64 coverage suite | Exact archive smoke | macOS 26 CI |
| --- | --- | --- | --- |
| 22.23.4 | 201 passed | Passed | [Passed](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275/job/154973813521) |
| 24.22.2 | 201 passed | Passed | [Passed](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275/job/154973813829) |
| 26.13.0 | 201 passed | Passed | [Passed](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275/job/154973813798) |

The [tag run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50247271275)
also passed Linux ARM64 packed smoke on Node 24.22.2, Linux child bridge
and SQLite canary, and Chromium and WebKit first-run jobs.

**Verified in fixtures.** A software HAP client paired from the disposable
child setup payload. Pairing and accessory/service IDs survived restart
and reinstall. Stale observations beyond 15 minutes faulted reads. Fresh
data restored readings. The logger rollback retained identity.

**Privacy receipts.** Gitleaks 8.30.1 reported zero findings in fetched
history, exported source, four synthetic log samples, the downloaded archive
and extracted package. Structured log tests covered startup, denied reads,
polling, drift, stale faults and recovery. The installed privacy fixture
passed both tests with only loopback Internet socket connections observed.

## Open at the time of the 1.5.6 review

- [ ] Obtain the approved archive receipt, run the [release comparison](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/MAINTENANCE.md#release-checklist), reconcile the UTC date and finish Pages readback.
- [ ] Obtain separate owner approval and an identity and rollback plan before live Native or logger-db testing. Hardware and firmware remain unverified here.
- [ ] Collect candidate-specific Apple Home camera pairing and tile evidence, Siri and Shortcut results, household dashboard and Glance rendering, Home Assistant recovery and an end-to-end Matter route.
- [ ] Complete equivalence review and Muse review of this candidate and privacy evidence. Obtain explicit submission approval. Record Homebridge's decision separately.
