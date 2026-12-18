# Multifamily variant reports

If your Harvest system serves a multifamily installation, I'd love to
understand what a resident can see on the owner-facing surfaces. The goal
is to learn where shared equipment and owner-visible readings differ,
while respecting each household's privacy.

Reply with what you know.

- Hardware family / variant (Multifamily, equipment family if known):
- Pod firmware, plugin version, Homebridge and Node.js versions (if known):
- Transport (Native Pod or Segmented network / logger-db, if available):
- Observation date (UTC, date only):
- Surface (owner app, Homebridge, Apple Home, Siri, dashboard or MCP):
- Which readings or capabilities appear, are missing, stale or unavailable?
  Are the readings for an owner-accessible instrument or shared equipment?
- Expected and observed behavior, including any error code (sanitized):
- Evidence (owner report, public documentation link or labeled synthetic fixture):

Report only what you are authorized to view through ordinary owner-mode
reads. Keep Native polling at or above 300 seconds with backoff. Use no
installer login and record denied reads as denied. A field that is absent
differs from a genuine zero. A reading over 15 minutes old is stale.
Please keep building names, unit numbers, resident details, addresses,
device IDs, credentials, pairing details, real readings, raw captures and
real installation screenshots private. Use synthetic field examples.

We have questions to answer here. Unknowns are welcome, and dated replies
can track changes over time.

[API census and evidence tiers](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/API-CENSUS.md) ·
[Private security reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md)
