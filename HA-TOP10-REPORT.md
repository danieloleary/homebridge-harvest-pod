# Would Harv feel like a top-ten Home Assistant integration?

Dan · December 17, 2026 · Harvest Pod v1.4.0 · main at `d792749`

**No, not yet.** Harv gives you a way to see how much hot water is left. But you may have to hunt for the charge reading, you may see two copies, and the pump and water flow may look like switches you can use. Neither can control the equipment. Most importantly, a number on the screen may be old. Check the age in Harvest Pod before relying on it.

**Nobody demonstrated this route in a running Home Assistant for this audit.** The [pairing guide](docs/HOME-ASSISTANT.md) says so up front. Keep an existing Apple Home setup paired. Removing it just to try this could disrupt rooms and automations.

## The three changes that would help owners most

1. **Prove what happens when readings stop.** In 1.4.x, run the disposable Home Assistant check below. Publish the version, results and limits for all six readings in the guide and [README](README.md#home-assistant). A tap running test can wait for a new sample. An old number masquerading as current undermines every chart and alert.
2. **Give owners one clear view of charge and activity.** In 1.4.x, use the observed names to show how to choose one charge sensor, find it under diagnostics and display the other readings as text without toggle actions. Label the heat request separately from the running pump. Test the card with missing readings. Leave HomeKit names and identities intact.
3. **Make it safe to build a reminder.** In 1.5, evaluate a read-only feed from the shared model with observation time, source health and explicit missing values. Prove it expires even when updates stop. Then show a low-charge notification that skips old data. If the bridge cannot carry that evidence, keep reminders off the recommended path until a native integration can.

## What sets the bar

“Top ten” here means the experience an owner should expect. Popularity helps select examples. It cannot certify reliability. [Vulpo’s December HACS snapshot](https://vulpo.app/integrations/popular/marketplace) counts installations sharing analytics. Three of its first ten illustrate different strengths.

| Reference | Practice to borrow |
| --- | --- |
| [LocalTuya](https://github.com/rospogrigio/localtuya) · #2 | UI setup and migration of older entries. Keep names and automations working when settings change. |
| [Spook](https://spook.boo/) · #3 | Finds references to missing entities and brings them into Repairs. Tell owners what they can fix where they already look. |
| [Frigate](https://docs.frigate.video/integrations/home-assistant/) · #5 | Explains the shared MQTT requirement for many entities and separates integration setup from device configuration. Give the same clarity about who owns pairing and which readings cross the bridge. |
| [Shelly](https://www.home-assistant.io/integrations/shelly/) · [Core Platinum](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/shelly/manifest.json) | Documents parent and child naming, push behavior and network troubleshooting. Explain the six accessories, update delays and how to distinguish discovery failure from old Pod data. |

The [Core quality scale](https://developers.home-assistant.io/docs/core/integration-quality-scale/rules/) is cumulative. The rows below summarize selected requirements. HACS distributes custom integrations. It does not award Core tiers. **Harv has no HA tier.** Its Homebridge plugin hands data to [HomeKit Device](https://www.home-assistant.io/integrations/homekit_controller/) (formerly HomeKit Controller). HA owns the pairing flow, entity registry, display and recorder. HomeKit Bridge exports in the opposite direction.

## Practice by practice

**Have** means evidence exists at the stated layer. **Partial** means limited, inherited or awaiting client proof. **Missing** means absent on the documented route. Effort sizes cover the proposed step, with S for a focused edit or check, M for a fixture or client workflow and L for new integration work. Versions are recommendations. **Native** means a possible future HA integration via HACS, distinct from today’s Native Pod transport.

Evidence keys link to the audited implementation and the HA version used by the guide. Predictions apply to Core 2026.1.0 only.

- **Guide** covers [pairing, expected entities, card and failure checks](docs/HOME-ASSISTANT.md). The [master plan](docs/HARVEST-POD-MASTER-PLAN.md) calls for actual HA results for all six.
- **Bridge** covers [instrument names and keys](packages/core/presentation.mjs#L5-L14) and [service setup, read failures and write handling](packages/homebridge/accessories.mjs#L15-L129).
- **Model** covers [watts and running state](packages/core/model.mjs#L46-L71), [source age](packages/core/model.mjs#L177-L182) and [fault and recovery events](packages/core/index.mjs#L116-L122).
- **HA** refers to the pinned controller’s [sensors](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/sensor.py#L370-L533), [binary sensors](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/binary_sensor.py), [switches](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/switch.py), [availability](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/entity.py#L230-L236) and [diagnostics](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/diagnostics.py).
- **Tests** include [disposable child bridge](test/child-bridge.test.mjs), [logging](test/logs.test.mjs) and [coverage gates](package.json).

### Setup and everyday use

| Practice | Harv today and evidence | Next step | Effort · target |
| --- | --- | --- | --- |
| Config flow UX | **Partial** · Guide splits Test Connection and pairing between Homebridge and HA discovery. HA cannot validate the upstream Pod during pairing. | Check duplicate discovery, bad code, retry and reload without losing identity. | M · 1.4.x |
| Device and entity naming | **Partial** · Bridge preserves UUID keys and cached labels. Tests cover reinstall. HA grouping, expanded temperature names and duplicate Battery remain unconfirmed. | Record the device tree and one preferred charge entity across restart and reinstall. | M · 1.4.x |
| Device classes | **Partial** · Bridge and HA predict battery and temperature correctly by type. Heat Call reads as an opening. Flow and pump look writable. | In a native model use read-only binary sensors for draw, request and running. Use a running class only where it fits. | L · Native |
| Units | **Have** · Bridge sends rounded %, °C and unitless status. Water Flow is draw above zero, not a rate. HA may convert temperatures. | Check both display systems against the same fixture. Explain why the unrounded low flag can differ at displayed 25%. | S · 1.4.x |
| Translations | **Partial** · HA supplies generic platform wording. Bridge labels and Guide are English. | Use translation keys for Harv entity names, setup, errors and fixes. Preserve owner overrides. | M · Native |
| Icons | **Partial** · HA battery icon follows level and charging. Bridge presentation icons do not travel with HomeKit. | Show distinct tank, tap and pump icons with visible text on the example card. | S · 1.4.x |
| Documentation | **Partial** · Guide includes discovery troubleshooting, Apple pairing risk, example IDs and honest limits on gallons and baths. | Add tested versions, safe removal and return steps, actual entity inventory and one notification example once proven. | M · 1.5 |

### Trust, history and support

| Practice | Harv today and evidence | Next step | Effort · target |
| --- | --- | --- | --- |
| Availability | **Partial** · Model ages the observation. After more than 15 minutes even successful duplicate polls cannot renew it. Bridge faults stale or missing reads and adds StatusFault outside Battery. HA checks characteristic and accessory availability. Cached display is unproven. | Test frozen source separately from disconnected bridge. Require visible loss of freshness before recommending alerts. | M · 1.4.x |
| Diagnostics download | **Partial** · HA has an entry download with selective redaction and entity states. It cannot explain Harv’s poll history. Tests cover plugin logs. | On fixtures inspect the download. Offer an allowlisted summary of versions, transport, age band and failure category. Never request raw exports. | M · 1.5 |
| Repairs and issues | **Missing** · Model logs stale and recovery transitions. No Harv issue reaches HA Repairs. | Raise one fixable issue for persistent configuration failure with a route to settings. Clear on recovery. Keep transient outages out of Repairs. | M · Native |
| Energy dashboard | **Missing** · Model knows pump watts. Bridge sends only running above 100 W. Thermal reserve % is not electrical storage or consumption. | Validate power scope and sampling. Expose measured W as power/measurement. Prefer metered kWh as energy/total_increasing for a resetting cumulative meter. | L · Native |
| Long-term statistics | **Partial** · HA temperature and battery inherit measurement, eligible for recorded min/mean/max. No client evidence of retained statistics. Duplicates could chart twice. | Check Recorder inclusion, stable IDs, units and hourly results through an outage. Never fill gaps with zero. | M · 1.4.x |
| Update entities | **Missing** · Bridge may send FirmwareRevision. This does not check for releases. | Explain which component Homebridge updates. A future HACS update would concern the integration only. Avoid Pod install actions. | S · 1.4.x |
| Logbook / Activity | **Partial** · HA may record state transitions subject to filters. Model log events are separate. A temporary toggle could resemble real operation. | Compare actual starts and stops with write attempts. Check for phantom changes and repeated events. | M · 1.4.x |

The [Energy FAQ](https://www.home-assistant.io/docs/energy/faq/) distinguishes real-time power from energy totals. Integrating sparse watts can miss short cycles. Never estimate consumption from switch duration alone. [Sensor statistics](https://developers.home-assistant.io/docs/core/entity/sensor/) describe what HA can aggregate. A full graph cannot establish that the underlying observations were fresh.

### Automations and engineering quality

| Practice | Harv today and evidence | Next step | Effort · target |
| --- | --- | --- | --- |
| Triggers | **Partial** · Guide predicts numeric charge and state changes usable by generic HA triggers. No Harv trigger or observed timing. | Demonstrate a downward crossing below 25% on one selected sensor. Test rounding, restart and repeat notifications. | M · 1.5 |
| Conditions | **Partial** · Generic numeric and state checks are possible in principle. Bridge lacks source time. HA last_changed can stay fixed through fresh equal readings. | Require a numeric value and verified fresh source at notification time. Block missing, unavailable and frozen data. | M · 1.5 |
| Service actions | **Missing by design** · Bridge restores measured On and Active after fresh writes. No Pod command exists. | Document notification-only actions and exclude switch calls. Keep v1 read-only. | S · 1.4.x |
| Test coverage | **Have** · Tests enforce 97% lines and 94% branches across packages. No HA client suite. | Add versioned client checks for discovery, identity, failure and recovery. Keep results separate from Node coverage. | M · 1.5 |
| Bronze | **Partial** · Guide and Bridge provide UI setup steps and stable keys. No Harv HA config flow. | Validate before creation, reject duplicates, cover every flow branch including recovery and document removal. | L · Native |
| Silver | **Partial** · Tests exercise offline recovery on the plugin side. HA unload and authentication recovery are unproved. | Test unload, retry and applicable reauth. Log loss and return once. Exceed [95% coverage per integration module](https://developers.home-assistant.io/docs/core/integration-quality-scale/rules/test-coverage/). | L · Native |
| Gold | **Partial** · Discovery is inherited. Guide explains limitations. Harv-specific diagnostics, translations and Repairs are absent. | Add discovery updates, reconfigure, device grouping, translated errors, redacted downloads and tested examples. | L · Native |
| Platinum | **Missing** · The Node plugin provides no native HA client library to assess. | Use an async dependency, accept HA’s shared web session and enforce strict typing. | L · Native |

## What would count as proof

Use only a disposable, isolated child bridge with synthetic data and separate storage. Record HA Core, Homebridge and plugin versions and transport. Repeat on Native Pod fixtures and logger-db. Keep pairing material, identifiers, addresses, raw downloads and household data out of the evidence.

1. Pair through HomeKit Device. Inventory enabled, disabled and diagnostic entries. Compare both Battery services, Tank Temp and Hot Water Temp with known inputs. Record classes, units and state classes. Confirm renamed entities survive reload, restart and reinstall.
2. Change Water Flow and its in-use flag, Heat Call and Heat Pump independently. Check a genuine zero, a missing field and the 100 W boundary. With automations disconnected, compare fresh and stale writes to measured state, card and Activity.
3. Freeze source time while polls succeed. Compare exactly 15 minutes with just over 15 minutes, before and after reload. Then disconnect the bridge separately. Record States, card and history in each case. Supply a current changed observation and time recovery. Check a later hourly statistics bucket.
4. Publish a sanitized pass, fail or untested result per reading and version. If HA keeps an old value with no warning, report that failure prominently and withhold freshness-dependent recipes.

**Verified locally for this audit** · Linux x64, Node 24.22.3, `npm run test:coverage` passed 168 tests with 97.77% lines and 96.57% branches. The installed tarball worker check passed on that host. This verifies fixture behavior only. **Untested** · HA pairing, rendering, history, diagnostics download, automations and recovery. No live installation was touched.
