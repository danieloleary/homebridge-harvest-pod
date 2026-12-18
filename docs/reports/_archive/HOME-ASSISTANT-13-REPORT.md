---
title: "Home Assistant setup evidence | Harv archive"
description: "Archived Harvest Pod engineering report covering “Home Assistant setup evidence”."
---

# Home Assistant setup evidence

2026-12-17 15:36 UTC · branch `home-assistant-13` · fetched `origin/main`
at `c502a4ef87c5389dfdead8ac5a4ef8c7911f9e29`.

[Owner guide](../../../docs/HOME-ASSISTANT.md) and README changes only affect
documentation and how it ships. The pack script includes the guide.
The packaging fixture checks its presence and local links. No runtime,
Matter, control, identity, pairing or live installation changes. Reverting
this branch's commit removes the documentation and packaging changes.

## Verified locally

- Linux, Node 24.22.3, locked dependencies via `npm ci --ignore-scripts`.
  The untouched base passed 100 of 102 tests. The README lacked numbered
  favorites and linked to an unstaged CONTRIBUTING.md. Restored numbering
  and linked that file on GitHub. Kept both test requirements.
- `npm run test:coverage` passed 102/102 on the candidate. Coverage was
  97.36% lines, 95.02% branches and 95.07% functions. The disposable HAP
  controller in `test/child-bridge.test.mjs` exercises pairing, secondary
  charge, switch restoration, identity persistence, stale faults and recovery.
- `npm run pack:local` produced an archive containing
  `package/docs/HOME-ASSISTANT.md`. PyYAML parsed the single and expanded
  Glance examples with matching column counts and charge first.
- Gitleaks 8.30.1 found no leaks in the fetched history, candidate diff,
  fixture log or extracted package text. No household samples were used.

## Source checks

- `packages/core/presentation.mjs` names the six services.
  `packages/core/model.mjs` defines thresholds, units and observation age.
  `packages/homebridge/accessories.mjs` binds the characteristics, mirrors
  Battery, restores writes and faults unavailable measurements. No HAP
  characteristic here provides equivalent gallons or baths. The optional
  card entries require independent sensors.
- `packages/homebridge/index.mjs` enforces the 300-second Native floor.
  `packages/homebridge/homebridge-ui/public/dashboard.js` shows the
  unpaired child QR and fallback code.
- Checked [discovery and pairing](https://www.home-assistant.io/integrations/homekit_controller/)
  and [Glance fields](https://www.home-assistant.io/dashboards/glance/).
  HA Core 2026.1.0 is a source reference only. Its
  [sensors](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/sensor.py)
  map battery and temperatures. Its
  [binary sensors](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/binary_sensor.py)
  map open contacts and skip low-battery binary entities when level exists.
  Its [switches](https://github.com/home-assistant/core/blob/2026.1.0/homeassistant/components/homekit_controller/switch.py)
  map both Valve and Switch without explicit device classes.

## Open questions for a live client

HA remains **untested**. Follow the guide on a disposable setup and record
the HA version and UTC time, omitting identifiers and pairing material.

1. Does discovery finish with the child code, and which Battery diagnostics
   appear? Do the six mappings, units and classes match States?
2. Does Water Flow expose `in_use`? When do the two switches return to the
   measured state after a tap?
3. Does the card render in the intended order? Which readings linger or
   become unavailable after expiry, and when do they recover?
