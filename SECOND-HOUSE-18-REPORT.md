# Harv 2.0 · Second household · Dec 18 lane

**Staged** on `second-house-18` from main `4e59467` (1.6.5), for the Dec 19 release train. The two-household authorization exercise uses synthetic fixtures exclusively. The lab runs in process and is excluded from the local npm package. Remote enrollment remains closed. Production multi-household operation and client routing are unverified.

## Design for a second household

Each household owns its own Pod connection, one canonical Harv observation and history, and its own authorization boundary. The owner selects a household explicitly before accessing readings. Keep Harv's Thermal Battery first, the same six instruments, the existing sentences and the source observation clock. The household label belongs to the selection context, outside accessory names. Display the label, source and age together so switching homes cannot make a previous home's observation look current. Any future interface uses the existing [design language](docs/HARVEST-POD-DESIGN.md) and tokens under Muse's design gate.

### Identity, storage and producers

| Boundary | Proposed v2 requirement |
| --- | --- |
| Household and installation | Mint a stable opaque household ID and a distinct installation/bridge ID at owner-authorized enrollment. Persist them independently of network addresses, labels and connector credentials. A single owner may be a member of multiple households through separate grants. A guest's membership is specific to one household. |
| Source and history | Start with independent Homebridge installations and storage roots for each household. The current `access.sqlite` key store and `spacing.db` cooldown have installation-wide scope, Native history filenames depend on the Pod address, and logger snapshots and paired exports live locally. Two homes can have the same address or filename. Sharing storage would violate the isolation assumption. Each household has its own source binding, database, read worker, snapshot, settings, and history. |
| Polling | Each selected installation has one upstream poller. HomeKit, Matter, Home Assistant, Siri, MCP and the dashboard are projections of the same canonical `podState` and history. Native remains the default and logger-db supports segmented networks. The settings process shares the Native cooldown. Duplicate observations preserve their source timestamps. Age over 15 minutes faults current values, including after a house switch. A failed or unbound source stays unavailable. |
| HAP and Matter | Preserve the first installation's child bridge username, QR/pairing code, port, persistence and the six existing accessory UUID derivations. The second home uses its own bridge and storage. Scope future Matter node identity, fabric credentials, endpoints and persistence to the installation. A household grant never authorizes a fabric operation. Matter commissioning and identity persistence require the Matter lane's end-to-end proof. |
| Home Assistant | Bind the native entry and device to the persistent household and installation source plus the canonical field key. Consume its authorized shared observation/export. Deduplicate discovery and existing HomeKit-derived entities for the same logical source by an explicit owner-approved migration. Keep the existing paired bridge identity and registry associations until that migration has been verified. The current native HA fixture is still a sandbox. |
| Agents and dashboard | Each request, history window, answer cache, credential, grant, audit, export and job is scoped to its authenticated household and installation. Keep local app origins separate per household; any future shared origin needs per-household cache/storage namespaces, cancellation of outstanding requests on switch, and verification of the returned household before showing an answer. No cross-home aggregation or implicit default membership. |

### Authorization contract

1. The production owner control plane authenticates the owner, checks active membership in the target household, confirms that home's enrolled bridge, and obtains explicit consent for one read scope. For remote access, prove the pinned issuer, client, audience/resource and enrolled bridge certificate. Account/household membership and per-client grants are checked server-side. Grant authority and local key generation belong to the owner context of that household.
2. The client explicitly selects one household. The grant lookup is by opaque credential fingerprint. The selected household must match the grant's registered household and installation. Resolve the canonical reader from that registration. Client arguments cannot override the installation, telemetry source, data path or bridge. Unknown, cross-home, expired or revoked grants deny before tool discovery or data access, with a uniform error. A stopped or unreachable household cannot fall back to another.
3. Separate `tank.read` (`tank_state`) from `flow.history` (`flow_events`), using the closed pilot's read scope mapping and Harv's actual MCP catalog schemas. History sharing requires separate consent given its greater potential to reveal routines. Even a series of tank reads can suggest household activity. A client must be offered only the granted tool and can invoke only that tool with its canonical input fields. No control tools, raw logs, private evidence paths, broad history access or implicit expansion when the catalog grows.
4. On every call and again before releasing a result, check the same active grant, household, bridge, client, scope and expiry. Production must also check local bridge consent independently and discard jobs and results on revoked membership, deadline expiry or connector disconnect. The destination comes from the authenticated registration. The remote-pilot signed-job contract and privacy gate remain the design baseline.
5. Grant revocation and rotation apply only to the selected household. Revoke the grant and its sessions/jobs and require fresh consent for a new grant. A restart, replica, restored backup or stale positive cache must never resurrect a revoked grant. Keep the existing per-grant, bridge and denied-request limits and bound queues. Partition any durable cache, store and retention policy by household, and keep authorization checks at both dispatch and response. Production audit records must be minimal, redacted and household-scoped, with verified-owner access and deletion under the privacy gate.

The proposed production boundary is described here in addition to the existing [remote pilot contract](docs/REMOTE-PILOT-15.md) and [privacy gate](docs/REMOTE-PILOT-PRIVACY.md).

## Source-only scaffold

[`packages/mcp/second-household.mjs`](packages/mcp/second-household.mjs) registers explicitly synthetic household, bridge and independent state bindings in a trusted test harness. Duplicate household identifiers, bridge identifiers and shared state objects fail registration. The factory delivers separate fixture-owner capabilities to the harness and a read-only client with `list` and `call` methods. Each registered owner capability issues or revokes grants only for its own reader. The harness stands in for authenticated enrollment and consent.

