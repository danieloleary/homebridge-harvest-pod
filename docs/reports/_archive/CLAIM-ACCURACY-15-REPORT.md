---
title: "Claim accuracy review for 1.5.5 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Claim accuracy review for 1.5.5”."
---

# Claim accuracy review for 1.5.5

Base main `bb3f0a0`. Reviewed H3, H4, M3 and L1 from REDTEAM-15.
Only documentation, a synthetic demo test and the lockfile workspace version
changed. No plugin behavior, pairing, storage or live configuration changed.

## Evidence limits

- H3. The [Garage walkthrough](../../../docs/PAIRED-WALKTHROUGH.md) records three native
  Siri misses on December 17, 2026. Quantity, outlet temperature and status
  remain unverified. Renaming is a proposed test. Shortcut speech needs
  separate client evidence.
- H4. The [HA test](../../../docs/HOME-ASSISTANT.md#disposable-home-assistant-proof)
  used Core 2026.12.1 with plugin 1.4.1. Seven values lingered about
  12 seconds after fault before a manual reload. Automatic expiry is unknown.
  Both charge readings recovered about 52 seconds after bridge recovery.
  Keep Apple Home paired to preserve rooms and automations.
- M3. The [25-case ledger](../../../docs/HARVEST-POD-MCP-TEST-CASES.md) separates six
  fixture answers, two requiring paired exports, one unavailable report,
  one partial schedule, thirteen absent capabilities and two gated controls.
  No agent routing or client acceptance inferred.
- L1. The [slider](../../../docs/demo.md) carries its synthetic label and assumed
  60-gallon reserve inside the card. Whole gallons round down and the
  alternatives use the unrounded budget.

## Local checks

- Node 24.22.3 on Linux, locked dependencies installed with scripts disabled.
  After correcting a README link that failed the package test, the full
  `npm run test:coverage` rerun passed 191/191 with zero skipped.
  Coverage was 98.13% lines, 96.21% branches and 95.68% functions.
- `npm run check:consistency` passed after synchronizing 1.5.5 summaries,
  the release link, workspace lock and reports index. `npm run check:docs`
  checked 394 internal links. External destinations were not verified.
- A local comparison with `toolDefinitions` confirmed sequential cases
  1–25 and registration for cases 1–10 using shower_in_progress for 2.
- The demo regression test exercised all 101 integer positions. Offline
  Chromium 156 at 360 px captured the local card with both labels at
  0 and 27% (below reserve), 28 and 31% (no full draw), 32, 40 and 41%
  (showers only), 42 and 100% (bath or shower alternatives). At 40%,
  27.584 gallons above reserve cover two showers. At 100%, five shared
  baths or fifteen showers fit. Captures stayed local.
- Targeted pattern scan of added lines and 15 synthetic log lines covered
  credentials, pairing codes and network addresses. No matches. No full
  history or archive scan.

No live Pod, Apple client, HA rerun, hosted demo, registry or release verified.
