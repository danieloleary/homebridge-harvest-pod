# Clubhouse-first support

Start owner questions, compatibility reports, ideas and synthetic builds in
[GitHub Discussions](https://github.com/danieloleary/homebridge-harvest-pod/discussions).
Search the [setup and troubleshooting guide](../README.md#troubleshooting)
and existing threads first. Anyone can help a newcomer find a good answer.

- Q&A is the first stop for pairing, connection, readings, and "how do I?"
  questions. Variant threads collect dated reports.
- General welcomes introductions and shared learning. Ideas is for early
  feature suggestions. Show and tell is for labeled synthetic builds.
- [GitHub Issues](https://github.com/danieloleary/homebridge-harvest-pod/issues)
  track reproducible plugin defects and actionable enhancements. Once a
  discussion identifies one, a triager links the thread, summarizes the
  sanitized reproduction, versions and transport, and records the expected
  result. Direct actionable issues are welcome. Link resolution back to the
  discussion so others can find it.
- Vulnerabilities and exposed credentials go straight to the private path
  in [SECURITY.md](../SECURITY.md). Never copy private material into a
  Discussion or Issue. Equipment failures, installer work and physical
  safety concerns belong with [Harvest Thermal support](https://docs.harvest-thermal.com/support/faqs/)
  or appropriate qualified service.

## Volunteer rota

Proposed, pending opt-in. All handoffs and reviews use UTC, with a weekly
cycle from Monday 00:00 UTC to the following Monday 00:00 UTC. Roles are
slots; no volunteer has accepted a shift through this document.

| Week | Primary triage | Backup / review |
| --- | --- | --- |
| A | Maintainer volunteer, unassigned | Second-maintainer volunteer, vacant |
| B | Second-maintainer volunteer, vacant | Maintainer volunteer, unassigned |

Once both volunteers accept, alternate A and B. Start with the next Monday
after acceptance. Until then, volunteers respond as available, the vacant
slot stays visible, and the rota is not a promise of coverage.

- Primary checks the clubhouse when available, aiming for two passes each
  week. Welcome new contributors, check privacy, identify duplicate
  threads, request missing context, and point to relevant documentation.
- Backup checks unresolved reports and reviews the primary's proposed
  fixture, routed issue or documentation correction. If primary is away,
  backup may accept the handoff. If nobody can cover, mark the week
  uncovered and leave the backlog visible.
- At handoff, record the week in UTC, accepting volunteer's public GitHub
  handle, thread/issue links, redacted summary, status (waiting for
  reporter, ready for fixture, ready for review, resolved), next action
  and assigned volunteer or unassigned. Keep only links and sanitized
  metadata; avoid duplicating owner details. Maintain an opt-in handoff
  thread or a repository update via PR when the rota is adopted.
- Review pinned guidance and variant threads monthly for outdated answers.
  Link current docs and dated corrections. Unanswered questions remain
  open and unverified; no response-time or service guarantee is offered.

## First response

> Thanks for stopping by. Which plugin, Homebridge and Node.js versions
> are you using, and which connection type? If you know your Pod firmware
> and variant, include those too. Which screen is affected, what did you
> expect, and what did you see? Did it change after an update or restart?
>
> A short redacted excerpt with event names, error codes and relative
> times is enough. Please keep your owner key, Pod label password, pairing
> details, tokens, addresses, identifiers, local paths and household
> readings private. Use a labeled synthetic example when showing data.
> I'll tell you when a reading is stale or unavailable.

For stale readings, ask for the source, age, `stale_fault` and any later
`poll_success` or `recovery` event. Keep the original source observation
time. For backoff, use relative event times and keep Native polls at least
300 seconds apart. For pairing, follow the existing child bridge QR and
identity guidance. Do not ask owners to delete persistence or expose their
pairing details. Never request installer access.

See the [support intake reference](../docs/reports/_archive/SUPPORT-REPORT.md) for additional
event guidance. Maintainers preserve the [Muse review gates](../AGENTS.md)
when staging replies, patches, live changes and releases.
