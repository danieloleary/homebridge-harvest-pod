# Changelog

## Unreleased

- HomeKit faults when the last reading passes 15 minutes old. At one hour
  the dashboard marks the reading expired and hides its old values.
- Pod readings keep updating when optional equipment or software details
  are unavailable. System health reports when those details were last read.
- Logger readings recover after a clock step. When paired tank readings
  disagree, other measurements can still update.

## 1.2.1

- Documentation only: shorter, owner-first readme. No behavior change.

## 1.2.0

- Refill time uses the tank's capacity and unrounded charge. Logger readings
  show when the plugin uses an assumed capacity.
- Native Pod reads have a five-minute minimum interval. Local requests have
  tighter limits, and history queries share one read-only logger snapshot
  between polls.
- If a read fails or comes back empty, current readings become unavailable
  and HomeKit reports a fault. Stale readings still show their source time.
- Saving the plugin settings drops the retired Pod password. The upgrade
  guide covers keeping your existing Homebridge pairing and restoring a backup.
- Expanded automated checks cover the 15 agent tools, forecast and refill
  limits, and recovery after an outage.
- The dashboard uses consistent blue water, heat accents, and card shapes.
  Setup examples show the updated vessel.
- The smaller npm download keeps the owner guide, accessory reference, and
  artwork. The project site carries the full documentation.
- The privacy report records which connections the plugin made with a
  simulated Pod and explains how the optional local listener shares data.
- Troubleshooting covers mesh Wi-Fi, stale readings, charge in Apple Home,
  and the units used on each screen.
- Support forms ask for short, redacted logs. Security reports have a
  private intake path.
- The contributor guide shows how HomeKit, the dashboard, and agents share
  the same readings and estimates.

## 1.1.3

- New installs name the temperature sensors "Tank Temperature" and
  "Hot Water Temperature" so spoken questions match. Upgrades keep your
  existing names and pairing, and a name you set in Apple Home now survives
  a restart.
- Tank Temperature details in Apple Home now also show the tank charge,
  charging state, and low-charge warning.
- The readme thanks the Harvest team and links to Harvest Thermal.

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
