---
title: "Harv personality | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harv personality”."
---

# Harv personality

Branch `personality-15` starts from main v1.5.3 at `26b8117`. The candidate
implements the Harv voice in the existing design language on shared core and
MCP sentence builders. REST, Siri and MCP use the same core answers. Harv's
voice is in the phrasing, with short first-person lines and no emoji or
catchphrase.

## What owners hear

| State | Synthetic spoken example |
| --- | --- |
| Full | "I'm already comfortably full at 98 percent. I've got nothing to refill." |
| Charging | "I'm charging away at an estimated 40 gallons per hour. I should be full in about 1 hour and 29 minutes." |
| Low | "I estimate 0 gallons above the assumed reserve of 60 gallons. I'd be careful with hot water." |
| Stale | "My last tank reading is 16 minutes old, so it's stale. I can't estimate refill time." |
| Unavailable | "I can't tell if the heat pump is running. I don't have a current power reading." |

Harv uses a gentler voice when the reserve is all that is left, a plan is
short of water, or a reading is missing. He keeps the measured amounts, units,
estimates, likely-draw labels and temperature safety limits in his replies.
Historical summaries retain their coverage limits and UTC periods. An expired
reading retains its age and expired status.

## Verified in the cloud workspace

- `npm run test:coverage` passed all 185 tests on Node 24.22.3 with 98.07%
  line and 96.85% branch coverage. The disposable child bridge paired,
  retained identity through restart and reinstall, faulted stale and recovered.
- Fixtures cover the 20 read-only MCP tools with fresh, stale and unavailable
  readings. They require a first-person marker in each spoken line, prohibit
  emoji, cap fixture replies at 900 characters and individual sentences at
  32 words, and require at least 13 distinct three-word openings across the
  fresh catalog. Full, charging, low and stale fixture replies have specific
  wording and factual assertions.
- A separate comparison against the exact base used synthetic logger and
  paired-export fixtures. All 140 responses across unavailable, fresh,
  stale, expired, full, low and charging states matched recursively on every
  non-sentence field, including UTC timestamps and durations, and on the
  multiset of spoken numeric values, units and qualifiers (`estimated`,
  `about`, `likely`, `stale` and `expired`). All passed the first-person,
  length and emoji checks.
- The synthetic canary passed all 10 tests and the SQLite source was
  byte-for-byte unchanged. Two privacy fixture tests passed, observing five
  credential-free GETs on the configured synthetic Pod.
- Gitleaks 8.30.1 found no leaks in the staged candidate or synthetic sample
  log. The scanner archive was checked against its release checksum.
- The original acceptance questions 1–5 and 7–10 retain their fixture
  coverage. Question 6 still reports the unavailable vendor report
  contract. Questions 11–23 retain their roadmap status and questions
  24–25 remain gated.

Only disposable fixtures were used. No live installation, pairing state,
service, household readings or real credentials were used. The branch is staged for owner review. No live Siri
or Apple Home client listening session was performed.

## Existing repository checks

The separate consistency and documentation-link checks have pre-existing
failures on main v1.5.3. An isolated base comparison found 16 consistency
diagnostics about the release version and missing report index links, and
five link diagnostics about the repository Discussions URL. This report
is indexed with the other engineering reports.
