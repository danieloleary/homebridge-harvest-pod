---
title: "Fahrenheit and Celsius toggle | Harv archive"
description: "Fixture checks for Fahrenheit and Celsius display preferences in the Harv dashboard and owner guides."
---

# Fahrenheit and Celsius toggle

Verified locally with synthetic fixtures on Node 24.22.3 and Chromium 156.
Branch `fc-toggle-17` starts at `main` commit `5795b4a`. Plugin version remains
1.6.2. Canonical Harv and installed systems were untouched. No publication.

## Surface audit

| Surface | Finding and change |
| --- | --- |
| Home-screen PWA | The glance omitted temperatures. Its authenticated response now includes tank and mixed readings in Fahrenheit. Show °C switches both locally. No extra poll or change to observation age. Shell cache advances to v4. |
| Repository demo | Added explicitly synthetic, fixed tank and hot water examples independent of the charge slider. Show °C switches both. The hosted demo was untouched. |
| Dashboard | The existing metric button changed the instruments while safety and summary text stayed in Fahrenheit. It now converts temperatures in those sentences too. The formatter recognizes the current English “degrees Fahrenheit” wording. |
| MCP | Added optional `temperatureUnit` to `tank_state`, `hot_water_now` and `last_night_recovery`. Use `"C"` for Celsius or `"F"` for Fahrenheit. Each call defaults to Fahrenheit. Safety sentences follow the choice. Named numeric fields and safety comparisons keep their original units and precision. |

The PWA and demo each remember their own preference when storage permits.
They default to Fahrenheit and leave volumes unchanged. Offline readings age
as before. Temperatures stay in memory only, so an offline reload shows dashes
for the probes. The saved charge can still appear with its stale label.
The dashboard retains its existing combined volume and temperature control.
HomeKit and standalone Siri defaults are unchanged.

## Verification

- `npm run test:coverage` passed 254 tests, including the 25 catalog questions and ten additions. Coverage reached 99.25% of lines and 97.63% of branches.
- Conversion tests include −40, 0, 32, 110, 212 and 250 °F. MCP tests check 140 °F storage and 120 °F delivery boundaries, unsupported units, recovery temperatures and the next caller’s default.
- `HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui` passed six checks including the PWA toggle, offline reload, stale state, mobile layout and dashboard safety language. The demo test runs the script against parsed markup with storage unavailable.
- `npm run test:canary` passed ten synthetic checks. The SQLite fixture stayed unchanged.
- `node --test test/privacy.mjs test/logs.test.mjs` passed three checks. The fixture observed five credential-free GETs. Local checks also covered documentation links, consistency, whitespace and a pattern scan of added lines and test logs for credentials.
- No live device, Apple client or hosted deployment was tested. Reverting the branch change restores the previous display and API behavior without a telemetry migration.
