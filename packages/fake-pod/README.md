# Fake Pod

The Node.js server binds to loopback and serves synthetic, read-only
fixtures. Start it from the repository root.

```sh
npm run fake-pod -- --scenario heat-call
```

The default port is `8787`. Set `--port 0` to choose an unused port and read
it from the JSON startup line. Run `npm test` from the root to boot each
scenario on its own ephemeral port.

| Scenario | Snapshot |
| --- | --- |
| `normal` | Fresh, idle thermostat and heat pump, zero domestic and hydronic flow. |
| `stale` | Idle snapshot observed 16 minutes before startup, beyond the 15-minute freshness contract. |
| `heat-call` | Thermostat requests heat, heat pump and hydronic circulation run, and domestic flow is zero. |
| `shower-event` | Positive domestic flow with the thermostat, heat pump, and hydronic circulation idle. |

Every boot creates one synthetic observation from the Open snapshot. The
clock stays fixed for repeat reads of that observation. Restart the fake to
get a new observation, or use `stale` to test expiration immediately. The
sparse snapshot is available as a standalone fixture for missing-sensor tests.

| GET path | Response |
| --- | --- |
| `/` | Synthetic HTML landing page. |
| `/user/pod-status` | Synthetic HTML status page with charge and observation time. |
| `/user/data` | Synthetic HTML Data page. |
| `/api/installer-data` | Snapshot JSON and thermostat labels for the selected scenario. |
| `/api/properties` | Synthetic Open properties JSON. |
| `/get-system-profile` | Minimal synthetic JSON with a firmware version field. |
| `/get-software-status` | Synthetic software status JSON. |

Unknown paths return `404`. Methods other than GET return `405`. The
browser pages reflect the census paths. The four JSON operations follow
the OpenAPI draft's observed-read envelopes. App references for auth,
timezone, schedule, and reports still need response evidence.

Use `--auth` for the synthetic session. It adds the label-login POST,
requires its synthetic cookie for JSON telemetry, and serves the fixture
rate selector. The test fixture can expire its session, reject credentials,
and change observation time without touching a Pod. The source exports the
synthetic label as `syntheticLabel`. This mode models a possible cookie
contract while hardware evidence is pending.
[Census](../../docs/API-CENSUS.md) · [OpenAPI draft](../../docs/openapi.yaml)
