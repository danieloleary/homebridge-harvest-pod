---
title: "Design tokens audit | Harv archive"
description: "An audit of shared colors, vessel artwork and dashboard styling against the Harvest Pod design tokens."
---

# Design tokens audit

Based on `origin/main` at `bee9d14`. Verified locally in the cloud workspace with Node 24.22.3 and synthetic data.

## Findings and changes

- The design language and companion app palette already agreed with revision 2 of `design-tokens.json`. Both presentation endpoints serve those tokens through the core presentation module. The package copies the JSON unchanged. No token or endpoint change was needed.
- Clarified the water rule in the design source. The packaged README logo still used heat colors for water and wheat. Both SVGs had 26-unit vessel corners. They now share blue water, Ink wheat, Paper glass and 22-unit corners on the clip, background and outline.
- The README and docs shared an orange-water screenshot. Replaced it with a dark dashboard capture from the synthetic logger at 32% and 49 equivalent gallons. The docs layout already used Ink, Paper and 24 px image corners. The Homebridge PNG already showed blue water. Harv's orange core represents heat.
- The dashboard vessel already used all three water stops and the correct radius. Instrument cards now use the same 24 px radius as the main card instead of the 16 px minimum. Active Heat Call and Heat Pump icons use both heat stops at the existing 15% tint. State selection is unchanged.
- Extended the fixture to pin the entire color palette alongside the existing radius and vessel checks. Added checks for matching SVGs, water stops, wheat, glass and corners.

## Verification

| Check | Result |
| --- | --- |
| `npm run test:coverage` | 49/49 passed. Lines 93.49% (floor 86%), branches 89.89% (floor 83%). |
| `npm run test:canary` | 9/9 passed against four synthetic logger samples one minute apart, including flow and heat pump activity. |
| Headless Chromium | Light and dark computed styles confirmed the three blue stops, 24 px cards, 22 px vessel, active pump gradient and no heat gradient on Water Flow. |
| Candidate and sample log scan | No banned strings or retired credential claims. Log redaction fixture passed. |
| `git diff --cached --check` | Clean. |

No accessory, pairing, telemetry or brain changes. No live installation or release.
