---
title: "Documentation review for 1.1.3 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Documentation review for 1.1.3”."
---

# Documentation review for 1.1.3

Based on `origin/main` at `bee9d14`. This branch changes documentation only.

The [troubleshooting guide](../../../README.md#troubleshooting) covers reachability,
mesh handoffs, preview versus live readings, stale data and charge above
100%. The [owner guide](../../../README.md) covers Apple Home, Siri, units, evening
forecasts and estimated refill times. The accessory guide now matches the
README on battery details and display units.

## Units today

A non-US owner can see Celsius in a HomeKit client. The plugin has no
liters or Celsius preference for its own displays or speech.

| Surface and implementation | What the owner gets |
| --- | --- |
| HomeKit and native Siri (`homebridge/accessories.mjs`) | Tank Temp and Hot Water Temp send Celsius rounded to tenths. The client chooses display and speech units. Both battery services send whole percentages. Water Flow sends activity only. Heat Call and Heat Pump send states. |
| Dashboard and settings (`homebridge/homebridge-ui/public`, `config.schema.json`) | The vessel rounds equivalent US gallons to whole gallons. Temperatures show one decimal in °F and flow shows two in gpm. Planned use, per-shower use and the reserve override take equivalent gallons. |
| Shortcut and app (`core/model.mjs`, `core/index.mjs`, `homebridge/http.mjs`) | The preview and `/tank.json` sentence use equivalent gallons and Fahrenheit. The JSON includes gallons, gpm and °F fields. `/state.json` carries the observation and answers. `/sentence` selects an answer in the same units. |
| Agent and question replies (`core/answers.mjs`, `forecast.mjs`, `refill.mjs`, `mcp/tools.mjs`, `history.mjs`, `sentences.mjs`) | Tank capacity, showers, baths, reserves and forecasts use equivalent gallons at 110 °F. Flow and sampled draws use gpm and estimated gallons. Refill uses equivalent gallons per hour and minutes. Hot water and paired room readings use Fahrenheit. Some sentences give only counts or judgments while the numeric fields carry the units. |
| README and docs home | The old synthetic example shows 49 equivalent US gallons. The FAQ explains the reference temperature and settings. The reserve fallback is 60 equivalent gallons. |

Implementation paths above are under `packages/`. Native and logger readings
share the same internal units, including outdoor °F and circulation gpm.

### Proposed metric support

Add a saved US or metric preference for the dashboard, settings, agent
sentences and Shortcut. Default existing installations to US. Share one
formatter for °C, liters, L/min and L/h. Convert inputs back once on save
and keep calculations, stored settings, existing API fields and HomeKit
characteristics stable. Label the equivalent-water reference in the chosen
units. Test both transports, spoken and displayed rounding, switching units
without drift, zeroes, missing values and stale readings. Keep shower counts,
reserve decisions and forecast outcomes identical. No conversion was added.

## Image inventory

| Image and placement | Version or subject | Action |
| --- | --- | --- |
| `docs/images/thermal-battery.png` in README and docs/index.md | Synthetic 1.0.0 logger card from `98f2cd6`, orange water, 32% and 49 gal | **Retake once** for both pages using the 1.1.3 blue vessel, source, age and sentence. Use synthetic readings and crop out setup, keys and pairing. Both current embeds have visible synthetic captions and labeled alt text. |
| `docs/images/logo.svg` in README, docs/index.md and docs/app-design.md | Blue vessel artwork from `450c6ff`, no UI | Keep. README now uses the existing docs artwork. |
| `assets/logo.svg` formerly in README | Orange 1.0.0 brand artwork, no UI | No retake. Packaging still includes the file. |
| README Shields badges for MIT, Node.js and Homebridge | Metadata, no UI. MIT, Node 22/24/26 CI matrix, Homebridge 2.5.1 | Keep all three. |
| `docs/images/harv/harv.png` in docs/meet-harv.md | Mascot illustration from `cfb420d`, no UI | Keep. |
| `docs/images/harv/harv-model-sheet.png` in docs/meet-harv.md | Character poses and water levels from `cfb420d`, no UI or telemetry | Keep. |

## Claims and evidence

- Checked the install ranges, scripts, package contents, fake server and
  badges against the manifests, pack script and CI workflow. The Node badge
  describes the matrix. This run covers one Node version. Plugin search,
  third-party links and the owner's support story were not independently
  verified. The thank-you remains a personal account.
- Checked onboarding, QR fallback, local access, endpoints and retry timing
  against the settings UI, HTTP server and polling code. Clarified that the
  listener is optional and HTTP carries the key in clear text. A successful
  poll can still return an old observation.
- Checked the six services against the accessory map and paired software
  tests. Removed the promise of a standalone favorite. The reported Apple
  Home limitation and suggested Siri phrases follow
  [the service audit](SIRI-NATIVE-REPORT.md). Device rendering, spoken
  responses, camera pairing and Shortcut sharing still need client evidence.
  Mesh advice is a diagnostic suggestion. No household network was tested.
- Checked all 15 registrations against the MCP handlers. Separated planned
  jobs, limited past-use claims to sampled events, and distinguished paired
  exports and unavailable vendor data from the reserve used in estimates.
  Home Assistant, Matter and official verification remain goals. No other
  voice platform support is claimed.
- Documented the forecast's history threshold and tariff assumption.
  Refill duration is estimated even when idle. The current idle sentence
  says “about” and “once charging starts” without literally saying
  “estimated”. The README labels both cases. Runtime wording is unchanged.

## Local checks

Linux, Node 24.22.3, Homebridge 2.5.1. The full coverage run passed 48/48
with 93.49% lines (floor 86%) and 89.89% branches (floor 83%). The canary
requires `HARVEST_CANARY_DB`. With no input supplied, I used
`test/support.mjs` to generate four days of synthetic five-minute readings
in both logger tables. All 9 checks passed against the read-only fixture.
No live installation or household data was used.

The staged tree and sample log passed the retired-string and privacy
pattern scans. Local document paths and PNG metadata passed inspection.
Synthetic above-capacity checks confirmed the native cap and the logger
keeping gallons while withholding the invalid percentage.