The opaque 256-bit bearer is generated at grant time and returned once. The in-memory index holds a digest, an expiry of five minutes, the exact tool and the registered reader. List and call both check the caller's explicit household selection against the authenticated grant. Invalid selectors, tokens, tools, arguments and clock rollback fail closed. Grant expiry and revocation are checked again after asynchronous history work. Returned data and tool schemas are copied for client isolation. Fixed auth trace fields contain no household ID, grant ID, token, arguments or readings.

Canonical `askTools` receives only the selected, pre-bound state and validated arguments. No new normalization, estimates, upstream requests or polling path is introduced. The fixture guard is an assertion made by the trusted harness. Genuine provenance, process/database/network isolation, account login, transport authentication, durable membership, quota enforcement and multi-replica revocation still need production implementation. The lab is intentionally isolated from Homebridge and the existing single-bridge remote pilot's entry points. The exact package inventory test explicitly excludes the module.

## Verified locally with synthetic data

Node 24.22.3 on Linux. Run `node --test test/second-household.test.mjs` after `npm ci --ignore-scripts`.

| Check | Result |
| --- | --- |
| Current and historic data | Two independent synthetic logger databases with the same timestamps produce 32% and 81% charge and distinct draw histories. Both answers equal direct canonical Harv reads. Interleaved authorized calls reach only the corresponding reader. Source database bytes are identical after the exercise. |
| Authorization | Each grant lists exactly its permitted tool. Missing/invalid credentials, another home's token, unknown/omitted selectors, scope substitution, extra routing arguments, all other catalog tools under a tank grant and control attempts deny before any read. Cross-home revoke attempts cannot revoke the other owner's grant. |
| Revocation, expiry and failure | In-flight historical replies are withheld after revocation or expiry. Another grant stays usable. Clock rollback denies access. A thrown reader failure yields a fixed error, and the second household remains readable. |
| Freshness and transport | A synthetic Native source and logger source age separately. A duplicate logger observation becomes stale even as Native advances. Valid zero gallons and missing temperature remain distinct. Newer logger data recovers. Native failure reports unavailable while the logger stays fresh. Agent reads never poll the Pod. |
| Isolation of returned objects and trace | Client mutation of returned schemas or answers cannot change the canonical objects. Structured allowed/denied auth outcomes carry only fixed fields. Tests check that generated tokens, grant identifiers, household labels and history arguments are absent from the trace. |
| Packaging | The staged-package inventory excludes the lab. Local npm pack succeeded. |

- All 6 new tests passed. The full `npm run test:coverage` run passed all 274 tests, including the existing disposable child-bridge and local/remote auth regressions. Coverage was 99.33% lines, 97.53% branches, 97.37% functions for the project and 100% for each measure in the lab module.
- All 10 synthetic canaries and both structured logging tests passed. Gitleaks 8.30.1, verified against the repository's Linux x64 digest, found zero leaks in the staged candidate diff, structured lifecycle and synthetic authorization log samples, and local npm archive.
- All 821 candidate documentation links passed. The consistency check on base main identified a missing `ICON-18-REPORT.md` link in the reports index. This lane adds its own report index entry. The existing icon-lane index diagnostic belongs to integration.

### 25-question release acceptance

The [MCP acceptance ledger](docs/HARVEST-POD-MCP-TEST-CASES.md) is the baseline. This lab positively verifies household-scoped answers for questions 1 and 8. All other catalog tools are denied under the tank grant. The following grades distinguish full local fixture coverage from the deliberately restricted shared read scope. The full suite passes on the branch, but no external agent or live household client was exercised by this lane.

| Questions | Base Harv candidate evidence | Multi-household lab |
| --- | --- | --- |
| 1 tank state, 8 flow events | Fixture; estimated draw duration and volume | Verified for two independent households, separate grants |
| 2 shower inference, 3 pump, 4 house calls, 10 health | Fixture | Outside granted scopes, denied |
| 5 recovery, 7 cost | Conditional on local paired exports | Outside granted scopes, denied |
| 6 energy report | Unavailable | Denied |
| 9 schedule | Partial; inferred observations and coverage, programmed schedule/reserve unknown | Denied |
| 11 recovery grade, 12 coast grade, 13 free cooling share, 14 shifting value, 15 compare periods | Absent as defined; comfort ledger has partial thermal coast evidence | Outside granted scopes |
| 16 anomaly scan, 17 carbon mix, 18 what-if, 19 away watch | Absent as defined; retrospective leak watch is narrower | Outside granted scopes |
| 20 morning brief, 21 drift check, 22 freeze guard, 23 guest ready | Absent as defined; comfort ledger and guest budget have partial local evidence | Outside granted scopes |
| 24 boost hot water, 25 set reserve | Gated and absent | Explicitly denied, no act path |

## Integration gates and rollback

Before a real second household can be enabled, stage two independently provisioned, disposable installs with identical synthetic Pod addresses and different telemetry. Demonstrate separate storage, key stores, history, local listeners, persistent bridge identities, enrollment, membership changes and revocation across process/replica restarts. Exercise cross-household request, replay, history, discovery, cache, queue, backup and logging attacks. Verify the stable first-house bridge remains paired and retains all six accessories after upgrade and reinstall. Confirm each Matter fabric and HA native entry consumes only its corresponding source with independent freshness and no duplicate poller. Those client checks require their respective release lanes. Privacy/legal/security and owner gates apply before any household enrollment. Remote relay enrollment stays closed until those gates are satisfied.

Roll back the staged lab by reverting this branch's changes. For later deployment, disable second-house enrollment and revoke that household's grants, retaining the first installation's configuration, history, pairing and identity. Restore only validated first-house data within its own storage boundary and verify that revoked grants stay revoked.

No package version change, live household access, pairing change, control action or release publication was performed.
