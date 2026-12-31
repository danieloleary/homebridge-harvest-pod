---
title: "Fullstack 21 report | Harv archive"
description: "Synthetic evidence for the shared thermal calculation, probe labels and charge estimates across the Harv site and plugin."
---

# Fullstack 21 report

**Verdict. Locally verified candidate for review.** The Pages source and the plugin now use one thermal reading calculation. Both transports and the local clients agree on capped stored heat and calculated charge, identify the tank top and pipe probes separately, and pause hot-water estimates when evidence disagrees. All 276 fixture checks, the coverage gates, seven Chromium UI checks, the ten synthetic logger canaries, the privacy fixtures, and a disposable package install passed.

The repository remains version **1.6.5**, with **21 read-only MCP tools**. The candidate starts from fetched `origin/main` at `f17feee1496aadf2dbdfc75f23a40e9c986f0d9c`. The authorized branch is `fullstack-21`. This report records local fixture proof and the GitHub audit of December 21, 2026. The release and live-install gates remain separate.

## Site findings

| Surface | Before | After |
| --- | --- | --- |
| Pages charge demo | Independent arithmetic, fixed temperatures labeled tank and hot water, and claims that 100% could carry additional usable gallons. | The demo imports the shared thermal decoder. The slider and three synthetic profiles create a single snapshot. The card shows capped SOC, the calculated percent, tank top when available, separate pipe probes and a visible disagreement notice. Baths, showers and coast estimates disappear during a dispute. |
| Public numeric examples | Full nominal charge used 218.96 gallons in some places, with a 260-gallon example still shown as 100% and 200 gallons above reserve. The logger screenshot combined 32% and 49 gallons under different capacity assumptions. | The reference cap is 218.9 equivalent gallons. With the 60-gallon reserve, full charge leaves 158.9 gallons, or 15 showers or five shared baths at the existing assumptions. The synthetic 79% sample shows 172.9 gallons, with 112.9 above reserve. |
| Landing page, README and owner guides | Earlier screenshots and a concept video used the former temperature and charge definitions. Siri and Home Assistant evidence sometimes read as current behavior. | The landing page uses canonical Harv artwork and a corrected synthetic Home illustration. The demo replaces the older video with a link to the canonical character. Earlier evidence retains its dates and limitations. Owner guidance, metadata, API catalog and agent indexes agree. |
| Units and character | Fahrenheit default and the original wheat artwork existed, but the overlapping fixlabels branch removed the sprout. | Fahrenheit remains the initial display, with unit toggles verified. The existing portrait, model sheet and install icons retain the wheat sprout. No fish appear in the active artwork, reviewed captures or the thumbnail audit of 55 existing PNG assets. |

The candidate source contains only invented demo data. Pages does zero service requests outside the preview origin. The synthetic scenario presets deliberately use different invented numbers from the mixed replay. The separate ChatGPT Sites link is labeled as an earlier synthetic example, and `docs/archive/SITE-SYNC-18-COPY.md` carries the corrected copy for Muse. The live hosted Pages and Sites surfaces require their separate publication review.

The repository has no `MASCOT.md` in the fetched tree or the inspected Harvest workspace. The [design source](../HARVEST-POD-DESIGN.md), [portrait](../images/harv/harv.png) and [canonical model sheet](../images/harv/harv-model-sheet.png) establish the original glass tank with blue water, rosy cheeks, orange heat core and wheat sprout. The current hero and glance use these assets. The older concept video remains historical evidence and is no longer embedded as the current example.

## Code root findings

### One reading and one capacity calculation

`packages/core/model.mjs` formerly assigned T1 to `TankTemp` and T10 to `HotWaterTemp`. Those probes occupy separate plumbing locations and can cool while the tank remains charged. The native decoder now reads the tank top from T4 when that channel is present and valid. The logger joins T4, T1, T10 and raw SOC at the exact status timestamp, with numeric JSON type checking. Both transports retain T1 and T10 as explicitly named pipe evidence. The current protocol evidence lacks a verified delivered-water measurement, so `HotWaterTemp` remains unavailable. The plumbing flow calculation keeps its existing T1, T2, T10 and 125 °F fallback rules. Those values never supply headline delivery temperature.

The pure thermal calculation lives in `docs/assets/thermal.mjs` because GitHub Pages serves the `docs` directory. `packages/core/model.mjs` imports that exact file. The local package allowlist includes it. The Pages module also imports it, including the reserve and whole-use arithmetic. The plugin's shared state passes the normalized values to HomeKit, REST, Siri, MCP, the local dashboard and the household glance. This removes the separate site formula and the former reported-percentage precedence in logger-db.

For valid configured capacity, apply the following rules.

- Nominal equivalent gallons are the physical tank volume times the SOC multiplier, floored to the conservative tenth of a gallon. The 119-gallon reference tank at multiplier 1.84 uses 218.9. Native configurations with other tank sizes retain their own nominal capacity. Logger-db uses the reference capacity as an explicit assumption.
- `equivalentGallons = min(valid SOC, nominal equivalent-gallon capacity)`. Values outside the supported range or above twice a known nominal capacity are unavailable. A valid above-nominal SOC gets a capacity-limit notice. The budget spends only the capped gallons above the configured or assumed reserve. Positive SOC with unknown capacity remains diagnostic evidence until there is a cap. Genuine zero remains a valid zero.
- `exactPercent = 100 × equivalentGallons / capacity`. Displayed `percent` rounds to one decimal. The dashboard, glance, site and spoken stored-heat amount use the same display precision. Decisions such as low charge and the existing comfortably-full threshold use the unrounded ratio. HomeKit's characteristic has an integer step, so its percent is rounded to a whole number.
- A percentage alone establishes neither usable gallons nor a calculated percentage. An invalid reported percentage gets a notice. If a valid SOC exceeds nominal capacity, the canonical capped pair is available with an explicit notice. A raw percentage beyond its display range never gets printed as a measurement.

