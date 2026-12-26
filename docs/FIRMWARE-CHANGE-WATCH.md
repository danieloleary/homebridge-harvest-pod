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
2. Check `system_health`. Native compares consecutive usable profile versions
   in memory and logs an `api_drift` warning on change. A restart loses that
   comparison. `firmwareKnown: false` means outside the reference list,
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

## Firmware 2.5.24

On December 24, 2026, one owner reported an automatic update from 2.5.22
to 2.5.24. Readings stopped. Two routes returned HTTP 401 with
`X-Harvest-Login: required`. On December 26 the owner logged into the
local console with the label password and followed its prompt to create an
app password. The console walk established the owner steps.

Replay the challenge with the fake Pod. Check that a missing password
withdraws coverage, a session can span polls and a second refusal triggers
backoff. In the next authorized attended check, verify the authentication
exchange and record each [read separately](API-CENSUS.md#firmware-2524-authentication).
Keep 2.5.24 outside the known firmware list pending evidence. Record any
gaps in scope, expiry and revocation without opening control pages.
