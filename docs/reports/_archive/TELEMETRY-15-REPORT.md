---
title: "Telemetry continuity | H6 and M1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Telemetry continuity | H6 and M1”."
---

# Telemetry continuity | H6 and M1

2026-12-18 UTC · `telemetry-15` · Main v1.5.5
`bb3f0a098faf95e574a42af6a70ac03a8f3b248c`.

**HOLD poller cutover.** The existing producer remains authoritative. The
red-team report on `redteam-15` identifies missing field-producer evidence
(H6) and intervals that can cause recurring HomeKit faults (M1). This lane
uses only repository evidence and disposable synthetic fixtures. There is no
live deployment, source change, service restart, pairing change, added Pod
traffic, remote enrollment or public release.

## M1 — Prevent misleading interval guidance

The 300–3600 second accepted range and five-minute default remain valid for
both transports. Configuration schema, owner guide and Advanced settings
explicitly mark intervals of 900 seconds or longer unsuitable for continuous
HomeKit availability. Shorter intervals can also exhaust freshness when the
source is delayed, reads are slow or attempts fail.

The freshness boundary is inclusive through 900 seconds from the source
observation. Greater age faults HomeKit and frosts stale readings; at 3600
seconds values expire. A successful read of the same timestamp never moves
the deadline. Zero and unavailable remain distinct.

Test Connection returns a single preview with source lag at completion,
duration of the read, effective base interval, next scheduled wait and
following retry wait. It projects the age of the same observation at the
next completed read and after one further failed/expired-read retry,
assuming the same duration. It identifies cadence that exceeds freshness
and retry-related expiry risk. Unavailable timestamps have unavailable lag
and age projections. No further Pod checks are scheduled by the preview.
The preview timer ages the sample locally using millisecond lag, never
renews the timestamp, and clears when settings change or the owner returns
to the bridge reading. Actual bridge backoff depends on its prior results;
the preview starts from the base interval. Network/IPC delay, preview
cleanup, event-loop delay, clock skew and producer lag changes affect real
timing.

A successful/stale result schedules the base delay after completion.
Unavailable/dead results double the prior delay, capped at 3600 seconds.
No change to the 300-second Native spacing floor, read-only route list,
shared spacing reservation, retry algorithm or overlapping-read protection.

For an illustrative fresh sample 240.5 seconds old, a 660-second configured
interval and a 3.5-second read put the same sample at 904 seconds by the
next completed read. The first retry waits another 1320 seconds after that
completion and could put the sample at 2227.5 seconds. This illustrates why
a setting below 900 seconds still needs actual source evidence.

### Recovery timing, fixture evidence

The real `startPolling` loop and shared `podState` run with a synthetic
source and a virtual clock. Source returns one second after the preceding
poll settles, then a fresh observation becomes available with each
subsequent request. Each recovery read takes two simulated seconds. Measure
from source return until the first refresh callback publishes fresh evidence.

| Prior result | Next wait after completion | Return to fresh publication |
| --- | ---: | ---: |
| Stale, source age 900 s + 1 ms | 300 s | 301 s |
| Dead, source age 3600 s | 600 s | 601 s |
| Unavailable after 600, 1200 and 2400 s retries | 3600 s | 3601 s |

All three remain non-fresh until publication, then resume a 300-second wait
after completion. The two-second read and one-second offset are fixture
inputs, so these are measured scenario results. Real source recovery,
spacing deferral, read latency and a fresh advancing timestamp determine
the field result. A capped outage can take up to another hour plus read
time after source return. Record recovery even when this exceeds the gap
budget. A healthy retry schedule alone cannot qualify telemetry continuity.

The 500 ms-old sample expiry fixture still proves freshness at 899 s
cadence and a fault between polls at 900 and 1800 s cadence. Additional
fixtures cover shutdown, callback errors and logger failure/recovery.
[Polling policy](../../../packages/homebridge/polling.mjs) ·
[Poller](../../../packages/homebridge/index.mjs) ·
[Timing fixtures](../../../test/polling.test.mjs) ·
[Browser fixtures](../../../test/ui.mjs)

## H6 — Cutover gate, predeclared before field collection

