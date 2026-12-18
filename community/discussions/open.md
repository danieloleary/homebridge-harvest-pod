# Open variant reports

If you own a Harvest Open, I'd love to learn which instruments you can see.
Open can pair with third-party equipment. Let's learn which capabilities
actually appear in the owner app and in Harv's read-only surfaces.

Reply with what you know.

- Hardware family / variant (Open, equipment family if known):
- Pod firmware, plugin version, Homebridge and Node.js versions (if known):
- Transport (Native Pod or Segmented network / logger-db):
- Observation date (UTC, date only):
- Surface (owner app, Homebridge, Apple Home, Siri, dashboard or MCP):
- Which readings or capabilities appear, are missing, stale or unavailable?
  Does the owner app show heating, cooling or other equipment capabilities?
- Expected and observed behavior, including any error code (sanitized):
- Evidence (owner report, public documentation link or labeled synthetic fixture):

Ordinary owner-mode viewing is enough. Keep Native polling at or above
300 seconds with backoff, record denied reads as denied, and use no
installer login. A field that is absent differs from a genuine zero.
A reading over 15 minutes old is stale. No raw captures, addresses,
credentials, pairing details, household readings or real installation
screenshots, please. Share response field names and units with synthetic
values if useful.

A report with unknowns is welcome. We can update it as firmware and the
plugin change. Please add a new dated reply when something changes.

[API census and evidence tiers](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md) ·
[Private security reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md)
