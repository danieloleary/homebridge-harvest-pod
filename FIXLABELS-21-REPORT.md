# FIXLABELS-21 — Goldfish audit corrections

**Staged for Muse gate review** · 2026-12-21 UTC · `fixlabels-21` from fetched `main` `f17feee` · Homebridge v1.6.5 · 21 read-only MCP tools.

## Corrected evidence and behavior

- Both transports retain their raw T1/T10 Fahrenheit measurements and the existing persisted history format. The owner state exposes them explicitly as `unverifiedProbes.T1` and `T10`. Named `TankTemp` and `HotWaterTemp` values are null, with null Fahrenheit/Celsius fields and temperature safety comparisons in MCP, REST and Siri. The two existing HomeKit temperature services fault, retaining their names, service types, accessory UUIDs and secondary battery. Water flow, charge and equipment state remain independently readable.
- The audit establishes a hot top reading for the mixed case, but the fetched checkout has no proven protocol identifier or logger column for that sensor. The app and plugin therefore mark both temperatures unavailable pending position verification. General storage and scald guidance and the 140 °F / 120 °F limits remain intact. The demo uses clearly illustrative synthetic temperatures. The local glance has no current temperature-unit control while readings are unavailable; the plugin metric switch still converts gallons, flow and guidance.
- At **95% or more reported or calculated charge**, **either** valid raw T1 or T10 reading **below 100 °F** flags `temperature_disagreement`. The threshold is a conservative choice for this lane because the checkout had no charge-versus-probe gate. The flag is fresh-source-only and distinguishes unknown evidence from an observed disagreement. The original charge, exact percentage, equivalent gallons and independent equipment readings remain visible. Baths, showers, showers after a bath, planned-use readiness, evening coast and refill estimates are withheld. MCP `system_health` also names the disagreement. Historical refill-rate measurement skips disagreeing samples without modifying stored records. A warm near-full sample still receives the existing refill and use estimates.
- The percentage clamp remains 0–100, the equivalent-gallon budget continues to retain valid overfill, the reserve and per-use caps remain as before, and the existing Native 125 °F flow calculation cap remains. No source database, stored history schema or pairing identity was migrated or rewritten. The disposable logger fixtures assert byte equality after reads.
- The current README, Pages, agent copy and staged site-copy release line agree on **v1.6.5 / 21 read-only MCP tools**. Older release evidence retains its original version. Current temperature claims and active synthetic illustrations now match the unavailable state.
- The fetched portrait and model sheet contained a wheat stalk on Harv. The PWA hero used that sheet. The design source now records the owner's canonical glass tank, no fish or sprout. The active hero and icons use the existing token-driven Thermal Battery vessel while Muse reviews sprout-free mascot art. The previous portrait/model sheet and historic screenshots remain in repository history/evidence, but the active PWA, metadata, Meet Harv, and icon exports use the sprout-free vessel. This branch introduces no replacement mascot design. The PWA shell cache was advanced to v6; offline age/frost behavior and gauge limits are intact.

## Replays — Native and logger-db

The tests use local synthetic readings with the audit-supplied mixed-case numbers. The Dec 20 and hot rows are synthetic reconstructions because exact source records for those two cases were not supplied. Time and capacity are fixed fixtures; the mixed case's top value is context only because there is no verified field mapping for it. No household installation or household logger was accessed.

| Fixture | Reported charge | Raw T1 °F | Raw T10 °F | Top °F (audit context) | Disagreement | Baths / showers / refill |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Dec 20 both cold | 100% | 85 | 83 | — | true | unavailable / unavailable / unavailable |
| Dec 21 mixed | 96.3% | 104.4 | 83.9 | 146.7 | true | unavailable / unavailable / unavailable |
| Genuinely hot synthetic | 100% | 146.7 | 120 | — | false | 5 shared baths / 15 showers / 0 min |

