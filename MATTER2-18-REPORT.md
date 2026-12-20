# Harv 2.0 · Matter lane 18

**Staged for Dan's December 19, 2026 ship target.** Base main `4e59467`
(Homebridge 1.6.5), branch `matter2-18`. All observations, identities,
authorizations and test clients in this report are synthetic. Scope is
Matter, native Home Assistant (HA), and household isolation. The product
remains read-only.

## Release decision

Matter is the planned 2.0 headline. The adapter contract and local fixture
proof are staged. Commissioning, multi-admin, retained Matter fabrics,
controller display and the full read-only endpoint mapping still require
end-to-end evidence. The existing Apple Home route stays available with its
original identity. Native HA remains a synthetic sandbox until the cache
transport, authentication and client migration gates below pass.

The implementation follows the [v2 master plan](docs/HARVEST-POD-MASTER-PLAN.md),
[design language](docs/HARVEST-POD-DESIGN.md) and
[verification checklist](docs/HOMEBRIDGE-VERIFICATION.md).
The canonical Harv instruments lead with Thermal Battery. No new artwork,
theme, accessory naming or owner-facing release claims are introduced.

## Design

### One observation, three local projections

```text
                     Household-local boundary
              Native GETs OR logger-db read-only
                             |
                   existing shared poller
                             |
                       podState.read()
                 /            |           \
       HAP + MCP + Harv    Matter       native HA
       existing readers    adapter      minimal cache
```

Use the existing Homebridge child process and its shared poller. A native
cycle starts at least 300 seconds after the previous cycle started. A
segmented installation chooses logger-db as its sole source. Matter and
native HA consume normalized measurements from the same state as HomeKit,
MCP, Siri and Harv. They never initiate a Pod read, choose a fallback
transport, redo model calculations or infer heat from another sensor.

[The sandbox](packages/homebridge/matter2-sandbox.mjs) produces a minimal
versioned cache for HA and a Matter endpoint read model from one
`podState.read()` call. It includes the stable installation ID, schema
version, source, status, source observation time and the seven selected
measurements. It preserves valid zero and false. A missing signal remains
unavailable individually. Stale, dead and withdrawn coverage carry
provenance with no measurements. No history, property data, rates,
configuration, addresses, keys or control interface are exported.

The native HA component validates the schema, synthetic marker, bound
installation, source and matching observation timestamp. Its coordinator
uses the existing five-minute cache read and source-time expiry just after
15 minutes. The synthetic kWh field appears only in the HA fixture. There
is no production cumulative energy reading.

For the real, local cache transport, persist an opaque installation ID at
enrollment and bind the authorized consumer to it. Export a complete
immutable frame atomically from each successful poll, coverage withdrawal,
expiry and recovery using the existing scheduler. Use monotonically
increasing publication generations across restart and source switch to
reject delayed and replayed frames, while forwarding canonical clock
reset/coverage decisions. A frame's observation timestamp never advances
on delivery or duplicate. Restrict any same-host file to the enrolled
consumer with atomic replacement and private storage. For HA on another
machine, provide a narrowly scoped authenticated local read endpoint and
state-change notification, with bounded retry, no shared household keys
and no direct Pod access. HA should withdraw values on channel loss and
source expiry independently of refresh. Measure the delivery lag and
failure window in disposable HA. The current file-reader scaffold can lag
a coverage change until its next cache read.

### Matter and upgrade identity

Homebridge 2.5.1 already ships matter.js 0.18.1 and exposes
`api.matter` for enabled dynamic platforms. Use that API for the first
native Matter route. It owns commissioning, fabric storage and persisted
endpoint numbering. Its API explicitly advises plugins to avoid a second
copy of matter.js. The sandbox includes candidate endpoint slots and a
registration plan using the installed SDK's TemperatureSensor device type.
The logical slots are stable application identifiers. The SDK assigns
wire endpoint IDs. Persist and reuse the Matter accessory UUID derived
from the enrolled installation ID and the existing instrument key.
Register the same UUID on every launch, including cached Matter
accessories. Use state updates for measurements, never unregister and
re-register for freshness.

