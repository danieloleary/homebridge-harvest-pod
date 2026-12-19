# Maintain Harvest Pod for Homebridge

O'Leary Good, LLC maintains the plugin. Codex lanes stage changes and collect
evidence. Muse reviews that evidence and gates live and public actions. Use
**staged** for prepared work, **verified** for a named check in its actual
environment, and **live** for a readback from the authorized live target.

## Weekly checks

Use the [firmware change watch](docs/FIRMWARE-CHANGE-WATCH.md) for the weekly comparison and escalation criteria.

- Replay read-only checks against the authorized private firmware canary.
  Compare software version, route and field availability, units, observation
  age, and logger continuity against the prior receipt. Keep raw captures in
  private evidence storage. When firmware changes, reproduce the drift with
  a synthetic fixture, rerun affected tests, and escalate regressions to Muse.
- Review Homebridge and Node support, npm advisories, dependency updates, and
  scorecard definitions. Stage dependency changes with the lockfile diff and
  evidence from supported runtimes. Review Dependabot security alerts, CodeQL
  findings and private vulnerability reports when enabled. Keep sensitive
  details in the corresponding private security workflow.
- Follow the [clubhouse-first support policy and volunteer rota](community/SUPPORT.md).
  Route owner questions and variant reports to GitHub Discussions, with
  relevant docs and the fake Pod. Track reproducible plugin defects and
  actionable enhancements in GitHub Issues, linked to the originating
  thread when available. Record versions, transport, impact, and a
  sanitized reproduction. Revisit open variant reports and guidance
  monthly under [contributor governance](CONTRIBUTING.md#keep-our-knowledge-current).
  Draft issue actions and replies for Muse to review before they go out.
  Security reports go directly through [SECURITY.md](SECURITY.md).

## Release checklist

Draft the owner summary from the [Harv release notes template](docs/HARV-RELEASE-NOTES.md).

1. Choose the version based on compatibility. Use a patch for compatible
   fixes and doc changes, a minor version for compatible features, and a major
   version for breaking config, tool, or accessory changes. Document migration
   and rollback when required. Preserve the paired accessory identities.
   Draft GitHub release notes from the reviewed changelog and, when useful,
   use GitHub's generated PR list with the categories in `.github/release.yml`.
   Check links and evidence scope before asking for publication approval.
2. Draft the changelog entry with the planned UTC publication date.
   Run `npm run check:consistency` and `npm run check:docs`. Use the plugin
   manifest for the version and the MCP registry for the tool count.
   Synchronize the root manifest and lockfile version, and follow the
   [Homebridge verification prevention checklist](CONTRIBUTING.md#homebridge-verification-prevention-checklist). Copy
   the README tagline, demo links and acknowledgment to Pages. Keep
   `docs/llms.txt` identical to `llms.txt`. Regenerate Pages token CSS with
   `node scripts/site-tokens.mjs` when approved design tokens change. Date
   historical evidence separately.
   Candidate checks validate version copy, the intended release URL and local
   link targets offline. A planned tag link may precede publication.
   Run CI and the supported-runtime fixture suite on Node.js 22.23.4, 24.22.2, and
   26.13.0. Test pairing, identity after restart and reinstall, stale faults,
   and recovery on disposable storage. Record native, Apple Home, Home
   Assistant, and Matter evidence at the level each client actually passed.
3. Run `npm run pack:local`, install the tarball in a disposable prefix, and
   review the exact file paths in `scripts/pack-inventory.json` and the npm
   packing receipt. The lab modules stay in source and the installed UI uses
   the generated root schema. Record the archive SHA-256 and SHA-512 integrity.
   Scan public source, history, sample logs, the exact
   tarball, and the extracted package for secrets and household data.
4. Give Muse the source revision, exact archive and recorded SHA-512 integrity,
   SHA-256, reviewed inventory, exact install, runtime and privacy receipts, firmware
   evidence, release notes, and rollback steps. Obtain owner approval for
   each public action and any separate live change.
5. After authorized npm publication, run the release gate with the intended
   version and the previously approved archive integrity. Check the changelog
   date against npm's UTC publication date.
   Once the gate passes, record its receipt. After the separately authorized
   GitHub release and Pages updates, run `npm run check:published-links` to
   read back the GitHub main root package version, tagged release destination,
   published README and Pages copy.
   Record that receipt separately. Request official Homebridge verification
   when the listed requirements are met.

### Verify the npm release

```sh
version=$(node -p "require('./packages/homebridge/package.json').version")
# Compute this before review, from the exact local tarball handed to Muse.
node -e 'const fs = require("node:fs"), crypto = require("node:crypto"); console.log("sha512-" + crypto.createHash("sha512").update(fs.readFileSync(process.argv[1])).digest("base64"))' ".local-build/homebridge-harvest-pod-$version.tgz"
# After publication, set approved_integrity from the recorded Muse approval.
npm run release:verify -- "$version" "$approved_integrity"
```

Run from the intended release checkout. Call a release **current** only
after all checks pass against public npm. The approved integrity must come
from the review receipt for that exact source revision and archive.

1. The npm `latest` tag points to the intended version.
2. npm's advertised SHA-512 must equal the approved local archive integrity.
   The downloaded tarball must match both.
3. npm installs the exact version into a disposable consumer with a fresh
   cache. The installed manifest and npm lockfile agree on the version,
   and the lockfile records the verified registry URL and integrity.

The gate checks `latest` again before it prints a current-release receipt
with the version, tarball URL, registry and approved integrity, and UTC
check time. It disables package lifecycle scripts and removes its disposable workspace. If a check
fails, it exits with an error. Keep the release status unverified until a
fresh run passes. A local tarball install is prepublication evidence for
step 3 of the checklist.

Run the synthetic gate fixtures offline with
`node --test test/release-gate.test.mjs`.

[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Homebridge checklist](docs/HOMEBRIDGE-VERIFICATION.md)
