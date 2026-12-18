---
title: "Support readiness report | Harv archive"
description: "Archived Harvest Pod engineering report covering “Support readiness report”."
---

# Support readiness report

Staged on `support-ready-12` from `main`. The changes cover issue intake,
a first reply for maintainers to adapt, and private security reporting.

## Issue templates

- **Bug report** asks for reproduction steps, the affected surface, plugin,
  Homebridge, and Node.js versions, transport, optional Pod firmware, and a
  short redacted Homebridge log excerpt.
- **Feature request** asks what the owner wants to do, where they want to do
  it, and what outcome would help. It requests a synthetic example.
- **Issue chooser** directs setup questions to the plugin's onboarding guide
  and Pod questions to the Harvest Thermal FAQ.

## Draft first reply

> Thanks for the report. Could you share your plugin, Homebridge, and Node.js
> versions, which transport you use (Native Pod or Segmented network), and
> the Pod firmware version if you know it? Which surface shows the problem?
> What did you expect, and what happened? Can you reproduce it, and did it
> start after an update, restart, or network change? If another surface still
> shows a current reading, let us know which one.
>
> Please share a few redacted Homebridge log lines from startup through the
> first failure, plus recovery if it happened. Relative times are enough.
> Keep the event name, source, status, error code, and sanitized message.
> Never paste your owner access key or Pod label password. Also remove
> tokens, pairing details, addresses, device identifiers, local paths, and
> household readings.

### Which log lines matter

- **`setup_required`.** Ask for the code and sanitized message. Confirm that
  Native Pod has a local Pod address or that Segmented network has an absolute
  SQLite path, without asking for either value. For
  `local_server_setup_required`, confirm a valid listener address, port, and
  owner access key are configured.
- **Stale.** Ask for `stale_fault`, the displayed observation age, and the
  next `poll_success` or `recovery` if present. Readings older than 15 minutes
  fault in HomeKit. A successful poll can still carry an old observation. On
  Segmented network, ask whether the logger is still recording fresh rows.
- **Backoff.** Ask for consecutive `poll_failure` lines, the time between
  them, and the next success if present. Polling defaults to five minutes,
  doubles the delay after each failed read up to one hour, and returns to the
  configured interval after a successful read.

### Known answers to use when relevant

- **Thermal Battery shows “Not Supported”.** Some Apple Home clients render
  the standalone Battery tile this way. On plugin 1.1.3 or later, open the
  **Tank Temp** accessory's details to check for charge. If the charge is also
  unavailable there or the dashboard reading is stale, share the Apple Home
  client version and the redacted stale or poll events.
- **The forecast needs more evenings.** `will_it_last` uses logger history
  and needs three qualifying evenings out of the last seven completed Pacific
  evenings, 4 p.m. to midnight. Each needs at least 85% observed flow coverage
  and no gap over 45 minutes. Known zero flow counts. Short gaps can qualify
  and the answer discloses when it relies on partial evenings. Ask for the
  `reason` and `complete_evenings` values, without requesting raw rows.
- **The Pod drops off a mesh network.** Ask whether the drop coincides with
  mesh node changes and whether the Homebridge host can still reach the Pod
  during a Native Pod failure. On Segmented network, ask whether the logger
  itself can reach the Pod and whether new rows stop arriving. Keep normal
  polling and let backoff run. If the Pod itself keeps dropping off Wi-Fi,
  refer the owner to Harvest Thermal support for help with the connection.

### Private escalation

If anything looks like a credential, stop public triage of that material.
Avoid quoting it. Ask the reporter to remove the public copy and rotate or
revoke the exposed credential where applicable. Use a private maintainer
channel for follow-up under the policy in [SECURITY.md](../../../SECURITY.md). Ask for
the type of credential and a sanitized description. Never request the value,
even privately.

## Security policy summary

The security policy directs vulnerability reports to GitHub's private form
or the published npm maintainer contact. It documents the owner-local child
bridge, bearer-key protection for local telemetry, and read-only Native Pod
and Segmented network transports. [SECURITY.md](../../../SECURITY.md)

## Cloud verification

Cloud Linux, Node.js 24.22.3, Homebridge 2.5.1.

| Gate | Result |
| --- | --- |
| Full fixture suite and coverage | 48 of 48 passed. Line coverage was 93.49% against an 86% floor. Branch coverage was 89.89% against an 83% floor. |
| Logger canary | 9 of 9 passed against a disposable synthetic SQLite snapshot. |
| Banned-string grep | Clean in the staged tree and sampled fixture log. |
| Issue intake files | Issue chooser YAML and both templates' front matter parsed successfully. |

The GitHub private report link redirected to sign-in during the anonymous
check. The npm maintainer contact was present in the published metadata. The
Cloud network blocked access to the linked Harvest Thermal FAQ, which is
also referenced in the repository's API census.
