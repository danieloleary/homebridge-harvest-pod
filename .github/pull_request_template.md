## What changes for owners

<!-- One or two plain sentences. If nothing owner-facing changes, say so. -->

## Evidence

<!-- Link an issue or discussion when available. Name the checked revision
     and environment. Use staged, verified and live according to AGENTS.md. -->

- [ ] `npm run test:coverage` passes (paste the summary line)
- [ ] `npm run check:consistency` and `npm run check:docs` pass
- [ ] Applicable browser, child-bridge, canary and packed-install checks pass
- [ ] Candidate, history, synthetic log and archive privacy scans pass
- [ ] New behavior has a fixture that fails without this change
- [ ] `CHANGELOG.md` updated if owners would notice
- [ ] No secrets or credential claims in code, tests, or docs
- [ ] Polling stays at or above the five-minute floor with backoff

## Review and release

- [ ] Changes preserve read-only behavior, pairing identity and stale-data semantics
- [ ] Dependency changes have reviewed lockfile and supported-runtime evidence, if applicable
- [ ] Owner-facing claims have evidence at the stated scope

Public release actions and live installation changes require separate owner
approval under [AGENTS.md](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/AGENTS.md). Link the review evidence here.

## Notes

<!-- Anything a reviewer should check by hand: live readback, upgrade path,
     Apple Home behavior. -->
