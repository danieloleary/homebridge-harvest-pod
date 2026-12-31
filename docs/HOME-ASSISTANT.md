---
title: "Your thermal battery in Home Assistant | Harv"
description: "See stored heat, temperatures and equipment status in Home Assistant. Pair a separate Homebridge child through HomeKit Device and keep Apple Home paired."
---

# See your Thermal Battery in Home Assistant

Keep Apple Home paired. Give Home Assistant its own unpaired Homebridge
child bridge. Both bridges can read the same logger database. Your thermal
battery stores heat for home heating and hot water. Its charge tells you
how much heat is stored.

[Set up a second bridge](#run-a-second-homebridge-instance) ·
[Pair the child bridge](#pair-the-child-bridge) ·
[Disposable proof](#disposable-home-assistant-proof)

## What we verified in Home Assistant

On **December 26, 2026** (Pacific time), Home Assistant Core 2026.12.1
paired through **HomeKit Device** with a private Harv **2.3.0** child on
Homebridge 2.5.1. The child read a private, read-only copy of the same
logger database as the production bridge. All 19 entities matched the
expected readings and diagnostics for the same observation.

The test paused updates to the copy. At the 30-minute fault, Home Assistant
briefly held the last values. About 37 seconds later it marked all six
previously available readings `unavailable` **without a reload**. All six
recovered with the same IDs when updates resumed. Hot Water Temp stayed
unavailable throughout because the installation lacked a verified delivery probe.

**The production pairing was untouched.** Pairing your own Home Assistant
child is your step. The test used an isolated Docker network. Check discovery
and routing on your own network.

On **December 27, 2026**, a separate synthetic test on Harv **2.3.1**
verified all 19 entities through HomeKit Device. Home Assistant marked the
stale readings unavailable without a reload and recovered the same entities
when the fixture resumed.

## Run a second Homebridge instance

If your Harvest Pod child is already paired with Apple Home, leave its
settings and storage in place. HomeKit Device needs an unpaired child.
Run a second Homebridge instance with its own **Child Bridge Config**.

On the logger host, use a private account with read access to the SQLite
database and its sidecar files. Use Node 24.22.3 and npm. The second instance
uses the **From a logger file** option. Your existing logger handles Pod authentication.
The second child reads the database every five minutes. It needs only the
file path. The optional dashboard and agent listener stays off.

1. In a private terminal, set `LOGGER_DB` to the absolute path of the existing
   logger database. Replace the example path. Check that TCP ports 52101
   and 52102 are free, or choose two other unused ports in the example.

   ```sh
   export LOGGER_DB="/absolute/path/to/harvest.db"
   ```

2. Run this once. It creates a new directory and stops if it already exists.
   The parent and child each get a new HomeKit username, port and private
   pairing code. Keep this directory separate from your Apple Home installation.

   ```sh
   bash <<'BASH'
   set -euo pipefail
   umask 077
   base="$HOME/.harv-ha"
   mkdir "$base"
   npm install --prefix "$base" --ignore-scripts \
     homebridge@2.5.1 homebridge-harvest-pod@2.3.1
   node - "$base" "$LOGGER_DB" <<'NODE'
   const { randomBytes, randomInt } = require('node:crypto')
   const { mkdirSync, statSync, writeFileSync } = require('node:fs')
   const { isAbsolute, join } = require('node:path')
   const [, , base, dbPath] = process.argv
   if (!isAbsolute(dbPath) || !statSync(dbPath).isFile()) {
     throw new Error('Use the full path to the logger database')
   }
   function identity(name, port) {
     const username = ['02', ...randomBytes(5).toString('hex').match(/../g)]
       .join(':').toUpperCase()
     const pin = String(randomInt(10_000_000, 98_765_432))
       .replace(/^(...)(..)(...)$/, '$1-$2-$3')
     return { name, username, port, pin }
   }
   const config = {
     bridge: identity('HA Parent', 52101),
     platforms: [{
       platform: 'HarvestPod', name: 'Harvest Pod', dbPath,
       pollIntervalSeconds: 300, listenerEnabled: false,
       _bridge: identity('Thermal Battery HA', 52102)
     }]
   }
   mkdirSync(join(base, 'storage'))
   writeFileSync(join(base, 'storage', 'config.json'), JSON.stringify(config, null, 2))
   NODE
   BASH
   ```

3. Start the second instance in the foreground. Leave it running while you
   pair. Homebridge can print setup codes in the terminal. Keep the output
   private. For later starts, reuse this command and the same storage
   directory so Homebridge retains the pairing and accessory IDs.

   ```sh
   base="$HOME/.harv-ha"
   "$base/node_modules/.bin/homebridge" -U "$base/storage" \
     -P "$base/node_modules" --strict-plugin-resolution -Q
   ```

4. In another private terminal, read the **child** code. Keep it private.
   The parent has its own code.

   ```sh
   node -p 'require(process.env.HOME + "/.harv-ha/storage/config.json").platforms[0]._bridge.pin'
   ```

## Pair the child bridge

1. Get the pairing code for **Thermal Battery HA** from the second instance.
   If you already have a dedicated unpaired child, open the Harvest Pod
   plugin settings. Enable **Child Bridge Config** for that child, choose
   **From a logger file** and enter the full database path. Choose **Check a
   reading**, check the source time, save and restart the child when prompted.
   Under **Apple Home → Use a pairing code**, use the code beside the child
   QR. Leave the QR unscanned.
2. In Home Assistant, open **Settings → Devices & services → Discovered**.
   Under [HomeKit Device](https://www.home-assistant.io/integrations/homekit_controller/)
   (`homekit_controller`), select the child by name. Leave **HA Parent**
   unpaired. Choose **Add** (**Configure** in some versions), enter the
   child code and choose **Submit**.
3. Assign the devices to an area. Open the new entry and check the
   entity list, including diagnostics. Under **Settings → Tools → States**,
   look up each ID and check its state, unit and device class.

If discovery stalls, check that the child is running and still unpaired.
Enable Zeroconf and allow multicast DNS and the child's TCP port between
Home Assistant and Homebridge. The logger can stay on the Pod network.

If your logger reads its password from Homebridge, keep **My logger uses a
password from Homebridge** in the logger's existing setup. The second
instance only needs read access to the database.

For a dedicated child with its own direct connection, use **Direct to Pod**
and the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password)
on firmware 2.5.24. The December 26 test used the logger path.

## Check the entities

The default entry has six devices including the bridge. Expect six readings,
four Problem diagnostics and six Identify buttons. A verified delivery probe adds
one device, one reading, one Problem diagnostic and one Identify button. The buttons are actions
and can show `unknown`. Home Assistant may prefix your IDs with the area.
Use the IDs in your own entry.

| Accessory | Example entity ID | What to check |
| --- | --- | --- |
| Thermal Battery | `sensor.thermal_battery` | Stored heat, rounded to a whole percent |
| Tank Temp | `sensor.tank_temp_stored_heat_battery` | The same stored heat percentage |
| Tank Temp | `sensor.tank_temp_tank_temperature` | Tank-top probe T4, in °F or °C |
| Hot Water Temp | `sensor.hot_water_temp_hot_water_temperature` | Optional delivery temperature from a configured, verified probe |
| Water Flow | `switch.water_flow` | `in_use` is true during measured flow and false at zero flow |
| Heat Call | `binary_sensor.heat_call` | A call for heat, shown as an opening sensor |
| Heat Pump | `switch.heat_pump` | Whether the pump is running |

Both battery diagnostics report the same stored heat. Neither measures a
sensor battery or provides an independent check. Use **Thermal Battery**
for your card. Harv keeps both fresh readings visible when it pauses use and refill estimates.
HomeKit rounds temperatures to tenths of a degree Celsius, so a converted
Fahrenheit reading can differ slightly from the dashboard.

Water Flow and Heat Pump are read-only status indicators. Home Assistant
shows them as switches. Harv restores the measured state and sends no
command to the Pod. Use `in_use` for water flow. A call for heat and a
running pump are separate signals.

## Check freshness before automating

Harv ages readings from the logger observation. In the private test, the
sample was still fresh after 15 minutes. Once the sample passes 30 minutes,
Harv faults the HomeKit reads. The Problem sensors can turn on before
the values disappear. A configured Hot Water Temp sensor flags a missing delivery sample.

Neither battery has a Problem flag. Home Assistant's state timestamp
records a client update and can be minutes later than the source observation.
Check the source time and freshness in the
[Harv dashboard](https://github.com/danieloleary/homebridge-harvest-pod#dashboard-agents-and-the-shortcut)
before acting. A Glance card can still show the old charge during the
delay. The delay varies with the timing of Home Assistant reads.

## A Glance card for charge first

To create a dashboard, choose **Settings → Dashboards → Add dashboard →
New dashboard from scratch**. In **Edit dashboard**, choose **Add card →
Browse all cards → Manual**. Paste this
[Glance card](https://www.home-assistant.io/dashboards/glance/) and replace
the first ID with your Thermal Battery sensor. Leave the other two entries
commented for a HomeKit-only setup.

```yaml
type: glance
title: Thermal Battery
columns: 1
entities:
  - entity: sensor.example_thermal_battery
    name: Charge
  # - entity: sensor.example_equivalent_gallons
  #   name: Equivalent gallons
  # - entity: sensor.example_baths_tonight
  #   name: Baths tonight
```

HomeKit carries neither equivalent gallons nor the bath estimate. The
[Harv dashboard](https://github.com/danieloleary/homebridge-harvest-pod#dashboard-agents-and-the-shortcut)
shows all three when available. Rounded charge alone can't tell you how
many baths are left. If you have separate sensors with reliable freshness
checks, replace the last two IDs, uncomment their rows and set `columns: 3`.
Check the preview before saving.

## Disposable Home Assistant proof

This synthetic test uses Home Assistant Core 2026.12.1, a fresh child and
a fixture logger. The runner checks seven readings and reports five Problem
diagnostics. It skips Identify buttons and **reloads the integration** while
the sample is stale. The private test above observed automatic expiry.

### Run the proof yourself

From the repository root, use Node 24.22.3, npm and a running Linux Docker
engine. Use a checkout with disposable `node_modules`. The runner starts
both containers on an internal network and publishes no ports. Allow up to
eight minutes for recovery alone, plus downloads, startup and the stale check.

The commands below use temporary copies of the driver and observer. They
start the sample at 28 minutes 30 seconds old, leaving 90 seconds before
expiry. The recovery row supplies 96.316 equivalent gallons, which agrees
with 44% of the fixture's 218.9-gallon capacity. The observer waits up to
480 seconds for recovery. The checkout's proof scripts stay intact.

```sh
bash <<'BASH'
set -euo pipefail
npm ci --ignore-scripts
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
driver=scripts/ha-proof
sed -e 's/810_000/1_710_000/' -e 's/gallons: 75,/gallons: 96.316,/' \
  "$driver/bridge.mjs" > "$work/bridge.mjs"
sed 's/timeout=330/timeout=480/' "$driver/observe.py" > "$work/observe.py"
sed -e '/^cd /d' \
  -e 's|"$PWD/scripts/ha-proof:/driver:ro"|& -v "$work/observe.py:/driver/observe.py:ro"|' \
  -e 's|"$PWD:/repo:ro"|& -v "$work/bridge.mjs:/repo/scripts/ha-proof/bridge.mjs:ro"|' \
  "$driver/run.sh" > "$work/run.sh"
export work
bash "$work/run.sh"
BASH
```

The runner prints UTC evidence from the entity registry and States API.
It removes its containers, network and volumes on exit. The shell removes
the temporary files. If the runner reports `Timed out waiting for bridge stale fault`,
repeat the block once. One corrected run missed the event and a repeat
passed. The cause remains unknown.

### Read the result

| Stage | Expected synthetic readings |
| --- | --- |
| Fresh | Both charge sensors show 25%, Tank Temp shows 59 °C, and flow, call and pump are on. Hot Water Temp is unavailable and its Problem flag is on. |
| Switch checks | Both switches briefly showed off and were back on at three seconds in the corrected run. Water Flow reported `in_use: true`. |
| 12 seconds after the fault | The last values can still show. All five Problem sensors are on. |
| After the runner reloads HomeKit Device | All seven readings are `unavailable` and all five Problem sensors stay on. |
| Recovered | Both charge sensors show 44%, Tank Temp shows 60 °C, flow, call and pump are off, and `in_use` is false. Only Hot Water Temp remains unavailable with its Problem flag on. |

Switch timing can vary. In a separate synthetic run, Water Flow still showed
off at three seconds with `in_use: true`. Use the measured `in_use` value.

Look for `recovered` with the original seven IDs. The corrected procedure
passed on Harv 2.3.0 on December 26 and Harv 2.3.1 on December 27, 2026.

The [native component sandbox](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/archive/HA-NATIVE-17-REPORT.md)
has its own 15-minute deadline and sits outside the npm package. Harv uses
HomeKit through Homebridge. Matter pairing remains unverified.
