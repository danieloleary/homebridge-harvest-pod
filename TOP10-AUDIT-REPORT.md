# Does Harvest Pod look like a top-10 Homebridge plugin?

**Lane’s audit for Dan · 17 December 2026**

[main at f080cdb](https://github.com/danieloleary/homebridge-harvest-pod/tree/f080cdb432926553c4078b4b9fafe66ff80792ae) contains v1.3.0. Only two Pages files [changed since the tag](https://github.com/danieloleary/homebridge-harvest-pod/compare/v1.3.0...f080cdb). Paths below refer to that tree.

The strongest evidence is the disposable bridge test. It pairs, survives reinstall and faults old readings. The biggest gap is what happens next. Owners have to infer how those six accessories look and behave on their own clients.

This is a quality comparison, not a downloads ranking. I reviewed source, repository reports and public records. I did not run the plugin, install a package, contact a Pod or test a client. Public records can change. Effort estimates cover engineering time for one person. **S** means up to a day, **M** two to five days and **L** more than a week. External review and observation time are separate.

## Ranked gaps

### 1. Show what owners actually see after pairing

**M · Yes for 1.4, subject to separate client approval.** [Hue](https://github.com/ebaauw/homebridge-hue#readme) points users to device support and feature comparisons. [Ring](https://github.com/dgreif/ring/tree/main/packages/homebridge-ring) documents what appears in Home and where features have limits.

Our [README](README.md#what-you-get-in-apple-home) leads with a synthetic dashboard, gives concise child bridge steps and explains the Battery fallback. It omits the existing [mobile setup view](docs/images/first-run-settings-390.png) and gives Siri and Home Assistant instructions while [client checks remain open](docs/HOMEBRIDGE-VERIFICATION.md). A software HAP client cannot show whether Apple Home renders a standalone battery, how a tap looks or what Siri says.

Keep the [six stable mappings](packages/core/presentation.mjs) and [measured values](packages/homebridge/accessories.mjs). Thermal Battery uses Battery, Tank Temp and Hot Water Temp use Temperature Sensors, Water Flow uses Valve InUse, Heat Call uses Contact Sensor and Heat Pump uses Switch On with snap-back. The switch also adds StatusFault outside its usual optional set. Test that behavior before changing any identity or service.

Add a short, synthetic setup-to-Home walkthrough with no pairing material. Record client and version, all six tiles, fallback charge, tap behavior, stale fault, recovery and one Siri question. Mark Home Assistant separately until tested. If access is pending, publish the evidence limits alongside the steps.

### 2. Prevent healthy setups from looking offline

**S · Yes for 1.4.** [Camera.ui](https://github.com/seydx/homebridge-camera-ui#readme) brings configuration into its interface. Ring’s options table explains polling effects. Harvest already has a custom UI with two sources, Test Connection, setup progress and reading health. The gap is guidance at the point of choice.

The [schema](packages/homebridge/config.schema.json) and [Advanced field](packages/homebridge/homebridge-ui/public/index.html) accept 300–3600 seconds. [Polling](packages/homebridge/index.mjs#L66-L104) waits after each read. [Freshness](packages/core/model.mjs#L179) expires after 900 seconds. With a 30-minute interval, even a brand-new observation can leave HomeKit faulted for roughly half each cycle. At 15 minutes, source age and request time already matter.

Warn at 900 seconds and above, recommend the five-minute default and show when the current reading will expire. Test both sides of the boundary. Preserve existing settings and the honest fault.

### 3. Finish the Homebridge verification evidence

**M · Yes for 1.4 readiness. Submission is separate.** The [official requirements](https://github.com/homebridge/plugins/wiki/Verified-Plugins#current-requirements) are the benchmark. Older peers may have qualified under different rules. The [public list](https://raw.githubusercontent.com/homebridge/plugins/latest/verified-plugins.json) contained 763 entries and no Harvest name at review. No designation is established.

| Requirement | Evidence and remaining work |
| --- | --- |
| Dynamic platform and distinct functionality | [Registration and cached accessories](packages/homebridge/index.mjs) support the platform requirement. Compare verified alternatives by function, including thermal storage and local agents. A name search cannot settle overlap. |
| npm, GitHub, issues and release notes | [Repository metadata](https://api.github.com/repos/danieloleary/homebridge-harvest-pod) showed issues enabled. Public npm versions exist. [Ten releases](https://github.com/danieloleary/homebridge-harvest-pod/releases) had notes. See item 5 for the registry readback. |
| Install, supported Node lines, standard launch, idle until configured, settings GUI | [Checklist](docs/HOMEBRIDGE-VERIFICATION.md) records disposable launch, no unconfigured polling, Chromium UI and Node 22/24/26 checks. Invalid setup exits before starting the poller. Confirm the published build on supported versions. |
| No system-changing postinstall, tracking or writes outside Homebridge storage | No plugin postinstall in the staged manifest. Reviewed transport and [storage paths](packages/core/storage.mjs) fit local use. Audit transitive install behavior, outbound calls and all write locations on the actual package before attesting. |
| Catch and log errors | Strong transport tests. Item 6 identifies a remaining exception path. A universal pass is unverified. |

Reconcile the checklist with linked CI results and date each result. Keep hardware, client and MCP acceptance separate from Homebridge’s own requirements.

### 4. Put first-run behavior under continuous test

**M · Yes for 1.4.** [Ring CI](https://github.com/dgreif/ring/blob/main/.github/workflows/nodejs.yml) builds, tests and lints on Ubuntu across Node 22, 24 and 26. Our [workflow](.github/workflows/verify.yml) covers macOS 26 on 22.23.4, 24.22.2 and 26.13.0 plus a Linux ARM64 packed worker check on 24.22.2. It scans history, sample logs and the archive. [All four jobs passed on the tag commit](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50103876317). The [main run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50105758648) was queued at review.

[Coverage floors](package.json) are 97% lines and 94% branches. The [first-run report](FIRST-RUN-13-REPORT.md) records 104 tests, 97.40% lines and 95.17% branches for its candidate. These are historical figures. The default glob misses [browser tests](test/ui.mjs) and [canary tests](test/canary.mjs). Chromium passed separately and WebKit remained unverified.

Run the synthetic browser flow and synthetic SQLite canary in CI. Add one full Linux child bridge job alongside the ARM smoke check. Retain the coverage floors. Peer coverage percentages were not established.
### 5. Check the registry before announcing a version

**S · Yes for 1.4 release procedure.** [Nest](https://github.com/chrisjshull/homebridge-nest#readme) links directly to what changed in its featured release. [Ring](https://github.com/dgreif/ring/tree/main/.github/workflows) separates release work from testing. Owners should be able to follow the install instructions and get the features they just read about.

[Pages source](docs/index.md) says 1.3.0, the [GitHub release](https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v1.3.0) has notes, and the [README](README.md#install) sends owners to plugin search. At 16:51 UTC the [registry](https://registry.npmjs.org/homebridge-harvest-pod) and [latest endpoint](https://registry.npmjs.org/homebridge-harvest-pod/latest) returned 1.2.1 and the [1.3.0 endpoint](https://registry.npmjs.org/homebridge-harvest-pod/1.3.0) returned 404. By 16:52 UTC latest returned 1.3.0. The discrepancy cleared during review. Its cause and Homebridge search visibility are unknown.

Require the expected version, matching package integrity and a successful install from npm before marking a release current. Link the release from the README and give exact Node minimums. “22, 24, or 26” hides the patch floors in the [manifest](packages/homebridge/package.json).

**Keep the packaging.** The private workspace, MIT license, plugin keyword, repository and bug links, pinned direct dependencies and absence of plugin install scripts are strengths. [Staging](scripts/pack-local.mjs) assembles three runtime packages, rewrites the entry point and UI path, and selects owner docs. [Pack tests](test/pack.test.mjs) check local links. Those checks establish staging behavior. I read the [1.3.0 archive](https://registry.npmjs.org/homebridge-harvest-pod/-/homebridge-harvest-pod-1.3.0.tgz) in memory. Its SHA-512 matched registry integrity. The 49 files included the license, declared entry point and UI server. The schema pointed to the packaged UI directory. No install was attempted.

### 6. Keep the poller alive if a callback fails

**S · Yes for 1.4.** Ring documents debug logging. Homebridge requires plugins to catch and log their own errors. Harvest already has [structured log tests](test/logs.test.mjs) for startup, denial, drift, poll outcomes, stale faults and recovery. [Core refresh](packages/core/index.mjs) handles transport failures and [accessory updates](packages/homebridge/accessories.mjs) guard individual writes.

The outer [poll and expiry callbacks](packages/homebridge/index.mjs#L66-L104) have no final error handler. An unexpected rejection from refresh before the next timer is set could stop polling. This is a code path risk, not an observed crash. Inject a rejected refresh and a throwing expiry callback. Require one redacted error, an honest fault, one delayed retry and no restart after shutdown.

### 7. Repair the path from troubleshooting to support

**S · Yes for 1.4.** Ring directs owners to its wiki and existing issues before filing. Harvest has [bug](.github/ISSUE_TEMPLATE/bug_report.md) and [feature](.github/ISSUE_TEMPLATE/feature_request.md) templates, a [security policy](SECURITY.md) and a [contribution guide](CONTRIBUTING.md). The bug form asks for versions, transport and a short redacted excerpt. But the [issue chooser](.github/ISSUE_TEMPLATE/config.yml) sends owners to `#homebridge-onboarding`, which the README lacks.

Point it at [Setup](README.md#setup), link Issues and private security reporting from Troubleshooting, and check heading anchors in CI. Add a short example explaining what to do when a stale fault clears by itself.

### 8. Demonstrate steady maintenance over time

**S to start, ongoing · Start in 1.4.** Ring has dedicated [triage and release workflows](https://github.com/dgreif/ring/tree/main/.github/workflows). Our [changelog](CHANGELOG.md) matches ten GitHub releases across December 16–17. All 78 commits reachable from the audited main fall on December 15–17 by committer date. [Dependabot](.github/dependabot.yml) and the [weekly plan](MAINTENANCE.md) signal intent.

At review the [repository](https://api.github.com/repos/danieloleary/homebridge-harvest-pod) showed one star, [contributors](https://api.github.com/repos/danieloleary/homebridge-harvest-pod/contributors) returned one entry and the [all-state issues query](https://api.github.com/repos/danieloleary/homebridge-harvest-pod/issues?state=all) returned none. That short history cannot establish adoption, response time or sustained compatibility. Date changelog entries, record monthly compatibility results and measure first response once reports arrive. Defer any popularity claim.

## Harvest Pod rules

The [ground rules](CONTRIBUTING.md#ground-rules), [API census](docs/API-CENSUS.md) and [agent instructions](AGENTS.md) set a stricter product standard than a polished README alone.

| Rule | Finding and evidence | 1.4 decision |
| --- | --- | --- |
| Sip gently | **Scheduled reads align. Aggregate spacing is unproven.** [Scheduler](packages/homebridge/index.mjs) waits at least five minutes after completion and doubles on unavailable or dead results up to one hour. [Native](packages/core/native.mjs) reads four routes serially on a normal cycle. [Preview](packages/homebridge/homebridge-ui/reads.mjs) has its own in-memory five-minute clock. A preview and bridge poll can land together. [Schedule queries](packages/core/index.mjs) can add a cached extra read. | **M, yes.** Test both processes against one fake Pod, including restart and failure. Reuse fresh state or coordinate checks for the same Pod. Distinguish scheduled cycles from individual requests in the README. |
| Read only | **Aligned in reviewed paths.** [Native](packages/core/native.mjs) limits operations to listed GETs. [Logger](packages/core/logger-db.mjs) opens SQLite read-only with query-only mode. Valve and Switch writes restore measurements locally. | **Keep.** Preserve [polling](test/polling.test.mjs) and [child bridge](test/child-bridge.test.mjs) tests. No controls in 1.4. |
| Honest stale answers | **Aligned.** [Core](packages/core/index.mjs) ages observations by source time. Duplicate timestamps do not buy freshness. [Model](packages/core/model.mjs) goes stale strictly past 15 minutes and dead at one hour. HomeKit checks on read and by timer. [Failure tests](test/failure-honesty.test.mjs) cover loss and recovery. Missing values stay distinct from zero. | **Yes, item 2.** Explain long intervals without extending freshness. |
| No installer login | **Aligned in reviewed code.** The [snapshot route](docs/API-CENSUS.md) has “installer” in its name. [Native requests](packages/core/native.mjs) read telemetry directly, reject redirects and implement no login sequence. | **Keep.** Retain denial tests. Hardware behavior remains unverified. |

**Agent scope matters.** The [candidate grades](DATA-QUALITY-13-REPORT.md) distinguish fixture cases 1–4, 8 and 10, paired inputs for 5 and 7, unavailable 6, partial 9, roadmap 11–23 and gated 24–25. The [checklist](docs/HOMEBRIDGE-VERIFICATION.md) still leaves the full grade open. For 1.4, attach those grades to the exact release tests and link the limits from setup (S). Fifteen read-only tools do not establish all 25 outcomes.

## Verdict

**No.** The engineering looks credible. Owners still lack client evidence, the UI lets them choose a schedule that predictably faults, and the public verification record is incomplete.

The three highest-leverage fixes are to **show the paired experience and its limits**, **warn before a polling choice creates stale readings**, and **close the Homebridge verification checklist with release-specific evidence**.
