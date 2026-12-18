---
title: "Link poller cutover preparation | Harv archive"
description: "Archived Harvest Pod engineering report covering “Link poller cutover preparation”."
---

# Link poller cutover preparation

Lane `poller-cutover-15` · base `main` and tag `v1.5.4` ·
`a38c877b4879b5d09e8305c39a419197c6f5f96f`.

**Staged — hold the cutover.** Use the Dec 21–30 away watch as the first
field acceptance window. Review after the owner confirms the watch has ended.
The existing source remains authoritative throughout this lane. The work is
limited to repository review, disposable fixtures and this report. Live
installation, configuration, pairing, service and Pod settings changes require
separate owner approval through Muse.

## Phone logger and Link poller coverage

The fetched revision contains the consumer for a segmented SQLite logger and
its own Native Pod poller. It contains neither the phone logger producer nor
an identified Link collector implementation, deployment manifest, cadence
receipt or field export for either device. Consequently, actual observation
counts, uptime, field availability and event recall for each are unavailable.
The following comparison describes the supported paths in 1.5.4. The working
assumption is that the phone supplies the existing logger database. Confirm
whether Link supplies a compatible logger database, hosts the Native reader,
or uses another collector before choosing the handoff. A collector outside
Homebridge needs its own read-only and scheduling proof.

| Coverage | Phone logger via `logger-db` | Link if using Native | Link if supplying `logger-db` |
| --- | --- | --- | --- |
| Observation and reachability | `pod_status.timestamp`, local database readability. Readable storage can contain old data. | Pod snapshot `TS`, local Pod reachability, independent metadata receipts. | Same database contract as phone. Prove source clock, producer health and committed rows on Link. |
| Thermal Battery | Display percent and 110 °F equivalent gallons. Same-time raw `SOC` cross-check if available. Capacity default and reserve assumption are labeled. | `SOC` and capacity from properties, plus reserve when provided. Missing properties can withhold percent. | Prove equivalent units, capacity assumptions and raw/status agreement. |
| Tank Temp / Hot Water Temp | `T1` / `T10` from optional `pod_protocol_status`, joined at the exact timestamp. | `T1` / `T10` directly. Missing `T10` stays unavailable. | Prove the protocol table and timestamp join, including missing probes. |
| Water Flow | `hot_water_gpm` in display units, zero is valid. History may include samples between Homebridge reads. | `DF1` with physically valid mixing correction, raw-flow fallback. History contains observations accepted by the reader. | Prove mixed domestic flow units, any positive flow including trickles, and no missing-to-zero conversion. |
| Heat Call / Heat Pump | `thermostat_call` and `sanco2_w`; mapped call and measured pump state. | Snapshot call mapping and `P1` watts; mapped call and measured pump state. | Prove the same activity states, units, missing-data behavior and historical duty coverage. |
| Other telemetry | Circulation, outdoor, heat output and applicable Open VA fields if recorded. | Derived circulation/heat output and applicable Open VA fields if supported. Profile, firmware and software status have separate receipts. | Compare every applicable column and metadata source. Logger readability alone gives no direct Pod firmware or reachability proof. |
| History | Queries existing committed logger rows, up to 31 days and 50,000 rows per request. Source retained by its producer. | Bounded local normalized history, 31 days / 8,928 rows / 16 MiB database pages per configured address. Batch of up to 12 risks loss on a hard stop. | Demonstrate compatible append/read behavior, retention, history continuity and producer recovery. |
| Request load | Homebridge reads SQLite locally, with a private snapshot where required for WAL. External phone collection load is unknown. | Scheduled cycle floor of 300 seconds, four serial allowlisted GETs with individual eight-second deadlines, fifth rate-plan GET only when requested for a cycle. Cached reads retain their source timestamp. | SQLite consumer adds no Pod requests. Confirm Link's actual producer operations, cadence and aggregate Pod load. |
| Deployability | Supported on segmented networks. Phone availability, synchronization and archive retention need actual receipts. | Requires local Pod network path and Homebridge storage. A shared spacing database coordinates the plugin and Settings on one installation. | Requires reachable compatible SQLite storage and a producer independent of the departing phone. |

