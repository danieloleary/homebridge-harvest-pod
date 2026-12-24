---
title: "Harvest Pod app design | Harv"
description: "Explore the Harv app design, owner questions, thermal battery vessel and synthetic examples for the Harvest Pod."
---

<header style="text-align: center">
  <img src="images/harv/icon-192.png" alt="Harv, the smiling Harvest Pod tank" width="168" height="168" style="margin-inline: auto">
  <h1>Harvest Pod app design</h1>
  <p>The page is the picture.</p>
</header>

The Thermal Battery vessel leads the app's 66-word screen. One judgment line
puts the charge in context. Five reading tiles show Tank Temp, Hot Water
Temp, Water Flow, Heat Call, and Heat Pump. Tank Temp shows the tank top when T4 is present, and Hot Water Temp shows unavailable without a verified delivery probe. Show pipe probes separately and display the shared disagreement notice beside the charge.

## Water is blue

Water goes from pale blue at the surface to deep blue at the bottom in both
the vessel and the logo. Tank Temp, Hot Water Temp, and Water Flow all read
in water blue. Reserve the amber-to-coral gradient for heat, including Heat
Call and Heat Pump.

## Motion is subtle

The liquid surface drifts continuously, alternating direction about every
14 seconds with `ease-in-out`. Faint bubbles rise only while the tank is
charging. While the heat pump runs, a warm glow behind the glass slowly
brightens and dims on a six-second cycle. The vessel breathes gently as the
glass sheen drifts. Reading tiles enter in a stagger, and numbers softly
fade over about 600 ms with `ease` when a reading changes. With
`prefers-reduced-motion: reduce`, all animations and transitions turn off.

## iPhone first, iPad second

The base layout is a single column. At 390 px wide, the vessel, charge, and
status chips fit above the fold. From 700 px up, iPad and desktop use a
roomier two-column layout.

## Palette and corners

| Palette | Colors |
| --- | --- |
| Water | Surface `#8ECDF5`, mid `#3E9BE0`, deep `#1668B4` |
| Heat | Amber `#FFB03A` to coral `#FF6B35` |
| Ink | `#101418` |
| Paper | `#F7F4EF` |

Cards have a 24 px radius and the vessel has a 22 px radius. Every corner
radius is at least 16 px.

Built by Dan O'Leary ([@danieloleary](https://github.com/danieloleary)) - O'Leary Good, LLC
