# Harv 2.0 · Native Home Assistant · lane ha-native2-18

**Staged** on `ha-native2-18` from main `4e59467` (Homebridge v1.6.5), Dec 19, 2026. The design and scaffold use synthetic fixtures exclusively. The native HA component remains a development sandbox. The existing HomeKit Device route and Matter roadmap retain their documented evidence status.

## Design decision

Harv owns one read-only telemetry authority per household and Pod. In a Homebridge installation, the existing platform owns `transportFor`, `podState` and `startPolling`. The same committed observation feeds HomeKit, MCP, Siri, the dashboard, and the proposed HA and Matter adapters. A native standalone Harv host is a future deployment option for HA-only installations. The production design must enforce exclusive ownership before activating that host and preserve transport cooldown and history when ownership changes.

HA uses a native custom integration and a single coordinator per authorized device. The coordinator consumes a bounded projection of `state.read()`. It has no Pod client, logger database connection, fallback transport, independent thresholds, or control services. The producer reads the current shared state on demand. Cache queries cannot invoke `refresh()` or advance source time. A production producer belongs alongside the existing poller and inherits its source withdrawal, clock-reset, duplicate, and minimum 300-second upstream cadence rules.

The [synthetic adapter](tests/ha/cache.mjs) implements the proposed versioned snapshot as a dedicated loopback GET. The [HA client](custom_components/harvest_pod/cache.py) requires an authenticated fresh response when creating an entry. The endpoint is fixed. It accepts a scoped synthetic read key, uses no redirects or shared cookies, checks the JSON envelope and limits the body to 8 KiB. There is no network discovery. Each snapshot contains:

- Schema version 2, explicit synthetic marker, opaque household ID, and opaque device ID.
- Canonical source (`native` or `logger-db`), coverage status, and source observation time in UTC epoch milliseconds.
- Seven named values with independent nulls. A non-fresh producer frame carries only null values and available provenance.

The coordinator reads the snapshot every 300 seconds and separately schedules unavailable state just after 15 minutes from the source observation. A replay, successful HTTP GET or reload cannot move that deadline. A source clock more than 15 seconds ahead, absent coverage, unsupported schema, invalid JSON, denied access, and scope mismatch fail closed. A fresh, newer authoritative observation restores availability. Withdrawal or revocation between cache reads takes effect on the next read, or earlier when the held observation expires. Previously authorized HA history remains subject to HA's retention policy.

## Owner-facing entity mapping

All device names use canonical Harv branding with a visible synthetic sandbox suffix. The six canonical instrument names and measured meanings come from the shared observation. HA's machines and signal activities are read-only binary sensors. HA exposes temperature conversion through its native unit support.

| Harv instrument | Native HA entity | Shared value |
| --- | --- | --- |
| Thermal Battery | Battery sensor, % | `ThermalBattery.percent` |
| Tank Temp | Temperature sensor, °F | `TankTemp.fahrenheit` |
| Hot Water Temp | Temperature sensor, °F | `HotWaterTemp.fahrenheit` |
| Water Flow | Binary sensor | `WaterFlow.active` |
| Heat Call | Binary sensor | `HeatCall.active` |
| Heat Pump | Binary sensor | `HeatPump.running` |
| Heat Pump Power | Power sensor, W | `HeatPump.watts` |

Every available entity carries synthetic, source and observed-at attributes. Individual missing or invalid readings are unavailable. Valid zero and false survive. The earlier fixture-only cumulative kWh counter is omitted because the shared observations do not establish meter provenance, resets or cumulative energy. The Energy dashboard, estimated energy and long-term statistics require separate proof.

## Second household authorization

The sandbox provisioner creates a random opaque household/device binding and a dedicated high-entropy read credential for each producer. The credential namespace is distinct from the owner and tank access key formats. Credentials are generated in memory and the temporary HA config entry stores its fixture credential. The server compares a SHA-256 credential digest in constant time and binds a successful read to its provisioned state. A caller cannot select a household or device in the request path, query, or body. All unauthorized and unknown operations return generic errors before reading telemetry. The fixture allows revocation through the test harness only.

HA pins the authenticated household/device tuple in its config entry and verifies it on every read. Registry IDs combine that tuple with stable canonical field keys. The tests deliberately reuse a device ID across two household scopes. Each household receives a separate device and seven distinct entity IDs. Supplying household B's key to A's listener fails authorization. Pointing A's existing config entry at B's correctly authenticated listener fails the identity pin. Revoking A leaves B able to read.

