import { createHash } from 'node:crypto'
import { closeSync, constants, existsSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MAX_HISTORY_DAYS, timeRange } from './logger-db.mjs'
import { pluginStorage } from './storage.mjs'

const RETENTION_MS = MAX_HISTORY_DAYS * 86_400_000
export const HISTORY_MAX_ROWS = MAX_HISTORY_DAYS * 288
export const HISTORY_BATCH_SIZE = 12

export function nativeHistory(storagePath, host) {
  const pending = new Map()
  let db
  let newest
  let lastFlush
  let lastSample
  let retryAt = 0
  const source = createHash('sha256').update(host).digest('hex')
  const file = () => join(pluginStorage(storagePath), 'native-' + source + '.db')
  const open = () => {
    if (db) return db
    const path = file()
    // Create mode 0600 and refuse symlinks before SQLite opens the file.
    const fd = openSync(path, constants.O_NOFOLLOW | constants.O_CREAT | constants.O_RDWR, 0o600)
    closeSync(fd)
    const connection = new DatabaseSync(path, { allowExtension: false })
    try {
      connection.exec('PRAGMA busy_timeout = 1500; PRAGMA trusted_schema = OFF; PRAGMA temp_store = MEMORY;')
      connection.exec('PRAGMA page_size = 4096; PRAGMA journal_mode = DELETE; PRAGMA synchronous = NORMAL; PRAGMA max_page_count = 4096;')
      connection.exec('CREATE TABLE IF NOT EXISTS observations (time INTEGER PRIMARY KEY, sample TEXT NOT NULL)')
      db = connection
      return db
    } catch (error) {
      connection.close()
      throw error
    }
  }

  function flush() {
    if (!pending.size) return 0
    const connection = open()
    connection.exec('BEGIN IMMEDIATE')
    try {
      const insert = connection.prepare(`INSERT INTO observations VALUES (?, ?)
        ON CONFLICT(time) DO UPDATE SET sample = excluded.sample WHERE observations.sample <> excluded.sample`)
      for (const [time, sample] of pending) insert.run(time, JSON.stringify(sample))
      // Each writer enforces the same bounds, even when two bridge processes
      // share a source. Freed pages can be reused without rewriting the file.
      const latest = connection.prepare('SELECT max(time) AS time FROM observations').get().time
      connection.prepare('DELETE FROM observations WHERE time <= ?').run(latest - RETENTION_MS)
      connection.prepare('DELETE FROM observations WHERE time < (SELECT time FROM observations ORDER BY time DESC LIMIT 1 OFFSET ?)').run(HISTORY_MAX_ROWS - 1)
      connection.exec('COMMIT')
    } catch (error) {
      if (connection.isTransaction) connection.exec('ROLLBACK')
      throw error
    }
    pending.clear()
    return 1
  }

  return {
    record(sample, now) {
      const encoded = JSON.stringify(sample)
      if (sample.time < newest || sample.time === newest && lastSample === encoded) return 0
      newest = sample.time
      lastSample = encoded
      pending.set(sample.time, sample)
      if (pending.size > HISTORY_BATCH_SIZE) pending.delete(pending.keys().next().value)
      lastFlush ??= now
      if (now < retryAt || (pending.size < HISTORY_BATCH_SIZE && now - lastFlush < 3_600_000)) return 0
      // On I/O failure keep the latest batch bounded and wait another window
      // before retrying, so a full disk cannot trigger a write on every poll.
      lastFlush = now
      try {
        return flush()
      } catch (error) {
        retryAt = now + 3_600_000
        throw error
      }
    },
    history(from, to) {
      const { start, end } = timeRange(from, to)
      const rows = db || existsSync(file())
        ? open().prepare('SELECT sample FROM observations WHERE time >= ? AND time < ?').all(start, end) : []
      const samples = new Map(rows.map(({ sample }) => {
        const observation = JSON.parse(sample)
        return [observation.time, observation]
      }))
      for (const [time, sample] of pending) {
        if (start <= time && time < end) samples.set(time, sample)
      }
      return [...samples.values()].sort((left, right) => left.time - right.time)
    },
    close() {
      try {
        return flush()
      } finally {
        db?.close()
      }
    },
  }
}
