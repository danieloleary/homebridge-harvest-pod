---
title: "Harvest Pod for Homebridge | Harv"
description: "Monitor Harvest Pod charge, hot water and heating with Harv, an unofficial read-only Homebridge integration for Apple Home, a local dashboard and MCP agents."
software: true
faq:
  - question: "What is Harv for Harvest Pod?"
    answer: "Harv is an unofficial, read-only Harvest Pod integration for Homebridge. It brings thermal battery charge, temperatures and measured equipment state to Apple Home, a local dashboard and local agents through the Model Context Protocol (MCP)."
  - question: "Can Harv control the Harvest Pod or thermostat?"
    answer: "Harv reads the system. It cannot change the Pod, thermostat, heat pump or water flow."
  - question: "How does Harv handle stale readings?"
    answer: "Harv ages readings from the source observation time. After 15 minutes, HomeKit reports a fault and the dashboard marks readings stale. At one hour the dashboard hides expired readings."
  - question: "Can Siri tell me how much hot water is left?"
    answer: "Native Siri answers are unverified. A local household-key Shortcut can read a sentence from Harv. Spoken delivery still needs client verification."
---

<header style="text-align: center">
  <img src="images/logo.svg" alt="Harvest Pod logo" width="120" height="120" style="margin-inline: auto">
  <h1>Harvest Pod for Homebridge</h1>
  <p>Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
  <p style="font-size: 0.875rem">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <span style="white-space: nowrap">O'Leary Good, LLC</span></p>
</header>

Harvest Pod for Homebridge v1.5.6 · 20 read-only MCP tools

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod.
Ask your local agent about the Thermal Battery through the Model Context
Protocol (MCP), check the local dashboard or see the same readings in
Apple Home (HomeKit). Harv can’t change the Pod or thermostat.

**The unofficial UI for Harvest: HARV.**

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Both demos use synthetic examples. Keep your address and keys private.

![Thermal Battery vessel showing a synthetic 32 percent charge](images/thermal-battery.png)

*Synthetic dashboard capture from a [logger fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/TOKENS-REPORT.md). The slider uses separate example settings.*

[Install and pair in Homebridge](https://github.com/danieloleary/homebridge-harvest-pod#setup) · [Connect your local agent](CONNECT-YOUR-AGENT.md) · [Agent documentation index](llms.txt)

## For owners

- [Start with the child bridge QR and walk through recovery](PAIRED-WALKTHROUGH.md). The illustrations use synthetic data.
- [Understand the six Apple Home accessories](ACCESSORY-PRESENTATION.md) and [check safety limits or missing readings](SAFETY-AND-FAILURE-MODES.md).
- [Connect a local agent, a Shortcut or the home-screen app](CONNECT-YOUR-AGENT.md). Native Siri answers and spoken Shortcut delivery still need client evidence.
- Home Assistant Core 2026.12.1 retained stale readings in a synthetic plugin 1.4.1 test. Moving an Apple Home pairing can disrupt rooms and automations. [Review the disposable test](HOME-ASSISTANT.md) before using an unpaired bridge.
- [Troubleshoot readings after an update](FIRMWARE-API-BREAKAGE.md) without resetting pairing.
- [Add an optional thermostat or utility export](PAIRED-ANALYSIS.md).

## What the evidence covers

The [tool catalog](HARVEST-POD-MCP-CATALOG.md) separates shipped reads from
proposals. The [25 questions](HARVEST-POD-MCP-TEST-CASES.md) include future
work. [Engineering reports](reports/index.md) describe specific builds.
The [remote pilot](REMOTE-PILOT-15.md) uses synthetic fixtures only.
[Privacy review](REMOTE-PILOT-PRIVACY.md) remains open and enrollment is closed.

## For contributors

- [Master plan](HARVEST-POD-MASTER-PLAN.md), [design language](HARVEST-POD-DESIGN.md), [app design](app-design.md) and [Meet Harv](meet-harv.md)
- [API census](API-CENSUS.md) and [OpenAPI specification](openapi.yaml)
- [Maintenance](MAINTENANCE.md) and [scorecard definitions](SCORECARD.md)

## Archive

- [Historical Homebridge checks](HOMEBRIDGE-VERIFICATION.md) apply only to the build named there.
- [Early builder prompts](archive/BUILDER-PROMPTS.md) record prototype ideas.

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
