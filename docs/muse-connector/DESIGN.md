---
title: "Harv Muse connector design | Staged"
description: "Proposed named HTTPS endpoint, vault binding, read-only catalog, consent and installation design for Muse."
published: false
---

# Harv for Muse · connector design

**Staged candidate, lane 18.** Household enrollment remains closed. The
submission candidate is a synthetic-only custom connector, with a local
rehearsal of the transport and installation boundaries. The existing
[local MCP](../CONNECT-YOUR-AGENT.md) and two-scope
[remote pilot](../REMOTE-PILOT-15.md) retain their existing contracts.

## Design decision

Muse is the client. Harv is the read-only source of answers. A Muse custom
connector calls a single HTTPS API on a named host via a small helper script.
Use the same Harv catalog, argument semantics, structured answers and
human utterances as the local MCP. The connector is independent of any
model provider or model API key. The earlier OpenRouter proposal is a
backlog item; the source for this lane is the owner's supplied Muse
requirements.

The host in this package is `harv-demo.example.invalid`, a reserved,
non-resolving example DNS name. The URI is fixed at
`https://harv-demo.example.invalid/v1/tools/call`. The actual Muse-approved
named HTTPS demo origin, connector manifest format and vault/HTTP helper
runtime ABI require confirmation in Muse before a submission. Replace the
host with a reviewed demo-only DNS name in a new candidate. The scaffold
contains no deployed server or network client with real credentials.

| Muse requirement | Design and staged proof |
| --- | --- |
| HTTPS named host only | One manifest-pinned DNS origin, HTTPS port 443, one POST route. The helper produces a request descriptor with redirects disabled. No URLs or host fields in tool arguments. A trusted transport enforces TLS, DNS and destination policy. |
| Vault surrogate | One named bearer binding per connector installation. The vault resolves its surrogate in the trusted HTTP dispatcher. The helper receives the capability to use that binding, never its secret value. |
| Helper script | `helper.mjs` validates the named tool, its arguments and its structured response. It gives the dispatcher a bounded JSON request and accepts only synthetic results. No arbitrary HTTP, shell, file or network tool. |
| 21 read-only tools | `schemas/tools.json` is generated from the definitions actually served by `packages/mcp/tools.mjs`. The manifest names every tool explicitly. Catalog expansion requires review. |
| Synthetic demo | Two isolated in-memory synthetic histories, fixed clock, distinct charges and no listener, Pod poll, real secret or household data. Rehearse freshness, consent, disconnect and withdrawal locally. |
| Second household | Duplicate installation of the same connector. Use separate vault binding, authorization, destination preview and consent. A call's installation is fixed by the trusted runtime. |
| Submission | Draft manifest, generated schemas, helper, synthetic demo, setup and security files; tests confirm the staged contract. Review the manifest mapping and real Muse client evidence before upload. |

## End-to-end architecture

```text
Muse conversation (selected installation)
  -> named tool + JSON arguments
  -> Harv helper (manifest allowlist, schema validation)
  -> Muse trusted HTTP transport (install-specific vault surrogate)
  -> HTTPS named relay /v1/tools/call (bearer resolved by transport)
  -> authenticated grant -> exactly one device + tool scope
  -> short signed job over device-initiated mTLS on outbound 443
  -> Harv shared cached state / bounded local history / paired evidence
  <- schema-validated result with source UTC time and age
  <- Muse helper -> structured answer and Harv sentence
```

For this candidate, the fixture dispatcher stands in for the last four
components. Every result carries `mode: "synthetic"` beside the unchanged
Harv result. Production would require separate origins/credentials,
manifest and privacy review. There must be no fallback from the demo
origin to a household origin. The relay never receives the Pod password,
local owner key, HomeKit QR, pairing identity, LAN address, logger path
or Muse model API credentials. Local and remote access are independent.

### HTTPS and vault boundary

* Configure the host once in reviewed connector metadata. Use standard
  certificate and hostname validation, HTTPS port 443 only, exact origin
  and path and POST with JSON. Reject redirects, userinfo, query strings,
  fragments, IP literals, loopback, local/mDNS or private-network DNS
  answers. The trusted dispatcher pins the allowed hostname, validates
  resolved addresses at connection time (including IPv6 and mapped
  addresses), verifies TLS SNI and certificate, and refuses DNS rebinding.
  It must restrict proxy/egress policy to this origin. No insecure TLS
  override, arbitrary URL construction, public Homebridge listener,
  inbound router port or LAN proxy.
