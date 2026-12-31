# Changelog

Dates use UTC. Published versions use their npm publication date.

npm also lists `0.0.0-stage` (2026-12-16), a temporary publishing
placeholder. The first stable Harv release was 1.0.0.

## Unreleased

- The Harv demo shows how much hot water is left as you move the charge slider. See the five Matter tiles in Apple Home and find the HomeKit guide for Home Assistant.

## 2.3.6 - 2026-12-31

- HomeKit keeps fresh charge visible on Thermal Battery and Stored Heat
  while estimates pause. The optional Matter bridge displays the same
  charge as a percentage on a humidity sensor.
- Hot Water Temp appears only with a verified delivery probe. Homebridge
  removes the empty cached tile on upgrade when the logger lacks that
  configuration. A missing sample faults a configured sensor.
- Kept all 23 tool output schemas compatible with 2.3.5.

## 2.3.5 - 2026-12-27

- Harv now restores owner-only read and write permissions on private
  history and polling databases that a backup restored with wider access.
  This applies to regular files with a single link.
- A refused Pod login or session prompts a check of the username and app
  password. Direct connections explain the environment override. Logger
  connections point to the logger's login.
- Settings distinguish storage problems, unsuitable files, missing
  `pod_status` tables and SQLite errors. The dashboard and Glance point
  to the saved address first on HTTP 403.
- Guest and laundry questions ask for missing inputs before giving
  source or reserve advice. Invalid arguments name the field to correct.
- Added fault, tool and upgrade guides, updated SECURITY.md and gave
  Intel CI fixtures 25 minutes to finish.

## 2.3.4 - 2026-12-27

- When Harv loses the domestic flow reading and has no tap temperature,
  `hot_water_now` now puts the flow sensor first in its repair advice.
- Native Pod requests now time out after eight seconds, including the time
  it takes to receive the full reply. A late reply can no longer appear fresh.
- PR #36 added 14 tests for interrupted readings, login changes, recovery
  and firmware 2.5.24. The slow-response test now requires a timeout on
  every supported Node.js version. A new test covers a late reply that
  arrives before the timeout callback runs.

## 2.3.3 - 2026-12-27

- Harv now tells you when the Homebridge directory it uses for logger
  snapshots is missing. It reports a missing logger database when the
  database itself is missing.
- Added 17 tests in PR #34
  and a regression test that checks the storage warning and the tank sensor
  fault. The logger outage test now checks the exact message.

## 2.3.2 - 2026-12-27

- Settings, the dashboard and Glance now show charge in a battery outline.
  The fill turns from green to amber to red as charge falls. Stale charge
  appears in grey with the time of the last reading.
- See your thermal battery in Home Assistant while keeping Apple Home paired.
  The guide shows how to run a second child bridge, check for stale readings
  and repeat the disposable test.
- The guides explain how your thermal battery stores cheap energy overnight
  for heating and hot water. Homebridge settings explain how Harv reads the
  charge and estimates how much hot water is left.

## 2.3.1 - 2026-12-27

- Keep recharge history, tank readings and native software details together
  while a poll is in progress.
- Retry failed history reads and pick up corrections on the next fresh poll,
  even when the latest reading has the same timestamp.
- Count hot water use from 3 pm to midnight Pacific. Scale for gaps in the
  hours that remain and withhold the verdict when coverage is missing.
- Use synthetic pump runtimes in the agent connection guide.
- Report `recharge_start_unknown` when the first reading shows a recharge
  already underway. The start stays null in schedule and overnight answers.

## 2.3.0 - 2026-12-27

- Settings now start with **Connect to your Pod**. Choose **Direct to Pod**
  or **From a logger file**. If your logger uses a password from Homebridge,
  open its password section before choosing **Check a reading**.
- **Your reading** shows the source, age, value and next step in one place.
  **Latest bridge reading** reflects the current state. A later outage
  clears the value even after a successful check.
- Pair or check the child bridge under **Apple Home**. Find local access,
  connection help and reading options under **Advanced**. Existing settings
  and pairing carry over.
- Added firmware 2.5.24 to the known list. Updated the setup, privacy and
  recovery guides, including the December 26 app password check.

