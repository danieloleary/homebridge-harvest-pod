---
title: "Harvest Pod security audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest Pod security audit”."
---

# Harvest Pod security audit

**Branch push separately authorized despite the history finding.** The candidate, fixture log and packed files pass the four
string checks. Origin history fails three. The removed credential claim
was absent from all four scopes. No history rewrite, installation change, merge or publication was authorized.

The local branch `security-12` starts at `origin/main` (`bee9d14`). Checks
used Node 24.22.3 on cloud Linux, a disposable child bridge, loopback HTTP,
a fake Pod and synthetic SQLite data.

## Findings in severity order

| Severity | Evidence and impact | Change and regression |
| --- | --- | --- |
| Medium | The listener created an SDK server per request without a plugin concurrency budget. SDK body and batch limits still allowed multiple expensive operations per message. History and evidence reads compete with HomeKit for memory and time. No crash was demonstrated. | Limit MCP to four concurrent requests, one message each, 64 KiB of uncompressed UTF-8 and 16 levels of containers. Limit the listener to 32 connections, 64 requests per socket, header and request deadlines and an idle timeout. Share immutable asset reads. The listener and simultaneous-tool fixtures cover both body framing modes, deep input, busy responses, slot reuse and recovery. |
| Medium | Each schedule question could start a fresh Pod request, even during a failed poll. Native configuration allowed five-second polling. The settings preview bypassed the scheduler. | Cache one settings promise per successful poll including rejection, suppress reads while unreachable, enforce a native minimum of 300 seconds and limit native previews across addresses to once per five minutes per UI process. The timer, schedule and UI fixtures exercise these paths. |
| Low | Each logger history question could copy the database and sidecars to scratch space. Clients could cause disk work, though they could not choose paths. | The bridge retains one private read-only snapshot between polls and closes it on replacement and shutdown. The history fixture moves the source, queries both tools and checks scratch cleanup. Standalone logger reads still use disposable copies. |
| Low | The UI dashboard could send its supplied bearer key to a private address outside this host and read an unbounded reply. This required access to settings or a misconfigured address. | Restrict the destination to loopback or an assigned interface, reject redirects and limit the response to 512 KiB. The UI fixture uses a stub and checks that an off-host destination gets no request. |
| Low | Invalid calendar dates could normalize silently. Some tool paths skipped the logger range limit. Demand had no upper bound. Duplicate or unrelated sentence parameters could be ignored. | Validate calendar days and paired ranges before any read, cap spans at 31 days and tool demand at 10,000 equivalent gallons. Reject inherited argument objects, unexpected keys and ambiguous queries. The schema fixture iterates every tool. The HTTP fixture checks query rejection. |
| Low | An unsupported MCP protocol header could appear verbatim in an SDK error. The plugin relied on SDK parsing of malformed envelopes and nested keys. | Check versions, methods, identifiers, raw keys and SDK schemas before dispatch. Use fixed error messages. The HTTP fixture checks reflection, malformed JSON, unknown methods and a subsequent ping. |
| Low, unresolved | Retired authentication code remains reachable in older versions. This disproves complete removal from origin. It does not establish disclosure of a working secret. | See history evidence below. Changing a descendant cannot remove ancestors. Replacing shared branches and release tags requires a separately coordinated history rewrite. |

New regressions are in `test/security.test.mjs`. The original scheduling,
bridge, core, MCP and structured-log fixtures remain in the suite.

## Attack surface and boundaries

* **Brain listener.** Disabled unless explicitly enabled with a valid key.
  Default bind is loopback port 8932. Only literal loopback or RFC 1918
  IPv4 addresses and ports 1024–65535 are accepted in production. Wildcards,
  hostnames and IPv6 are excluded. Host must match the configured authority.
  A supplied Origin must match the local HTTP origin. These checks do not
  authenticate a LAN client.
* **Public GETs on an enabled LAN bind.** A neighbor with network access
  can fetch `/`, `/dashboard.js`, `/dashboard.css`,
  `/homebridge-harvest-pod.png` and `/presentation`. These disclose the
  application, design tokens and instrument definitions. Checked, clean
  for household readings, pairing material and configured keys.
* **Protected HTTP.** GET `/state` and `/state.json` return the cached reading,
  answers, health and Siri data. GET `/tank.json` returns the Siri subset.
  GET `/sentence` accepts one optional known question, defaulting to
  `tank_state`. Other GETs have no query inputs. Targets over 256 characters
  and GET bodies are rejected. POST `/mcp` is stateless JSON. No standalone
  server event stream, session deletion or batch dispatch is required.
  The owner key grants all these reads, including configured paired evidence.
* **Authentication and errors.** Checked, clean for direct secret comparison.
  The code hashes the full bearer value with SHA-256 and compares fixed-size
  digests with `timingSafeEqual`. Missing and incorrect keys give identical
  401 bodies. Header processing and hashing depend on input length. No
  end-to-end constant-time claim or timing benchmark. Invalid authority or
  origin gives 403. Malformed requests can reveal limits. The challenge
  identifies the product. Authenticated errors can expose a route, upstream
  status, safe network code or SQLite reason. The log and HTTP fixtures
  check synthetic secret exclusion. RPC replies can repeat a valid client ID.
* **Homebridge settings.** Homebridge governs access to UI commands
  `/presentation`, `/new-key`, `/preview`, `/dashboard` and `/pairing`.
  These are separate from brain routes. Pairing can show a QR and fallback
  code before pairing. Preview trusts the settings administrator to select
  a local host or database. The key generator uses 24 random bytes. Access
  control on an installed Homebridge UI was outside fixture verification.
