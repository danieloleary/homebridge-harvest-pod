import { mkdtempSync, rmSync, statSync, statfsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { loggerTransport } from '../../packages/core/logger-db.mjs'
import { flowRate, timestampMillis } from '../../packages/core/model.mjs'
import { inRange, waterTemperature, volume } from '../../docs/assets/thermal.mjs'
import { MAX_SAMPLE_GAP_MS, sampleDraw, joinDraws } from '../../packages/core/flow.mjs'
import { minute, requireEvidence, samples, time, verdict } from './common.mjs'

const fields = {
  timestamp: timestampMillis, tank_gal: volume, tank_charge_pct: x => inRange(x, 0, 100),
  thermostat_call: x => typeof x === 'string' && /^(off|fan|(?:heat|cool)(?: stage [1-9]\d*)?)$/i.test(x.trim()) ? x : null,
  sanco2_w: x => inRange(x, 0, 30_000), circ_pump_gpm: flowRate, hot_water_gpm: flowRate,
  heater_output_btu: x => inRange(x, 0, 100_000), air_handler_va: x => inRange(x, 0, 30_000),
  hpac_va: x => inRange(x, 0, 30_000), T1: waterTemperature, T4: waterTemperature, T10: waterTemperature,
  OUTDOOR_TEMP: x => inRange(x, -100, 160), SOC: volume,
}
const probes = ['T1', 'T4', 'T10', 'OUTDOOR_TEMP', 'SOC']
const statusFields = Object.keys(fields).filter(name => !probes.includes(name))

// The production reader takes a private WAL-aware snapshot. Raw keys and
// JSON types must be inspected before normalization collapses bad values.
export async function loggerEvidence(path, limit = 288) {
  const storagePath = mkdtempSync(join(tmpdir(), 'harv-monitor-'))
  const logger = loggerTransport(path, { storagePath, retainSnapshot: true })
  try {
    return await logger.inspect(db => {
      const columns = table => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map(row => row.name)
      const status = columns('pod_status')
      const protocol = columns('pod_protocol_status')
      const joined = ['observed_at', 'snapshot_json'].every(key => protocol.includes(key))
      const rows = status.includes('timestamp') ? db.prepare(
        'SELECT s.*, ' + (joined ? 'p.observed_at, p.snapshot_json' : 'NULL AS observed_at') +
        ' FROM pod_status s ' + (joined ? 'LEFT JOIN pod_protocol_status p ON p.observed_at = s.timestamp ' : '') +
        'ORDER BY s.timestamp DESC LIMIT ?').all(limit).reverse() : []
      return { status, protocol, rows }
    })
  } finally {
    logger.close()
    rmSync(storagePath, { recursive: true, force: true })
  }
}

function classify(row, key) {
  if (!Object.hasOwn(row, key)) return 'absent'
  const value = row[key]
  if (value === null) return 'null'
  if (value === 0 && key !== 'timestamp' && key !== 'thermostat_call') return 'zero'
  const decoded = fields[key](value)
  return decoded === null || !decoded ? 'invalid' : 'valid'
}
const present = state => ['zero', 'valid'].includes(state)
function rawFields(row) {
  let protocol = {}
  let join = 'unmatched'
  if (row.observed_at === row.timestamp && row.timestamp) {
    try {
      protocol = JSON.parse(row.snapshot_json)
      if (!protocol || typeof protocol !== 'object' || Array.isArray(protocol)) throw new Error()
      join = 'matched'
    } catch {
      protocol = {}
      join = 'invalid'
    }
  }
  const values = Object.fromEntries(Object.keys(fields).map(key => [key, classify(probes.includes(key) ? protocol : row, key)]))
  return { values, join }
}

export async function fieldPresence(data, now, { db } = {}) {
  const profile = data.profile ?? {}
  const required = ['timestamp', 'hot_water_gpm', 'sanco2_w', ...(profile.thermostat === false ? [] : ['thermostat_call']),
    ...(profile.t4 ? ['T4'] : [])]
  const missingSchema = evidence => required.filter(key => statusFields.includes(key) && !evidence.status.includes(key))
    .concat(!evidence.status.includes('tank_gal') && !evidence.protocol.includes('snapshot_json') ? ['charge'] : [])
    .concat(profile.t4 && !['observed_at', 'snapshot_json'].every(key => evidence.protocol.includes(key)) ? ['protocol'] : [])
  const evidence = db ? await loggerEvidence(db) : data
  const missing = missingSchema(evidence)
  if (missing.length) {
    const repeated = db ? await loggerEvidence(db) : data.reread
    const confirmed = repeated && missing.some(key => missingSchema(repeated).includes(key))
    return verdict('Logger schema is missing required fields.', { missing }, confirmed ? 'alert' : 'warning')
  }
  const rows = [...new Map(samples(evidence.rows).map((row, index) => [row.timestamp ?? index, row])).values()]
  const counts = Object.fromEntries(Object.keys(fields).map(key => [key, {}]))
  const joins = {}
  const streaks = {}
  const optional = (profile.optional ?? []).filter(key => Object.hasOwn(fields, key))
  for (const row of rows) {
    const { values, join } = rawFields(row)
    joins[join] = (joins[join] ?? 0) + 1
    for (const [key, state] of Object.entries(values)) counts[key][state] = (counts[key][state] ?? 0) + 1
    for (const key of [...required, ...optional, 'charge']) {
      const ok = key === 'charge' ? present(values.tank_gal) || present(values.SOC) : present(values[key])
      streaks[key] = ok ? 0 : (streaks[key] ?? 0) + 1
    }
  }
  const absent = Object.keys(streaks).filter(key => streaks[key] && (!optional.includes(key) || streaks[key] >= 2))
  const alert = absent.some(key => !optional.includes(key) && streaks[key] >= 2)
  const supplement = ['accepted', 'missing', 'clock', 'charge', 'unreachable', 'unsupported'].includes(data.supplement)
    ? data.supplement : 'unknown'
  return verdict(absent.length ? 'Expected logger evidence is missing.' : 'Logger fields are present.',
    { rows: rows.length, counts, joins, absent, t4: profile.t4 ? 'required' : 'unsupported', supplement },
    alert ? 'alert' : absent.length ? 'warning' : 'ok')
}

export async function snapshotLag(data, now, { db } = {}) {
  const polls = samples(data.polls)
  const rows = db ? (await loggerEvidence(db, 50_000)).rows.map(row => time(row.timestamp)) : data.rows?.map(time)
  let misses = 0
  let result
  let previousStart = 0
  for (const poll of polls) {
    const before = time(poll.startedAt)
    requireEvidence(before > previousStart)
    previousStart = before
    const writer = time(poll.writer)
    const retained = time(poll.retained)
    const served = time(poll.served)
    const copySeconds = (writer - retained) / 1000
    const servedSeconds = (retained - served) / 1000
    const rolledBack = writer < served || writer < retained || retained < served
    const committed = time(poll.committedAt) <= before
    const lag = committed && !rolledBack ? (writer - served) / 1000 : 0
    misses = lag > 0 ? misses + 1 : 0
    const count = (from, to) => rows ? rows.filter(ts => ts > from && ts <= to).length : null
    result = { copySeconds, servedSeconds, copyRows: count(retained, writer), servedRows: count(served, retained),
      misses, lag, side: rolledBack ? 'clock' : !committed ? 'during-poll' : copySeconds > 0 ? 'snapshot' : servedSeconds > 0 ? 'child' : 'current' }
  }
  return verdict(result.lag ? 'A completed poll missed a committed logger update.' : 'No confirmed missed logger update.',
    result, result.lag >= 600 || misses >= 2 ? 'alert' : misses ? 'warning' : 'ok')
}

export async function storageHealth(data, now, { db } = {}) {
  const polls = samples(data.polls)
  const latest = polls.at(-1)
  const bytes = db ? ['', '-wal', '-journal'].reduce((sum, suffix) =>
    sum + (statSync(db + suffix, { throwIfNoEntry: false })?.size ?? 0), 0) : latest.sourceBytes
  const volume = db && statfsSync(dirname(db))
  const headroom = volume ? volume.bavail * volume.bsize : latest.headroom
  const mib = 1024 * 1024
  const native = data.source === 'native'
  const size = poll => Math.max(poll.sourceBytes, poll.retainedBytes ?? 0)
  const current = { ...latest, sourceBytes: bytes }
  requireEvidence(Number.isFinite(size(current)) && size(current) >= 0)
  const two = predicate => polls.length >= 2 && predicate(polls.at(-2)) && predicate(current)
  const slow = poll => poll.delayed && Math.max(poll.copyMs ?? 0, poll.queryMs ?? 0) > poll.intervalMs / 2
  const alert = (!native && (latest.snapshotLimit || two(poll => size(poll) >= 120 * mib) || two(slow))) ||
    two(poll => poll.writeCode === 'ENOSPC')
  const warning = size(current) >= (native ? 16 : 96) * mib || latest.flushFailed || latest.leftovers || latest.writeCode
  return verdict(alert ? 'Storage is delaying service or nearing a limit.' : 'Storage budget checked.',
    { bytes, headroom, retainedBytes: latest.retainedBytes, copyMs: latest.copyMs, queryMs: latest.queryMs,
      retries: latest.retries, leftovers: latest.leftovers, flushFailed: Boolean(latest.flushFailed),
      growthBytes: polls.length > 1 ? bytes - polls.at(-2).sourceBytes : null },
    alert ? 'alert' : warning ? 'warning' : 'ok')
}

export async function unusualFlow(data, now, { db } = {}) {
  if (!data.window?.enabled) return verdict('The optional no-use window is disabled.')
  const from = time(data.window.from), to = time(data.window.to)
  requireEvidence(from < to)
  const rows = db ? (await loggerEvidence(db)).rows.map(row => ({ time: timestampMillis(row.timestamp), gpm: row.hot_water_gpm })) : data.rows
  let run = null, longest = 0, count = 0, gaps = 0, last = null, first = null
  for (const row of samples(rows)) {
    const at = time(row.time)
    if (at < from || at >= to || at > now) continue
    if (last !== null && (at <= last || at - last >= MAX_SAMPLE_GAP_MS)) gaps++
    first ??= at
    last = at
    const sample = sampleDraw(at, row.gpm)
    if (flowRate(row.gpm) === null) gaps++
    run = sample && (joinDraws(run, sample) ?? sample)
    if (run && (run.through - run.start > longest || !count)) {
      longest = run.through - run.start
      count = run.sampleCount
    }
  }
  const alert = longest >= 30 * minute
  return verdict(alert ? 'Observed sustained hot-water flow in the no-use window.' : 'No sustained hot-water flow observed.',
    { spanSeconds: longest / 1000, samples: count, gaps, incomplete: gaps > 0 || last === null || first - from >= MAX_SAMPLE_GAP_MS || last <= Math.min(now, to) - MAX_SAMPLE_GAP_MS },
    alert ? 'alert' : 'ok')
}
