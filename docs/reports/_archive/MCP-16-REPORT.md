---
title: "MCP-16 level-up audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “MCP-16 level-up audit”."
---

# MCP-16 level-up audit

Dan · December 18, 2026 · `mcp-16` · base `main` / `v1.5.6` at
`1b4a6631250de8d52218b9d93927e4a4d324e9af`.

## Result and scope

This candidate keeps all 20 read-only tools and the catalog utterances.
The audit uses synthetic Pod snapshots, disposable SQLite history, synthetic
paired exports and a local authenticated Streamable HTTP SDK client. The base had a wire-schema failure before the first Native poll.
`system_health` returned three null metadata receipts that its published
schema required to be objects. The SDK rejected the health answer. The
candidate admits those null receipts. Once checked, each receipt still
carries its check time, nullable observation time and failure.

The source `status` and answer `availability` retain their existing wire
values. Freshness is based on the source observation, with more than 15
minutes stale and one hour expired. Historical paired exports report their
own evidence dates or interval coverage. The grades below describe the
capability with its stated prerequisites. **Fresh** means a primary current
answer is supported with a complete fresh reading. **Partial** means an
estimate, limited diagnostic, conditional history or incomplete contract.
**Unavailable** means the necessary capability or evidence is absent. Null
measurements and zero measurements remain distinct. Current readiness, flow
and operating-state judgments require fresh readings.

## All 20 tools

Latency is in milliseconds as median / maximum of four sequential SDK calls
after refresh, following discovery and one unavailable-state pass. The two
fixture modes are direct Native against the fake Pod, without persistent
Native history, and logger-db with 295 synthetic rows. Both have a small
paired export. Timing includes HTTP, JSON, SDK validation and any tool read.
It is a local observation on this runner, with no percentile or live latency
claim. In particular, fast unavailable responses are measured as such.
Production shared-cycle Native settings wait for the scheduled poll to
collect a rate selector. The persisted Native history and retained logger
worker have separate existing integration and large-query fixtures.

| Tool | Support and evidence limits | Input contract | Native ms | Logger ms |
| --- | --- | --- | ---: | ---: |
| `tank_state` | Fresh charge, temperature and budget where measured. Stale charge describes the last reading. Readiness requires fresh evidence. | Optional `plannedGallons` 1–10,000. | 4.03 / 10.86 | 2.24 / 3.25 |
| `hot_water_now` | Fresh mixed sensor and flow where measured. Fixture-level temperature unknown. | None. | 2.68 / 2.73 | 2.08 / 2.44 |
| `heat_pump_state` | Fresh run state and watts where measured. Historical runtime is partial. Compressor stage unavailable. | Both range bounds or neither. | 2.71 / 3.80 | 2.73 / 2.82 |
| `house_calls` | Fresh thermostat request and measured delivery where present. Demand and response can be independently missing. | None. | 3.91 / 8.13 | 2.06 / 2.42 |
| `last_night_recovery` | Partial, historical paired room/target observations and individual ages. Unavailable without export or matching morning. | Optional valid local `date`. | 6.97 / 7.58 | 3.41 / 5.27 |
| `energy_report` | Unavailable. The vendor report contract is uncaptured. | Required range. | 4.81 / 5.71 | 3.33 / 7.14 |
| `cost_truth` | Partial, historical measured intervals priced with supplied rates. Unavailable without a paired export or priced intervals. | Required range. | 5.27 / 7.65 | 3.33 / 21.37 |
| `flow_events` | Partial, sampled flow with explicit coverage, estimated volumes and inferred draw labels. Unavailable without readable flow history. | Required range. | 2.32 / 2.72 | 3.15 / 9.58 |
| `schedule_read` | Partial, observed Native rate selector when collected and firmware when known. Intervals and schedule reserve unavailable. Logger selector unavailable. | None. | 5.45 / 7.61 | 1.95 / 2.75 |
| `system_health` | Partial diagnostic, fresh or aged source receipt, reachability and firmware/software when known. Equipment safety unknown. | None. | 3.35 / 7.61 | 1.79 / 2.03 |
| `showers_available` | Fresh bounded capacity estimate from equivalent gallons and reserve. Counts are alternative uses. Stale budget is unavailable. | None. | 4.55 / 8.86 | 2.42 / 2.59 |
| `shower_in_progress` | Partial, fresh sampled flow and continuity support an inference, with no fixture or person identity. A single sample cannot determine duration. | None. | 2.63 / 3.89 | 2.02 / 2.61 |
| `hot_water_running` | Fresh flow and measured flow and inferred activity at 0.3 gpm, including true zero and trickle. | None. | 3.29 / 5.45 | 2.01 / 2.49 |
| `will_it_last` | Partial, assumes EV2-A cheap window and comparable evening use. Requires three complete evenings. Actual charge timing and future use unknown. | None. | 2.92 / 3.11 | 2.55 / 3.19 |
| `time_to_full` | Partial, fresh capacity and learned charging rate or already-full threshold. Charge start unknown. The tabulated fixture has thin refill evidence; successful estimates have separate fixtures. | None. | 5.58 / 14.80 | 3.05 / 3.54 |
| `yesterday_summary` | Partial, prior UTC day, independent pump and water interval coverage. Unavailable without sufficient intervals. | None. | 3.89 / 5.02 | 3.83 / 4.23 |
| `week_summary` | Partial, previous Monday–Sunday UTC, independent pump and water coverage. Unavailable without sufficient intervals. | None. | 3.66 / 5.23 | 6.58 / 10.58 |
| `guests_tonight` | Fresh bounded reserve estimate using home per-use sizes and supplied plan, without future refill. | Required whole `showers` 1–10,000. Optional whole `baths` and numeric `extraGallons` 0–10,000. | 3.45 / 4.99 | 3.16 / 4.54 |
| `laundry_ok` | Fresh reserve estimate for supplied demand, including zero. Appliance program unknown. | Required `hotGallons` 0–10,000. | 2.75 / 2.98 | 2.74 / 3.21 |
| `leak_watch` | Partial, one-shot sampled positive flow including trickles, with the longest uninterrupted sampled span. Leak diagnosis and continuous watch unavailable. | Required range. | 3.23 / 7.42 | 3.65 / 4.08 |

