---
title: "Harv backlog audit · 17 | Harv archive"
description: "A review of outstanding Harvest Pod work after lane 16, with priorities for setup, release checks and hot water estimates."
---

# Harv backlog audit · 17

**2026-12-18 UTC · main `5463a4a` · plugin v1.6.0**

Start with the broken setup path and release checks. Then give owners a better answer to “When will I have hot water again?” Harv can measure how fast the Thermal Battery refills. The next useful step is to show when charging has actually started in the past.

## What came off the list

This is the working queue after [RANK-16](../reports/_archive/RANK-16-REPORT.md). R numbers below refer to its 42 rows. The [master plan](../HARVEST-POD-MASTER-PLAN.md) governs scope. I checked the [changelog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CHANGELOG.md), reports, [25 cases](../HARVEST-POD-MCP-TEST-CASES.md), [97 questions](QUESTION-CENSUS.md), guides, source and tests. The tracked [bug](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/.github/ISSUE_TEMPLATE/bug_report.yml) and [feature](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/.github/ISSUE_TEMPLATE/feature_request.yml) forms collect reports and requests. There is no checked-in issue export or separate backlog file. The older zero-issue snapshot says nothing about today's GitHub queue. No issue tracker changes.

| Prune or merge | Evidence and limits |
| --- | --- |
| Close “add °F/°C” for dashboard instruments | [Button](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/index.html), [conversion and browser preference](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/dashboard.js) and [pack inventory](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/scripts/pack-inventory.json) put it in v1.6.0 source. Synthetic Chromium check below. Corrected README and accessory guide. [SWEEP-16](../reports/_archive/SWEEP-16-REPORT.md) scopes safety text, planning, Siri and glance separately. HomeKit already sends Celsius. No registry or installed-device claim. |
| Close R5 integration and the implementation portion of R4 | [FIX-16](../reports/_archive/FIX-16-REPORT.md), [privacy changes](../reports/_archive/PRIVACY-16-REPORT.md), [key store](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/household-keys.mjs) and [99/97 thresholds](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/package.json) are in-tree. Keep client revocation and candidate checks. |
| Retire the changelog’s “Unreleased” setup, navigation and demo work from planning | [Setup](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/README.md), [docs entry](../index.md), [interactive synthetic demo](../demo.md) and [tests](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/demo.test.mjs) exist. Reconcile release attribution against the exact artifact before moving historical notes. [Verification](../HOMEBRIDGE-VERIFICATION.md) still covers 1.5.6. |
| Close duplicate builds of the six accessories, first-run flow, spacing guard, Native history and glance | [Mapping](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/accessories.mjs), [first run](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/first-run.test.mjs), [spacing](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/pod-spacing.test.mjs), [history](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/native-history.test.mjs) and [PWA](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/pwa-ui.mjs) cover local behavior. Keep field, recovery and setup regressions below. |
| Retire “build MCP”, “add refill ETA”, current guest budget and historical leak review | [20 read-only tools](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/tools.mjs), [wire checks](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/mcp-audit.test.mjs) and [refill math](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/refill.mjs) exist. Cases 6 and 9 still lack full data. Cases 19 and 23 require continuous or predictive behavior. The old 17 validated analyses do not count as client passes. |

## Ranked work

Rank reflects harm from misleading answers or blocked setup first, then daily usefulness and reach. Sizes estimate focused effort including fixtures, excluding approval and observation time. **S** ≤1 day, **M** 2–3 days, **L** 4–10 days, **XL** multiple weeks or external coordination. Gated items stay parked regardless of impact.

