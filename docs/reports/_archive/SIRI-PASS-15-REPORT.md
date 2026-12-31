---
title: "Siri native pass · 1.5.4 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Siri native pass · 1.5.4”."
---

# Siri native pass · 1.5.4

**Staged for the family.** [Open the five-minute test](../../../docs/SIRI-FAMILY-TEST.md). Run on iPhone first. Have a second person repeat the two key questions. Keep the three original outcomes even when a more specific phrase works. No Apple client or household installation was accessed. Live acceptance remains open.

## What Home can answer

The earlier [Garage test](SIRI-DIAGNOSIS-14-REPORT.md) missed quantity, outlet temperature and overall health. Only the outlet maps directly to a native reading. Two temperature sensors share one service type, so asking for the room temperature can blend the readings. A dedicated **Harvest** room narrows the search. A unique sensor name gives Siri a specific probe to look for. Both are Home settings, and the actual names, rooms and cause of the misses remain unknown.

| Accessory → primary service label | [Family census](../../archive/QUESTION-CENSUS.md) | Native evidence to compare |
| --- | --- | --- |
| Thermal Battery → Thermal Battery | 1, 33 | Battery level in whole percent and charging state when known. A running pump can also be serving demand. |
| Tank Temp → Tank Temperature | 2 | Stored water temperature. Secondary Battery repeats the charge. |
| Hot Water Temp → Hot Water Temperature | 3 | Mixed outlet temperature. Never use it to declare a bath safe. |
| Water Flow → Water Flow | 48 | Valve InUse for positive flow. No quantity, identity or duration. |
| Heat Call → Heat Call | 64 | Contact open for demand. Delivery is a separate question. |
| Heat Pump → Heat Pump | 66 | Switch On above 100 W. No wattage or runtime in that answer. |

These seven questions have corresponding measurements across Native and logger-db. The remaining census questions need interpretation, history, a plan, or evidence beyond those readings. For example, use Harv’s agent for tank estimates, guest plans, laundry, yesterday, last week and leak checks. Keep uncertainty and gaps in the answer. The [25 catalog cases](../../../docs/HARVEST-POD-MCP-TEST-CASES.md) have one direct native status match (3), partial inputs for 1, 2 and 4, no complete native answer for 5–23 and no controls for 24–25. The separate tank Shortcut can speak Harv’s sentence. It cannot prove native Siri support.

## Battery and identity

Based on fetched main `a38c877`, branch `siri-pass-15`. The existing secondary Battery under Tank Temp lacked a label. [Service binding](../../../packages/homebridge/accessories.mjs) now fills only an empty read-only Name, preferring an existing display label and otherwise using **Stored Heat**. This avoids a second Thermal Battery name and explains what the percentage measures. Home can ignore the label, hide the service or show **Not Supported** on the standalone tile. Check the percent directly in both details views and use the dashboard if hidden. No new tile is promised.

The six accessory keys, primary services, configured names, pairing storage, bridge settings and Pod reads are unchanged. Switch and valve writes still snap back. After 15 minutes from observation both battery copies fault along with the other stale readings. Missing data stays distinct from zero.

## Verification and handoff

- Linux, Node 24.22.3, Homebridge 2.5.1, synthetic data. `npm run test:coverage` passed 186/186, 98.07% lines and 96.86% branches.
- [Child bridge tests](../../../test/child-bridge.test.mjs) checked cached and custom labels, paired read-only name and percentage metadata, matching battery levels, stable primary IDs across restart and reinstall, stale failures and recovery. [Log tests](../../../test/logs.test.mjs) checked redaction through failed authentication, stale and recovery events.
- Documentation links (364), whitespace and a targeted credential, pairing and address pattern scan of the candidate diff and synthetic log sample passed. `npm run check:consistency` failed with the same 13 diagnostics as a clean archive of main. The lockfile and public copy still reference 1.5.3. Release metadata was left outside this Siri change.

Muse handoff for a separately approved existing child bridge only. Preserve username, port, pairing code, configuration, storage and persistence. Compare the same Home before and after. For rollback restore the prior plugin build with the same identity and storage. Cached labels may persist. Undo temporary Home edits separately. Never remove the bridge to fix a label.

**Live results pending** for tile visibility, both probes, three original phrases, named status queries and second voice. Record client version, target match and failure category privately using the card. No installation, release or pairing changes were made on a live target.
