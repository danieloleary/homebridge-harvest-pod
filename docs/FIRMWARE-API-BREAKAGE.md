---
title: "Harvest Pod firmware troubleshooting | Harv"
description: "Diagnose changed or missing Harvest Pod readings after a firmware or API update while preserving your existing Homebridge pairing."
---

# When readings change after a firmware or API update

Leave the child bridge paired. Harv reads the system and cannot confirm
that the water is safe or that the equipment has stopped. For an equipment
alarm or unsafe temperature, follow the manufacturer's guidance and contact
a qualified installer. [Temperature and sensor limits](SAFETY-AND-FAILURE-MODES.md)

## Detect the change

1. In Homebridge, check **Reading health**, the source and the last
   observation time. Compare two scheduled cycles. Allow at least five
   minutes between them and longer after failures. Avoid repeated previews
   or restarts. A successful HTTP reply can repeat an old observation.
2. Look locally for `api_drift`, `poll_failure` and `stale_fault`. A firmware
   change alone is a warning. Check whether required fields, units and the
   observation clock still make sense against the [API census](API-CENSUS.md).
   A missing optional rate plan can leave the tank reading usable.
3. For Native Pod, distinguish a timeout or changed address from a denied
   read, malformed JSON or a missing timestamp. For Segmented network,
   check logger writes, the read-only database path and schema. If only
   MCP fails with HTTP 401, check the [owner key](CONNECT-YOUR-AGENT.md)
   before blaming firmware. Never try installer credentials or write routes.
   For a Pod login challenge on 2.5.24, follow the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password). For MCP alone, check the owner key.

## What owners should see

A failed poll withdraws current readings immediately. With no usable sample,
report unavailable. Keep valid zeroes distinct from missing fields. A
duplicate keeps its source timestamp. For a retained observation **over
30 minutes** old, fault HomeKit reads, show the age with the frosted stale
display and describe the reading in the past tense. At **60 minutes** hide
expired values. Keep source and observation time when known. Withhold
current estimates until fresh data returns.

Suggested owner message for a stale reading (synthetic example)

> My last tank reading is 34 minutes old, so it’s stale. I need a fresh reading to estimate how much hot water is left. Leave the bridge paired while I check again.

If no timestamp is available, say “I can’t see a usable reading yet.”
Share only sanitized error codes, software versions and the affected field.
Keep raw responses, logs, household readings and credentials private.

## Recover or roll back

- Maintainers should reproduce the failure with a synthetic fake Pod or
  disposable logger database. Test missing fields, zero, duplicate time,
  expiry and recovery on a newer observation. Run `npm run test:coverage`
  and the disposable child bridge pairing test it includes. Document the
  affected versions and review the fix and rollback plan with Muse.
- Before any live change obtain separate owner approval and a private
  Homebridge backup. If a plugin update caused the regression, select the
  last known compatible plugin version in Homebridge and restart the same
  child bridge. Preserve its username, pairing code, port, persistence,
  cached accessories and UUIDs. Do not remove the bridge or pair again.
- A plugin rollback cannot undo vendor firmware. If the vendor contract
  changed, keep affected readings unavailable until a compatible reader
  is verified. Escalate to the vendor without attempting a firmware flash.
- Confirm a newer, plausible, fresh source timestamp and restored fields.
  Check the dashboard, MCP age and existing paired HomeKit reads. Watch for
  another advancing observation before closing the incident. If readings
  still disagree, keep the incident open and report which checks failed.
