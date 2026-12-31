import { closeSync, ftruncateSync, openSync, readSync,
  realpathSync, rmSync, statSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { flowRate, loggerTime, mapLogger, podAuth, PodError, timestampMillis } from './model.mjs'
import { snapshotDirectory, snapshotName } from './storage.mjs'

export { calendarDate, isoTimestamp, timestampMillis } from './model.mjs'
export const MAX_HISTORY_DAYS = 31
const MAX_ROWS = 50_000
const SNAPSHOT_ATTEMPTS = 3
const SNAPSHOT_FILES = ['', '-wal', '-journal']
const MAX_SNAPSHOT_BYTES = 128 * 1024 * 1024

function fileState(path) {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile()) throw new PodError('logger_unreadable', 'The logger database and its sidecars must be regular files.')
  return { size: Number(stat.size), version: [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':') }
}

const sourceState = (path) => SNAPSHOT_FILES.map((suffix) => fileState(path + suffix))
const sameState = (left, right) => left.every((file, index) => file?.version === right[index]?.version)

function readBlock(fd, buffer, length, position) {
  let offset = 0
  while (offset < length) {
    const count = readSync(fd, buffer, offset, length - offset, position + offset)
    if (!count) break
    offset += count
  }
  return offset
}

function writeBlock(fd, buffer, start, end, position) {
  for (let offset = start; offset < end;) {
    offset += writeSync(fd, buffer, offset, end - offset, position + offset)
  }
}

function updateCopy(source, destination, size) {
  const previous = fileState(destination)
  // Scan large blocks, then write only changed pages. A growing database
  // normally changes a few pages per commit.
  const block = Buffer.allocUnsafe(64 * 1024)
  const existing = Buffer.allocUnsafe(block.length)
  const input = openSync(source, 'r')
  try {
    const output = openSync(destination, previous ? 'r+' : 'wx', 0o600)
    try {
      for (let position = 0; position < size; position += block.length) {
        const length = Math.min(block.length, size - position)
        if (readBlock(input, block, length, position) !== length) return
        if (!previous) {
          writeBlock(output, block, 0, length, position)
          continue
        }
        const available = readBlock(output, existing, length, position)
        if (available === length && block.subarray(0, length).equals(existing.subarray(0, length))) continue
        for (let offset = 0; offset < length; offset += 4096) {
          const end = Math.min(offset + 4096, length)
          if (end <= available && block.subarray(offset, end).equals(existing.subarray(offset, end))) continue
          writeBlock(output, block, offset, end, position)
        }
      }
      if (previous && previous.size > size) ftruncateSync(output, size)
    } finally {
      closeSync(output)
    }
  } finally {
    closeSync(input)
  }
}

