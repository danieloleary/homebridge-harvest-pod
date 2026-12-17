import { closeSync, copyFileSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { flowRate, mapLogger, PodError } from './model.mjs'

export const MAX_HISTORY_DAYS = 31
const MAX_ROWS = 50_000
const SNAPSHOT_ATTEMPTS = 3

function fileState(path) {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile()) throw new PodError('logger_unreadable', 'The logger database and its sidecars must be regular files.')
  return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
}

function copySnapshot(path, destination) {
  // Keep a hot rollback journal with legacy databases so SQLite can detect
  // an interrupted write. WAL databases carry their committed pages in -wal.
  const files = ['', '-wal', '-journal']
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

function openSnapshot(source) {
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
    if (!usesWal(destination)) {
      close()
      return openRollback(source)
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

function openLogger(path) {
  try {
    const source = realpathSync(path)
    if (fileState(source) === null) throw new PodError('logger_unavailable', 'The logger database could not be found.')
    return usesWal(source) ? openSnapshot(source) : openRollback(source)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    throw new PodError('logger_unavailable', 'The logger database could not be found.', { cause: error })
  }
}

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
  const withDb = (read) => {
    const { db, close } = openLogger(path)
    try {
      return read(db)
    } finally {
      close()
    }
  }

  const select = (db) => {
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
      const { db, close } = openLogger(path)
      try {
        const rows = db.prepare(`SELECT timestamp, hot_water_gpm FROM pod_status
          WHERE timestamp < ? ORDER BY timestamp DESC`).iterate(observedAt)
        for (const row of rows) yield { time: Date.parse(row.timestamp), gpm: flowRate(row.hot_water_gpm) }
      } finally {
        close()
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
