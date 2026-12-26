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
| `stale` | Idle snapshot observed 31 minutes before startup, beyond the 30-minute freshness contract. |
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
| `/charging-evaluator?api_path=/api/v1/settings/tou-rate` | Synthetic rate selector. |

The test harness can enable `fakePod({ auth: true })` on loopback. It
challenges each read and accepts a synthetic form at `POST /login`.
Request logs contain method and path only. The default fixture stays open.

Unknown paths return `404`. In the default fixture, methods other than GET return `405`. Use
`drop(true)` to simulate an outage and `drop(false)` to restore reads.

[Census](../../docs/API-CENSUS.md) · [OpenAPI draft](../../docs/openapi.yaml)
