# REDTEAM 15 | December 17, 2026

**Hold the launch campaign and verification submission. Keep remote enrollment and poller cutover closed.** The release tree fails its own consistency check. The planned voice demonstration has three recorded misses and no verified native phrase. The only cited HA run used an older plugin and observed stale values. These decisions concern promotion and expansion. This review establishes no need to unpair or roll back a household.

Reviewed fetched main `bb3f0a098faf95e574a42af6a70ac03a8f3b248c` on `redteam-15`. References point to that tree. High blocks the named decision, medium changes a user's risk or expectation, low affects presentation. Risks are conditional unless a result is recorded below. No product fixes.

## High

### H1. The release gate fails before coverage and privacy checks

`packages/homebridge/package.json:3` and `CHANGELOG.md:5` say 1.5.5. The workspace lock at `package-lock.json:3187`, `README.md:11`, `docs/index.md:12`, `docs/demo.md:9`, `llms.txt:3` and `docs/llms.txt:3` say 1.5.3. The install page sends users to old release notes at `README.md:33`. A clean dependency install succeeded despite that drift.

Reproduced **14 diagnostics** before adding this file. Thirteen concern version or release copy. The fourteenth is the missing REMOTE-BUILD-15 entry in `docs/reports/index.md:8-11`. The root report rule at `scripts/check-consistency.mjs:64-70` also requires this report in the index. The report-only rerun returned 15 diagnostics. The index is unchanged. In `.github/workflows/verify.yml:36-66` the failed step precedes docs, coverage, consumer install and Gitleaks in the same job. Independent jobs cannot establish those results.

The sequencing is internally inconsistent. `MAINTENANCE.md:34-38` requires consistency before approval, `scripts/check-consistency.mjs:27-35` already requires the new tag link, and `MAINTENANCE.md:50-54` puts linking after publication verification. A future link can pass the string check before its target exists. Separate candidate copy validation from published destination readback.

### H2. A registry receipt cannot identify the reviewed build

`scripts/verify-release.mjs:45-84` compares latest, registry URL, downloaded SHA-512 and installed lock metadata to one another. Its input is a version. No approved local digest enters the comparison. A self-consistent registry artifact can therefore earn “current” without proving equivalence to the archive handed to Muse under `MAINTENANCE.md:44-49`. This is an evidence gap, with no observed artifact substitution.

The verification ledger anchors hosted CI and published-package testing to **1.4.1** (`docs/HOMEBRIDGE-VERIFICATION.md:6-22`). Hardware, Apple clients, submission and designation remain open (`docs/HOMEBRIDGE-VERIFICATION.md:55-78`). Do not carry the old checkmarks forward. Attach source SHA, approved archive digest, exact install, runtime matrix, privacy receipts and registry comparison to one candidate.

### H3. “Siri pass” overstates the only household result

`CHANGELOG.md:7` says “Siri pass”. The plan wants a Siri story and clip (`docs/HARVEST-POD-MASTER-PLAN.md:115-119`). Quantity, outlet temperature and overall status all failed in the recorded room (`docs/PAIRED-WALKTHROUGH.md:73-80`). The cause is unknown. Renaming is a test proposal. Neither a native phrase nor spoken Shortcut delivery has passed (`README.md:110-115,149-151`). A temperature probe cannot supply a gallon estimate. Publish only the measured result for each phrase, room, client and voice. Keep Shortcut speech separate.

The paired test stages the package twice with retained storage and a synthetic logger. It checks identity, owner-key rotation, stale errors, five fault flags and recovery after restart (`test/child-bridge.test.mjs:169-188,294-336`). This does not exercise an Apple camera, a prior published version upgraded in place, or an Apple room automation. Preserve pairing and storage during any later authorized test.

### H4. HA can display expired evidence as an ordinary value

The Core 2026.12.1 result used plugin **1.4.1**. Seven values persisted about 12 seconds into the fault observation. The tester then reloaded the integration. That establishes no upper bound on natural invalidation. Five Problem flags cannot cover the two Battery services. Charge recovered about 52 seconds after the bridge (`docs/HOME-ASSISTANT.md:101-124`). Avoid automations that interpret a visible charge as current without independent age evidence. Repeat the candidate run without reload first, then measure the reload case separately.