The shared model provides the same six HomeKit instruments, REST, Siri and
20 read-only MCP tools. The fixture `logger and native snapshots produce the
same instruments` verifies coincident normalized values, with intentional
capacity provenance differences. The fixtures establish decoder and consumer
coverage. Actual Link collection may have different capabilities.
[Model](../../../packages/core/model.mjs) · [Logger](../../../packages/core/logger-db.mjs) ·
[Native](../../../packages/core/native.mjs) · [Spacing](../../../packages/core/pod-spacing.mjs) ·
[History](../../../packages/core/native-history.mjs) · [API census](../../../docs/API-CENSUS.md)

| Field evidence required | Phone | Link |
| --- | --- | --- |
| Collection cadence, approved firmware/hardware family, collector and consumer build | Unavailable | Unavailable |
| Expected / distinct accepted observations, daily and whole-window coverage | Unavailable | Unavailable |
| Per-field availability, freshness p50/p95, longest gap, faults/recovery, duplicate and invalid timestamps | Unavailable | Unavailable |
| Positive hot-water samples, event spans, matched/missed events, covered flow/runtime | Unavailable | Unavailable |
| Actual Pod request cadence, history durability, producer uptime and restart recovery | Unavailable | Unavailable |

## Away watch evidence and comparison method

Use already-authorized private receipts from the phone and Link. Capture the
owner-confirmed departure and return boundaries with time zone, convert once
to UTC, and compare the closed-open interval `[from,to)`. Ten full 24-hour
days at a nominal five-minute cadence would yield 2,880 slots per source
(synthetic denominator example). Use the actual elapsed window and declared
cadence for each collector. Keep underlying household data in the owner's
private storage. The repo receives synthetic fixtures and pass/hold decisions.

1. Inventory collector version, read method, clock semantics, cadence and
   consumer mode, sensor applicability, storage/retention and existing outage
   markers. Link's collection while the phone is absent must be evidenced
   directly. A transport connection test gives no observation-history proof.
2. For each source, count eligible scheduled collection slots, distinct valid
   source timestamps, on-time distinct fresh samples, duplicates/corrections,
   malformed, future, clock rollback, missing and stale samples. Count missing
   ticks during outages/backoff and retain the first/last boundary gaps. A
   repeated timestamp counts once in history and keeps its original age.
   Measure freshness from source observation to receipt (median, p95, max),
   including consumer readback when available. Report unobserved time and the
   maximum consecutive gap. Use one valid representative per cadence slot
   for completeness so burst delivery cannot hide missing intervals.
3. Score each field with valid distinct observations / expected slots, with
   zero and unavailable separate. Compare a common five-minute grid for
   availability and event timeline, retaining the finer original cadence
   for short events. Calculate normalized value parity only on exact matching
   device observation timestamps. Report sample count and applicability for
   each field. Separate legitimate sensor absence and capacity assumptions
   from unexplained data loss. An empty denominator is unavailable.
4. Compare every positive domestic-flow sample, including flow below 0.3 gpm,
   and event start/last-positive spans. Compare matching events with a time
   tolerance of one nominal five-minute interval, inspect all unmatched events
   and differing zero/missing readings, and flag any observation gap that
   could hide an event. Positive flow across a gap of 7.5 minutes or greater
   is a new observed span. Compare volume and duration only on covered
   intervals with their sample-based uncertainty. Heat-pump runtime and
   estimated water volumes omit gaps over 15 minutes. Avoid counting the
   same observation or interval twice if sources overlap. Unknown intervals
   remain unknown even when adjacent valid flow is zero.
5. Run `leak_watch` for the confirmed period from each available private
   history, alongside `flow_events`, `system_health`, `tank_state`,
   `hot_water_now`, `heat_pump_state` and `house_calls`. Keep the full period
   and daily coverage receipts, even if no flow was observed. The actual
   `leak_watch` tool reports sampled positive flow, sample count and longest
   observed span. It cannot infer presence, continuously monitor, notify or
   diagnose a leak. Review positive readings with the owner, including any
   expected visits or usage, and review missing intervals as coverage failures.

