---
title: "Harv Muse connector security | Staged"
description: "Trust boundaries, credential lifecycle, synthetic evidence and household enrollment gates for the Muse connector."
published: false
---

# Harv for Muse · security and privacy

**Synthetic-only candidate.** This folder contains a local rehearsal with
no household connection and no actual network or credential issuance.
The installed Homebridge listener and plugin package have no new remote
entrypoint. Production remote enrollment is closed under the
[remote privacy gate](../REMOTE-PILOT-PRIVACY.md).

## Boundary and abuse cases

| Threat | Required control | Evidence in this candidate |
| --- | --- | --- |
| Model-supplied URL, SSRF, DNS rebinding, redirect or TLS downgrade | Exact named HTTPS origin and path, standard verified TLS; trusted dispatcher blocks private/loopback/link-local destinations and redirects, pins DNS result and refuses unexpected proxies | Fixed request descriptor; invalid URL/host arguments and redirects rejected. Network enforcement remains to prove in Muse. |
| Vault disclosure or confused deputy | Per-installation surrogate resolution in trusted dispatcher, no bearer values in schemas, helper, model, logs or URL; no client-supplied vault key or destination | Helper passes only a static logical slot name, scope is closure-bound, redacted errors. Actual vault and transport enforcement remain to prove. |
| Cross-household reads | Identity and scope from authenticated grant; exact device binding and local consent; no household parameter, list across homes or fallback; check again before response | Two independent synthetic fixtures; missing/invalid selection, extra arguments, separate withdrawal and expiry exercised. Production owner/device identity and replica isolation remain open. |
| Unauthorized scope or control | Closed 21-tool allowlist; per-install category consent and independent grant checks; strict canonical input/output contract. Exclude all writes and poll/refresh paths | Manifest parity, schema validation, explicit denial of both Act calls, no Pod transport in fixtures. |
| Replay, signed job substitution or stale grant | Bind one-use challenges and signed jobs to client, installation, exact device, scope, argument digest and deadline; check local consent before read and grant state before release; enforce expiry, revoke atomically | Synthetic grants expire independently and stop after revocation. Actual challenge, credential rotation, mTLS, signatures, replay and multi-replica drills remain open. |
| Prompt injection in data | No schema or error text from a caller; typed fields and bounded output; treat even schema-valid strings/paired labels as untrusted data, local pseudonymization and review before remote exposure | Canonical fixed schema, sanitized helper errors, no real paired evidence. Actual content projection and model policy still need client proof. |
| Resource exhaustion | Small byte budgets, one outstanding job/device, bounded history, deadline and grant/device quotas; no offline queue, no retries | Input/range/output bounds, mock one-job gate and helper timeout tests. Streaming bounds, per-minute rate limits and transport cancellation must be enforced by hosted service and adapter. |
| Misleading stale, zero or missing readings | Preserve actual source, UTC observation and age; no freshness renewal on duplicate; stale readiness withheld, expired values discarded; estimates and coverage retained | Shared Harv answers at fresh, 15 minutes, 16 minutes, one hour and recovery; zero distinct from null. |
| Exposure via logs, telemetry, support or retention | Do not log bodies, credentials, headers, URLs, private labels or reading values; no remote cache; minimize and purge data; treat client chat as another copy | Synthetic event records contain fixed level/event/outcome fields and source status. Helper never logs transport exceptions. Production logging, processors and deletion drills remain open. |

## Credential lifecycle and visibility

The surrogate is a reference scoped to a single installation's authenticated
vault. The remote access secret is separate from Pod, Apple Home, Homebridge,
local owner and household keys. The relay must store only a digest and
explicit audience, installation, grant, scope and expiry. Use TLS for all
traffic and mTLS device identity for future home-side jobs. Require verified
owner enrollment, granular consent, recent reauthentication, CSRF defense,
short-lived one-time challenge, rotation on expiry and local withdrawal
before any enrollment. Refuse missing bindings, revoked and expired grants,
unrecognized tools and changed arguments; keep the same limits on every
replica. See [design](DESIGN.md#https-and-vault-boundary).

Never request a credential in chat or a tool argument. Do not reflect tokens
or provider error bodies. Redact incident and support artifacts. Preserve
the existing independent local identity and pairing; a Muse grant is never
an Apple Home pairing or an installer login.

## Privacy and data handling

A household's flow history and repeated charge/runtimes reveal routines.
Warn owners and other occupants before consent, especially for water
history and learned schedules. A read-only response can disclose intimate
patterns; it cannot establish occupancy or who used water. Share the minimum
approved fields. Never use results for access control, advertising, training,
or emergency monitoring. The client provider's own chat retention and
deletion limits must be disclosed.

Retain no readings, prompts, arguments or answers at the relay; discard
bounded transient buffers on completion, failed authorization or deadline.
No body tracing, cache, analytics or backup. Purge unused challenges after
60 seconds and invalid credentials immediately. Disable binding at unlink,
erase linked binding and consent/security records across stores and processors
within 24 hours of a deletion request; otherwise retain pseudonymous
security events at most seven days. Keep real identifiers, network addresses,
credential values, private observations and raw request data out of source,
logs, screenshots and submission evidence. See the existing
[privacy and liability gate](../REMOTE-PILOT-PRIVACY.md) for required operator,
processor, legal and deletion controls.

## Withdrawal, incident handling and rollback

**Stop sharing** atomically invalidates the grant, codes and pending jobs
locally and remotely. Local denial works offline. Revoke the matching vault
slot, confirm remote acknowledgement and erase associated records. If
confirmation fails, keep local denial and show withdrawal pending. Remove
connector/slot only for the selected installation. The other household's
grant and local Apple Home pairing continue. Prior disclosed client answers
must be deleted through the client provider separately.

On suspected misrouting/replay/disclosure suspend affected routing (globally
if scope is uncertain), revoke grants and certificates, rotate compromised
keys, preserve only redacted evidence and follow the incident steps in the
privacy gate. Named operator leads, escalation and notification paths must
be reviewed before live scope. Rollback for this staged branch is removal
of the candidate package; no installed device or service needs changing.

Report vulnerabilities privately through the
[repository security policy](../../SECURITY.md). Include candidate version
and a minimal synthetic reproduction. Keep secrets, actual addresses, raw
logs and household data out of reports.

## Submission and release evidence checklist

- [x] Static draft manifest, canonical icon, exact 21-tool schema snapshot,
  helper and local synthetic demo.
- [x] Local automated contract, boundary, two-installation, freshness and
  clean synthetic-event tests.
- [ ] Real Muse import manifest/ABI and vault surrogate binding confirmed.
- [ ] Separately approved named HTTPS synthetic endpoint and trusted
  transport TLS, DNS, redirect, quota, streaming-limit and timeout evidence.
- [ ] Actual Muse 25-question routing and refusal card, multiple installs,
  vault rotation, independent withdrawal and privacy scan of exact bundle.
- [ ] Muse review and explicit owner approval for submission/public action.
- [ ] Production owner/device identity, signed-job, local consent, isolation,
  expiry/rotation, retention/deletion, incident response and privacy/legal
  drills, and separate explicit owner approval before any household enrollment.

The checked items describe the source-tree scaffold and its local tests.
See the lane report for exact commands and results. No client, transport,
deployment or household proof is implied by a checkbox for a fixture test.
