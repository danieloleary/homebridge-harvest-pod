---
title: "Home Assistant proof for Harvest Pod v1.4.1 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Home Assistant proof for Harvest Pod v1.4.1”."
---

# Home Assistant proof for Harvest Pod v1.4.1

Branch `ha-proof-14` starts at fetched `origin/main`,
`f7e92b3be007e52e942fbe36153a85b69d0f39b9`.
The candidate adds a disposable runner and owner evidence.
[Owner guide](../../../docs/HOME-ASSISTANT.md) · [Fixture runner](../../../scripts/ha-proof/run.sh)

## Environment

- Home Assistant Core 2026.12.1 Container on Linux, image digest
  `sha256:fabc5f84d03dec802ed41cf744f6b66440d5b02a93ab5760d30e6b18d0abd630`.
- Homebridge 2.5.1, Node 24.22.3, Harvest Pod 1.4.1 staged from the checkout.
  The child bridge read a synthetic logger database. The fixture writer
  supplied observations and the bridge retained the product's 300-second
  poll interval.
- The containers shared an internal Docker network namespace. The actual
  HA `homekit_controller` integration discovered the unpaired child via
  Zeroconf and completed HAP pairing with a generated code. The runner
  queried HA's entity registry and state APIs with a disposable HA owner
  account. The setup uses no installer login.

## Home Assistant observations

On 2026-12-17, Home Assistant paired at 23:04:26 UTC and read the
22:50:53 UTC source sample. The six instruments produced seven measurement
entities because both Battery services were enabled diagnostics. The owner
guide records every measurement entity, its class and initial value.
Five separate Problem diagnostics were Off while fresh. HA also
registered Identify buttons.

The two switch service calls ran with draw and pump power still active.
This is what the HA state API returned.

| Entity | Before turn-off | Immediately after | Three seconds later |
| --- | --- | --- | --- |
| `switch.water_flow` | On, `in_use: true` | Off, `in_use: true` | Off, `in_use: true` |
| `switch.heat_pump` | On | Off | On |

The bridge emitted `stale_fault` at 23:05:53.754 UTC. HA still held all
seven last values at 23:06:06 UTC, with all five Problem diagnostics On.
At 23:06:18 UTC, after reloading the integration against the same stale
source row, all seven measurement entities were `unavailable`. The five
Problem diagnostics were still On.

The newer sample was recorded at 23:06:18.627 UTC. The scheduled bridge
poll reported recovery at 23:09:24.832 UTC, 300 seconds after its first
successful poll. By 23:09:59 UTC the tank was 60 °C, hot water was 43.3 °C,
Water Flow was Off with `in_use: false`, Heat Call and Heat Pump were Off,
and the five Problem diagnostics had cleared. Both battery sensors were
still `unavailable` at that readback. At 23:10:17 UTC, both showed 44% and
all seven measurement entities had their original IDs. Recovery took no
further HA reload, bridge restart, or re-pairing.

## Gates

- `npm run test:coverage` passed 173 tests with 97.85% line, 96.67% branch,
  and 95.13% function coverage. The suite checks the 20 MCP tool names
  against the catalog, the Native polling floor, and paired HAP identity
  across restart and reinstall. The HAP test also covers stale measurement
  read failures and recovery.
- The loopback privacy check passed. `npm run test:canary` passed nine
  checks with a generated read-only logger fixture.
- Documentation links passed validation. Local packaging included the
  updated guide. Gitleaks 8.30.1 found no leaks in fetched history, the
  staged candidate, the fixture and HA evidence logs, or the package.
- The successful runner exited with status 0. Its containers, volumes,
  and network were gone on readback.

## Scope

This is evidence from a synthetic logger-backed child bridge and one
version of Home Assistant Core. The HA frontend, Glance card layout,
Apple Home, Siri, Matter, and household or routed network setups remain
unverified by this run. Reverting the branch commit removes the runner
and this evidence.
