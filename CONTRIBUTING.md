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

## Before you open a pull request

1. `npm run test:coverage` passes, coverage floors included.
2. New behavior has a fixture that fails without your change.
3. Owner-facing changes update `CHANGELOG.md` in plain owner language.
4. Timestamps are UTC (`toISOString()`); local time appears only in
   human sentences about rate windows.

## Reporting problems

Use the issue templates. Redact logs before posting: remove tokens, IP
addresses you do not want public, and anything from your Homebridge config.
Security reports go through the private path in `SECURITY.md`.

## Building from source

```sh
npm ci
npm test
npm run pack:local
```

Run `npm ci` again when the lockfile changes. This installs the pinned
Markdown and YAML parsers used by the tests and `npm run check:docs`.

The tarball lands in `.local-build`. `npm run fake-pod -- --scenario normal`
serves synthetic Pod routes on loopback for development without hardware.

## Adding a read-only tool

Follow `showers_available` from tank to owner: the rule and Harv sentence go
in `ownerAnswers` (packages/core/answers.mjs), the tool entry in
packages/mcp/tools.mjs, fixtures in test/brain.test.mjs and
test/mcp.test.mjs covering stale data, missing fields, and valid zeroes.
