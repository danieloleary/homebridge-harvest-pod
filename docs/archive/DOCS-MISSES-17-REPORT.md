---
title: "Documentation review · 1.6.0 | Harv archive"
description: "The documentation review for Harv 1.6.0 covers setup, verified Siri phrases and the limits of remote enrollment."
---

# Documentation review · 1.6.0

2026-12-18 UTC · `docs-misses-17` · base `origin/main` at `5463a4a`

## What owners can rely on

- The release is open for local use, starting with one user. Hosted demos use synthetic data. Remote household enrollment remains closed.
- The README, Pages, pairing guide and Siri test now identify exactly three owner-confirmed native phrases — “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. Native Siri has no bath-count grammar. Use Harv’s app or a local agent for estimates. Spoken Shortcut delivery remains unverified.
- Apple Home gets six accessories. Tank Temp repeats charge. Home chooses tile visibility. The pump and valve show measured state. There is no boost button.
- The catalog distinguishes 20 read-only MCP tools from the 25 acceptance questions and future proposals. Historical results retain their original versions.
- Moved synthetic demo building, polling internals and storage details to CONTRIBUTING. Removed duplicate setup, troubleshooting and Home Assistant copy.

## Local checks

Linux x64, Node 24.22.3, synthetic fixtures only.

- `npm run test:coverage` passed 220/220 with 99.24% lines and 97.56% branches.
- `npm run check:consistency` found zero diagnostics. `npm run check:docs` checked 681 links. Parsed both Pages FAQ blocks and compared owner FAQ answers and Siri wording across surfaces.
- `git diff --cached --check` passed. Gitleaks 8.30.1 found no leaks in the staged patch or fixture logs. The workflow pins the macOS ARM checksum for all platforms. The local scan used the Linux x64 checksum from the upstream release manifest. The workflow is unchanged.

The release scope and Siri results came from the owner. No live client or Pod was tested. No changes to runtime, pairing, the 300-second polling floor, observation-based stale handling, artwork or package versions. No publication or announcement.
