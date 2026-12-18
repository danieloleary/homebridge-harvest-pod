---
title: "Consistency sweep | Harv archive"
description: "Archived Harvest Pod engineering report covering “Consistency sweep”."
---

# Consistency sweep

Base `034a6a0` (main, v1.4.2). Reviewed December 18, 2026 UTC.

## Drift found and fixed

- The release link and maintenance example pointed at 1.3.0. The workspace
  lockfile still recorded 1.4.1. The plugin manifest now supplies the
  expected version for checks and the release command. No dependency changed.
- The first three changelog headings used two different formats and 1.4.0
  still said candidate. All 13 stable dates matched npm publication times
  in UTC. The 97-question census includes partial and missing answers.
- The catalog mixed proposed capabilities with shipped tools and overstated
  energy reports and schedule data. The owner table now separates the 20
  registered read-only tools from roadmap questions and gated controls.
- README, Pages and the demo disagreed on the introduction and thanks.
  They now share the README copy, Harvest Thermal link and release summary.
  Both entry points link the two synthetic demos. The two agent indexes
  now have identical text and absolute links.
- The README and checklist missed the isolated Home Assistant proof.
  The guide preserves the tested 1.4.1 build, seven readings across six
  accessories, stale-value caveat and recovery. The checklist separates
  release evidence from an official Homebridge designation.
- Pages linked outside its published directory. Those references now
  target GitHub. The archived FAQ anchor was broken. The link checker
  now covers root Markdown and the [report index](../../../docs/reports/index.md)
  preserves the original paths of all 40 reports.

## Checks

- `npm run check:consistency` uses the plugin manifest and MCP registry.
  CI runs it after installation. In disposable copies it rejected both
  a demo changed to v1.3.0 and a Pages index changed to 19 tools.
- `npm run check:docs` checks internal targets and anchors. GitHub service
  routes get syntax checks. The v1.4.2 GitHub release returned HTTP 200.
  Exa retrieved the two public demos, Meet Harv and Harvest Thermal links.
- `npm run release:verify -- 1.4.2` passed against public npm on December 18
  UTC, including latest, tarball integrity and a fresh disposable install.
- On Linux x86-64 with Node 24.22.3, `npm run test:coverage` passed
  179 tests with 97.98% line and 96.78% branch coverage. The disposable
  child kept its pairing and IDs through restart and reinstall, faulted
  stale reads and recovered. The documentation check covered 290 links.
- Gitleaks 8.30.1 found no leaks in the staged tree or synthetic fixture log.

## Remaining

The Reddit and Groups.io community references in the API census could
not be independently retrieved. Their availability remains unknown.
Public URL checks cover existing pages only. This branch does not deploy
Pages, change the hosted ChatGPT demo or publish a package.

Successful native Siri answers, spoken Shortcut delivery, Apple Home
presentation, household Home Assistant discovery, Glance rendering and
Matter still need client evidence. Official verification remains pending.
No live installation, pairing state or product code changed.