For production, persist the random scope and device IDs in restricted Harv storage independent of transport, network address, access key rotation, HomeKit UUID, and Matter fabric. Provision a dedicated per-device HA read grant backed by a household-bound key store. Restrict each listener to its bound state and authorize on every read. Implement scoped revocation, reauthentication and rate limits, audit fixed reason codes, and use authenticated encrypted transport for a separate HA host. The sandbox tests in-memory grants on loopback only. Production persistence, remote network authentication and credential rotation remain staged design work. The legacy lane-17 entry lacks an authenticated scope, so v2 refuses automatic migration of that synthetic-only entry. Remove and recreate it in disposable HA storage with a new synthetic grant.

## HomeKit and Matter continuity

Keep the HAP child bridge identity and accessory UUID derivation, username, port, pairing data and storage through the v2 upgrade. HA's native integration can be added alongside HAP without commissioning or removing the existing bridge. When an owner moves HA automations to native entities, verify their states and availability first, then explicitly migrate references and disable duplicate HA entities with the owner's approval. The Matter adapter can consume the same committed state as an independent commissioner with its own persistent node and fabric identity. HA and Matter require client-specific end-to-end proof before the release claim.

Preserve the existing paired child when rolling back. Removing the experimental HA entry in a disposable instance or reverting this branch removes the scaffold. No HAP unpair or Matter fabric reset is part of this design.

## Verified synthetic checks

- Node 24.22.3, `node --test test/ha-native2.test.mjs`. Actual fake Pod native transport and a synthetic SQLite logger use the same exported core state as the Homebridge platform. The test verifies the seven-value projection, MCP and Siri parity, no added Pod requests from repeated HA reads, unavailable before coverage, zero and null distinctions, source timestamp, expiry, recovery and withdrawn coverage. It denies missing, malformed, owner-format, tank-format and cross-household keys, scope selectors, control methods and unrelated routes. Revocation and clean event logs are checked.
- Python 3.12.14, Home Assistant Core 2024.12.5, `python -B tests/ha/proof.py` in a disposable workspace-local virtual environment. The [proof](tests/ha/proof.py) checks credential validation, duplicate rejection, 14 read-only entities across two scoped devices, source and time metadata, invalid and oversized responses, redirects, schema drift, future clocks, cross-scope pinning, age expiry on replay, unavailable and zero fields, withdrawal, recovery, reload, HA restart, revocation and unload. IDs persist across reload and restart. The run asserts clean startup, authorization, cache, stale, recovery and failure events.
- Ruff lint and formatting passed on the component and HA proof.
- Repository coverage passed 269 tests, with 99.31% line, 97.49% branch and 97.53% function coverage. The disposable HAP child bridge paired, retained identities through restart and reinstall, faulted stale, recovered and rolled back a logger source change. This verifies existing HAP regression coverage in the test environment.
- Documentation link check passed 819 candidate links. The consistency check reports the existing main-branch omission of `ICON-18-REPORT.md` in the reports index. That cross-lane index entry is outside this lane.
- The 74-file local npm archive passed its reviewed allowlist. The synthetic bridge, HA component and proof stay outside the Homebridge package.
- Gitleaks 8.30.1 reported zero leaks in the staged candidate diff, repository fixture log sample and unpacked npm archive. The HA proof also checked its captured event logs for both generated credentials, the malformed-response canary and authorization headers. All fixture identities and credentials are generated for disposable processes and storage.

Reproduce with locked Node dependencies and a disposable Python environment containing Home Assistant Core 2024.12.5 and Ruff.

```sh
npm ci --ignore-scripts
node --test test/ha-native2.test.mjs
python -B tests/ha/proof.py
npm run test:coverage
npm run check:consistency
npm run check:docs
npm run pack:local
```

## Dec 19 release handoff

The HA lane is staged for integration review. The verified results above are synthetic and use HA's registry and state APIs. A current HA Core build, physical Pod, HA frontend, LAN discovery, authenticated production endpoint, HACS distribution, Energy dashboard, Apple Home/Siri client, and Matter commissioning remain unverified by this lane.

Before a supported native HA release: wire the snapshot contract to the existing production poller after stable scope storage and credential lifecycle are implemented, verify restart/reinstall scope continuity and revocation across real network boundaries, grade native/logger source changes with shared-state parity and prove current/minimum HA compatibility in disposable installations. Then exercise an existing paired bridge alongside native HA and Matter with explicit owner approval for a live target. Promote claims only with client evidence, complete the separate Muse gates, and keep release and distribution actions separate.

No live installation, pairing operation, package version bump, HACS submission, npm publication or public release is included in this branch.
