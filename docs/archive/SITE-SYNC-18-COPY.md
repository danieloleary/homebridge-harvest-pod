---
title: "SITE-SYNC-18 · Muse copy handoff | Harv archive"
description: "Historical draft copy for the Harv demo and Muse Space, with synthetic examples and guidance for owners."
---

# SITE-SYNC-18 · Muse copy handoff

Historical draft for 1.6.5. For current owner copy, use README.md and docs/index.md.

**Staged for Muse review.** Updated source baseline is the 1.6.5 full-stack candidate. Apply these copy replacements to the existing ChatGPT Sites Harv demo and the Muse Space when Muse is ready. Match by the placement and topic below. The hosted surfaces were outside this lane, so their current text and layout have not been read back. All quoted blocks are ready to paste.

## Both surfaces

### Opening and release line

> Your thermal battery, beautifully visible.
>
> Harvest for Humans. How much hot water is left? Check the dashboard or ask Harv.
>
> Harvest Pod for Homebridge v1.6.5 · 21 read-only MCP tools
>
> The unofficial UI for Harvest: Harv.

### Independence, privacy and demo disclosure

Place by the opening, with the synthetic label visible on every example reading, chart, answer and capture.

> Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
>
> Demo readings are synthetic. Never use them to judge water safety.
>
> Keep your Pod address and keys private.

Replace demo source and observation labels with `Synthetic fixture` and `Example observation time`. For a demonstration of old data, use `Synthetic example · stale` and a clearly fictional age. Current estimates require fresh readings.

### Charge and reserve information

Replace percentage and capacity explanations with the following.

> Harv caps stored heat at the tank’s nominal equivalent-gallon capacity and calculates charge from that same amount. The reference tank caps at 218.9 equivalent gallons (100%). Harv shows a notice when reported readings disagree or exceed that capacity.
>
> For example, synthetic SOC 260 caps at 218.9 equivalent gallons, or 100%, with 158.9 gallons above a 60-gallon reserve. Show the capacity-limit notice.

### Units near the instruments

> Each synthetic snapshot supplies its own temperatures. The home-screen glance and demo start in Fahrenheit (°F). Choose Show °C or Show °F to switch temperatures. Gallons and use estimates stay the same.

Use the exact button labels `Show °C` and `Show °F`. Example text in °F is `Tank top 146 °F · Hot water unavailable`. The same example in °C is `Tank top 63.33 °C · Hot water unavailable`. The preference is local to the browser. The installed dashboard can also switch volume and flow to metric units. The optional `temperatureUnit` MCP argument on `tank_state`, `hot_water_now` and `last_night_recovery` defaults to `F`; `C` changes the human sentence for that call, with named numeric units unchanged.

### Capacity card and answer voice

Use only fresh captures from the corrected synthetic state for current illustrations. Keep the earlier concept video as historical evidence.

Use `Synthetic example · assumed reserve of 60 gallons`, `Thermal Battery` and `Synthetic charge percentage`. Order the counts `Showers` · `or` · `Shared baths`.

At the Pages slider's starting 79%, show `79%`, `172.9 equivalent gallons`, `112.9 gallons above reserve`, `11 Showers` and `3 Shared baths`. Both quantities are rounded to one decimal for display.

> I’d budget for an estimated 11 showers or 3 shared baths.

At 100%, show `15 Showers` or `5 Shared baths`. At 0%, show zero capacity and the sentence `I'm below reserve.` If there is too little for a full use above reserve, use `I'm above reserve, but there's too little for a full shower or bath.` If charge is missing, show an unavailable state and `Charge unavailable.`

> This example uses a 60-gallon reserve, 30 gallons per shared bath, 10 per shower, and 218.9 equivalent gallons at full charge. The estimates are alternative uses of the same remaining budget. Actual draws vary.

Import the shared thermal calculation and use the same capped SOC for the gauge, gallons, and budget. A cooler T1/T10 reading must be labeled as a pipe probe. A nearly full charge with cool probes pauses the estimates, with a visible notice.

### Evening forecast

Use heading `Will it last tonight?` and this explanation.