| Rank | Size | Outcome and check for completion | Origin |
| ---: | :---: | --- | --- |
| 1 | M | Restore setup guidance. Reconcile the owner-key rejection and blank listener URLs below. Exercise denied and blank keys, port changes, saved settings and all three links in Chromium and WebKit. | R3, new regression |
| 2 | M | Restore reproducible release checks. Review scanner pins per platform, rerun clean install, inventory, privacy and runtime matrix on one digest. Reconcile UTC release dates and Pages evidence. Preserve the missing prior approval receipt as unknown. | R2, R15, [VERIFY-16](../reports/_archive/VERIFY-16-REPORT.md) |
| 3 | L | Protect continuous history. Keep the incumbent producer until coverage, clock, aggregate spacing, overlap, rollback and seven-day soak meet [cutover criteria](../reports/_archive/POLLER-CUTOVER-15-REPORT.md). Exercise logger copy races, worker cleanup, gaps and backfill. | R1, R11, R16 |
| 4 | M | Explain missing readings. Separate stale, denied, unreachable and malformed from equipment faults or unknown internet. Distinguish configured zero reserve, budget fallback, measured capacity and unknown schedule reserve on both transports. | R7, R9, [manual review](../reports/_archive/DOCS-REVIEW-16-REPORT.md) |
| 5 | L | **Observed refill schedule.** Group covered charging starts by local day and time, show count, spread, gaps and last observation UTC. Test DST, sparse history, changed plans and idle periods. Use one explicit tariff and zone across refill and evening estimates. | R6, R20, R31, census 30–47 |
| 6 | L | Prove both transports from QR to fresh data on a disposable bridge. Check six accessories, stale faults, restart, upgrade and reinstall with stable identity. Verify key rotation, revocation, offline expiry and iPhone glance. | R3, R4, R14 |
| 7 | S | Repeat the [Siri test card](../SIRI-FAMILY-TEST.md). Record native target matches and spoken Shortcut delivery separately, including a stale answer. Retain earlier misses. | R8 |
| 8 | M | Grade all 25 utterances per local agent and version, including partial schedules, conditional exports, refusals and missing tools. Verify routing and stale wording. | R13 |
| 9 | M | Repeat [HA HomeKit Device proof](../HOME-ASSISTANT.md) on a disposable bridge. Test automatic expiry without reload, recovery, seven entity IDs, six accessories and switch snapback. The 1.4.1 synthetic test saw stale values linger. | R10 |
| 10 | L | Version firmware and equipment fixtures. Detect route, unit and clock drift. Require supported read contracts before reporting energy periods, optimization intervals or schedule reserve. | R12, R19, R24, cases 6/9/21 |
| 11 | M | **Vacation preheat readiness.** Compare an owner-entered return time and planned demand with reserve and observed refill history. Offer a reminder with uncertainty. Test missing return time, DST and stale data. No away flag is available. | New, census 61, R20 |
| 12 | L | Extend current guest budgets to arrival-time forecasts. Combine owner-declared away windows with sampled flow, anomaly and sensor disagreement checks. Report blind spots and avoid occupancy claims. | R17, R20, R26 |
| 13 | XL | **Native Home Assistant integration.** Assess a read-only local adapter consuming the shared cache. Prove discovery, stable unique IDs, unavailable states and recovery without another Pod poller or touching Apple pairing. | New, separate from R10 |
| 14 | XL | **Matter v2.0 goal.** Test HA bridging end to end first. Track Homebridge support separately. For native matter.js, prove commissioning, mapping, stale recovery and read-only behavior in a target controller. Review HeaterCooler independently. | R34, R40, [plan](../HARVEST-POD-MASTER-PLAN.md) |
| 15 | XL | Validate paired thermostat, meter, tariff and weather joins. Build recovery, morning brief, coast, tank discipline, night cooling and freeze guidance only with measured coverage and applicable equipment. | R21–23, R25, R30–31 |
| 16 | XL | Compare equivalent periods, price shifts, model scenarios and join dated carbon data. Disclose missing intervals and assumptions for each comparison. | R27–28, R35 |
| 17 | M | Add optional service dates and equipment-specific reminders. Tie owner examples and reproducible synthetic guides to [scorecard](../SCORECARD.md) measures. | R29, R32 |
| 18 | L | Rehearse independent maintenance and support escalation. Keep verification submission, outreach and public drafts gated separately. | R15, R18, R33 |
| 19 | XL | Keep remote access closed pending isolation, consent, revocation, retention and transport review. Require a separate client proof before expanding scope. | R36–37 |
| 20 | XL | Defer the combined home dashboard, sibling modules, seasonal guides and managed offerings until shared data quality and owner demand are demonstrated. | R38–39, R41 |
| 21 | XL | **Boost mode, vacation dispatch and reserve writes remain blocked.** Require a supported control contract, independent safety review and explicit opt-in outside v1. | R42, cases 24–25 |

## Where Harv draws the line

- **Boost.** The owner supplied the finding that `next_soc` is proven controller-owned. **Do not retry it.** [HEATER_BOOST](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/model.mjs) helps describe heat-call stage. It does not establish a hot-water boost command or confirmation. Harv can say “I can check how much hot water you have. I can’t start a boost.”
- **Refill.** [Measured runs](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/refill.mjs) pool net gains over at least ten continuous minutes. Active minutes to full, an assumed EV2-A price window, historical starts and the controller’s next start are distinct. [schedule_read](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/mcp/tools.mjs) can return a selector while intervals and reserve remain unknown. Synthetic example for rank 5 — “I saw charging start before breakfast on four of five mornings I could check. I can’t see when it’ll start next.”
- **Vacation.** A return reminder belongs with planning. Actual preheating belongs with gated controls. Never infer a vacation from silence or present an estimate as a scheduled action.

Keep the Pod read-only, with at least 300 seconds between Native checks of the same Pod and no installer login. Preserve pairing and cached identity. Age from the source observation in UTC. Duplicates never renew it. After 15 minutes fault HomeKit and label the last reading stale. Hide expired dashboard values at 60 minutes. Preserve zero and unknown separately.

## Local verification · synthetic fixtures only

- Node 24.22.3 on Linux x64. `npm run test:coverage` passed 220/220 with 99.24% lines and 97.56% branches. Coverage excludes the separate browser suite.
- Chromium 156, `npm run test:ui` passed 2/3. [test/ui.mjs](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/ui.mjs) lines 90 and 108 expect “Enter the owner key…” while [dashboard.js](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/homebridge/homebridge-ui/public/dashboard.js) returns “Check the local access key…”. A disposable copy matching that text reached line 221 and found an empty dashboard URL. A focused copy through line 146 passed °C, liters, zero flow, unchanged safety text, °F return and mobile stale labeling. Tracked tests unchanged.
- [CI](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/.github/workflows/verify.yml) pins a SHA-256 beginning `b40ab0ae`. The v8.30.1 Linux x64 download, [upstream checksums](https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt) and GitHub release asset digest agree on `551f6fc8` as the prefix. Local scanning used the full upstream digest. CI pin unchanged. Review before relying on that workflow.
