# GitHub community update

Branch `github-max-12` started from `origin/main` at `f080cdb`. That revision
already included the support files. Issue templates and SECURITY.md are unchanged.

Contributors now have a runnable synthetic logger replay, a guide to the shared
model and read-only MCP tools, Harv examples, and rules for polling and privacy.
Contributor Covenant 2.1 lists GitHub Issues and the private contact confirmed
in npm metadata. The PR template asks for owner impact and fixture evidence.

Dependabot checks the root npm workspace weekly for `@homebridge/plugin-ui-utils`
and `qrcode` together. GitHub Actions has its own weekly group. Each ecosystem
allows two open version-update PRs. The YAML parsed locally.

## Local checks on Linux with Node.js 24.22.3

| Check | Result |
| --- | --- |
| Full fixture suite via `npm run test:coverage` | 144 passed, 0 failed, 0 skipped |
| Lines / branches | 97.62% / 96.49% against 97% / 94% floors |
| `npm run test:canary` | 9 passed on the documented synthetic sustained draw |
| CI banned-string grep | No matches in the candidate tree or sampled fixture log |
| Gitleaks 8.30.1 | No findings in the candidate tree or sampled fixture log |

## README badge readback

All five URLs in the row resolved successfully. GitHub served the workflow
page and a dynamic SVG reporting **failing** on main at check time. This
status describes upstream CI, independently of the local checks above.

The cloud proxy blocked Shields.io. The other three badges use linked text.
The npm registry returned version 1.3.0, the license file identifies MIT,
and the plugin manifest lists Node.js 22, 24 and 26 with exact minimums.
Update the pinned npm label and link with the next release. No approval
badge, repository settings, runtime changes or publication are included.
