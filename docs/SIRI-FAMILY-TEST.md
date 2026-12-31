---
title: "Test Siri with Harvest Pod HomeKit readings | Harv"
description: "Try three phrases recognized in earlier Apple Home tests. Check each answer against the current reading."
---

# Five minutes with Siri and Harv

“I’m Harv. I keep an eye on your thermal battery. The percentage tells you how much heat is left in the tank. For gallons and shower estimates, ask me through your agent.”

Earlier Apple Home tests recognized “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. Temperature answers now depend on verified probe availability.

Siri has no native way to ask how many baths are left. Check the Harv app or ask your local agent for an estimate.

Compare each temperature with its own sensor in Home. A room average can hide the difference between stored water and the mixed outlet.

## Before the clock starts

Keep your existing bridge paired. In **Reading health**, check the source time. Pause if the reading is missing or over 30 minutes old. A repeated reading keeps its original time.

Open Home and find the [five default accessories](PAIRED-WALKTHROUGH.md). Include **Hot Water Temp** only if you configured a verified delivery probe. Check for duplicate names. If you use a room other than **Harvest**, use its name in the optional tests.

## 0–1 min · Find the percent

Check **Thermal Battery**, then **Tank Temp** details for a second copy of the same charge. Home may hide the battery or show **Not Supported**. Compare with the fresh dashboard percentage. Zero is a reading.

## 1–2 min · Try the three phrases

Hold the iPhone side button and say each phrase at the top of this guide. Compare the answers with **Hot Water Temp**, **Heat Pump** and **Tank Temp**, in that order. The pump switch shows measured status. Leave it alone.

## 2–4 min · Optional tests

The following variations are unverified. Try them if Siri picks the wrong sensor or misses a name.

| Find in Home | Say exactly | Compare with the individual reading |
| --- | --- | --- |
| Thermal Battery | “What’s the battery level of Thermal Battery in Harvest?” | Stored heat %, never the phone’s charge. Siri may lack this intent. |
| Hot Water Temp | “What’s the temperature of Hot Water Temperature in Harvest?” | Try this only with a configured, verified delivery probe. |
| Tank Temp | “What’s the temperature of Tank Temperature in Harvest?” | Tank top (T4 when present). Expect a fault without a valid tank-top reading. |
| Heat Pump | “Is Heat Pump on in Harvest?” | On above 100 watts, otherwise off. This alone can’t tell you I’m charging. |
| Heat Call | “Is Heat Call open in Harvest?” | Open means the thermostat wants heat. Closed means no call. |
| Water Flow | “Is Water Flow in use in Harvest?” | In use for positive measured flow, idle at zero. No person or appliance identified. |

If time allows, compare “What’s the tank temperature?”, “Is the house calling for heat?”, “Is hot water running?” and “How much hot water is left?” with the same rows. For “Is Thermal Battery charging in Harvest?” check the battery’s charging flag, if visible. Unknown is a reason to skip.

Ask for status only. Leave switches and valves alone. A room average, range or wrong sensor fails. If the two probes round to the same value and Siri doesn’t identify one, mark unclear and retry when they differ. If a reading changes, reopen Home and compare the same observation.

## 4–5 min · Repeat and score

Have another family member repeat those three phrases. Use HomePod if available, otherwise iPhone. Say “Hey Siri” before each on HomePod. Record any retry separately.

Keep a private note per attempt with UTC time, client and OS, room, anonymous voice label, phrase, fresh reference and reply. Share only question number or phrase without household labels, client type and **match / partial / wrong target / no match / unavailable / unclear / skipped**. Record the tile result separately. A named retry never replaces a failed original. Restore temporary labels and rooms if desired.

For a spoken tank summary, try the [separate Shortcut](CONNECT-YOUR-AGENT.md#share-a-siri-shortcut) only if already configured. Keep its whole sentence, including age warnings. Score it separately from native Siri.
