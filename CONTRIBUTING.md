# Contributing to Harvest Pod

Thanks for helping owners see their hot water. This plugin is small on
purpose: one brain, many mouths, read-only by design.

## Ground rules

- **Read-only.** The plugin never changes Pod, thermostat, or Homebridge
  settings. Pull requests that add control paths will be declined.
- **Sip gently.** Native Pod polling has a five-minute floor with backoff.
  Nothing may poll faster, hammer on error, or retry in a tight loop.
- **Honest answers.** When data is stale or missing, say so. Never invent a
  number. Every agent-facing sentence stays in Harv's voice; structured
  fields stay machine-clean.
- **Clean, commented code** that a human and an agent can both read. Comments
  explain why, not what.
- **No secrets, ever.** No credentials, tokens, or claims about credentials
  in code, tests, fixtures, or docs. The scan in CI enforces this.
- **Owner access only.** Use ordinary credential-free owner reads. Keep
  installer login, guessed requests, and control operations out of the work.
- **Pairing stays put.** Preserve the existing child bridge username, pairing
  code, port, persistence and accessory UUIDs across restart and reinstall.
- **Synthetic evidence.** Label sample data and screenshots Synthetic. Keep
  real installation identifiers, real tank imagery, readings, configuration
  and raw captures private. Use the canonical Harv model from [Meet Harv](docs/meet-harv.md)
  for character art. The [design language](docs/HARVEST-POD-DESIGN.md)
  governs presentation and voice.

## Community governance