The full suite also exercised the retained logger worker with 50,000 rows.
The measured worker flow aggregation dispatched in 0.08 ms and
completed in 806.98 ms. This includes the new coverage calculation and
uses a large synthetic database. The fixture checks that the aggregation
stays off the synchronous caller path. No user-facing latency threshold was
invented, and a single four-call sample cannot establish tail latency.

## Changes and regression evidence

- **Discovery and validation.** Descriptions disclose freshness, evidence
  prerequisites, the unavailable energy report, actual schedule limitations,
  sampled inference and the difference between a current budget and a
  forecast. Optional runtime bounds are paired in the input schema. All
  ranged inputs advertise seconds, an offset, an exclusive end and a
  31-day maximum. Recovery dates specify the calendar format. The server
  rejects unknown fields, non-object inputs, inherited objects, invalid
  types, out-of-range quantities, impossible dates, reversed bounds and
  excessive periods before state access. `test/security.test.mjs` and the
  SDK audit exercise these checks for every registered name, including
  unknown fields at the wire boundary. The audit checks the optional-bound
  schema itself. Unknown tools now return the common unavailable envelope.
- **Source and schema quality.** `test/mcp-audit.test.mjs` discovers and calls
  all 20 tools on both transports through unavailable, fresh, stale and
  expired telemetry, with SDK output-schema validation. Both paired reports
  are also exercised successfully through the actual configured export path.
  `content` and `structuredContent` agree. `system_health` admits unobserved
  metadata receipts. Availability and freshness descriptions tell agents to
  consult null fields, coverage and source timestamps. Room labels are export
  data. Read-only annotations and catalog routing phrases remain present.
- **Historical flow.** `flow_events` adds `coveredSeconds` and
  `requestedSeconds` including the associated units. Coverage counts bounded
  flow intervals with known endpoints at most 15 minutes apart, regardless
  of whether water was flowing. Zero means no bounded intervals. Null means
  the history was unavailable. Harv says when he has only part of the period
  or lacks the intervals needed for a volume estimate. The legacy
  `logger_history_required` reason remains for clients, with speech that
  also applies when saved Native flow history is absent. The existing flow
  aggregation, labels and event-level partial flags are preserved.
  `test/ask.test.mjs`, `test/mcp.test.mjs` and the wire audit cover gaps,
  zeroes, single readings, missing history and both transports.
