---
title: "Harvest Pod app design | Harv"
description: "Explore the Harv app design, owner questions, thermal battery gauge and synthetic examples for the Harvest Pod."
---

<header style="text-align: center">
  <img src="images/harv/icon-192.png" alt="Harv, the smiling Harvest Pod tank" width="168" height="168" style="margin-inline: auto">
  <h1>Harvest Pod app design</h1>
  <p>The page is the picture.</p>
</header>

The Thermal Battery gauge leads the screen. One judgment line
puts the charge in context. Five reading tiles show Tank Temp, Hot Water
Temp, Water Flow, Heat Call, and Heat Pump. Tank Temp shows the tank top when T4 is present, and Hot Water Temp shows unavailable without a verified delivery probe. Show pipe probes separately and display the shared disagreement notice beside the charge.

## Water is blue

The battery fills from the bottom to the measured charge. It turns from green
to amber to red as charge falls. The logo keeps its blue water.
Tank Temp, Hot Water Temp, and Water Flow all read
in water blue. Reserve the amber-to-coral gradient for heat, including Heat
Call and Heat Pump.

## Motion is subtle

The battery fill eases between fresh readings. Stale charge turns grey
immediately. With `prefers-reduced-motion: reduce`, the fill updates instantly.

## iPhone first, iPad second

The base layout is a single column. At 390 px wide, the battery, charge, and
status chips fit above the fold. From 700 px up, iPad and desktop use a
roomier two-column layout.

## Palette and corners

| Palette | Colors |
| --- | --- |
| Charge | Green `#239B63`, amber `#E49A20`, red `#D94740` |
| Water | Surface `#8ECDF5`, mid `#3E9BE0`, deep `#1668B4` |
| Heat | Amber `#FFB03A` to coral `#FF6B35` |
| Ink | `#101418` |
| Paper | `#F7F4EF` |

Cards have a 24 px radius. The battery has a 12 px radius and a small terminal.

Built by Dan O'Leary ([@danieloleary](https://github.com/danieloleary)) - O'Leary Good, LLC
