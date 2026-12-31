---
title: "SITE-SYNC-18 · Pages and demo release copy | Harv archive"
description: "A review of the Harv landing page and demo copy with synthetic captures from phone and desktop layouts."
---

# SITE-SYNC-18 · Pages and demo release copy

**Staged on `site-sync-18`** from `origin/main` at `cc1170c4e44ce93bdbb038fdb506db5c5da7f9a9`, Homebridge 1.6.3. Local verification in UTC on Node 24.22.3 and Chromium 156.0.8078.79. The scope is the repository copy and synthetic demo, with a separate Muse handoff.

## Changes and evidence

| Release truth | Candidate change | Source |
| --- | --- | --- |
| Percent clamp | Landing, demo, FAQs, README and both agent indices explain the 0–100% gauge and uncapped valid equivalent gallons. The demo distinguishes the nominal slider maximum from the 260-gallon over-capacity example. | [PCT-CLAMP-17](PCT-CLAMP-17-REPORT.md) |
| Good news and showers | The interactive demo orders showers first and uses the estimated capacity voice. The separate synthetic forecast example quotes the family fixture's positive reserve judgment, with history requirements, assumed tariff and excluded heat uses. A low or missing reading still gets a calm shortage or unavailable answer. | [Family fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/fixtures/brain.mjs), [forecaster](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/packages/core/forecast.mjs) |
| Fahrenheit/Celsius | Fahrenheit-first examples, °C/°F controls, unchanged gallon budget and separate fixed synthetic temperatures. The owner copy distinguishes the dashboard's combined metric switch. | [FC-TOGGLE-17](FC-TOGGLE-17-REPORT.md) |
| Compatibility | HAP through the Homebridge child bridge. Matter is a v2 roadmap goal, including matter.js, with end-to-end routes still unverified. Home Assistant native is a synthetic sandbox scaffold, with the HomeKit Device route supported through a separate bridge and the plugin 1.4.1 stale-read limitation preserved. | [Master plan](../HARVEST-POD-MASTER-PLAN.md), [HA-native proof](HA-NATIVE-17-REPORT.md), [verification checklist](../HOMEBRIDGE-VERIFICATION.md) |
| Synthetic evidence and art | All public demo fixtures and earlier captured examples are visibly labeled. The original glass-tank Harv model, logo, existing design tokens, and earlier synthetic video are retained. | [Design language](../HARVEST-POD-DESIGN.md), [Meet Harv](../meet-harv.md) |

[Pages landing](../index.md) · [Pages demo](../demo.md) · [Exact copy for Muse](SITE-SYNC-18-COPY.md)

The v1.6.3 changelog groups good-news forecast voice and shower-first capacity voice. The forecast implementation leads with whether reserve is likely to last. Present capacity answers provide shower counts. The demo uses a distinct, labeled example from the existing family forecast fixture so the slider cannot imply a history-based forecast.

The ChatGPT Sites demo and Muse Space are Muse-side. The copy handoff supplies ready-to-paste blocks by placement, including compatibility disclosures, canonical art and exact synthetic examples. Current hosted copy, hosted accounts, live installation and publication remain outside this candidate's verified scope.

## Screenshot harness

[Harness](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/scripts/site-screenshots.mjs) renders the actual landing and demo source with the existing site layout, CSS, assets and demo script in headless Chromium. All browser requests were confined to the local preview origin. It checks visible FAQ against JSON-LD, the synthetic label, compatibility and forecast text, the charge bounds, shower-first sentence, both unit labels, preference persistence, no horizontal overflow and no page errors. It checks all 101 slider positions and malformed values through the existing [demo regression](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/demo.test.mjs).

Ruby and Jekyll were unavailable in this environment. The harness used the local Marked/LiquidJS fallback with the repository layout and URL filters. This is a local render of two Pages routes. A hosted Jekyll build and the deployed destination still require separate readback. To reproduce with the same preview renderer:

```sh
npm ci --ignore-scripts
npm install --prefix .local-build/pages-render --no-package-lock --ignore-scripts --no-audit --no-fund liquidjs@10.31.0
HARVEST_CHROMIUM=/usr/bin/chromium node scripts/site-screenshots.mjs
```

When a local Jekyll build is available, set `HARVEST_PAGES_BUILD` to its output directory before running the harness. The screenshots are full-page captures at the listed viewport sizes. The phone demo shows the 100% endpoint in Celsius after the toggle; the desktop shows the default 79% in Fahrenheit.

| Route | Phone · 390 × 844 | Desktop · 1440 × 900 |
| --- | --- | --- |
| Landing | [Synthetic landing capture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/assets/site-sync-18/home-phone.png) | [Synthetic landing capture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/assets/site-sync-18/home-desktop.png) |
| Demo | [Synthetic demo, 100% / °C](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/assets/site-sync-18/demo-phone.png) | [Synthetic demo, 79% / °F](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/assets/site-sync-18/demo-desktop.png) |

<details>
<summary>Phone screenshots (synthetic)</summary>

![Synthetic Pages landing at phone width](https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/assets/site-sync-18/home-phone.png)

![Synthetic Pages demo at phone width, 100 percent and Celsius](https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/assets/site-sync-18/demo-phone.png)

</details>

<details>
<summary>Desktop screenshots (synthetic)</summary>

![Synthetic Pages landing at desktop width](https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/assets/site-sync-18/home-desktop.png)

![Synthetic Pages demo at desktop width, 79 percent and Fahrenheit](https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/assets/site-sync-18/demo-desktop.png)

</details>

## Verification

| Check | Result |
| --- | --- |
| `npm run test:coverage` | 254 passed, zero failed; 99.25% lines, 97.63% branches, 97.27% functions. Includes the 25 acceptance questions and disposable HAP pairing, identity persistence, stale faulting and recovery. |
| `npm run test:canary` | 10 passed; generated fixture database. |
| `node --test test/privacy.mjs test/logs.test.mjs` | 3 passed; five credential-free GETs observed on the loopback fixture. |
| `HARVEST_CHROMIUM=/usr/bin/chromium node scripts/site-screenshots.mjs` | Both viewport checks passed. Four full-page captures reviewed visually for synthetic labels, canonical Harv, intact instruments and layout. |
| `npm run check:consistency`, `npm run check:docs`, `git diff --check` | Zero consistency diagnostics, 775 links checked, clean whitespace. |
| Gitleaks 8.30.1 | Verified scanner archive against its upstream checksum list. Zero findings across fetched history (129 commits), staged source diff and generated synthetic fixture log. |
| Screenshot privacy | Visually reviewed four synthetic captures. No embedded image metadata. Tesseract OCR pattern checks returned zero IP-like, pairing-code-like or credential-like matches. |

## Handoff

The exact candidate is the branch diff against the base commit. Revert that commit to roll back the source copy and demo sentence changes. No data, pairing or control migration is required. This lane uses fixture reads only. Muse owns any hosted copy changes. Separate owner approval is required for publication or live installation.
