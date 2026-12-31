---
title: "Harv search and answer-engine review | Harv archive"
description: "A review of search metadata, owner answers and publisher links on the Harvest Pod site."
---

# Harv search and answer-engine review

Staged on `seo-aeo-17` from `origin/main` at `5463a4a` (v1.6.0). Local checks ran on 2026-12-18 UTC with Node.js 24.22.3 on Linux x64.

## What changed

- The [owner guide](../index.md) and [README](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/README.md) answer six questions, including how to connect without an installer login, the 300-second minimum between scheduled cycles and why repeated observations can go stale. The README points to the canonical Pages guide and flags agent-provider privacy.
- The [demo](../demo.md) labels its synthetic inputs in search and on the page. At 79% charge, 218.96 × 0.79 − 60 leaves about 113 equivalent gallons above reserve. That supports eleven showers **or** three shared baths under the example assumptions. The slider and video use no household readings.
- The shared layout uses the configured publisher URL in the footer and Organization markup. The software entity uses the canonical Pages root, the Harv alias and a separate GitHub reference. The canonical Harv social image stays in place. Each FAQ still has one source for visible answers and JSON-LD.
- Privacy, architecture, firmware watch and the release notes template now have distinct metadata. Their descriptions include them in the existing sitemap. No runtime, pairing, artwork, version or workflow changes were made.

## Local evidence

| Check | Result |
| --- | --- |
| npm run test:coverage | 222 passed, zero failed. Lines 99.24%, branches 97.56%, functions 97.23%. Includes synthetic slider checks at 0–100% and new Pages metadata and README checks. |
| npm run check:docs | 696 candidate links checked against the checkout and service URL shapes. |
| npm run check:consistency | Zero diagnostics. |
| Temporary LiquidJS render with local Jekyll URL and JSON filter equivalents | Parsed 28 JSON-LD graphs. Each route matched its canonical, Open Graph URL, page entity and one sitemap entry. All ten structured questions and answers matched visible HTML. |
| Gitleaks 8.30.1 | No findings in the staged checkout or synthetic fixture log. |

[O’Leary Good](https://olearygood.com/) is the exact HTTPS destination in the README and rendered footer. Exa retrieved the O'Leary Good Company homepage. The local proxy refused the direct curl tunnel with HTTP 403, so the origin HTTP status and redirect chain remain unverified.

The existing Verify workflow selects a platform archive but pins the Darwin ARM64 checksum for every platform. Linux verification can fail there. For the local scan, the Linux x64 archive matched both the GitHub release API digest and the [published checksums](https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt).

These checks cover a local candidate. No hosted Jekyll build, indexing, search placement, live Pod, pairing or client behavior was verified. No deployment, package publication or announcement was performed.
