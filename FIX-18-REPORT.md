---
title: "Harvest Pod lane 18 merge verification | Harv"
description: "Fixture results for the comfort ledger, learned schedule, site copy and Homebridge package on fix-18."
---

# Lane 18 merge verification

**Staged on fix-18.** Based on merge20 at `40dc491`, including verify-fix-18 and comfort-ledger-18. Merge `d7fd022` integrates schedule-learned-18 at `201a5ce`. Merge `a909dba` integrates site-sync-18 at `3bf2d21`. No publication or live installation.

## Resolution

One history read supplies forecasts, charging runs, the comfort ledger and both observed schedule summaries. The MCP catalog and output contract retain 21 read-only tools.

- `schedule_read.learned` counts first refill hours, distinct daily lows and full pump-off peak drawdowns. An evening can qualify independently of a full day.
- `schedule_read.learned_schedule` mirrors `comfort_ledger.learned_schedule`. It summarizes recurring hourly windows and the median charge trough over well-sampled days.
- Either pattern or a rate selector supports a partial answer. Programmed intervals, reserve and vacation hold remain unknown. The combined fixture verifies a 6 am refill start within a 6–9 am window, a flat minimum spanning two hours, and expiry of both summaries after 16 minutes.
- The demo keeps the interactive ledger, labels the second synthetic logger example separately and uses the site update’s showers-first capacity estimates.

## Local verification

Linux x64, Node 24.22.3, synthetic fixtures and disposable storage.

| Check | Result |
| --- | --- |
| npm test and npm run test:coverage | 263 passed in each run, zero failures or skips. Coverage reached 99.30% lines and 97.51% branches. |
| MCP fixture grading | 25 catalog questions and 11 additions passed contract checks. |
| npm run test:canary | 10 passed |
| npm run test:ui | 6 passed in Chromium 156 |
| npm run check:consistency | Zero diagnostics. Root, lockfile and plugin agree on 1.6.3. |
| npm run check:docs | Local documents and anchors verified |
| npm run pack:local and packed-install | 74 archive entries. Disposable install passed registration and logger reads. Installed manifest has supports-hap and version 1.6.3. |
| Gitleaks 8.30.1 | No findings in candidate changes, extracted package text or synthetic fixture log. |

The checks cover local behavior. No released site, household system or external client was verified.
