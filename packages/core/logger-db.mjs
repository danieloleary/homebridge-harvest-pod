import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { timeRange } from './history-range.mjs'
import { openLogger } from './logger-snapshot.mjs'
import { flowRate, mapLogger, PodError } from './model.mjs'
import { snapshotDirectory, snapshotName } from './storage.mjs'

export { MAX_HISTORY_DAYS, calendarDate, timeRange } from './history-range.mjs'

const MAX_ROWS = 50_000

export function loggerTransport(path, { retainSnapshot: keep = false, storagePath, owner = snapshotName() } = {}) {
  let directory
  const retained = {}
  const scratch = {
    keep,
    destination() {
      directory ??= snapshotDirectory(storagePath, owner)
      return join(directory, 'logger.db')
    },
  }
  const close = () => {
    try {
      retained.db?.close()
    } finally {
      retained.db = undefined
      if (directory) rmSync(directory, { recursive: true, force: true })
      directory = undefined
    }
  }
  const acquire = () => {
    if (!keep) return openLogger(path, scratch, retained)
    if (!retained.db) throw new PodError('logger_unavailable', 'Waiting for a logger snapshot.')
    return retained.db
  }
  const release = (db) => {
    if (!keep) {
      if (db && db !== retained.db) db.close()
      close()
    }
  }
  const withDb = (read) => {
    let db
    try {
      db = acquire()
      return read(db)
    } finally {
      release(db)
    }
  }

  const selectTelemetry = (db) => {
    // Older loggers may have only status rows. Match temperatures by exact
    // observation time so a missing probe never borrows a neighboring reading.
    const tables = db.prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('pod_status', 'pod_protocol_status')",
    ).all().map(({ name }) => name)
    if (!tables.includes('pod_status')) {
      throw new PodError('logger_unreadable', 'The logger database has no pod_status table.')
    }
    const hasProtocol = tables.includes('pod_protocol_status')
    const protocolJoin = hasProtocol ? 'LEFT JOIN pod_protocol_status AS protocol ON protocol.observed_at = status.timestamp' : ''
    const snapshot = hasProtocol ? "CASE WHEN json_valid(protocol.snapshot_json) THEN protocol.snapshot_json END" : 'NULL'
    return `SELECT status.*, json_extract(${snapshot}, '$.T1') AS tank_temp_f,
      json_extract(${snapshot}, '$.T10') AS dhw_temp_f,
      json_extract(${snapshot}, '$.OUTDOOR_TEMP') AS outdoor_f,
      json_extract(${snapshot}, '$.SOC') AS protocol_soc_gal
      FROM pod_status AS status ${protocolJoin}`
  }

  return {
    source: 'logger-db',
    close,
    async latest() {
      try {
        if (keep) openLogger(path, scratch, retained)
        return withDb((db) => {
          // The append order can advance even when the observation clock steps
          // back. A timestamp sort alone would pin the reader to the old head.
          const query = selectTelemetry(db)
          const order = db.prepare("PRAGMA table_list('pod_status')").get().wr ? 'status.timestamp' : 'status.rowid'
          const row = db.prepare(`${query} ORDER BY ${order} DESC LIMIT 1`).get()
          return row ? mapLogger(row) : null
        })
      } catch (error) {
        close()
        throw error
      }
    },
    *flowBefore(observedAt) {
      let db
      try {
        db = acquire()
        const rows = db.prepare(`SELECT timestamp, hot_water_gpm FROM pod_status
          WHERE timestamp < ? ORDER BY timestamp DESC`).iterate(observedAt)
        for (const row of rows) yield { time: Date.parse(row.timestamp), gpm: flowRate(row.hot_water_gpm) }
      } finally {
        release(db)
      }
    },
    async history(from, to) {
      const { start, end } = timeRange(from, to)
      // Widen the SQL bounds to whole seconds for timestamps with differing
      // fractional precision. Enforce [start, end) in milliseconds below so
      // adjacent history requests never count a boundary sample twice.
      const lowerBound = new Date(start).toISOString().slice(0, 19)
      const upperBound = new Date(Math.ceil(end / 1000) * 1000).toISOString().slice(0, 19)
      return withDb((db) => {
        const rows = db.prepare(`${selectTelemetry(db)} WHERE status.timestamp >= ? AND status.timestamp < ?
          ORDER BY status.timestamp LIMIT ?`).all(lowerBound, upperBound, MAX_ROWS + 1)
        if (rows.length > MAX_ROWS) throw new PodError('history_limit', 'Shorten the requested history range.')
        return rows.map(mapLogger).filter(({ time }) => start <= time && time < end)
          .sort((left, right) => left.time - right.time)
      })
    },
  }
}
