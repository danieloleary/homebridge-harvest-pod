# Five Harvest jobs for Muse

I merged four working branches into `finish5-19` from main `4e59467` and verified the fifth job against the code already there. The tested code is `9f2aa67`. Everything ran on synthetic data. Muse owns shipping. The plugin stays at 1.6.5.

## What works

- **Impossible numbers.** The remote had no `impossible-18` branch. Existing tests cover charge, reserve, temperature, flow, power and time. I added a check that sends both Native and logger-db readings through Matter and Home Assistant together. If every reading is impossible, both report unavailable. A valid heat call survives when the other readings are bad. Real zeroes stay zero.
- **Muse connector** (`muse-connector-18`, `d4fa99c`). The helper ran all 21 read-only tools for two simulated homes. The demo showed separate charges, stale data, recovery and revocation. The connector files are in [the source tree](docs/muse-connector/README.md). The demo uses a placeholder host. Enrollment stays closed.
- **Matter** (`matter2-18`, `4ccd528`). The sandbox checks six read-only instruments, stable identities, stale readings and separate access for each installation. Only the two temperature instruments have Homebridge Matter device definitions. No controller was paired. Commissioning and multi-admin use remain unverified.
- **Home Assistant** (`ha-native2-18`, `862dce3`). Home Assistant Core 2024.12.5 ran 14 entities across two simulated homes in disposable storage. Access checks, expiry, recovery, reload, restart, unload and log checks passed. This uses a local test server. A production connection and the Home Assistant screen still need proof.
- **Second house** (`second-house-18`, `e23d2f2`). Tests kept readings, history and permissions separate. Revoking one home's access left the other working. No real second home was enrolled.

## What I retired

All four available branches included executable work. I dropped the older Home Assistant file reader proposed in the Matter branch in favor of the scoped version 2 reader. The earlier reports record individual experiments. This report supersedes them for the combined result. Plans for live use remain open until demonstrated. I left remote branches intact.

## Checks and handoff

On Linux with Node 24.22.3, `npm run test:coverage` passed all 286 tests with none skipped, including all 25 catalog questions. Coverage reached 99.34% of lines and 97.58% of branches. The separate canary and privacy run passed 12 tests. Consistency reported zero diagnostics and the documentation links passed.

The 74-file local package installed and read fixture history in a disposable directory. The connector, Matter sandbox, native Home Assistant and second-household lab stay outside the plugin. Gitleaks 8.30.1 found no leaks in the candidate changes, synthetic logs or package.

These results are local. The existing GitHub verification workflow fails YAML parsing at line 43 of `.github/workflows/verify.yml`. It needs separate repair before relying on hosted checks. I left Actions unchanged.

No publication, live configuration, service, bridge identity or pairing changes were made. To set this candidate aside, keep using main. There is no installed change to undo.
