---
title: "Harv demo | Harvest Pod hot water estimates"
description: "Try a synthetic Harvest Pod charge slider and see estimated showers or shared baths above an assumed reserve. No household connection is needed."
software: true
faq:
  - question: "Is the Harv demo connected to a real Harvest Pod?"
    answer: "Both the Pages and ChatGPT Sites demos use synthetic examples. Keep your Pod address and keys private. Install the Homebridge plugin for local readings from your own system."
  - question: "How does the Harv demo estimate baths and showers?"
    answer: "The example assumes 218.96 equivalent gallons at full charge, a 60-gallon reserve, 30 gallons per shared bath and 10 gallons per shower. The estimates are alternative uses of the same remaining budget. Actual draws vary."
  - question: "Can the Harv demo control a Harvest Pod?"
    answer: "The Pages slider calculates locally from synthetic inputs. Harv for Homebridge is read-only and cannot change the Pod or thermostat."
---

# Harv demo for the Harvest Pod

**The unofficial UI for Harvest: HARV.**

Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.

Harvest Pod for Homebridge v1.5.6 · 20 read-only MCP tools

[Try Harv on ChatGPT Sites](https://harv.superdanno.chatgpt.site/) or try the slider below. Both demos use synthetic examples. Keep your address and keys private.

<video controls playsinline muted loop width="360" src="images/harvest-app-demo.mp4"></video>

*Synthetic walkthrough of a morning charge, bath, shower and refill.
The video illustrates the app without connecting to a household.*

## Try the glance

Drag the charge to compare two ways to use one budget. This example assumes a
60-gallon reserve, 30 gallons a shared bath, 10 a shower, 218.96
equivalent gallons at full. The slider calculates locally from synthetic
inputs. At 100% it leaves 158.96 gallons above reserve, enough for five
shared baths **or** fifteen showers under these assumptions. Actual draws vary.
[Slider calculations](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/demo.md) · [Read-only tools](HARVEST-POD-MCP-CATALOG.md)

<div style="max-width:420px;margin:1rem 0;padding:1rem;border:1px solid #d8d2c4;border-radius:24px;background:#F7F4EF;color:#101418">
  <strong>Synthetic example · assumed reserve of 60 gallons</strong>
  <div style="font-size:2.2rem;font-weight:700"><span id="pct">79</span>% full</div>
  <div id="gal" style="opacity:.75"></div>
  <input id="charge" aria-label="Synthetic charge percentage" type="range" min="0" max="100" value="79" style="width:100%">
  <div style="display:flex;gap:1rem;justify-content:space-between;text-align:center">
    <div><div id="left" style="font-size:1.4rem;font-weight:700"></div><div>Whole gallons above reserve</div></div>
    <div><div id="baths" style="font-size:1.4rem;font-weight:700"></div><div>Shared baths</div></div>
    <div><div id="showers" style="font-size:1.4rem;font-weight:700"></div><div>Showers</div></div>
  </div>
  <p id="sentence" style="margin:.8rem 0 0"></p>
</div>

<script>
const CAP=218.96, RES=60;
function render(){
  const pct=+document.getElementById('charge').value;
  const gal=CAP*pct/100, left=Math.max(0,gal-RES);
  const baths=Math.floor(left/30), showers=Math.floor(left/10);
  document.getElementById('pct').textContent=pct;
  document.getElementById('gal').textContent='about '+gal.toFixed(0)+' equivalent gallons';
  document.getElementById('left').textContent=Math.floor(left);
  document.getElementById('baths').textContent=baths;
  document.getElementById('showers').textContent=showers;
  const showerCount = showers + (showers === 1 ? ' shower' : ' showers');
  let message;
  if (gal < RES) message = "I'm below reserve.";
  else if (gal === RES) message = "I'm at reserve.";
  else if (!showers) message = "I'm above reserve, but there's too little for a full shower or bath.";
  else if (!baths) message = "There's enough for " + showerCount + ", but no full shared bath.";
  else message = "There's enough for " + baths + (baths === 1 ? ' shared bath' : ' shared baths') + ' or ' + showerCount + '.';
  document.getElementById('sentence').textContent = message;
}
document.getElementById('charge').addEventListener('input',render); render();
</script>

[Harvest Pod release notes](https://github.com/danieloleary/homebridge-harvest-pod/releases)

## Get your own

[Install the Harvest Pod Homebridge plugin](https://github.com/danieloleary/homebridge-harvest-pod#install)
· [Owner guides](index.md) · [Connect your local agent](CONNECT-YOUR-AGENT.md) · [Meet Harv](meet-harv.html)

[Thank you, Harvest team.](https://www.harvest-thermal.com/)
