---
title: Harvest Pod for Homebridge
---

<header style="text-align: center">
  <img src="images/logo.svg" alt="Harvest Pod logo" width="120" height="120" style="margin-inline: auto">
  <h1>Harvest Pod for Homebridge</h1>
  <p>Check your hot water in Apple Home. Now at v1.3.0: one honest reserve budget, safety bounds, scoped household key, Home Assistant and agent-connect guides.</p>
  <p style="font-size: 0.875rem">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <span style="white-space: nowrap">O'Leary Good, LLC</span></p>
</header>

Ask a local agent about your Thermal Battery through the Model Context
Protocol (MCP). The Homebridge child bridge, dashboard, and Siri Shortcuts
use the same read-only telemetry.

![Thermal Battery vessel showing a synthetic 32 percent charge](images/thermal-battery.png)

*Dashboard preview with synthetic data.*

[Live demo](demo.html) · [Install and pair in Homebridge](https://github.com/danieloleary/homebridge-harvest-pod#install-harvest-pod) · [Agent documentation index](llms.txt)

## Guides and specifications

- [Meet Harv](meet-harv.md)
- [Companion app design](app-design.md)
- [Master plan](HARVEST-POD-MASTER-PLAN.md) and [design language](HARVEST-POD-DESIGN.md)
- [MCP tool catalog](HARVEST-POD-MCP-CATALOG.md) and [25 acceptance questions](HARVEST-POD-MCP-TEST-CASES.md)
- [API census](API-CENSUS.md) and [OpenAPI specification](openapi.yaml)
- [HomeKit accessory mapping](ACCESSORY-PRESENTATION.md) and [Homebridge verification checklist](HOMEBRIDGE-VERIFICATION.md)
- [Builder prompts](BUILDER-PROMPTS.md), [paired analysis](PAIRED-ANALYSIS.md), and [scorecard](SCORECARD.md)
- [Maintenance](MAINTENANCE.md)
