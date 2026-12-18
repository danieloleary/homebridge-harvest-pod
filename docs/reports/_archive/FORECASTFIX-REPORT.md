---
title: "Evening forecast fix · 1.1.2 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Evening forecast fix · 1.1.2”."
---

# Evening forecast fix · 1.1.2

**Candidate ready for review.** Implementation commit
`7873219d7e63042303a0695b1e52a2e25bded7bf` on `origin/forecast-fix`
uses `origin/main` at `19a9924` as its base. This report follows in a separate commit.

## Sampling rule

Harv needs three of the last seven completed Pacific evenings. Each runs
from 4 p.m. to midnight. An interval counts as observed when both flow
readings are present and the samples are less than 7.5 minutes apart.
Zero flow counts. Adjacent uncovered intervals form one gap, including
missing time at either edge. At least 408 of 480 minutes must be observed
and no gap may exceed 45 minutes. This allows scattered logger misses
while rejecting long outages that could hide sustained use.

For each qualifying evening, Harv divides observed gallons after the
matching tank reading time by the full evening's coverage fraction.
He rounds the largest adjusted draw up to whole gallons before checking
reserve. The existing `complete_evenings` count now includes qualifying
partial evenings. Each entry in `evenings` includes `ends_at`,
`coverage_percent` and `estimated`. Any partial evening adds “This estimate
leans on partial evenings.” The shared flow rules are unchanged.

## Synthetic fixture verdicts

| Evening | Result |
| --- | --- |
| Perfect | Counted at 100%, 36 gallons unchanged, no caveat |
| 90% with a 20-minute gap and 14 minutes missing at each edge | Counted and marked estimated. 36 gallons became 40, exceeding 39 usable gallons |
| 76% with three gaps of at most 40 minutes | Excluded for coverage |
| One 50-minute gap | Excluded despite 430 observed minutes |
| Three consecutive null readings | Counted with 460 minutes observed. Harv disclosed partial history even though another evening set the 25-gallon estimate |
| Exactly 85% with a 45-minute tail | Counted. 36 gallons scaled and rounded up to 43 |

The existing insufficient-history fixture uses longer missing and null
stretches to retain two qualifying evenings. The old isolated misses now
qualify. Harv still withholds the estimate until the third evening.

No household canary input was configured. Sample counts alone cannot
establish contiguous gap lengths or observed minutes, so the real evenings
remain unscored. All checks used synthetic data.

## Cloud verification

On Linux with Node 24.22.3, the full suite passed 47 of 47 tests, including
six new forecast cases. Coverage reached 89.82% of lines and 89.79% of
branches against floors of 86% and 83%. The forecast module reached 100%
on both. The read-only SQLite family canary passed 9 of 9 checks.
The 1.1.2 package built and installed in a disposable prefix.

Gitleaks 8.30.1 found zero leaks in Git history, the fixture log and the
unpacked package. Privacy and retired-string scans found zero matches
in the tracked tree, fixture log and package contents. No live install,
merge, tag or publication was performed.
