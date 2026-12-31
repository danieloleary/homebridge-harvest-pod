---
title: "Harvest Pod design language | Harv"
description: "The design authority for the Harvest Pod battery gauge, read-only readings, owner language and stale presentation across Harv surfaces."
---

# Harvest Pod by O'Leary Good: Design Language

**Muse designs, Codex maintains.** This document is the design authority for every surface the project ships: the Homebridge settings UI, the README and docs site, the Home app presentation guide, and the Home Palantir. Ultra premium is the bar. The audience is small and technical; we design for the owner who notices.

**Revised v2 · December 14, 2026**

## The idea

The Harvest system is a thermal battery. The heat pump stores cheap energy
overnight as heat in the tank. The house runs on that stored energy for
heating and hot water. Harv makes the charge visible with a single gauge.
**One battery, one number, warmth you can watch.**

The references are Apple's materials and restraint, the instrument clarity of Teenage Engineering, the warmth of a well-lit room at night, and the engineered softness of a Duffy bear. Avoid rainbow dashboards, blinking alerts, and smart-home clip art.

## Principles

1. **One hero.** Tank charge is the headline on every surface. Everything else is supporting instrumentation, visibly quieter.
2. **Water and heat have distinct colors.** The app uses blue for water and amber-to-coral for heat. Cooling and free cooling use slate blue. Neutrals carry the rest. [Companion app design](app-design.md)
3. **Honesty is a visual state.** Fresh data glows at full strength. Aging data dims. Stale data frosts over (desaturated, reduced opacity, age labeled in plain words). The freshness contract from the engineering plan is rendered, not just implemented.
4. **Slow motion.** Ease changes between fresh readings over 600–900 ms. Show stale and unavailable states immediately. Respect reduced motion.
5. **Instruments, not decorations.** Tabular numerals, real units, small-caps labels with letterspacing. No emoji in product UI. No exclamation marks. Confidence is quiet.
6. **Apple materials, and cute is a requirement.** Use frosted glass with depth, vibrancy for text over color, soft layered shadows, continuous corners, and SF type. Show the heat through the glass. Generous radii, pill states, a soft meniscus, a glossy highlight, and candy saturation give the vessel crafted warmth. Keep it free of emoji, clip art, and mascot faces. Apply the smile test. Would a tired parent glance at the vessel at 22:00 and smile before reading the number? The data rules and the smile test both apply.

## Tokens (ship as design-tokens.json in the repo; every surface consumes them)

- **Ink:** #101418 (primary text on light, primary background on dark)
- **Paper:** #F7F4EF (warm off-white, light surfaces)
- **Heat gradient:** #FFB03A (charged low) to #FF6B35 (charged high), reserved for heat
- **Water gradient:** #8ECDF5 at the surface, #3E9BE0 in the middle, and #1668B4 at the bottom. Use these stops in the Harv artwork and the Pages demo. The wheat stalk is Ink.
- **Battery charge:** Use a compact vertical battery with a terminal, a neutral outline and a flat fill. Fill from the bottom to the measured percentage. Show the rounded percentage in large type beside or below it. Use green #239B63 above 50%, amber #E49A20 from 20% through 50%, and red #D94740 below 20%. These colors describe charge only. Keep the outline steady as the level changes.
- **Cool:** #5B8DEF slate blue, reserved for cooling and free-cooling states only
- **Muted:** #8A9199 (secondary text, aged data)
- **Frost:** stale state = saturate(0.2) opacity(0.55) on the element, plus its age in words
- **Type:** SF Pro on Apple surfaces, Inter elsewhere. Hero numeral: 56-72 pt, tabular, weight 600. Labels: 11 pt small caps, 0.08em tracking.
- **Radius:** battery 12 px, demo vessel 22 px, cards 24 px, chips 999 px. Keep card corners at 16 px or more. Space elements on an 8 pt grid.
- **Material:** Use Paper at 72% over a backdrop with saturation 1.6 and blur 18 px. Use a 1 px white hairline at 50% and an Ink shadow at 10% with offset 0 8 px and blur 28 px. Use Ink at 78% for dark surfaces with the same backdrop. Soften the liquid's white top highlight at 35% with blur.
- **Dashboard units.** Use a quiet text button beside the instruments to switch between °F with US gallons and °C with liters. Keep the observation age visible and the original safety guidance intact. Use the existing text-button style.
- **Missing charge:** Hide the battery when charge is missing, invalid or expired. Keep the reason visible. A measured zero has an empty outline and a 0% label. For stale charge, use grey with the Stale badge, age and “At last reading”.
- **Harv icon:** Use square exports of the [original portrait](images/harv/harv.png) for the settings header, README, Pages, verification and home screen. Keep the wheat, glass tank, smile and orange heat core visible.

## Surfaces

### Apple Home (we advise, Apple renders)
- Tank charge on the Battery service so the tile reads as a gauge.
- Keep the readings from one source observation together. Tank Temp comes from the tank top, T4 when present. T1 and T10 remain named pipe probes. Hot Water Temp requires a verified delivery probe. Show the same capped SOC, calculated charge and disagreement notice across the dashboard, app and agents. Keep the canonical Harv artwork and wheat sprout.
- Naming: owner language, no room prefixes (Apple adds the room), no jargon, no state suffixes (the state carries it). Final set (Owner, Dec 14, 2026, superseding the first pass): Thermal Battery, Tank Temp, Hot Water Temp, Water Flow, Heat Call, Heat Pump.
- Service identity must tell the truth (Owner, Dec 14, 2026: the binary signals "aren't motion sensors"). Canonical mapping: tank charge = Battery; temperatures = Temperature Sensor; hot water flow = Valve (In Use); heat call = Contact Sensor (it is a signal); SANCO2 run state = read-only Status Switch, renamed Heat Pump (it is a machine; contact identifies nothing, owner ruling Dec 14, 2026). Rule: signals get sensors, machines get switches. The public build's endgame for the heat pump is a HeaterCooler service (Heating / Cooling / Idle). A service that misidentifies its signal is a design defect, not a shortcut.
- The README guides the owner through pairing, grouping the accessories in a room such as Garage, and placing Thermal Battery first in favorites. The favorite is the widget strategy for the Home tab, Control Center, and Lock Screen.