Extend the previous [cutover plan](POLLER-CUTOVER-15-REPORT.md). The v1.5.5
tree has a Native reader and a segmented SQLite consumer. The phone and
Link field producer implementation, version, read method, source clock,
deployment and captures are still unknown. Obtain these private receipts
before comparing. Device request spacing is coordinated within a Homebridge
storage directory only. Establish combined load and one safely scheduled
collector arrangement with the owner before any field changes. This lane
authorizes no additional polling.

Use the owner-confirmed Dec 21–30 away watch boundaries and at least 72
consecutive hours of paired normal-use overlap with positive and idle flow,
heat call and pump activity. Record boundaries and clock offsets with time
zones and convert to UTC once. Use existing authorized private captures
where sufficient. If comparable overlap is absent, field work requires
separate approval through Muse. The away watch alone cannot measure event
recall.

### Comparison and budget

For each producer retain original timestamp, receipt time, source, transport,
field validity and poll outcome. Compare only identical device observation
timestamps for value parity. Deduplicate by timestamp, retaining correction
and drift counts separately. Count future, backwards, empty, unavailable
and stale samples separately; rejected samples do not fill coverage slots.
Do not interpolate readings, join nearest timestamps for value comparison,
or treat matching zeroes across a gap as evidence of no flow.

For completeness use a common five-minute UTC grid anchored at the start
of each closed-open interval `[from,to)`. Count each eligible slot once if
it contains a distinct valid fresh observation; count missing slots
including outages and backoff. Also report each collector's original
cadence, source-to-consumer age p50/p95/max, longest inter-observation gap
and gaps at both boundaries, actual poll duration, and time from known
source return to first new fresh consumer read. Retain finer-cadence
samples to evaluate brief draws. Count stale and missing critical fields
as uncovered, including missing flow separate from measured zero.

| Required for GO | Budget / acceptance |
| --- | --- |
| Coverage, all critical fields | ≥99% fresh distinct eligible slots across each whole window and ≥98% each day. Up to floor(1% × eligible slots) missing across the whole window and floor(2% × daily slots) each day. Every applicable field must equal or exceed phone completeness during paired overlap; record sensor applicability. |
| Longest gap | At most 900 s between distinct valid fresh source observations and between fresh consumer publications, including both window boundaries. p95 age at consumer receipt ≤300 s. No unresolved history hole. |
| Successful recovery | Record source return, next attempts, accepted source timestamp, fault clearing and base cadence restored. Recovery within 900 s of confirmed source return for each qualifying restart/outage. Count the entire unavailable period against gap and slot budgets. |
| Value parity | ≥30 exact matched timestamps per applicable primary field over the overlap including active/idle states. 100% agreement on pump/call and positive vs zero flow states; ≥99% within 1 point charge (same capacity basis), 0.1 equivalent gal, 1 °F, 0.1 gpm and 1 W. Investigate all exceptions and any systematic or availability regression. |
| Event-miss budget | Zero missed independently evidenced positive-flow events and zero missed phone-observed positive-flow events, including trickles and short draws. Report counts and miss rates for each reference separately. Zero unresolved event discrepancies, including reference events in observation gaps and unexplained Link-only events. Missing event denominator or absent independent reference evidence is HOLD. |
| Operations and pairing | Read-only collector contract and ≥300 s combined Pod cycle spacing; safe resource and retention evidence, no pairing/identity regression, archived history query and rollback rehearsal for the actual proposed path. |

For a synthetic ten-day full window the denominator is 2880 slots. At most
28 missing total and 5 missing in any full 288-slot day satisfy percentage
budgets. A 901-second gap fails even if the percentages pass. For 72 full
hours the corresponding total missing budget is 8 of 864 slots. Qualify
partial days by their actual eligible slots.

Use independent timestamped flow evidence, such as an already authorized
independent flow record or owner-observed time-stamped draws with start and
stop times during normal use. Establish the independent reference's
resolution and completeness, including any event it cannot observe. Include
shorter-than-cadence draws, trickles and idle intervals. Compare observed
positive spans one-to-one with reference events by time overlap and a maximum
one nominal cadence (300 s) start/last-positive tolerance. Inspect every
mismatch against the original samples, respect separate events and count
a missed reference event even when it falls entirely between successful
polls. A five-minute snapshot stream cannot by itself rule out such a draw.
The gap budget bounds missing observations. Intervals between samples still
carry sampling uncertainty and independently unobserved intervals remain
unknown. No continuous watch, leak absence or away protection claim follows.

