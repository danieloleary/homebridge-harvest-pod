---
title: "Plugin experience audit · December 18, 2026 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Plugin experience audit · December 18, 2026”."
---

# Plugin experience audit · December 18, 2026

The audit follows a new Homebridge owner who wants to see how much hot
water is left. The experience is close to the target. The upstream storefront
and real iPhone proof remain open. The candidate is staged for Muse review.
It retains the v1.5.6 version and read-only contract.

Base `origin/main` and `v1.5.6` both resolved to
`1b4a6631250de8d52218b9d93927e4a4d324e9af`. Audit branch `plugin-ux-16`.
Linux x64, Node 24.22.3, npm 11.19.1, Homebridge 2.5.1, Homebridge UI 5.30.2,
Chromium 156.0.8078.79. Every running Pod, database, bridge and controller
was disposable and synthetic. No household device was contacted.

## The top-ten bar

I used npm's popularity-weighted `keywords:homebridge-plugin` search (ten
results on December 18) as a storefront comparison, then graded each owner
step on a ten-point scale for a premium plugin. Ten means the owner can
complete the step without guesswork, with clear feedback and recovery, and
with repeatable evidence. Eight is a strong, usable experience with a
material gap. Six is usable with a significant limitation. A score is an
experience grade, not an npm or Homebridge ranking.

The search returned Xbox TV, Enphase Envoy, Camera FFmpeg, Homebridge UI,
LG webOS TV, SynTex, MELCloud Control, OpenWebif TV, Samsung Local and Denon
TV. Nine of these ten had the official Verified indicator in Homebridge's
plugin registry, including Camera FFmpeg's migration record. Samsung Local
also had a registered custom icon. This establishes a demanding trust and
recognition bar. The comparison covers their catalog listings. Their device setup flows await a separate evaluation. Harvest was returned first in an exact-name
npm search (476 reported weekly downloads, npm latest 1.5.6).