`README.md:167-172` omits the plugin version and pairing tradeoff. `docs/HOME-ASSISTANT.md:14-18` warns that moving an Apple-owned pairing can disrupt rooms and automations. Put this before the invitation to pair. Glance, household discovery and Matter remain open.

### H5. Remote privacy promises exceed the lab's operating capabilities

Flow timing can reveal routines of people who never granted access. Tank timing also carries occupancy information. A recipient can retain answers after revocation (`docs/REMOTE-PILOT-PRIVACY.md:3-9`). The proposed three-second buffer, seven-day event and 24-hour deletion limits require operational proof across processors (`docs/REMOTE-PILOT-PRIVACY.md:17-22`).

The single-owner lab simulates approval and acknowledgement. Enrollment, independent accounts, isolation, networked withdrawal, production audit and deletion remain open (`docs/REMOTE-PILOT-15.md:23-29`). Normal startup supplies no pilot binding (`packages/homebridge/index.mjs:19,63-72`). Shipping the modules does not establish a running relay. Keep volunteers out too. Require named operators, consent and occupant notice review, independent isolation and withdrawal drills, deletion receipts and separate approval before any household connection.

### H6. Poller replacement lacks a comparable producer

`POLLER-CUTOVER-15-REPORT.md:6-24` is a 1.5.4 plan. Neither field producer's deployment and capture record is established. Five-minute sampling can miss an entire shorter draw between snapshots. A shared spacing clock is scoped to Homebridge storage (`README.md:50-62`, `packages/core/pod-spacing.mjs:69-86`), so it gives no cross-collector scheduling guarantee. Do not infer event recall or away protection from successful polls. Keep the current authority until the proposed window closes, identify the producer, compare matched timestamps, gaps and missed events against independent evidence, and rehearse rollback without increasing device load.

## Medium

### M1. Supported polling settings can guarantee recurring faults

`packages/homebridge/index.mjs:79-92,129-144` accepts 300–3600 seconds and starts the delay after completion. Source age over 900 seconds faults, and 3600 expires (`packages/core/model.mjs:178-184`). At a 3600-second interval even a brand-new sample spends roughly 45 minutes past freshness before the next read. At 900 seconds latency alone can tip it over. The warning and test already exist (`packages/homebridge/config.schema.json:20-26`, `test/polling.test.mjs:20-52`). Mark long intervals unsuitable for continuous HomeKit availability. Include source lag and retry delay in the preview. A stale response resumes base cadence, while dead or unavailable doubles up to an hour. Measure time to recovery after the source returns.

### M2. Local access moves trust onto the network and every client

`README.md:23-24,137-156` compresses “local” and home-screen setup. LAN HTTP carries readable credentials and readings. The owner bearer includes MCP and audit access. Household keys cover two reads only (`SECURITY.md:21-41`). Plain LAN HTTP cannot provide offline caching, and revocation cannot erase a disconnected copy (`docs/CONNECT-YOUR-AGENT.md:134-142,154-157`). Lead with device-specific household keys, secure transport prerequisites, sign-out and backup handling. Include an owner rotation and independent household revocation drill. Do not promise that a recipient agent keeps its copy local.

`test/security.test.mjs:31,107,137,155,206` exercises credential omission, input, listener and limit controls. `test/logs.test.mjs:39-47` checks a synthetic body and selected header strings. These checks do not certify backups, downstream clients or a full archive and history scan.

### M3. Twenty tool names conceal different levels of support

The historical 17 validated questions describe data feasibility (`docs/HARVEST-POD-MCP-TEST-CASES.md:3-14`). My release grading against `packages/mcp/tools.mjs:27-78,203-207,230-241` and `packages/mcp/contracts.mjs:79-89` covers all 25 by contract, without claiming natural-language routing.

| Cases | Current evidence |
| --- | --- |
| 1–4, 8, 10 | Fixture-backed measurements or derived answers. For 2, sustained flow only suggests a shower. The utterance maps to shower_in_progress, separate from hot_water_now. |
| 5, 7 | Conditional on paired private exports. A Pod alone cannot answer. |
| 6 | Registered but always unavailable pending a vendor contract. |
| 9 | Partial. Rate selector and firmware when available. Intervals and reserve are null. |
| 11–18 | No corresponding grading, comparison, scanning or simulation contracts. |
| 19–23 | No full named Watch contracts. A retrospective leak check, health metadata and a guest budget overlap 19, 21 and 23. They do not establish continuous monitoring or prediction. |
| 24–25 | Intentionally gated. Keep both absent. |

