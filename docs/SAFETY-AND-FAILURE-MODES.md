---
title: "Harvest Pod hot water safety and missing readings | Harv"
description: "Understand temperature bounds, missing readings, stale data and limits of Harvest Pod estimates for household hot water."
---

# Hot-water safety and missing readings

## Two different temperature bounds

- **Storage floor for Legionella control.** Keep stored hot water above
  **140 °F (60 °C)**, outside the Legionella growth range.
- **Scald ceiling at the tap.** Limit mixed water delivered to fixtures to
  **120 °F (49 °C) or lower**. Water at 120 °F can still burn. A properly
  installed thermostatic mixing valve lets water be stored hotter and
  delivered cooler. Follow local anti-scald requirements and have a
  qualified installer verify temperatures at the fixtures.

Harvest uses the CDC potable-water storage limit as a conservative
reference. The physical positions of T1 and T10 are unverified. Tank Temp and Hot Water Temp are unavailable until their positions are verified. The
110 °F equivalent-gallons unit expresses stored energy as volume.
[CDC potable water guidance](https://www.cdc.gov/control-legionella/php/toolkit/potable-water-systems-module.html) ·
[CDC home guidance](https://www.cdc.gov/drinking-water/prevention/preventing-waterborne-germs-at-home.html) ·
[CPSC scald alert](https://www.cpsc.gov/s3fs-public/pdfs/5098.pdf)

Harv retains both guidance limits and reports their comparisons as unknown until the probe positions are verified. A reading of at least 95% charge with either valid raw probe below 100 °F flags disagreement. Harv retains the reported charge and withholds baths, showers, planned use, evening readiness and refill estimates. This flag is a conservative estimate gate. One probe cannot verify safe delivery, storage throughout the tank, or Legionella control.

The plugin is read-only. It never controls the Pod, thermostat, or
Homebridge. A reserve override changes the estimated volume available
for showers, shared baths, and the evening forecast. Reserve, time-of-use,
and refill estimates never advise changing a setpoint, reserve, or charge
schedule, and they never trigger control.

## What each surface reports

Data is stale when its **source observation** is more than 15 minutes old.
A repeated sample keeps its original time. A failed read withholds current
data immediately, even if the last successful observation is still young.
The Pod and logger do not supply a dedicated heat-pump online signal.
A failed connection or a missing power reading leaves the pump's actual
state unknown. Fresh measured zero watts is a valid idle reading.

| Surface | Stale source observation | Source offline or pump power missing |
| --- | --- | --- |
| **Siri Shortcut** | The default sentence says the last Thermal Battery reading is stale and gives its age. The pump sentence says Harv can't tell if the pump is running now. | The default sentence says what is unavailable. Harv says “I can't tell if the heat pump is running” and explains that the Pod can't be reached, the source can't be read, or a current power reading is missing. |
| **Apple Home and Siri via HomeKit** | The bridge returns a service communication fault for stale measurements. Apple chooses the wording shown or spoken by the client. | A missing pump reading faults the Heat Pump switch. A lost source faults every affected measurement. Fresh zero watts reads as Off. |
| **Dashboard and Homebridge settings** | The instruments frost over with a **Stale** age label. The Heat Pump row reads **Status stale** and hides wattage. | **Pod telemetry unavailable** or **Logger telemetry unavailable** labels a failed source read. The pump shows **Unavailable**, and the vessel sentence explains what Harv can see. Other fresh measurements stay visible when only power is missing. |
| **MCP** | Current-reading answers identify stale observations and carry source and age. `heat_pump_state` gives `pump_status: stale`. A requested logger runtime may still describe the historical window. | `heat_pump_state` gives `pump_status: unavailable` and explains the missing data. `system_health` distinguishes Pod reachability from logger readability. A readable logger can only report what it observed. |

The dashboard and Shortcut need the local listener to receive Harv's
sentences. If the listener itself is unavailable, the dashboard shows a
connection failure and Siri uses the Shortcut's request error. The bridge
resumes fresh readback after a new usable observation lands.

`/tank.json` exposes the default `sentence`, `heat_pump_status`,
`heat_pump_sentence`, and `temperature_safety`. A Shortcut asking
specifically about the pump can speak `heat_pump_sentence`.
`/sentence?question=heat_pump_state` carries the same current pump wording.
MCP may append observed runtime from logger history. A computation on
fresh tank volume can still estimate capacity when pump power is missing.
A nonzero refill time requires current pump evidence as well as a measured
charging history.

## Example of a stale fault clearing

- At 12:00 UTC the Pod records a reading. Just past 12:15 UTC, that reading
  is more than 15 minutes old. Homebridge reports a fault to Apple Home and
  the dashboard shows **Stale**.
- At 12:19 UTC the scheduled Native Pod poll gets the same 12:00 UTC
  reading. The fault stays. If you ask about the heat pump, Harv says
  “My last heat pump reading is 19 minutes old, so it's stale. I can't
  tell if the heat pump is running now.”
- At 12:24 UTC the next scheduled poll gets a fresh reading. Homebridge
  clears the fault, the dashboard shows current readings, and Harv can
  answer from the new observation. Leave the child bridge running for
  this to happen.
