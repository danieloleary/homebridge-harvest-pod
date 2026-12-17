import { readFile, stat } from 'node:fs/promises'
import { classifyDraw, joinDraws, sampleDraw } from '../core/flow.mjs'
import { FRESHNESS_MS, timeRange, PodError } from '../core/index.mjs'

const round = (number) => Math.round(number * 100) / 100
const iso = (time) => new Date(time).toISOString()

export function observedFlow(rows) {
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
    if (interval > 0 && interval <= FRESHNESS_MS && next.WaterFlow.active !== null) {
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
    if (interval <= 0 || interval > FRESHNESS_MS || before.HeatPump.running === null ||
        after.HeatPump.running === null) continue
    coveredSeconds += interval / 1_000
    if (before.HeatPump.running) runtimeSeconds += interval / 1_000
  }
  return coveredSeconds ? { runtimeSeconds, coveredSeconds } : null
}

export async function privateEvidence(path) {
  if (!path) return null
  const info = await stat(path)
  if (!info.isFile() || info.size > 8 * 1024 * 1024) {
    throw new PodError('evidence_unavailable', 'Use an owner-local analysis export up to 8 MiB.')
  }
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    throw new PodError('evidence_unavailable', 'The paired analysis export could not be read as JSON.')
  }
}

export function recoveryReport(evidence, date, now) {
  const rows = Array.isArray(evidence?.recovery) ? evidence.recovery.filter((row) =>
    typeof row?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    typeof row.room === 'string' && row.room.trim().length > 0 && row.room.length <= 100 &&
    Number.isFinite(row.actualF) && Number.isFinite(row.targetF) &&
    typeof row.observedAt === 'string' && Number.isFinite(Date.parse(row.observedAt)) &&
    Date.parse(row.observedAt) <= now) : []
  const morning = date ?? rows.map((row) => row.date).sort().at(-1)
  const rooms = new Map()
  for (const row of rows.filter((entry) => entry.date === morning)) {
    const previous = rooms.get(row.room)
    if (previous && Date.parse(previous.observedAt) > Date.parse(row.observedAt)) continue
    rooms.set(row.room, {
      room: row.room, observedAt: iso(row.observedAt), actualF: row.actualF, targetF: row.targetF,
      ageSeconds: Math.floor((now - Date.parse(row.observedAt)) / 1000),
      metTarget: row.actualF >= row.targetF, differenceF: round(row.actualF - row.targetF),
    })
  }
  return rooms.size ? { date: morning, rooms: [...rooms.values()] } : null
}

export function costReport(evidence, from, to) {
  const { start, end } = timeRange(from, to)
  const currency = evidence?.currency
  if (!/^[A-Z]{3}$/.test(currency ?? '') || !Array.isArray(evidence.heatingIntervals)) return null
  const buckets = new Map()
  const intervals = evidence.heatingIntervals.filter((row) =>
    Number.isFinite(Date.parse(row?.from)) && Number.isFinite(Date.parse(row.to)) &&
    Date.parse(row.from) >= start && Date.parse(row.to) <= end && Date.parse(row.to) > Date.parse(row.from) &&
    Number.isFinite(row.kwh) && row.kwh >= 0 && Number.isFinite(row.ratePerKwh) && row.ratePerKwh >= 0 &&
    typeof row.window === 'string' && /^[\w -]{1,48}$/.test(row.window))
    .sort((left, right) => Date.parse(left.from) - Date.parse(right.from))
  let coveredSeconds = 0
  let cost = 0
  let through = start
  for (const row of intervals) {
    if (Date.parse(row.from) < through) {
      throw new PodError('overlapping_intervals', 'The paired export has overlapping heating intervals.')
    }
    through = Date.parse(row.to)
    const amount = row.ratePerKwh * row.kwh
    const bucket = buckets.get(row.window) ?? { window: row.window, kwh: 0, cost: 0 }
    bucket.kwh += row.kwh
    bucket.cost += amount
    buckets.set(row.window, bucket)
    cost += amount
    coveredSeconds += (through - Date.parse(row.from)) / 1_000
  }
  return coveredSeconds ? {
    from: iso(start), to: iso(end), currency, cost: round(cost), coveredSeconds,
    requestedSeconds: (end - start) / 1_000,
    windows: [...buckets.values()].map((bucket) => ({ ...bucket, kwh: round(bucket.kwh), cost: round(bucket.cost) })),
  } : null
}
