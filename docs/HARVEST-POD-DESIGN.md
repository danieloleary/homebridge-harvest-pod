---
title: "Harvest Pod design language | Harv"
description: "The design authority for the Harvest Pod vessel, read-only readings, owner language and stale presentation across Harv surfaces."
---

# Harvest Pod by O'Leary Good: Design Language

**Muse designs, Codex maintains.** This document is the design authority for every surface the project ships: the Homebridge settings UI, the README and docs site, the Home app presentation guide, and the Home Palantir. Ultra premium is the bar. The audience is small and technical; we design for the owner who notices.

**Revised v2 · December 14, 2026**

## The idea

The Harvest system stores heat the way a battery stores charge, in a tall steel vessel in the garage. Nobody sees it. Our design makes the invisible vessel the hero of every screen: **one vessel, one number, warmth you can watch.**

The references are Apple's materials and restraint, the instrument clarity of Teenage Engineering, the warmth of a well-lit room at night, and the engineered softness of a Duffy bear. Avoid rainbow dashboards, blinking alerts, and smart-home clip art.

## Principles

1. **One hero.** Tank charge is the headline on every surface. Everything else is supporting instrumentation, visibly quieter.
2. **Water and heat have distinct colors.** The app uses blue for water and amber-to-coral for heat. Cooling and free cooling use slate blue. Neutrals carry the rest. [Companion app design](app-design.md)
3. **Honesty is a visual state.** Fresh data glows at full strength. Aging data dims. Stale data frosts over (desaturated, reduced opacity, age labeled in plain words). The freshness contract from the engineering plan is rendered, not just implemented.
4. **Slow motion.** Charge moves like liquid settling. Ease transitions over 600–900 ms. A chip settling or a highlight catching the meniscus can have a hint of spring. Keep the liquid itself steady.
5. **Instruments, not decorations.** Tabular numerals, real units, small-caps labels with letterspacing. No emoji in product UI. No exclamation marks. Confidence is quiet.
6. **Apple materials, and cute is a requirement.** Use frosted glass with depth, vibrancy for text over color, soft layered shadows, continuous corners, and SF type. Show the heat through the glass. Generous radii, pill states, a soft meniscus, a glossy highlight, and candy saturation give the vessel crafted warmth. Keep it free of emoji, clip art, and mascot faces. Apply the smile test. Would a tired parent glance at the vessel at 22:00 and smile before reading the number? The data rules and the smile test both apply.

## Tokens (ship as design-tokens.json in the repo; every surface consumes them)

- **Ink:** #101418 (primary text on light, primary background on dark)
- **Paper:** #F7F4EF (warm off-white, light surfaces)
- **Heat gradient:** #FFB03A (charged low) to #FF6B35 (charged high), reserved for heat
- **Water gradient:** #8ECDF5 at the surface, #3E9BE0 in the middle, and #1668B4 at the bottom. Use the same water stops in the dashboard vessel and synthetic readings. The wheat stalk is Ink.
- **Cool:** #5B8DEF slate blue, reserved for cooling and free-cooling states only
- **Muted:** #8A9199 (secondary text, aged data)
- **Frost:** stale state = saturate(0.2) opacity(0.55) on the element, plus its age in words
- **Type:** SF Pro on Apple surfaces, Inter elsewhere. Hero numeral: 56-72 pt, tabular, weight 600. Labels: 11 pt small caps, 0.08em tracking.
- **Radius:** vessel 22 px, cards 24 px, chips 999 px. Keep card corners at 16 px or more. Space elements on an 8 pt grid.
- **Material:** Use Paper at 72% over a backdrop with saturation 1.6 and blur 18 px. Use a 1 px white hairline at 50% and an Ink shadow at 10% with offset 0 8 px and blur 28 px. Use Ink at 78% for dark surfaces with the same backdrop. Soften the liquid's white top highlight at 35% with blur.
- **Dashboard units.** Use a quiet text button beside the instruments to switch between °F with US gallons and °C with liters. Keep the observation age visible and the original safety guidance intact. Use the existing text-button style.
- **The vessel:** a vertical rounded vessel, fill height = charge %, blue water gradient, a thin meniscus line at the surface, gallons and % beneath. Use it for the widget and loading state.
- **Harv icon:** Use square exports of the [original portrait](images/harv/harv.png) for the settings header, README, Pages, verification and home screen. Keep the wheat, glass tank, smile and orange heat core visible.

## Surfaces

