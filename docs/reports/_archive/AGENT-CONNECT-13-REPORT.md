---
title: "Agent Connect 13 report | Harv archive"
description: "Archived Harvest Pod engineering report covering “Agent Connect 13 report”."
---

# Agent Connect 13 report

**2026-12-17 UTC · `agent-connect-13` · base `origin/main` at `c502a4ef87c5389dfdead8ac5a4ef8c7911f9e29`**

The owner guide gives local setup for Muse, Claude Desktop, Claude Code, Codex, MCP Inspector, and REST, plus the ChatGPT remote pilot check. The README links to the guide, and the local npm pack stages a copy for owners. [Owner guide](../../../docs/CONNECT-YOUR-AGENT.md) · [README](../../../README.md#connect-your-agent) · [Pack allowlist](../../../scripts/pack-local.mjs)

## Evidence

| Surface | Status and evidence |
| --- | --- |
| Muse | Proven Dec 17, 2026 UTC per Dan’s lane handoff. The handoff supplies the client result. The checkout uses the same Streamable HTTP URL, bearer header, and read-only tool contract. |
| Codex | Proven Dec 17, 2026 UTC per the same handoff. The guide carries forward the TOML server and bearer environment setting from the base README. |
| MCP Inspector | Proven Dec 17, 2026 UTC per the handoff. This branch also ran the guide’s Inspector 2.19.0 command against an ephemeral loopback listener backed by the synthetic fake Pod. `tank_state` returned a fresh answer, then kept its original UTC observation time and labeled it stale at 16 minutes. |
| REST | Verified in the same fixture run. Both `GET /sentence` and `GET /tank.json` returned the same sentence and status as Inspector. The latter also matched the tool’s charge and equivalent gallons. |
| Claude Desktop | App untested. The exact `mcp-remote` 0.19.0 bridge arguments listed and called `tank_state` via an SDK stdio client on the fixture after the package was cached. The first uncached bridge connection timed out. The owner check is to reopen Desktop, confirm the tool appears, and ask “How much hot water is there?” against the real client. |
| Claude Code | Untested. Run `/mcp`, confirm `harvest_pod` is connected, ask the guide’s question, and verify the `tank_state` call and answer in the session. |
| ChatGPT | Untested. Requires the remote pilot. Add the pilot app through Developer mode, attach it to a new chat, ask the guide’s question, and verify the tool call and answer. |

Homebridge’s listener checks the local address and owner bearer header. MCP `tank_state`, the REST sentence route, and the Shortcut route read from the shared observation. The existing Streamable HTTP fixture asserts authentication and fresh/stale parity across those surfaces. The docs use a loopback address and key placeholders. The work used disposable fixtures and read-only tools. [Listener](../../../packages/homebridge/http.mjs) · [Tank answer](../../../packages/core/answers.mjs) · [MCP fixture tests](../../../test/mcp.test.mjs)

## Gates

- `npm run test:coverage` passed on Node v24.22.3. All 102 tests passed. Coverage was 97.36% lines, 95.02% branches, and 95.07% functions. The configured minimums are 97% lines and 94% branches. [Coverage command](../../../package.json)
- Baseline testing surfaced two README regressions. The README’s contributor link now points to the repository so it resolves from the owner-only npm package, and the Apple Home table again shows the canonical suggested order. The package fixture also checks that the new guide is staged and that its local links resolve. `npm run pack:local` produced an archive containing the README and guide. [Package fixture](../../../test/pack.test.mjs) · [Canonical order fixture](../../../test/presentation.test.mjs)
- Parsed the guide’s JSON and TOML blocks and ran `bash -n` over its Bash blocks. `git diff --check` passed. Gitleaks 8.30.1 found no leaks in the staged candidate, the synthetic fixture log, or the local npm archive. The fixture log assertions also check for redacted headers and request material. [Log fixture](../../../test/logs.test.mjs) · [CI scanner version](../../../.github/workflows/verify.yml)

## Open questions

- Which Muse and Codex builds were used for the Dec 17 proofs? A sanitized receipt with the build and the tool result status would make the original checks reproducible. Muse’s local connection fields are documented by their transport values so owners can map them to their build’s UI.
- Do the Claude Desktop and Claude Code owner checks pass on the intended client versions? Desktop also needs to confirm it can launch `npx` from its app environment.
- What HTTPS endpoint and authentication settings will the remote pilot provide for ChatGPT, and when will a scoped household key be available? The local guide covers replacement of the shared key today.