| Instrument | Logical slot | Proposed Matter mapping and remaining constraint |
| --- | ---: | --- |
| Thermal Battery | 2 | Investigate Water Heater Management TankPercentage (approximate hot water level). Validate equivalence to Harv's thermal charge and nullable or unreachable semantics. Water Heater also exposes operating controls, so withhold until read-only behavior is proven. |
| Tank Temp | 3 | TemperatureSensor, TemperatureMeasurement.MeasuredValue in hundredths of °C. Null for unavailable. Registration plan prepared. |
| Hot Water Temp | 4 | TemperatureSensor, TemperatureMeasurement.MeasuredValue in hundredths of °C. Null for unavailable. Registration plan prepared. |
| Water Flow | 5 | Investigate Flow Measurement using the canonical measured flow rate and standardized units. Keep measured active as HA binary activity. No valve actuator. |
| Heat Call | 6 | Investigate ContactSensor BooleanState for the actual call-for-heat measurement. Verify polarity, labeling and stale fault behavior on controllers. |
| Heat Pump | 7 | Investigate a conforming measured activity or electrical measurement device. Preserve measured running separately from watts. No OnOff actuator or motion semantics. |

The installed API has no general read callback and some controller writes
change cached Matter state without a plugin handler. Registration may
partially succeed while resolving its promise. Therefore push value and
availability changes through a serialized update queue on poll, expiry,
failure and recovery. Verify null temperature attributes in real clients.
For nonnullable attributes require a proven unavailable mechanism without
removing or renumbering endpoints. Refuse or omit controllable device
types until commands and direct attribute writes have been demonstrated
to be harmless and client state remains measured. Charge stays central
on Harv and existing HomeKit/HA throughout. The SDK registration plan
constructs only the two nullable, read-only temperature devices.

Preserve the exact existing child bridge username, PIN, port, persist
directory, accessory cache, plugin/platform names and UUID derivations
(including existing Battery services). Enabling Matter after upgrade is an
additional commissioning path, using SDK-managed Matter state in a separate
store. An existing HAP pairing remains usable throughout. A separate
Matter QR joins a new fabric. Retain fabric credentials and SDK endpoint
cache as opaque private state across restart, reinstall and upgrade.
Never derive Matter credentials from HAP secrets or rotate identities on
transport changes. Disable the Matter path on rollback while retaining its
store for an approved later re-enable. Preserve installed HAP configuration
and storage. Verify the SDK's disable/re-enable behavior before owner use.

### Native HA cutover without duplicate truth

Use the [native HA sandbox](custom_components/harvest_pod/manifest.json)
as the eventual HA-first route. One config entry and one device per enrolled
installation, with unique entity IDs derived from the installation ID and
stable field keys. Native HA represents six instruments plus Heat Pump
Power with sensors and binary sensors. A measured status exposes no
service that can change Pod state. The existing synthetic entry and entity
IDs remain stable across reload and source changes. A second house's cache
is refused even if its schema and timestamps are valid.

In a disposable HA instance, confirm native readings and source age first.
Choose one HA ingress per installation: native Harv, legacy HomeKit
Device, or Matter import. Disable duplicate Harv entities from the other
ingresses and migrate affected automations to the selected entities after
comparison, preserving registry IDs where applicable. Leave Apple Home
pairing intact. This requires owner confirmation on a real HA installation
because HA cannot reliably identify the same physical device across
unrelated HAP, Matter and custom-integration registries. Test discovery and
duplicate suppression for native enrollment, unload/reload, restart,
source switch, offline, expiry and recovery. Retain a reversible HA entity
mapping before the cutover.

### Second household authorization

The boundary is the household's enrolled installation. Provision one
poller, one installation identity, separate state/storage and a distinct
Matter node per household. A Matter fabric or endpoint number alone is
insufficient as an identity across nodes. Bind a verified CASE session's
fabric/root identity, node identity and subject to the local installation
and explicit owner-approved access. Use Matter ACL View for read-only
consumers and restrict commissioning/admin authority to the household's
owner; a second authorized fabric for the same home is explicit
multi-admin enrollment. Never enroll another household on that node.
No cross-home discovery, aggregate listing or fallback to another home
when the requested one is offline.

