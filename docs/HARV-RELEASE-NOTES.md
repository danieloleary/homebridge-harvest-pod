---
title: "Harv release notes template for maintainers"
description: "Draft Harvest Pod for Homebridge release notes and check links, artwork and evidence before requesting publication."
---

# Harv release notes template

Draft privately. Replace brackets, remove unused lines and verify the
version, links and proof before requesting publication. Use the
[canonical Harv artwork](meet-harv.md) if an illustration is needed.

## Harvest Pod [version] · [owner benefit]

“I'm Harv. [One short first-person sentence about what I can tell you now.]”

- **Try it.** Ask “[owner question]” or open [dashboard location].
  **Synthetic example** “[answer with units, age and uncertainty].”
- **What changed.** [Behavior before and after, affected connections,
  compatibility changes for existing tools and settings.]
- **What I still can't tell you.** [Missing evidence and untested clients.]
  Harv reads your thermal battery’s charge from the Harvest Pod and leaves
  its controls alone.
- **Upgrade and recovery.** [Supported versions, backup, steps and rollback
  to the prior package preserving child bridge identity and pairing.]
- **Evidence.** [Named local checks and versions, separate client results,
  remaining limitations and link to the reviewed changelog.]
- **Help.** [Support link.] Share only synthetic examples and sanitized
  version information. Keep keys, addresses and household readings private.

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.

## Payload fields are a contract (standing rule, Dec 23, 2026)

Agent apps fetch the tool list once per session and validate answers against it. Adding a field to a tool's answer is a breaking change for any client still holding the previous list: the old schema forbids undeclared properties, so the client rejects good answers with a generic connector error (this happened to schedule_read in 1.8.0, live, on Dec 23, 2026). Before bumping a version, regenerate `test/fixtures/prev-release-schemas.json` from the outgoing release's tag and run the suite: the prev-schema compatibility test fails and names any field that would break a connected client. When a field addition is intended, the release notes must tell users to fully quit and reopen their agent apps after updating.

## Green on the first run (standing rule, Dec 24, 2026)

A release run should pass the first time, so the failure mail never generates. The tests that wait on real time (native response deadlines, spawned bridges, HAP pairing) carry budgets tuned on a healthy machine, and a starved CI runner can spend a budget before the work starts. Before pushing a release branch, run `npm run test:deflake`. It runs the sensitive test files three times, then once with CI budgets, and a failure there means do not push. CI also scales those budgets (test/timeouts.mjs) so a slow runner fails nothing by itself. Assertions never change to make a run pass; only patience scales.

## Every release ships notes (standing rule, Dec 23, 2026)

Before requesting release approval, grade the candidate against all seven
[agent-proof tests](AGENT-PROOF.md) and attach the dated
[Agent Test Pack](AGENT-TEST-PACK.md) results. Include the previous-schema
check and name every affected tool. For intended field additions, tell users
to fully quit and reopen their agent apps after updating.

No release goes out without GitHub release notes. The Homebridge UI shows
these notes to users when they update, and the Homebridge reviewer flagged
their absence during verification. The flow:

1. Write the version notes at docs/releases/vX.Y.Z.md using the template
   above plus the fixed closing block below. A closing block is required for
   every release after v1.6.5; the check grandfathers the backfilled
   v1.6.1 to v1.6.5 notes without it, at the owner word on Dec 23, 2026
   to leave the published notes as they are.
2. The release check enforces it: npm run check:consistency runs
   scripts/check-release-notes.mjs, which fails when the current
   package.json version has no notes file or the file is missing a
   required section. CI runs the same check, so a noteless release fails
   before it ships.
3. Publish the GitHub release FROM the checked-in file, front matter
   stripped (the notes files carry Pages front matter; GitHub readers
   should never see it): sed the file from its first heading into a
   temp file, then gh release create vX.Y.Z --notes-file that file.
   Repo text and public notes stay the same words. Use the vetted output
   from `releaseNotes(version)` in `scripts/check-release-notes.mjs` for the
   publication file. The published-links check compares that body to the
   GitHub release record and checks its tag, draft state and publication date.
4. Read the release back on GitHub before calling it done.

## Writing for homeowners

Use **Harvest Thermal** for the company, **Harvest Pod** for the controller
and **Harv** for the read-only plugin. When explaining the system, call it
a **thermal battery**. Describe how it stores cheap energy overnight as
heat and how the house runs on that stored energy for heating and hot water.

Keep headings focused on what changed for the owner. Write in plain words
about comfort, control and costs. Skip em dashes. Keep accessory names,
settings and API names exact. Distinguish the usual overnight charge from
a measured start time or an assumed rate window.

### Fixed closing block for future releases

Use this wording verbatim in new notes. Keep previously published notes as written.

## New to Harvest?

The Harvest system is a thermal battery. It stores cheap energy overnight
as heat in a water tank. Your house runs on that stored energy for heating
and hot water.

Harv is a read-only Homebridge plugin for the Harvest Pod. To use Harv,
you need a Harvest Pod connected to your thermal battery. Learn more or
order a system from Harvest Thermal at
https://www.harvest-thermal.com/

Harv is open source, built by O'Leary Good:
https://github.com/danieloleary/homebridge-harvest-pod

Harv is an independent project. Harvest Thermal does not sponsor or endorse it.
