---
title: "GITHUB-16 · GitHub feature audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “GITHUB-16 · GitHub feature audit”."
---

# GITHUB-16 · GitHub feature audit

**Dan · December 18, 2026 · Candidate branch `github-16`**

Base `main` and tag `v1.5.6` both resolved to
`1b4a6631250de8d52218b9d93927e4a4d324e9af` at inspection.
GitHub reported a public personal repository with `main` as the default
branch. The scope is repository configuration and maintenance evidence.
Product version, runtime code and published package inventory are unchanged.

GitHub metadata was read through authenticated REST and GraphQL on December
18, 2026. The account has repository admin permission, but the integration
was denied several security and administration reads. The table identifies
those gaps. Settings, publications, community posts and access grants await
Dan's separate approval. The authorized GitHub action is pushing this
candidate branch, which triggers its configured verification workflows.

## Feature inventory

| Feature | Observed on main / GitHub | Prepared in this branch |
| --- | --- | --- |
| Actions | Active Verify Harvest Pod workflow. Base commit checks succeeded on three Node versions on macOS 26, Chromium/WebKit on Ubuntu, a Linux child bridge and an ARM64 packed consumer. | Preserve all gates and supported minimum Node versions (22.23.4, 24.22.2, 26.13.0). Add the full suite, pack/install and scans on Ubuntu 24.04 x64 with Node 24.22.2. Supersede obsolete runs per event/ref and add the stable `Harvest Pod required checks` job. It fails if any prerequisite is failed, cancelled or skipped. |
| Dependabot | Active version-update workflow and weekly npm and Actions config. The alerts API explicitly reported alerts disabled (403). Automated security fixes read denied (403). | Group compatible runtime, development, and Actions minor/patch version updates separately, keep majors independently reviewable, and cap each ecosystem at five open update PRs. Root npm directory covers the workspaces and lockfile. No auto-merge. |
| Dependency graph and review | SBOM endpoint returned 404, so dependency graph availability could not be verified. | PR-only GitHub dependency review with high/critical vulnerability threshold in runtime, development and unknown scopes, and snapshot retries. Requires dependency graph availability. |
| CodeQL | No CodeQL workflow on main. Default-setup and alert endpoints returned 403, so their states are unknown. | Advanced CodeQL workflow on branch pushes, main PRs, weekly schedule and manual dispatch. Matrix covers JavaScript/TypeScript, Python (the HA proof script) and Actions. It uses build mode none and grants security-event write only to the analyze job. |
| GitHub secret scanning and push protection | Secret-scanning alert read denied (403). Repository metadata did not disclose security feature configuration. | Retain checksum-verified, fully redacted Gitleaks 8.30.1 history, synthetic log and package archive checks, adding Linux x64 support. GitHub scanning and push protection still need settings verification. |
| Branch protection and rulesets | Branch API reported `main` unprotected, no required status checks. Repository rulesets list was empty. Detailed protection read returned 403. | Stable aggregate check suitable for a required status. Workflow has explicit read-only permissions and SHA-pinned actions. |
| CODEOWNERS | Absent on main. | Repository-wide ownership by the known repository owner, `@danieloleary`. The owner can add vetted maintainers after granting write access. |
| Issues and PR templates | Issues enabled, blank issues disabled. Markdown defect/enhancement templates and PR checklist existed. Community profile reported 100%. | Structured bug and feature forms with existing labels, required reproduction or owner task, surface, version and transport (bug), privacy confirmation and private-report routing. Expand PR evidence and approval checklist. Existing setup, community and conduct guidance retained. |
| Discussions | Enabled. Categories Announcements, General, Ideas, Polls, Q&A (answerable), Show and tell. GraphQL returned zero discussions. | Existing [clubhouse seed drafts](../../../community/README.md) already map to appropriate categories. Keep them staged for Dan's posting approval. |
| Projects | Enabled at repository level, no linked Projects v2 entries returned. | A proposed project setup is below. |
| Releases | Latest published GitHub release is v1.5.6, dated December 18, 2026 UTC. Its body is 19 characters. No generated-notes config on main. | Add `.github/release.yml` categories for security, fixes, enhancements, docs, dependencies, maintenance and other changes. Maintainer checklist uses the reviewed changelog and generated PR list. |
| Pages | Build source `main` / `docs`, HTTPS enforced, status built. Latest reported build commit equals the base. Repository homepage points to Pages. | Preserve the existing Jekyll source and docs/anchor gates. No new deploy workflow needed for this branch. |
| Social preview | GraphQL reports no custom Open Graph image. | Existing canonical [Harv art](../../../docs/images/harv/harv.png) is 800×375, about 212 KiB, visually inspected and contains artwork without household readings. It meets GitHub's 640×320 minimum. Muse can choose a 1280×640 approved composition for upload. |
| Topics and About | Description and Pages homepage set. Topics: harvest-thermal, heat-pump, homebridge, homebridge-plugin, homekit, mcp, thermal-battery. | Retain the relevant existing discovery terms. Suggested additions below. |
| Sponsors and funding | GraphQL reports that the owner has no Sponsors listing. No funding manifest found. | No funding destination has been established. A conditional setup is below. |
| Security policy | Present, with private-advisory and npm maintainer contact routing. | Add supported-release policy and coordinated private report/advisory handling with existing approval gates. |
| Private vulnerability reporting and advisories | Private-vulnerability-reporting endpoint returned `enabled: false`. Advisory endpoint returned an empty list. | The issue chooser now routes security reports to the private form, with the existing security policy fallback. No advisory fabricated or published. |
| Environments | One environment, `github-pages`, with branch policy permitting `main` and `gh-pages`. | Maintain Pages. Propose a gated npm release environment only if Dan approves moving publication into Actions. No automatic publishing workflow or credentials. |