For native HA, bind the authenticated consumer to the same installation
ID with a dedicated revocable read grant. Existing household PWA keys
cover one installation's limited tank view and do not grant native HA,
Matter, another home or owner scope. Validate the audience, installation,
operation and current grant before any state access, including discovery,
subscriptions and reconnect. Authorize each subscription's updates and
terminate them on revocation. Scope cache keys by installation and
audience. Isolate persistence, grants and audit/rate limits; logs carry
only structured outcome, scope and safe error codes. Never put a fabric
secret, session, pairing payload or telemetry into logs.

The lab uses process-local opaque capabilities issued by trusted fixture
enrollment to exercise these decisions. This is an authorization model
with a test harness trust boundary. CASE authentication, ACL enforcement,
HA transport authentication, durable enrollment and revocation of actual
sessions remain release gates. The fixture takes separate canonical native
and logger-db states, so tests can distinguish the two houses while
exercising both supported transports.

## Verification and ship gates

The repository changes are deliberately limited to the experimental adapter
and existing HA fixture path, focused tests and this report. The reviewed
npm inventory excludes the experimental adapter. The Homebridge entry
point has no registration or configuration path to it. The only way to
run the scaffold is the synthetic test harness.

Run from the repository root:

```sh
npm ci --ignore-scripts
node --test test/matter2.test.mjs
npm run test:coverage
python -B tests/ha/proof.py
npm run check:consistency
npm run check:docs
```

Use a disposable environment containing Home Assistant Core 2024.12.5 for
the Python proof. The local HA harness reads a synthetic versioned frame.

Local Linux verification on Node 24.22.3 and Python 3.12.14:

- Full repository coverage suite passed, 270 of 270 tests, including all
  25 acceptance questions. Coverage was 99.33% lines and 97.49% branches.
  The Matter scaffold reached 100% lines and 97.87% branches.
- Native HA proof passed on HA Core 2024.12.5 with disposable storage.
- Documentation check passed all 821 candidate links.
- Consistency check reported one inherited diagnostic, the missing
  ICON-18 report-index entry on main. The Matter lane's report-index
  entry is present. Coordinate the remaining entry with the icon lane.
- Gitleaks 8.30.1 found zero leaks in the staged candidate, structured
  fixture log, full suite log and HA proof output. An additional pattern
  scan found zero pairing PINs, pairing URIs, MAC addresses, owner or
  household key values, and non-loopback IPv4 addresses. The two loopback
  references are the synthetic fake Pod in the HA snapshot generator.

| Gate | Status and required receipt |
| --- | --- |
| Shared truth and two-household authorization | Verified in synthetic Node tests. One state per installation, two audiences, explicit multi-admin enrollment, forgery, cross-house/cross-audience and command denial before state access, revocation, disjoint readings and no extra upstream reads. |
| Stable Matter candidate identity | Verified in synthetic Node tests. Six logical endpoint slots and two real SDK temperature device descriptors, unique per installation, retain UUIDs through stale and adapter reconstruction. |
| Native HA registry and freshness | Verified in disposable HA Core 2024.12.5. Eight synthetic entities, duplicate entry refusal, source and identity/schema rejection, zero versus unknown, expiry/recovery, source change, registry IDs across reload and unload, safe sample logs. |
| Legacy HAP regression | Verified in the existing disposable child-bridge software pairing test. QR setup, restart/reinstall, stale fault/recovery, logger source rollback and accessory/service IDs passed. |
| Matter end to end | Staged. Commission a separate disposable Matter-enabled child using a real controller. Capture pairing success, cluster/attribute inventory and identities, stale/failure/recovery and zero, attempted writes/invokes, Matter persistence on restart/reinstall/re-enable, rollback and original HAP pairing with unchanged identities. Do this with Apple Home and HA Matter where supported, recording client versions. |
| Native HA production and no duplicate ingress | Staged. Prove authenticated atomic cache delivery, admission/discovery and entry migration, duplicate suppression, clock reset and replay, current HA release, restart and offline, and compare entities against canonical state. |
| Second household and multi-admin end to end | Staged. Two isolated test nodes and registries with independent authority, valid same-home second fabric, cross-house discovery/read/subscribe/command denial, forged subject denial, revocation and no log leaks. |
| Live/public gates | Staged for Muse. Requires separate explicit owner approval and client evidence for each live test and publication action. |

Rollback for this branch is to discard its synthetic harness and revert the
branch changes. There is no live Matter registration, new pairing material,
owner configuration change, release version change, distribution action or
HACS submission in this lane.
