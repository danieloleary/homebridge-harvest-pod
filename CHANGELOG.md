# Changelog

## 1.0.0

- View thermal battery charge and five supporting readings on a Homebridge
  child bridge. Read them in Apple Home or the local dashboard, ask a local
  agent through 10 read-only MCP tools, or ask Siri for a tank summary.
- Use the local Pod connection with a supported session, or read the SQLite
  logger across a segmented network. Readings more than 15 minutes old fault
  in HomeKit and show their age in the app and MCP.
- Pair with the child bridge QR in Homebridge. Preserve storage and the
  existing bridge identity when upgrading.
- Native login is fixture-tested and needs a supported response from hardware.
  Home Assistant and Matter remain compatibility goals.

[Setup and compatibility](README.md)