### Agreement policy

| Condition at the same observation | Shared response |
| --- | --- |
| Logger status gallons and raw protocol SOC differ by more than 0.1 gallon | Withhold charge and gallons. Announce the disagreement. If within tolerance, use raw SOC. Independent flow and equipment readings remain readable. |
| Valid logger-reported percent differs from the calculated ratio by more than one percentage point | Show the calculated pair with the capacity-assumption warning. Pause reserve, use, plan, forecast and refill estimates. |
| At least 95% charge with either valid pipe reading below 100 °F or a valid tank top below 110 °F | Keep the measured charge and probe positions visible with a clear warning. Withhold use and refill readiness, including the existing comfortably-full shortcut. |
| A tank top and pipe probe differ by at least 30 °F | Explain that the readings differ. Pipes and tank top can legitimately be different, so the temperature spread alone does not invalidate charge. |
| Missing or stale evidence | Unknown temperatures remain unavailable. Source age controls the 15-minute stale fault and one-hour expiry. A duplicate timestamp never refreshes age. |

HomeKit cannot express the text notice on a Battery characteristic, so disputed charge faults both the standalone and secondary battery measurements. The verified tank-top temperature and independent equipment remain readable. The PWA keeps the notice visible above its capacity cards, invalidates legacy cached reading values while retaining the household key, and rejects out-of-range values. The dashboard also rejects malformed numeric readings instead of silently saturating them. The existing native archives and shared-cycle cache are validated and reinterpreted in memory with the new model. Old T1 and T10 values remain pipe evidence. No source SQLite or pairing state is migrated. Disputed samples cannot train the charging-rate or learned charge history. The Home Assistant sandbox consumes the same state and marks disputed battery readings unavailable.

### Parallel-branch overlap on the fetched base

`origin/fixlabels-21` (`f6cfc46`) and `origin/rootbuild-21` (`4d304dd2`) were both unmerged after fetch and re-fetch. Neither branch is a dependency of this candidate. The overlapping files include `packages/core/model.mjs`, `answers.mjs`, `refill.mjs`, state, MCP contracts, the Homebridge dashboard, the PWA, and the owner guides. Treat these as merge-review conflicts if either other lane lands.

- `fixlabels-21` does move the temperature withholding and near-full/cool-probe gate into shared state. It withholds both named temperatures even when the requested replay identifies a T4 tank top, leaves the 100% gauge clamp independent of over-nominal gallons, and leaves site arithmetic independent. Its report also stages a sprout-free hero and icons, contrary to the wheat-sprout instruction in this brief. The new root independently resolves the T4 replay and joint SOC cap while retaining the canonical artwork. Source `origin/fixlabels-21:FIXLABELS-21-REPORT.md`.
- `rootbuild-21` adds role-labeled probe maps and useful history/firmware handling. Its fallback still identifies legacy T1 supply as the headline tank temperature, and its policy retains above-nominal gallons and gives precedence to a valid logger percentage when the assumed denominator disagrees. It has no shared Pages calculation. The labeled-role approach merits separate cross-hardware review. Source `origin/rootbuild-21:ROOTBUILD-21-REPORT.md`.
- `gold-21` and `rootfix-20` contain reports relative to the common base. Their work remains separate.

## GitHub findings

### PR #2 merge recommendation after required verification

**Recommend merging the SDK patch after correcting the lockfile metadata and rerunning the failed required gate.** Keep the PR open for that verification. The exact reviewed PR changes `packages/mcp/package.json` and `package-lock.json` only. The SDK tarball moves from `1.32.2` to `1.32.3` with a new integrity hash. The package manifest pins `1.32.3`, while the lockfile workspace dependency entry says `^1.32.3`. Align that entry with the exact manifest pin for reproducibility. An isolated `git archive` of the PR head successfully ran `npm ci --ignore-scripts` and installed SDK `1.32.3`. The 35 selected MCP, MCP audit and synthetic remote-pilot tests passed on Node 26.13.0.