Replace the historical score in launch decisions with fixture, input and client results per question. The separate 97-question census grades 15 tools on 1.4.0 (`QUESTION-CENSUS.md:3-8,13-17`).

### M4. The package includes the synthetic relay and has two schema paths

The 70-entry local archive contains remote-connector, remote-contract and remote-relay, plus root and nested config schemas. `scripts/pack-local.mjs:10-19,37-41` recursively copies three source directories and rewrites the root UI path. The documentation allowlist does not constrain those directories. The plugin statically imports the connector (`packages/homebridge/index.mjs:4`). Separate the lab dependency before excluding it. Require a reviewed file inventory and test the installed UI path. No fake Pod, test tree, release scripts or workspace lock appeared in this archive.

### M5. Vendor evidence and maintainer continuity are overstated by process alone

`docs/API-CENSUS.md:3-12` lets a captured app reference count as “verified”. `AGENTS.md:48-50` requires a named passing check. A route string cannot establish a working response on another firmware. Native serially joins snapshot, properties, profile and software (`packages/core/native.mjs:130-140`). Separate reference, parsed fixture and firmware-specific read receipts. Replay missing fields, changed units and frozen clocks using `docs/FIRMWARE-API-BREAKAGE.md:8-20`.

`git shortlog -sn HEAD` on the base shows 90 and 37 commits under two spellings of the same apparent author. That suggests concentration and cannot establish account ownership. The weekly work and Muse gates (`docs/HARVEST-POD-MASTER-PLAN.md:92-94`, `MAINTENANCE.md:4-25`) lack evidence here of a second operator completing recovery. Require a backup maintainer to reproduce packaging, restore disposable identity and draft a rollback independently. Keep owner approval separate.

## Low

### L1. Synthetic labels are outside the shareable result

`README.md:15-21` and `docs/demo.md:11-24` label the examples. The slider card itself (`docs/demo.md:27-52`) loses that context in a crop. At 40%, 87.584 equivalent gallons minus 60 leaves 27.584. The card offers two showers but the sentence says to wait because zero full baths fit. At zero it still says “near my reserve”. Put synthetic and assumed reserve inside the card and distinguish below reserve, showers only and bath available. `scripts/check-consistency.mjs:29-38` checks surrounding prose, not pixels or the external demo.

## Ranked survivor lanes

1. **Release integrity** — close H1, H2 and M4 together. Require zero consistency diagnostics, a reviewed file list, privacy receipts and exact digest equality. Reject a mismatched test artifact.
2. **Client evidence** — close H3 and H4 or remove those launch promises. Record candidate upgrade, client-specific speech and uninterrupted stale-to-recovery timing before any demo.
3. **Telemetry continuity** — close H6 and M1. Require a predeclared acceptable gap and event-miss budget, observed results and rollback evidence before changing sources.
4. **Household privacy** — close M2 locally. Keep H5 independently blocked until every privacy gate is demonstrated. Remote work need not delay a local-only release.
5. **Claim accuracy** — close M3 and L1 with a versioned 25-case ledger and self-labeled captures at boundary values.
6. **Operational continuity** — close M5 with versioned vendor receipts and an independent recovery rehearsal.

## Local receipts and limits

Linux x64, Node 24.22.3, locked dependencies installed with scripts disabled. Pre-report runs on the fetched base.

| Check | Result |
| --- | --- |
| npm test and npm run test:coverage | 190/190 each, zero skipped on the recorded runs. Coverage 98.13% lines, 96.16% branches, 95.68% functions. Synthetic log sample 15 lines. |
| npm run test:canary | 10/10 synthetic SQLite |
| npm run test:ui | 3/3 system Chromium 156.0.8078.79 |
| npm run check:docs | 386 internal links checked |
| npm run check:consistency | Failed, 14 baseline diagnostics |
| npm run pack:local and isolated install with scripts disabled | 70 entries. `node test/packed-install.mjs` passed 1/1 including registration and packaged logger worker. |

Local tarball SHA-256 `ea48ccaa0097f9dc437f8f781a57f40000aad864464899aec14b046e1381c9ce`. No registry equivalence claimed. Defensive review used repository evidence and existing disposable tests. No live device, external demo, Apple client, HA rerun, hosted CI, full Gitleaks scan, independent penetration test or public release verification. No household data collected.