Additional checks found no milestones, Wiki disabled, and automatic branch
deletion, auto-merge and update-branch disabled. Merge, squash and rebase are
currently allowed. Actions permission-setting endpoints both returned 403.
There are ten existing labels including bug, enhancement, documentation,
help wanted and good first issue. Existing README, license, contributing and
conduct files support the community profile.

## Dan's settings taps (in order)

These are proposed settings for the repository after reviewing this branch.
Paths are in the repository's **Settings** unless otherwise specified.

1. **Security → Advanced Security / Code security and analysis.** Enable
   Dependency graph first (verify a dependency graph or SBOM is available).
   Enable Dependabot alerts and Dependabot security updates. Leave grouped
   security updates optional until their PR behavior is understood. The
   branch's weekly Dependabot version configuration takes effect on main.
   Enable secret scanning and push protection where the public repository
   offers them. Review existing alerts privately and remediate verified
   exposures before closing them. Enable private vulnerability reporting.
   Verify the Security tab exposes the private reporting button.
2. **Code scanning → CodeQL setup.** Use the advanced workflow in this
   branch. If default setup is already on, switch it off when adopting
   advanced setup so the configurations do not conflict. Review the
   JavaScript/TypeScript, Python and Actions analysis uploads and alert
   severities. A successful analysis indicates the scan ran, and findings
   still require triage. Set a code-scanning merge requirement for high and
   critical findings if offered once first analyses are available.
3. **Actions → General.** Confirm Actions are enabled and the pinned
   GitHub-owned actions can run. Use read-only workflow permissions as the
   default and keep the option allowing Actions to create and approve PRs
   off. The CodeQL job declares its own narrow upload permission. Review
   approval requirements for fork workflows, keeping untrusted contributions
   isolated. No workflow uses `pull_request_target`.
4. **Rules → Rulesets → New branch ruleset** (or Branches → Add branch
   protection rule). Target `main` only, block force pushes and deletion,
   require pull requests and resolution of conversations, require branches
   up to date and the status check `Harvest Pod required checks` from
   GitHub Actions after it appears and passes. Once the dependency graph is
   enabled and a PR shows a successful `Review dependency changes` check,
   require that check too. The aggregate check covers every verification
   matrix row, both browsers, Linux child bridge/canary and ARM64 install.
   Choose the code scanning merge requirement separately if available.
   Dan is presently the sole named code owner, and PR authors cannot approve
   their own PRs. Use zero required approvals initially if operating solo
   and keep the documented Muse review. After a second trusted maintainer
   has write access and is added to CODEOWNERS, require at least one approval
   and code-owner review. Restrict any emergency bypass to Dan and record
   each use. Test with a small reviewed PR; leave lane branches pushable.
5. **General → Pull Requests.** Consider enabling automatic branch deletion
   after merge and always suggesting updating branches. Keep all three merge
   methods until Dan chooses the desired history style. Auto-merge is useful
   only after required gates and review policy are confirmed.
6. **Issues → Labels.** Create `security`, `dependencies`, `maintenance`
   and `ci` if absent so generated release categories can match. Use security
   labels only for public, cleared changes. Use milestones for planned
   releases when useful. Issue and PR templates take effect on main.
