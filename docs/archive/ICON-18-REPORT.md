---
title: "ICON-18 · Harv across plugin surfaces | Harv archive"
description: "An audit of the Harv icon in Homebridge settings, the dashboard and the plugin list."
---

# ICON-18 · Harv across plugin surfaces

Branch `icon-18` starts at `main` and `v1.6.4` (`b6b9415`). The version is unchanged. No publication, live installation, pairing change or external icon submission.

## What Dan will see

The custom settings header and dashboard use the [100×100 verification PNG](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/assets/homebridge-harvest-pod.png). The packaged UI copy matches it byte for byte. The README uses the same PNG. Pages uses the 192 px PWA artwork for the favicon and header. The PWA provides 192 and 512 px install icons and refreshes its offline shell with cache v5.

**The Homebridge plugin list is separate.** In homebridge-config-ui-x 5.30.2, `dist/modules/plugins/plugins.service.js` reads icon mappings from [Homebridge's plugin catalog](https://github.com/homebridge/plugins/blob/latest/assets/plugins-v2.min.json) and resolves them under `icons/`. The list may still show the generic icon until the catalog associates Harv with `homebridge-harvest-pod`. The PNG is staged for that separately authorized submission.

All sizes use one square from the [original Harv portrait](../images/harv/harv.png). Run `HARVEST_CHROMIUM=/usr/bin/chromium node scripts/harv-icons.mjs` to regenerate them. The model sheet, charge gauge and design tokens are unchanged.

## Verified locally

[Phone settings · 390 px](../images/first-run-settings-390.png) · [Desktop settings · 1024 px](../images/first-run-settings-1024.png)

Chromium 156 rendered the plugin's custom UI with synthetic logger readings and simulated Homebridge IPC. Both captures show the smiling glass tank next to Harvest Pod. The browser test checks visibility, source and decoded dimensions at both widths. These screenshots cover the local fixture only.

- `HARVEST_FIRST_RUN=1 HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui` passed all six tests.
- `npm run pack:local` matched all 74 inventory entries. The pack test checks the README reference, both 100 px copies and both PWA dimensions. A separate comparison confirmed the extracted settings icon matches the verification file.
- `npm run check:consistency` and `npm run check:docs` passed.
- Gitleaks 8.30.1 found no leaks in the staged diff, unpacked archive or synthetic fixture log.
- `npm test` passed all 264 tests on Node 24.22.3.
