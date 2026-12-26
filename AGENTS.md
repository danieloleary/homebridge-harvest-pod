# Harvest Pod agent instructions

## Authority

The v2 master plan governs product scope and release acceptance. The design
language governs every surface. Muse owns design changes. Edit the design
source first and derive `design-tokens.json` from it. The tokens are the rule
for color, type, spacing, motion, and stale states. Lead with the Thermal
Battery vessel, quiet instruments, and owner language.
[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Design language](docs/HARVEST-POD-DESIGN.md) · [Design tokens](design-tokens.json)

The MCP is the primary product surface. Host it in the Homebridge plugin
process for the owner's local agents. Share one read-only telemetry model
across MCP, HomeKit, Siri, and dashboards. Native is the intended default.
Logger-db is the supported design for segmented networks. Use the catalog's
human utterances in tool definitions and grade the build against all 25
questions. Keep v1 read-only. The two Act tools require opt-in and a separate
control safety review.
[MCP catalog](docs/HARVEST-POD-MCP-CATALOG.md) · [Acceptance questions](docs/HARVEST-POD-MCP-TEST-CASES.md)

## Services and freshness

Signals get sensors. Machines get read-only status switches. Use these exact
accessory names and service types across both transports.

| Accessory | HomeKit service |
| --- | --- |
| Thermal Battery | Battery |
| Tank Temp | Temperature Sensor |
| Hot Water Temp | Temperature Sensor |
| Water Flow | Valve with measured state on `InUse` |
| Heat Call | Contact Sensor |
| Heat Pump | Read-only Status Switch with measured state on `On` |

Keep state out of accessory names and reserve Motion Sensor for actual motion.
Heat Pump writes snap back to the measured state. HeaterCooler is the later
design goal. Preserve the child bridge username, pairing code, port, persistence,
and accessory UUIDs across restarts and reinstalls. Use separate storage for
tests and lead onboarding with the child bridge QR.

Age data from its source observation. A duplicate or a successful poll never
refreshes that age. More than 30 minutes old is stale. Fault HomeKit reads,
frost the display while labeling age, and carry source and observation time to
agents. Preserve unavailable fields and valid zeroes as distinct states.

## Evidence and privacy

- **staged** means prepared locally and awaiting the relevant proof or approval.
- **verified** means a named check passed in its stated environment.
- **live** means read back on the authorized installed or released target.

Use synthetic canary fixtures everywhere in the repository. Keep real
identifiers, IP addresses, street addresses, names tied to installations,
household telemetry, label passwords, pairing codes, and session material
outside source, docs, screenshots, fixtures, and artifacts. Scan the candidate
and sample logs before gate review.

Write structured, leveled logs for startup, auth outcomes, poll outcomes,
stale transitions, recovery, and drift. Preserve useful error messages and
codes after redacting sensitive fields. Never log passwords, pairing
material, cookies, session tokens, authorization headers, or raw request
bodies. Test startup, failed auth, stale fault, and recovery log lines and
their cleanliness. Scan sample logs in CI.

Before release, prove QR pairing, identity persistence across restarts and
reinstalls, stale faulting, and restart recovery on a disposable child bridge.
Record Apple Home, Siri, dashboard, and Home Assistant results only with
client evidence. Treat Matter routes as goals until each path works end to end.
[Homebridge verification checklist](docs/HOMEBRIDGE-VERIFICATION.md)

## Muse gates

1. **Live installation.** Hand Muse the exact change, local proof, identity
   and rollback plan, and requested live target. Wait for separate explicit
   owner approval before changing a live install, Homebridge config, pairing
   state, or service. This candidate uses fixture reads only.
2. **Public release.** Hand Muse the exact candidate, test evidence, and
   privacy scan for review. Wait for separate explicit approval for each
   public action. This candidate stays private. Git remotes, GitHub actions,
   npm publication, and external announcements require separate authorization.

Draft maintenance changes and issue replies locally. Evidence or approval
for one gate grants no authority at the other.