[Registry record](https://registry.npmjs.org/homebridge-harvest-pod/latest) ·
[Popularity search](https://registry.npmjs.org/-/v1/search?text=keywords%3Ahomebridge-plugin&size=10&popularity=1&quality=0&maintenance=0) ·
[Homebridge plugin registry](https://raw.githubusercontent.com/homebridge/plugins/latest/assets/plugins-v2.min.json) ·
[Verified Plugins requirements](https://github.com/homebridge/plugins/wiki/Verified-Plugins)

## Owner journey scorecard

| Step | v1.5.6 → candidate | Observed experience, fix and remaining gap |
| --- | --- | --- |
| Catalog listing | 7 → 8 | Exact npm name in the empty Homebridge Plugins screen returned the release with HAP support, version and install action (HTTP 200). npm supplies repository, issue tracker and supported engines. The description and search keywords now lead with hot water, tank charge and Apple Home. The candidate metadata is staged. The registry serves the published 1.5.6. Official Verified designation and any curated display name need Homebridge. |
| Logo and icon | 6 → 6 | Homebridge's actual installed card uses the generic purple icon. Inside the custom editor and Harv PWA, the vessel and wheat mark render at useful sizes. Registry card icon comes from Homebridge's `plugins-v2` icon map, not the packaged PNG. The registry has no Harvest entry. Submit the existing vessel mark upstream when approved. |
| Install | 9 → 9 | Published npm package installed into an isolated prefix with zero requested lifecycle scripts. The actual Homebridge Plugins page recognized 1.5.6. The installed candidate real editor previewed the loopback fake and saved the changed platform name and Pod address to disk. Homebridge’s own version picker installed the published release into a second, empty strict prefix, and Homebridge recognized it on reload. The ordinary Linux UI attempted sudo and failed on this cloud host. The supported non-sudo package mode succeeded with a user-owned prefix. Local candidate archive also installed and registered its platform and packed worker. |
| Config UI and defaults | 7 → 9 | Both Native and Segmented network modes are present, all 14 schema fields now have an editor, defaults and source-path guidance are explicit. Name was missing in custom UI and saved proof ignored it. Test Connection offers a jump back to its vessel. Local access is optional. Both addresses and the scoped-key instructions are visible. See field ledger below. |
| First-run proof | 8 → 9 | Five ordered checkpoints distinguish preview, settings saved, running child, first fresh observation and pairing. Default local access off means the running and first-reading rows cannot verify in this panel until explicitly enabled. HomeKit still works. The real editor verified that the saved child was running and had received its first fresh timestamp after launch. The software child test independently verifies running and first fresh timestamps. No claim that positive preview means installed telemetry. |
| Pairing panel | 8 → 9 | A direct Pairing jump now reaches the panel from setup progress. QR is primary, with a numeric fallback. Setup, pending, ready and paired paths are covered. Homebridge UI enabled the actual disposable child. The ready panel showed its generated QR (masked in evidence). The upstream child-bridge toggle has an empty accessible label in UI 5.30.2. Real HAP pairing, restart and candidate reinstall preserve IDs. Apple Home camera/room/favorite behavior awaits Dan's phone. |
| Dashboard and glance | 8 → 9 | Vessel, amount, refill and alternatives are readable. Five secondary instruments and source age are available. Harv uses the canonical model sheet with no fish imagery. The compact mobile masthead keeps both actions on one line at 320 px. The real disposable child dashboard was authenticated and showed the fresh synthetic reading at 390 px. PWA installability passed in Chromium, and offline stale/expired behavior withheld estimates. Safari home-screen and physical phone rendering await Dan. |
| Errors and recovery | 9 → 9 | Missing/invalid source, cooldown, network error, broken database, timestamps, stale, expired, zero and unavailable values are distinguished. Errors are actionable and logs redacted. No background UI Pod polling. Native and logger preview, bridge failure and recovery tested. |
| Upgrade/rollback | 8 → 9 | README now tells owners to back up config, cache and persistence together, keep pairing, check source age and restore the matching backup on rollback. Actual released 1.5.6 package paired with a software controller, then candidate staged in a second plugin directory using the same storage and controller. Six UUID/service identities and user names survive, stale reads fault, fresh reads recover, and logger source rollback passed. |
| Uninstall | 6 → 9 | Explicit owner removal, backup and data retention guidance added. npm uninstalled the released plugin from its isolated prefix, preserving Homebridge storage. The candidate was subsequently installed. The real Homebridge UI also confirmed uninstall in the second unpaired strict prefix, removed the package and displayed the empty Plugins page, with its config byte-for-byte unchanged. Permanent Apple Home bridge removal and optionally retained local history/key store are owner-directed. Phone removal awaits Dan. |

**Overall 86/100 candidate (76/100 published baseline).** Strong enough for deliberate review, not a
perfect score. The plugin has no official verified badge or curated logo until upstream grants them. Hardware, phone and production
release evidence are independent of these synthetic checks.

## Config field ledger

The custom editor stages edits through `updatePluginConfig`. Homebridge Save writes configuration. Connection/source and key data were synthetic. No key or pairing material is visible in evidence. Blank optional fields
use the runtime defaults below. Existing `_bridge` is passed through intact.

| Field | Default / validation | Exercised |
| --- | --- | --- |
| `name` | Harvest Pod (platform label) | Default, edit, staged value, disk comparison, paired accessory names retained |
| `transport` | Native Pod | Native and Segmented network toggles, legacy database inferred as logger |
| `host` | blank | local Pod address entry, native preview, bad address action |
| `dbPath` | blank | absolute logger fixture, stale, missing and invalid-path messages |
| `pollIntervalSeconds` | 300, integer 300–3600 | legacy 60 clamps to 300, 899/900/901/3600 warning and 660 preview lag/retry calculations |
| `listenerEnabled` | false | toggle on, cleartext warning, bridge verification off and on |
| `listenerAddress` | 127.0.0.1 | edited, staged, generated dashboard and glance addresses, server admits private IPv4/loopback only |
| `listenerPort` | 8932, range 1024–65535 | staged custom port and generated URL |
| `agentToken` | blank, 32–256 permitted characters | generated, masked, show/hide, rotation in paired child test, invalid key rejects listener |
| `pairedDataPath` | blank | optional path staged, analysis fixture contract tests |
| `plannedGallons` | blank, at least 1 | 30 gal staged and preview plan |
| `galPerShower` | 10, positive | zero rejected, 12 gal preview and answer |
| `galPerBath` | 30, positive | zero rejected, 24 gal preview and answer |
| `reserveGallons` | Pod reserve or 60, nonnegative | zero accepted and reflected in estimates |

Household-key generation, one-time display, hide and revoke also passed.
The local editor allows preconfiguration of optional local access while
Apple Home is in use. The editor now flags an enabled listener with a missing owner key or non-private address before staging, and surfaces validation feedback even when advanced details are collapsed. Runtime rejects malformed enabled listeners with a setup warning. No HTTP listener default changed.

## Screenshot evidence

All images are fixture-only. The actual Homebridge screenshots come from
an isolated, loopback-only Homebridge UI. Other images come from the
project's Chromium tests, which wrap the custom settings in a simulated UI
host (real IPC for previews and simulated saved/paired state for the five-step
layout). Dashboard and PWA read from the actual local HTTP service.
No screenshot contains a usable QR, credentials or an installation's
private identifiers.

| Evidence | Path |
| --- | --- |
| Empty Homebridge Plugins page and actual exact-name search | [empty](../../../docs/images/plugin-ux-16/homebridge-empty-catalog.png) · [result](../../../docs/images/plugin-ux-16/homebridge-catalog.png) |
| Homebridge release/version picker and installed result | [picker](../../../docs/images/plugin-ux-16/homebridge-install-dialog.png) · [installed](../../../docs/images/plugin-ux-16/homebridge-install-complete.png) |
| Homebridge uninstall confirmation and empty result | [confirm](../../../docs/images/plugin-ux-16/homebridge-uninstall-dialog.png) · [removed](../../../docs/images/plugin-ux-16/homebridge-uninstalled.png) |
| Actual installed v1.5.6 card, generic icon and verification shield | [homebridge-installed.png](../../../docs/images/plugin-ux-16/homebridge-installed.png) |
| Published custom UI on phone-size viewport | [homebridge-base-settings-390.png](../../../docs/images/plugin-ux-16/homebridge-base-settings-390.png) |
| Candidate inside real Homebridge, Native synthetic preview and saved settings | [initial](../../../docs/images/plugin-ux-16/homebridge-candidate-settings-390.png) · [preview](../../../docs/images/plugin-ux-16/homebridge-candidate-preview-390.png) |
| Candidate name and connection defaults | [connection-defaults.png](../../../docs/images/plugin-ux-16/connection-defaults.png) |
| Local-access field defaults, before key generation | [local-access-defaults.png](../../../docs/images/plugin-ux-16/local-access-defaults.png) |
| Native preview | [native-preview.png](../../../docs/images/plugin-ux-16/native-preview.png) |
| Pending pairing panel | [pairing-pending.png](../../../docs/images/plugin-ux-16/pairing-pending.png) |
| Real disposable child, saved/running/fresh proof and QR ready | [setup](../../../docs/images/plugin-ux-16/homebridge-child-first-run.png) · [QR masked](../../../docs/images/plugin-ux-16/homebridge-qr-ready-masked.png) |
| Actual installed child dashboard | [homebridge-child-dashboard-390.png](../../../docs/images/plugin-ux-16/homebridge-child-dashboard-390.png) |
| Complete first-run progress, synthetic editor | [390 px](../../../docs/images/plugin-ux-16/first-run-settings-390.png) · [1024 px](../../../docs/images/plugin-ux-16/first-run-settings-1024.png) |
| Shared local dashboard | [390 px](../../../docs/images/plugin-ux-16/first-run-dashboard-390.png) · [1024 px](../../../docs/images/plugin-ux-16/first-run-dashboard-1024.png) |
| Stale logger preview and actionable missing database | [stale](../../../docs/images/plugin-ux-16/stale-logger-preview.png) · [error](../../../docs/images/plugin-ux-16/logger-error.png) |
| Canonical Harv glance, foreground and disconnected | [fresh](../../../docs/images/plugin-ux-16/pwa-15-fresh.png) · [offline](../../../docs/images/plugin-ux-16/pwa-15-offline.png) |

## Release acceptance and handoff

- **Dan's phone** — scan the real child's QR from Apple Home. Verify the six
  accessory tiles, availability, rooms, favorites and the actual iOS Home
  screen Harv install. Test a fresh reading, loss of source, recovery, and
  a Shortcut read with a scoped key. Keep identity and pairing intact. Real
  device tests require a separately authorized target and private evidence.
- **Upstream Homebridge** — request icon/display name/verification against the
  registry. The existing 100 px vessel PNG ships at
  [custom UI logo](../../../packages/homebridge/homebridge-ui/public/homebridge-harvest-pod.png),
  while the PWA provides 192 and 512 px variants. Use the existing mark.
  Submit through the Homebridge process after Muse and owner approval.
- **Muse** — review copy, evidence, privacy, and exact candidate diff before
  any merge or release. The npm version remains 1.5.6 in this branch. Git push
  is authorized for this branch only. Public release, live installation and
  upstream submission await separate approval.

## Verified local gates

- `npm run test:coverage` passed 201/201, 98.14% lines and 96.22% branches (97% and 94% floors).
- `npm run check:consistency` (20 read-only tools, zero diagnostics).
- Chromium browser suite passed 3/3. Screenshot capture ran sequentially to avoid
  overloading the browser. PWA clock paused to make the five-minute cadence
  assertion independent of screenshot duration. 320 px masthead assertion
  checks one 44 px-high row. The 390 and 1024 px views have no horizontal overflow.
- `HARVEST_UPGRADE_SOURCE=... node --test test/child-bridge.test.mjs`, 4/4
  using the published npm package first, followed by the candidate.
- `npm run pack:local`, reviewed inventory. Installed archive worker test passed 1/1.
- `npm run check:docs` passed local links and anchors.
- Checksum-verified Gitleaks 8.30.1 scanned extracted archive contents and the synthetic structured sample log with no leaks. Screenshot OCR found no pairing-code, MAC-address, QR-payload or access-key canaries. The QR image was masked deliberately.

No official top-ten ranking, WebKit run, Apple Home client or hardware result is inferred from this evidence.