For a fully observed synthetic quiet-period example Harv can say, “I didn't
see hot water flowing in the readings I have. I can't confirm or rule out a
leak from these readings alone.” When evidence is missing, “I don't have
readings for part of that stretch. I can't tell what happened then.” Keep the
source, observation time, age and coverage limits with the spoken or displayed
answer. The exact shipped `leak_watch` response includes actual sample counts.
[Scorecard](../../../docs/SCORECARD.md) · [Flow rules](../../../packages/core/flow.mjs) ·
[History estimates](../../../packages/core/history.mjs) · [Watch tool](../../../packages/mcp/family.mjs)

## Cutover gate after Dec 30

The following are proposed conservative acceptance thresholds for Muse and
owner review. Apply them to the complete away watch and a paired overlap of
at least 72 consecutive hours with normal domestic draws and heating cycles.
Use existing overlap receipts where sufficient. If the phone is absent during
the watch, obtain the paired evidence before or after it in a separately
approved, safely spaced collection arrangement. A quiet away period alone
cannot establish positive-flow recall. Do not launch a second Pod poller or
reduce any intervals to generate evidence in this lane.

| Gate | Required evidence for GO | Present status |
| --- | --- | --- |
| Watch complete | Owner-confirmed closed Dec 21–30 interval, Link evidence covering the entire interval including boundaries, phone baseline archived and available for rollback. | Staged / pending |
| Freshness and availability | At least 99% of eligible five-minute-equivalent slots contain a distinct valid fresh Link observation across the full window, at least 98% each day, p95 source age at consumer receipt at most five minutes. No gap between valid source observations or at a boundary over 15 minutes. Include actual cadence stats for both sources. | Unverified |
| History and critical fields | At least 99% of expected slots have valid domestic flow (including zero), charge/gallons and pump/call when supported. Every applicable field's completeness equals or exceeds the phone on the common overlap grid, and every history query for the watch succeeds. Any sensor absence is documented, with unsupported fields unavailable and independent fields intact. No duplicate inflation or unaccounted history hole. | Unverified |
| Transport parity | At least 30 exact-time paired samples per applicable primary field, including observed idle and active states, across the 72-hour overlap. All comparable call, pump and positive/zero flow states agree. Equivalent gallons within 0.1 gal, percentage within one point when capacity basis is the same, temperatures within 1 °F, flow within 0.1 gpm and pump power within 1 W on at least 99% of pairs. These are proposed rounding allowances; investigate every exception. Resolve all systematic differences and all unexplained availability regressions before GO. | Unverified |
| Away flow | Every phone-observed positive event in the paired period has corresponding Link evidence, including trickles and brief sampled events. Investigate every Link-only event, mismatch and blind interval. Any missed positive event, unresolved discrepancy, or inability to demonstrate positive-flow recall holds cutover. Owner reviews unexpected flow during the watch. | Unverified |
| Fault and restart behavior | Disposable proof for duplicate age, age >15 min stale, age >=60 min dead, absent/invalid data, forward/backward clock rejection, denied/failed reads, storage failure and recovery. Link-specific producer/consumer restart and persistence readback must show fresh observation recovery with scheduled cadence restored and history durable. Use only separately authorized targets for field proof. | Consumer fixtures verified, Link proof pending |
| Trust and resource use | Every Pod operation is allowlisted read-only, no installer auth, no writes/service endpoints, zero secrets in candidate and logs. Confirm combined producer load respects a minimum 300-second cycle spacing and no competing independent cycles. Confirm adequate storage and stable process/resources, no recurring history-write failures or callback errors. | Consumer fixtures verified, Link proof pending |
| Identity, client and history continuity | Rehearse the exact source change and rollback on a disposable paired child with the same identifiers, then stage private live identity baseline, exact config delta, history-boundary plan and fallback. Verify Home, Siri, MCP and dashboard readback on the authorized target when approved; record HA only with client evidence. | Existing disposable pairing/reinstall verified, exact Link transition and clients pending |
| Approval | Muse reviews the exact candidate, full watch/overlap receipt, privacy scan, target and rollback plan. Separate explicit owner authorization for the live change, after the watch. | Pending |

