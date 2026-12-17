# Contributing to Harvest Pod

Start with a question an owner would ask. Reproduce it with synthetic readings
and show what the owner hears before and after your change.

## Run the fixtures

From the repository root, use a [supported Node.js version](packages/homebridge/package.json)
and a disposable test directory. The suite provides its own fake Pod and bridge storage.

```sh
npm ci --ignore-scripts
npm test
npm run test:coverage
```

The coverage run repeats the full suite and enforces 97% lines and 94% branches.
To replay the separate logger canary, create a fresh synthetic SQLite database.
The canary opens it read-only. No household database or Pod is needed.

```sh
mkdir -p .local-build
replay=$(mktemp -d .local-build/canary.XXXXXX)
node --input-type=module - "$replay" <<'JS'
import { loggerFixture } from './test/support.mjs'
import { sustainedDrawRows } from './test/fixtures/brain.mjs'
loggerFixture(null, { directory: process.argv[2], rows: sustainedDrawRows })
JS
HARVEST_CANARY_DB="$PWD/$replay/fixture.db" npm run test:canary
```

For manual checks, `npm run fake-pod -- --scenario normal` serves synthetic
routes on loopback. `npm run pack:local` puts a test tarball in `.local-build`.

## One brain, many mouths

[packages/core](packages/core) owns the shared telemetry model. Follow
`podState` in `index.mjs` from native or logger-db input through `model.mjs`
to `ownerAnswers` in `answers.mjs`. MCP, HomeKit, Siri and the dashboard
use that same state. Keep calculations there so every surface agrees.

- Use only unauthenticated GETs to the Pod. Never use the installer login or
  write settings. Keep at least 300 seconds between polls, back off on errors
  and answer telemetry questions from shared state. Never start a second polling loop.
- Age readings from their source observation. A duplicate or successful poll
  cannot reset the clock. After 15 minutes, mark the reading stale and give
  its age. Preserve valid zeroes and keep unavailable fields distinct.
- Keep code small and readable. Comment the reason for a threshold, fallback
  or unusual device behavior so the next contributor can maintain it.

## Add a read-only MCP tool

1. Add the owner question and example utterances to the [catalog](docs/HARVEST-POD-MCP-CATALOG.md).
   Trace `showers_available` for an example of a shared answer.
2. Implement the rule and shared sentence in core. Define the output schema
   and units in `packages/mcp/contracts.mjs`. In `packages/mcp/tools.mjs`,
   register `makeTool` with the catalog wording and input schema, then handle
   the name in `askTools`. Preserve source, observation time and reason codes.
3. Add fixtures in `test/brain.test.mjs` and `test/mcp.test.mjs` covering
   fresh, stale, missing and zero readings. Check the structured reply and
   spoken sentence against the [25 acceptance questions](docs/HARVEST-POD-MCP-TEST-CASES.md).

### Write in Harv's voice

Speak in the first person. Answer directly, use contractions and short sentences,
and give numbers with units. Say “about” for estimates. When evidence is thin,
say what's missing. For example, “I can't tell if the hot water is running.
I don't have a flow reading.” Keep machine fields precise and timestamps in UTC.
Use local time in human sentences about rate windows.

## Share evidence safely

Never paste keys or label passwords anywhere, including issues, chats, logs,
screenshots, fixtures and pull requests. Keep pairing codes, session data,
addresses, identifiers, household readings and real configurations private.
Use the issue templates for bugs and [report vulnerabilities privately](SECURITY.md).

Before opening a pull request, add a fixture that fails without the fix,
run the checks above and the [CI credential wording check](.github/workflows/verify.yml),
and update the relevant docs and `CHANGELOG.md` for owner-visible changes.
