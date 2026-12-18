---
title: Harvest Pod for Homebridge
---

<header style="text-align: center">
  <img src="images/logo.svg" alt="Harvest Pod logo" width="120" height="120" style="margin-inline: auto">
  <h1>Harvest Pod for Homebridge</h1>
  <p>Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
  <p style="font-size: 0.875rem">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <span style="white-space: nowrap">O'Leary Good, LLC</span></p>
</header>

Harvest Pod for Homebridge v1.4.2 · 20 read-only MCP tools

Ask your local agent about the Thermal Battery through the Model Context
Protocol (MCP). The dashboard and HomeKit use the same readings. Harv
can’t change the Pod or thermostat.

**The unofficial UI for Harvest: HARV.**

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Try a bath or shower estimate without connecting your Pod.

![Thermal Battery vessel showing a synthetic 32 percent charge](images/thermal-battery.png)

*Dashboard preview with synthetic data.*

[Set up and pair in Homebridge](https://github.com/danieloleary/homebridge-harvest-pod#setup) · [Agent documentation index](llms.txt)

## Guides and specifications

- [Connect your agent or set up a Shortcut](CONNECT-YOUR-AGENT.md). Native Siri answers and spoken Shortcut delivery remain unverified.
- [Home Assistant](HOME-ASSISTANT.md) documents the disposable pairing test and limits of the evidence.
- [Meet Harv](meet-harv.md)
- [Companion app design](app-design.md)
- [Master plan](HARVEST-POD-MASTER-PLAN.md) and [design language](HARVEST-POD-DESIGN.md)
- [MCP tool catalog](HARVEST-POD-MCP-CATALOG.md) and [25 acceptance questions](HARVEST-POD-MCP-TEST-CASES.md)
- [API census](API-CENSUS.md) and [OpenAPI specification](openapi.yaml)
- [HomeKit accessory mapping](ACCESSORY-PRESENTATION.md) and [Homebridge verification checklist](HOMEBRIDGE-VERIFICATION.md)
- [Builder prompts](BUILDER-PROMPTS.md), [paired analysis](PAIRED-ANALYSIS.md), and [scorecard](SCORECARD.md)
- [Maintenance](MAINTENANCE.md) and [engineering reports](reports/index.md)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
