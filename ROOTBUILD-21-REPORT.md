# Rootbuild 21 for Muse

**Staged for review. Hold broad 2.0 compatibility claims.** This candidate
starts at main `f17feee`. The checks below used invented data on Linux x64,
Node 24.22.3. No installed Pod, household export, Apple client or live
Homebridge was used. No release, version bump or change to a live system.

## What owners will see

1. **Tank temperature.** A uniquely labeled hot top probe supplies Tank Temp.
   The decoder checks the channel, label, Fahrenheit unit and installation
   flag when present. Two channels claiming the same role, incompatible units
   or a missing reading leave the affected measurement unavailable. Supply,
   inlet and return still do their own plumbing calculations. Mixed water
   needs its own probe. A hotter pipe cannot win by being hotter.
2. **Stored heat.** A near-full indication with an explicitly identified
   tank top below 110 °F raises a warning and pauses charge, shower, bath,
   forecast and refill estimates. The temperatures still show. This uses
   the existing 98% refill threshold and the 110 °F water reference as a
   conservative review rule. It needs field validation. A cool supply pipe
   alone never triggers it. Disagreeing logger gallon readings still stop
   estimates when their difference exceeds 0.1 gallon.
3. **One gauge.** The model divides equivalent gallons by nominal capacity.
   Native uses both tank volumes and the Pod multiplier, defaulting to 1.84.
   A valid logger report takes precedence over a conflicting assumed size.
   Harv says when that happens and withholds refill. A percentage alone
   cannot create gallons. Invalid percentages are discarded with a notice.
   Valid above-nominal heat gets a visible 100% limit and keeps its gallons.
   A damaged cached percentage shows a dash. MCP, REST, Siri, the dashboard,
   the home-screen app and both HomeKit battery services share the decision.
   The Home Assistant adapter already reads this field and was not run.
4. **Warnings.** Native warns once at the first firmware difference. Two
   matching fresh observations with advancing source times settle a change
   or recovery. Missing profiles interrupt confirmation. Metadata faults
   take effect immediately and need two good advancing observations to
   clear the warning. Duplicate polls cannot renew freshness. Pump power
   and trickles remain immediate. Each reader keeps its own baseline in
   memory and starts over on restart.

| Invented input | Verified result |
| --- | --- |
| Supply 130 °F, top 151 °F, mixed 114 °F, unassigned 170 °F | Tank Temp 151 °F, Hot Water Temp 114 °F |
| 50 gallons, logger 33% | 33% with a size warning, no refill time |
| 220 gallons, logger 75% | 75%, no claim of full |
| 260 gallons, known capacity 218.96, reserve 60 | 100% with a notice, 200 gallons above reserve |
| 438 gallons on that tank, then missing properties | No usable gallons on a retry or a later reading |
| Logger percentage alone at −1 or 120 | No charge or water budget |

The gauge rounds for display. Low battery uses the unrounded value below
25% and refill uses at least 98% before rounding. When a rounded logger
report is the only evidence at 25%, the low flag is unavailable. The
twice-capacity plausibility check is an assumption. Without a configured
size the reference is 218.96 equivalent gallons. A larger logger reading
above twice that needs matching gallon evidence. This can withhold a valid
large installation's lone reading. Losing previously known capacity or
reserve pauses positive native budgets until the missing evidence returns.

## What still needs proof

The [API census](docs/API-CENSUS.md) supports legacy T1 supply at the Pod,
T2 inlet, T3 return and optional T10 mixed water. It does not establish a
physical tank-top channel. Unlabeled reference or missing versions retain
that legacy supply reading, identified as supply. Unfamiliar versions with
no map withhold probe readings. The new `sensors` map is a candidate input
contract tested with synthetic labels. T8 and T9 in the tests are examples
only. Confirm the installed schema, channel positions, meter assignments
and units independently for Classic, Open and Radiant, old and new pumps,
single and dual tanks, and both transports before claiming coverage.
No household telemetry was available or authorized for this build.

## Repeatable checks

- `npm run test:coverage` passed 275 tests, 99.33% lines and 97.63% branches.
  This includes all 25 owner questions and eleven additions, disposable
  child bridge pairing, identity after restart and reinstall, stale faults,
  recovery, source rollback and mixed old and new history reads.
- `node --test test/rootbuild-21.test.mjs` exercises hand-written replays,
  SQLite and 25,600 decoder cases across 128 synthetic configurations.
  Bad types, missing fields, impossible numbers, values past the residential
  bounds, alternating versions, 99/101 watts and trickles are included.
  These are simulated inputs. They do not measure fleet load or certify a
  manufacturer's datasheet.
- `HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui` passed seven checks
  in Chromium 156. [Phone, 390 × 844](docs/images/rootbuild-21/phone.png)
  shows a labeled top. [Desktop, 1280 × 960 viewport](docs/images/rootbuild-21/desktop.png)
  shows a disputed reading. Captures stop before unrelated setup details.
  Set `ROOTBUILD_SCREENSHOTS=docs/images/rootbuild-21` to regenerate.
- Ten canaries, two privacy tests, consistency and documentation checks,
  local packing and installation in an isolated prefix passed. Gitleaks
  8.30.1 found no leaks in the extracted package, fixture log or candidate
  changes. The screenshots were also checked visually.

### Private replay for a separately approved comparison

Run `node scripts/replay-heat.mjs` with one JSON object per line on standard
input, one source per run, in observation order. Keep private input outside
the checkout. For Native, supply `source` set to `native`, installer `data`,
properties response data as `properties`, and `firmware`. For `logger-db`,
supply the joined logger row in `data`. Optional `expected` keys are
`tankF`, `mixedF`, `gallons`, `percent` and `issue`. Establish them separately
from the decoder. The command prints counts only and exits unsuccessfully
on empty input, malformed rows or mismatches. A run with no comparisons
does not prove accuracy. Only synthetic input was run here.

## Handoff

Muse owns installation and release decisions. No live target is requested.
Keep existing child bridge identity, access keys, pairing and storage.
Before a separately approved trial, back up the plugin and its storage
together. New notices and probe positions can fail the older build's strict
history checks. To roll back, restore the previous package and matching
storage snapshot together, preserving the newer archive separately.
