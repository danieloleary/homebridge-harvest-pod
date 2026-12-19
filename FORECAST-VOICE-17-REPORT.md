# Forecast voice 17

**Candidate for Muse review.** Branch `forecast-voice-17`, based on
`origin/main` at `5795b4a`, Homebridge plugin v1.6.2.
All examples and verification below use synthetic fixture data.

Harv leads with the evening verdict and then explains the assumed EV2-A
lower rate, 110 °F equivalent hot water, reserve target and estimated draw.
The household's existing shower and shared-bath estimates give the draw a
human scale. They are alternative equivalents of the same estimated gallons.
A surplus gets a warm opening, an exact fit gets a measured one and a
shortfall gets a gentle warning. Refill answers lead with the estimated
charging time or the reason Harv needs more evidence.

The forecast still uses the largest coverage-adjusted draw, rounded up, from
at least three of the last seven qualifying evenings. The largest draw
represents a busy evening if use follows a similar routine. The forecast
compares that draw with the current amount above reserve. Spoken volumes
and use equivalents may be rounded and are qualified accordingly. The
assumed tariff, similar-use condition, heating and tank heat loss exclusions,
partial coverage and the unmodeled period before 4 p.m. remain visible.
Charge timing is unknown.

The two shared sentence builders serve MCP, the REST sentence endpoint and
the state used by Harv. The structured results, reserve comparison, refill
measurement and freshness rules retain their v1.6.2 contracts. The capacity
answer supplies the validated household sizes. The canonical design,
catalog, tokens and package versions are intact.

## Before and after · synthetic examples

### Busy evening, 205 gallons stored, 60 gallon default reserve, estimated 70 gallon draw

**Before**

> I think we should still have our reserve at midnight Pacific, when I expect the lower EV2-A rate to start. I've got 205 gallons in the tank, with the assumed reserve set at 60 gallons. Based on 3 evenings, I'd expect up to 70 gallons of hot water use if we follow the same routine. I've left out home heating and heat lost from the tank.

**After**

> Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 205 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 70 gallons of hot water if tonight follows a similar routine. That's roughly 7 showers or 2 shared baths at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start.

### Exact fit, 100 gallons stored, 60 gallon reserve, estimated 40 gallon draw

**Before**

> I think we should still have our reserve at midnight Pacific, when I expect the lower EV2-A rate to start. I've got 100 gallons in the tank, with the assumed reserve set at 60 gallons. Based on 3 evenings, I'd expect up to 40 gallons of hot water use if we follow the same routine. I've left out home heating and heat lost from the tank.

**After**

> I estimate we'll just keep our reserve until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 100 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 40 gallons of hot water if tonight follows a similar routine. That's roughly 4 showers or 1 shared bath at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start.

### Shortfall, 99 gallons stored, 60 gallon reserve, 90% evening coverage adjusted to 40 gallons

**Before**

> My estimate puts us below reserve at midnight Pacific, when I expect the lower EV2-A rate to start. I've got 99 gallons in the tank, with the assumed reserve set at 60 gallons. Based on 3 evenings, I'd expect up to 40 gallons of hot water use if we follow the same routine. I've left out home heating and heat lost from the tank. My estimate leans on partial evenings.

**After**

> I'm afraid my estimate puts us below reserve at midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 99 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 40 gallons of hot water if tonight follows a similar routine. That's roughly 4 showers or 1 shared bath at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start. My estimate leans on partial evenings.

### Active refill, 40 gallons per hour and 89 charging minutes

**Before**

> I'm charging away at an estimated 40 gallons per hour. I should be full in about 1 hour and 29 minutes.

**After**

> I estimate I'll be full in about 1 hour and 29 minutes if I keep charging. I'm charging away at an estimated 40 gallons per hour.

### Idle refill, 24 gallons per hour and 148 charging minutes

**Before**

> On the EV2-A plan I'm assuming, the lower rate starts at midnight Pacific. I should fill up in about 2 hours and 28 minutes once charging starts at 24 gallons per hour.

**After**

