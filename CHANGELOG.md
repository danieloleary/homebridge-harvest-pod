# Changelog

## 1.1.2

- Harv now estimates evening use across short logger gaps and tells you when the forecast relies on partial evenings.

## 1.1.1

- Harv now answers all 15 MCP tools in plain language alongside the readings.

## 1.1.0

- Baths join showers: the capacity answer now counts the kids shared bath, and a long evening tub fill reads as a likely bath.
- Two new answers: will_it_last (does the tank reach the next cheap charge without touching the reserve) and time_to_full (how long a refill takes, at this house measured charge rate).
- Harv has a voice: every human sentence the brain speaks is warm and plain, in MCP and in the app feed. Harvest for Humans; the agent data underneath stays exact.


## 1.0.2

- Native Pod now needs only the local address. Remove any old Pod password from saved settings.
- Poll every five minutes by default and wait longer after failed reads, up to one hour.
- Show a redesigned Thermal Battery dashboard and a new plugin icon. Label
  connection previews and make it easier to return to live readings.
- Explain what to enter for each connection type and report invalid settings
  during setup. Keep the other HomeKit instruments updating if one fails.
- Read the logger's latest committed data, including readings still in SQLite's
  write-ahead log, without creating files beside the logger database.
- Report the installed plugin version to MCP clients and document all 13
  read-only tools. Link to Harvest Thermal from the README.
- Add issue templates and keep internal planning and paired analysis Markdown
  out of the npm package.

## 1.0.1

- Level-up hardening, the Harv dashboard and plugin icon, WAL-safe logger reads, and measured test coverage. See the GitHub release notes.

## 1.0.0

- View thermal battery charge and five supporting readings on a Homebridge
  child bridge. Read them in Apple Home or the local dashboard, ask a local
  agent through 10 read-only MCP tools, or ask Siri for a tank summary.
- Use the local Pod connection, or read the SQLite
  logger across a segmented network. Readings more than 15 minutes old fault
  in HomeKit and show their age in the app and MCP.
- Pair with the child bridge QR in Homebridge. Preserve storage and the
  existing bridge identity when upgrading.
- Local reads still need hardware verification.
  Home Assistant and Matter remain compatibility goals.

[Setup and compatibility](README.md)