### Homebridge settings UI (ours, make it beautiful)
- Start with **Connect to your Pod**. Offer Direct to Pod or From a logger file.
  Keep the password before **Check a reading**. Keep a saved connection compact
  until the owner edits it or a check fails.
- **Your reading** holds the only battery gauge. Show the source, age, measured values,
  temperature warnings and next action together. Distinguish a test from the
  latest bridge reading. Use badges only for Stale, Expired and Unavailable.
  Frost past values, hide forecasts after freshness ends and clear expired values.
- **Apple Home** shows the child bridge QR for pairing and the recorded result
  after pairing. Ask the owner to compare the reading in Apple Home.
- **Advanced** starts closed. Group Connection help, Reading details, Harv and
  local access, Household keys, Siri Shortcuts, Reading schedule, Hot water
  estimates and History for local agents in that order. Show the reading's
  explanation, instruments, heating outlook and source time in Reading details.
  Show the freshness deadline in local time with UTC available.
- Keep the five-minute polling default. Explain how source lag and retry delays
  can leave gaps in Apple Home. Show the estimated age at the next check when
  a test provides timing. Use the shared battery gauge. Mark evidence
  screenshots as synthetic.
- Show the local service addresses only after a saved listener responds.
  Put the HTTP cleartext warning beside the network address. Give each device
  or Shortcut its own household key. Show it once and allow immediate revocation.
  Keep the owner key masked outside its section. A failed local sign-in gives
  the owner a next action beside the form. Household enrollment for hosted
  apps remains closed.

### Standalone dashboard

- Use the same battery gauge as settings. Keep the title small and the charge
  prominent. Keep the source, age and any warnings beside the reading.

### Home-screen glance (PWA)

- On phone widths, keep the masthead compact with a 24 px Harv icon and
  space for the two 44 px-high actions on one line.
- The household glance opens directly to the Thermal Battery. Center the
  battery gauge. Keep the percentage and equivalent gallons below it.
  Frost the gauge with the instruments when stale.
- Shower and shared bath pictograms show alternative estimated counts above
  the reserve. Show the estimated active charging time when available.
  Do not imply a scheduled finish when charging has yet to start.
- Keep source, age in words and UTC observation time visible. A disconnected
  shell marks its last reading stale immediately, withholds current capacity
  and refill estimates, and removes expired readings after 60 minutes.
- Use the existing household keys for the glance. The install icon uses the
  canonical Harv portrait. All color, type, spacing, motion and frost use the
  shared tokens.

### README and docs site (the storefront)
- Hero: the vessel at a real charge level, dark background, one line: "Your thermal battery, beautifully visible." Then install. Beauty first, but the install command is never more than one screen away.
- Docs pages inherit the tokens; code blocks in ink, prose in paper.
- Use labeled synthetic screenshots and fixtures in this candidate. Keep private installation evidence outside the tree.
- Demo: let the charge slider move the water in the vessel and the battery fill together. Show the two uses side by side. Keep the five Matter tiles and Harv’s glass jar in view.

### Home Palantir (the full expression, later)
- The vessel stands on the home's own map. Scorecard metrics render as quiet instrument rows under it, grades in words (Strong, Fair, Watch), never as traffic-light dots.
- Every tile carries source and age; frosted is the stale language everywhere.

## Voice

Owner language, engineer's precision. "The tank is at 30%, enough for tonight's showers and the morning warm-up." Not "Tank SOC low!!" Write like the manual Harvest should have shipped.

## Family Question Set

| Who | Question | MCP tool |
| --- | --- | --- |
| Dan | "How long is it going to take to refill the tank?" | `time_to_full` |
| Family | "How much hot water did we use yesterday?" | `yesterday_summary` |
| Family | "How long did the pump run last week?" | `week_summary` |
| Family | "Can we fit two showers and a shared bath tonight?" | `guests_tonight` |
| Family | "Can I run a wash with this much hot water?" | `laundry_ok` |
| Family | "Did hot water keep flowing while we were out?" | `leak_watch` |

See the [question census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/archive/QUESTION-CENSUS.md) for evidence and limits.

## Harv voice

**Harvest for Humans.** The human sentences are for people and carry Harv.
The agent surfaces are for agents and stay as exact, plain, and unadorned as
they want.

Harv is the little glass tank who keeps an eye on your hot water. Let him
answer in short, warm lines that sound natural spoken aloud. Give him a
little playfulness when there's room to spare and a calm, caring tone when
water is low or a reading is missing. Vary the phrasing and skip emoji,
baby talk, and catchphrases.

Keep every number and unit, along with qualifiers such as “about,”
“estimated,” and “likely.” Call an old reading “stale” and give its age.
Keep machine-facing fields as defined by the catalog.

## Maintenance rule

Design changes land here first, as token or principle edits, then Codex propagates them to surfaces in the next build lane. No surface invents its own styling. If a surface cannot express the language (Apple's tiles), we shape what we control (names, services, guidance) and say so.

*Design authority: Muse, for O'Leary Good, LLC. Companion: HARVEST-POD-MASTER-PLAN.md v2.*