* `harv_connector_bearer` is the **vault surrogate name** in the package.
  It is a logical slot, not a bearer value. Muse's trusted transport looks
  it up under the current authenticated user and installation ID, and
  substitutes the stored opaque credential into Authorization Bearer
  only on the pinned HTTPS request, after host/TLS policy checks.
  The helper hands the trusted transport a reference; it cannot read,
  enumerate, change or export vault entries. The model never chooses an
  installation ID, surrogate, bearer, header or endpoint in tool arguments.
  An unresolved slot is an installation error and blocks the call.
* The relay issues a distinct random high-entropy connector grant secret
  after verified owner enrollment. Store only a digest at the relay,
  with exact audience, installation, owner, device, consent scope,
  expiry and revocation state. Use a fixed finite lifetime of at most
  24 hours for a separately reviewed vault credential; use short-lived
  signed, single-use jobs (three seconds) bound to device, grant, exact
  scope, tool, argument digest and expiry. Renew through owner
  reauthentication and rotate the vault slot atomically. This credential
  design needs approval as a change from the five-minute OAuth bearer
  in the existing remote pilot. Do not reuse its credentials or scope
  mappings. Revoke the old credential immediately on renewal or withdrawal.
* Authenticate on every request, check grant state at dispatch and
  before release, derive household solely from the credential, verify
  job signature and local consent again at the bridge, reject replay.
  Reject unknown tools/arguments before reading. The grant is limited
  to the exact reviewed allowlist the owner approved. No positive
  authorization cache across replicas. Rate-limit per grant and device
  (proposed 12 calls/minute per grant and 24/device, one in flight/device,
  no pending queue), max 64 KiB JSON per request/response, three-second
  end-to-end deadline, no automatic retries. Expiry or lost link fails
  closed. Reject oversize responses before disclosing any part.

## Read-only semantics and consent

The relay has a closed, versioned list of 21 tool names. Every tool
retains its canonical title, exact argument schema, units, sentence,
freshness and availability fields, including the conditional reports.
Tool schema discovery can be public because it is static metadata. Each
installation exposes only tools approved for that grant (local helper
listing uses the trusted installation's scope; the relay authorizes calls
independently). A full synthetic demo approves all 21. Household activation
requires explicit, granular consent by data category and the ability to
withdraw independently. The following groups cover all tools exactly once.

| Consent category | Tools | Owner preview |
| --- | --- | --- |
| Thermal Battery and current capacity | tank_state, showers_available, guests_tonight, laundry_ok | Charge, volume, water temperatures, readiness estimates and owner-entered demand |
| Current equipment | heat_pump_state, house_calls, system_health | Heat calls, pump state, runtime history, firmware and reachability |
| Water use now | hot_water_now, hot_water_running, shower_in_progress | Mixed temperature, sampled draw and likely use |
| Water use history | flow_events, yesterday_summary, week_summary, leak_watch | Time ranges, estimated draw volume and duration, runtime, gaps |
| Learned and estimated patterns | schedule_read, time_to_full, will_it_last, comfort_ledger | Historical charge windows, tariff assumptions, estimated energy and demand; schedule/reserve, vacation hold remain unknown |
| Paired reports | last_night_recovery, cost_truth, energy_report | Optional room-target and priced interval evidence; vendor energy report remains unavailable |

Current equipment may reveal routines, and water-use and pattern
categories are especially sensitive. Grant each category separately,
default off, include recipient storage/deletion warning and explicit owner
authority for other occupants. Scope is enforced by exact tool name, not
by prompt or UI grouping. For paired room labels and diagnostic metadata,
the live adapter must minimize/pseudonymize strings locally before release,
regenerate sentences from safe data and avoid exposing identifiers, paths
or raw exceptions. Review schema-compatible projection per tool before
approval. Tools with no approved evidence return canonical unavailable
results. Both control tools `boost_hot_water` and `set_reserve` and all
unimplemented planned tools remain outside the manifest.

The home-side reader must use the same cached observation and bounded
read-only history as local MCP. It must supply cached settings/metadata
only (including `schedule_read`), restricted owner-local paired exports
and no `refresh()`, arbitrary path, network fetch or hardware command
capability. Direct to Pod retains the five-minute minimum between Native
poll cycles; Segmented network retains read-only logger snapshots.
A remote question cannot cause another poll or modify any service,
configuration, enrollment or pairing. Keep local answers working offline.

Freshness follows the source observation, never the request or successful
reconnect time. Preserve valid zero, null, absent fields, UTC timestamp,
age, status and coverage. After 15 minutes the stale reading carries its age
and no current readiness estimate; at one hour hide expired values. Unknown
or stale heat pump state cannot establish idle. No inference of identity,
occupancy, programmed schedule, vacation mode, equipment safety or a
diagnosed leak. Respect the paired 140 °F storage floor and 120 °F mixed
water scald ceiling in Harv's sentences.

