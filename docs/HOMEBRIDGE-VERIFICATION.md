# Homebridge verification checklist

Record each named check as **staged**, **verified**, or **live**, with its
environment and evidence. The official Verified Plugins designation requires
Homebridge acceptance.

## Local candidate

- [x] Prove dynamic platform `HarvestPod` starts on a disposable child
  bridge with standard Homebridge flags and isolated storage.
- [x] Verify the custom settings tokens, underside guidance, password mask,
  and Test Connection in WebKit with the Homebridge UI service over
  disposable IPC. The child suite validates the generated QR payload.
- [x] Check Native Pod defaults and absent settings. The fake Pod exercises
  label login, sanitized wrong-password failure, and session renewal. An
  unconfigured plugin starts no polls.
- [ ] Verify a supported label-login response and session recovery on
  authorized hardware.
- [x] Verify legacy logger configuration and read-only database access. Check
  both transports against the same six-instrument mapping.
- [x] Pair a software HAP client to the disposable child bridge using the code
  decoded from its QR payload. Verify identity across restart and reinstall,
  stale faults after 15 minutes, and fresh readback after recovery. Apple Home
  camera pairing is a separate client check.
- [x] Check structured log content for startup, failed auth, stale fault,
  and recovery using fixtures. Verify synthetic credentials stay out of
  the sample.
- [ ] Confirm the sample log and package scans pass on hosted CI.
- [ ] Grade the MCP against all 25 catalog questions. Require evidence for
  every previously validated case and show where partial cases depend on
  an input or a live run.
- [x] Pack and install the candidate offline. Run the unit and integration
  suite on Node v22.23.4, v24.22.2, and v26.13.0 with a disposable
  Homebridge 2.5.1 child bridge and isolated storage. The release manifest
  uses these tested minimum versions within each major line.

## Client evidence

- [ ] Check the six accessories, Apple Home categories and favorites,
  Control Center eligibility, and the Siri phrasings on an approved client.
  Test the Shortcut against the same state model.
- [ ] Pair the child bridge into Home Assistant via HomeKit Controller.
  Read all six accessories and check their dashboard presentation.
- [ ] Evaluate the proposed Home Assistant Matter bridge path separately
  before claiming Matter interoperability.

## Muse gates

- [ ] Review the candidate, rollback, stable bridge identity, and the exact
  live check or change. Obtain separate owner approval before live work.
- [ ] Review scans of the exact tracked tree, history, sample logs, and
  packed tarball. Review tests and package metadata.
- [ ] Approve specific public operations separately. Check applicable
  Verified Plugins requirements and the listing for equivalent plugins
  before submission. Record status after Homebridge accepts the plugin.
  [Verified Plugins program](https://github.com/homebridge/plugins/wiki/Verified-Plugins)