* **HomeKit.** Homebridge owns HAP discovery, pairing and the child port.
  The disposable child paired and retained its identity across restart and
  reinstall, faulted stale reads and recovered. No Pod control tool exists.
  The fixture-only fake Pod is outside the npm archive.

## Input and Pod contract

All 15 tools reject extra argument keys. Nine take no arguments —
`hot_water_now`, `house_calls`, `schedule_read`, `system_health`,
`showers_available`, `shower_in_progress`, `hot_water_running`,
`will_it_last` and `time_to_full`. The remaining six accept the following.

| Tool | Inputs |
| --- | --- |
| tank_state | Optional finite plannedGallons from 1 through 10,000 |
| last_night_recovery | Optional real calendar date in YYYY-MM-DD form |
| heat_pump_state | Both from and to or neither, defaulting to today UTC |
| energy_report, cost_truth, flow_events | Both from and to required |

Ranges require offset-bearing timestamps, increasing order and at most
31 days. Logger history also caps rows at 50,000. Arguments cannot select
a file, SQL statement, host, operation or polling interval. The paired JSON
export has an 8 MiB file-size check. Prototype-related keys are rejected
before schema conversion. The protocol allowlist includes initialization,
initialized and cancelled notifications, ping, tool listing and tool calls.
Unknown tools return a structured error.

**Native GET contract checked, clean.** The single sender in
`packages/core/native.mjs` omits credentials, supplies only an Accept header,
sets no body, refuses redirects and times out after eight seconds. The
response reader caps each body at 512 KiB. The four sequential poll routes
are `/api/installer-data` (telemetry), `/api/properties`,
`/get-system-profile` and `/get-software-status`. The fifth fixed route is
`/charging-evaluator?api_path=/api/v1/settings/tou-rate`, fetched on first
schedule demand after a successful poll. The request spy checked all five.
A denied first read stops after one request.

Startup polls immediately. Subsequent timers start after completion.
The default and native floor are 300 seconds. Failed polls double the wait
through 600, 1200, 2400 and 3600 seconds. Success restores the configured
base. Optional route drift can leave a successful snapshot usable. Local
SQLite polling retains its five-second minimum and never contacts the Pod.

## Verification evidence

| Check | Result |
| --- | --- |
| `npm ci --ignore-scripts` and `npm run test:coverage` with HARVEST_LOG_SAMPLE | 55/55 passed, none skipped. Lines 94.05% against 86%, branches 91.57% against 83%. |
| `npm run test:canary` with HARVEST_CANARY_DB pointing to loggerFixture populated from familyRows | 9/9 passed. No household input. |
| `npm run pack:local` | 57 regular members scanned after decompression. Version 1.1.3, SHA-256 `712e0dd710a1efec3cdf5145db27ab26658d036605140761d7bfb8af1ef84c12`. |
| Candidate, 10-line fixture log and archive | Checked, clean for all four patterns. |
| Origin reachable snapshots | **Failed** on 26 of 48 commits. 22 of 30 on main ancestry. |

The pre-push fetch included 22 branch heads and seven tags.
The additional identifier match was on `origin/upgrade-path-12` in its
dashboard, tests and upgrade report. The clone was non-shallow. Case-insensitive
searches included binary files as bytes. Each count below is a distinct
commit snapshot, regardless of the number of matching files.

| Search | Snapshots | Commit messages |
| --- | ---: | ---: |
| Retired login route | 15 | 0 |
| Removed configuration identifier | 26 | 0 |
| Removed source header | 25 | 1 |
| Retired claim phrase from the CI guard | 0 | 0 |

All 15 route snapshots include native code. For example, see
`450c6ff:packages/core/native.mjs` and tag `v1.0.0`. Some later hits are
documentation only, including `v1.0.2:PIERRE-REPORT.md`. Commit `5592719`
mentions the header in a removal message. Ref names and tag annotations
were clean. Broader searches of password and credential wording found
privacy rules, migration guidance and historical authentication instructions.
No claim of a common secret was found. Search cannot prove the absence of
every possible paraphrase, encoded value or text embedded in imagery.

To reproduce the four literal checks without embedding the terms in this
report, run the following from the repository root after packing. A grep
status of one means no hits. The history command is expected to list files.

```bash
pattern='installer[-]login|label[p]assword|mode[-]source|factory[ ]default'
git grep -ailE "$pattern" HEAD --
git grep -ailE "$pattern" $(git rev-list --remotes=origin --tags) --
git log --remotes=origin --tags --format=%B | grep -aicE "$pattern"
grep -aicE "$pattern" .local-build/sample.log
tar -xOzf .local-build/homebridge-harvest-pod-1.1.3.tgz | grep -aicE "$pattern"
```

## Residual risks

* Plain HTTP exposes the bearer key and readings to an on-path observer.
  Prefer loopback or an isolated trusted network. Key syntax cannot ensure
  randomness. Public assets and rejected requests still consume resources.
* Bounds apply per running process. Multiple installations, restarts and a
  separate UI preview can overlap. Local DNS resolution and administrative
  configuration remain trusted. The native scheduler cannot govern other
  programs contacting the same device.
* Resource limits reduce exposure without guaranteeing availability under
  sustained traffic. Synchronous SQLite work can delay the event loop.
  Large or changing owner files, low disk space and abrupt termination can
  affect scratch storage. A retained snapshot may survive an unclean exit.
  Keep the bridge account, temporary directory and configuration private.
* Evidence covers local fixtures and source inspection. No live Pod, LAN
  penetration test, browser session, hosted CI or external publication was
  used. Unadvertised refs, unreachable objects and third-party copies are
  outside the history check.