Measure both observed flow volume and runtime only across measured covered
intervals, with sample-based uncertainty and the existing history rules.
Report the exact timestamp match count and missing pairs by field, daily
and whole-window coverage, independent event reference count, matched and
missed counts, longest gaps, read latency and recovery receipts, plus
discrepancy explanations. Keep all underlying household observations and
identifiers in protected owner storage. The repo receives only synthetic
examples and pass/HOLD decisions.

All field values for phone vs Link, including event counts and recovery,
are **unverified**. Exact timestamp matches, independent events and gap
measurements are unavailable. Every gate must pass before Muse reviews a
candidate. Apply the same thresholds during the proposed seven-day soak
before retiring the fallback. A failure or missing evidence keeps cutover
closed. Field promotion and live operations require separate explicit
owner approval.

## Disposable source rollback rehearsal

The paired Homebridge test now rehearses a **compatible logger-db path
change** using two synthetic SQLite stores and one disposable child
storage directory. It first verifies pairing through HAP using generated
material, then restart with owner access-key rotation and reinstall with a
different database path. The stale candidate produces seven stale HAP read
errors and five fault flags. A fresh row in the candidate enables fresh
readback on restart, with the same paired IDs. The candidate's history is
queryable before rollback.

Stop the candidate bridge, restore the original source selection and reuse
the same stored child identity and installed package. A fresh synthetic
row in the original database supplies rollback readback. The same paired
controller reads the six instrument identifiers, service and characteristic
IDs, retained owner service name, both battery levels, cleared fault flags
and idle flow/pump state. The saved config and source timestamp read back
fresh. Rotated owner and household keys still work and the retired owner
key is rejected. MCP tank and history queries return the rollback source's
measurements and history. Both source archives are retained byte-for-byte
across the rollback read. Nothing clears or replaces child persistence or
accessory cache. [Paired fixture](../../../test/child-bridge.test.mjs)

This rehearses the consumer-side compatible logger selection and rollback
only. The actual Link deployment/transport, producer stop/start order,
history boundary and any Native transition remain gated pending identification.
Before requesting live approval, stage the exact config and producer delta,
private backup, identity baseline and archive boundaries. Rehearse the
actual proposed transition both ways with disposable storage. Roll back
on an identity, access, coverage, event, freshness, resource or history
regression by stopping candidate ownership, restoring the known-good
source selection and verifying fresh readings, pairing and archived
history. Restore identity backup only if needed and with owner approval.
If the old source cannot supply fresh evidence, keep faults visible and
report unavailable. No live rollback or cutover was performed.

## Local checks

Verified on Cloud Linux x64, Node 24.22.3, npm 11.19.1 with locked
dependencies installed using `npm ci --ignore-scripts --no-audit --no-fund`.
All runs use synthetic sources and disposable Homebridge storage.

| Check | Result |
| --- | --- |
| `npm run test:coverage` | 195/195 passed, 0 skipped. 98.14% lines, 96.18% branches and 95.72% functions (floors 97% lines and 94% branches). Polling policy 100% lines/branches/functions. |
| `npm run test:ui` | 3/3 passed on system Chromium 156.0.8078.79, including threshold and lag/retry preview, stale/expired display, and returning to bridge readings. |
| `npm run check:consistency` | Passed with zero diagnostics. v1.5.5, 20 read-only MCP tools. |
| `npm run check:docs` | 394 internal documentation links checked. |
| `npm run test:canary` | 10/10 passed, synthetic SQLite. |
| `node --test test/privacy.mjs` | 2/2 passed. Five credential-free fixture GETs in the settings/polling/REST/MCP harness. |
| Gitleaks 8.30.1 | Checksum-verified tool. Zero findings in staged diff, full indexed candidate tree and 15-line synthetic structured log sample (redacted scan, ignoring allow comments). |

Version references in README, Pages, agent indexes and workspace package
lock plus the missing REMOTE-BUILD-15 and TELEMETRY-15 report links were
synchronized to satisfy the base consistency gate. Published destinations
still require release readback through Muse. No registry or hosted CI
receipt, Apple client, HA client, producer field evidence or actual paired
household installation was collected.

**Decision remains HOLD.** M1 guidance and fixture recovery are verified.
The compatible logger consumer rollback rehearsal is verified locally.
H6 remains blocked on field-producer identification, measured qualifying
windows, actual path rehearsal and separate owner approval.
