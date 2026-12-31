---
title: "Harv | Synthetic thermal battery demo"
description: "Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv. Try the synthetic demo."
software: true
---

<div class="demo-card">
  <div class="demo-heading">
    <h1>How much hot water is left?</h1>
    <span>Synthetic demo</span>
  </div>
  <div class="demo-instrument">
    <div class="demo-vessel" aria-hidden="true"><div class="demo-liquid" id="liquid"></div></div>
    <div class="demo-reading">
      <label for="charge" class="instrument-label">Thermal Battery</label>
      <div class="demo-percent"><span id="pct">79</span>%</div>
      <div id="gal">172.9 equivalent gallons</div>
      <input id="charge" type="range" min="0" max="100" step="0.1" value="79" aria-describedby="gal">
      <div class="demo-temperature">
        <span id="temperatures">Tank Temp 146 °F</span>
        <button type="button" id="temperature-unit">Show °C</button>
      </div>
    </div>
  </div>
  <div class="demo-uses" aria-live="polite" aria-atomic="true">
    <div class="demo-budget"><span id="sentence">Estimated hot water</span><span id="notice"></span></div>
    <div class="demo-counts">
      <div>
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 40V13a7 7 0 0 1 7-7h7v8M15 21a7 7 0 0 1 14 0zM16 26l-2 4m8-4v5m6-5 2 4m-13 5-2 4m6-5 2 4m6-5 2 4"/></svg>
        <strong id="showers">11</strong><span id="shower-label">showers</span>
      </div>
      <span>or</span>
      <div>
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 28h28v5a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7zM8 28h32M15 40l-2 4m20-4 2 4M13 28V12a5 5 0 0 1 10 0v2m-3 0h6"/></svg>
        <strong id="baths">3</strong><span id="bath-label">shared baths</span>
      </div>
    </div>
    <div class="demo-budget"><strong id="left">112.9</strong> gallons above reserve</div>
  </div>
  <details class="demo-details">
    <summary>Readings &amp; estimates</summary>
    <div class="demo-settings">
      <label for="scenario">Snapshot</label>
      <select id="scenario">
        <option value="normal">Normal readings</option>
        <option value="cool">Nearly full, cool pipes</option>
        <option value="mixed">Hot top, cool pipe</option>
      </select>
      <span id="probes"></span>
      <span>60 gal reserve · 10 per shower · 30 per shared bath</span>
      <span>Midnight Pacific after 20 gal · <strong id="coast"></strong></span>
    </div>
  </details>
  <noscript>Enable JavaScript to move the slider.</noscript>
  <section class="demo-room" aria-labelledby="room-title">
    <h2 id="room-title">Apple Home <span>via Matter</span></h2>
    <ul aria-label="Five Matter tiles">
      <li><span class="demo-battery" id="battery" aria-hidden="true"><span></span></span>Tank Charge</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0V4Zm-2 5v7m7-10h4v11h-4"/></svg>Tank Temp</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 4.2 5 6.3 5 8.5a5 5 0 0 1-10 0c0-2.2 1.5-4.3 5-8.5ZM4 20h16"/></svg>Water Flow</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 15h4m12 0h4M8 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 13l6-6"/></svg>Heat Call</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 5c-2 0-2-3-1-3s1 2 1 3Zm0 0c1-1 4 0 3 1s-2 0-3-1Zm0 0c1 2-1 4-2 3s1-2 2-3Z"/></svg>Heat Pump</li>
    </ul>
    <a href="HOME-ASSISTANT.html">Home Assistant via HomeKit</a>
  </section>
  <section class="demo-harv" aria-labelledby="harv-title">
    <a href="meet-harv.html" class="demo-jar" aria-label="Meet Harv">
      <img id="jar" src="images/harv/harv-model-sheet.png" width="1600" height="750" alt="Harv, the glass jar with a wheat sprout">
    </a>
    <div>
      <h2 id="harv-title">Ask Harv</h2>
      <a href="CONNECT-YOUR-AGENT.html#muse">Muse</a> · <a href="CONNECT-YOUR-AGENT.html#codex">Codex</a> · <a href="SIRI-FAMILY-TEST.html">Siri</a>
    </div>
  </section>
</div>
<script type="module" src="assets/demo.js"></script>

<details class="demo-about">
  <summary>About Harv</summary>

Harvest Pod for Homebridge v2.3.6 · 23 read-only MCP tools

**The unofficial UI for Harvest: Harv.**

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.

[Earlier synthetic Harv demo on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) · [Thank you, Harvest team.](https://www.harvest-thermal.com/)

</details>
