import { closeSync, copyFileSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { flowRate, mapLogger, PodError } from './model.mjs'

export const MAX_HISTORY_DAYS = 31
const MAX_ROWS = 50_000
const SNAPSHOT_ATTEMPTS = 3
const SNAPSHOT_SIDECARS = ['-wal', '-journal']

function fileState(path) {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile()) throw new PodError('logger_unreadable', 'The logger database and its sidecars must be regular files.')
  return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
}

function copySnapshot(path, destination) {
  // Keep a hot rollback journal with legacy databases so SQLite can detect
  // an interrupted write. WAL databases carry their committed pages in -wal.
  const files = ['', ...SNAPSHOT_SIDECARS]
  for (let attempt = 0; attempt < SNAPSHOT_ATTEMPTS; attempt++) {
    const before = files.map((suffix) => fileState(path + suffix))
    if (before[0] === null) break
    try {
      for (const [index, suffix] of files.entries()) {
        if (before[index] === null) rmSync(destination + suffix, { force: true })
        else copyFileSync(path + suffix, destination + suffix)
      }
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    // A checkpoint or truncation can race a copy. Retry if either file set changed.
    if (files.every((suffix, index) => fileState(path + suffix) === before[index])) return
  }
  throw new PodError('logger_unavailable', 'The logger database changed or disappeared while it was being copied.')
}

function usesWal(path) {
  // The database header marks the file-format write and read versions at 18 and 19.
  const fd = openSync(path, 'r')
  try {
    const versions = Buffer.alloc(2)
    return readSync(fd, versions, 0, versions.length, 18) === versions.length && versions.includes(2)
  } finally {
    closeSync(fd)
  }
}

function openReadOnly(path, rollback = false) {
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false })
  try {
    // If the writer switches to WAL after we inspect the header, exclusive
    // locking mode keeps SQLite from opening a shared-memory file on the source.
    if (rollback) db.exec('PRAGMA locking_mode = EXCLUSIVE')
    db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; PRAGMA temp_store = MEMORY;')
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

function openSnapshot(source, { requireWal = false } = {}) {
  // Rebuild the WAL index in private scratch space without touching the
  // logger's sidecars. Rollback-mode reads below use SQLite's actual locks.
  const sourceDirectory = dirname(source)
  const tempRoot = realpathSync(tmpdir())
  const scratchRoot = sourceDirectory === tempRoot ? realpathSync(homedir()) : tempRoot
  if (scratchRoot === sourceDirectory) {
    throw new PodError('logger_unavailable', 'A scratch directory outside the logger directory is required.')
  }
  const directory = mkdtempSync(join(scratchRoot, 'harvest-logger-'))
  const destination = join(directory, 'logger.db')
  const remove = () => rmSync(directory, { recursive: true, force: true })
  let db
  const close = () => {
    try {
      db?.close()
    } finally {
      remove()
    }
  }
  try {
    copySnapshot(source, destination)
    if (requireWal && !usesWal(destination)) {
      close()
      return null
    }
    db = openReadOnly(destination)
    return { db, close }
  } catch (error) {
    close()
    throw error
  }
}

function openRollback(source) {
  const db = openReadOnly(source, true)
  return { db, close: () => db.close() }
}

function openLogger(path, { retainSnapshot = false } = {}) {
  try {
    const source = realpathSync(path)
    if (fileState(source) === null) throw new PodError('logger_unavailable', 'The logger database could not be found.')
    if (usesWal(source)) {
      const wal = openSnapshot(source, { requireWal: true })
      if (wal) return wal
    }
    for (const suffix of SNAPSHOT_SIDECARS) fileState(source + suffix)
    const rollback = openRollback(source)
    if (!retainSnapshot) return rollback
    try {
      // Hold a real SQLite read lock while copying the committed database.
      // History requests use the private copy between polls.
      rollback.db.exec('BEGIN; PRAGMA schema_version;')
      return openSnapshot(source)
    } finally {
      rollback.close()
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    throw new PodError('logger_unavailable', 'The logger database could not be found.', { cause: error })
  }
}

// Date.parse normalizes impossible days and 24:00 to the next day.
export function calendarDate(value) {
  const time = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export function timeRange(from, to) {
  const isoTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/
  const start = typeof from === 'string' && isoTime.test(from) ? Date.parse(from) : NaN
  const end = typeof to === 'string' && isoTime.test(to) ? Date.parse(to) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      !calendarDate(from.slice(0, 10)) || !calendarDate(to.slice(0, 10))) {
    throw new PodError('invalid_range', 'Use ISO timestamps with offsets and put the end after the start.')
  }
  if (end - start > MAX_HISTORY_DAYS * 86_400_000) {
    throw new PodError('history_limit', 'Request up to 31 days at a time.')
  }
  return { start, end }
}

export function loggerTransport(path, { retainSnapshot = false } = {}) {
  // The running bridge owns one read-only snapshot per poll. Client queries
  // must never create scratch files, including before the first good poll.
  let snapshot
  const close = () => {
    const previous = snapshot
    snapshot = undefined
    previous?.close()
  }
  const withDb = (read) => {
    if (retainSnapshot) {
      if (!snapshot) throw new PodError('logger_unavailable', 'Waiting for a logger snapshot.')
      return read(snapshot.db)
    }
    const { db, close } = openLogger(path)
    try {
      return read(db)
    } finally {
      close()
    }
  }

  const select = (db) => {
    // Older loggers may have only status rows. Match temperatures by exact
    // observation time so a missing probe never borrows a neighboring reading.
    const tables = db.prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('pod_status', 'pod_protocol_status')",
    ).all().map(({ name }) => name)
    if (!tables.includes('pod_status')) {
      throw new PodError('logger_unreadable', 'The logger database has no pod_status table.')
    }
    const hasProtocol = tables.includes('pod_protocol_status')
    const join = hasProtocol ? 'LEFT JOIN pod_protocol_status AS protocol ON protocol.observed_at = status.timestamp' : ''
    const snapshot = hasProtocol ? "CASE WHEN json_valid(protocol.snapshot_json) THEN protocol.snapshot_json END" : 'NULL'
    return `SELECT status.*, json_extract(${snapshot}, '$.T1') AS tank_temp_f,
      json_extract(${snapshot}, '$.T10') AS dhw_temp_f,
      json_extract(${snapshot}, '$.OUTDOOR_TEMP') AS outdoor_f,
      json_extract(${snapshot}, '$.SOC') AS protocol_soc_gal
      FROM pod_status AS status ${join}`
  }

  return {
    source: 'logger-db',
    close,
    async latest() {
      if (retainSnapshot) {
        close()
        snapshot = openLogger(path, { retainSnapshot })
      }
      try {
        return withDb((db) => {
          // The append order can advance even when the observation clock steps
          // back. A timestamp sort alone would pin the reader to the old head.
          const query = select(db)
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
      if (retainSnapshot && !snapshot) return
      const { db, close } = snapshot ?? openLogger(path)
      try {
        const rows = db.prepare(`SELECT timestamp, hot_water_gpm FROM pod_status
          WHERE timestamp < ? ORDER BY timestamp DESC`).iterate(observedAt)
        for (const row of rows) yield { time: Date.parse(row.timestamp), gpm: flowRate(row.hot_water_gpm) }
      } finally {
        if (!retainSnapshot) close()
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
        const rows = db.prepare(`${select(db)} WHERE status.timestamp >= ? AND status.timestamp < ?
          ORDER BY status.timestamp LIMIT ?`).all(lowerBound, upperBound, MAX_ROWS + 1)
        if (rows.length > MAX_ROWS) throw new PodError('history_limit', 'Shorten the requested history range.')
        return rows.map(mapLogger).filter(({ time }) => start <= time && time < end)
          .sort((left, right) => left.time - right.time)
      })
    },
  }
}
