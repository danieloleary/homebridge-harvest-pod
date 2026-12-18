---
title: "Harvest Pod paired analysis export | Harv"
description: "Combine Harvest logger observations with separate thermostat or utility exports for analysis, with source and privacy boundaries."
---

# Paired analysis export

The Harvest logger provides thermal observations and flow history. A separate
thermostat or utility export supplies room targets and priced meter intervals
for `last_night_recovery` and `cost_truth`.

Set **Paired analysis export path** to an owner-local JSON file outside the
checkout. The MCP reads the file on demand. This is the synthetic format.

```json
{
  "currency": "USD",
  "recovery": [
    {
      "date": "2026-01-01",
      "room": "Example room",
      "observedAt": "2026-01-01T12:00:00Z",
      "actualF": 67,
      "targetF": 69
    }
  ],
  "heatingIntervals": [
    {
      "from": "2026-01-01T12:00:00Z",
      "to": "2026-01-01T12:30:00Z",
      "kwh": 2,
      "ratePerKwh": 0.4,
      "window": "Peak"
    }
  ]
}
```

For recovery, use the local morning date and the actual sample time including
its offset. The tool selects one sample per room and includes its age.
Without a requested date, it reports the most recent morning in the export
and includes the date. Supply an explicit date to check a specific morning.

For cost, supply the measured heating share of each completed meter interval
and the actual tariff at the time of that interval. Each interval belongs to
one tariff window. The tool rejects overlapping intervals and reports measured
coverage beside the requested time range.
