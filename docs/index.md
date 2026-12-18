---
title: Harvest Pod for Homebridge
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

<header style="text-align: center">
  <img src="images/logo.svg" alt="Harvest Pod logo" width="120" height="120" style="margin-inline: auto">
  <h1>Harvest Pod for Homebridge</h1>
  <p>Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
  <p style="font-size: 0.875rem">Built by Dan O'Leary (<a href="https://github.com/danieloleary">@danieloleary</a>) · <span style="white-space: nowrap"><a href="https://olearygood.com/">O'Leary Good, LLC</a></span></p>
</header>
<section class="site-hero" aria-labelledby="hero-title">
  <div>
    <h1 id="hero-title">Your thermal battery, beautifully visible.</h1>
    <p>Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.</p>
    <a class="action" href="https://github.com/danieloleary/homebridge-harvest-pod#install">Install in Homebridge</a>
  </div>
  <figure>
    <a href="images/thermal-battery.png"><img src="images/thermal-battery.png" width="752" height="318" alt="Thermal Battery vessel at 32 percent, about 49 equivalent gallons"></a>
    <figcaption>Synthetic dashboard capture from a <a href="https://github.com/danieloleary/homebridge-harvest-pod/blob/main/TOKENS-REPORT.md">logger fixture</a>.</figcaption>
  </figure>
</section>
Harvest Pod for Homebridge v1.5.6 · 20 read-only MCP tools
**The unofficial UI for Harvest: Harv.**
Ask your local agent about the Thermal Battery through the Model Context
Protocol (MCP). The dashboard and HomeKit use the same readings. Harv
can’t change the Pod or thermostat.
Harv is an unofficial, read-only Homebridge plugin for the Harvest Pod.
Protocol (MCP), check the local dashboard or see the same readings in
Apple Home (HomeKit). Harv can’t change the Pod or thermostat.
**The unofficial UI for Harvest: HARV.**
Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.
[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or [adjust the charge in the Pages demo](https://danieloleary.github.io/homebridge-harvest-pod/demo.html).
Both demos use synthetic examples. Keep your Pod address and keys private.
## See it at home
**Connect your own Pod:** [local setup and keys](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
[Build a synthetic ChatGPT Site or Muse Space](CONNECT-YOUR-AGENT.md#chatgpt-sites-and-muse-spaces).
Household enrollment is closed. Your real Pod can be used locally.
Both demos use synthetic examples. Keep your address and keys private.
[Your household’s privacy](PRIVACY.md)
![Thermal Battery vessel showing a synthetic 32 percent charge](images/thermal-battery.png)
<div class="evidence-grid">
  <article class="evidence-card">
    <h3>Apple Home</h3>
    <figure>
      <a href="images/paired-room.svg"><img src="images/paired-room.svg" alt="Illustrated Harvest room with six accessories and their fixture values" loading="lazy"></a>
      <figcaption>Synthetic illustration. Apple Home chooses how accessories appear.</figcaption>
    </figure>
    <p><a href="PAIRED-WALKTHROUGH.html">Pair with the child bridge QR</a> and find the six readings.</p>
  </article>
    <h3>Harv on your home screen</h3>
    <div class="phone-pair">
      <figure>
        <a href="images/pwa-15-fresh.png"><img src="images/pwa-15-fresh.png" width="390" height="844" alt="Fresh 68 percent charge, two shared baths or seven showers, about 32 minutes to full" loading="lazy"></a>
        <figcaption>Fresh fixture reading</figcaption>
      </figure>
        <a href="images/pwa-15-offline.png"><img src="images/pwa-15-offline.png" width="390" height="844" alt="Offline stale reading aged 18 minutes, with capacity and refill estimates withheld" loading="lazy"></a>
        <figcaption>Offline and stale</figcaption>
    </div>
    <p><a href="CONNECT-YOUR-AGENT.html#harv-on-your-home-screen">Install the local Harv app</a> with a household key.</p>
</div>
The dashboard, Apple Home, local MCP tools and Shortcut response share the same
read-only observations. When an observation is over 15 minutes old, HomeKit
faults and Harv labels its age. Current capacity and refill estimates need
fresh evidence. [See recovery from a stale fault](SAFETY-AND-FAILURE-MODES.md#example-of-a-stale-fault-clearing).
*Synthetic dashboard capture from a [logger fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/TOKENS-REPORT.md). The slider uses separate example settings.*
[Install and pair in Homebridge](https://github.com/danieloleary/homebridge-harvest-pod#setup) · [Connect your local agent](CONNECT-YOUR-AGENT.md) · [Agent documentation index](llms.txt)
## For owners
- [Installation and setup](https://github.com/danieloleary/homebridge-harvest-pod#setup)
  and the [QR walkthrough](PAIRED-WALKTHROUGH.md).
- [Readings, polling, history and pairing](ACCESSORY-PRESENTATION.md).
- [Connect an agent, Shortcut or the home-screen app](CONNECT-YOUR-AGENT.md).
- [Five-minute Siri family test](SIRI-FAMILY-TEST.md). Native answers and spoken Shortcut delivery still need client evidence.
- [Home Assistant](HOME-ASSISTANT.md). In the synthetic plugin 1.4.1 test, readings still appeared about 12 seconds after the bridge faulted. A manual reload showed them as unavailable. Use a separate unpaired bridge for testing.
- [Hot-water safety and missing readings](SAFETY-AND-FAILURE-MODES.md).
- [Firmware troubleshooting](FIRMWARE-API-BREAKAGE.md) and [optional paired exports](PAIRED-ANALYSIS.md).
- [Meet Harv](meet-harv.md), the original glass-tank character.
## For contributors
- [Repository guide](architecture.md) and [agent documentation index](llms.txt).
- [Master plan](HARVEST-POD-MASTER-PLAN.md), [design language](HARVEST-POD-DESIGN.md), and [companion app design](app-design.md).
- [MCP catalog](HARVEST-POD-MCP-CATALOG.md), [25 acceptance questions](HARVEST-POD-MCP-TEST-CASES.md), [API census](API-CENSUS.md), and [OpenAPI specification](openapi.yaml).
- [Maintenance](MAINTENANCE.md), [scorecard definitions](SCORECARD.md), and [contributing and clubhouse guidance](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md).
- [Engineering reports](reports/index.md) and [Homebridge verification checklist](HOMEBRIDGE-VERIFICATION.md). Results apply to the build and environment named in each report.
- [Remote pilot](REMOTE-PILOT-15.md) and [privacy review](REMOTE-PILOT-PRIVACY.md). The pilot uses synthetic fixtures only and enrollment is closed.
- [Early builder prompts](archive/BUILDER-PROMPTS.md) (archive).
[Thank you, Harvest team.](https://www.harvest-thermal.com/)