[Test replay](test/fixlabels-21.test.mjs) covers both cold channels, either channel individually cold, a cold channel with its peer missing, the near-full and cold cutoffs, below-gate charge, both probes absent, and genuinely hot readings. It checks exact charge/gallons, null named temperatures and safety comparisons, MCP readiness and health, Siri and PWA projection, and continued flow readings. The both-cold snapshot exercises the refill gate ahead of the existing already-full shortcut; the 96.3% mixed snapshot exercises the gate below that shortcut.

## Local verification

- `npm run test:coverage` passed **288/288** checks, 99.28% line coverage and 97.47% branch coverage, meeting the configured 99% / 97% gates. The two decoder replay tests include nine subcases each.
- Chromium 156.0.8078.79 UI suite passed 7/7, including actual local companion dashboard, simulated Homebridge settings IPC, PWA shell/offline expiry, malformed values, cap behavior and mixed-probe replay at phone and desktop widths. The disposable child bridge test in the fixture suite checks QR pairing, identity persistence across restart/reinstall and stale/recovery behavior.
- Logger canary passed 10/10. Candidate release consistency had zero diagnostics. The documentation check resolved 823 candidate links. Package inventory checks passed locally. The local packed install passed 1/1 on Linux / Node v24.22.3.
- The repository-pinned Gitleaks 8.30.1 binary matched its reviewed SHA-256. Redacted staged-diff, synthetic fixture log and final local package archive scans each reported zero leaks. Structured startup, poll, failed-read, stale and recovery log tests passed.
- Screenshots were opened and visually reviewed after capture. The mixed app shows 96.3% and 210.86 reported equivalent gallons (display rounding only), the plugin shows its existing rounded 96% and 211 equivalent gallons. Both show unavailable named temperatures, the disagreement message and withheld counts/refill. Four mixed-state captures show both widths without clipped horizontal content. The fresh and offline captures preserve the normal count, refill and stale behavior. No keys, real addresses, pairing information or household identities appear in the captures.

## Viewed screenshots

| Surface | Phone (390 × 844 viewport) | Desktop (1280 × 900 viewport) |
| --- | --- | --- |
| Harv home-screen glance | [Phone](docs/images/fixlabels-21/glance-phone.png) | [Desktop](docs/images/fixlabels-21/glance-desktop.png) |
| Homebridge plugin companion | [Phone, full page](docs/images/fixlabels-21/plugin-phone.png) | [Desktop, full page](docs/images/fixlabels-21/plugin-desktop.png) |

<img src="docs/images/fixlabels-21/glance-phone.png" width="320" alt="Synthetic mixed-probe Harv phone capture showing 96.3% and withheld estimates">

<img src="docs/images/fixlabels-21/glance-desktop.png" width="800" alt="Synthetic mixed-probe Harv desktop capture">

<img src="docs/images/fixlabels-21/plugin-phone.png" width="320" alt="Synthetic mixed-probe plugin phone capture, showing unavailable temperatures and estimate disagreement">

<img src="docs/images/fixlabels-21/plugin-desktop.png" width="800" alt="Synthetic mixed-probe plugin desktop capture, showing unavailable temperatures and estimate disagreement">

Additional viewed captures: [fresh normal glance](docs/images/fixlabels-21/pwa-15-fresh.png), [offline stale glance](docs/images/fixlabels-21/pwa-15-offline.png), [current storefront hero](docs/images/fixlabels-21/hero.png).

## Muse handoff

Candidate only. Muse retains design and release review. Live target remains the disposable fixture environment; production installation, Homebridge configuration, pairing, public release, npm, Pages/Sites and external announcements await their separate owner gates. The owner authorized fetch and push of `fixlabels-21` only. No Astra agent was used. Rollback is the prior candidate `f17feee` with the same existing child bridge identity, settings and storage; no migration or force-push is required. Verify the top sensor mapping against the installed hardware separately before restoring a named temperature. Regrade client rendering and Siri on the separately approved live target.
