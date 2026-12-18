---
title: "Harvest Pod Brain v1.1 candidate | Harv archive"
description: "Archived Harvest Pod engineering report covering “Harvest Pod Brain v1.1 candidate”."
---

# Harvest Pod Brain v1.1 candidate

The local `v1.1-candidate` branch starts at `v1.0.1-candidate` commit
`11bddc934dc309e5eb914a9df365156dc6ae45bd`. The implementation and catalog
are at `627dd3b`.

## What was built

1. **Shared-bath capacity.** `showers_available`, `/state.json`, and
   `/sentence?question=showers_available` report the available showers
   and shared baths using the same gallons above reserve. One shared bath
   counts as one estimated 30-gallon fill. A separate count gives the
   showers left after one shared bath. The shower estimate defaults to
   10 gallons, and the reserve defaults to an estimated 60 gallons when
   neither configuration nor Pod properties provide one. Current and
   historical flow answers can label a sustained evening draw of at least
   30 estimated gallons between flowing samples as a likely bath fill.
   The wording identifies the sampling cadence and volume estimates.
2. **Forecaster.** `will_it_last` uses the same charge and reserve as the
   capacity answer. It estimates remaining evening hot water demand using
   the largest corresponding draw among the last seven completed evenings,
   rounded up to whole gallons. At least three evenings must have complete
   sample coverage. The window assumes PG&E EV2-A off-peak hours of midnight
   to 3 p.m. Pacific. The forecast assumes similar hot water use, counts
   logged gallons as equivalent gallons, and excludes space heating and
   standby losses. HTTP state, spoken answers, and MCP use the same
   snapshot. Current estimates are withheld when the source observation is
   more than 15 minutes old.
3. **Family acceptance.** The synthetic logger fixtures verify the mixed
   budget, the single bath count, the Forecaster, and the deferred guests
   tool. The SDK client verifies that the structured answers and spoken
   strings agree across the read surfaces. The catalog-drift fixture
   checks all 14 implemented Ask tools and their utterances.

## Exact fixture answers

The fake logger reports a fresh reading of 50% charge and 110 equivalent
gallons at `2026-01-05T02:00:00.000Z` (6 p.m. Pacific). The estimated
default reserve is 60 gallons, leaving 50 usable gallons. Three fully
sampled prior evenings show 35, 30, and 40 gallons of draws after the
matching hour, and the next assumed cheap window starts at
`2026-01-05T08:00:00.000Z` (midnight Pacific).

**“Can we do a bath and showers tonight?”** The capacity tool returns
`showers_after_one_bath: 2` and says:

> An estimated 5 showers or 1 shared bath. One shared bath leaves room for an estimated 2 showers. About 50 gallons above the 60-gallon estimated default reserve, using estimates of 10 gallons per shower and 30 gallons per shared bath.

**“How many baths are left?”** The `baths_available` field gives the
single numeric answer `1`.

**“Will it last until the next cheap charge?”** The Forecaster says:

> Yes, the estimate leaves the reserve intact at the assumed EV2-A cheap window at midnight Pacific, with 110 gallons in the tank, a 60-gallon estimated default reserve, and up to 40 gallons of hot water expected from 3 sampled evenings, assuming similar use and no space heating or standby losses.

**“Six guests this weekend. Will the hot water hold?”** The fixture confirms
that the guests tool is deferred to v1.2. Calling `guest_ready` returns the
MCP error payload `{"availability":"unavailable","reason":"unknown_tool"}`.

With only two complete evenings, the Forecaster says:

> I don't have enough evening flow history to estimate whether the tank will last to midnight Pacific, with 2 of the last 7 evenings fully sampled and at least 3 needed.

## Verification

| Cloud Linux Node | Fixtures passed | Synthetic canary passed | Line coverage | Branch coverage |
| --- | ---: | ---: | ---: | ---: |
| 22.23.4 | 31/31 | 8/8 | 87.59% | 85.05% |
| 24.22.2 | 31/31 | 8/8 | 87.59% | 85.05% |
| 26.13.0 | 31/31 | 8/8 | 87.59% | 85.05% |

These runs used the exact Node matrix and fixture coverage arguments from
the hosted workflow. An additional run on the Cloud default Node 24.22.3
gave the same counts and coverage. The package floors are 86% line and
83% branch. Gitleaks 8.30.1 found zero leaks in Git history, sample logs,
and the local package archive. The candidate tree, logs, and archive
also returned zero findings in a separate scan for non-example IPv4
addresses, hardware identifiers, pairing codes, credential literals,
street-address patterns, home paths, private data files, and PNG text
or EXIF metadata. The log fixture checked the synthetic credentials
and session values from each run. Runtime dependencies added: zero.

## Conflicts, deviations, and gate

The candidate was rebased onto the rewritten base without conflicts.
The scrub covers the README, API Census, and master plan. The Verify
workflow now checks the entire tracked tree for the retired wording and
fails if it finds a case-insensitive match. The candidate tree and its
reachable Git history returned zero matches.

The base checkout has no separately headed Family
Question Set, so the acceptance fixtures use the questions from the
Brain v1.1 brief and the catalog wording above. The master plan describes
EV2-A, and the vendor schedule interval contract remains uncaptured.
The forecast therefore uses an explicit tariff assumption. Each new
fresh logger observation can require one additional private database
snapshot for the bounded history read. The package version remains 1.0.1
at this candidate gate.

**Candidate ready** for review on the local branch. The app BATH tile
and ship steps were **NOT done**. Separate ship steps include a remote
push, hosted GitHub Actions, merging to main, tagging, publishing, and
live installation or household readbacks.