> I estimate I'll need about 2 hours and 28 minutes to fill up once charging starts. My estimated refill rate is 24 gallons per hour. On the EV2-A plan I'm assuming, the lower rate starts at midnight Pacific. I don't know when charging will start.

### Window, freshness and evidence limits

| Synthetic case | Before | After |
| --- | --- | --- |
| Two qualifying evenings | I need more evening flow history to estimate whether the tank will last to midnight Pacific. I have 2 of the last 7 evenings with enough readings and need at least 3. | I can't yet estimate whether we'll keep our reserve until midnight Pacific. I have 2 of the last 7 evenings with enough readings and need at least 3. |
| Lower rate already open | On the EV2-A plan I'm assuming, the lower rate period is already open. I have no wait to estimate. | Good news, the lower rate is already open on the EV2-A plan I'm assuming. I have no wait to estimate. |
| Tank reading 16 minutes old | My last tank reading is 16 minutes old, so it's stale. I can't estimate whether the tank will last. | I can't estimate whether the tank will last. My last tank reading is 16 minutes old, so it's stale. |
| Tank reading expired | I've only got an expired tank reading, 1 hour old. I can't estimate whether the tank will last. | I can't estimate whether the tank will last. I've only got an expired tank reading, 1 hour old. |
| Idle refill during the lower rate | On the EV2-A plan I'm assuming, the lower rate already applies. I should fill up in about 2 hours and 28 minutes once charging starts at 24 gallons per hour. | I estimate I'll need about 2 hours and 28 minutes to fill up once charging starts. My estimated refill rate is 24 gallons per hour. On the EV2-A plan I'm assuming, the lower rate already applies. I don't know when charging will start. |
| Full threshold | I'm already comfortably full at 98 percent. I've got nothing to refill. | I'm comfortably full at 98 percent. I count 98 percent and above as full. |
| Insufficient charging history | I need more recent charging history to measure my refill rate. | I can't estimate refill time yet. I need more recent charging history to measure my refill rate. |
| Stale refill | My last tank reading is 16 minutes old, so it's stale. I can't estimate refill time. | I can't estimate refill time. My last tank reading is 16 minutes old, so it's stale. |

## Exact sentence and numeric checks

- The 205-gallon example estimates 70 gallons of draw against 145 usable
  gallons. Default sizes of 10 gallons per shower and 30 per shared bath
  produce roughly 7 showers or 2 shared baths.
- With a configured 61.2-gallon reserve, 205.2 gallons stored and a 72-gallon
  draw, the decision uses 144 usable gallons. Configured 12- and 36-gallon
  use sizes speak 6 showers or 2 shared baths. The rounded stored and reserve
  volumes are explicitly qualified with “about.”
- Invalid household sizes suppress their affected translations. A zero draw
  still receives a below-reserve verdict when the tank is below reserve.
- Exact-string regressions cover the positive, exact-fit, short, partial,
  early-window, unavailable, stale, refill and open-window paths. The early
  window discloses the 4 p.m. history start. MCP and HTTP equality is
  exercised by the existing SDK and REST fixture.

## Verification

Linux, Node v24.22.3. Synthetic fixtures and disposable test storage only.

| Check | Result |
| --- | --- |
| `npm run test:coverage` with synthetic sample log | 256 passed, 0 failed. 99.25% line and 97.68% branch coverage. Both forecast and refill modules scored 100% for lines, branches and functions. Includes the 25 catalog questions and 10 additions. |
| `env -u HARVEST_CANARY_DB npm run test:canary` | 10 passed, including unchanged source SQLite bytes. |
| Direct base/candidate replay of 13 synthetic forecast and refill scenarios | All structured fields compared equal, with the sentence field excluded from the comparison. Before and after quotes above are from this replay. |
| `npm run check:consistency` | v1.6.2, 20 read-only tools, zero diagnostics. |
| `npm run check:docs` | 732 candidate documentation links checked. |
| Gitleaks 8.30.1, Linux x64 binary checked against the release checksum | No findings in the staged candidate or synthetic sample log. |

Candidate prepared for authorized branch review. Live installation, Apple
Home/Siri client verification, release publication and version changes remain
outside this lane.
