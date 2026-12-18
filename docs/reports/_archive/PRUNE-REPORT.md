---
title: "Harvest Pod npm package audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest Pod npm package audit”."
---

# Harvest Pod npm package audit

The plugin now unpacks to **246,660 bytes**, down **1,292,141 bytes (84.0%)**.
Both measurements use actual `npm run --silent pack:local` archives for
`homebridge-harvest-pod@1.1.3` on Linux with Node 24.22.3 and npm 11.19.1.

| Build | Files | Unpacked bytes | Tarball bytes |
| --- | ---: | ---: | ---: |
| origin/main at `bee9d14` | 55 | 1,538,801 | 1,390,615 |
| Pruned | 35 | 246,660 | 147,148 |

## Packaging and Pages

`stagePackage` in `scripts/pack-local.mjs` now copies an explicit list of
root files and owner references. New Pages content stays out of npm by
default. The three runtime directories, schema generation and dependency
merge are unchanged. The accessory guide and battery image support the
README offline. The illustrated Harv guide stays together with its two
site images, which account for 1,215,122 bytes alone.

The README and accessory guide link to GitHub for omitted references.
All Pages sources remain in place, including the previously excluded
`docs/BUILDER-PROMPTS.md` and `docs/PAIRED-ANALYSIS.md`. Local Markdown
links and image paths under `docs/` resolved. Jekyll was unavailable in
the cloud workspace, so this was a source check only.

## Verified locally

- `npm run test:coverage` passed 49 of 49 fixtures with no skips, including
  disposable child bridge pairing, restart, reinstall, stale fault and recovery.
  Lines reached 93.38% (floor 86%) and branches 89.79% (floor 83%).
- The new packaging fixture checks the staged docs tree, excluded root
  guides and local Markdown links.
- The archive paths and sizes matched npm JSON. A disposable npm install
  loaded the plugin and registered `HarvestPod` with a stub Homebridge API.
- `npm run test:canary` passed 9 of 9 with a synthetic SQLite replay of
  `familyRows` via `loggerFixture`. The same nine checks passed with
  imports redirected to the installed package. No live hardware was used.
- The CI banned-string grep returned no matches. Gitleaks 8.30.1 found
  no leaks in the candidate history, fixture log or compressed package.

## Pack listing and classification

The Ship rows are the complete pruned archive. Both size columns use
unpacked bytes. The two Markdown files grew slightly from GitHub links.