> Harv’s evening forecast leads with the good news when the evidence supports it. Current capacity answers lead with estimated showers or shared baths. The slider above estimates current capacity only.
>
> **Synthetic forecast example, separate from the slider.**
>
> I think we should still have our reserve at midnight Pacific, when I expect the lower EV2-A rate to start. I've got 110 gallons in the tank, with the assumed reserve set at 60 gallons. Based on 3 evenings, I'd expect up to 40 gallons of hot water use if we follow the same routine. I've left out home heating and heat lost from the tank.
>
> The forecast needs fresh charge and usable flow history from at least three of the last seven Pacific evenings. The rate plan and timing are assumptions. Actual future demand and charging are uncertain.

For a Muse example question about present capacity with the same separate 110-gallon fixture, the exact family fixture answer is below.

> I'd budget for an estimated 5 showers or 1 shared bath. After one shared bath, I'd have room for an estimated 2 showers. I've got 50 gallons above the assumed reserve of 60 gallons. I use estimates of 10 gallons per shower and 30 gallons per shared bath. I'm less certain because I'm assuming the reserve.

Lead with a calm, clear shortage or an unavailable reason if the fixture lacks capacity, freshness or history.

### Compatibility and owner action

> Harv supports the HomeKit Accessory Protocol (HAP) through a Homebridge child bridge. Matter is on the v2 roadmap, with native Matter via matter.js as a goal. Matter routes still need end-to-end proof.
>
> The native Home Assistant scaffold uses synthetic sandbox data only. The supported Home Assistant route is Homebridge via HomeKit Device, using a separate unpaired child bridge. A synthetic plugin 1.4.1 test found all six accessories. Stale readings lingered until a manual reload. Behavior on 1.6.5 remains unverified.
>
> Harv is read-only. There’s no boost button. Harv cannot change the Pod, thermostat, heat pump or water flow.
>
> Connect your own Pod locally. This open release starts with one user. You can install Harv locally without an invitation or installer login. Remote household enrollment remains closed.

Link `Install in Homebridge` to https://github.com/danieloleary/homebridge-harvest-pod#install and `Connect your own Pod` to https://danieloleary.github.io/homebridge-harvest-pod/CONNECT-YOUR-AGENT.html#connect-your-own-pod. Link `Owner guides` to https://danieloleary.github.io/homebridge-harvest-pod/ and `Pages demo` to https://danieloleary.github.io/homebridge-harvest-pod/demo.html.

## Surface-specific placement

- **ChatGPT Sites** ([Harv demo](https://harv.superdanno.chatgpt.site/)). Use the release line in the introduction, synthetic labels in the glance and video caption, units next to temperatures, shower-first voice in the slider response, forecast example in its own panel, compatibility beside local setup. Mirror the same release truth in any FAQ and metadata.
- **Muse Space.** Use the opening and release line in the welcome copy, the disclosure in the first glance and each answer, and the exact forecast and capacity samples in the example questions. Use the compatibility block near local setup. Keep sample observations fictional and tool calls simulated. A hosted Muse Space, stranger-account login and actual remote tool calls still need client evidence.

## Canonical art and gate

Use the existing original glass-tank Harv and model sheet at [Harv](../images/harv/harv.png) and [model sheet](../images/harv/harv-model-sheet.png). His signature is a wheat stalk, blue water, rosy cheeks and an orange heat core. Use the Thermal Battery vessel and the existing design tokens. No fish or new mascot artwork. Keep the examples read-only and local fixture based, with no requests to a Pod, collector, relay or Homebridge, and no key or address prompts.

The [Pages candidate](../demo.md), [percent clamp evidence](PCT-CLAMP-17-REPORT.md), [temperature toggle evidence](FC-TOGGLE-17-REPORT.md), [HA native sandbox evidence](HA-NATIVE-17-REPORT.md), [master plan](../HARVEST-POD-MASTER-PLAN.md) and [family fixture](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/test/fixtures/brain.mjs) govern these claims. Muse owns the hosted edits. Publication and live changes require separate owner approval.
