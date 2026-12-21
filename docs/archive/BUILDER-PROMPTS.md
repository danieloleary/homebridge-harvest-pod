---
title: "Archived Harvest Pod builder prompts | Harv"
description: "Historical prototype prompts that precede the current Harvest Pod MCP tool catalog and owner guides."
---

# Archived Harvest Pod starter prompts

These prototype prompts predate the current tool catalog. Use the
[owner index](../index.md) for setup and current references.

Attach the [API census](../API-CENSUS.md), [OpenAPI draft](../openapi.yaml), and
[accessory presentation](../ACCESSORY-PRESENTATION.md) before using these prompts.
These archived prompts describe earlier designs. Follow the [current MCP catalog](../HARVEST-POD-MCP-CATALOG.md) for probe identities and the charge calculation.

Use synthetic data for the staged candidate. Review the
[design language](../HARVEST-POD-DESIGN.md) and the [Muse gates](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/AGENTS.md#muse-gates)
before proposing a live or public action.

## Lovable

> Build a private preview of a Harvest Pod dashboard from synthetic fixtures.
> Show tank charge, tank supply and mixed hot-water temperatures, domestic and
> circulation flow, heat request, and heat-pump activity. Add an observation
> timestamp and distinct empty, stale, and unavailable states. Include a detail
> card for a vendor energy report, reserve, or rate only when that data is
> available. Use the vocabulary in the presentation spec. Accept a local
> adapter that supplies normalized data. Keep credentials, local hostnames,
> household telemetry, and Pod access outside the web preview. Verify the
> layout with active, idle, stale, and partially supported fixtures.

## Claude

> Build a read-only summary over the local Harvest MCP tools once installed.
> Use system_health, tank_state, hot_water_now, and heat_pump_state. Identify
> the source, units, and observation time. If a logger DB is configured,
> offer a bounded UTC interval via flow_events. Request energy usage when
> capability evidence is present. A stale measurement stays stale, zero stays zero, and
> an unavailable vendor report stays unavailable. Keep every observation
> local. Use synthetic test responses for the summary examples.

## Codex

> Implement or review a change in the shared Harvest transport and run it
> against a loopback fake Pod or a disposable SQLite fixture. Follow the
> observed request contract and scope each read to the relevant operation.
> Keep app-only routes gated by response evidence. Reuse the same normalized
> telemetry in Homebridge and MCP. Check the six accessory UUIDs, final
> service identities, stale and missing fields, and unknown firmware. Test
> denied reads, error redaction and recovery. Record the
> test outputs and scan the proposed source and tarball. Hand the local
> candidate and receipts to Muse for review.
