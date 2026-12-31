---
title: "Harv demo | Synthetic Harvest Pod hot water estimates"
description: "Adjust a synthetic thermal battery charge to see how many showers or shared baths fit above the reserve. The demo runs locally without a Harvest Pod."
software: true
faq:
  - question: "Is the Harv demo connected to a real Harvest Pod?"
    answer: "Both the Pages and ChatGPT Sites demos use synthetic examples. Keep your Pod address and keys private. Install the Homebridge plugin for local readings from your own system."
  - question: "How does the Harv demo estimate baths and showers?"
    answer: "The example assumes 218.9 equivalent gallons at full charge, a 60-gallon reserve, 30 gallons per shared bath and 10 gallons per shower. The estimates are alternative uses of the same remaining budget. Actual draws vary."
  - question: "How many showers does the demo show at 79% charge?"
    answer: "At the starting charge of 79%, the synthetic example leaves 112.9 gallons above reserve. That covers eleven showers or three shared baths. Both estimates draw from the same water."
  - question: "Can Thermal Battery charge exceed 100%?"
    answer: "Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity."
  - question: "How do I change the temperature units?"
    answer: "The home-screen glance and demo start in Fahrenheit (°F). Choose Show °C or Show °F to switch temperatures. Gallons and use estimates stay the same."
  - question: "Can the Harv demo control a Harvest Pod?"
    answer: "The slider changes a synthetic example. There’s no boost button. Harv for Homebridge is read-only and cannot change the Pod or thermostat."
---

# Harv demo for the Harvest Pod

**The unofficial UI for Harvest: Harv.**

Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.

Your thermal battery stores cheap energy overnight as heat. Your house uses
that heat to warm your rooms and supply hot water. Move the slider to see
how the remaining charge affects your hot water estimate.

Harvest Pod for Homebridge v2.3.6 · 23 read-only MCP tools

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Earlier synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or try the slider below.
Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
This open release starts with one user. You can install Harv locally without an invitation. Remote household enrollment remains closed.

## Try the glance

<div class="demo-card">
  <strong class="instrument-label">Synthetic example · assumed reserve of 60 gallons</strong>
  <div class="demo-instrument">
    <div class="demo-vessel" aria-hidden="true"><div class="demo-liquid" id="liquid"></div></div>
    <div>
      <div class="instrument-label">Thermal Battery</div>
      <div class="demo-percent"><span id="pct">—</span>%</div>
      <div id="gal">Charge unavailable</div>
    </div>
  </div>
  <p><span id="temperatures"></span> <button type="button" id="temperature-unit">Show °C</button></p>
  <p id="probes" class="instrument-label"></p>
  <p id="notice" role="status"></p>
  <label for="scenario">Synthetic snapshot</label>
  <select id="scenario"><option value="normal">Normal readings</option><option value="cool">Nearly full, cool pipes</option><option value="mixed">Hot top, cool pipe</option></select>
  <label for="charge">Synthetic charge percentage</label>
  <input id="charge" type="range" min="0" max="100" step="0.1" value="79" aria-describedby="demo-assumptions">
  <p class="demo-budget"><strong id="left"></strong> gallons above reserve</p>
  <div class="demo-counts">
    <div><strong id="showers"></strong> Showers</div>
    <span>or</span>
    <div><strong id="baths"></strong> Shared baths</div>
  </div>
  <p id="sentence" aria-live="polite" aria-atomic="true"></p>
  <section aria-labelledby="demo-ledger-title">
    <h2 id="demo-ledger-title">Comfort ledger</h2>
    <p class="instrument-label">Synthetic history · 6 pm Pacific</p>
    <dl class="demo-ledger">
      <div><dt>Coast tonight</dt><dd id="coast"></dd></div>
      <div><dt>Warmth bought this morning</dt><dd>About 3.01 kWh used by the heat pump across 720 of 720 morning minutes. Cost and room comfort are unknown.</dd></div>
      <div><dt>Vacation hold</dt><dd>Unavailable. I can't read a vacation setting. Synthetic pump resting and no heat call.</dd></div>
      <div><dt>Learned schedule</dt><dd>Refill window 6–9 am · trough around 5 am · peak coast 4–9 pm Pacific. Three synthetic days. Programmed intervals and reserve are unavailable.</dd></div>
    </dl>
  </section>
  <h3>What Harv learned</h3>
  <div class="instrument-label">Separate synthetic logger example · 3 days · Pacific time</div>
  <p><strong>Morning refill</strong> · 7–8 am<br>
  The tank reached its daily low and started refilling in this hour all three mornings.</p>
  <p><strong>Peak coast</strong> · 4–9 pm<br>
  All three evenings, the thermal battery’s charge fell while the heat pump stayed off.</p>
  <p>These observations stay fixed as you move the slider. The programmed schedule and reserve are unknown.</p>
  <noscript>Enable JavaScript to adjust the synthetic charge.</noscript>
</div>
<script type="module" src="assets/demo.js"></script>

<p id="demo-assumptions">This example uses a 60-gallon reserve, 30 gallons per shared bath, 10 per
shower, and 218.9 equivalent gallons at full charge. The slider calculates
locally. In this synthetic example, 100% leaves 158.9 gallons above reserve, enough for fifteen
showers <strong>or</strong> five shared baths under these assumptions. Actual draws vary.
Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity. The slider creates one synthetic reading at a time. When a nearly full charge conflicts with cool probes, estimates are unavailable.</p>

Tank top is T4 when present. T1 and T10 are separate pipe probes. The delivered hot-water temperature is unavailable without a verified delivery probe. The home-screen glance and demo start in Fahrenheit (°F). Choose Show °C or Show °F to switch temperatures. Gallons and use estimates stay the same.

[Shared charge calculation](assets/thermal.mjs) · [Read-only tools](HARVEST-POD-MCP-CATALOG.md)

## Will it last tonight?

Harv’s evening forecast leads with the good news when the evidence supports it. Current capacity answers lead with estimated showers or shared baths. The comfort ledger uses the slider charge and a synthetic three-day history to estimate whether 20 gallons of evening use will leave the reserve intact. It excludes home heating and tank losses.

The forecast needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The rate plan and timing are assumptions. Actual future demand and charging are uncertain.

## Meet the helper

![Harv, the original glass tank with blue water and a wheat sprout](images/harv/harv.png)

[Meet Harv and his model sheet](meet-harv.md).

## Get your own

Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification.

[Install the Harvest Pod Homebridge plugin](https://github.com/danieloleary/homebridge-harvest-pod#install)
· [Owner guides](https://danieloleary.github.io/homebridge-harvest-pod/) · [Connect your local agent](CONNECT-YOUR-AGENT.md)
· [Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
