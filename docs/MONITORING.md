---
title: "Harvest Pod monitoring | Harv"
description: "Run the 13 read-only monitoring checks with private receipts and review thresholds, schedules and staged launchd jobs."
---

# Harvest Pod monitoring

Run checks from the checkout with Node and the locked dependencies. Each
command reads a bounded evidence set and prints a sentence followed by JSON.
Exit 0 means the check completed without an alert. Read the JSON level for
warnings and digest items. Exit 1 means the threshold was reached. Exit 2
means the evidence or the check failed. Treat missing evidence as a gap.

Use a private collector on the owner's host. Pass a JSON file with
`--input` and use UTC timestamps or Unix milliseconds. For a reproducible
run, set `now` in that file or pass `--now`. Supply events oldest first.
Example command for a synthetic logger profile

```sh
npm run check:logger-fields -- --input /private/monitoring/fields.json --db /private/monitoring/fixture.db
```

The collector keeps raw inputs private and retains aggregate results by
revision. Group related symptoms under the first failing source. Notify once
per incident and clear it after recovery. Keep credentials, raw payloads,
identifiers, readings and installation paths out of shared reports. The checks
work with existing receipts. They do not schedule new Pod requests.

## Checks and thresholds

| Check | Cadence and location | Evidence and verdict |
| --- | --- | --- |
| 1. `check:logger-fields` | House, each commit or five minutes | Use `--db` or `status` and `protocol` column lists with raw joined `rows`. Set `profile.t4` for a capable feed, `profile.thermostat` false for a disconnected probe and `profile.optional` for stable optional keys. Count absent, null, invalid, zero and valid values separately. Check the exact protocol join and record the `supplement` outcome. Warn on a first required miss. Alert on two distinct consecutive misses or a schema loss confirmed by a second read. |
| 2. `check:snapshot-lag` | House, every completed poll | Supply `polls` with `startedAt`, `committedAt`, `writer`, `retained` and `served` timestamps. Use the actual worker head and child response. Supply `rows` of source times or `--db` for row counts. Warn on one missed commit. Alert at 600 seconds or two missed polls. Commits during a poll and clock rollbacks have separate labels. |
| 3. `check:polling-health` | House supervisor, every minute | Supply `observedAt`, `heartbeat`, `polls` with `at`, `due`, `usable` and `observedAt`, plus optional `retryAt` and `maintenanceUntil`. For current child state use `--base-url` with a loopback origin and `--key-file` with a private owner key. Warn at ten minutes. Alert past 30 minutes, after two due failures or three missed heartbeats. Backoff and acknowledged maintenance suppress alerts. |
| 4. `check:answer-quality` | CI proposal, weekly and on answer changes | Run without arguments for the 226 questions across 14 states plus adversarial calls. To rescore, supply the battery's `rows` and `revision`. Record denominators by scenario, tool and rule. Alert on a figure contradiction, a stale current claim, a fixed intent regression or a receipt marked `falseCurrent`, `unsupportedReserve` or `unsupportedIdentity`. Digest wording and known failures. |
| 5. `check:release-drift` | Release gate, after each step and daily while active | Supply `approved` with version, archive, SHA, integrity and handoff end, plus ordered `reads` with latest, integrity, SHA, Pages version, GitHub release record and installed version. Compare the public body with vetted notes. A second matching discrepancy alerts. A missing release is overdue at handoff end plus 60 minutes. Use `pendingLatest` and `pinnedVersion` for approved sequencing and pins. |
| 6. `check:ci-health` | CI proposal, after each job | Supply `runs` with job, test, OS, Node, browser, SHA, first result, seconds, signature, rerun and rerun SHA. Track superseded and never-started jobs separately. Alert on the same confirmed flake twice in 20 eligible runs or a required candidate job failing its rerun. Report median and p95 after 20 attempts. |
| 7. `check:client-expiry` | Release gate, daily and on changes | Supply `clients` with in-app proof, build, OS, plugin, transport, observed tool or characteristic, fresh, zero, stale, recovery and verification date. Remind at day 21. Expire at day 30 or a relevant change. Alert on two failed probes or seven days of expired claims for a used client. |
| 8. `check:native-shape` | House, each scheduled read and weekly review | Supply `polls` with read time, firmware, snapshot, metadata and unit validity. Count TS, SOC, T4, P1, DF1 and CALL. Track stalls, backward clocks and skew beyond 15 seconds. Alert on two consecutive affected reads. Digest firmware changes, recovered drift and optional failures. |
| 9. `check:surface-parity` | House weekly and on upgrades. Demo acceptance at release | Supply `readings` grouped by observation, with MCP and available surface projections. Compare charge, gallons, T4, flow, pump, age and availability. Check HAP units and rounding. Alert on a same-reading mismatch or stale value marked current. Run local synthetic overfill, zero and conflict vectors. A supplied `sites` result must match. |
| 10. `check:storage-health` | House, each poll and daily summary | Supply `polls` with source and retained bytes, headroom, copy and query latency, retries, configured interval, delay flag, write codes, flush failures and leftovers. Optional `--db` counts WAL and journal bytes. Warn at 96 MiB. Alert at 120 MiB twice, a confirmed snapshot limit, two delayed polls over half the interval or two low-space writes. Track Native growth separately. |
| 11. `check:forecast-calibration` | House, nightly with a morning review | Supply `nights` with requested, covered and zero minutes, comparable evenings, evidence availability, prediction, follow-up coverage and reserve crossing. Exclude changed plans, unusual draws and gaps. Alert on two optimistic misses in seven eligible nights or readiness without evidence. |
| 12. `check:unusual-flow` | House, every five minutes during an enabled window | Supply an enabled `window` with from and to, and `rows` with time and gpm or `--db`. Alert on sustained hot-water flow at or above 0.3 gpm for 30 minutes. Missing flow, zero, trickles or gaps of 7½ minutes break continuity. Report incomplete coverage. |
| 13. `check:child-stability` | House, every minute and after maintenance | Supply `starts` with start time, planned flag, first fresh time and pairing readback. Compare `expected` and `actual` private accessory IDs and types. Alert on three unplanned starts in 30 minutes, identity drift or failed existing pairing after freshness returns. |