| Package path | Decision | Before | After | Reason |
| --- | --- | ---: | ---: | --- |
| `CHANGELOG.md` | Ship | 2,417 | 2,417 | Release notes and upgrade guidance |
| `LICENSE` | Ship | 1,074 | 1,074 | MIT terms |
| `MAINTENANCE.md` | Repo-only | 2,583 | — | Maintainer schedule and release procedure |
| `README.md` | Ship | 13,066 | 13,391 | Owner installation, pairing and usage guide |
| `assets/logo.svg` | Ship | 2,138 | 2,138 | Plugin logo used in the README |
| `config.schema.json` | Ship | 3,214 | 3,214 | Homebridge settings schema with the staged UI path |
| `design-tokens.json` | Ship | 1,623 | 1,623 | Shared visual settings for owner surfaces |
| `docs/_config.yml` | Repo-only | 256 | — | Jekyll configuration |
| `docs/_layouts/default.html` | Repo-only | 1,235 | — | Pages HTML template |
| `docs/ACCESSORY-PRESENTATION.md` | Ship | 2,950 | 3,090 | Apple Home service names, ordering and pairing continuity |
| `docs/API-CENSUS.md` | Repo-only | 15,089 | — | Firmware route research |
| `docs/app-design.md` | Repo-only | 1,895 | — | Companion app design brief |
| `docs/HARVEST-POD-DESIGN.md` | Repo-only | 7,725 | — | Design specification for contributors |
| `docs/HARVEST-POD-MASTER-PLAN.md` | Repo-only | 13,980 | — | Product roadmap and release criteria |
| `docs/HARVEST-POD-MCP-CATALOG.md` | Repo-only | 8,468 | — | Tool planning catalog including proposed controls |
| `docs/HARVEST-POD-MCP-TEST-CASES.md` | Repo-only | 4,860 | — | Acceptance scenarios and grading |
| `docs/HOMEBRIDGE-VERIFICATION.md` | Repo-only | 2,880 | — | Maintainer verification checklist and client evidence |
| `docs/images/harv/harv-model-sheet.png` | Repo-only | 999,847 | — | Illustration reference sheet for the Harv page |
| `docs/images/harv/harv.png` | Repo-only | 215,275 | — | Portrait used only by the Harv page |
| `docs/images/logo.svg` | Repo-only | 2,008 | — | Pages header logo |
| `docs/images/thermal-battery.png` | Ship | 93,988 | 93,988 | Battery illustration embedded in the README |
| `docs/index.md` | Repo-only | 1,522 | — | Pages landing page and navigation |
| `docs/llms.txt` | Repo-only | 803 | — | Pages index for agents |
| `docs/MAINTENANCE.md` | Repo-only | 267 | — | Pages link to the maintainer guide |
| `docs/meet-harv.md` | Repo-only | 1,079 | — | Standalone illustrated character guide for the website |
| `docs/openapi.yaml` | Repo-only | 6,755 | — | Draft firmware contracts tied to census evidence |
| `docs/SCORECARD.md` | Repo-only | 4,190 | — | Metric definitions for project evaluation |
| `llms.txt` | Repo-only | 1,889 | — | Builder index for repository materials |
| `package.json` | Ship | 889 | 889 | Generated npm metadata, dependencies and plugin entry point |
| `packages/core/answers.mjs` | Ship | 7,647 | 7,647 | Owner answers and draw calculations |
| `packages/core/flow.mjs` | Ship | 1,546 | 1,546 | Water draw detection and classification |
| `packages/core/forecast.mjs` | Ship | 6,319 | 6,319 | Hot water availability forecast |
| `packages/core/index.mjs` | Ship | 7,025 | 7,025 | Shared telemetry state and transport selection |
| `packages/core/logger-db.mjs` | Ship | 5,928 | 5,928 | Read-only SQLite logger transport |
| `packages/core/model.mjs` | Ship | 7,627 | 7,627 | Observation normalization and freshness rules |
| `packages/core/native.mjs` | Ship | 4,700 | 4,700 | Direct Pod transport |
| `packages/core/package.json` | Ship | 217 | 217 | Core module metadata linked from the README |
| `packages/core/presentation.mjs` | Ship | 970 | 970 | Shared accessory names and icons |
| `packages/core/refill.mjs` | Ship | 3,713 | 3,713 | Refill rate and time estimates |
| `packages/homebridge/accessories.mjs` | Ship | 5,956 | 5,956 | HomeKit services and characteristic bindings |
| `packages/homebridge/config.schema.json` | Ship | 2,591 | 2,591 | Workspace schema used to generate the root schema |
| `packages/homebridge/homebridge-ui/pairing.mjs` | Ship | 1,511 | 1,511 | Child bridge pairing support |
| `packages/homebridge/homebridge-ui/public/dashboard.css` | Ship | 9,926 | 9,926 | Dashboard styles |
| `packages/homebridge/homebridge-ui/public/dashboard.js` | Ship | 13,519 | 13,519 | Interactive dashboard behavior |
| `packages/homebridge/homebridge-ui/public/homebridge-harvest-pod.png` | Ship | 6,394 | 6,394 | Custom UI icon and favicon |
| `packages/homebridge/homebridge-ui/public/index.html` | Ship | 6,298 | 6,298 | Settings and dashboard markup |
| `packages/homebridge/homebridge-ui/server.js` | Ship | 1,598 | 1,598 | Homebridge custom UI backend |
| `packages/homebridge/http.mjs` | Ship | 4,973 | 4,973 | Local dashboard and MCP HTTP routes |
| `packages/homebridge/index.mjs` | Ship | 2,633 | 2,633 | Homebridge platform registration and lifecycle |
| `packages/homebridge/package.json` | Ship | 826 | 826 | Plugin manifest linked from the README |
| `packages/mcp/history.mjs` | Ship | 5,508 | 5,508 | Historical telemetry analysis |
| `packages/mcp/index.mjs` | Ship | 1,457 | 1,457 | MCP server and tool dispatch |
| `packages/mcp/package.json` | Ship | 285 | 285 | MCP module metadata linked from the README |
| `packages/mcp/sentences.mjs` | Ship | 4,040 | 4,040 | Owner-facing spoken answers |
| `packages/mcp/tools.mjs` | Ship | 11,629 | 11,629 | MCP tool definitions |
