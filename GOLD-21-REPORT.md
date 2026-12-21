# GOLD-21 | Which Harvest readings can we trust?

**The strongest evidence points to the decoder and an old screenshot.** On main, the plugin can select the wrong temperature probes, use two tank sizes for one reading, and make rejected water available when configuration disappears. The home page shows a charging and planning claim that the current example contradicts. I found no fish, goldfish or replacement mascot.

**No household verdict.** There were zero complete, time-matched household records across the requested sources. No installation export, real harvest.db, installed brain history, Muse stored rows or Apple Home readback was available. The comparisons below use synthetic inputs, saved source and captured examples. They establish reproducible behavior, not what happened in a particular home or anyone's intent.

Audited main `f17feee1496aadf2dbdfc75f23a40e9c986f0d9c` (2026-12-20 22:47:06 UTC), v1.6.5. No product changes, build, install on a bridge, publication or merge. Times are UTC unless marked otherwise. Equivalent gallons mean heat expressed as gallons at 110°F, not physical tank volume. I matched source time **and scenario**. Several unrelated tests deliberately reuse noon.

## Ranked findings

### 1. Wrong probe can reverse both temperature warnings — reproduced

**2026-01-01 12:00:00.000**, synthetic alternate layout from `4d304dd:test/rootbuild-21.test.mjs` lines 11–23, replayed through **main**. The layout identifies T1 as supply 130°F, T2 inlet 50°F, T3 return 100°F, T8 tank top 151°F and T9 mixed 114°F. T10 is unrelated at 170°F. DF1 is 2 gpm.

| Question | From the labeled channels | Main returned |
| --- | ---: | ---: |
| Tank Temp, using the identified top | 151°F | 130°F |
| Hot Water Temp | 114°F | 170°F |
| At or below 140°F / above 120°F | no / no | yes / yes |
| Estimated mixed flow | 2 × (130−50)/(114−50) = 2.50 gpm | 2.00 gpm |