### Apple Home (we advise, Apple renders)
- Tank charge on the Battery service so the tile reads as a gauge.
- Keep the readings from one source observation together. Tank Temp comes from the tank top, T4 when present. T1 and T10 remain named pipe probes. Hot Water Temp requires a verified delivery probe. Show the same capped SOC, calculated charge and disagreement notice across the vessel, app and agents. Keep the canonical Harv artwork and wheat sprout.
- Naming: owner language, no room prefixes (Apple adds the room), no jargon, no state suffixes (the state carries it). Final set (Owner, Dec 14, 2026, superseding the first pass): Thermal Battery, Tank Temp, Hot Water Temp, Water Flow, Heat Call, Heat Pump.
- Service identity must tell the truth (Owner, Dec 14, 2026: the binary signals "aren't motion sensors"). Canonical mapping: tank charge = Battery; temperatures = Temperature Sensor; hot water flow = Valve (In Use); heat call = Contact Sensor (it is a signal); SANCO2 run state = read-only Status Switch, renamed Heat Pump (it is a machine; contact identifies nothing, owner ruling Dec 14, 2026). Rule: signals get sensors, machines get switches. The public build's endgame for the heat pump is a HeaterCooler service (Heating / Cooling / Idle). A service that misidentifies its signal is a design defect, not a shortcut.
- The README guides the owner through pairing, grouping the accessories in a room such as Garage, and placing Thermal Battery first in favorites. The favorite is the widget strategy for the Home tab, Control Center, and Lock Screen.

### Homebridge settings UI (ours, make it beautiful)
- First screen is the vessel, live, with the Pod's state in one line ("Charging from the heat pump, ready for the evening peak").
- The dashboard labels stale readings with their age and uses the existing frost
  treatment. The Heat Pump row shows a stale or unavailable status when its
  current power can't be read. The vessel sentence names a failed source.
- Put the storage floor and mixed-water scald ceiling together in temperature
  guidance. Use the existing vessel sentence for this guidance and for fresh
  readings outside those bounds. [Safety and failure modes](SAFETY-AND-FAILURE-MODES.md)
- Place the Comfort ledger below the vessel and its quiet instruments. Lead
  its sentence with supported good news about tonight's hot water when the
  forecast permits. Label warmth bought in the morning, coast tonight,
  vacation hold, and learned schedule in owner language. Keep uncertainty and
  coverage in the text. Apply the existing material, spacing and stale
  treatment. Learned time ranges are observations, and programmed settings
  remain unavailable.
- Native setup asks for the local Pod address. Test Connection fills the vessel when a reading is available.
- Logger mode presented as "Segmented network" with equal dignity, not as a fallback apology.
- Settings are few, grouped, and written in owner language. No raw JSON required for the happy path.
- The settings glance puts charge, estimated shared baths, heat pump status and
  reading age together, with a clear route to Harv immediately below. Show
  the active connection and Test Connection next. On settings, show a short
  reading summary with any current temperature warnings and disclose the full
  vessel sentence and safety guidance on demand. Keep the app setup, extra
  readings, setup progress, household keys and advanced options closed until
  needed. Surface the Apple Home QR during pairing. A confirmed local app
  address may be opened directly when reachable from the owner's device.
  Use the existing tokens and vessel; evidence screenshots carry a visible
  synthetic label.
- In Advanced settings, recommend the five-minute polling default and explain
  that HomeKit can show No Response at intervals of 30 minutes or longer. Show
  when the displayed live or preview reading goes stale, in UTC from its source
  observation time. Use the existing settings text and status treatment.
- Show a new household key once and list active keys by name. Use explicit
  Generate, Revoke, and Show key actions. Put the HTTP cleartext warning next
  to the local access switch.
- Show the local service addresses for the dashboard, household glance, and
  owner MCP in settings. Explain the different key scopes and distinguish
  the Pod address from the Homebridge address. A failed local sign-in gives
  the owner a next action beside the form. Household enrollment for hosted
  apps remains closed.

### Home-screen glance (PWA)

- On phone widths, keep the masthead compact with a 24 px Harv icon and
  space for the two 44 px-high actions on one line.
- The household glance opens directly to the Thermal Battery. Use Harv's
  existing model sheet for the four illustrative water levels, with the exact
  charge percentage and a refill arc carrying the reading. Keep the
  illustrations quiet and frost them with the instruments when stale.
- Shower and shared bath pictograms show alternative estimated counts above
  the reserve. The refill arc shows charge toward full, with the brain's
  estimated active charging time when available. Do not imply a scheduled
  finish when charging has yet to start.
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

See the [question census](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/QUESTION-CENSUS.md) for evidence and limits.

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
