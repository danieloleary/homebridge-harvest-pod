import { classifyDraw, joinDraws, sampleDraw } from './flow.mjs'
import { FRESHNESS_MS } from './model.mjs'

// Evidence coverage still uses the tighter 15-minute sample gap: calling a
// reading current for 30 minutes must not pretend two samples half an hour
// apart were continuous flow or runtime.
const SAMPLE_GAP_MS = 15 * 60_000

const round = (number) => Math.round(number * 100) / 100

function observedFlow(rows) {
  const events = []
  let current = null
  for (const [index, row] of rows.entries()) {
    if (row.WaterFlow.active !== true) {
      current = null
      continue
    }
    current ??= { startedAt: row.observedAt, lastPositiveAt: row.observedAt, seconds: 0, gallons: 0, samples: 0, partial: false, run: null }
    const sample = sampleDraw(row.time, row.WaterFlow.gallonsPerMinute)
    // Preserve event coverage across the wider history interval, but require a continuous
    // run at the normal logger cadence to infer what the draw might have been.
    if (current.samples === 0) {
      events.push(current)
      current.run = sample
    } else {
      current.run = sample ? joinDraws(current.run, sample) : null
    }
    current.samples++
    current.lastPositiveAt = row.observedAt
    const next = rows[index + 1]
    const interval = next ? next.time - row.time : Infinity
    if (interval > 0 && interval <= SAMPLE_GAP_MS && next.WaterFlow.active !== null) {
      current.seconds += interval / 1_000
      current.gallons += interval / 60_000 * row.WaterFlow.gallonsPerMinute
    } else {
      current.partial = true
      current = null
    }
  }
  return events.map(({ run, ...event }) => ({
    ...event,
    classification: classifyDraw(run),
    gallons: event.seconds > 0 ? round(event.gallons) : null,
  }))
}

export function heatRuntime(rows) {
  let runtimeSeconds = 0
  let coveredSeconds = 0
  for (let index = 1; index < rows.length; index++) {
    const before = rows[index - 1]
    const after = rows[index]
    const interval = after.time - before.time
    if (interval <= 0 || interval > SAMPLE_GAP_MS || before.HeatPump.running === null ||
        after.HeatPump.running === null) continue
    coveredSeconds += interval / 1_000
    if (before.HeatPump.running) runtimeSeconds += interval / 1_000
  }
  return coveredSeconds ? { runtimeSeconds, coveredSeconds } : null
}

export function flowSummary(rows) {
  let coveredSeconds = 0
  for (let index = 1; index < rows.length; index++) {
    const before = rows[index - 1]
    const after = rows[index]
    const gap = after.time - before.time
    if (gap > 0 && gap <= SAMPLE_GAP_MS && before.WaterFlow.active !== null && after.WaterFlow.active !== null) {
      coveredSeconds += gap / 1000
    }
  }
  return { events: observedFlow(rows), samples: rows.filter((row) => row.WaterFlow.active !== null).length, coveredSeconds }
}
