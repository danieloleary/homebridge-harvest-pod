---
title: "Contributor comment pass | Harv archive"
description: "Archived Harvest Pod engineering report covering “Contributor comment pass”."
---

# Contributor comment pass

Branch `comments-12` starts at `origin/main` (`bee9d14`).

## What a reader can trace

- Start in Homebridge and follow one scheduled refresh through either transport
  into core. REST, MCP and HomeKit share the result. The comments distinguish
  routine reads from a settings query and a one-shot connection preview.
  They explain serial requests, backoff, source age, HomeKit faults and why
  writable controls return to the measured state.
- Follow native SOC in 110 °F equivalent gallons through the denominator.
  The fixture’s 119 physical gallons × 1.84 gives 218.96 equivalent gallons
  at full charge. The logger already supplies percent and gallons separately.
- Trace the reserve and complete-use budgets, the difference between positive
  flow and a likely shower, and how gaps limit both refill and evening estimates.
  The README follows one shared answer into MCP and points to fixture tests.

## Corrections to existing comments

- In `refill.mjs`, “small reversals” suggested a size cutoff. Any reversal
  can remain in a continuous run. Acceptance depends on net gain and duration.
- In `forecast.mjs`, the old start-time comment missed the 3–4 pm Pacific
  gap. The cheap window closes at 3 pm but historical intervals begin at 4 pm.
  An earlier charge sample cannot supply the missing hour of demand history.

## Verification on Node 24.22.3

- `npm test` passed 48/48, including the structured log privacy checks.
- `npm run test:coverage` passed with 93.55% lines (floor 86%) and
  89.89% branches (floor 83%).
- `npm run test:canary` passed 9/9 using temporary SQLite data from
  `loggerFixture` with `familyRows` and a ten-minute rising charge run.
  No live Pod or household data was used.
- The repository wording scan and `git diff --check` passed. Removing only
  full-line `//` comments left byte-identical source lines in all 13 changed
  JavaScript files compared with the base. The other two files are Markdown.

## Files and diff stat against the base

```text
 COMMENTS-REPORT.md                          | 58 +++++++++++++++++++++++++++++
 README.md                                   | 22 +++++++++++
 packages/core/answers.mjs                   | 10 +++++
 packages/core/flow.mjs                      |  9 +++--
 packages/core/forecast.mjs                  | 11 +++++-
 packages/core/index.mjs                     | 12 ++++++
 packages/core/logger-db.mjs                 |  5 +++
 packages/core/model.mjs                     | 24 +++++++++++-
 packages/core/native.mjs                    |  8 ++++
 packages/core/presentation.mjs              |  2 +
 packages/core/refill.mjs                    | 13 ++++++-
 packages/homebridge/accessories.mjs         |  6 ++-
 packages/homebridge/homebridge-ui/server.js |  3 ++
 packages/homebridge/http.mjs                |  5 +++
 packages/homebridge/index.mjs               |  6 +++
 15 files changed, 186 insertions(+), 8 deletions(-)
```
