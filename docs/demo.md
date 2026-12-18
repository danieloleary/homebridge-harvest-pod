---
title: Harv demo
---

# The unofficial UI for Harvest: Harv.

Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.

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
  <label for="charge">Synthetic charge percentage</label>
  <input id="charge" type="range" min="0" max="100" value="79" aria-describedby="demo-assumptions">
  <p class="demo-budget"><strong id="left"></strong> whole gallons above reserve</p>
  <div class="demo-counts">
    <div><strong id="baths"></strong> Shared baths</div>
    <span>or</span>
    <div><strong id="showers"></strong> Showers</div>
  </div>
  <p id="sentence" aria-live="polite" aria-atomic="true"></p>
  <noscript>Enable JavaScript to adjust the synthetic charge.</noscript>
</div>
<script src="assets/demo.js" defer></script>

<p id="demo-assumptions">This example uses a 60-gallon reserve, 30 gallons per shared bath, 10 per
shower, and 218.96 equivalent gallons at full charge. The slider calculates
locally. At 100% it leaves 158.96 gallons above reserve, enough for five
shared baths <strong>or</strong> fifteen showers under these assumptions. Actual draws vary.</p>

[Slider calculations](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/assets/demo.js) · [Read-only tools](HARVEST-POD-MCP-CATALOG.md)

## Watch a day with Harv

<video class="demo-walkthrough" controls playsinline muted loop preload="metadata" width="360" src="images/harvest-app-demo.mp4"></video>

*Earlier synthetic app concept showing a morning charge, bath, shower, and
refill. See the current home-screen glance in the [owner guide](index.md#see-it-at-home).*

Harvest Pod for Homebridge v1.5.6 · 20 read-only MCP tools

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or use the slider above.
Both demos use synthetic examples. Keep your Pod address and keys private.

## Get your own

[Install the plugin](https://github.com/danieloleary/homebridge-harvest-pod#install) · [Meet Harv](meet-harv.html) · [Release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