Harvest owners, employees and builders are welcome in the
[clubhouse](https://github.com/danieloleary/homebridge-harvest-pod/discussions).
Everyone follows the same evidence, privacy and conduct rules.

- Owners can describe questions, variant differences and their experience.
  They can help answer questions and contribute docs or synthetic fixtures.
- Harvest employees can clarify publicly available product behavior, units,
  firmware changes and documentation, or propose fixes. Disclose relevant
  affiliation when speaking about Harvest. Share only information cleared
  for public use. Keep confidential material and customer details private.
- Maintainer volunteers triage, review and direct fixture-backed changes.
  O'Leary Good, LLC maintains the project, with Muse reviewing evidence and
  the owner approving live changes and public actions under [AGENTS.md](AGENTS.md).
  Access is granted explicitly by the repository owner after sustained
  contributions and review. Begin with discussions and reviewed PRs.
  Follow the [Code of Conduct](CODE_OF_CONDUCT.md); maintainers handle
  moderation and disclose conflicts of interest.

### Keep our knowledge current

1. Start with a dated clubhouse report (UTC date), variant and hardware
   family if known, firmware and plugin version, transport and affected
   surface, and which capabilities appear or are missing. Include a
   public source link or sanitized synthetic reproduction when available.
   Unknowns are welcome. Keep reports capability-based.
2. Add a new dated reply when firmware, documentation or observed behavior
   changes. Link the previous report to retain the historical version
   context. Harvest employees and owners can propose corrections through
   the same discussion and PR process.
3. A triager records the claim and its evidence tier using the
   [API census](docs/API-CENSUS.md): reported, documented, verified, or
   unknown. A successful synthetic fixture verifies plugin behavior in
   that environment; a live claim needs an authorized target readback.
   Conflicting reports remain open with their variant/firmware context
   until a maintainer can reproduce the difference.
4. A maintainer and reviewer turn confirmed changes into a synthetic fixture,
   a linked PR and a dated update to the census or owner guidance (and
   OpenAPI when the read contract changes). Run the applicable gates.
   A monthly review of variant threads and pinned guidance records the
   last review date and any unanswered or superseded claims.

[Support policy and rota](community/SUPPORT.md) ·
[Community seed drafts](community/README.md)

## Before you open a pull request

1. `npm run test:coverage` passes, coverage floors included.
2. New behavior has a fixture that fails without your change.
3. Owner-facing changes update `CHANGELOG.md` in plain owner language.
4. Timestamps are UTC (`toISOString()`); local time appears only in
   human sentences about rate windows.

## Reporting problems

Start with [GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions)
for setup, questions, variant reports and ideas. When a reproducible
plugin defect or an actionable enhancement is clear, use the issue
templates and link the discussion if one exists. Redact logs before posting.
Keep keys, passwords, tokens, pairing material, device identifiers,
network addresses, local paths, household readings and Homebridge config
private. Security reports go straight through the private path in
[SECURITY.md](SECURITY.md).

## Building from source

[Repository guide](docs/architecture.md) maps the modules that own each reading,
from transport to HomeKit, dashboard and agent.

```sh
npm ci
npm run test:coverage
npm run check:consistency
npm run check:docs
npm run pack:local
```

Run `npm ci` again when the lockfile changes. This installs the pinned
Markdown and YAML parsers used by the tests and `npm run check:docs`.

The tarball lands in `.local-build`. `npm run fake-pod -- --scenario normal`
serves synthetic Pod routes on loopback for development without hardware.

## Homebridge verification prevention checklist

Use the [release checklist](MAINTENANCE.md#release-checklist) and the
[Homebridge verification requirements](https://github.com/homebridge/plugins#declaring-supported-transports)
for each release and resubmission.

- [ ] Keep both `homebridge-plugin` and `supports-hap` in
  `packages/homebridge/package.json`. The packer copies these keywords to
  the published root manifest.
- [ ] For every release bump, update the Homebridge workspace and root
  `package.json` versions together. Refresh `package-lock.json` with
  `npm install --package-lock-only --ignore-scripts`. Run
  `npm run check:consistency` (also enforced in CI) and `npm run pack:local`.
  Both commands reject version drift and missing verification keywords.
- [ ] Install the reviewed tarball in disposable storage and run the release
  gates. Confirm its root manifest version and keywords before Muse review.
- [ ] With separate owner approval, land the release source on GitHub's
  default branch and publish a **new** npm version from the reviewed archive.
  Enter the exact approved archive integrity in the release verification
  gate. Confirm `npm view homebridge-harvest-pod@latest version keywords`
  shows the new version and both keywords. Confirm the root manifest on
  GitHub main has that same version. The published-link gate reads this
  version from GitHub.
- [ ] After publication and readback pass, review all Homebridge checks and
  obtain submission approval before commenting `/check` on the verification
  issue. Record the new bot result.

## First-run checks

CI runs the browser fixtures in Chromium and WebKit, and runs the synthetic
SQLite canary and disposable Homebridge child bridge on Linux. To repeat
those jobs locally after installing the locked dependencies, run:

```sh
npm exec -- playwright install --with-deps chromium webkit
HARVEST_UI_BROWSER=chromium npm run test:ui
HARVEST_UI_BROWSER=webkit npm run test:ui
HARVEST_CANARY_DB= npm run test:canary
node --test test/child-bridge.test.mjs
```

The canary creates its sample database in scratch storage. For an existing
logger database you are authorized to read, set `HARVEST_CANARY_DB` to
its path when running the canary locally.

## Adding a read-only tool

Follow `showers_available` from tank to owner: the rule and Harv sentence go
in `ownerAnswers` (packages/core/answers.mjs), the tool definition in
packages/mcp/catalog.mjs and its dispatch in packages/mcp/tools.mjs, fixtures in test/brain.test.mjs and
test/mcp.test.mjs covering stale data, missing fields, and valid zeroes.

## Native polling and history

Both sources wait at least five minutes (300 seconds) between scheduled
cycles and back off after failures. A Native cycle makes four read-only
requests in sequence for the snapshot, properties, profile and software.
Harv waits a second after each reply before asking for the next one. If you
ask about the schedule, Harv can check the rate plan with a fifth request
on the next cycle. Until then Harv may have no rate plan to show.
Even with a plan name, `schedule_read` is partial. Harv can't read optimization
intervals or schedule reserve. The water budget uses a separate reserve.
Test Connection and the bridge share one clock in Homebridge storage.
During the five minutes after the last request, Harv can reuse a fresh
reading from the same address. Its original observation time stays
with it. If a check is running, failed or was interrupted by a restart,
Harv waits before trying again. If Harv can't check the clock, Harv skips the read.
Separate Homebridge storage directories have independent clocks.

For each Native address, Harv keeps up to 31 days from the latest observation
and at most 8,928 readings. The SQLite database uses up to 16 MiB under
`homebridge-harvest-pod/` in Homebridge storage. It contains household
usage patterns, so keep that directory and its backups private.
To limit SD card writes, Harv saves a batch after 12 readings or on the next
new reading after an hour. Harv also saves pending readings on a normal shutdown.
A sudden power loss can lose the pending batch. Asking a history question
doesn't trigger a Pod read or flush the batch.

## Make your own synthetic demo

- **ChatGPT Sites:** open the [synthetic Harv demo](https://harv.superdanno.chatgpt.site/).
  If your account offers **Remix**, create your own copy and keep its
  audience private. Otherwise, start a new private Site with the prompt
  below. The demo's remix setting is enabled, but availability to a
  stranger account, sign-in, and use of a remixed Site are unverified.
- **Muse Spaces:** a Harv Space, template link, and stranger-account
  creation or login flow have not been verified. If your Muse build supports
  creating a private Space, use the same synthetic-only prompt. For a
  local agent connection, follow [Muse](docs/CONNECT-YOUR-AGENT.md#muse) instead.

Starter prompt for either builder:

> Build a private Harv demo with a Thermal Battery glance. Label every
> view **Synthetic demo**. Use a fixed fictional reading of 32% and about
> 49 equivalent gallons. Show source as Synthetic fixture and observation
> time as example only. Let me ask “How much hot water is there?” and
> answer using that fictional reading, clearly labeled. Use the
> [Harv design language](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-DESIGN.md) and keep it read-only.
> Use no network requests to a Pod, collector, relay or Homebridge. Request
> no addresses, household keys or owner keys. Keep all sample data fictional.

Use your platform's normal sign-in to open your own private demo, check the
synthetic label on the first glance, and ask the example question. This is
an illustration of the interaction. Hosted sign-in and actual tool calls
have no client evidence yet. Keep your household data out of the builder,
site code, chat, runtime secret settings and logs.
