---
title: "First run and WebUI evidence | Harv archive"
description: "Archived Harvest Pod engineering report covering “First run and WebUI evidence”."
---

# First run and WebUI evidence

Branch `first-run-13` starts at `dab31ee` on main, version 1.2.1. Verified locally on Linux with Node 24.22.3, Homebridge 2.5.1 and synthetic inputs. No installed system or public release was changed.

## What the five steps prove

| Step | Evidence | What to do when evidence is missing |
| --- | --- | --- |
| Connection test | A fresh preview of this draft. Editing any field invalidates the result, including a response still in flight. | Follow the source-specific instruction beside Test Connection. A stale logger preview directs the owner to check the last write. |
| Saved settings | The editor fields match the plugin block read from disk. | Choose Save in Homebridge. |
| Running child bridge | The saved child configuration and the local state response agree on source type, and the responding process is the Homebridge child entry point. | If local access is off, enable it to verify the bridge here. Otherwise check the child status in Homebridge. |
| First fresh reading | The child records the first fresh source timestamp since startup. Preview data cannot complete this step. | Follow the current source error, such as checking the database path visible to Homebridge. |
| Pairing | The existing child pairing view reports setup, pending, QR ready or paired. | Scan the child QR in Apple Home when ready. Check bridge and pairing reads the status again. |

The settings page and companion use the same vessel, charge, equivalent gallons left, refill estimate and whole shared bath estimate. Refill time distinguishes active charging from time needed once charging starts. A stale vessel keeps the historical reading and age while current estimates disappear. The UI consumes the existing design tokens, including type, motion, material, spacing and frost. No design source or token values changed.

Reading health counts the six instruments with usable values. The last good read is the last accepted source observation, even after a subsequent poll fails. Recent answer quality measures availability across six shared owner answers per observation, over up to five distinct timestamps in memory. It measures coverage, not prediction accuracy. A duplicate replaces its entry. A stale sample contributes zero current answers. An empty poll adds no sample. A preview has its own one-sample history.

The display checks cached bridge state every 15 seconds. It never schedules a Pod test. Native polling, backoff, existing preview cooldown and all 15 MCP tool names remain unchanged.

Two README fixes restore the numbered accessory order and make the contributing link resolve from the packed README.

## Synthetic screenshots

Chromium 156 rendered a five-sample charging run at 390 × 844 and 1024 × 900. Captures extend through Reading health and stop before the connection form or Shortcut URL. The settings fixture simulates the Homebridge editor and paired status. The companion reads the fixture through the local HTTP server. These images show no installed client.

| Settings | Dashboard |
| --- | --- |
| [![Phone settings](../../../docs/images/first-run-settings-390.png)](../../../docs/images/first-run-settings-390.png) | [![Phone dashboard](../../../docs/images/first-run-dashboard-390.png)](../../../docs/images/first-run-dashboard-390.png) |
| [![Desktop settings](../../../docs/images/first-run-settings-1024.png)](../../../docs/images/first-run-settings-1024.png) | [![Desktop dashboard](../../../docs/images/first-run-dashboard-1024.png)](../../../docs/images/first-run-dashboard-1024.png) |

## Verification

- `npm run test:coverage` passed 104 tests with 97.40% lines and 95.17% branches against 97% and 94% floors. The disposable child proved the running marker, fresh timestamp, pairing, identity persistence, stale fault and recovery.
- `npm run test:canary` passed 9 tests with HARVEST_CANARY_DB pointing to a synthetic SQLite fixture from test/support.mjs.
- `node --test test/ui.mjs` passed both browser tests. HARVEST_PLAYWRIGHT selected an external Playwright installation, HARVEST_CHROMIUM selected installed Chromium and HARVEST_FIRST_RUN enabled captures. The WebKit download returned HTTP 403, so WebKit remains unverified.
- Fixtures cover edits racing previews, staged versus saved fields, unavailable local access, pending pairing, missing readings, stale data, zero flow and capacity, partial sensors and failure-specific actions. The charging fixture supplied 23 of 30 answers. Its first two samples lacked the ten minutes of history needed to estimate refill time.
- `npm run pack:local` and installation in a disposable prefix passed. Gitleaks 8.30.1 scanned the sample log and packed archive without findings. The candidate history scan runs before push.

## Open questions

- Should a future version provide a separate way to verify a running child when local access is disabled? This version leaves that state unverified. The running marker depends on the Homebridge 2.5.1 child entry point. A matching source type does not prove that a running child has reloaded every saved edit.
- Is five observations the right window for answer availability? The window and first fresh timestamp reset with the bridge process.
- Apple Home, Siri and installed dashboard behavior still need separately authorized client evidence.
