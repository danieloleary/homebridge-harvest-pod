---
title: "Test Siri with Harvest Pod HomeKit readings | Harv"
description: "Try the five-minute Siri family test for Harvest Pod accessory names and rooms. Native Siri answers remain unverified."
---

# Five minutes with Siri and Harv

“I keep an eye on the heat in your tank. My battery percentage tells you how full I am. For gallons and shower estimates, ask me through your agent.”

In the [December 17, 2026 Garage test](PAIRED-WALKTHROUGH.md), native Siri
missed the quantity, outlet temperature and summary questions. Client and
voice details for those misses are unrecorded. No native phrase or spoken
Shortcut delivery is verified.

Use an already paired, approved installation. Note the installed version so a baseline test stays separate from a candidate test. No install, reset, Shortcut or new key needed. Siri chooses its own words. These are tests, and the answers below are what to listen for.

## Before the clock starts

1. On iPhone open **Home → …** and select the right home. Look in **Garage**, **Default Room** and **Climate → Temperature**. Find each accessory in the table below. Check for duplicate names.
2. Note current rooms and labels privately. With owner approval, hold a tile → **Accessory Settings** (for a sensor, open it individually → gear) → **Room → Harvest**. If needed choose **Create New**, enter **Harvest** and save. Repeat for all six. Leave the HomePod in its actual room.
3. Reopen each accessory. Use the exact names Home shows when speaking. The script assumes the two full temperature names. If they collide, change only the outlet’s Home name to **Outlet Probe** in settings → **Done**, then reopen it. Keep custom names if they work. If staying in Garage, say “in Garage” instead.
4. In Homebridge check **Reading health**. Start with a fresh source observation, ideally under ten minutes old. If older than 15 minutes, stale, unavailable or **No Response**, pause that check until a newer usable reading arrives. A successful poll alone doesn’t count. Never score a cached number as fresh.

## 0–1 min · Find the percent

Open **Harvest**. Can you read a percentage on **Thermal Battery** at a glance? Check its details, then **Tank Temp** details → Battery (may say **Stored Heat**). Both show the same stored energy when available. Compare with the fresh dashboard percentage. Mark **tile / details only / hidden / Not Supported / mismatch**. A battery icon alone doesn’t pass. Low can appear at a displayed 25% because the threshold uses unrounded charge. Zero is a reading.

## 1–2 min · Let the family ask first

Hold the iPhone side button for Siri for each question. Have a family member try the three original phrases before giving hints.

- “How much hot water is there?” A matching tank percentage is partial. Home lacks gallons and shower estimates. Flow doesn’t answer this.
- “What’s the hot water temperature?” Expect the individual **Hot Water Temp** mixed outlet value in Home’s units. This can differ from water at the tap.
- “How’s the Harvest Thermal?” Home has no overall health answer. Check **Reading health** or ask Harv’s agent for system health.

## 2–4 min · Try one reading at a time

| Find in Home | Say exactly | Compare with the individual reading |
| --- | --- | --- |
| Thermal Battery | “What’s the battery level of Thermal Battery in Harvest?” | Stored heat %, never the phone’s charge. Siri may lack this intent. |
| Hot Water Temp | “What’s the temperature of Hot Water Temperature in Harvest?” | Mixed outlet. If renamed, try “What’s the temperature of Outlet Probe in Harvest?” |
| Tank Temp | “What’s the temperature of Tank Temperature in Harvest?” | Storage. If renamed, try “What’s the temperature of Storage Probe in Harvest?” |
| Heat Pump | “Is Heat Pump on in Harvest?” | On above 100 watts, otherwise off. This alone can’t tell you I’m charging. |
| Heat Call | “Is Heat Call open in Harvest?” | Open means the thermostat wants heat. Closed means no call. |
| Water Flow | “Is Water Flow in use in Harvest?” | In use for positive measured flow, idle at zero. No person or appliance identified. |

If time allows, compare “What’s the tank temperature?”, “Is the heat pump on?”, “Is the house calling for heat?”, “Is hot water running?” and “How much hot water is left?” with the same rows. For “Is Thermal Battery charging in Harvest?” check the battery’s charging flag, if visible. Unknown is a reason to skip.

Ask for status only. Leave switches and valves alone. A room average, range or wrong sensor fails. If the two probes round to the same value and Siri doesn’t identify one, mark unclear and retry when they differ. If a reading changes, reopen Home and compare the same observation.

## 4–5 min · Repeat and score

Have another family member repeat the outlet and battery questions on HomePod if available, otherwise on iPhone. Say “Hey Siri” before each on HomePod. On a miss, retry once without “in Harvest” and record that separately.

Keep a private note per attempt with UTC time, client and OS, room, anonymous voice label, phrase, fresh reference and reply. Share only question number or phrase without household labels, client type and **match / partial / wrong target / no match / unavailable / unclear / skipped**. Record the tile result separately. A named retry never replaces a failed original. Restore temporary labels and rooms if desired.

For a spoken tank summary, try the [separate Shortcut](CONNECT-YOUR-AGENT.md#share-a-siri-shortcut) only if already configured. Keep its whole sentence, including age warnings. Score it separately from native Siri.
