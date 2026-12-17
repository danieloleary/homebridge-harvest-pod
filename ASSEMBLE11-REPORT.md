# Harvest Pod 1.1.0 assembly

**Ready for ship review.** The pushed candidate commit on v1.1-ship is
`2c4111e6eb001c9b8cf67509edd921cd124d9786`. The following commit adds
only this report. Resolve the report commit with `git log -1 --format=%H -- ASSEMBLE11-REPORT.md`.
All evidence is local to Linux and Node 24.22.3 with synthetic data.
Hosted CI and live clients remain unverified. This assembly did not push main, tag or publish.

## Integration

Started at origin/main (5592719), the shipped 1.0.2 with address-only native reads.

1. Merged origin/v1.1-candidate (87f22f8) in 4ee9b08. In test/brain.test.mjs, kept the family capacity sentence fixture and omitted the obsolete simulated credential import. Native tests use the Pod address alone.
2. Merged origin/refill-time-11 (ec02e28) in dbfa679 without conflicts. The refill estimator shares the charging check with the tank summary.
3. Merged origin/harv-voice-11 (5edc817) in 2dbdc56. In the design document, retained both the family refill question and the Harv voice guidance. In packages/core/model.mjs, retained tankCharging so both answers require the same evidence, and used Harv’s spoken charging line.

Git combined test/mcp.test.mjs and the catalog cleanly. Verified address-only native setup, new tool assertions, utterances and read-only hints. The initial three merges left the changelog unchanged. Added one 1.1.0 section above 1.0.2 and aligned the manifest and lockfile. Extended Harv to refill answers and updated the MCP and desktop sentence fixtures. Reworded two retired identifiers in the historical Pierre report.

During assembly, origin/v1.1-ship appeared at 56b2779 and remote main also advanced to that commit. The first push was rejected. Merged the parallel ship branch in 2c4111e to preserve both histories. The only conflict was CHANGELOG.md. Combined the family bath example, household charging rate, reserve forecast and MCP and app voice notes into the single 1.1.0 section. Only those notes changed relative to the first local assembly. Repeated the coverage suite, canary, package build and scans after reconciliation.

## Read-only MCP catalog · 15 tools

1. `tank_state`
2. `hot_water_now`
3. `heat_pump_state`
4. `house_calls`
5. `last_night_recovery`
6. `energy_report`
7. `cost_truth`
8. `flow_events`
9. `schedule_read`
10. `system_health`
11. `showers_available`
12. `shower_in_progress`
13. `hot_water_running`
14. `will_it_last`
15. `time_to_full`

## Family acceptance replay

At 6 p.m. Pacific on January 4, 2026, the synthetic logger reports 50% charge,
110 equivalent gallons, a 60-gallon default reserve and a 3 gpm draw for
10 minutes. Flow times below use UTC. The three previous evenings had
35, 30 and 40 gallons of remaining use. For this replay, supplement
familyRows with a 1,200 W charging run at 5:00, 5:05 and 5:10 p.m. Pacific
at 106, 108 and 110 equivalent gallons (percent equals gallons divided by 2.2).
The tank is no longer charging. The refill duration excludes the wait for power.
Showers and baths use the same capacity answer and share the same water.

### How many showers or shared baths can we take?

`showers_available`

> I'd budget for an estimated 5 showers or 1 shared bath. After one shared bath, I'd have room for an estimated 2 showers. I've got about 50 gallons above the 60-gallon estimated default reserve. I use estimates of 10 gallons per shower and 30 gallons per shared bath.

### Is that a bath filling?

`shower_in_progress`

> That's likely a bath fill. I first saw flow at 1:50 AM UTC. That's about 10 minutes and 30 gallons through my latest reading. The logger gives me a flow reading about every 5 minutes.

### Will it last until the next cheap charge?

`will_it_last`

> Yes, I estimate we'll have our reserve tucked away when the assumed EV2-A cheap window opens at midnight Pacific. I've got 110 gallons in the tank and a 60-gallon estimated default reserve. From 3 sampled evenings, I'd expect up to 40 gallons of hot water use, assuming similar use and no space heating or standby losses.

### How long will a refill take?

`time_to_full`

> The assumed EV2-A cheap window starts at midnight Pacific. Once I start charging at an estimated 24 equivalent gallons per hour, I should be full in about 275 minutes.

## Verification

- Full fixture suite and coverage run each passed 39/39 with zero skips. This includes catalog drift, SDK and HTTP sentence parity, disposable child bridge pairing, restart, reinstall, stale faults and recovery.
- Coverage reached 88.91% lines and 87.64% branches against floors of 86% and 83%. Function coverage reached 85.63%.
- Canary passed 9/9 on the synthetic SQLite replay above, using its one-minute observation offset.
- Standalone UI fixture passed 1/1 at desktop and mobile widths using a temporary Chromium adapter. WebKit was unavailable because the browser download returned HTTP 403.
- Gitleaks 8.30.1 found zero leaks across Git history, the sample log and the unpacked 1.1.0 npm archive.
- Privacy checks found zero private values or files in tracked content, sample logs and package. Checked private IPv4 and hardware addresses, pairing and credential literals, personal paths, street addresses, sensitive files and PNG metadata. Excluded the exact cookie dependency version in the lockfile. The tracked tree has zero matches for the retired wording and identifiers.
