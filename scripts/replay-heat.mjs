// Offline, one source per stream. No files, network, sample values or
// exception text in output. Never place private exports in the workspace.
import { createInterface } from 'node:readline'
import { mapLogger, nativeDecoder } from '../packages/core/model.mjs'

const totals = { rows: 0, malformed: 0, repeated: 0, backward: 0, flagged: 0, compared: 0, mismatches: 0 }
const decode = nativeDecoder()
let previous
for await (const line of createInterface({ input: process.stdin })) {
  totals.rows++
  try {
    const { source, data, properties, firmware, expected } = JSON.parse(line)
    const sample = source === 'native' ? decode(data, properties, firmware)
      : source === 'logger-db' ? mapLogger(data) : null
    if (!sample) throw new Error()
    const battery = sample.ThermalBattery
    const values = {
      tankF: sample.TankTemp.fahrenheit, mixedF: sample.HotWaterTemp.fahrenheit,
      gallons: battery.equivalentGallons, percent: battery.percent, issue: battery.chargeIssue ?? null,
    }
    if (sample.time === previous) totals.repeated++
    if (sample.time < previous) totals.backward++
    previous = sample.time
    if (values.issue) totals.flagged++
    if (expected !== undefined) {
      const entries = Object.entries(expected)
      if (!entries.length || entries.some(([key]) => !Object.hasOwn(values, key))) throw new Error()
      totals.compared++
      if (entries.some(([key, value]) => value !== values[key])) totals.mismatches++
    }
  } catch {
    totals.malformed++
  }
}
console.log(JSON.stringify(totals))
if (!totals.rows || totals.malformed || totals.mismatches) process.exitCode = 1