All rows must pass before a cutover decision. On missing evidence, an
unexplained discrepancy, or a failed gate, keep the phone logger path and
investigate. Reassess on a complete qualifying window. Actual observation
coverage, recovery, and client proof are still unknown for Link.

## Paired identity and rollback plan (for later approval)

1. Before a future approved change, record the current and proposed producer,
   transport mode, version and exact config delta in private owner storage.
   Make a protected, consistent backup of Homebridge config, persist and
   accessory cache, logger archive and relevant plugin history/spacing
   storage. Record the baseline paired child and accessory/service/characteristic
   identifiers, owner-assigned names, room/automation membership and access
   scope. Keep secrets and identifiers out of the receipt committed here.
2. Rehearse both directions with synthetic data on a disposable bridge. Keep
   the same platform, child bridge username, PIN, port, pairing/persistence,
   accessory UUIDs and user names. Preserve the six instruments in order
   (Thermal Battery/Battery, Tank Temp/Temperature Sensor, Hot Water Temp/
   Temperature Sensor, Water Flow/Valve using `InUse`, Heat Call/Contact
   Sensor, Heat Pump/Status Switch using `On`). A tap on a valve or switch
   snaps back to the measured state. The UUID seed is plugin plus instrument
   key, independent of transport. Retain the listener and existing owner and
   household access scopes. Verify identifiers and prior pairing without a
   re-pair prompt on both transitions.
3. If and when authorized, hand off one collector/consumer path at a time
   using the smallest verified source delta at the existing poll interval.
   For a compatible Link database, stage the `dbPath` selection and
   `transport: logger-db` only if needed. A producer handoff into the existing
   compatible database may require no consumer edit. For a verified Native
   Link path, stage `transport: native` and `host`, retaining the previous
   logger selection privately for rollback. Preserve the existing polling,
   listener, bridge and budget settings in either case. Resolve the exact
   producer stop/start order before authorization.
   Retain the phone logger, archive and known-good configuration as the
   rollback path through soak. Keep the history boundary with original source
   timestamps. If using Native, its history starts with its own accepted
   observations. If using a new SQLite source, prove compatible queries over
   any claimed backfill. Keep the archived phone period privately queryable,
   and label any history breaks in Harv's answers. Avoid merging unverified
   rows or deleting either history store. Allow the spacing reservation and
   scheduled retry to settle before reading again.
4. Rollback triggers during a later approved switch or soak include any
   pairing/identity or client regression, unauthorized operations, credential
   exposure, falsely fresh/zero-filled data, an unexplained positive-flow
   miss, stale or unavailable critical coverage past 15 minutes, history loss
   or failure of the gate/soak thresholds. Stop the candidate collector when
   needed to restore single ownership. Restore the saved working source
   selection and known-good version on the same child bridge, retaining
   current paired persistence, cache, archives and receipt boundary. Restart
   only the affected process if required and approved. Preserve candidate
   logs/history for private diagnosis. Restore protected identity backup only
   when identity was damaged, with owner approval, to avoid reverting newer
   pairing/owner changes. Avoid resetting/removing the bridge or clearing
   accessories as a recovery shortcut.
5. Verify the rollback source gives a new valid observation within the
   normal scheduled cycle, clears faults only when the evidence is fresh,
   sees the same paired IDs and existing owner names/automations and answers
   the core Harv questions. Read historic watch coverage from the retained
   archive. If the phone cannot produce fresh observations, report stale or
   unavailable with the last source timestamp and escalate to Muse. Keep the
   cutover on hold until a new qualifying soak and approval.

[Accessories](../../../packages/homebridge/accessories.mjs) ·
[Child-bridge fixture](../../../test/child-bridge.test.mjs) ·
[Homebridge verification](../../../docs/HOMEBRIDGE-VERIFICATION.md) ·
[Failure recovery](../../../docs/FIRMWARE-API-BREAKAGE.md)

## Soak criteria

After a later separately approved cutover, require **seven consecutive full
days** (proposed) before retiring the phone fallback. Cover overnight and
normal occupied operation, positive/trickle and idle flow evidence, charging
and idle pump, and at least one separately approved restart/recovery with
prior paired identity. Keep the phone ready for rollback without running
uncoordinated extra Pod cycles.