7. **Discussions → Categories.** Existing categories suffice. Keep Q&A
   answerable for support and variant reports, General for the clubhouse
   welcome, Show and tell for synthetic showcases, Ideas for proposals,
   and Announcements for reviewed release news. After approval, post the
   [seed drafts](../../../community/README.md) to their mapped categories and pin the
   welcome and applicable variant index. Ensure moderators follow the
   [support policy](../../../community/SUPPORT.md).
8. **Projects tab → New project → Link a project** (or create a project in
   Dan's account and link the repo). Use a private project initially for
   the maintenance backlog, with a board and table view. Suggested fields
   are Status (Backlog, Ready, In progress, Review, Done), Priority, target
   release and evidence scope (Staged, Verified, Live). Link public issues
   and PRs after triage. Automate status on addition, closure and merge
   using built-in project workflows. Keep household and security reports
   in approved private evidence storage.
9. **Releases → Draft a new release → Generate release notes.** Only for
   an approved future tag. Read the generated categories and compare the
   content against [CHANGELOG.md](../../../CHANGELOG.md), the actual version and
   [release gate](../../../MAINTENANCE.md#verify-the-npm-release). Add owner-facing
   changes, evidence scope and migration/rollback facts. Publish only on
   separate approval. Existing releases and tags remain as observed.
10. **Pages.** Keep Deploy from a branch, `main` / `docs`, and Enforce HTTPS.
    In **Environments → github-pages**, verify the permitted deployment
    branch is main. Remove the unused gh-pages allowance if Dan confirms
    there is no other Pages consumer. Use the existing published-link
    verification after approved Pages/release changes.
11. **General → Social preview → Edit → Upload an image.** Upload reviewed
    canonical Harv art above or a Muse-approved social composition with
    recommended 1280×640 dimensions and under 1 MiB. Check the rendered
    preview and repo About section. In the repository About gear, consider
    adding `domestic-hot-water`, `heat-pump-water-heater` and
    `model-context-protocol` to the current topics. Keep the Pages homepage.
12. **Sponsors / Funding.** If Dan wants sponsorship, activate a GitHub
    Sponsors listing (or choose an approved funding URL). Only after
    confirming the working destination, add `.github/FUNDING.yml`, e.g.
    `github: [danieloleary]` for an active Sponsors profile, enable the
    sponsorship button in Settings → General → Features, and verify its
    link. There is no active listing today.
13. **Environments → New environment.** If Dan later approves Actions-based
    npm publication, create `npm-release` with protected release tag
    patterns (`v*`), an eligible independent required reviewer and
    prevent self-review where supported. Keep release execution separately
    approved and use npm trusted publishing/OIDC where supported. The
    verification workflows require no release credentials or live installs.

## Verification

Local verification environment was the Cloud Linux x86_64 checkout,
Node 24.22.3, npm 11.19.1, with locked dependencies installed using
`npm ci --ignore-scripts`. No physical Pod or existing Homebridge
installation was used.

| Check | Result |
| --- | --- |
| Fixture coverage | 201/201 tests passed, 98.14% lines, 96.17% branches, 95.72% functions (floors 97% lines, 94% branches). |
| SQLite canary | 10/10 passed with a generated database. |
| Disposable child bridge | 4/4 passed, including pair, restart, reinstall, stale fault, recovery and rollback fixture. |
| Local pack + disposable consumer | Inventory verified and installed worker test passed (Linux x64). |
| Browser fixtures | 3/3 passed using installed Chromium 156.0.8078.79. The Cloud network denied the pinned Playwright browser download (HTTP 403); WebKit remains a CI check. |
| Workflow syntax | Checksum-verified actionlint 1.7.12 passed for all three workflows. YAML parsed with duplicate-key checking. CodeQL v4.39.7 and dependency review v5.0.1 pins resolved to their upstream commit SHAs. |
| Consistency, docs, whitespace | Consistency reported zero diagnostics, all 414 candidate documentation links passed, and staged whitespace and retired-credential-claim checks passed. |
| Privacy scan | Checksum-verified Gitleaks 8.30.1 passed with zero findings on the 95-commit fetched history, staged diff, indexed tree, 15-line synthetic fixture log, package archive and extracted package. |
| GitHub-hosted verification | Base checks passed. Candidate workflow results require the authorized branch push and hosted run readback. Dependency review is PR-only and needs the dependency graph. Advanced CodeQL uploads also depend on repository configuration. |

No release, deployment, issue, discussion, project or repository settings
were changed. No public claim of security completeness is made. Results
above are local synthetic checks or observed GitHub metadata, with hosted
matrix evidence pending a candidate run.
