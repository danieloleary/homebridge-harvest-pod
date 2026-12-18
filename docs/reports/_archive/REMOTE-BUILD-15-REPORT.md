---
title: "Remote build 15 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Remote build 15”."
---

# Remote build 15

**Verified locally with a synthetic Pod. Household enrollment remains closed.** Candidate branch `remote-build-15` is based on fetched `main` at `a38c877b4879b5d09e8305c39a419197c6f5f96f` (v1.5.4). No public endpoint, household connection, client compatibility claim, or live installation change. Dan's house was never connected.

## Candidate

- The plugin's synthetic entry point starts an outbound-only connector from its existing shared telemetry state and stops it on Homebridge shutdown. Both device sockets use HTTPS with mutual certificate authentication, fixed loopback origin, explicit TLS trust and the enrolled certificate fingerprint. The plugin has no remote listener. Normal launches have no pilot binding or enrollment setting.
- The relay exposes a numeric-loopback synthetic OAuth and MCP resource. Discovery names the exact issuer and resource. The registered synthetic client uses authorization code with state and PKCE S256. Digested, single-use codes expire in 60 seconds. Digested 256-bit opaque bearer tokens have a five-minute lifetime and are bound to issuer, audience, owner, client, bridge, grant and scope. No refresh token is issued.
- A separate approval is required for each `tank.read` or `flow.history` grant. The synthetic owner prompt includes the client, destination, fields, expiry, occupancy warning, notice and client-copy limits. Local consent is checked independently for each grant. Relay revocation removes pending codes and active tokens and cancels work. Local denial aborts current sharing and prevents replay for that grant. The stop-all control disables all current grants even when a local acknowledgement fails.
- A relay job has a single-use ID, three-second deadline and Ed25519 signature over its bridge, grant, scope, tool and argument digest. The connector verifies the pinned key, exact fields, expiry, replay and local consent before invoking the existing catalog checks and Harv reader. One job can run per bridge, with no offline backlog. Bounded bodies and pulls, fixed-window quotas of 20 jobs per grant and 40 per bridge per minute, and jittered reconnect backoff limit work. Late answers and revoked results are withheld.
- `tank_state` and `flow_events` are the only remotely allowed tools, and each grant lists just its own tool. Remote calls reuse local observations and history. Responses carry the same source, UTC observation, age, availability, units and Harv sentence, along with a synthetic label. The existing five-minute Native poll minimum and source-age rules apply. The connector does not request changes to the Pod or initiate a refresh.

[Design and proof boundaries](../../../docs/REMOTE-PILOT-15.md) · [Privacy and liability gate](../../../docs/REMOTE-PILOT-PRIVACY.md)

## Local proof

Linux, Node 24.22.3, locked dependencies installed with `npm ci --ignore-scripts`. TLS material was generated at test time in disposable, ignored storage. OAuth HTTP and device mTLS listeners used ephemeral numeric loopback ports. The callback was intercepted before navigation to the synthetic client destination.

| Check | Result |
| --- | --- |
| OAuth discovery and PKCE | Verified issuer/resource metadata, S256, callback state, duplicate-parameter rejection, code replay and expiry, client/redirect/audience substitution, token expiry and second-relay rejection. |
| Device authentication and signed jobs | Verified client certificate binding, denial of missing and wrong certificates, HTTPS-only loopback setup, refusal to follow redirects, argument tampering, cross-bridge/grant/scope substitution, unknown fields, writes, expiry and replay. |
| Consent and withdrawal | Verified separate tool visibility, denied history until separately approved, pending-code revocation, active in-flight result suppression, independent tank access, local withdrawal, failed acknowledgement handling and stop-all/unlink. |
| Work limits | Verified offline and busy failure, three-second late-history denial, grant and bridge quotas. |
| Synthetic Pod and shared state | Verified Native GET-only polling, a historical draw, preserved Harv sentence and source timestamp, stale reading at 960 seconds after a duplicate, and no additional polls caused by remote calls. A second case exercised the connector in the Homebridge platform lifecycle. |
| Pairing and acceptance | Verified all 25 catalog questions and ten additions, disposable child bridge pairing, identity persistence through restart/reinstall, stale fault and recovery using the existing suite. |
| `npm run test:coverage` | **190 passed, 0 failed, 0 skipped.** Package lines 98.13%, branches 96.20%, functions 95.44%. Remote connector and contract lines 100%, relay lines 98.25%. |
| `npm run check:docs`, `npm run pack:local`, Git whitespace checks | Passed. 354 internal documentation links checked. Disposable package only. |
| Gitleaks 8.30.1 | Verified checksum and scanned candidate changes, generated fixture and coverage logs, and disposable package archive. No leaks found. |

`npm run check:consistency` exits 1 on release metadata already mismatched at the fetched base. The v1.5.4 package manifest coexists with v1.5.3 facts in the lockfile, README, docs and LLM indexes. The remote lane does not change release facts.

Repeat the targeted proof with `node --test test/remote-pilot.test.mjs` and the full fixture gate with `npm run test:coverage`.

## Remaining gates and rollback

The owner session and consent controls are simulated in-process. Device certificates are pre-provisioned for the fixture, and the grant store is single-process memory. The lab proves neither household enrollment nor an external client connection. Before any household use, implement and verify account login, recent reauthentication and CSRF checks, enrollment challenge and confirmed fingerprint, device certificate rotation and storage, cross-household isolation, durable strongly consistent revocation, authenticated network acknowledgement, production audit retention/deletion drills, privacy/legal/security approvals and operational incident response. The privacy gate remains closed for every household. The synthetic client can receive previously disclosed readings only inside the test process; real recipient deletion and retention policies require separate review.

Rollback is a revert of the candidate commit. The plugin schema, HomeKit accessory definitions, pairing identity, local MCP permissions and polling scheduler retain their existing behavior. No Homebridge or Pod service was installed or modified on a live target.
