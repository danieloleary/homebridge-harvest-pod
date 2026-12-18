---
title: "PWA-15 · Harv on the home screen | Harv archive"
description: "Archived Harvest Pod engineering report covering “PWA-15 · Harv on the home screen”."
---

# PWA-15 · Harv on the home screen

Candidate from `main` v1.4.2 (`034a6a0`) on `pwa-15`. Verified on
December 18, 2026 UTC in Linux x64 with Node.js 24.22.3 and Chromium
156.0.8078.79. All observations and captures are synthetic.

## The glance

| Connected · synthetic fixture | Offline · the same synthetic fixture |
| --- | --- |
| ![Harv at 68 percent, about 32 minutes to full, with two shared baths or seven showers estimated above reserve](../../../docs/images/pwa-15-fresh.png) | ![The same charge frosted and marked offline stale at 18 minutes old, with current estimates withheld](../../../docs/images/pwa-15-offline.png) |

Open the brain's `/pwa/` route. Its manifest, standalone display, vessel
icons and scoped service worker support home-screen installation in a secure
browser context. Harv uses the existing canonical model sheet for the four
illustrative water levels. The percentage and refill arc convey exact
reported charge. The illustrated bath and shower counts are alternatives
above reserve. The refill estimate uses the brain's measured charging rate
and distinguishes charging now from time needed once charging starts.

The [design language](../../../docs/HARVEST-POD-DESIGN.md#home-screen-glance-pwa)
defines the surface. The stylesheet derives its tokens from the shared
design tokens. Installation instructions are in
[Connect your agent](../../../docs/CONNECT-YOUR-AGENT.md#harv-on-your-home-screen).

## Scope and freshness

- `GET /pwa/glance.json` accepts the existing 1.3 household keys, with
  immediate revocation on the next connected read and the existing per-key
  rate limit shared with `/tank.json`. The projection contains the tank
  charge, equivalent gallons, estimated counts and refill time, source
  status and observation age. The owner key cannot sign in to this surface.
- All reads use the shared brain snapshot. While visible the app checks it
  every 300 seconds. The Native polling floor and existing transport
  credential-free reads remain in effect. The fixture never logs in to the installer.
- The service worker caches public shell assets only. The device stores its
  scoped key and one limited tank observation locally, with sign-out
  removal and revocation clearing on the next rejected read. A disconnected
  device marks the reading stale immediately and withholds current
  estimates. Source observation time and age remain visible in UTC. At
  60 minutes the saved charge expires. A duplicate read never renews age.
- The existing HTTP listener retains its numeric Host and Origin checks.
  Installation with offline caching on a phone requires a browser-trusted
  HTTPS local origin. The documented private reverse-proxy setup can serve
  the same brain routes. Loopback provides the secure context for the
  verified browser fixture. Plain numeric LAN HTTP can show the connected
  glance. No live configuration, certificates or proxy deployments were
  made.

## Verified gates

| Gate | Evidence |
| --- | --- |
| `npm run test:coverage` | 180 passed. 98.09% line and 96.76% branch coverage, above 97% and 94% floors. |
| HTTP fixture | Public manifest, icon, stylesheet, canonical art and worker routes. Household-only projection, zero vs unavailable values, stale/expired age, shared limits, scope denial, immediate revocation and audit cleanliness. No refresh from the PWA endpoint. |
| Chromium `npm run test:ui` | Three passed, including existing dashboard/settings and first-run flows. PWA persistent profile manifest and installability checks reported zero errors, service worker controlled the page, and offline reload, 300-second cadence, 18-minute stale display, 60-minute expiry, revocation and sign-out passed. |
| Disposable Homebridge child bridge | Coverage run paired over HAP, preserved accessory IDs across restart and reinstall, faulted stale and recovered. |
| `npm run test:canary` | Ten synthetic SQLite checks passed. |
| `node --test test/privacy.mjs` | Two passed, including the new glance read. Existing Native trace observed only five credential-free GETs. |
| `npm run check:docs` | 117 internal links checked. |
| `npm run pack:local` and disposable consumer install | Installed package exercised worker telemetry, served PWA shell, original Harv art, manifest and service worker, and returned a scoped tank reading. |
| Privacy | Gitleaks 8.30.1 scanned Git history, staged candidate, fixture sample log and packed archive with zero findings. The captures visibly say Synthetic fixture. |

## Verification boundaries

Pinned WebKit could not download in this Cloud environment because the
Playwright CDN returned HTTP 403 (domain forbidden). Chromium installability
and standalone manifest behavior are verified, with actual iPhone
home-screen installation and trusted LAN HTTPS setup awaiting separately
approved client evidence. No household installation or real tank was used.
The candidate is staged for Muse review. Rollback is a return to v1.4.2
using the same child bridge configuration and persistence.

The authorized action for this lane is the feature-branch push. A live
installation and public release require their own gates.
