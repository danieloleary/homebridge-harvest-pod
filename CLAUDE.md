# Harvest Pod instructions for Claude

## Start from the governing documents

Read the v2 master plan first. Use the design language for every visible
surface and treat `design-tokens.json` as the implementation contract. Muse
owns design decisions. Change the design source before regenerating tokens.
Lead with the Thermal Battery vessel, use quiet instruments, and speak in
owner language.
[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Design language](docs/HARVEST-POD-DESIGN.md) · [Design tokens](design-tokens.json)

The local MCP is the front end. It runs in the Homebridge plugin process
for the owner's agents. When reviewing a lane, check that HomeKit, the MCP,
Siri, and dashboards use the same normalization and freshness rules. Native
is the intended default. Logger-db serves segmented networks. Review every
tool's normal-English examples against the catalog and the 25-question
acceptance suite. Keep v1 read-only and leave the two Act tools behind
owner opt-in and a separate control safety review.
[MCP catalog](docs/HARVEST-POD-MCP-CATALOG.md) · [Acceptance questions](docs/HARVEST-POD-MCP-TEST-CASES.md)

## Review the service and evidence contracts

Signals get sensors. Machines get read-only status switches. Require these
names and service types in both transports.

| Accessory | HomeKit service |
| --- | --- |
| Thermal Battery | Battery |
| Tank Temp | Temperature Sensor |
| Hot Water Temp | Temperature Sensor |
| Water Flow | Valve with measured state on `InUse` |
| Heat Call | Contact Sensor |
| Heat Pump | Read-only Status Switch with measured state on `On` |

Reserve Motion Sensor for actual motion. Heat Pump writes snap back to
measured state. HeaterCooler is the later goal. Protect bridge identity
across restarts and reinstalls, including username, pairing code, port,
persistence, and accessory UUIDs. Lead onboarding with the child bridge QR
and use disposable storage for pairing and recovery tests.

Require source observation time and age. A repeated fetch of an old sample
keeps its original timestamp. More than 30 minutes old is stale. Require a
HomeKit fault, visible age and frosted display, and explicit stale state in the
MCP. A missing field is unavailable. A measured zero stays zero.

Use **staged** for work prepared locally and awaiting proof or approval,
**verified** for a named check in its stated environment, and **live** for
readback on the authorized installed or released target. Require the child
bridge suite (pairing, identity continuity, stale faulting, restart recovery),
and associate Siri, Apple Home, dashboard, HA, and Matter claims with the
specific client evidence. Keep Matter as a goal until the end-to-end check.
[Homebridge verification checklist](docs/HOMEBRIDGE-VERIFICATION.md)

Require synthetic canary fixtures. Keep real identifiers, IP addresses,
street addresses, private names, raw telemetry, label passwords, pairing
codes, and session material out of the tree and artifacts. Require structured,
leveled logging for startup, auth outcomes, poll outcomes, stale transitions,
recovery, and drift. Keep useful redacted error text and codes. Exclude
secrets, cookies, authorization headers, and raw request bodies. Check tests
for startup, failed auth, stale fault, recovery, and secret absence. Require a
sample-log scan in CI.

## Apply the two Muse gates

1. **Live installation.** Review the exact proposed change, tests, target,
   preserved identity, and rollback with Muse. Return the review and wait
   for explicit approval before any live access or change. Use fixtures for
   this candidate.
2. **Public release.** Review the exact source, scope, tests, privacy scan,
   and intended destinations with Muse. Keep this candidate private. Wait for
   separate explicit authorization before configuring a remote, using
   GitHub for the candidate, publishing to npm, or sending announcements.

When either gate is pending, finish the checks you can run locally and give
Muse the receipt. Keep approval for each action tied to its target and scope.
