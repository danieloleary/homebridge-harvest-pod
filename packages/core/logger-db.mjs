import { DatabaseSync } from 'node:sqlite'
import { mapLogger, PodError } from './model.mjs'

export const MAX_HISTORY_DAYS = 31
const MAX_ROWS = 50_000

export function timeRange(from, to) {
  const isoTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/
  const start = typeof from === 'string' && isoTime.test(from) ? Date.parse(from) : NaN
  const end = typeof to === 'string' && isoTime.test(to) ? Date.parse(to) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new PodError('invalid_range', 'Use ISO timestamps with offsets and put the end after the start.')
  }
  return { start, end }
}

export function loggerTransport(path) {
  const openDb = () => {
    const db = new DatabaseSync(path, { readOnly: true, allowExtension: false })
    try {
      db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;')
      return db
    } catch (error) {
      db.close()
      throw error
    }
  }
  const withDb = (read) => {
    const db = openDb()
    try {
      return read(db)
    } finally {
      db.close()
    }
  }

  const select = (db) => {
    const hasProtocol = db.prepare(
      "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'pod_protocol_status'",
    ).get()
    const join = hasProtocol ? 'LEFT JOIN pod_protocol_status AS protocol ON protocol.observed_at = status.timestamp' : ''
    const snapshot = hasProtocol ? "CASE WHEN json_valid(protocol.snapshot_json) THEN protocol.snapshot_json END" : 'NULL'
    return `SELECT status.*, json_extract(${snapshot}, '$.T1') AS tank_temp_f,
      json_extract(${snapshot}, '$.T10') AS dhw_temp_f,
      json_extract(${snapshot}, '$.OUTDOOR_TEMP') AS outdoor_f
      FROM pod_status AS status ${join}`
  }

  return {
    source: 'logger-db',
    async latest() {
      return withDb((db) => {
        const row = db.prepare(`${select(db)} ORDER BY status.timestamp DESC LIMIT 1`).get()
        return row ? mapLogger(row) : null
      })
    },
    *flowBefore(observedAt) {
      const db = openDb()
      try {
        const rows = db.prepare(`SELECT timestamp, hot_water_gpm FROM pod_status
          WHERE timestamp < ? ORDER BY timestamp DESC`).iterate(observedAt)
        for (const row of rows) yield { time: Date.parse(row.timestamp), gpm: row.hot_water_gpm }
      } finally {
        db.close()
      }
    },
    async history(from, to) {
      const { start, end } = timeRange(from, to)
      if (end - start > MAX_HISTORY_DAYS * 86_400_000) {
        throw new PodError('history_limit', 'Request up to 31 days of logger history at a time.')
      }
      const lowerBound = new Date(start).toISOString().slice(0, 19)
      const upperBound = new Date(Math.ceil(end / 1000) * 1000).toISOString().slice(0, 19)
      return withDb((db) => {
        const rows = db.prepare(`${select(db)} WHERE status.timestamp >= ? AND status.timestamp < ?
          ORDER BY status.timestamp LIMIT ?`).all(lowerBound, upperBound, MAX_ROWS + 1)
        if (rows.length > MAX_ROWS) throw new PodError('history_limit', 'Shorten the requested history range.')
        return rows.map(mapLogger).filter(({ time }) => start <= time && time < end)
          .sort((left, right) => left.time - right.time)
      })
    },
  }
}
