---
title: "Harv remote pilot privacy and liability gate"
description: "Review the proposed safeguards and outstanding approvals for the Harv remote pilot. Household enrollment is closed."
---

# Remote Harv privacy and liability gate

**Blocked for every household, including volunteers.** These are proposed operating limits. The synthetic lab handles no household data. Before enrollment the operator must name accountable security, privacy and support leads, identify the controller, processors, jurisdictions and hosting regions, and obtain documented privacy, legal, security and owner approval. Record the notice version and evidence of each drill below. Any missing control keeps enrollment closed.

## What sharing means

A client can save what Harv tells it. Even tank charge, timing, connection gaps and repeated requests can suggest when someone is home. **Flow history is an occupancy proxy.** Draw times, duration, volume and inferred shower or bath labels can expose sleep, travel and personal routines for everyone in the home. Estimates can be wrong. Never infer identity or presence, automate access, sell readings, train models or use them for advertising. Minimize query frequency and require a bounded UTC time range for history. Review the need for exact timestamps before launch.

Show this risk and the recipient's own storage policy before consent. Require household authority and a plan for notice to other occupants and guests. Review minors and shared homes with counsel. Declining or withdrawing history leaves tank access independent. Allow local-only use throughout. Explain how to request access, correction, export and deletion through a verified owner channel.

The relay operator can see plaintext in memory and network metadata despite transport encryption. A compromised relay, device or client could disclose routines. Review subprocessors, transfer terms, insurance and incident responsibility before use. The operator owns relay safeguards and incident coordination. The client provider controls its copies. Document enforceable recipient limits and deletion contacts. Harv offers estimates for information only. Stale or missing readings cannot establish occupancy, safe water temperature or system safety. Never rely on remote answers for emergency monitoring or equipment control.

## Proposed maximum retention and deletion

| Data | Limit and enforcement |
| --- | --- |
| Readings, history results, arguments and prompts | Stream once. Drop job buffers at completion, disconnect or three seconds. No relay database, queue, cache, analytics, dumps, backups or body tracing. Keep source history local under its existing policy. |
| Codes and access | Digest only, expire after 60 and 300 seconds respectively. Purge at use for codes and immediately on revocation for both. No refresh credentials. |
| Device and owner binding | Encrypt while enrolled. Disable immediately on unlink, erase within 24 hours. Keep no backup of active credentials. Re-enroll after loss. |
| Consent and security events | Pseudonymous grant reference, client, scope, notice version, UTC time, outcome and fixed reason code only. Restrict audited access to responders. Delete within seven days, including processors. No raw IP, payload, URL query, headers, tokens or household identifiers in logs. Disable edge access logs. |

Stop sharing immediately on verified withdrawal. Delete linked records across primary stores, replicas and processors within 24 hours of a deletion request, including linked audit rows. Exclude these stores from backups. Verify by lookup and restore drill, confirm completion to the owner and document any narrowly required legal hold, access restrictions and destruction date. Offer separate instructions for local history and client chat deletion. Revocation cannot recall prior disclosures. Test expiry, failed purge alerts, processor confirmation and account deletion with synthetic markers before launch.

## Breach response

1. Page the named on-call lead immediately on suspected leakage, token replay or misrouting. Record detection and decisions in UTC. Stop affected routing, fail closed globally if scope is uncertain, revoke grants and certificates, rotate compromised keys and engage processors.
2. Preserve minimal redacted evidence under restricted access. Establish time window, affected households, recipients, data classes and possible physical safety risk. Escalate to privacy counsel immediately to track applicable deadlines from awareness.
3. Notify affected owners through a verified safe channel and regulators as required within applicable deadlines. Explain uncertainty, occupancy risk, actions taken, client deletion and support options. Avoid sensitive details in notifications. Coordinate urgent safety support if needed.
4. Verify containment, deletion and isolation with synthetic replay tests. Require independent sign-off before reopening, fresh enrollment and consent, a documented review and tracked fixes. Rehearse this process and confirm staffed escalation and notification channels before the first connection.
