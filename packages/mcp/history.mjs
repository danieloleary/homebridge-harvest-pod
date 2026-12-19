import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { timeRange, PodError } from '../core/index.mjs'
import { calendarDate, timestampMillis } from '../core/logger-db.mjs'

const round = (number) => Math.round(number * 100) / 100
const evidenceLimit = 8 * 1024 * 1024
const safeAmount = number => Number.isSafeInteger(Math.round(number * 100))
const iso = (time) => new Date(time).toISOString()

export async function privateEvidence(path) {
  if (!path) return null
  let file
  try {
    // Inspect the opened object, not a separate path lookup. Bound the
    // actual read even if the owner replaces or grows the export concurrently.
    file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
    const info = await file.stat()
    if (!info.isFile() || info.size > evidenceLimit) {
      throw new PodError('evidence_unavailable', 'Use an owner-local analysis export up to 8 MiB.')
    }
    const bytes = Buffer.allocUnsafe(info.size + 1)
    let size = 0
    while (size < bytes.length) {
      const { bytesRead } = await file.read(bytes, size, bytes.length - size, null)
      if (!bytesRead) break
      size += bytesRead
    }
    if (size > info.size) throw new PodError('evidence_unavailable', 'The paired analysis export changed during the read.')
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
  } catch (error) {
    if (error instanceof PodError) throw error
    throw new PodError('evidence_unavailable', 'The paired analysis export could not be read as JSON.')
  } finally {
    await file?.close()
  }
}

const roomTemperature = value => Number.isFinite(value) && value >= -100 && value <= 160

export function recoveryReport(evidence, date, now) {
  const rows = Array.isArray(evidence?.recovery) ? evidence.recovery.filter((row) =>
    typeof row?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && calendarDate(row.date) &&
    typeof row.room === 'string' && row.room.trim().length > 0 && row.room.length <= 100 &&
    roomTemperature(row.actualF) && roomTemperature(row.targetF) &&
    Number.isFinite(timestampMillis(row.observedAt)) &&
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
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !Array.isArray(evidence.heatingIntervals)) return null
  const buckets = new Map()
  const intervals = []
  for (const row of evidence.heatingIntervals) {
    const begin = timestampMillis(row?.from)
    const finish = timestampMillis(row?.to)
    if (!Number.isFinite(begin) || !Number.isFinite(finish) || begin < start || finish > end || finish <= begin ||
        !Number.isFinite(row.kwh) || row.kwh < 0 || !Number.isFinite(row.ratePerKwh) || row.ratePerKwh < 0 ||
        typeof row.window !== 'string' || !/^[\w -]{1,48}$/.test(row.window)) continue
    intervals.push({ begin, finish, kwh: row.kwh, ratePerKwh: row.ratePerKwh, window: row.window })
  }
  intervals.sort((left, right) => left.begin - right.begin)
  let coveredSeconds = 0
  let cost = 0
  let through = start
  for (const row of intervals) {
    if (row.begin < through) {
      throw new PodError('overlapping_intervals', 'The paired export has overlapping heating intervals.')
    }
    through = row.finish
    // Apply the same residential 30 kW limit as instantaneous pump telemetry.
    if (row.kwh > 30 * (row.finish - row.begin) / 3600000) {
      throw new PodError('invalid_evidence_amount', 'Heating energy exceeds the supported power range.')
    }
    const amount = row.ratePerKwh * row.kwh
    const bucket = buckets.get(row.window) ?? { window: row.window, kwh: 0, cost: 0 }
    bucket.kwh += row.kwh
    bucket.cost += amount
    buckets.set(row.window, bucket)
    cost += amount
    if (!safeAmount(cost) || !safeAmount(bucket.kwh)) {
      throw new PodError('invalid_evidence_amount', 'The paired export exceeds safe numeric precision.')
    }
    coveredSeconds += (through - row.begin) / 1_000
  }
  return coveredSeconds ? {
    from: iso(start), to: iso(end), currency, cost: round(cost), coveredSeconds,
    requestedSeconds: (end - start) / 1_000,
    windows: [...buckets.values()].map((bucket) => ({ ...bucket, kwh: round(bucket.kwh), cost: round(bucket.cost) })),
  } : null
}
