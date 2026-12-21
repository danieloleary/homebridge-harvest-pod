# ROOTFIX 20 — Harvest Pod architecture review

Reviewed `f17feee` on the fetched `main` baseline for `rootfix-20`. Report only.

**Hold broad 2.0 compatibility claims.** A household can get a confident answer from the wrong sensor or tank size even when every request succeeds. For 100+ independent installations the main risk is the variety of plumbing, equipment and firmware. Each bridge polls locally. This review makes no claim about fleet prevalence or load capacity.

Keep the shared read-only model. Resolve what the device measures in the transport decoder, carry the evidence into the model, and let MCP, HomeKit, Siri and dashboards consume the same decision. Fix in this order.

## 1. Confirm what each sensor measures before naming it — release blocker

[Native reads](packages/core/native.mjs#L130) retain only the profile version for decoding. [mapNative](packages/core/model.mjs#L119) uses fixed channels. The [API census](docs/API-CENSUS.md#L202) describes installed sensor information, an optional domestic probe and equipment differences. The two reference versions in [model](packages/core/model.mjs#L7) cannot establish the wiring or units. A fresh timestamp and an in-range number can both be valid while the interpretation is wrong.

| Owner sees | Current interpretation | Guard to add |
| --- | --- | --- |
| Tank Temp | T1 supply water at the Pod | Explain the measurement point. It cannot establish whole-tank storage temperature. |
| Hot Water Temp | T10 mixed domestic water | Require the installed role and scale. Keep absent T10 unavailable for display and [temperature checks](packages/core/temperature-safety.mjs#L9). |
| Water Flow | DF1 corrected using T1, T2 and T10, with a capped estimate or raw flow fallback | Distinguish measured tank flow from estimated mixed flow. Keep DF2 circulation separate and verify its pulse scale. |
| Heat Pump | P1 above 100 W means running | Verify meter assignment and threshold per equipment family. Keep Open P2/P6 apparent power separate. |
| Heat Call | Device call map with DS and boost handling | Validate code types and mapping. Unknown codes stay unavailable. |

**Synthetic check.** With version 9.9.9 and no sensor description, T1 55, T10 48 and P1 101 became 55 °F, 48 °F and running. A scale change could pass silently. This is a counterexample to range checking as proof of units. No actual firmware change was observed.

**Fix and pass condition.** Define a small reviewed table of channel, role, unit, conversion and required evidence per known layout. Match confirmed hardware and configuration using allowlisted fields. Treat labels as supporting evidence and avoid guessing from translated text. Keep a verified legacy mapping for older shapes lacking labels. On a conflict, withhold the affected reading and dependent calculations, retain independent signals and explain the reason locally. Replay swapped roles, missing T10, a changed unit, valid zero and unknown firmware with otherwise confirmed capabilities. Preserve [accessory names and keys](packages/core/presentation.mjs#L8), UUIDs and pairing.

## 2. Prevent missing properties from making rejected water usable — release blocker

[Native SOC validation](packages/core/model.mjs#L107) uses equivalent gallons of 110 °F water. Nominal capacity is primary plus secondary physical volume multiplied by the SOC factor. Missing or zero factor uses 1.84. A positive known capacity enables a second limit at twice nominal. Losing properties removes that limit, leaving only the 2,000 gallon range check. [Readiness](packages/core/model.mjs#L265) spends accepted gallons above reserve even without a percentage.

Verified with fresh synthetic snapshots, T1 142, primary 119, default multiplier and 60 gallon reserve. Nominal capacity is 218.96.

| SOC | Properties | Gauge | Gallons above reserve |
| ---: | --- | ---: | ---: |
| 260 | present | 100% | 200 |
| 437.92 | present | 100% | 377.92 |
| 438 | present | unavailable | unavailable |
| 438 | missing | unavailable | 378 |

[Metadata failures](packages/core/native.mjs#L107) withdraw properties. [Same-time corrections](packages/core/index.mjs#L209) can replace a sample. Together these allow a retry to change the budget without a new water measurement. Losing a Pod reserve can also switch the calculation to the assumed 60 gallons. Logger rows have no corresponding twice-capacity check and a lone 500 gallon row passed.

**Fix and pass condition.** Keep valid above-nominal SOC intact. Document the twice-capacity rule as a plausibility assumption pending evidence for each tank configuration. Separate raw reported SOC from gallons approved for planning. Preserve a rejection across metadata loss for the same sample. Distinguish never configured, temporarily missing and changed capacity or reserve. Require trustworthy evidence before restoring disputed budgets. Avoid imposing a guessed single-tank cutoff on larger logger systems. Test present → missing → restored at the same and advancing timestamps, plus two tanks, nondefault multiplier, zero, missing SOC and conflicting logger columns. Check shower counts, forecasts and stored history as well as the gauge.

## 3. Make charge, low battery and refill agree — release blocker

[Normalization](packages/core/model.mjs#L57) already clamps both percentages to 0–100. [Logger mapping](packages/core/model.mjs#L180) always assumes 218.96 gallons. Below full the reported percentage can win for display while [low battery](packages/homebridge/accessories.mjs#L17) and [refill](packages/core/refill.mjs#L49) use the assumed ratio. At full the assumed ratio overrides the report.

* Verified logger input of 50 gallons and 33% produced 33% displayed and 22.84% calculated. That trips the below-25% warning.
* At 220 gallons and 75% the model returned 100% for both. The 98% refill check can declare a larger tank full.
* [Existing tests](test/percent.test.mjs#L10) deliberately expect 97% to become 100% at nominal capacity. Changing precedence requires an explicit contract update.

**Fix and pass condition.** Resolve one charge value with its source and precision. Prefer verified configured capacity. When only an assumed size competes with a valid device percentage, prefer the device for display and withhold decisions requiring unavailable precision. Surface conflicts between equally trusted inputs. Validate sentinel values before clamping. Round only for presentation. Never infer gallons from percent. Test negative and over-100 inputs, percent alone, measured zero, 24.99/25, 97.99/98 and 99.5/100 across all consumers. Preserve the independent 260 gallon budget above.

## 4. Stop alternating readings from creating repeated warnings — high priority

The [maintenance watch](docs/FIRMWARE-CHANGE-WATCH.md) is manual. The [runtime comparison](packages/core/native.mjs#L135) remembers the last usable version in memory and warns on every change before validating the snapshot. A missing version alone does not reset it. With one fixed snapshot time, injected profiles 2.5.21 → 2.5.22 → 2.5.21 → 2.5.22 emitted three drift warnings. [Homebridge](packages/homebridge/index.mjs#L56) suppresses identical consecutive warnings for an hour. Reversing direction changes the fingerprint and one successful metadata read clears the failure warning.

**Fix and pass condition.** Keep observed and confirmed versions separate. Report the first discrepancy once, count repeats locally and confirm a change or recovery after two consistent successful observations with advancing source time. Test alternation, missing profile, duplicate, restart, sustained upgrade and downgrade. Keep the last confirmed baseline per source if restart comparison is needed. Suppress repeated notifications only. Fault unsafe fields immediately and fault HomeKit after more than 15 minutes of source age. A retry never renews age.

Also replay 99/101 W and zero/trickle alternation. [Running and flow](packages/core/model.mjs#L84) switch on individual samples. Verify thresholds before adding any smoothing to owner alerts. Preserve raw evidence and [one-shot flow history](packages/mcp/family.mjs#L51), including gaps and trickles.

## 5. Prove each supported combination and protect upgrades — required before claiming support

[Simulator encoding](test/fixtures/simulator.mjs#L46) works backwards from desired flow and circulation using the decoder's assumptions. Agreement proves the arithmetic can round-trip. A wrong pulse constant shared by both sides would pass. The [census](docs/API-CENSUS.md#L239) records local evidence for 2.5.22 and describes multiple variants. Neither that evidence nor a changed version string proves a second layout.

| Coverage to track separately | Evidence needed |
| --- | --- |
| Legacy and current Classic, Open and Radiant | Record hardware family, actual firmware, installed probes, pump family and channel units for each claimed combination. Include SANCO2 and Reclaim where applicable. |
| 2.5.21, 2.5.22, missing and unfamiliar versions | Independent synthetic shapes for each evidenced difference. Exercise the same version with different equipment and the same equipment across upgrades. |
| Native and logger-db | Compare overlapping source times against independently established readings, capacity, reserve, idle, draw, charging and recovery. Check old schemas and missing columns. |
| Upgrade and rollback | Replay old stored rows and mixed-version spans. [History](packages/core/native-history.mjs#L18) rebuilds derived fields and requires exact equality. A decoder change can invalidate a whole span. Version stored interpretations or migrate with rollback tests. |

Use a private evidence record per combination. Mark untested cells unknown. With separate approval, compare Pod labels and independent readings during known operation. Keep household data outside the repo and derive invented fixtures with expected results established independently. Run the [disposable bridge checklist](docs/HOMEBRIDGE-VERIFICATION.md) for QR, identity, restart, reinstall, stale fault and recovery. Grade the [25 owner questions](docs/HARVEST-POD-MCP-TEST-CASES.md) and record client results only with client evidence. No fleet monitoring is needed.

## Verification boundary

Verified locally on Node 24.22.3 with synthetic inputs. All 110 tests passed using `node --test test/{core,percent,simulator,failures,failure-honesty,mcp}.test.mjs` in Bash. Additional in-memory checks called `mapNative`, `readiness`, `mapLogger` and `nativeTransport` with injected responses as described above. Downstream consequences were traced in code. The proposed fixes and matrix remain unverified. No full release suite, installed device, client session or live installation was exercised.
