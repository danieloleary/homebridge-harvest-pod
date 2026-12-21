---
title: "Harv demo | Synthetic Harvest Pod hot water estimates"
description: "Try a synthetic Harvest Pod charge slider and see estimated showers or shared baths above an assumed reserve. The demo runs locally without connecting to a Pod."
software: true
faq:
  - question: "Is the Harv demo connected to a real Harvest Pod?"
    answer: "Both the Pages and ChatGPT Sites demos use synthetic examples. Keep your Pod address and keys private. Install the Homebridge plugin for local readings from your own system."
  - question: "How does the Harv demo estimate baths and showers?"
    answer: "The example assumes 218.96 equivalent gallons at full charge, a 60-gallon reserve, 30 gallons per shared bath and 10 gallons per shower. The estimates are alternative uses of the same remaining budget. Actual draws vary."
  - question: "How many showers does the demo show at 79% charge?"
    answer: "At the starting charge of 79%, the synthetic example leaves about 113 gallons above reserve. That covers eleven showers or three shared baths. Both estimates draw from the same water."
  - question: "Can Thermal Battery charge exceed 100%?"
    answer: "Harv keeps the Thermal Battery gauge between 0% and 100%. Valid equivalent gallons can exceed nominal capacity and still count toward the hot-water budget above reserve."
  - question: "How do I change the temperature units?"
    answer: "The demo starts in Fahrenheit (°F). Choose Show °C or Show °F to switch illustrative temperatures. Gallons and use estimates stay the same. The local glance marks named temperatures unavailable pending probe position verification."
  - question: "Can the Harv demo control a Harvest Pod?"
    answer: "The slider changes a synthetic example. There’s no boost button. Harv for Homebridge is read-only and cannot change the Pod or thermostat."
---

# Harv demo for the Harvest Pod

**The unofficial UI for Harvest: Harv.**

Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.

Harvest Pod for Homebridge v1.6.5 · 21 read-only MCP tools

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
Demo readings are synthetic. Never use them to judge water safety.

[Try the synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or try the slider below.
Keep your Pod address and keys private.

**Connect your own Pod:** [local setup and keys](CONNECT-YOUR-AGENT.md#connect-your-own-pod).
This open release starts with one user. You can install Harv locally without an invitation or installer login. Remote household enrollment remains closed.

## Try the glance

<div class="demo-card">
  <strong class="instrument-label">Synthetic example · assumed reserve of 60 gallons</strong>
  <div class="demo-instrument">
    <div class="demo-vessel" aria-hidden="true"><div class="demo-liquid" id="liquid"></div></div>
    <div>
      <div class="instrument-label">Thermal Battery</div>
      <div class="demo-percent"><span id="pct">79</span>%</div>
      <div id="gal"></div>
    </div>
  </div>
  <p><span id="temperatures"></span> <button type="button" id="temperature-unit">Show °C</button></p>
  <label for="charge">Synthetic charge percentage</label>
  <input id="charge" type="range" min="0" max="100" value="79" aria-describedby="demo-assumptions">
  <p class="demo-budget"><strong id="left"></strong> whole gallons above reserve</p>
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
  All three evenings, the tank drew down while the heat pump stayed off.</p>
  <p>These observations stay fixed as you move the slider. The programmed schedule and reserve are unknown.</p>
  <noscript>Enable JavaScript to adjust the synthetic charge.</noscript>
</div>
<script src="assets/demo.js" defer></script>

<p id="demo-assumptions">This example uses a 60-gallon reserve, 30 gallons per shared bath, 10 per
shower, and 218.96 equivalent gallons at full charge. The slider calculates
locally. In this synthetic example, 100% leaves 158.96 gallons above reserve, enough for fifteen
showers <strong>or</strong> five shared baths under these assumptions. Actual draws vary.
Harv keeps the Thermal Battery gauge between 0% and 100%. Valid equivalent gallons can exceed nominal capacity and still count toward the hot-water budget above reserve. For example, a synthetic 260 equivalent gallons would display 100% with 200 gallons above reserve, enough for twenty showers or six shared baths. The slider models 0–100% of nominal capacity.</p>

The temperatures are fixed synthetic examples. The demo starts in Fahrenheit (°F). Choose Show °C or Show °F to switch illustrative temperatures. Gallons and use estimates stay the same. The local glance marks named temperatures unavailable pending probe position verification.

[Slider calculations](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/assets/demo.js) · [Read-only tools](HARVEST-POD-MCP-CATALOG.md)

## Will it last tonight?

Harv’s evening forecast leads with the good news when the evidence supports it. Current capacity answers lead with estimated showers or shared baths. The comfort ledger uses the slider charge and a synthetic three-day history to estimate whether 20 gallons of evening use will leave the reserve intact. It excludes home heating and tank losses.

**Synthetic forecast example, separate from the slider.**

> I think we should still have our reserve at midnight Pacific, when I expect the lower EV2-A rate to start. I've got 110 gallons in the tank, with the assumed reserve set at 60 gallons. Based on 3 evenings, I'd expect up to 40 gallons of hot water use if we follow the same routine. I've left out home heating and heat lost from the tank.

The forecast needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The rate plan and timing are assumptions. Actual future demand and charging are uncertain.

## Watch a synthetic day with Harv

<video aria-label="Earlier synthetic Harv app concept" class="demo-walkthrough" controls playsinline muted loop preload="metadata" width="360" src="images/harvest-app-demo.mp4"></video>

*Earlier synthetic app concept showing a morning charge, bath, shower, and
refill. See the current home-screen glance in the [owner guide](index.md#see-it-at-home).*

## Get your own

Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof.

[Install the Harvest Pod Homebridge plugin](https://github.com/danieloleary/homebridge-harvest-pod#install)
· [Owner guides](https://danieloleary.github.io/homebridge-harvest-pod/) · [Connect your local agent](CONNECT-YOUR-AGENT.md)
· [Meet Harv](meet-harv.html) · [Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
