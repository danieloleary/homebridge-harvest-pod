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
