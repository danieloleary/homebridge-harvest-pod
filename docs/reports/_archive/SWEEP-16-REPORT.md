---
title: "Sweep 16 · December 18, 2026 | Harv archive"
description: "Archived Harvest Pod engineering report covering “Sweep 16 · December 18, 2026”."
---

# Sweep 16 · December 18, 2026

Staged on `sweep-16` from fetched `main` at `1b4a663` (1.5.6).
Fixture reads only. No release, live install, household access or Discussion posts.

## Owner and agent changes

- Linked O'Leary Good on the README and Pages. Checked the dashboard capture,
  demo links, video caption, slider, paired illustrations and agent indexes
  for synthetic labels. Added an independence and demo safety disclaimer to
  the README, Pages home and demo, and both agent indexes. The consistency
  gate checks those surfaces. External demo contents remain unverified.
- Corrected the conflicting schedule grade in the 25-question guide.
  `schedule_read` now returns `partial` with a rate selector and
  `unavailable` without one. Intervals and schedule reserve stay null.
  Firmware alone cannot establish a schedule. **Compatibility risk:** clients
  restricting availability to two values must accept partial and refresh
  their tool schemas before rollout. Budget reserve has separate evidence.
- Added equivalent liters and Celsius to shared tank answers, and Celsius
  and liters per minute to MCP hot water readings. US fields remain.
  The WebUI remembers a combined °F/US gallons or °C/liters preference
  per browser when possible. Switching only reformats instruments.
  Safety guidance, planning inputs, Siri and the home-screen glance retain
  their existing units. No new styling or token values.
- No direct Alexa or Google Home implementation or verified route found.
  The README marks those limits. Home Assistant fixture results and Matter
  goals give no voice-client evidence. Checked CLAUDE.md against the catalog
  and acceptance guide. Added offline checks for both Claude JSON examples
  and a [per-client procedure](../../../docs/CONNECT-YOUR-AGENT.md#check-claude-desktop-and-claude-code-separately).
  None of the 25 questions is newly verified in a real client.
- Added a [Harv release template](../../../docs/HARV-RELEASE-NOTES.md) referencing
  the existing model sheet, a [manual firmware watch](../../../docs/FIRMWARE-CHANGE-WATCH.md)
  and two [clubhouse drafts](../../../community/README.md#seed-posts) alongside the
  existing six. No new character art or automated household monitoring.

## Local evidence

Linux x64, Node 24.22.3. Coverage passed 201 tests with 98.15% lines and
96.24% branches. All 10 canaries and 3 Chromium 156 UI tests passed,
including metric readings, zero flow, stale labeling and unchanged warnings.
The local archive installed in a disposable prefix and passed the packaged
worker test. Both privacy tests passed in the workspace and installed prefix.
Consistency and documentation checks passed. Checksum-verified Gitleaks
8.30.1 found no leaks in the sample log, archive or extracted package.

Playwright WebKit build 2405 download failed with HTTP 403 across mirrors.
WebKit and the hosted platform matrix remain unverified here. No publication
readback or live client testing was attempted.

## Dan taps

1. Review the schema change with Muse and choose a compatible release version.
   Require green hosted checks including WebKit before release. Review the
   exact candidate and scan receipts. Roll back by restoring the previous
   package and refreshing client schemas while preserving child bridge storage.
2. Run the Claude Desktop and Code checks separately with disposable data.
   Record sanitized app versions and outcomes before changing claims.
   Alexa and Google Home each need their own end-to-end evidence for any
   future support claim.
3. Authorize any private firmware comparison or live install separately.
   Keep pairing, restart, reinstall, stale and recovery evidence private.
4. Select and approve individual seed posts and destinations. Separately
   authorize merge, tag, npm, Pages, release notes or announcements.
