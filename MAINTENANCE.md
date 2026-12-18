# Maintain Harvest Pod for Homebridge

O'Leary Good, LLC maintains the plugin. Codex lanes stage changes and collect
evidence. Muse reviews that evidence and gates live and public actions. Use
**staged** for prepared work, **verified** for a named check in its actual
environment, and **live** for a readback from the authorized live target.

## Weekly checks

- Replay read-only checks against the authorized private firmware canary.
  Compare software version, route and field availability, units, observation
  age, and logger continuity against the prior receipt. Keep raw captures in
  private evidence storage. When firmware changes, reproduce the drift with
  a synthetic fixture, rerun affected tests, and escalate regressions to Muse.
- Review Homebridge and Node support, npm advisories, dependency updates, and
  scorecard definitions. Stage dependency changes with the lockfile diff and
  evidence from supported runtimes.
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

1. Choose the version based on compatibility. Use a patch for compatible
   fixes and doc changes, a minor version for compatible features, and a major
   version for breaking config, tool, or accessory changes. Document migration
   and rollback when required. Preserve the paired accessory identities.
2. Draft the changelog entry with the planned UTC publication date.
   Run `npm run check:consistency` and `npm run check:docs`. Use the plugin
   manifest for the version and the MCP registry for the tool count. Copy
   the README tagline, demo links and acknowledgment to Pages. Keep
   `docs/llms.txt` identical to `llms.txt`. Date historical evidence separately.
   Run CI
   and the supported-runtime fixture suite on Node.js 22.23.4, 24.22.2, and
   26.13.0. Test pairing, identity after restart and reinstall, stale faults,
   and recovery on disposable storage. Record native, Apple Home, Home
   Assistant, and Matter evidence at the level each client actually passed.
3. Run `npm run pack:local`, install the tarball in a disposable prefix, and
   record its SHA-256. Scan public source, history, sample logs, the exact
   tarball, and the extracted package for secrets and household data.
4. Give Muse the source revision, hash, test and privacy receipts, firmware
   evidence, release notes, and rollback steps. Obtain owner approval for
   each public action and any separate live change.
5. After authorized npm publication, run the release gate with the intended
   version. Check the changelog date against npm's UTC publication date.
   Once the gate passes, record its receipt and link the approved GitHub
   release from the README. Read back the GitHub release and Pages site
   after their authorized updates. Request official Homebridge verification
   when the listed requirements are met.

### Verify the npm release

```sh
version=$(node -p "require('./packages/homebridge/package.json').version")
npm run release:verify -- "$version"
```

Run from the intended release checkout. Call a release **current** only
after all three checks pass against public npm.

1. The npm `latest` tag points to the intended version.
2. The SHA-512 of the downloaded tarball matches npm's advertised integrity.
3. npm installs the exact version into a disposable consumer with a fresh
   cache. The installed manifest and npm lockfile agree on the version,
   and the lockfile records the verified registry URL and integrity.

The gate checks `latest` again before it prints a current-release receipt
with the version, tarball URL, integrity, and UTC check time. It disables
package lifecycle scripts and removes its disposable workspace. If a check
fails, it exits with an error. Keep the release status unverified until a
fresh run passes. A local tarball install is prepublication evidence for
step 3 of the checklist.

Run the synthetic gate fixtures offline with
`node --test test/release-gate.test.mjs`.

[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Homebridge checklist](docs/HOMEBRIDGE-VERIFICATION.md)
