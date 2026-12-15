# Maintain Harvest Pod for Homebridge

OLeary Good, LLC maintains the plugin. Codex lanes stage changes and collect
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
- Route recurring setup questions to the docs and the fake Pod first. Route
  unresolved reports to GitHub Issues for the Codex lane to triage. Record
  versions, transport, impact, and a redacted reproduction. Draft issue
  actions and replies for Muse to review before they go out.

## Release checklist

1. Choose the version based on compatibility. Use a patch for compatible
   fixes and doc changes, a minor version for compatible features, and a major
   version for breaking config, tool, or accessory changes. Document migration
   and rollback when required. Preserve the paired accessory identities.
2. Update the changelog, run CI and the supported-runtime fixture suite, and
   test pairing, identity after restart and reinstall, stale faults, and
   recovery on disposable storage. Record native, Apple Home, Home Assistant,
   and Matter evidence at the level each client actually passed.
3. Run `npm run pack:local`, install the tarball in a disposable prefix, and
   record its SHA-256. Scan public source, history, sample logs, the exact
   tarball, and the extracted package for secrets and household data.
4. Give Muse the source revision, hash, test and privacy receipts, firmware
   evidence, release notes, and rollback steps. Obtain owner approval for
   each public action and any separate live change.
5. After authorized publication, read back the GitHub release, Pages site,
   npm version and tarball integrity, and clean install. Request official
   Homebridge verification when the listed requirements are met.

[Master plan](docs/HARVEST-POD-MASTER-PLAN.md) · [Homebridge checklist](docs/HOMEBRIDGE-VERIFICATION.md)
