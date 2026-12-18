---
title: "SEO-16 report | Harv archive"
description: "Archived Harvest Pod engineering report covering “SEO-16 report”."
---

# SEO-16 report

December 18, 2026 · Dan · `seo-16` · staged candidate from `main` release
1.5.6 (`1b4a6631250de8d52218b9d93927e4a4d324e9af`).

## Search and answer-engine changes

- All 24 Pages documents have distinct, descriptive titles and descriptions,
  self-referencing canonical HTTPS URLs, Open Graph and Twitter card metadata,
  and JSON-LD WebSite and WebPage or FAQPage entries. The owner landing page
  and synthetic demo describe the read-only SoftwareApplication, published
  by O'Leary Good, LLC. The social image is the existing canonical Harv
  character (`docs/images/harv/harv.png`).
- The landing page and README answer four owner questions about Harv,
  read-only behavior, freshness and Siri evidence. The demo answers three
  questions about its synthetic inputs, reserve and read-only behavior.
  Each Pages FAQ uses the same front matter for visible answers and JSON-LD.
  The schema does not assert ratings, reviews, pricing or official endorsement.
- The README, Pages landing page, demo and mirrored `llms.txt` files retain
  the wedge, "The unofficial UI for Harvest: HARV." The README and Pages
  retain the owner-language opening question and Harvest team acknowledgment.
  The demo and Meet Harv link back to owner and agent guides. The README
  points to the canonical Pages landing page. Both demo links are explicitly
  labeled synthetic. Existing slider arithmetic and canonical artwork are used.
- The generated sitemap lists all 24 public HTML routes once, including the
  site and reports roots. The project `robots.txt` advertises that sitemap.
  A crawler's authoritative robots file is at its host root, so this project
  subpath cannot establish host-wide crawler policy. The Pages sitemap URL
  can be submitted directly after authorized publication.

[Pages owner guide](../../../docs/index.md) · [Synthetic demo](../../../docs/demo.md) ·
[Meet Harv](../../../docs/meet-harv.md) · [README](../../../README.md) ·
[Thank you, Harvest team.](https://www.harvest-thermal.com/)

## Verified candidate checks

Linux x64, Node.js 24.22.3, npm 11.19.1, synthetic fixtures, December 18, 2026.

| Gate | Result |
| --- | --- |
| `npm ci --ignore-scripts` | Passed |
| `npm run check:consistency` | Passed, v1.5.6 and 20 read-only MCP tools |
| `npm run check:docs` | Passed, 420 candidate documentation links and anchors |
| `npm run test:coverage` | 201/201 passed, 98.14% lines, 96.17% branches (97% / 94% threshold) |
| Disposable child bridge | Pair, restart, reinstall, stale fault, recovery and logger rollback passed in the fixture suite |
| `HARVEST_CANARY_DB='' npm run test:canary` | 10/10 synthetic canary checks passed |
| Chromium UI | 3/3 passed on Chromium 156.0.8078.79 |
| Local pack and disposable install | 67-file inventory, installed package worker test passed |
| Gitleaks v8.30.1 | History, staged candidate diff, synthetic fixture log and packed archive passed |
| GitHub Pages site build | Passed with official `ghcr.io/actions/jekyll-build-pages:v1.0.13`, Jekyll 3.10.0 |
| Rendered SEO and link audit | 24 distinct titles, descriptions, canonical URLs and parseable JSON-LD graphs. Seven FAQ answers match visible text. 24 sitemap entries, 186 same-site links and anchors passed. Harv image, robots output and mirrored agent index checked against source. |

The Pages check used the documentation directory as the build working
directory so the bundled relative-links generator could resolve Markdown
links. The rendered output was parsed as HTML and XML, including all in-site
link targets and anchors. The locked Playwright WebKit download returned HTTP
403 (domain forbidden) locally, so WebKit and the supported-runtime / OS matrix
remain checks for the existing branch-triggered CI run. The full CI receipt
is separate from these local fixture results.

The local package SHA-256 is
`28fea99cbce47dcf9ee42a4a2f87cb57aaada1e8cc8946dbb51e3ed5b90b4cb3`.
The reviewed package remains a staged local artifact. The candidate consists
of documentation, metadata and discovery files.

## Claim and publication boundaries

Source and social metadata describe the existing integration. No rank,
indexing, rich-result eligibility, native Siri success, household outcome or
new Home Assistant/Matter capability is claimed. Search engines decide
whether to use the metadata. The remote pilot remains synthetic with
household enrollment closed. ChatGPT Sites is an existing linked synthetic
demo, with deployment and its site metadata outside this repository lane.
GitHub README metadata is controlled by GitHub, so the README changes are
visible semantic copy and links.

The scope is the authorized candidate branch push. Pages publication,
merging `main`, npm release, announcements and live Homebridge changes
require their separate Muse approvals. All local evidence uses synthetic
fixtures. Rollback is a revert of this documentation commit on the candidate
branch. Retain the Homebridge pairing.
