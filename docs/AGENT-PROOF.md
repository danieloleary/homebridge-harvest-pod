---
title: "Agent-proof answers | Harv"
description: "Check Harv’s MCP answers, evidence limits, schema compatibility and version handshake before certifying a candidate."
---

# Agent-proof answers

An agent with only the MCP tool list should be able to answer a standard
homeowner question without getting a fact wrong, inventing a detail or
disagreeing with another surface for the same observation. Test this with
a mid-tier agent and a fresh session.

## Seven release tests

1. **One call per real question.** Use `glance` for the combined question
   about stored hot water, how long it will last, the pump and system health.
   Answer as far as the evidence allows in one call.
2. **One quotable headline.** Quote `headline.verdict` and carry over the
   caveats. Where charge applies, `headline.percent` and `headline.gallons`
   give the same charge and 110 °F equivalent US gallons as `tank_state`.
   Use one value per meaning. Keep older fields for client compatibility.
3. **No silent blanks.** Explain missing evidence in plain words. Give a
   reason and a practical next step in `fix` for unavailable answers.
   Preserve measured zeroes, false readings and unknowns as distinct states.
4. **Companions in the tool list.** Name the other tool when a question
   spans two tools. Give agents the scope and limits of each.
5. **Schema is a contract.** Validate current answers against the advertised
   schemas. Run `test/prev-schema-compat.test.mjs` against the outgoing
   release. Validate full answers against the old contract. For intended
   additions, verify that the added fields require a fresh tool list. Follow the [payload rule](HARV-RELEASE-NOTES.md) for changes.
6. **Version handshake.** Check that `initialize.serverInfo.version` and
   every payload's `serverVersion` match the Homebridge package version.
7. **Dated certification.** Run the [Agent Test Pack](AGENT-TEST-PACK.md)
   and record a pass or fail for every prompt and every test above.

Maria's rule applies throughout. Compare the same observation across MCP,
Siri, HomeKit and the dashboard at each surface's display precision.
Reject impossible values. Keep stale values historical. Harv speaks in
the first person, uses Pacific time and says whole percentages.

## Grade a candidate

1. Record the date, commit, package version, client, model, fixture and
   observation time. Start with a fresh tool list. Give the agent only
   the prompts and the tools.
2. Check every answer against the source payload and the pack's pass
   marks. Run `selftest` and compare the same fixture on the other surfaces.
   Record the tool and the mismatched field for every failure.
3. Run `npm test`, `npm run check:consistency` and `npm run check:docs`.
   Record the [25 question grades](HARVEST-POD-MCP-TEST-CASES.md) separately.
4. Require all seven tests, all five pack prompts and all three commands
   to pass for certification. Record any missing evidence as a failed gate.
   Keep fixture results separate from client observations.
