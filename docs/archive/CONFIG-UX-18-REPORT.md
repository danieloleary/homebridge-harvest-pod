---
title: "CONFIG-UX-18 — Homebridge settings and log audit | Harv archive"
description: "A review of Homebridge settings, dashboard status and logging with synthetic readings and screenshots at two screen widths."
---

# CONFIG-UX-18 — Homebridge settings and log audit

**Staged · December 19, 2026.** Candidate from main `cc1170c` on `config-ux-18`.
Dan's brief was to put status and the app first, make settings approachable,
and quiet Homebridge logs. All readings and screenshots in this lane are
synthetic. The canonical Harv vessel and shared design tokens carry this UI.

## Findings and fixes

| Before | Candidate |
| --- | --- |
| Tank followed by setup progress and instrument grids before connection settings | The first glance contains charge, estimated shared baths, refill time, measured heat pump state, source and observation age. Harv and its app action come immediately afterward. |
| All schema fields listed in one flat layout | Direct to Pod or Segmented network, with the relevant address/path and Test Connection visible. App setup, Advanced, household keys, setup progress, extra readings and Siri instructions start closed. |
| Long safety and status copy pushed primary actions below the fold | Short temperature warnings or the next action stay visible. The complete vessel sentence and both temperature safety thresholds are available in the disclosure. |
| Network bind options and hot-water estimates mixed into app setup | App enablement, owner key and app addresses are together. The Advanced section holds the reading interval, Homebridge network address, app port, history and hot-water assumptions. |
| Every successful poll and repeated fault appeared in regular logs | Normal Homebridge output consists of actionable warnings and errors. The built-in debug switch exposes startup, successful and failed polls, recovery and drift. |

The app action is based on the responding, **saved** local listener and opens
its owner dashboard without a key in the URL. A loopback listener is
available on the Homebridge computer. A browser on another computer sees
instructions to configure the Homebridge network address. A preview is a
single owner-triggered read, and the screen continues to use the cached
bridge reading between previews. With local app access disabled, Test
Connection provides a preview and the live bridge glance is unavailable.

The default remains Direct to Pod (`native`), a five-minute reading
interval, disabled optional local app access bound to loopback when enabled,
port 8932, 10 equivalent gallons per shower and 30 per shared bath. The
reserve follows the Pod setting or 60 gallons if unavailable. Existing
transport values, schema keys, validation bounds, child bridge identity and
accessory service definitions are retained. Saved legacy database paths
still select the logger when no transport is specified.

Stale data is aged from the source observation (>15 minutes), frosts the
vessel, labels the source and age and withholds current shared-bath and
refill estimates and labels heat pump status stale. An expired observation withdraws the charge.
Zero is preserved as a valid reading. The app can respond while its data is
stale, and both facts are visible independently.

The [design source](../HARVEST-POD-DESIGN.md) was updated before the
implementation. Its canonical [design tokens](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/design-tokens.json) required
no value changes. Setup instructions use the same labels as the editor.

## Logging

The plugin retains the structured event, level, safe error code and message.
Denials provide a next action, including HTTP 401/403, timeouts and logger
database failures. Identical warnings/errors are demoted to debug for an hour
while a persistent condition remains. A new fault or a cleared/recurrent poll
or metadata fault can warn again. The source-clock reset and drift record are
available in debug when the corresponding poll failure already warns.

| Synthetic situation | Normal log | Debug trace |
| --- | --- | --- |
| Startup, healthy polls | Quiet | `startup`, `poll_success` |
| Pod read refused | `poll_failure` with HTTP status and owner action | `api_drift`, repeated failed reads |
| Missing current reading | `reading_unavailable` | Poll status |
| Reading goes stale | `stale_fault` | Subsequent poll status |
| Fresh observation returns | Quiet | `recovery`, `poll_success` |
| Firmware changes or details fail | `api_drift`, `metadata_failure` | Metadata recovery |
| Internal callback fails | `poll_callback_failed` | Repeated condition |

Raw exceptions, request bodies, access keys and pairing material are absent
from the sample. Source timestamps are omitted from Homebridge log lines;
they remain in the authorized read-only telemetry model. The CI sample-log
scan already existed. Its archive pin was the macOS ARM checksum for every
platform. Correct platform-specific Gitleaks 8.30.1 SHA-256 pins were
verified against the vendor's release checksum list.

## Screenshot evidence — synthetic

| State | Phone (390 × 844) | Desktop (1024 × 900) |
| --- | --- | --- |
| Fresh, charging | [Phone](../images/config-ux-18/fresh-390.png) | [Desktop](../images/config-ux-18/fresh-1024.png) |
| Stale | [Phone](../images/config-ux-18/stale-390.png) | [Desktop](../images/config-ux-18/stale-1024.png) |
| Full page, collapsed settings | [Phone](../images/config-ux-18/collapsed-390.png) | [Desktop](../images/config-ux-18/collapsed-1024.png) |

The captures use the actual custom UI assets, a synthetic logger charging
sequence, and a Homebridge IPC fixture. They include a visible “Synthetic”
label. The screenshot harness verifies charge, baths, pump, app action and
Test Connection in the first viewport and no horizontal overflow.
It exercises both transports, previews and source-age expiry, saved
configuration and legacy fields, household key operations and unit switching.

Reproduce using locked dependencies and the installed Chromium executable.

```sh
npm ci --ignore-scripts
HARVEST_CONFIG_UX=1 HARVEST_CHROMIUM=/usr/bin/chromium npm run test:ui
```

## Verification

- Chromium 156 fixture UI suite — verified, six tests passed.
- Repository coverage gate — verified, 258 tests passed, 99.27% line and
  97.59% branch coverage (Node 24.22.3). The disposable child bridge paired,
  kept identity across restart/reinstall, faulted on stale data, recovered
  and rolled back a source change using fixture storage.
- Privacy scan — verified with Gitleaks 8.30.1 using its matching Linux
  archive checksum. Zero findings in the staged diff, synthetic log sample,
  local package archive and 129 checked-out commits. All six captures were
  visually reviewed for synthetic labeling and private fields.
- Documentation consistency and link checks — verified, zero diagnostics
  and 747 candidate links checked.
- Actual Homebridge editor iframe, WebKit and installed owner device —
  staged for review. Screenshots exercise the UI and IPC fixture, and the disposable
  child bridge suite covers pairing and identity persistence.

### Perfects handoff

Use the synthetic fixture and screenshot harness. Confirm the first screen
answers “how much is left?”, “how many shared baths?”, “is the heat pump
running?” and “how old is this reading?”. On phone and desktop, confirm Harv
and Test Connection are immediately reachable, expand Advanced only when
needed, switch transport, and test connection. Check the temperature summary
and expand the complete guidance. Verify stale to fresh and unavailable to
fresh transitions, including a valid zero. In Homebridge, inspect normal
logs during repeated fixture polls, then enable debug and confirm the
structured trace. For an installed review, follow the
[Homebridge verification checklist](../HOMEBRIDGE-VERIFICATION.md) using
a separately authorized disposable installation.

No Perfects human sign-off, owner installation, Apple Home or Siri client
result, or publication is claimed by this lane. The authorized branch push
is the staged review handoff. Release and live installation remain Muse
gates.