## 2.2.1 - 2026-12-26

- Enter the Pod app password and save once in Segmented network settings
  when your logger reads it from Homebridge. The masked field keeps the
  pasted value even if you choose Save while it still has focus.
- Keep your database path. If your logger manages its own password,
  enter it there. Harv reads the database and your logger handles the
  Pod login. The settings tests used a synthetic password and database.
- On December 26, we verified Direct to Pod on a production Pod running
  firmware 2.5.24. Harv logged in with the app password and reused the
  session across polls. Both `GET /api/installer-data` and
  `GET /api/properties` returned data. Harv decoded tank-top
  temperature and Homebridge showed live tank readings.
- The Pod refused a wrong password twice. Harv backed off. We observed
  no lockout. The profile, software status, rate selector and time zone
  reads still need their own checks on 2.5.24.

## 2.2.0 - 2026-12-26

- Added optional masked Pod app password and username settings for Direct to
  Pod, with a headless password override. A synthetic login fixture covers
  session reuse, a single renewal and retry, and capped backoff.
- A login challenge or refusal withdraws current readings. Harv gives a
  reason and a next step. Logger databases can report the same auth faults.
- The 2.1.0 tool schemas remain compatible. The login and recovery tests
  used a fake Pod. See 2.2.1 for the December 26 production check.

## 2.1.0 - 2026-12-26

- Added `glance`, `selftest`, three MCP prompts and the current-state resource.
- All 21 existing MCP tools now include a headline, structured caveats and
  the Homebridge package version. Unavailable answers include a reason and
  a fix. Fully quit and reopen your agent app after updating so it fetches
  the new tool schemas.
- Schedule and comfort answers share a complete Pacific day count, including
  daylight saving changes and the oldest day. The first refill start hour
  and sustained refill window have distinct labels.
- Flow totals skip gaps. Recharge starts require sustained net gains. Spoken
  answers round numbers and use past tense for past dates.
- Setup keeps the entered Pod address. The Agent Test Pack and 13 maintenance
  checks cover answer quality, readings, polling, storage and release drift.

## 2.0.0 - 2026-12-24

- Schedule and hot water outlook answers name the history they use. The schedule counts complete Pacific days of tank and pump readings. The outlook counts usable evening flow from 4 p.m. to midnight Pacific.
- Shower and flow answers say Harv can see water flowing and cannot identify a person.
- The comfort ledger leads with tonight's outlook and keeps detailed evidence in its individual sections. A hot water outlook for a requested date outside tonight names the date and withholds a verdict.
- Harv uses whole percentages in its sentences and on the dashboard and Glance readouts. Structured readings keep their measurement precision.
- Logger fixtures verify that the scheduled poll reads new temperatures and same-timestamp corrections on a running bridge with rollback or WAL journaling.

## 1.8.2 - 2026-12-24

- Compatibility guard: a new test checks every tool answer against the previous release's tool list. Adding an answer field is a breaking change for agent apps still holding the old list (the 1.8.0 schedule_read field made Claude Desktop reject good answers with a generic connector error on Dec 23, 2026). The connection guide now records the mechanism and the fix: fully quit and reopen agent apps after a plugin update.


## 1.8.1 - 2026-12-24

- Packaging fix: the 1.8.0 npm archive was assembled from the wrong directory and missed the shared core package, so the plugin could not start. 1.8.1 is the same code, packed through the project's staging script. The 1.8.0 release is deprecated on npm.


## 1.8.0 - 2026-12-24

