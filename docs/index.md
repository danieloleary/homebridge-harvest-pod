---
title: "Harvest Pod for Homebridge | Ask Harv about hot water"
description: "Check your thermal battery’s charge in Apple Home or ask Harv how much hot water is left. Harv is a read-only Homebridge plugin for the Harvest Pod."
software: true
faq:
  - question: "What is Harv for Harvest Pod?"
    answer: "Harv is an unofficial, read-only Harvest Pod integration for Homebridge. Check your thermal battery’s charge, temperatures and equipment status in Apple Home or on the local dashboard. You can also ask a local agent using the Model Context Protocol (MCP)."
  - question: "Can Harv control the Harvest Pod or thermostat?"
    answer: "Harv is read-only. There’s no boost button. Harv cannot change the Pod, thermostat, heat pump or water flow."
  - question: "Which password do I need to connect my Harvest Pod?"
    answer: "Use a Pod app password for Direct to Pod on firmware 2.5.24. On a segmented network, your logger handles login. If it reads the password from Homebridge, open My logger uses a password from Homebridge under From a logger file, enter the Pod app password and save once. Otherwise, set it in the logger."
  - question: "How often does Harv check for new readings?"
    answer: "Harv waits at least five minutes (300 seconds) between scheduled cycles and backs off after failures. Reading the same observation again does not make it fresh."
  - question: "How does Harv handle stale readings?"
    answer: "When the source observation is more than 30 minutes old, HomeKit reports a fault and Harv marks the reading stale. Harv waits for fresh data before estimating capacity or refill time. At one hour the dashboard hides expired readings."
  - question: "Can Thermal Battery charge exceed 100%?"
    answer: "Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity."
  - question: "Does Harv support HomeKit and Matter?"
    answer: "Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification."
  - question: "Can Siri tell me how much hot water is left?"
    answer: "Native Siri can’t count baths. For an estimate, check the Harv app or ask your local agent."
---

<section class="site-hero" aria-labelledby="hero-title">
  <div>
    <h1 id="hero-title">Your thermal battery, beautifully visible.</h1>
    <p>Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
    <a class="action" href="https://github.com/danieloleary/homebridge-harvest-pod#install">Install in Homebridge</a>
  </div>
  <figure>
    <a href="https://danieloleary.github.io/homebridge-harvest-pod/meet-harv.html"><img src="images/harv/harv.png" width="800" height="375" alt="Harv, smiling glass tank with a wheat sprout"></a>
    <figcaption>Harv, the original Thermal Battery helper. Try a synthetic snapshot in the demo.</figcaption>
  </figure>
</section>

Harvest Pod for Homebridge v2.3.6 · 23 read-only MCP tools

**The unofficial UI for Harvest: Harv.**

Your Harvest system is a thermal battery. It stores cheap energy overnight
as heat in a water tank. Your house runs on that stored energy for heating
and hot water.

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod.
Ask your local agent how much hot water is left using the Model Context
Protocol (MCP), check the local dashboard or see the same readings in
Apple Home (HomeKit) through a Homebridge child bridge using the HomeKit Accessory Protocol (HAP). Harv can’t change the Pod or thermostat. There’s no boost button.

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Earlier synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the synthetic charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
You can install Harv locally without an invitation. Remote household enrollment remains closed.
[Your household’s privacy](PRIVACY.md)

## See it at home

<div class="evidence-grid">
  <article class="evidence-card">
    <h3>Apple Home</h3>
    <figure>
      <a href="images/paired-room.svg"><img src="images/paired-room.svg" alt="Synthetic illustration of a Harvest room with six accessories and their fixture values" loading="lazy"></a>
      <figcaption>Synthetic illustration. Apple Home chooses how accessories appear.</figcaption>
    </figure>
    <p><a href="https://danieloleary.github.io/homebridge-harvest-pod/PAIRED-WALKTHROUGH.html">Pair with the child bridge QR</a> and find the six accessories.</p>
  </article>
  <article class="evidence-card">
    <h3>Harv on your home screen</h3>
    <figure>
      <a href="https://danieloleary.github.io/homebridge-harvest-pod/demo.html"><img src="images/harv/harv-model-sheet.png" alt="Harv’s canonical glass-tank model sheet with four illustrative water levels" loading="lazy"></a>
      <figcaption>Harv’s water level follows the shared charge calculation. Try a synthetic normal or disagreeing snapshot.</figcaption>
    </figure>
    <p><a href="https://danieloleary.github.io/homebridge-harvest-pod/CONNECT-YOUR-AGENT.html#harv-on-your-home-screen">Install the local Harv app</a> with a household key. The current glance includes the °F/°C temperature toggle.</p>
  </article>
