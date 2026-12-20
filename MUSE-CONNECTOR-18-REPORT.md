# Muse connector redesign · lane 18

**December 19, 2026 UTC · staged · base main `4e594678ce5de076398f45e7b8d090294a9fb776` · branch `muse-connector-18` · plugin v1.6.5**

Muse now has a source-tree submission candidate for Harv's custom connector.
It follows the provided HTTPS named-host, vault surrogate and helper-script
rules, reuses the 21 registered read-only tool schemas, and demonstrates two
independent synthetic installations with the actual Harv answer logic.
Household enrollment remains closed.

## Candidate

- [Design](docs/muse-connector/DESIGN.md) maps Muse's supplied requirements
  to the trust boundary, HTTPS request, per-installation vault reference,
  owner/device consent, relay job, freshness and second-household install UX.
  The existing two-scope remote pilot is still closed.
- [Submission README](docs/muse-connector/README.md),
  [manifest](docs/muse-connector/manifest.json),
  [tool schemas](docs/muse-connector/schemas/tools.json),
  [request schema](docs/muse-connector/schemas/request.json),
  [response schema](docs/muse-connector/schemas/response.json) and
  [security](docs/muse-connector/SECURITY.md) are in the requested directory.
  The generated catalog comes from the definitions actually served by
  local MCP in `packages/mcp/tools.mjs`, with all human utterances and
  canonical structured results. The manifest explicitly pins the 21 names.
- [Helper script](docs/muse-connector/helper.mjs) builds only the fixed HTTPS
  POST descriptor and a logical vault binding reference. It validates tool
  scope, inputs, output and synthetic mode, bounds JSON to 64 KiB and enforces
  a three-second deadline. The trusted dispatcher must resolve the secret,
  enforce TLS/DNS/redirect and streaming limits, and cancel I/O.
- [Synthetic demo](docs/muse-connector/demo.mjs) runs offline. The canonical
  Harv square portrait is a byte-identical [submission asset](docs/muse-connector/harv.png).
  Demo A reads 32% / 48 gallons, Demo B 74% / 111 gallons. Demo A goes stale
  with its original UTC sample, recovers on a new sample and is withdrawn
  independently of Demo B.
- [25-question acceptance card](docs/muse-connector/ACCEPTANCE.md) records
  expected routing and unavailable/proposed capabilities and adds actual
  Muse import, network, install, vault and withdrawal checks.
- [Tests](test/muse-connector.test.mjs) join the normal repository suite.
  Every tool is called on both fixtures without real sensor data.
  The local model preserves zero flow, null or missing data, original
  observation times, withholding stale readiness and hour-old values.

The draft folder is excluded from the Pages build and its Markdown has
unpublished metadata. The root report has the required report index entry.
The baseline consistency check also flagged the existing missing ICON-18
index link; that one link was restored. Product code, version, release
metadata and package inventory are untouched.

## Decisions and open proof

The local checkout and matching repository issue search did not contain the
earlier OpenRouter backlog design. This candidate implements the supplied
Muse rules independently of the model provider. No official Muse importer
schema, exact helper ABI or approved host was supplied. The package uses
a proposed manifest and dispatcher interface, and the deliberately
non-resolving named HTTPS host `harv-demo.example.invalid`. The surrogate
`harv_connector_bearer` is a logical per-installation slot name whose
value is resolved only by the trusted transport. In the demo a bound
in-memory capability simulates that contract; there is no live vault or
HTTP client.

The real importer, dispatcher, named-host TLS and DNS controls, vault
isolation and credential lifecycle are awaiting proof on a separately
approved synthetic endpoint. The 24-hour maximum grant design is proposed
for review with Muse. It requires fresh owner approval/rotation and short
signed home-side jobs; the existing remote pilot's OAuth credentials have
a different contract. Category consent, room/metadata projection, mTLS,
cross-replica authorization, quotas and deletion need production
implementation before a real household could enroll. Actual Muse tool
routing for all 25 questions remains unverified. The acceptance card
distinguishes direct calls from client receipts.

## Local evidence

Node 24.22.3, Linux x64. All evidence is synthetic.

- `npm ci --ignore-scripts --no-audit --no-fund` installed the existing lockfile.
- `node docs/muse-connector/generate-schemas.mjs` generated the canonical schema snapshot.
- `node docs/muse-connector/demo.mjs` produced six labeled example outcomes,
  including distinct fixture charges, stale age 960 seconds, fresh recovery
  and a revoked-install failure.
- `node --test test/muse-connector.test.mjs` verified 8/8 test cases, including
  42 direct schema-validated calls, both Act refusals, scope and invalid
  arguments, fixed URL and surrogate descriptor, response validation,
  timeout, independent disconnect/withdrawal/expiry, freshness and clean
  startup/auth/stale/recovery event records.
- The first full coverage invocation found missing metadata on the new
  unpublished Markdown files. After adding distinct metadata,
  `node --test test/pages.test.mjs` verified 2/2. The first consistency
  invocation found the pre-existing missing ICON-18 index entry, repaired
  as described above.
- Final `HARVEST_LOG_SAMPLE=<local sample path> npm run test:coverage`
  verified 276/276 tests, 99.31% line coverage and 97.49% branch coverage.
  Coverage applies to the repository's configured package paths; the
  connector's eight tests run in that suite.
- `npm run check:consistency` verified v1.6.5 and 21 read-only tools with
  zero consistency diagnostics. `npm run check:docs` verified 864 links.
- Gitleaks 8.30.1 (CI-pinned Linux x64 archive, verified SHA-256) reported
  no leaks in the candidate directory, tests, lane report, synthetic
  demo result/event sample and both full-suite fixture logs. Reviewed
  file inventory and diff for synthetic-only data and the reserved DNS
  example. The canonical icon copy matches its source SHA-256.
- `git diff --check` and the staged candidate scan completed cleanly.

## Muse gates

This candidate is ready for review as a staged design and scaffold. Actual
Muse import and a hosted synthetic demo require confirmation of the format,
runtime and reviewed name, followed by separate authorization for external
actions. Before any real household enrolls, satisfy
[remote privacy and liability](docs/REMOTE-PILOT-PRIVACY.md),
local consent and [owner gates](AGENTS.md). Rollback for this branch is
removal of the candidate files. Future approved live rollback revokes the
specific grant, removes its vault slot and disables only its relay/device
connector, preserving the existing local Homebridge identity and history.

Authorized fetch and push are limited to this branch workflow. No real
tank or existing Homebridge installation was accessed or changed. No
registry publication, Pages deployment, connector submission, public
release or PR was initiated.
