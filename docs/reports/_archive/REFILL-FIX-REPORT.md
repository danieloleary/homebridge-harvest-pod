---
title: "Refill capacity consistency | Harv archive"
description: "Archived Harvest Pod engineering report covering “Refill capacity consistency”."
---

# Refill capacity consistency

The regression fixture now returns **16.38 equivalent gallons to full** at a
displayed 93% charge. The old calculation divided the stored gallons by
0.93 to infer a capacity of about 217.83 gallons. That lost the fractional
charge and understated the deficit by 1.13 gallons.

## Shared observation and refill

`ThermalBattery` and `tank_state` expose `exactPercent`, `capacityEquivalentGallons`
and `capacitySource`. Native uses the Pod's tank volumes and SOC multiplier
(`pod_properties`), retaining the decoder fallback for a missing or zero
multiplier. Logger-db assumes 119 × 1.84 = 218.96 equivalent gallons
(`default`). A different installed tank size can make this assumption inaccurate.

The existing `percent` remains the display reading. For the regression,
202.57650658980302 gallons gives about 92.5176% charge. `time_to_full`
returns the unrounded charge in `charge_percent` and applies the existing
98% full threshold before display rounding. Below that threshold it subtracts
stored gallons from capacity. Only the reported deficit rounds to hundredths.
Charging minutes use the full difference and round up. Zero stored gallons
now means a full tank's worth of refill. Missing readings remain unavailable.

## Sibling audit

- **Forecast** (`will_it_last`) compares estimated draw with gallons above
  reserve. Its coverage percentage measures sampling time. No change.
- **Showers and baths** (`showers_available`) subtract reserve directly from
  stored gallons and count complete uses. No change.
- **Owner answers** (`ownerAnswers`, `tankSummary`) pass through the battery
  fields and compare planned usage with stored gallons. No change.
- **HomeKit** used display charge for the low-battery decision. Both battery
  services now check exact charge. The bridge fixture verifies a reading
  just below 25% triggers low battery while displaying 25%.
- **Siri and dashboard** use display charge for presentation. Neither
  reconstructs capacity.

## Cloud verification

Based on origin/main at `bee9d14`, Linux, Node 24.22.3.

| Gate | Result |
| --- | --- |
| Full fixture suite under npm run test:coverage | 50/50 passed |
| Line coverage | 93.51% (floor 86%) |
| Branch coverage | 89.95% (floor 83%) |
| npm run test:canary | 9/9 passed against a synthetic family SQLite fixture with a rising charging run |
| CI banned-string grep | Zero matches in tracked files and sample log |
| Sample log redaction and git diff --check | Passed |

No household database or installed service was accessed.