## Installation experience for a second household

Use [Muse's design authority](../HARVEST-POD-DESIGN.md) and
[shared tokens](../../design-tokens.json). Use the existing
[canonical Harv portrait](../images/harv/harv.png) and its square
[192 px export](../images/harv/icon-192.png). Keep the Thermal Battery
vessel at the top of the connection preview, followed by charge, equivalent
volume and the observation age; fresh/stale/expired states follow the
shared tokens and labels. Quiet instrument rows beneath, owner language,
no invented badge, new mascot or new styling. Synthetic previews carry
a conspicuous “Synthetic demo” label.

1. **Add Harv** in Muse. Choose **Try the synthetic demo**. The review
   shows the named HTTPS destination, the exact approved 21 tools, a
   short explanation of read-only sharing, the data categories, and the
   source/age and recipient retention notice. There is no owner-key
   prompt, Pod address or Apple Home QR in Muse.
2. In the future approved household flow, the owner sets up Harv locally
   (child bridge QR first, Direct to Pod or Segmented network, Test
   Connection, first fresh observation). From authenticated local owner
   controls, choose **Connect to Muse**, use a short one-use enrollment
   code tied to the verified owner/device key and confirm the fingerprint
   in both authenticated views. Review named destination, recipient,
   categories, tool list, expiry, withdrawal and retention. Save only the
   resulting restricted connector credential in Muse's vault via its
   trusted secret UI. Provision relay grant and device-local consent.
   No local bearer or enrollment code appears in a chat, URL, tool call
   or screenshot.
3. **Connect** runs a synthetic tank check for the demo (or one approved
   cached tank read in a household flow). The preview shows observation
   age, source, charge and **Connected** or “Reading unavailable” with
   reconnect or local setup guidance. On bad secret/expired grant show
   “Connection needs attention” and **Reconnect**; on rejected scope
   offer owner review of that category. Do not substitute another home.
4. **Add another household** creates a second installation with its own
   owner-approved grant, device fingerprint, consent and vault slot.
   Use neutral local aliases such as “Demo A” and “Demo B”; owner-chosen
   labels remain in the trusted client UI. The current alias appears
   next to the vessel and in the connector selection. Both instances
   use the same named host; neither share a credential. Select one first,
   then ask “How much hot water is there?”. Confirm distinct charge and
   unchanged source times. Never search across households or silently
   pick the first on an ambiguous request. Switching requires the client's
   explicit installation selector and separately bound helper invocation.
5. Each instance shows **Stop sharing** and **Remove connector**.
   Stop sharing revokes relay grant, local consent and pending jobs,
   then confirms withdrawal. Local denial takes effect even offline.
   Remove the corresponding vault slot and delete linked records;
   other installations and local HomeKit continue. Explain that
   prior Muse conversations may retain answers and provide deletion
   instructions. If the relay cannot confirm, show “Withdrawal pending”
   while local reads to that grant stay disabled.

The runnable demo rehearses steps 1, 3–5 with two synthetic grants and
an offline transport capability; the future real setup UI and vault
binding are staged designs. There is no new plugin settings UI in this lane.

## Acceptance and handoff

Grade client behavior against all [25 owner questions](../HARVEST-POD-MCP-TEST-CASES.md).
Direct tool calls in the offline rehearsal verify the 21 registered
contracts, including honest unavailability; they establish no Muse tool
routing evidence. Record target client build, selected synthetic
installation, actual tool call, schema result, source, age and refusal
where applicable for each separate client check. See [acceptance card](ACCEPTANCE.md).

Muse review must confirm the actual connector importer schema, vault
surrogate substitution and capability binding, network policy, runtime
dependencies and the safe named demo host. A separately approved synthetic
host deployment should prove TLS/redirect/DNS policy, actual vault
entry isolation and rotation, each tool's invocation, second-install
switching/withdrawal and redacted logs before submission. Before any
household enrollment, satisfy the existing
[remote privacy and liability gate](../REMOTE-PILOT-PRIVACY.md), build and
independently validate the production relay/owner/device lifecycle, consent,
retention/deletion, incident response and separate live installation approval.
Rollback disables grant and device connector, removes Muse vault bindings
and withdraws the candidate while leaving local settings, identity and
history intact. Public release and live installation each need their
own approval under [AGENTS.md](../../AGENTS.md).