Review coverage daily using the same denominators, gap limits, field
completeness, freshness, age/fault semantics, and parity rules at the gate.
Record clean startup and shutdown, poll outcomes, auth outcomes, stale
transitions, recovery, history queries, storage use and firmware/API drift.
Verify no unplanned restarts, overlapping cycles, unresolved storage/callback
errors, pairing change, unintended setting change or private data in logs.
For an intentional restart, record the actual gap and honest fault/recovery
in the receipt, including the first new source timestamp and return to the
normal scheduled interval. A failed restart proof or any unexplained coverage
lapse fails the soak. An accepted restart must still preserve the gate's
coverage/gap requirements. When any rollback trigger fires, invoke the
approved rollback plan. Restart the soak clock after remediation and a new
approved switch. At the end Muse reviews the full receipt and the owner
separately decides whether to retire the fallback, preserving its archive.

Current freshness rules apply throughout the watch, handoff and soak:
15 minutes inclusive is fresh, greater than 15 minutes is stale, 60 minutes
or more is dead. HomeKit faults stale reads, the dashboard frosts and labels
age, and current answers withdraw unavailable measurements. A successful
poll or duplicate cannot renew age. Reject observations more than 15 seconds
ahead of the reader and fault a backward source-clock reset until the next
distinct valid advancing observation. At dead age current values disappear.
Native failure backoff has a one-hour cap and resumes the base interval on
recovery. Historical questions retain their source and explicit period.
[Poller survival](POLLER-SURVIVAL-14-REPORT.md) ·
[Data quality](DATA-QUALITY-13-REPORT.md) ·
[Personality](PERSONALITY-15-REPORT.md)

## Local verification of v1.5.4

Verified on Cloud Linux x86-64, Node 24.22.3, npm 11.19.1 from the fetched
base. `npm ci --ignore-scripts --no-audit --no-fund` installed lockfile
dependencies for disposable testing. `npm run test:coverage` passed **186/186**
with **98.07% lines** (floor 97%) and **96.85% branches** (floor 94%).
The test suite covered Native versus logger normalized instruments, logger
read-only snapshot integrity, source age and stale faults, zero versus
missing, bounded Native history, restart/reinstall with stable paired IDs,
read-only GETs, structured log redaction, spacing/backoff, watch trickles and
gaps, and Harv's first-person sentences. The disposable pairing check used
a synthetic logger. Link and Apple client receipts remain pending.

The suite covers the 20 read-only MCP tools, all 25 catalog question grades
and ten additions. The current fixture grades are 1–4, 8, 10 verified;
5, 7 verified with synthetic paired exports; 6 unsupported as designed;
9 partial (rate/firmware, schedule intervals and reserve unavailable); 11–18
roadmap; 19 partial via the sampled `leak_watch` proxy; 20–22 roadmap;
23 partial via `guests_tonight`; 24–25 gated. No new capability is claimed.
[Catalog acceptance](../../../docs/HARVEST-POD-MCP-TEST-CASES.md) ·
[Prior question grades](VERIFICATION-CLOSEOUT-14-REPORT.md#original-25-mcp-questions)

`node --test test/privacy.mjs` passed 2/2. Its fixture recorded five
credential-free Native GETs and checked idle startup, denied reads, Settings,
REST and MCP. The structured-log test checked that the synthetic private body
and sensitive headers stayed out of the generated sample. Gitleaks 8.30.1
(checksum-verified) found zero leaks in the staged report/index and both
synthetic log samples.

`npm run check:docs` passed with 374 internal links on the candidate. The
base's separate consistency check has 12 existing version diagnostics
(lockfile workspace version and README, Pages, demo and agent indexes
still reference v1.5.3). Those are outside this lane. The engineering-index
entry keeps the consistency diagnostics identical to the base.

**Current decision: HOLD.** Local fixture evidence is verified. The away
watch, Link/phone coverage receipts, exact paired handoff/rollback rehearsal,
soak and owner approval remain staged. All operational changes await a
separate decision. The report uses only repository evidence and synthetic
examples. Operational measurements and pairing material remain private.
