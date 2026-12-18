# Native-only reports

If your Homebridge child bridge reads the Pod directly over the local
network, this thread is for you. Native Pod is the intended default.
You can reply here and in your hardware variant thread.

I'd like to learn how the read-only experience feels on an ordinary Native
installation, including what happens when a reading stops arriving.

- Hardware family / variant:
- Pod firmware, plugin version, Homebridge and Node.js versions (if known):
- Transport (Native Pod, without a logger):
- Observation date (UTC, date only):
- Surface (owner app, Homebridge, Apple Home, Siri, dashboard or MCP):
- Which readings appear, are missing, stale or unavailable?
  Is there a connection, history, restart or pairing question?
- Expected and observed behavior, including any error code and relative
  time between events (sanitized):
- Evidence (owner report, public documentation link or labeled synthetic fixture):

Leave the five-minute (300-second) Native polling floor and backoff intact.
Keep the existing child bridge pairing. Use no installer login and record
denied reads as denied. A successful poll can return an old observation.
After 15 minutes of source age it is stale, even if a poll succeeds.
A missing value differs from a genuine zero.

A few sanitized event names and error codes help. Keep your keys,
passwords, pairing details, network addresses, device IDs, local paths,
real readings and real installation screenshots private. Use labeled
synthetic examples and add a new dated reply when behavior changes.

[Setup and troubleshooting](https://github.com/danieloleary/homebridge-harvest-pod#troubleshooting) ·
[Private security reporting](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/SECURITY.md)