## Evidence format

For logger checks, the optional DB path uses the plugin's read-only reader
and a disposable private copy. A preview can use a different snapshot. The
lag check therefore needs a receipt from the scheduled worker. The collector
must capture the writer head before the poll and the retained and served heads
when it completes. A held source belongs in the age check.

Use these field names in private JSON. The synthetic examples in
[monitor tests](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/monitors.test.mjs) show each shape.

- Release reads use `latest`, `integrity`, `sha`, `pagesVersion`, `release`
  and `installedVersion`. The approval record uses `version`, `archive`,
  `sha`, `integrity` and `handoffEnd`. Keep the full publication and
  installed-package checks at the existing release gate.
- CI records use `job`, `test`, `os`, `node`, `browser`, `sha`,
  `seconds`, `first`, `signature`, `rerun`, `rerunSha`, `candidate`,
  `required`, `superseded` and `started`. Use pass, fail, timeout or
  cancelled for first results.
- Client records use `inApp`, `build`, `os`, `plugin`, `transport`,
  `observed`, `fresh`, `zero`, `stale`, `recovery`, `verifiedAt`,
  `changedAt`, `used`, `claimed` and `failedProbes`. Keep separate
  receipts for Claude Desktop, Claude Code, Gemini, Alexa, Codex, Apple
  Home, native Siri, Siri Shortcut, Home Assistant, dashboard and Glance.
  An SDK result cannot renew client proof.
- Surface projections use `observedAt`, `percent`, `gallons`, `topF`,
  `pump`, `gpm`, `available`, `ageSeconds` and `current`. For HAP
  use `topC` and `inUse`. Supply `checkedAt` with MCP for historical
  receipts. The Sites draft remains open until an authorized versioned
  export and hosted result are available. Use only synthetic observations.
- For the optional weekly live answer probe, collect system health, tank
  state, hot water now, heat pump state, showers available and a local-day
  summary on the authorized host. Score there and retain counts only.

## Staged jobs

The nine house jobs in `scripts/monitors/` use a private receipt directory
and a fixed checkout path. At the installation gate, bind those paths, the
Node executable and the logger database to the approved host. Provide the
collector and supervisor before enabling jobs. Validate the property lists
with `plutil -lint` and keep the metrics directory private. Use the host's
local calendar for the weekly and morning jobs. The optional flow window
defaults to disabled.

For a Pod login fault, record the transport, reason code
(`pod_login_required` or `pod_login_refused`), unavailable status and
next poll delay. Match the failure to the latest logger observation.
Keep the password, cookies and request body out of receipts. Check recovery
against the source timestamp.

The synthetic tests run with the regular suite. Adding score thresholds or
house evidence to required CI or release decisions needs a separate review.
