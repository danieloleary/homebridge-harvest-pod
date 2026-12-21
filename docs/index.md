---
title: "Harvest Pod for Homebridge | Ask Harv about hot water"
description: "Ask a local MCP agent how much hot water is left or check Thermal Battery charge in Apple Home. Harv is an unofficial, read-only Homebridge plugin."
software: true
faq:
  - question: "What is Harv for Harvest Pod?"
    answer: "Harv is an unofficial, read-only Harvest Pod integration for Homebridge. It brings thermal battery charge and measured equipment state to Apple Home, a local dashboard and local agents through the Model Context Protocol (MCP). Named tank and hot water temperatures are unavailable pending probe position verification."
  - question: "Can Harv control the Harvest Pod or thermostat?"
    answer: "Harv is read-only. There’s no boost button. Harv cannot change the Pod, thermostat, heat pump or water flow."
  - question: "Do I need an installer login to connect my Harvest Pod?"
    answer: "No. Choose Direct to Pod in Homebridge and enter the local Pod address. On a segmented network, Harv can read a local logger database instead."
  - question: "How often does Harv check for new readings?"
    answer: "Harv waits at least five minutes (300 seconds) between scheduled cycles and backs off after failures. Reading the same observation again does not make it fresh."
  - question: "How does Harv handle stale readings?"
    answer: "When the source observation is more than 15 minutes old, HomeKit reports a fault and Harv marks the reading stale. Harv waits for fresh data before estimating capacity or refill time. At one hour the dashboard hides expired readings."
  - question: "Can Thermal Battery charge exceed 100%?"
    answer: "Harv keeps the Thermal Battery gauge between 0% and 100%. Valid equivalent gallons can exceed nominal capacity and still count toward the hot-water budget above reserve."
  - question: "Does Harv support HomeKit and Matter?"
    answer: "Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof."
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
    <a href="images/fixlabels-21/hero.png"><img src="images/fixlabels-21/hero.png" width="752" height="508" alt="Synthetic Thermal Battery vessel at 32 percent, about 49 equivalent gallons"></a>
    <figcaption>Synthetic candidate dashboard capture from a logger fixture. The slider uses separate example settings.</figcaption>
  </figure>
</section>

Harvest Pod for Homebridge v1.6.5 · 21 read-only MCP tools

**The unofficial UI for Harvest: Harv.**

Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod.
Ask your local agent about the Thermal Battery through the Model Context
Protocol (MCP), check the local dashboard or see the same readings in
Apple Home (HomeKit) through a Homebridge child bridge using the HomeKit Accessory Protocol (HAP). Harv can’t change the Pod or thermostat. There’s no boost button.

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Try the synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the synthetic charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
This open release starts with one user. You can install Harv locally without an invitation or installer login. Remote household enrollment remains closed.
[Your household’s privacy](PRIVACY.md)

## See it at home

<div class="evidence-grid">
  <article class="evidence-card">
    <h3>Apple Home</h3>
    <figure>
      <a href="images/paired-room.svg"><img src="images/paired-room.svg" alt="Synthetic illustration of a Harvest room with six accessories and their fixture values" loading="lazy"></a>
      <figcaption>Synthetic illustration. Apple Home chooses how accessories appear.</figcaption>
    </figure>
    <p><a href="PAIRED-WALKTHROUGH.html">Pair with the child bridge QR</a> and find the six accessories.</p>
  </article>
  <article class="evidence-card">
    <h3>Harv on your home screen</h3>
    <div class="phone-pair">
      <figure>
        <a href="images/fixlabels-21/pwa-15-fresh.png"><img src="images/fixlabels-21/pwa-15-fresh.png" width="390" height="844" alt="Synthetic fresh reading at 68 percent charge, two shared baths or seven showers, about 32 minutes to full" loading="lazy"></a>
        <figcaption>Synthetic candidate · fresh reading</figcaption>
      </figure>
      <figure>
        <a href="images/fixlabels-21/pwa-15-offline.png"><img src="images/fixlabels-21/pwa-15-offline.png" width="390" height="844" alt="Synthetic offline stale reading aged 18 minutes, with capacity and refill estimates withheld" loading="lazy"></a>
        <figcaption>Synthetic candidate · offline and stale</figcaption>
      </figure>
    </div>
    <p><a href="CONNECT-YOUR-AGENT.html#harv-on-your-home-screen">Install the local Harv app</a> with a household key. The current glance marks temperatures unavailable pending probe position verification.</p>
  </article>