[Native](packages/core/model.mjs#L119) assumes T1 and T10. The impossible mixing relationship causes a fallback to raw DF1. [Logger SQL](packages/core/logger-db.mjs#L235) also selects only T1 and T10. [Safety](packages/core/temperature-safety.mjs#L9) trusts those selections. In the documented legacy layout T1 is **supply at the Pod**, not proof of storage temperature throughout the tank. [The walkthrough](docs/PAIRED-WALKTHROUGH.md#L46) calls it “inside the tank.” [API census](docs/API-CENSUS.md#L208) explains the difference. This is no evidence of a swapped probe on an installed Pod.

**Fix** — Verify role, installed flag and units before using a channel. Preserve confirmed legacy mappings, identify supply versus top in details, and withhold disputed values and dependent warnings. Label estimated mixed flow and raw fallback separately. Keep accessory identities.

### 2. A retry can create 37 showers from a rejected reading — reproduced

**2026-01-01 12:00:00.000**, same native sample three times, SOC 438, T1 142°F, reserve 60, tank 119 × 1.84 = 218.96. With properties, 438 exceeds the 437.92 plausibility limit. Budget unavailable. Without properties, percent stayed unavailable but the brain approved **378 gallons above reserve, 37 showers**. Restoring properties withdrew the estimate. No new water measurement occurred.

[Properties](packages/core/native.mjs#L134) can go missing. The [upper bound](packages/core/model.mjs#L115) then disappears and [readiness](packages/core/model.mjs#L265) spends the gallons. A separate 500-gallon logger input yielded 100%, 440 available and 44 showers. That shows different validation, not proof that a large installation is impossible. Another alternate-layout replay at noon with top 90°F and SOC 215 returned 98%, already full and 15 showers despite the conflict.

**Fix** — Keep raw SOC separate from usable SOC. Retain rejection across same-time retries, explain conflicting evidence and suspend estimates until resolved. Verify capacity per installation. Preserve legitimate above-nominal values such as 260 gallons with 200 available.

### 3. The gauge, HomeKit warning and refill disagree — reproduced

**2026-01-01 12:00:00.000**, [normal fake installer](packages/fake-pod/server.mjs#L54) and [default SQLite fixture](test/support.mjs#L28), the pair used by [the parity test](test/core.test.mjs#L43). Both show 48.6 gallons and **32%**. The discrepancy is behind the gauge.

| Same observation | Native | Logger |
| --- | ---: | ---: |
| Capacity used | 83 × 1.84 = 152.72 | assumed 119 × 1.84 = 218.96 |
| Brain and refill charge | 31.8229% | 22.1958% |
| HomeKit low flag below 25% | off | **on** |
| Gallons to full | 104.12 | **170.36** |

The [model](packages/core/model.mjs#L57) accepts the logger's reported percentage for display but [both battery services](packages/homebridge/accessories.mjs#L17) and [refill](packages/core/refill.mjs#L49) use a different ratio. The HomeKit results are from the characteristic logic, not Apple client captures. The test explicitly permits different capacities.

Additional independent noon logger replays showed the consequences.

- 215 gallons reported at 80% produced an 80% gauge and **already full** at 98.19%. At 220 gallons reported at 75%, the default forced 100%. At 151 gallons reported at 99%, refill used 68.96% and 67.96 gallons missing.
- At 136 gallons, invalid −1% and 101% reports became credible-looking 0% and 100%. Both still allowed seven showers. The [PWA fixture](test/pwa-ui.mjs#L22) at 68% and 136 gallons uses 62.11% for refill. Its three samples imply 200 gallons at full and a 156 gal/h rate. That would take 25 minutes, versus the displayed 32 using 218.96. The 200 is inferred, not configured.
- At 54.5 gallons the calculated 24.89% rounds to 25% with a low warning. That boundary alone is rounding. It does not explain 32% versus 22%.

**Fix** — Resolve one trusted capacity and charge for all clients. Reject impossible reported percentages before clamping. Surface conflicts with assumed size, withhold unsupported refill estimates, and never reconstruct spendable gallons from a rounded gauge. Test flags, refill and the second battery alongside the displayed number.

### 4. The README and Pages hero promise enough water while charging — contradicted by current fixture

[Actual image](docs/images/thermal-battery.png) in [README](README.md#L25) and [Pages](docs/index.md#L31), last changed in `f354572` on 2026-12-17 at 11:54:08 UTC. It says “The heat pump is charging me up” and “I've got enough for the hot water you planned to use.” The image itself gives only relative age. Its [capture harness](test/ui.mjs#L69) starts at **2026-01-01 12:00:10** for the noon sample. Replay gave 32%, 48.6 rounded to 49, 138.2°F and 120.1°F as pictured, but **1 W idle, charging false, zero above reserve, 30-gallon plan short**.

The old model at `f354572:packages/core/model.mjs` lines 159–165 compared total water with demand. That explains the old plan wording. Even that revision's default fixture has 1 W. The exact capture input for “charging” is unproven. **Fix** — Recapture from a versioned fixture and verify the sentence against pump power, competing loads, reserve and planned use. Put synthetic and source time in the image.

### 5. Identical instants can lose both temperatures — reproduced

**2026-01-01 12:00:10** read of the noon SQLite fixture. Changing only protocol time from `12:00:00.000Z` to `12:00:00Z` left status fresh at age 10 seconds but changed 138.2°F and 120.1°F to unavailable. [The join](packages/core/logger-db.mjs#L229) compares timestamp text. It can also lose the SOC cross-check. With a matched row, 48.6 versus 48.71 correctly withheld charge. A difference of 0.1 is allowed.

**Fix** — Normalize equivalent instants without collapsing distinct high-precision readings, reject ambiguous matches and never borrow a nearby probe.

### 6. Stale state can look current — source behavior and display risk

**2026-01-01 12:15:00.000** was fresh for the noon pair. At **12:15:00.001** both were stale. A successful duplicate at **12:16** still reported noon. At **13:00** both expired. Siri retained last charge and temperatures while stale, cleared flow, call and watts, then cleared the readings at expiry. [HomeKit](packages/homebridge/accessories.mjs#L77) checks fresh on every read. [Glance](packages/homebridge/homebridge-ui/public/pwa/glance.js#L83) also marks offline data stale immediately and removes estimates.

[Dashboard](packages/homebridge/homebridge-ui/public/dashboard.js#L169) floors the age for words. [The test](test/ui.mjs#L140) shows “Stale · Logger · 15 minutes ago” at 12:15:10. The status is correct. More seriously, lines 243–269 still print the old flow and “Heating requested” under frost, while pump explicitly says stale. Live settings and dashboard refresh every 15 seconds (lines 625 and 697). A render just before expiry can remain fresh until another response. This is a timing risk, not an observed client delay.

**Fix** — Expire locally at source time plus 900,001 ms, recheck on resume and label old flow and call as last seen. Say “over 15 minutes” at the boundary. Keep the separate [historical Home Assistant stale issue](docs/index.md) scoped to its tested release.

### 7. Tiny flow and near-threshold watts tell different stories — reproduced

**2026-01-01 12:00**, synthetic 0.001 gpm, Heat Stage 2, 100.1 W. The [dashboard](packages/homebridge/homebridge-ui/public/dashboard.js#L243) formats **0.00 gpm**, “Heating requested” and **Running 100 W**. HomeKit reports InUse, Open and On. [Brain](packages/core/answers.mjs#L95) correctly distinguishes measured flow true from qualifying draw false below [0.3 gpm](packages/core/flow.mjs#L6). Exactly 100 W is idle. A valid idle 1 W survives in Siri but the dashboard hides idle watts. Stage detail is also lost there.

**Fix** — Show “<0.01 gpm” for tiny positives, retain watt precision around 100 and show measured idle watts in details. Distinguish any movement from a sustained-use estimate. Preserve stage text where space permits.

### 8. The two synthetic demos use different rules — verified in source

[ChatGPT Sites](https://harv.superdanno.chatgpt.site/) version 3, source `cba5127`, deployment succeeded 2026-12-18 02:13:12 UTC. **Synthetic label passes** in `dist/index.html:50` (“Synthetic data demo”). [Pages](docs/demo.md#L29) labels the page, card and slider synthetic. Neither demo is a Pod reading. Public URL requests were denied by the network proxy, so these checks cover saved Sites source and main's Pages source, not a live browser rendering.

- At simulated **19:30**, Sites has 179/219 gallons, 82%, 119 above reserve, 11 showers or 3 baths, about 47 minutes at 52 gal/h. Correct arithmetic. But `dist/app.js:16–54,185–188` says “evening draw” after the 19:00–19:10 shower ended. The next starts at 20:00. **38 of 289** five-minute positions have that caption without an active event. Label the period “evening” and use “draw” only during an event. Manual actions adjust gallons at the selected time, not the baseline history.
- Sites uses 219 instead of 218.96. Across all 220 integer gallon inputs this changes rounded percent at **150** (68 vs 69) and **196** (89 vs 90). At 218 Sites says 100% with two minutes left. The plugin treats 98% or higher as comfortably full. Share the definition or label rounded and near-full states. Sites exposes no measured temperature, flow, call, wattage or source age.
- [Pages script](docs/assets/demo.js#L23) passed all 101 slider positions. At **79%**, 172.9784 gallons displays as about 173, leaving 112.9784, shown as **112 whole** or **about 113**, 11 showers or 3 baths. At 100%, 158.96 remains. These are consistent. Pages fixes tank/hot at 140/110°F (60/43.33°C). The matching budget in the [18:00 Pacific ledger fixture](test/fixtures/comfort.mjs) uses **145/110°F**, a 5°F tank difference. Pages explicitly calls its temperatures separate. It states resting pump and no call, with no live flow or watts. Keep examples separate or use one shared scenario.

## Evidence ledger

Each row below is synthetic. Temperatures are tank / mixed in °F. Flow is domestic gpm. A dash means unavailable. These are independent scenarios, not consecutive measurements.

| Source and observation UTC | Charge and equivalent gal | Temperatures | Flow · call · pump | Comparison |
| --- | --- | --- | --- | --- |
| [Installer JSON](packages/fake-pod/fixtures/open-snapshot.json), Jan 1 2026 00:00:00 | 32% · 48.6 | 138.2 / 120.1 | 0.48952 · heat · 879 W | DF1 0.38 corrected using inlet 57.3. DF2 8.4 gives 7.875 loop gpm. T3 109.4 is return. P2 131 is not pump watts. |
| [Sparse](packages/fake-pod/fixtures/sparse-snapshot.json), 00:01:04 | 0% · 0 | — / — | 0 · — · 1 W | Valid zeros preserved with open properties. |
| Normal installer and logger, Jan 1 12:00 | 32% · 48.6 | 138.2 / 120.1 | 0 · off · 1 W | Server overrides raw JSON time and activity. Brain and Siri agree on these fields. See 3 and 4. |
| [Glance](docs/images/pwa-15-fresh.png), Jan 1 12:00 | 68% · 136 | 138.2 / 120.1 | 0 · off · 1500 W | Separate charging fixture. Two baths or seven showers. Older capture omits temperatures. Current glance projects temperatures, not flow, call or watts. |
| [First run](docs/images/first-run-dashboard-390.png), Jan 1 12:25 | 71% · 156 | 138.2 / 120.1 | 0 · off · 840 W | Replayed 63 minutes and three baths. [Settings](test/ui.mjs#L503) expires just after 12:40. |
| [Comfort](docs/images/comfort-ledger-18/dashboard-phone.png), Jan 5 02:00 | 79% · 172.9784 | 145 / 110 | 0 · off · 1 W | Replayed 56 minutes once charging. 3.01 kWh morning energy is not current watts. |
| Muse connector demos A / B, Jan 5 02:00 | 32% · 48 / 74% · 111 | both 142 / 118 | 0 · off · 0 W / 1.2 · off · 850 W | `d4fa99c:docs/muse-connector/demo.mjs:7–33` uses two synthetic homes, capacity 150 and reserve 30. Neither is a Muse Space stored row. |

**HomeKit names.** [Accessory definitions](packages/core/presentation.mjs#L7) match Thermal Battery (Battery), Tank Temp and Hot Water Temp (Temperature Sensors), Water Flow (Valve InUse), Heat Call (Contact) and Heat Pump (Switch On). [Service defaults](packages/homebridge/accessories.mjs#L13) expand the two to “Tank Temperature” and “Hot Water Temperature.” Existing controller names can survive. “Stored Heat” on Tank Temp repeats the same battery. These are naming differences, not extra sensors. Keep UUIDs and user names. Document the service aliases. The [12:00 room](docs/images/paired-room.svg) and [12:16 stale panel](docs/images/paired-stale.svg) are illustrations. 59.0/48.9°C agree with 138.2/120.1°F to HomeKit precision. The dashboard gives 59.00/48.94°C. The 54.5-gallon, stage 2, 1.4 gpm, 720 W [bridge scenario](test/child-bridge.test.mjs#L212) uses a dynamic clock, so the artwork cannot prove a client timestamp.

## Goldfish check

I inspected all **55 PNG paths** (53 unique file hashes), both SVGs and **570 consecutive frames** of the sole MP4 in the 346-file main tree. I used PNG contact sheets, SVG source, three 190-frame sheets and larger video stills. I checked inline asset references, masks, CSS and icon sources. No separate video poster is declared in [the embed](docs/demo.md#L102). Frame 0 is the opening image. This covers tracked assets, not every possible browser rendering.

- [Canonical model](docs/images/harv/harv-model-sheet.png) has a round glass body, side arms, feet, blue water, pink cheeks, orange heat core and golden **wheat**. No fish, fins replacing arms, goldfish, green sprout or wrong character found. [Portrait](docs/images/harv/harv.png), plugin icons, both PWA sizes and docs icon agree. The two plugin PNGs match byte for byte, as do the 192 icons and Muse connector icon. [PWA route](packages/homebridge/pwa.mjs#L11) serves the sheet. CSS crops its four top poses at below 25, 25–64, 65–94 and 95–100%. Unknown hides Harv. Frost is intentional.
- Reviewed all site-sync, comfort, config, first-run, plugin UX, PWA, schedule and hero captures. Plain vessels and paired diagrams are instruments. Also checked both extra `4d304dd` dashboard captures and Sites v3 portrait, SVG logo and mask code. **Expression drift** — Sites keeps the smiling portrait even at zero while hiding the water. The sheet's low pose is worried. Use the low pose and subdued core for low charge. Its heat pulse changes opacity, not character.
- [Movie](docs/images/harvest-app-demo.mp4), 19 s at 30 fps. At 0.000 / 4.333 / 8.500 / 15.167 s, frames 0 / 130 / 255 / 455 show 74 / 94 / 80 / 100%, totals 161.96 / 205.96 / 175.87 / 218.96 and remaining 101.96 / 145.96 / 115.87 / 158.96. Tank 133 / 139 / 135 / 140°F, hot 112°F throughout those checks, flow 0 / 0 / 1.8 / 0, call off, pump on / on / off / off. No watts or source clock. The budgets subtract 60 and percentages round correctly. At 18 s the closing mark is an older rectangular wheat logo, also in the header, not the current portrait. The movie uses a moving waterline. Its “gal total” and “Gallons left” differ from the dashboard's use of “left” for total. The surrounding page labels it an earlier synthetic concept but the frames lack that disclosure. Add an in-frame synthetic label, distinguish total from above reserve and update the legacy mark if reused.

## Verification and remaining evidence

Node 24.22.3, isolated copy, locked dependencies with lifecycle scripts disabled. **133 checks passed** across logs, demo, core, comfort, brain, percent, presentation, PWA, reserve, failures, failure-honesty, MCP and simulator tests. I also replayed the samples above directly through the existing model, SQLite reader, podState, Siri and glance projections. Passing tests include expected differences and do not clear the findings. Related reviews `84daa3e` and `4d304dd` are separate from main. The latter proposes probe and charge changes. I did not apply them.

All 25 generated [log sample](test/logs.test.mjs) events were reviewed. Four denied polls, four fresh successes, stale fault followed by successful stale poll, firmware drift, recovery, missing metadata, clock rollback and recovery were distinguishable. Source timestamps are deliberately stripped from those lines. Event order cannot prove simultaneous readings. Sites returned zero worker events in the seven-day query and no database bindings. Accessible Space searches found no matching stored readings. No raw installation logs or database were present in the audited workspace.

**To settle a household dispute**, compare the same installation and source instant privately across installer snapshot plus properties and sensor roles, both logger tables, brain state, Muse stored payload with original observation and save time, and timestamped HomeKit reads with service names. Keep capture and poll times separate. Mark missing matches unknown. Never join demos, different homes or neighboring polls. Keep the raw material outside Git.
