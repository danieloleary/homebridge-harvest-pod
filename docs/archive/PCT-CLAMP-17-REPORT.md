---
title: "PCT-CLAMP-17 · Thermal Battery charge | Harv archive"
description: "An audit of the Thermal Battery gauge and usable gallon estimates in Harv before the shared thermal calculation."
---

# PCT-CLAMP-17 · Thermal Battery charge

Base `origin/main` at `5463a4a`, plugin v1.6.0. Branch `pct-clamp-17`.
Verified locally with synthetic fixtures in UTC. No installed Pod or client was inspected.

## What the gauge means

Harv’s gauge stops at 100%. Equivalent gallons measure stored heat as a
volume of 110 °F water. Nominal capacity is a reference for the gauge.
All valid equivalent gallons remain available for the reserve calculation.
Existing input validation still rejects implausible samples, including native
SOC above twice nominal capacity. Missing and conflicting evidence remains
unavailable.

The base native model already capped the calculated percentage at 100%.
The synthetic Pod page had its own uncapped calculation. The companion
dashboard bounded only the fill, and the PWA trusted saved readings.
These paths could show an overfull gauge. The cause on the installed client
remains unverified.

## Charge computation and display audit

Paths below are relative to the repository root. The search covered SOC,
capacity, percent, pct, charge, scaling by 100 and gauge rendering.

| Site | Computation or use |
| --- | --- |
| `packages/core/model.mjs` · mapNative, mapLogger | Native nominal capacity is primary plus secondary volume times the SOC multiplier (default 1.84). Logger capacity defaults to 119 × 1.84 = 218.96 equivalent gallons. Disagreement suppresses both readings. |
| `packages/core/model.mjs` · normalizeObservation | Sole SOC ratio. Bound 100 × SOC / positive capacity to 0–100 for exactPercent. At or above capacity display 100. Below full, bound the logger’s supplied display value if present because it may know a different configured capacity. Otherwise round exactPercent. A percentage alone never creates gallons. |
| `packages/core/model.mjs` · describeTank, readiness | Harv rounds the gauge for speech. The full wording checks unrounded charge. Fresh usable gallons remain max(0, SOC − reserve). |
| `packages/core/answers.mjs`, `packages/core/refill.mjs` | tank_state carries the model. Whole bath and shower counts divide usable gallons by each draw size. time_to_full returns exactPercent as charge_percent, rounds for speech and retains the 98% threshold. |
| `packages/mcp/contracts.mjs`, `packages/mcp/tools.mjs` | MCP projects shared answers. The percentage schema declares 0–100 and permits null. Forecast history coverage in `packages/core/forecast.mjs` is a separate time fraction using that schema. |
| `packages/core/index.mjs`, `packages/core/state.mjs`, `packages/homebridge/http.mjs` | Both siriState definitions copy tank.percent. REST uses the index export for /tank.json and the Siri portion of /state and /state.json. /sentence uses Harv’s shared wording. |
| `packages/homebridge/accessories.mjs` | BatteryLevel rounds percent for both battery services. Low battery uses unrounded charge below 25%. |
| `packages/homebridge/pwa.mjs`, `packages/homebridge/homebridge-ui/public/pwa/glance.js` | /pwa/glance.json copies percent and gallons. Bound fresh or saved percent for the number, arc and Harv level. The service worker rotates only the shell cache. Saved key and observation storage stay intact. |
| `packages/homebridge/homebridge-ui/public/dashboard.js` | The vessel fill and rounded label now use the same bounded value. Missing charge keeps its dash. |
| `packages/fake-pod/server.mjs` | Synthetic status HTML now calls mapNative and shows a dash for unknown charge. Removed the independent ratio. |
| `docs/demo.md`, `docs/assets/demo.js` | The synthetic 0–100 slider runs in reverse, generating example gallons from a chosen percentage. It never reads telemetry. |

CSS opacity, price conversions and decimal rounding in history are unrelated to charge.

## Synthetic results

Both transports used a 60-gallon reserve. Counts are alternatives at 30 gallons
per shared bath or 10 per shower.

| SOC (equivalent gal) | Display | Above reserve (gal) | Baths | Showers |
| ---: | ---: | ---: | ---: | ---: |
| 260 | 100% | 200 | 6 | 20 |
| 218.96 | 100% | 158.96 | 5 | 15 |
| 44 | 20% | 0 | 0 | 0 |

## Verification and limits

- Node 24.22.3, UTC. `npm run test:coverage` passed 224/224 with 99.24% lines and 97.57% branches. Includes the 25-question fixture grade, disposable child pairing, identity across restart and reinstall, stale faults and recovery.
- `npm run check:consistency`, `npm run check:docs` and Git whitespace checks passed.
- Installed Chromium 156 passed both focused browser tests for loopback REST, legacy dashboard input, cached PWA charge, stale display and expiry. The Playwright browser download returned HTTP 403.
- The broader `npm run test:ui` timed out at `test/ui.mjs:90` waiting for owner-key wording. The same test failed there on unchanged main. A diagnostic run with the current wording reached another pre-existing settings URL assertion. No unrelated settings or login changes retained.
- Gitleaks 8.30.1 scanned the staged tree, history and synthetic sample logs cleanly. The Linux x64 archive matched the upstream checksum list and GitHub release digest, which differ from the workflow pin. The workflow is unchanged.
- Read-only behavior, 300-second polling floor, source age, pairing identity and plugin version are unchanged. No installer login, live changes or package publication. Revert the branch commit to roll back the source change.