</div>

The dashboard, Apple Home, local MCP tools and Shortcut response share the same
read-only observations. When an observation is over 15 minutes old, HomeKit
faults and Harv labels its age. Current capacity and refill estimates need
fresh evidence. [See recovery from a stale fault](SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).

[Install and pair in Homebridge](https://github.com/danieloleary/homebridge-harvest-pod#setup) · [Connect your local agent](CONNECT-YOUR-AGENT.md) · [Agent documentation index](llms.txt)

## Know how much hot water is left

Harv keeps the Thermal Battery gauge between 0% and 100%. Valid equivalent gallons can exceed nominal capacity and still count toward the hot-water budget above reserve.

Harv’s evening forecast leads with whether the reserve is likely to last until midnight Pacific on the assumed PG&E EV2-A plan. It needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The estimate excludes home heating and tank heat loss. Harv’s current hot-water budget leads with estimated showers or shared baths.

The demo starts in Fahrenheit (°F). Choose Show °C or Show °F to switch illustrative temperatures. Gallons and use estimates stay the same. The local dashboard switches volume and flow to metric units. Named temperatures are unavailable pending probe position verification.
[Dashboard units and agent temperature preferences](https://github.com/danieloleary/homebridge-harvest-pod#dashboard-units).

## For owners

- [Installation and setup](https://github.com/danieloleary/homebridge-harvest-pod#setup)
  and the [QR walkthrough](PAIRED-WALKTHROUGH.md).
- [Readings, polling, history and pairing](ACCESSORY-PRESENTATION.md).
- [Connect an agent, Shortcut or the home-screen app](CONNECT-YOUR-AGENT.md).
- Three native Siri phrases worked in earlier Apple Home checks — “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. The two named temperatures now fault until their probe positions are verified. [Check your room and accessory names](SIRI-FAMILY-TEST.md). Spoken Shortcut delivery remains unverified.
- [Home Assistant](HOME-ASSISTANT.md). The native Home Assistant scaffold uses synthetic sandbox data only. The supported Home Assistant route is Homebridge via HomeKit Device, using a separate unpaired child bridge. A synthetic plugin 1.4.1 test found all six accessories. Stale readings lingered until a manual reload. Behavior on 1.6.5 remains unverified.
- Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof. [Master plan](HARVEST-POD-MASTER-PLAN.md#8-release-train-and-maintenance-system).
- [Hot-water safety and missing readings](SAFETY-AND-FAILURE-MODES.md).
- [Firmware troubleshooting](FIRMWARE-API-BREAKAGE.md) and [optional paired exports](PAIRED-ANALYSIS.md).
- [Meet Harv](meet-harv.md), the original glass-tank character.

## For contributors

- [Repository guide](architecture.md) and [agent documentation index](llms.txt).
- [Master plan](HARVEST-POD-MASTER-PLAN.md), [design language](HARVEST-POD-DESIGN.md), and [companion app design](app-design.md).
- [MCP catalog](HARVEST-POD-MCP-CATALOG.md), [25 acceptance questions](HARVEST-POD-MCP-TEST-CASES.md), [API census](API-CENSUS.md), and [OpenAPI specification](openapi.yaml).
- [Maintenance](MAINTENANCE.md), [scorecard definitions](SCORECARD.md), and [building and contributing](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md).
- [Engineering reports](reports/index.md) and [Homebridge verification checklist](HOMEBRIDGE-VERIFICATION.md). Results apply to the build and environment named in each report.
- [Remote pilot](REMOTE-PILOT-15.md) and [privacy review](REMOTE-PILOT-PRIVACY.md). The pilot uses synthetic fixtures only and enrollment is closed.
- [Early builder prompts](archive/BUILDER-PROMPTS.md) (archive).

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