</div>

The dashboard, Apple Home, local MCP tools and Shortcut response share the same
read-only observations. When an observation is over 30 minutes old, HomeKit
faults and Harv labels its age. Current capacity and refill estimates need
fresh evidence. Tank Temp requires a valid tank-top T4 reading. T1 and T10 are pipe probes, and delivered hot-water temperature needs a verified delivery probe. [See recovery from a stale fault](SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).

[Set up your Pod](https://github.com/danieloleary/homebridge-harvest-pod#setup) · [Connect your local agent](CONNECT-YOUR-AGENT.md) · [Agent documentation index](llms.txt)

## Know how much hot water is left

Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity.

Harv’s evening forecast leads with whether the reserve is likely to last until midnight Pacific on the assumed PG&E EV2-A plan. It needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The estimate excludes home heating and tank heat loss. Harv’s current hot-water budget leads with estimated showers or shared baths.

The home-screen glance and demo start in Fahrenheit (°F). Choose Show °C or Show °F to switch temperatures. Gallons and use estimates stay the same. The local dashboard also switches volume and flow to metric units.
[Dashboard units and agent temperature preferences](https://github.com/danieloleary/homebridge-harvest-pod#dashboard-units).

## For owners

[Release notes](releases/index.md) · [Changelog](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CHANGELOG.md)

- [Installation and setup](https://github.com/danieloleary/homebridge-harvest-pod#setup)
  and the [QR walkthrough](PAIRED-WALKTHROUGH.md).
- [Upgrade and logger compatibility](UPGRADE.md) · [Fault reference](FAULTS.md) · [Privacy](PRIVACY.md)
- [Readings, polling, history and pairing](ACCESSORY-PRESENTATION.md).
- [Connect an agent, Shortcut or the home-screen app](CONNECT-YOUR-AGENT.md).
- Earlier Apple Home tests recognized “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. The temperature answers now depend on verified probe availability. [Check your room and accessory names](SIRI-FAMILY-TEST.md). Spoken Shortcut delivery remains unverified.
- [Home Assistant](HOME-ASSISTANT.md). Keep Apple Home paired. To see your thermal battery in Home Assistant, pair a separate Homebridge child through HomeKit Device. On December 26, 2026, a private Harv 2.3.0 child reading the same logger as production matched all 19 entities. After the 30-minute fault, Home Assistant marked stale readings unavailable without a reload and recovered when updates resumed. Check source age before automating.
- Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification. [Master plan](HARVEST-POD-MASTER-PLAN.md#8-release-train-and-maintenance-system).
- [Hot-water safety and missing readings](SAFETY-AND-FAILURE-MODES.md).
- [Firmware troubleshooting](FIRMWARE-API-BREAKAGE.md) · [Firmware change watch](FIRMWARE-CHANGE-WATCH.md) and [optional paired exports](PAIRED-ANALYSIS.md).
- [Meet Harv](meet-harv.md), the original glass-tank character.

## For contributors

- [Repository guide](architecture.md) and [agent documentation index](llms.txt).
- [Master plan](HARVEST-POD-MASTER-PLAN.md), [design language](HARVEST-POD-DESIGN.md), and [companion app design](app-design.md).
- [MCP tool reference](MCP-TOOLS.md), [MCP catalog](HARVEST-POD-MCP-CATALOG.md), [25 acceptance questions](HARVEST-POD-MCP-TEST-CASES.md), [API census](API-CENSUS.md), and [OpenAPI specification](openapi.yaml).
- [Agent Test Pack](AGENT-TEST-PACK.md) · [Agent evidence requirements](AGENT-PROOF.md) · [Release notes template](HARV-RELEASE-NOTES.md)
- [Maintenance](MAINTENANCE.md), [scorecard definitions](SCORECARD.md), and [building and contributing](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md).
- [Engineering reports](reports/index.md) and [Homebridge verification checklist](HOMEBRIDGE-VERIFICATION.md). Results apply to the build and environment named in each report.
- [Remote pilot](REMOTE-PILOT-15.md) and [privacy review](REMOTE-PILOT-PRIVACY.md). The pilot uses synthetic fixtures only and enrollment is closed.
- [Early builder prompts](archive/BUILDER-PROMPTS.md) (archive).

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
