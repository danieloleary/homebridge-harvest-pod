# fullstack-21: Harvest whole stack sync fix (site, code root, GitHub)

Historical draft for 1.6.5. For current owner copy, use README.md and docs/index.md.

Dan, Dec 21 2026 15:11 PT, escalating: "Fix it. And the site. And code. And GitHub mate."

You are authorized to fetch origin and PUSH your branch to danieloleary/homebridge-harvest-pod. Branch: fullstack-21, from origin/main (note: fixlabels-21 may land separately; do not depend on it, and flag any overlap instead of merging it).

## The rule (Maria's rule, Dan Dec 21 15:06 PT)
Any screen Maria can see must show one consistent set of numbers drawn from the same moment. No headline temperature from a lower sensor while the tank top reads different. No stored-heat or percent figure that disagrees with its own source at that timestamp. If sources disagree beyond a sane threshold, the screen says so plainly; impossible values never print. Public demo is synthetic only, never live house data.

## Scope
1. SITE: Audit every public surface in this repo (GitHub Pages site under docs/ or site source, README claims, any demo pages) for the same class of problem: wrong sensor labels (T1/T10 called Tank Temp / Hot Water Temp), percent defined differently in different places, gallons not equal to SOC capped at 218.9, stale version or tool-count claims (current truth: plugin v1.6.5, 21 MCP tools), impossible values printable. Fix at the source in the site files. Synthetic data only.
2. CODE ROOT: Audit the plugin code behind the mislabel: the sensor label mapping, the percent definition, and any silent clamp. The fix must live in the shared decode/state layer every surface reads, not patched separately in each view. Where fixlabels-21 already covers a file, do not duplicate; instead audit whether its approach reaches the root, and report the gap. If it has not landed, implement the root fix here cleanly.
3. GITHUB HYGIENE: 
   - PR #2 (dependabot bump @modelcontextprotocol/sdk 1.32.2 to 1.32.3): review the diff and the changelog risk, state a clear merge or close recommendation with reasons in your report. Do NOT merge it.
   - List all branches; name stale ones and which are safe to delete. Do NOT delete any branch.
   - Verify workflow triggers: CI must fire only on push to main and pull_request into main (Dan's standing rule; scratch branches must never fire CI and email failures). Fix any workflow file that violates this, in your branch.
   - Check recent workflow runs if accessible and name any failure source still emailing.

## Proof required in report
- Tests replaying: Dec 20 both-cold snapshot, Dec 21 mixed snapshot (96.3 percent charge, T1 104.4F, T10 83.9F, tank top T4 146.7F), one genuinely hot snapshot. Same code path for site and plugin state.
- Screenshots: phone and desktop of the fixed site surface.
- Before/after list for every file changed, grouped site / code / github.
- No fish anywhere. Canonical Harv per MASCOT.md (hero Harv keeps the wheat sprout per the canonical sheet).

## Hard limits
No merge to main, no publish, no npm release, no branch deletion, no PR merge. Push branch fullstack-21 only. Clean code, well commented, plain English in owner-facing text. Fahrenheit default.

## Report
Write FULLSTACK-21-REPORT.md in the repo root on your branch and also copy it to ~/workspace/harvest-link/ if you have local access; if cloud only, the branch copy is the report. Structure: verdict first, then site findings, code root findings, GitHub findings (PR #2 recommendation, branch list, workflow status), files changed, test evidence, screenshot locations, open gaps.
