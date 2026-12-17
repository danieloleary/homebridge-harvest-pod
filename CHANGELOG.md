# Changelog

## 1.1.0

- See how many showers or shared baths fit above reserve and how many showers remain after the kids share one bath. Sustained evening flow can flag a likely bath fill.
- Ask the Forecaster (`will_it_last`) whether the tank will stay above reserve until the next assumed cheap charging window.
- Ask `time_to_full` how long a refill should take based on your home’s measured charging rate.
- Hear Harv in every human sentence across MCP and the app feed. Harvest for Humans keeps structured agent data unchanged.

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
