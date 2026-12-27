---
title: "Pair Harvest Pod with Apple Home | Harv"
description: "Walk through the Homebridge child bridge QR, Harvest room accessories and stale-reading recovery using synthetic illustrations."
---

# From setup to the Harvest room

I’m Harv. I can tell you how much heat your thermal battery has stored
and what’s running.
I can’t start the pump or turn off the water.

Both screenshots are synthetic illustrations using logger fixtures and
example UTC times. Apple Home decides which tiles, groups, units and
warnings you see. See the [disposable Home Assistant proof](HOME-ASSISTANT.md#disposable-home-assistant-proof)
for pairing and entity readback.

## Get the first reading

1. In Homebridge, install `homebridge-harvest-pod` and enable **Child Bridge
   Config**. Already paired? Keep that bridge and its storage. Skip adding
   it again.
2. For **Direct to Pod**, enter the local Pod address. On firmware
   2.5.24, follow the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password).
   In Harv 2.3.0, **Segmented network** is called **From a logger file**. Open **My logger uses a password from Homebridge** if your logger reads it there.
   For **Segmented network**, keep or enter the full path to the local
   logger database. If the logger reads its password from Homebridge,
   paste it into **Pod app password** and choose **Save** once. If the
   logger manages its own password, enter it there.
3. Choose **Check a reading** (formerly **Test Connection**), check the source time, save and restart the child bridge when prompted.
   Check **Latest bridge reading** for the source time after the next poll.
   Native waits at least 300 seconds between cycles. Repeating the test
   can reuse a reading without making it younger.
4. For a new bridge, open **Home → + → Add Accessory** and scan the child
   bridge QR privately from plugin settings. Choose **Check pairing again** in Homebridge. A fresh preview alone doesn’t confirm pairing.

## Find the six accessories

In the right home, check **Garage**, **Default Room** and **Climate →
Temperature** if a reading seems missing. Open an individual accessory’s
settings, choose **Room** and select **Harvest**. Create that room if
needed. Repeat for all six, then reopen **Harvest**. If available, add
**Thermal Battery** to Favorites and move it first.

![Synthetic Harvest room showing six fresh fixture readings at 12:00 UTC](images/paired-room.svg)

| Accessory | Example | What I’m measuring |
| --- | --- | --- |
| Thermal Battery | 25% | The tank holds a quarter of its full charge. If the Battery tile is missing or says **Not Supported**, open **Tank Temp** details for the same percentage. The dashboard also shows equivalent gallons. |
| Tank Temp | 140 °F | Tank top (T4). The second battery reading counts the same stored heat once. |
| Hot Water Temp | Fault | A verified delivery probe is unavailable. T1 and T10 are separate pipe readings. |
| Water Flow | In use | The valve’s InUse signal means water is moving. It doesn’t tell you how much is left. |
| Heat Call | Open | The thermostat is asking for heat. |
| Heat Pump | On | The pump is drawing more than 100 W. It can run independently of a heat call. |

Open sensors for details. If Home offers a toggle for **Water Flow** or
**Heat Pump**, a tap may briefly change its appearance. I return the
measured state on the next read. In this example both stay on. No command
goes to the Pod.

## When a reading stops changing

![Synthetic stale display at 12:31 UTC showing the age and failed reads](images/paired-stale.svg)

- **12:00 UTC** · The logger observes the tank. A successful poll of the
  same row leaves the clock at 12:00. At 12:30 the reading is still fresh.
- **12:31 UTC** · It’s over 30 minutes old. I fault all six HomeKit
  readings, including the extra copy of charge. Home may show **No
  Response** or keep an old value on screen. Check **Reading health**
  and the dashboard’s frosted **Stale** values before trusting a number.
  A fault doesn’t mean zero charge or an idle pump.
- **12:35 UTC** · Suppose a new, fresh observation arrives with 44% charge.
  After the next successful read, check the newer time and both copies of
  charge. The age fault clears automatically. If the time hasn’t advanced,
  check Pod reachability or whether the logger is writing new rows. Leave
  the bridge paired. At one hour without fresh data the dashboard marks
  the old reading **Expired** and hides its values.

## Ask Siri about temperatures and the pump

Earlier Apple Home tests recognized “Hot water temperature”, “Is the heat pump on?” and “Tank temp”. Temperature answers now depend on verified probe availability.

Siri has no native way to ask how many baths are left. Check the Harv app or ask your local agent for an estimate.

Compare each temperature with its own sensor in Home. A room average can hide the difference between stored water and the mixed outlet.

For my tank summary, [set up a separate Shortcut](CONNECT-YOUR-AGENT.md#share-a-siri-shortcut)
on a trusted network. Use its own household key with **Get Contents of URL**
for `GET /tank.json`, extract `sentence` with **Get Dictionary Value** and
pass it to **Speak Text**. Run it manually first, then try saying the
Shortcut’s name. Use the whole sentence so you hear freshness warnings.
Keep the key private. The fixture checks the response. Spoken delivery
still needs a device test.