- **Runtime and stale speech.** `heat_pump_state` speaks the covered runtime
  when present, including an explicit UTC-midnight scope for the default
  query. Zero runtime is expressed as no run seen during those readings.
  A ranged request with inadequate evidence says so. The current pump
  sentence still comes from the shared state, with historical coverage
  appended by MCP. A stale rate-plan response identifies the last selector
  seen and the age of the Pod observation. `test/mcp.test.mjs`,
  `test/ask.test.mjs` and `test/failure-honesty.test.mjs` exercise those
  cases, including a failed logger, stale and missing pump power.
- **Paired evidence.** The file is opened read-only, checked on the open
  descriptor, and read up to its observed size plus one byte, within the
  existing 8 MiB limit. Oversized, growing, non-regular, unreadable or
  malformed exports yield a neutral error. Recovery dates and interval
  timestamps use the strict calendar and offset contract. Invalid rows
  are excluded from evidence. Currency must be a string and unsafe numeric
  aggregates are rejected before a malformed or non-finite structured
  result can escape. `test/ask.test.mjs` and `test/mcp-audit.test.mjs`
  cover missing and bad files, invalid UTF-8, oversize files, impossible
  dates, coercible currency, numeric overflow and overlapping intervals.
- **Harv errors.** Optional plan, date and runtime inputs receive language
  that distinguishes a simple read from a supplied plan or period. The
  history limit explains the specific bounded-period or snapshot-size
  failure, and row limits ask for a shorter period. Numeric evidence
  failures explain why cost is withheld. `test/mcp.test.mjs` checks the
  spoken forms, known codes and the absence of raw detail in speech.
  The wire audit rejects a synthetic unknown field for all 20 tools without
  reflecting its name or value. Harv retains first-person, short, natural
  sentences and bounded estimates. Structured measurements preserve their
  reported precision while speech uses the existing rounding conventions.

## Family census and 25 acceptance questions

Regraded all 97 rows of [QUESTION-CENSUS.md](../../archive/QUESTION-CENSUS.md) against the
20-tool catalog and reran the fixture suite. A bounded estimate with its
stated inputs counts as answered. The baseline census was 51 answered,
24 partial and 22 missing on 15 tools. The seven previously promoted rows
are 18, 20, 21, 25, 57, 81 and 83. The current tool-level grade is
**58 answered, 17 partial, 22 missing**. No new capability is claimed from
this lane's schema and evidence-quality changes. The coverage disclosure
improves the historical answers to rows 54, 55, 70, 81–87 and the away-flow
interpretation of rows 56–59.

| Grade | Census question numbers |
| --- | --- |
| Answered (58) | 1–5, 7–14, 17–21, 24–25, 27, 30–33, 36–38, 40–43, 48–52, 54–55, 57, 64, 66–67, 70–77, 81–84, 88–90 |
| Partial (17) | 6, 15, 22, 29, 34–35, 46–47, 53, 56, 58, 62, 68, 78, 85–87 |
| Missing (22) | 16, 23, 26, 28, 39, 44–45, 59–61, 63, 65, 69, 79–80, 91–97 |

The [25-question acceptance ledger](../../../docs/HARVEST-POD-MCP-TEST-CASES.md)
was rerun through `test/reserve.test.mjs`. The registered original Ask
cases have the following fixture grades. Case 2 uses both `hot_water_now`
and `shower_in_progress` for sampled flow inference.

| Cases | Candidate grade |
| --- | --- |
| 1–4 | Tank, water, heat pump and house demand supported on fresh evidence. Shower classification and historical pump runtime are conditional. |
| 5 | Paired historical morning recovery, conditional on the owner export. |
| 6 | Vendor energy report unavailable. |
| 7 | Paired interval cost, conditional on evidence and coverage. |
| 8 | Sampled flow and estimated volumes, partial. |
| 9 | Rate selector and firmware, partial. Schedule intervals and schedule reserve remain unknown. |
| 10 | Transport, freshness, firmware and software diagnostics, partial for overall equipment health. |
| 11–18 | `recovery_grade`, `coast_grade`, `free_cooling_share`, `shifting_value`, `compare_periods`, `anomaly_scan`, `carbon_mix`, `what_if` absent. |
| 19–23 | `away_watch`, `morning_brief`, `drift_check`, `freeze_guard`, `guest_ready` absent. `leak_watch` and `guests_tonight` are bounded one-shot tools. |
| 24–25 | `boost_hot_water`, `set_reserve` absent and gated by opt-in and separate control safety review. |

