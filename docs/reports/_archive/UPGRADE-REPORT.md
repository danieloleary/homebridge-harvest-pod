---
title: "Harvest Pod upgrade and rollback | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest Pod upgrade and rollback”."
---

# Harvest Pod upgrade and rollback

## Draft owner notes for the next release

Back up Homebridge before updating. Keep the child bridge, its pairing settings,
accessory cache and persistent storage together. Leave the bridge paired in
Apple Home. Both test bridges kept all six accessories and their existing names.

- **Tank charge.** Look in Tank Temp details for the battery percentage.
  The original Thermal Battery stays in place. Home may display these details
  differently by client. Existing temperature names stay as saved. New setups
  get the longer spoken names Tank Temperature and Hot Water Temperature.
- **Old settings.** Remove `labelPassword` from the Harvest Pod block if you
  edit JSON. Native reads no longer use it. With this update, changing a
  setting in the plugin and saving in Homebridge drops the old field.
  Restarting alone leaves the file alone. Keep your separate owner access key.
- **Polling.** In 1.2.0, Native Pod uses a five-minute minimum. A saved
  `pollIntervalSeconds` of 60 falls back to five minutes in Native Pod
  and still means one minute for the local logger. Failed or empty reads double
  the wait up to an hour. A usable observation restores your usual wait.
- **Going back.** Stop Homebridge and restore the matching plugin version
  and private pre-update backup together. A plugin-only downgrade can leave
  a frozen charge in Tank Temp details. Use the original Thermal Battery to
  check charge. Older versions may reset custom names, and 1.0.1 needs its
  original native settings to resume polling. Avoid resetting the pairing.

## Scratch evidence

Verified on cloud Linux with Node 24.22.3 and Homebridge 2.5.1. The target
was fetched main at `bee9d14` (1.1.3). Each source revision and target used
its own local package staging script. Each route had a separate disposable
loopback child, generated identity and controller. We paired once per route
with hap-controller, stopped each process, switched plugin directories and
reconnected with the same controller keys. Only synthetic data was used.
Apple Home display, rooms, automations and Siri were not tested on clients.

| From and setup | Upgrade to 1.1.3 | Plugin-only rollback |
| --- | --- | --- |
| 1.0.1 (`11bddc9`), native fake Pod, generated `labelPassword`, explicit 60 seconds | All six names unchanged. Four GETs, no login, no credential in logs. Immediate fresh poll, then a 60-second timeout. No warning about either old field. | Original config worked. One login, `auth_success`, four GETs and a fresh poll on the old 60-second interval schedule. Without the field, pairing and cached accessories remained, but startup warned `setup_required` with `invalid_config` and made no requests. |
| 1.1.2 (`b90a79e`), SQLite logger, interval omitted, customized tank cache | Original accessory and service names survived, including Storage Tank in cache and Utility Tank and Storage Temperature on HAP. Fresh poll and 300-second timeout, as before. | Fresh poll and 300-second timeout. Tank labels reverted to Tank Temp. The original battery followed a new sample from 34% to 71%. The secondary battery stayed at 34% without warning. |

Both routes retained six cache UUIDs in order. The six original accessory IDs
and service IDs stayed stable and all six original measurement addresses
returned values on upgrade and configured rollback. Tank Temp gained one
secondary Battery service. Both older builds retained it on downgrade.
Restoring the pre-upgrade config, accessories and persist directories with
each old build removed that extra service. The same paired controller read
the original directory and measurements again. The older naming behavior
still applied.

For the native route, the fixture served the historical login endpoint and
current open reads at one address. For the logger route, we seeded distinct
labels in the stopped 1.1.2 cache before upgrading. An ordinary 1.1.2 launch
writes its own names. We inspected timer arguments in the child without
accelerating time. Main schedules after each completed read. The fixture
suite separately checks failure backoff and reset with a mock clock.
Successful starts logged `startup` and `poll_success` without plugin warnings.

## Defect fixed and checks

Main ignored the retired credential during polling, but its settings page
copied it into local preview requests and staged settings. This branch
strips the field from copies of the plugin blocks before use. No automatic
disk rewrite occurs. The UI regression caught both paths on main and passed
after the fix, preserving the child block and explicit minute interval.
The denied-read fixture also verifies a single GET without a body or login.
The rollback limitations belong to the old binaries. Restoring matching
storage is the verified recovery path.

- `npm run test:coverage` passed 48/48. Lines 93.49% (floor 86%),
  branches 89.89% (floor 83%).
- `npm run test:canary` passed 9/9 on the synthetic family SQLite replay.
- `test/ui.mjs` passed using local Chromium via Playwright Core in place of
  WebKit. Updated the outdated planned-water assertion to match current copy.
- The CI retired-phrase grep and Gitleaks 8.30.1 scans of the candidate
  and synthetic sample log found no matches.
