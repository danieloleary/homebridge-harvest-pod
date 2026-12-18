---
title: "Failure honesty report | Harv archive"
description: "Archived Harvest Pod engineering report covering “Failure honesty report”."
---

# Failure honesty report

Verified on Cloud Linux for `failure-honesty-12`, based on `origin/main` at `bee9d14`. The regression fixture uses a loopback fake Pod, synthetic SQLite files, and a scratch bridge configuration. It exercises the plugin's HAP read handlers, a Streamable HTTP MCP client, and REST `/sentence` and `/state.json` over loopback. The full suite also pairs a disposable Homebridge child with a software HAP client and verifies stale reads and recovery on the wire.

## Failure and recovery results

When the source lost coverage, both sentence routes said “I can't see a Thermal Battery reading right now.” The last known timestamp remained available as provenance. The response carried no current tank values. A full HAP fault means all seven primary and secondary measurement reads returned `-70402`, and the five services that expose `StatusFault` reported a general fault.

| Caused | Observed on the candidate | Verdict |
| --- | --- | --- |
| Pod connection refused | Closed the fake Pod listener after a successful 32% reading. The next poll got `ECONNREFUSED`. HAP faulted and both sentences withdrew the reading. | Pass. The baseline still reported 32% as current. |
| Pod request timed out | Reopened the port, sent headers and an incomplete JSON body, and held the connection open through the 8-second deadline. The poll logged “Pod request timed out.” HAP faulted and both sentences withdrew the reading. | Pass. The baseline kept the reading current and lost the timeout diagnosis. |
| Malformed Pod JSON | Served a truncated JSON document with HTTP 200. The transport reported invalid JSON, HAP faulted, and both sentences reported no reading. | Pass. The baseline retained the previous readings after rejection. |
| Missing Pod fields | Sent a snapshot without `TS`, then one with `TS` alone. Both faulted. A separate partial snapshot kept measured zero charge, zero flow, and an idle pump while the missing or invalid channels faulted. | Pass. A timestamp and valid zeroes now carry distinct meanings. The baseline promoted a timestamp-only snapshot to fresh health. |
| Absurd Pod values | Served 999 equivalent gallons against the fixture tank's roughly 153-gallon nominal capacity, impossible water temperatures, and huge flow and power inputs. No current values reached HAP, MCP, or REST. | Pass. The baseline reported 100% with 999 equivalent gallons and marked the pump running. |
| Logger file missing | Moved the file away after a valid reading. The poll reported the missing file and left the original path absent. HAP faulted and the flow and pump history tools had no coverage. | Pass. The baseline kept the cached tank reading current. |
| Logger empty | Used a zero-byte file, then a valid schema with zero rows. SQLite supplied no usable observation in either case. The empty schema was readable, with unavailable telemetry and no flow or pump history verdict. Both cases faulted HAP and withdrew the tank reading. | Pass. The baseline kept the cached reading current in both cases. |
| Logger corrupt | Replaced the file with synthetic non-SQLite bytes. SQLite reported “file is not a database.” HAP faulted, the tank sentences withdrew the reading, and history was unavailable. | Pass. The baseline kept the cached reading current. |
| Logger locked | A second SQLite process held a rollback-mode exclusive write transaction. A direct read and the plugin both reported “database is locked.” HAP faulted and the tank sentences withdrew the reading. Releasing the transaction recovered the committed value. | Pass. The baseline copied around the lock and called the previous reading fresh. A separate fixture verifies committed WAL reads and byte-identical source files. |
| Observation 16 minutes old | Replayed the same Native and Logger observations with the fixture clock advanced 16 minutes. Both HAP fault states were active and both tank sentences reported “16 minutes ago” and used “was” for the measurements. | Pass. The source timestamp and 960-second age survived a successful duplicate poll. |
| Observation 2 hours old | Replayed both observations at 2 hours. HAP still faulted and both sentence routes used “2 hours” with past-tense measurements. | Pass. The source timestamp and 7,200-second age survived the poll. |
| Observation 1 day old | Replayed both observations at 1 day. HAP still faulted and both sentence routes used “1 day” with past-tense measurements. | Pass. The source timestamp and 86,400-second age survived the poll. |
| Source restored | Restored the Native Pod with a new timestamp and a real 0% reading. Restored both aged sources with new observations and got fresh readings with clear HAP fault flags, using the same instances. A separate logger run observed 10-, 20-, and 40-second retry delays through missing and empty reads, then a return to the 5-second base interval after a new row arrived. HAP and MCP moved to 44%, and MCP read 45% on the next base-interval poll. | Pass. The baseline reset the retry interval too early when the restored database was readable but empty. |

At all three stale ages, the fixture checked every current-reading MCP sentence and all six questions shared with REST. Historical tank measurements stayed explicitly dated. Current flow, thermostat and pump answers withheld stale states.

## Gates

| Cloud Linux Node | Full fixtures | Line coverage | Branch coverage | Read-only logger canary |
| --- | ---: | ---: | ---: | ---: |
| 22.23.4 | 71/71 | 95.14% | 91.88% | 9/9 |
| 24.22.2 | 71/71 | 95.14% | 91.88% | 9/9 |
| 26.13.0 | 71/71 | 95.14% | 91.88% | 9/9 |

The configured floors are 86% for lines and 83% for branches. The canary used a synthetic production-schema logger database opened read-only and verified byte-identical after replay. The candidate packed locally and installed into a disposable prefix. The banned-string scan covered the candidate tree, package contents, and sampled fixture logs. The privacy scan used Gitleaks 8.30.1 on the candidate, history, archive, and sampled logs. Both scans found zero matches.

Verification used synthetic telemetry and software clients in Cloud.