- The 1.8.0 npm package cannot start. Install the latest stable version. Version 1.8.1 corrected the packaging error.
- Yesterday and week summaries computed on Pacific calendar boundaries (they were UTC, which returned the wrong day's totals for Pacific households); no UTC left in spoken answers, including the pump runtime window and shower start times.
- Casual questions get stated defaults instead of argument errors: guests (2 showers), laundry (a typical wash, about 7 gallons), flow history and leak watch (the last 24 hours).
- schedule_read reports the last observed recharge start from history, in Pacific time.
- System health includes the tank charge.
- The 210-question answer battery joined the test suite as a standing regression gate.


## 1.7.1 - 2026-12-24

- Logger installs: the tank-top temperature can be paired in from the Pod's direct feed when the logger feed lacks it (host opt-in, labeled, withheld on disagreement).
- A reading that arrives without the tank-top temperature now says so in its notice instead of leaving the tile silently blank.


## 1.7.0 - 2026-12-24

One thermal brain everywhere, truthful tank labels (tank top from the real probe), readings current for 30 minutes with the last reading time in the details, release notes enforced by the build. Gate 275 tests.

## 1.6.5 - 2026-12-19

Harv appears in plugin settings, the dashboard, the Pages site and the home-screen app. The Homebridge plugin list uses its own icon catalog. Settings put the essentials and connection status first. Homebridge logs are quieter. Gate 268 tests.

## 1.6.4 - 2026-12-19

Comfort ledger, schedule learned, supports HAP keyword, version sync, site sync. Gate 263 tests.

## 1.6.3 - 2026-12-19

Forecaster leads with good news and showers. F/C toggle, F default. Home Assistant native scaffold, sandbox only. Gate 254 tests.

## 1.6.2 - 2026-12-19

Adversarial fuzz: every displayed number attacked past the datasheet, sane range or honest unavailable. Gate 252 tests.

## 1.6.1 - 2026-12-19

Percent can never print above 100 again: one clamped definition everywhere, raw equivalent gallons uncapped, simulation suite with the 113 percent regression. Backlog audit, docs misses, SEO/AEO, spell and file organization. Gate green: 239 tests.

## 1.6.0 - 2026-12-18

Harv got a big night: polish, privacy, MCP level-up, SEO/AEO, docs review,
plugin UX, coverage, NUX, GitHub max, verification refresh, sweep and rank.
Gate green: 220 tests, zero consistency diagnostics.

- Start with a shorter owner setup guide, clearer documentation navigation,
  synthetic fresh and stale app examples, and an interactive Thermal Battery
  demo. The local integration retains its read-only behavior.
## 1.5.6 (December 18, 2026)

Red-team survivors: release integrity, claim accuracy, telemetry continuity.

## 1.5.5 (December 18, 2026)

Added a [Siri family test](docs/SIRI-FAMILY-TEST.md). In Garage, native Siri
missed all three questions about quantity, outlet temperature and overall
status. No native phrase or spoken Shortcut delivery is verified.
The remote pilot used local synthetic data. Poller cutover remains a plan.

## 1.5.4 (December 18, 2026)

Harv personality in every sentence, facts exact. Hardening: MCP attack-surface docs, docs index, synthetic-label audit, firmware breakage playbook.

## 1.5.3 (December 18, 2026)

Natural language everywhere: human units, rounded numbers, plain reasons when unavailable, spoken-aloud fixtures on all twenty tools.

## 1.5.2 (December 18, 2026)

Pack list complete: remote pilot privacy doc staged. Gate green before ship.

## 1.5.1 (December 18, 2026)

Pack list fix: remote pilot doc staged and expected.

## 1.5.0 (December 18, 2026)

Reachable Harv: PWA home-screen surface, community clubhouse, remote MCP pilot design with privacy terms, consistency sweep with CI drift check, demo sites woven through the docs.

- The Harvest Pod clubhouse welcomes owners, Harvest employees and builders
  to ask questions, share variant reports and show synthetic Harv builds.
  Discussions are the first stop for support, with Issues for actionable
  plugin work and a private path for security reports.

## 1.4.2 (December 17, 2026)

Paired-experience walkthrough with honest Siri guidance, first-run tests in CI, verification evidence closeout, bounded Native history for default installs, and a disposable Home Assistant Core 2026.12.1 test with plugin 1.4.1.

## 1.4.1 — 2026-12-17

Harv learned five new answers: guests tonight, laundry okay, yesterday summary, week summary, and leak watch. The census maps 97 family questions to the 20 tools and flags partial and missing answers.

## 1.4.0 — 2026-12-17

- Harv repairs the accessory names and main readings sent to Apple Home
  while keeping your existing child bridge pairing. The setup guide shows
  how to check rooms and sensor names in Home and use a Shortcut for gallons.
- Harv leaves at least five minutes between checks of the same Native Pod,
  even when Homebridge and the settings screen both ask for a reading.
- If you choose a longer interval, settings warn when HomeKit might show
  **No Response** between polls and show when a reading goes stale in UTC.
- Harv keeps trying after a read or HomeKit update fails. If the heat
  pump reading is missing or stale, Harv says so.
- Troubleshooting explains how to get fresh readings again and where to
  ask for help. The issue chooser links directly to Setup.
- The release checklist verifies the npm download and a clean install
  before a version is listed as current.

## 1.3.0 — 2026-12-17

- Harv keeps the time of the original reading. HomeKit reports a fault
  past 15 minutes, and the dashboard clears expired readings at one hour.
  A bad source clock or a disagreement about tank charge stays visible.
- Harv uses the same hot-water budget for showers, shared baths, your
  plans, and the evening forecast. Set your household's amounts and see
  how much confidence Harv has in the estimate.
- Hot-water answers explain the storage and tap temperature limits.
  Harv tells you when it lacks a recent heat pump reading, and a fresh
  reading of zero watts shows the pump is idle.
- Give each shared Siri Shortcut its own tank-only key and revoke it from
  settings. The owner key can still open the dashboard, agents, and a
  short log of recent requests.
- Setup shows whether your connection test passed, your settings were
  saved, the bridge is running, a fresh reading arrived, and HomeKit is
  paired. The dashboard shows what each source can read.
- Native keeps up to 31 days of local readings. Logger copies stay in
  Homebridge storage, with the work handled in a separate worker to keep
  Homebridge responsive. Both sources poll at least five minutes apart.
- The Home Assistant guide shows how to pair the child bridge and set up
  a Glance card with the readings your client exposes.
- The agent guide shows how to connect Harv and ask your first question.
  All 15 read-only MCP tools describe the fields they return.

## 1.2.1 — 2026-12-17

- Documentation only: shorter, owner-first readme. No behavior change.

## 1.2.0 — 2026-12-17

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

## 1.1.3 — 2026-12-17

- New installs name the temperature sensors "Tank Temperature" and
  "Hot Water Temperature" so spoken questions match. Upgrades keep your
  existing names and pairing, and a name you set in Apple Home now survives
  a restart.
- Tank Temperature details in Apple Home now also show the tank charge,
  charging state, and low-charge warning.
- The readme thanks the Harvest team and links to Harvest Thermal.

## 1.1.2 — 2026-12-17

- Harv now estimates evening use across short logger gaps and tells you when the forecast relies on partial evenings.

## 1.1.1 — 2026-12-17

- Harv now answers all 15 MCP tools in plain language alongside the readings.

## 1.1.0 — 2026-12-17

- Baths join showers: the capacity answer now counts the kids shared bath, and a long evening tub fill reads as a likely bath.
- Two new answers: will_it_last (does the tank reach the next cheap charge without touching the reserve) and time_to_full (how long a refill takes, at this house measured charge rate).
- Harv has a voice: every human sentence the brain speaks is warm and plain, in MCP and in the app feed. Harvest for Humans; the agent data underneath stays exact.


## 1.0.2 — 2026-12-17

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

## 1.0.1 — 2026-12-16

- Level-up hardening, the Harv dashboard and plugin icon, WAL-safe logger reads, and measured test coverage. See the GitHub release notes.

## 1.0.0 — 2026-12-16

- View thermal battery charge and five supporting readings on a Homebridge
  child bridge. Read them in Apple Home or the local dashboard, ask a local
  agent through 10 read-only MCP tools, or prepare a tank summary for a Shortcut.
- Use the local Pod connection, or read the SQLite
  logger across a segmented network. Readings more than 15 minutes old fault
  in HomeKit and show their age in the app and MCP.
- Pair with the child bridge QR in Homebridge. Preserve storage and the
  existing bridge identity when upgrading.
- Local reads still need hardware verification.
  Home Assistant and Matter remain compatibility goals.

[Setup and compatibility](README.md)
