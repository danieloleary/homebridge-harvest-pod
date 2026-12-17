## What changed and why

<!-- Describe the problem and the change that fixes it. -->

## What owners will notice

<!-- Give a before-and-after example or say that behavior is unchanged. -->

## Fixture evidence

<!-- Name the synthetic scenario, expected and actual results, Node version,
     test counts, coverage and canary result. Never paste keys or label passwords. -->

## Checklist

- [ ] Added a regression fixture for changed behavior.
- [ ] Ran `npm run test:coverage` and the [synthetic canary](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md).
- [ ] Checked the candidate and sample logs for secrets and banned strings using the Verify workflow checks.
- [ ] Used only unauthenticated Pod GETs and kept polls at least 300 seconds apart with backoff.
- [ ] Updated affected docs and the changelog for owner-visible changes.
