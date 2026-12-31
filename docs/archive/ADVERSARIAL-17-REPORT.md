---
title: "Adversarial 17 · Harv numeric displays | Harv archive"
description: "Synthetic edge cases for charge, reserve, usable gallons and bath and shower estimates across Harv displays."
---

# Adversarial 17 · Harv numeric displays

Synthetic fixtures only. Base `origin/main` at `b297810`, v1.6.1. Branch
`adversarial-17`. Read-only telemetry, disposable test storage, no installed
Pod or household data. No publication or version change.

## Scenario table

The SOC matrix uses 119 × 1.84 = 218.96 equivalent gallons at 110 °F,
a 60-gallon reserve, 30 per shared bath and 10 per shower. Counts are
alternatives. The table assumes fresh data unless indicated. An unavailable
value is null, omitted, a fault, or a labeled placeholder on its surface.

| Synthetic input | Verified result |
| --- | --- |
| SOC −1, 10,000, missing, NaN, ±Infinity, boolean, numeric string, array or object | No gallons, counts or refill estimate. No calculated percentage. An independent valid logger percent can still stand alone. |
| SOC 0 with a positive logger gauge | 0%, 0 gallons, 0 baths and 0 showers. No phantom charge. |
| SOC 59.99, 60, 60.01 | All round to 27%. Usable amounts are 0, 0 and 0.01. None buys a whole use. |
| SOC 70 and 90 | 1 shower at 70. At 90, 1 bath or 3 showers. |
| SOC 218.96 | 100%, 158.96 usable, 5 baths or 15 showers. Already full. |
| SOC 249.2 | 100%, all 249.2 retained, 189.2 usable, 6 baths or 18 showers. After a bath, 15 showers. |
| SOC 437.92 and 437.93 | Native accepts twice nominal capacity and rejects anything higher. Logger rows can use a different capacity and retain valid amounts through 2,000. |
| Reported percent −1 or 120 without gallons | 0% or 100%. No inferred volume. Disagreeing logger volume sources withhold both. |
| Invalid reserve override, tiny or overflowing per-use sizes | No reserve-based verdict for an invalid override. A bad size withholds its count and dependent guest plans. Valid independent counts survive. |
| 10 gallons gained in 10 minutes, 100 currently stored | 60 gal/h, 119 minutes. Harv says 1 hour and 59 minutes. |
| Subnormal gain, 0.001 or 2,000 gallons gained in 10 minutes, invalid rate | No refill time or rate. The existing 98% full threshold still returns zero minutes without history. |
| Tank and delivery −40, 32, 212, 250 °F | −40, 0, 100, 121.111 °C in structured answers. HomeKit faults above 100 °C. Invalid probes stay independent. |
| Power 0, 100, 30,000, 30,001 W and flow 0, 64, 64.01 gpm | Preserve zero. Pump running requires over 100 W. Reject above 30,000 W or 64 gpm. |
| Free tariff or zero energy, invalid types, unsafe cost, 10,000 kWh in one hour | Zero cost preserved. Skip malformed intervals. Impossible power or unsafe amount rejects the total. |
| Paired room −500 or 10,000 °F | No recovery result from the invalid reading. |
| Source 15 seconds ahead, then 1 ms further | Zero age within skew. Unavailable beyond it. Impossible dates and coercible clocks rejected. Logger microseconds retained to milliseconds. |
| Age 900,000 / 900,001 / 3,600,000 ms | Fresh / stale / expired. Stale estimates withheld and HomeKit faults. Expired values withdrawn. |
| SQLite JSON true, false, strings and numeric 0 or 1 | Only genuine numbers survive extraction as SOC and probe readings. |
| Legacy dashboard, live PWA and offline cache | Reject negative gallons, invalid instruments, fractional counts, impossible times and malformed ages. Clamp gauge text and fill together. Shell cache rotates to v3. |
| Synthetic demo slider | All 101 integer positions checked. Invalid input clears the figures and fill. |

## Failing-first evidence and scope

Before fixes, the focused run produced “Infinity hours”, fresh status with
NaN age, billions of uses and an accepted 10,000 kWh interval. Chromium
displayed −4 gallons on the dashboard and −10 from saved storage. Further
red tests caught coerced SQLite booleans, an empty tank showing charge,
invalid reserve fallback, normalized impossible dates, expired data marked
fresh and bad slider values. A stricter parser initially rejected legitimate
microseconds. A regression test now protects them.

The model validates clocks and budget inputs before composing answers.
SQLite checks JSON types before extraction. The browser checks numeric
values independently because older responses and saved observations can
bypass the current model. Existing UI checks also exposed missing settings
addresses and an owner-key prompt mismatch. Both were repaired, including
local handling of blank input. No test thresholds were reduced.

The new bounds are conservative display assumptions. Draw sizes must be
1–2,000 gallons, reserve overrides 0–2,000 and planned demand at most
10,000. Refill projections stop at seven days or a measured rate above
two nominal tanks per hour. Paired heating intervals use the pump's 30 kW
ceiling and room observations use the outdoor range of −100 to 160 °F.
These limits may withhold atypical readings. Rates depend on the supplied
currency and tariff. No universal currency ceiling was assumed.

## Verification

Node 24.22.3 on Linux. The new suite exercises 527 SOC inputs per transport
and another 500 deterministic combinations with seed 17. It checks numeric
answers before JSON serialization can mask nonfinite values. Existing
simulator and bridge suites exercise real local HTTP, MCP, Siri payloads,
HomeKit services and the synthetic Pod. Client evidence is limited to
Chromium and local HAP tests. No Apple Home, Siri device, WebKit or installed
target was verified.

| Local check | Result |
| --- | --- |
| `npm run test:coverage` with a synthetic log | 252 passed, 0 failed. 99.25% lines and 97.66% branches. Includes 25 catalog questions and 10 additions. |
| `HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui` | 6 passed in Chromium 156.0.8078.79. |
| `env -u HARVEST_CANARY_DB npm run test:canary` | 10 passed. Synthetic SQLite bytes unchanged. |
| `npm run check:consistency`, `npm run check:docs`, `npm run pack:local` | 20 read-only tools, 731 links checked, local v1.6.1 archive built. |
| Gitleaks 8.30.1 with redaction | No findings in the synthetic log or local archive. The workflow pins a macOS ARM digest. The Linux x64 binary was verified against the upstream Linux checksum. |
