# Radiant variant reports

If your Harvest system serves hydronic radiant heating, tell me which of
the instruments you can see. I'm curious about the Thermal Battery, the
heat call and the equipment status that your owner app actually exposes.

Reply with what you know.

- Hardware family / variant (Radiant, equipment family if known):
- Pod firmware, plugin version, Homebridge and Node.js versions (if known):
- Transport (Native Pod or Segmented network / logger-db):
- Observation date (UTC, date only):
- Surface (owner app, Homebridge, Apple Home, Siri, dashboard or MCP):
- Which readings or capabilities appear, are missing, stale or unavailable?
  Which radiant readings are visible during ordinary owner-mode viewing?
- Expected and observed behavior, including any error code (sanitized):
- Evidence (owner report, public documentation link or labeled synthetic fixture):

Use ordinary owner-mode reads, at least 300 seconds apart for Native
polling, with backoff. Keep installer login and control operations out of
the report. Record denied reads as denied. A field that is absent differs
from a genuine zero. A reading over 15 minutes old is stale. Share field
names and units using labeled synthetic values if useful. Keep real
household readings, addresses, device IDs, credentials, pairing details,
raw captures and real installation screenshots private.

Unknowns are welcome. Add a new dated reply when firmware or behavior
changes.

[API census and evidence tiers](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md) ·
[Private security reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md)
