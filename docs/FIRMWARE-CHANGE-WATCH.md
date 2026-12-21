---
title: "Watching for Harvest Pod firmware changes | Harv"
description: "Review reports of changed Pod readings and use synthetic replays to check for firmware changes without monitoring households."
---

# Watch for firmware changes

The maintainer reviews drift weekly and after an owner reports a change.
This is a manual review. Harv runs no fleet monitor. Use synthetic replays
unless Dan has separately authorized a specific private canary.

1. Compare the last two authorized receipts. Record plugin and firmware
   versions, transport, whether source time advanced, missing fields,
   changed units, and whether fresh reads recovered. Keep the receipts private.
2. Check `system_health`. Native logs one `api_drift` warning when a fresh
   observation first differs from the confirmed version. Two matching
   readings with advancing source times confirm a change or recovery.
   A missing profile breaks the streak. A restart clears the baseline. `firmwareKnown: false` means outside the reference list,
   and null means unknown. A logger without profile data cannot establish
   a firmware change. Neither a familiar version nor a successful poll
   proves that the measurements are compatible.
3. Compare status, properties, profile and software metadata with the
   [API census](API-CENSUS.md). Use scheduled reads and respect backoff.
   Treat a missing rate selector separately from lost tank telemetry.
   If time stalls, units change or readings disappear, follow the
   [breakage guide](FIRMWARE-API-BREAKAGE.md) and flag affected claims to Muse.
4. Reproduce changed shapes using invented values. Run `npm run test:canary`
   and `npm run test:coverage`. Include a duplicate, a stale observation,
   a missing field, a measured zero and recovery. Update the census and
   known versions only after evidence review. Stage owner guidance for
   approval. Never post logs, probe write routes or recommend re-pairing.

Synthetic example — a new version with advancing observations and missing
software metadata warrants investigation. Keep usable tank readings and
describe software status as unknown. A changed temperature scale requires
withholding the affected interpretation until verified.