All family grades are fixture-based. Agent question routing, Apple clients,
Siri voice rendering, household telemetry, hosted relay and installed target
behavior remain unverified by this lane.

## Attack surface re-check

- `packages/homebridge/http.mjs` remains the authenticated entry point. The
  configured listener is opt-in with loopback as its default, rejects
  mismatching Host and Origin, uses constant-time owner bearer comparison,
  and confines household credentials to exact scoped tank and glance reads.
  No credential or permission expansion was introduced. The bounded audit
  records catalog tool names and operation status. Owner HTTP quota is
  120 requests per minute, listener maximum 32 connections, MCP maximum
  four active requests. The fixture suite checks authorization, revocation,
  invalid local endpoints and concurrency slot recovery.
- `packages/mcp/request.mjs` admits a closed set of JSON-RPC methods with
  a 64 KiB body cap, finite numbers, depth and dangerous-key checks, strict
  method and content type validation, bounded request IDs and generic
  protocol errors. `checkInput` then validates the closed tool schema.
  Prototype-related keys, unknown methods, oversized and chunked bodies,
  malformed JSON, bad protocol versions and unauthorized requests have
  fixture coverage. JSON-RPC IDs are correlation data supplied by clients.
- Local telemetry and history are read-only. Native polls use the existing
  five-minute floor, credential-free GET routes and shared storage model.
  Tool arguments cannot select a URL, file path, SQL statement, credential,
  Pod control or Homebridge configuration. Existing 31-day, 50,000-row
  logger and 128 MiB snapshot limits remain. The paired-export file is
  owner-configured, bounded on the open descriptor and parsed as data.
  This closes the earlier path-stat/read race that could read a growing
  or replaced export beyond the checked limit.
- The remote pilot's explicit synthetic `tank.read` and `flow.history`
  grants still constrain its two tools. The existing signed-job, token,
  replay, deadline, revocation and quota fixtures ran with the suite. The
  added flow coverage is evidence for the existing flow scope. The pilot
  remains synthetic and there is no new endpoint or control surface.
- Remaining boundaries are local LAN HTTP bearer visibility, an owner-controlled
  paired export and the accuracy and availability of source telemetry.
  Labels and measurements from an export are data for the agent. An agent
  must use source freshness and coverage before making judgments about
  current supply or historical use. Short draws can fall between samples,
  and neither positive nor zero sampled flow establishes leak diagnosis.

## Local gates and privacy

Linux x64, Node 24.22.3, locked npm workspace dependencies. All checks used
only fixture reads and disposable storage.

- `npm run test:coverage` passed 206/206 with 98.22% line and
  96.31% branch coverage (gates 97% and 94%).
- `npm run check:consistency` passed with zero diagnostics, 20 read-only
  tools and version 1.5.6. `npm run check:docs` passed.
- `node --test test/mcp-audit.test.mjs` passed 5/5. The SDK diagnostics
  supplied the latency table above. `node --test test/privacy.mjs` passed
  2/2, including five credential-free GETs on the configured fixture Pod
  and the shared polling floor. No socket trace was used.
- Checksum-verified Gitleaks 8.30.1 scanned the 95 base commits and the
  synthetic structured log sample with no detected leaks. The staged
  candidate diff was also scanned with redaction enabled. The fixtures and
  report use generated keys in memory, synthetic measurements and generic
  labels. No private installation evidence is included.

The candidate is staged for Muse review. Fetch and push of `mcp-16` were
explicitly authorized for this lane. Live installation, release, deployment,
public announcement and control tools require their separate gates. No version
bump or storage migration was made. Reverting this branch's commit restores
the prior MCP response behavior and catalog without changing device identity.