function copySnapshot(path, destination) {
  // Keep a hot rollback journal with legacy databases so SQLite can detect
  // an interrupted write. WAL databases carry their committed pages in -wal.
  for (let attempt = 0; attempt < SNAPSHOT_ATTEMPTS; attempt++) {
    const before = sourceState(path)
    if (before[0] === null) break
    if (before.reduce((size, file) => size + (file?.size ?? 0), 0) > MAX_SNAPSHOT_BYTES) {
      throw new PodError('history_limit', 'The logger database and its sidecars exceed the 128 MiB snapshot limit.')
    }
    try {
      for (const [index, suffix] of SNAPSHOT_FILES.entries()) {
        if (before[index] === null) rmSync(destination + suffix, { force: true })
        else updateCopy(path + suffix, destination + suffix, before[index].size)
      }
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    // A checkpoint or truncation can race a copy. Retry if either file set changed.
    if (sameState(before, sourceState(path))) return before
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

function openReadOnly(path, exclusive = false) {
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false })
  try {
    // If the writer switches to WAL after we inspect the header, exclusive
    // locking mode keeps SQLite from opening a shared-memory file on the source.
    if (exclusive) db.exec('PRAGMA locking_mode = EXCLUSIVE')
    db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; PRAGMA temp_store = MEMORY;')
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

function openLogger(path, scratch, retained) {
  let source = path
  try {
    source = realpathSync(path)
    const version = sourceState(source)
    if (version[0] === null) throw new PodError('logger_unavailable', 'The logger database could not be found.')
    if (retained.db && retained.source === source && sameState(retained.version, version)) return retained.db
    if (retained.db) {
      retained.db.close()
      retained.db = undefined
      // SQLite builds an index only beside the private WAL. A refreshed copy
      // needs its own index because the original WAL may have checkpointed.
      rmSync(scratch.destination() + '-shm', { force: true })
    }

    if (usesWal(source)) {
      retained.version = copySnapshot(source, scratch.destination())
      if (usesWal(scratch.destination())) {
        retained.source = source
        retained.db = openReadOnly(scratch.destination())
        return retained.db
      }
      // The source switched modes before copying. Use a read lock for a
      // rollback snapshot rather than relying on a byte copy made unlocked.
    }
    const db = openReadOnly(source, true)
    if (!scratch.keep) return db
    try {
      // Hold a rollback-mode read lock through the copy. The logger can
      // commit again as soon as we have an independent snapshot.
      db.exec('BEGIN; PRAGMA schema_version;')
      retained.version = copySnapshot(source, scratch.destination())
    } finally {
      db.close()
    }
    retained.source = source
    retained.db = openReadOnly(scratch.destination())
    return retained.db
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    if (error.path === path || error.path === source) {
      throw new PodError('logger_unavailable', 'The logger database could not be found.', { cause: error })
    }
    throw new PodError('storage_unavailable', 'The Homebridge storage directory for logger snapshots could not be found.', { cause: error })
  }
}

export function timeRange(from, to) {
  const start = timestampMillis(from)
  const end = timestampMillis(to)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new PodError('invalid_range', 'Use ISO timestamps with offsets and put the end after the start.')
  }
  if (end - start > MAX_HISTORY_DAYS * 86_400_000) {
    throw new PodError('history_limit', 'Request up to 31 days at a time.')
  }
  return { start, end }
}

export function loggerTransport(path, { retainSnapshot: keep = false, storagePath, owner = snapshotName(), deliveryTemperatureSource } = {}) {
  const decode = row => mapLogger(row, deliveryTemperatureSource)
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
    // SQLite json_extract converts JSON booleans to 0 and 1. Check the
    // original type before that distinction is lost. Paths are constants.
    const numeric = field => `CASE WHEN json_type(${snapshot}, '$.${field}') IN ('integer', 'real')
      THEN json_extract(${snapshot}, '$.${field}') END`
    return `SELECT status.*, ${numeric('T1')} AS tank_temp_f,
      ${numeric('T10')} AS dhw_temp_f,
      ${numeric('T4')} AS tank_top_f,
      ${numeric('OUTDOOR_TEMP')} AS outdoor_f,
      ${numeric('SOC')} AS protocol_soc_gal
      FROM pod_status AS status ${join}`
  }

  return {
    source: 'logger-db',
    close,
    // Local monitoring needs raw field presence before the decoder normalizes it.
    inspect(read) {
      if (keep) openLogger(path, scratch, retained)
      return withDb(read)
    },
    async latest() {
      try {
        if (keep) openLogger(path, scratch, retained)
        return withDb((db) => {
          // The append order can advance even when the observation clock steps
          // back. A timestamp sort alone would pin the reader to the old head.
          const query = select(db)
          const order = db.prepare("PRAGMA table_list('pod_status')").get().wr ? 'status.timestamp' : 'status.rowid'
          const row = db.prepare(`${query} ORDER BY ${order} DESC LIMIT 1`).get()
          // Only recognize the logger's fixed auth markers. Never relay arbitrary
          // failure text, and keep legacy databases without a failures table usable.
          if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'failures'").get()) {
            const columns = db.prepare("PRAGMA table_info('failures')").all().map(column => column.name)
            if (columns.includes('timestamp') && columns.includes('error')) {
              const fault = db.prepare(`SELECT timestamp, error FROM failures
                WHERE error GLOB 'pod_login_required *' OR error GLOB 'pod_login_refused *'
                ORDER BY timestamp DESC LIMIT 1`).get()
              const code = fault?.error?.split?.(' ', 1)[0]
              if (Object.hasOwn(podAuth, code) && (!row || Date.parse(fault.timestamp) >= Date.parse(row.timestamp))) {
                throw new PodError(code, podAuth[code].message)
              }
            }
          }
          return row ? decode(row) : null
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
        for (const row of rows) yield { time: loggerTime(row.timestamp), gpm: flowRate(row.hot_water_gpm) }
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
        const rows = db.prepare(`${select(db)} WHERE status.timestamp >= ? AND status.timestamp < ?
          ORDER BY status.timestamp LIMIT ?`).all(lowerBound, upperBound, MAX_ROWS + 1)
        if (rows.length > MAX_ROWS) throw new PodError('history_limit', 'Shorten the requested history range.')
        return rows.map(decode).filter(({ time }) => start <= time && time < end)
          .sort((left, right) => left.time - right.time)
      })
    },
  }
}