The official release notes describe rejecting compressed bodies in the SDK Express and OAuth parsers, changing persistent event-store stream identifiers, and shortening validation errors. Harv constructs its own HTTP server with `StreamableHTTPServerTransport` and JSON responses. Its local and pilot paths do not configure an event store, OAuth handlers or `createMcpExpressApp`. The behavior-change risk for this repository is therefore limited. SDK protocol and validation compatibility still deserve the required matrix run. Reviewed `gh pr diff 2` at head `fcee47aa3dac7825a7c3bbf496b8c724c5785ca3`. [SDK 1.32.3 upgrade notes](https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/1.32.3) · [Upstream comparison](https://github.com/modelcontextprotocol/typescript-sdk/compare/1.32.2...1.32.3)

PR #2 was open and mergeable with unstable checks on December 21. CodeQL and Dependency review succeeded. The Verify workflow's `macos-26, Node 22.23.4` matrix job was cancelled and `Harvest Pod required checks` failed because every required job must succeed. The other Verify jobs succeeded. This branch does not include or merge the dependency update. [Failed required check](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50885945075)

### Workflow triggers and recent runs

| Checked-in workflow | Fetched main | Candidate |
| --- | --- | --- |
| `.github/workflows/verify.yml` | Push filter `main`, but `pull_request` had no base branch filter. | Push `main` and pull requests into `main` only. |
| `.github/workflows/codeql.yml` | Push `main`, pull requests into `main`, and weekly scheduled run. | Push `main` and pull requests into `main` only. |
| `.github/workflows/dependency-review.yml` | Pull requests into `main` only. | Same required PR filter. |

A YAML-based regression test parses all three workflow files and asserts their exact event filters. GitHub-managed Pages build and Dependabot update events appeared in the hosted run list. They are distinct from the checked-in CI subscriptions. The candidate does not invoke or alter those services. The trigger changes take effect on the default branch only after separate integration approval. Until then, the existing main scheduled CodeQL and unfiltered Verify PR rules remain active. Older scratch branch tips may still contain their own old workflow definitions, so the filtered candidate is the starting point for future scratch branches after separate integration approval.

Recent accessible runs identify `Verify Harvest Pod` as the continuing failure source. The December 21 PR #2 required-check failure described above is the latest failure in the queried 70 runs. Earlier branch pushes such as `finish5-19`, `ha-native2-18`, `matter2-18` and `second-house-18` also generated failed Verify jobs under the earlier triggers. The December 20 main Verify run failed release consistency and browser checks, followed by a successful main Verify run. The scheduled CodeQL run on December 21 succeeded, but its schedule violated the event rule. PR #3's Verify, CodeQL and dependency review succeeded. Actual notification delivery is private mailbox state and was outside the GitHub run audit. [Older scratch failure](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50651248723) · [Earlier main failure](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50653484845) · [Later main success](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50690586053) · [Scheduled CodeQL run](https://github.com/danieloleary/homebridge-harvest-pod/actions/runs/50837063462)

### Branch inventory

The repository's branches API listed 107 remote branches before the candidate push. The fetched branch tips were checked with `git merge-base --is-ancestor <tip> origin/main`, protected status from GitHub and the open PR list. The 87 fully merged, unprotected branches below have no open PR and are content-safe deletion candidates. Their commits remain reachable from main. A branch-name consumer outside Git remains a separate consideration. The 17 unmerged tips require review before deletion. No branch was deleted. The new `fullstack-21` candidate is an additional active branch and must be retained.

| Retain or review | Tip date | Tip | Reason |
| --- | --- | --- | --- |
| `main` | 2026-12-20 | `f17feee1` | Default branch. Retain. |
| `dependabot/npm_and_yarn/development-minor-patch-af58ade754` | 2026-12-21 | `21a5a6a9` | Open Dependabot PR. Retain. |
| `dependabot/npm_and_yarn/runtime-minor-patch-cd4f69a56f` | 2026-12-21 | `fcee47aa` | Open Dependabot PR. Retain. |
| `ci/prove-quiet-push` | 2026-12-20 | `930606e9` | Tip not reachable from main. Review. |
| `ci/trim-workflow-triggers` | 2026-12-20 | `9a3817f9` | Tip not reachable from main. Review. |
| `finish5-19` | 2026-12-20 | `39fa667b` | Tip not reachable from main. Review. |
| `fixlabels-21` | 2026-12-21 | `f6cfc46f` | Tip not reachable from main. Review. |
| `forecast-voice-17` | 2026-12-19 | `b9209f27` | Tip not reachable from main. Review. |
| `github-max-12` | 2026-12-17 | `ddf4e085` | Tip not reachable from main. Review. |
| `gold-21` | 2026-12-21 | `854f36af` | Tip not reachable from main. Review. |
| `ha-native2-18` | 2026-12-19 | `862dce37` | Tip not reachable from main. Review. |
| `ha-top10-14` | 2026-12-17 | `d98c42df` | Tip not reachable from main. Review. |
| `matter2-18` | 2026-12-19 | `4ccd5286` | Tip not reachable from main. Review. |
| `muse-connector-18` | 2026-12-19 | `d4fa99cb` | Tip not reachable from main. Review. |
| `redteam-15` | 2026-12-18 | `fbe1f12e` | Tip not reachable from main. Review. |
| `rootbuild-21` | 2026-12-21 | `4d304dd2` | Tip not reachable from main. Review. |
| `rootfix-20` | 2026-12-21 | `84daa3e8` | Tip not reachable from main. Review. |
| `second-house-18` | 2026-12-19 | `e23d2f24` | Tip not reachable from main. Review. |
| `top10-audit-14` | 2026-12-17 | `3b546a34` | Tip not reachable from main. Review. |
| `v1.1-ship` | 2026-12-17 | `a11cb0c2` | Tip not reachable from main. Review. |

The following are the 87 stale merged remote tips eligible for cleanup after a separately authorized review. Each row names the exact branch and the main-reachable commit.

| Merged remote branch | Tip date | Tip |
| --- | --- | --- |
| `adversarial-17` | 2026-12-19 | `8eb3169f` |
| `agent-connect-13` | 2026-12-17 | `eba37d9c` |
| `backlog-audit-17` | 2026-12-18 | `7bbfbd1c` |
| `claim-accuracy-15` | 2026-12-18 | `b6996eac` |
| `clubhouse-15` | 2026-12-18 | `42479700` |
| `comfort-ledger-18` | 2026-12-19 | `7a30d259` |
| `comments-12` | 2026-12-17 | `1fea8866` |
| `config-ux-18` | 2026-12-19 | `9dc9a93c` |
| `consistency-15` | 2026-12-18 | `d27af5d7` |
| `coverage-12` | 2026-12-17 | `40244c2f` |
| `coverage-16` | 2026-12-18 | `780f5614` |
| `credentials-13` | 2026-12-17 | `f7ec83cb` |
| `data-quality-13` | 2026-12-17 | `5080c658` |
| `design-tokens-12` | 2026-12-17 | `f3545729` |
| `docs-currency-12` | 2026-12-17 | `e4f9684a` |
| `docs-misses-17` | 2026-12-18 | `69457b33` |
| `docs-review-16` | 2026-12-18 | `a6fa9f00` |
| `failure-honesty-12` | 2026-12-17 | `f0d108a3` |
| `fc-toggle-17` | 2026-12-19 | `26300bae` |
| `first-run-13` | 2026-12-17 | `6291b9ea` |
| `firstrun-ci-14` | 2026-12-17 | `bb1ec0b9` |
| `fix-17` | 2026-12-18 | `294593ef` |
| `fix-18` | 2026-12-19 | `598b1988` |
| `forecast-fix` | 2026-12-17 | `c11d5921` |
| `github-16` | 2026-12-18 | `69915732` |
| `ha-native-17` | 2026-12-19 | `8a783499` |
| `ha-proof-14` | 2026-12-17 | `beda8b49` |
| `harden-15` | 2026-12-18 | `c523a7b6` |
| `harv-voice-11` | 2026-12-17 | `5edc8176` |
| `home-assistant-13` | 2026-12-17 | `54c457f0` |
| `icon-18` | 2026-12-19 | `6615c69a` |
| `icon-ui-101` | 2026-12-16 | `f96cfb54` |
| `levelup-101` | 2026-12-15 | `672e7343` |
| `mcp-16` | 2026-12-18 | `a9a9cfb0` |
| `merge17` | 2026-12-18 | `87f5e0f3` |
| `merge20` | 2026-12-19 | `40dc4919` |
| `native-history-14` | 2026-12-17 | `ca624844` |
| `natural-15` | 2026-12-18 | `b804147d` |
| `nux-16` | 2026-12-18 | `a4733de5` |
| `paired-walkthrough-14` | 2026-12-17 | `dc00cc70` |
| `pct-clamp-17` | 2026-12-18 | `6db5cabc` |
| `personality-15` | 2026-12-18 | `fa3ccc64` |
| `pi-logger-13` | 2026-12-17 | `962b4583` |
| `pierre-101` | 2026-12-16 | `b1b8f801` |
| `plugin-ux-16` | 2026-12-18 | `aac1d149` |
| `pod-spacing-14` | 2026-12-17 | `3dd66264` |
| `polish-16` | 2026-12-18 | `a710266c` |
| `poller-cutover-15` | 2026-12-18 | `7019b1f7` |
| `poller-survival-14` | 2026-12-17 | `98352b6a` |
| `polling-trap-14` | 2026-12-17 | `f1e6bd65` |
| `privacy-16` | 2026-12-18 | `34f495fd` |
| `privacy-proof-12` | 2026-12-17 | `e7967ca7` |
| `prune-package-12` | 2026-12-17 | `31ac0347` |
| `pwa-15` | 2026-12-18 | `264f4fcb` |
| `question-census-14` | 2026-12-17 | `cc1c755e` |
| `rank-16` | 2026-12-18 | `96b4104a` |
| `refill-capacity-12` | 2026-12-17 | `f2197d5c` |
| `refill-time-11` | 2026-12-17 | `ec02e28b` |
| `release-gate-14` | 2026-12-17 | `db004aff` |
| `release-integrity-15` | 2026-12-18 | `179c23bb` |
| `remote-build-15` | 2026-12-17 | `10e477ec` |
| `remote-pilot-15` | 2026-12-18 | `f8c46539` |
| `reserve-model-13` | 2026-12-17 | `c3f17e27` |
| `safety-bounds-13` | 2026-12-17 | `3b2bf193` |
| `schedule-learned-18` | 2026-12-19 | `201a5ceb` |
| `security-12` | 2026-12-17 | `b977f96b` |
| `seo-16` | 2026-12-18 | `b6b40897` |
| `seo-aeo-17` | 2026-12-18 | `df674493` |
| `sim-suite-17` | 2026-12-18 | `aa154f1c` |
| `siri-diagnosis-14` | 2026-12-17 | `cd2d4644` |
| `siri-native-12` | 2026-12-17 | `ab169493` |
| `siri-pass-15` | 2026-12-18 | `366bed9a` |
| `site-sync-18` | 2026-12-19 | `3bf2d21f` |
| `spell-organize-17` | 2026-12-18 | `99045cc1` |
| `support-ready-12` | 2026-12-17 | `2f421c5d` |
| `sweep-16` | 2026-12-18 | `e6fe3543` |
| `telemetry-15` | 2026-12-18 | `0f93d64c` |
| `troubleshooting-path-14` | 2026-12-17 | `491e4848` |
| `upgrade-path-12` | 2026-12-17 | `c46a9d74` |
| `v1.0.1-candidate` | 2026-12-16 | `11bddc93` |
| `v1.1-candidate` | 2026-12-16 | `87f22f8a` |
| `v1.3.0-candidate` | 2026-12-17 | `e335cd1e` |
| `v1.4.0-candidate` | 2026-12-17 | `d7927491` |
| `verification-closeout-14` | 2026-12-17 | `07aee1f4` |
| `verify-16` | 2026-12-18 | `6b10bdc9` |
| `verify-fix-18` | 2026-12-19 | `ce9f3a7f` |
| `voice-111` | 2026-12-17 | `19a99249` |

Local refs also exist. Retain `main` and `fullstack-21`. Local `finish5-19` and `icon-ui-101` contain unique tips and need review. Local `fix-codeql`, `fix-verify`, `gate-forecast`, `gate-voice111`, `merge17`, `merge18`, `merge19`, `merge20`, `merge21`, `merge22`, `siri-native-12` and `v1.1-ship` are reachable from main. Separate `levelup` remote-tracking refs are `levelup/codex/levelup`, `levelup/main` and the symbolic `levelup/HEAD`. They belong to the local staging remote and are excluded from the origin cleanup recommendation.

## Files changed

Each path below is in the branch candidate. Archived release reports and the supplied local brief remain historical or private context. The local brief remains private. The replays use invented fixtures and the numeric shapes required by the brief.


### Site and public copy

| Path | Before | After |
| --- | --- | --- |
| `README.md` | Earlier screenshot, over-capacity rule and misnamed probes. | Canonical artwork, bounded SOC rule, probe availability and current copy. |
| `docs/archive/SITE-SYNC-18-COPY.md` | 1.6.3 / 20 tools and earlier overfill and fixed-temperature copy. | 1.6.5 / 21 tools, capped calculation, corrected synthetic snapshots and Muse handoff. |
| `docs/ACCESSORY-PRESENTATION.md` | Pipe temperature and independent gauge guidance. | T4, separate pipes, delivery fault and disagreement policy. |
| `docs/API-CENSUS.md` | Logger percentage precedence and original pipe labels. | Exact timestamp SOC priority, reference cap, role evidence, thresholds and limits. |
| `docs/CONNECT-YOUR-AGENT.md` | Over-nominal worked budget. | Same capped REST/MCP/glance budget and disagreement notice. |
| `docs/HARVEST-POD-DESIGN.md` | Existing owner language and canonical artwork. | Source guidance for one observation, separate pipe labels and a visible notice with canonical wheat. |
| `docs/HARVEST-POD-MCP-CATALOG.md` | Earlier mixed-temperature and uncapped gallon descriptions. | Typed T4 and pipe evidence, one percentage definition and paused estimates. |
| `docs/HARVEST-POD-MCP-TEST-CASES.md` | Earlier mixed hot-water proof claim. | Explains the earlier pipe label and current delivery-probe limit. |
| `docs/HOME-ASSISTANT.md` | 1.6.3 scaffold wording and earlier 1.4.1 values. | 1.6.5 scaffold scope and explicit historical temperature mapping caveat. |
| `docs/PAIRED-WALKTHROUGH.md` | Synthetic mixed outlet labeled as delivery temperature. | T4 top, delivery fault, current Siri limits and coherent illustration. |
| `docs/SAFETY-AND-FAILURE-MODES.md` | Pipe measurement treated as mixed outlet. | Top and verified delivery evidence, unchanged safety thresholds. |
| `docs/SIRI-FAMILY-TEST.md` | Prior successful phrases and outlet label. | Earlier evidence labeled and availability expectations updated. |
| `docs/app-design.md` | Five accessory tiles without probe provenance. | Source guidance on T4, delivery evidence and visible warning. |
| `docs/archive/BUILDER-PROMPTS.md` | Historical prompt could read as current design. | Archive points to current catalog. |
| `docs/assets/demo.js` | Independent percentage, volume and fixed temperatures. | Imports the shared decoder and uses coherent synthetic snapshot profiles. |
| `docs/assets/site.css` | Slider styling only. | Token-based snapshot selector and visible disagreement notice. |
| `docs/demo.md` | Separate arithmetic, mixed-temperature labels, outdated video and conflicting examples. | Single synthetic card, scenario control and truthful current copy. |
| `docs/images/paired-room.svg` | Earlier pipe-derived readings and old gallon display. | Synthetic T4 top, delivery fault and a coherent 25% illustration. |
| `docs/index.md` | Former screenshot and PWA examples with old mapping. | Canonical wheat-sprout hero, corrected illustration and current guide. |
| `docs/llms.txt` | Over-nominal and former Siri temperature claims. | Capped rule and probe availability, matched with root copy. |
| `docs/meet-harv.md` | Expressions implied ready water. | Illustrative character levels and explicit measurement/estimate limits. |
| `docs/openapi.yaml` | No T4 field and T10 labeled as mixed hot water. | T4 replay channel and T10 pipe measurement provenance. |
| `docs/reports/index.md` | Lane 21 report absent. | Lists this candidate report using the existing reports convention. |
| `llms.txt` | Former overfill and Siri copy. | Exact same current agent index as Pages. |
| `scripts/site-screenshots.mjs` | Checked old slider assumptions and concept video. | Loads the shared ES module and exercises both disputed profiles, units, console, layout and requests. |
| `test/demo.test.mjs` | VM test for the earlier independent slider. | Tests the actual imported decoder, all integer slider positions, both disputes and invalid input. |
| `docs/images/fullstack-21/demo-desktop.png` | No lane 21 capture. | New synthetic Pages browser evidence for demo desktop. |
| `docs/images/fullstack-21/demo-phone.png` | No lane 21 capture. | New synthetic Pages browser evidence for demo phone. |
| `docs/images/fullstack-21/home-desktop.png` | No lane 21 capture. | New synthetic Pages browser evidence for home desktop. |
| `docs/images/fullstack-21/home-phone.png` | No lane 21 capture. | New synthetic Pages browser evidence for home phone. |
| `docs/images/fullstack-21/reading-desktop.png` | No lane 21 capture. | New synthetic Pages browser evidence for reading desktop. |
| `docs/images/fullstack-21/reading-phone.png` | No lane 21 capture. | New synthetic Pages browser evidence for reading phone. |

### Shared code and fixture proof

| Path | Before | After |
| --- | --- | --- |
| `docs/assets/thermal.mjs` | Site and plugin calculated charge and usable gallons separately. | One browser-safe thermal decoder and reserve/use calculation included in the package. |
| `custom_components/harvest_pod/__init__.py` | Accepted old synthetic cache shape. | Requires corrected thermal evidence shape before reading the cache. |
| `custom_components/harvest_pod/entity.py` | Battery exposed any bounded percent without dispute status. | Disputed battery unavailable and shared notice exposed as an attribute. |
| `packages/core/answers.mjs` | Independent full-use calculation and no shared dispute stop. | Uses shared whole-use math, probe fields and paused estimates. |
| `packages/core/comfort.mjs` | All normalized gallon observations trained schedule intervals. | Excluded disputed samples from charge-derived intervals. |
| `packages/core/forecast.mjs` | Could make a reserve or learned-charge judgment from disputed readings. | Withholds such forecasts and skips disputed charge history. |
| `packages/core/index.mjs` | Cached meta retained other fields on withdrawn coverage. | Withdraws old thermal notice and pause flag with unavailable state. |
| `packages/core/logger-db.mjs` | Joined T1 and T10 only. | Joins T4 at the exact observation timestamp with numeric JSON type checking. |
| `packages/core/model.mjs` | T1 and T10 headline probes, rounded/reported percent divergence, uncapped SOC. | Shared thermal decoder for both transports, T4, pipe evidence, capped SOC and notice. |
| `packages/core/native-history.mjs` | Strictly rebuilt the former observation shape. | Validates old and new records, reinterprets legacy pipe measurements, preserves the archive. |
| `packages/core/pod-spacing.mjs` | Reused saved samples as-is. | Revalidates saved samples through the same Native model before reuse. |
| `packages/core/refill.mjs` | Comfortably-full shortcut and rate history ignored thermal disagreement. | Dispute gate before full shortcut, canonical charge and filtered history. |
| `packages/core/speech.mjs` | Whole-gallon spoken amount could exceed the visible cap by rounding. | Optional one-decimal stored-heat speech precision. |
| `packages/core/state.mjs` | Alternate state entry retained notice on uncovered data. | Mirrors the uncovered-state metadata behavior. |
| `packages/fake-pod/fixtures/open-properties.json` | 83-gallon base versus the logger default 119-gallon reference. | Reference 119-gallon synthetic setup so the default cross-transport comparison uses one denominator. |
| `packages/fake-pod/fixtures/open-snapshot.json` | Pipe values alone. | Explicit synthetic T4 tank-top sample. |
| `packages/fake-pod/test/smoke.test.mjs` | Old rounded gauge and overfill expectations. | Reference capacity, computed percent and capped status proof. |
| `packages/homebridge/accessories.mjs` | Battery values stayed readable on a disputed sample. | Both HAP Battery services fault disputed charge, with identity and valid probe values preserved. |
| `packages/homebridge/homebridge-ui/public/dashboard.js` | Silently clamped malformed percent, rounded gallons and omitted probe distinction. | Rejects invalid values, shows shared charge and gallons, pipe readings, notice and comfortably-full wording. |
| `packages/homebridge/homebridge-ui/public/index.html` | No separate pipe evidence near the gauge. | Provides the pipe-probe readout. |
| `packages/homebridge/homebridge-ui/public/pwa/glance.css` | No inline disagreement state. | Uses existing tokens for visible notice and hides empty probe text. |
| `packages/homebridge/homebridge-ui/public/pwa/glance.html` | Two unlabeled measurement positions. | Separate pipe measurements and a notice above the estimates. |
| `packages/homebridge/homebridge-ui/public/pwa/glance.js` | Clamped invalid percent, retained old cached paired values and no dispute notice. | Renders one validated projection, drops incompatible cached readings, preserves key and displays warning. |
| `packages/homebridge/homebridge-ui/public/pwa/sw.js` | v5 cached UI shell. | v6 refreshes the corrected shell without caching authenticated responses. |
| `packages/homebridge/pwa.mjs` | Projected only headline temperatures and charge. | Projects shared probe evidence, nominal capacity and warning with the same source timestamp. |
| `packages/mcp/catalog.mjs` | Earlier headline probe descriptions. | Corrected catalog tool descriptions, same utterances. |
| `packages/mcp/contracts.mjs` | No separate pipe evidence or notice in schema. | Typed probe fields and optional thermal notice/pause metadata. |
| `packages/mcp/family.mjs` | Budget plan could describe a missing reading generically and round displayed need to whole gallons. | Shares explicit dispute reason and precise gallon speech. |
| `packages/mcp/tools.mjs` | Hot water and health text used former probe descriptions. | Delivery availability, probe evidence and shared warning in tool description and response. |
| `scripts/ha-proof/observe.py` | Expected an earlier T10-as-delivery temperature. | Expects the unavailable delivery reading in subsequent disposable runs. |
| `scripts/pack-inventory.json` | Shared browser decoder and portrait absent from packaged allowlist. | Includes the precise runtime dependency and canonical README portrait. |
| `test/adversarial-17.test.mjs` | Expected overfill and coercible/clamped percent or pipe-as-delivery behavior. | Sweeps bounded SOC, probe/type faults, valid zero, and paused conflict budgets. |
| `test/ask.test.mjs` | Expected old percent, T10 delivery and refill deficit. | Asserts canonical percent, unavailable delivery and revised deficit through stale transitions. |
| `test/brain.test.mjs` | Expected rounded temperature and charge outputs. | Asserts T4, decimal percentage, missing delivery and reference cap. |
| `test/canary.mjs` | Synthetic percentage and SOC disagreed, and protocol temperature expected a delivery label. | Coherent default fixture, verifies pipe evidence, source clock, usable gallons and exact full threshold. |
| `test/census.test.mjs` | Rounded planned gallon sentence to an integer. | Asserts one-decimal spoken estimate. |
| `test/child-bridge.test.mjs` | Expected both HAP temperature sensors to be available. | Checks delivery fault by characteristic identity and keeps QR/pair/restart/reinstall assertions. |
| `test/core.test.mjs` | Compared legacy rounded display and preferred logged SOC. | Checks new common cap, protocol SOC precedence, distinct top and pipe readings. |
| `test/failure-honesty.test.mjs` | Expected two fresh named temperature services and integer-only charge. | Retains failure/stale/recovery coverage with T4 and delivery fault, decimal charge and correct safety evidence. |
| `test/failures.test.mjs` | Clock-drift test intentionally omitted properties. | Supplies nominal capacity so the clock-drift test still proves isolation of valid capped SOC. |
| `test/fixtures/brain.mjs` | Shared 50% fixture could disagree when tests changed gallons. | Derives reported charge from actual fixture SOC and explicitly supplies T4. |
| `test/fixtures/simulator.mjs` | 218.96 nominal cap and unbounded default reported percent. | Reference 218.9, explicit T4 and coherent normal report; individual tests still inject invalid values. |
| `test/fullstack-21.test.mjs` | No explicit shared-decoder three-case replay or workflow guard. | Native/logger/site parity, exact mixed case, cold/hot reconstructions, cap and disagreement edges, old archives, HomeKit faults and workflow filters. |
| `test/mcp.test.mjs` | Older temperature, percentage, gallon and refill expected values. | Verifies shared values, consistent speech, missing delivery and explicit threshold behavior. |
| `test/pack.test.mjs` | Expected only image assets in staged docs. | Asserts the expanded exact allowlist including the shared runtime module. |
| `test/percent.test.mjs` | Asserted independent over-nominal budgets and clamped logger-only percentages. | Asserts identical capped gallons/charge and no invented percentage without SOC. |
| `test/pwa-ui.mjs` | Old 68% fixture, cached clamp and old temperature labels. | Asserts fresh/offline shared percent, invalid cache withdrawal, named tank top and missing delivery. |
| `test/pwa.test.mjs` | Earlier narrow projection without role fields. | Checks corrected narrow projection and nominal capacity. |
| `test/reserve.test.mjs` | Override-only charge sometimes disagreed with fixture SOC. | Uses coherent fixture evidence while preserving independent reserve assertions. |
| `test/simulator.test.mjs` | 113% regression kept extra gallons in estimates and exposed T10 as delivery. | Checks capped pair across real local MCP and REST, paused mismatch, temperature limits and coherent counts. |
| `test/support.mjs` | Default charge could disagree with default SOC and snapshots omitted T4. | Constructs coherent synthetic defaults, preserves explicit disagreeing pairs and writes T4 plus separate pipes. |
| `test/ui.mjs` | Validated old label and silent clamps. | Checks actual browser readings, unavailable delivery, visible mixed warning, malformed values, accurate vessel fill and responsive captures. |
| `tests/ha/proof.py` | Expected old gauge and every sensor available. | Requires canonical displayed percent and missing delivery. The runtime awaits a disposable HA environment. |
| `docs/images/fullstack-21/dashboard-desktop.png` | No lane 21 client capture. | New synthetic dashboard desktop browser proof. |
| `docs/images/fullstack-21/dashboard-phone.png` | No lane 21 client capture. | New synthetic dashboard phone browser proof. |
| `docs/images/fullstack-21/glance-desktop.png` | No lane 21 client capture. | New synthetic glance desktop browser proof. |
| `docs/images/fullstack-21/glance-phone.png` | No lane 21 client capture. | New synthetic glance phone browser proof. |

### GitHub and report

| Path | Before | After |
| --- | --- | --- |
| `.github/workflows/codeql.yml` | Weekly scheduled CodeQL in addition to main and PR triggers. | Removes schedule, keeps main push and PR-to-main. |
| `.github/workflows/verify.yml` | Unrestricted pull request base. | Limits pull requests to main. |
| `docs/archive/FULLSTACK-21-REPORT.md` | No lane 21 report. | Verdict, audit, file ledger, fixtures, browser evidence and open gaps. |

## Test evidence

### Required snapshot replays

The supplied mixed-case charge and temperatures are replay values. The brief did not supply the exact December 20 raw record or a genuinely hot raw record. Those two are synthetic reconstructions. The timestamps come from the existing January 1 fixture clock. No installed Pod or household database was accessed. The mixed SOC is constructed as 210.8 equivalent gallons so it rounds to the specified 96.3% on the reference capacity.

| Replay | Calculated percent | Capped SOC (equivalent gal) | T1 pipe °F | T10 pipe °F | T4 tank top °F | Hot-water temperature | Reserve/use/refill result |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| December 20 both-cool shape (synthetic reconstruction) | 100% | 218.9 | 85 | 83 | Unavailable | Unavailable | Disagreement. Estimates withheld. |
| December 21 mixed shape (specified values, synthetic record) | 96.3% | 210.8 | 104.4 | 83.9 | 146.7 | Unavailable | Disagreement. Estimates withheld. |
| Genuinely hot (synthetic reconstruction) | 100% | 218.9 | 145 | 119 | 147 | Unavailable | 158.9 above 60 reserve. 15 showers or five shared baths. Comfortably full, zero refill minutes. |

`test/fullstack-21.test.mjs` feeds the same thermal decoder imported by Pages, the Native decoder and a disposable logger database. It independently checks both normalized transports, common state, MCP replies, Siri REST projection, household projection and budget arithmetic for each case. It checks warnings across the current-reading tools and that stale data withholds estimates. The HAP replay verifies both Battery characteristics fault with disagreement, Tank Temp reports 63.7 °C for the 146.7 °F top at HomeKit precision, and Hot Water Temp faults. It also validates historical Native record decoding, variable capacity, 0.1-gallon and one-point agreement boundaries, cap and invalid values, the cooling thresholds, and the workflow YAML event filters. The Pages module calls the same exported functions and the rendered browser demo tests its separate invented snapshot presets.

### Verification receipts

All commands below used fixture data in the local repository or a disposable directory on macOS arm64, Node 26.13.0. The source baseline suite passed 268 tests before edits. Intermediate regression failures exposed the earlier numerical expectations and probe assumptions. The final tests update those expectations while maintaining independent edge, identity and timestamp assertions.

| Check | Result |
| --- | --- |
| `npm run test:coverage` | 276 of 276 passed. 99.28% lines, 97.34% branches, 97.29% functions. Existing 99% line and 97% branch gates passed. Includes all 25 owner questions and 11 additions with output schema checks. |
| `npm run test:ui` | 7 of 7 passed in local Chromium 149.0.7827.55. Includes phone and desktop companion, settings and glance, offline/expiry, out-of-range data, and mixed-source warning and visible vessel fill. |
| `node scripts/site-screenshots.mjs docs/images/fullstack-21` | Passed on phone 390 × 844 and desktop 1440 × 900. Actual Markdown, Liquid layout, site stylesheet, assets and ES modules were served locally using the repository's LiquidJS preview fallback. Checked FAQ metadata, 0/79/100%, mixed and cool presets, Fahrenheit/Celsius persistence, counts, no console errors, no off-origin requests and no horizontal overflow. |
| `npm run test:canary` with no external DB configured | 10 of 10 passed. Source SQLite bytes unchanged. |
| `node --test test/privacy.mjs` | 2 of 2 passed with fixture traffic on loopback. Five credential-free GETs were observed on the fake configured Pod. |
| `npm run check:consistency` and `npm run check:docs` | Passed version and tool catalog consistency with zero diagnostics, and 833 candidate documentation links, including the report index. |
| `node scripts/pack-local.mjs` and `node test/packed-install.mjs <disposable-prefix>` | 1 of 1 installed package proof passed. Package inventory exact. SHA-256 `e6a87a85b495a8e11dfd0e4da642d969c5198a7dd16f8017ac40f1b60c4b680b`. |
| Gitleaks 8.30.1 | Binary digest verified against the checked-in workflow. Redacted extracted package (431,326 bytes scanned) and fixture sample log (3,889 bytes scanned) reported zero leaks. A redacted staged-diff scan of the 92 candidate paths also reported zero leaks. The PNG captures have no text metadata chunks. |
| Python source syntax | Passed for the changed Home Assistant modules and proof scripts. Home Assistant runtime is unavailable in this environment. |

The browser run uses the repository's Playwright harness. Its pinned Chromium executable was absent locally, so the run used the documented `HARVEST_CHROMIUM` override and an already-installed Chromium 149. The site screenshots use the actual local preview layout and do not represent a published GitHub Pages build. The disposable Homebridge child bridge suite verifies QR pairing, cached accessory identity, restart and reinstall, stale faults and recovery. Apple Home app, Siri speech, and Home Assistant client behavior still need the separately authorized client gate.

## Screenshot locations

The screenshots show independent synthetic public-demo values of 96%, 210.1 displayed equivalent gallons, 148 °F tank top, T1 106 °F and T10 84 °F. Both pipe readings remain separately labeled and the counts/refill are withheld. These are fixture captures of the candidate, including the actual local dashboard and household glance. The active hero retains the original Harv wheat sprout. All captures were checked for visible private data. The local dashboard capture stops at the reading card to exclude setup details.

| Surface | Phone | Desktop |
| --- | --- | --- |
| Pages landing | [390 × 844 viewport](../images/fullstack-21/home-phone.png) | [1440 × 900 viewport](../images/fullstack-21/home-desktop.png) |
| Pages mixed demo (full page) | [Phone](../images/fullstack-21/demo-phone.png) | [Desktop](../images/fullstack-21/demo-desktop.png) |
| Pages mixed reading card | [Phone](../images/fullstack-21/reading-phone.png) | [Desktop](../images/fullstack-21/reading-desktop.png) |
| Local dashboard reading card | [Phone](../images/fullstack-21/dashboard-phone.png) | [Desktop](../images/fullstack-21/dashboard-desktop.png) |
| Household Harv glance | [Phone](../images/fullstack-21/glance-phone.png) | [Desktop](../images/fullstack-21/glance-desktop.png) |

## Open gaps and handoff

- Confirm the T4 tank-top role on other Harvest hardware and firmware variants before broad live compatibility claims. The supplied mixed replay establishes this lane's mapping. Delivered temperature stays unavailable until its own verified probe exists. The warning thresholds are conservative owner-facing evidence rules and require live validation on more systems.
- Logger-db assumes the reference 218.9-gallon capacity. An installation with a different nominal size can produce a charge disagreement. Existing source rows and identities are preserved, and the response pauses estimates on that evidence. A verified installation-specific denominator is the follow-up for other logger configurations.
- The exact raw December 20 and genuinely hot records were not supplied. The replays establish the requested scenario behavior using synthetic reconstructions. The active public demo uses invented inputs only.
- Preserve existing child bridge credentials, pairing, configuration and telemetry storage. Pending separate Muse gates, this candidate is staged for review. Rollback uses the prior package and paired storage from the fetched main baseline. Existing Native history and cache inputs are validated and interpreted on read. An older package may reject the new normalized history fields, so pair package rollback with the corresponding storage backup in a separately approved trial.
- Published npm, GitHub Pages, hosted ChatGPT Sites, installed Homebridge, Apple Home, spoken Siri and actual Home Assistant client reads remain outside the authorized branch task. The report index link points to its future main location under the existing convention. No main merge, release, PR merge, branch deletion, live install, or service change is part of this candidate. The authorized GitHub action is the push of `fullstack-21` only.
- The workspace mirror requested by the brief is `~/workspace/harvest-link/FULLSTACK-21-REPORT.md`. The branch report provides the review evidence. A byte-identical local mirror is delivered at the requested path.
