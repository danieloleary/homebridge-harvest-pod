import { createHash } from 'node:crypto'
import { closeSync, constants, existsSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { normalizeObservation, PodError } from './model.mjs'
import { volume } from '../../docs/assets/thermal.mjs'
import { MAX_HISTORY_DAYS, timeRange } from './history-range.mjs'
import { pluginStorage } from './storage.mjs'

const SAMPLE_BYTES = 4096
const RETENTION_MS = MAX_HISTORY_DAYS * 86_400_000
export const HISTORY_MAX_ROWS = MAX_HISTORY_DAYS * 288
export const HISTORY_BATCH_SIZE = 12

// Rebuild derived fields from the stored measurements. A mismatched clock,
// impossible reading or unexpected field invalidates the whole requested span.
// Never skip a broken row and estimate flow across the resulting gap.
export function decodeNativeObservation(time, row) {
  const tank = row.ThermalBattery
  const legacy = !Object.hasOwn(row, 'thermalEvidence')
  const normalized = normalizeObservation('native', {
    time, gallons: legacy ? tank.equivalentGallons : row.thermalEvidence.socGallons, capacity: tank.capacityEquivalentGallons,
    capacitySource: 'pod_properties', reserve: row.reserveEquivalentGallons,
    tankTemp: legacy ? null : row.TankTemp.fahrenheit, hotWaterTemp: legacy ? null : row.HotWaterTemp.fahrenheit,
    supplyProbe: legacy ? row.TankTemp.fahrenheit : row.thermalEvidence.T1,
    pipeProbe: legacy ? row.HotWaterTemp.fahrenheit : row.thermalEvidence.T10,
    draw: row.WaterFlow.gallonsPerMinute, call: row.HeatCall.label, watts: row.HeatPump.watts,
    circulation: row.circulationGpm, outdoor: row.outdoorF, heatOutput: row.heatOutputBtuPerHour,
    airHandler: row.airHandlerVA, cooling: row.coolingVA, firmware: row.firmware,
  })
  // Older archives stored T1/T10 under the temperature service names and
  // an uncapped SOC. Validate the original record before returning the
  // corrected view. Never rewrite or reinterpret old pipe values as T4.
  let expected = normalized
  if (legacy) {
    const { thermalEvidence, thermalNotice, estimatesPaused, ...previous } = normalized
    const capacity = volume(tank.capacityEquivalentGallons)
    const gallons = volume(tank.equivalentGallons)
    const exactPercent = capacity > 0 && gallons !== null ? Math.min(100, 100 * gallons / capacity) : null
    expected = { ...previous,
      ThermalBattery: { percent: exactPercent === null ? null : Math.round(exactPercent), exactPercent,
        equivalentGallons: gallons, capacityEquivalentGallons: capacity, capacitySource: capacity > 0 ? 'pod_properties' : null },
      TankTemp: { fahrenheit: thermalEvidence.T1 }, HotWaterTemp: { fahrenheit: thermalEvidence.T10 },
      tankGallonsAgreement: gallons === null ? 'missing' : 'single',
    }
  }
  if (!isDeepStrictEqual(row, expected)) throw new Error('Invalid Native observation')
  return normalized
}

function decode(time, encoded) {
  return decodeNativeObservation(time, JSON.parse(encoded))
}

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
    const initialize = !existsSync(path)
    // Create mode 0600 and refuse symlinks before SQLite opens the file.
    const fd = openSync(path, constants.O_NOFOLLOW | constants.O_CREAT | constants.O_RDWR, 0o600)
    closeSync(fd)
    const connection = new DatabaseSync(path, { allowExtension: false })
    try {
      connection.exec('PRAGMA busy_timeout = 1500; PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON; PRAGMA temp_store = MEMORY;')
      connection.exec('PRAGMA page_size = 4096; PRAGMA journal_mode = DELETE; PRAGMA synchronous = NORMAL; PRAGMA max_page_count = 4096;')
      if (initialize) connection.exec('CREATE TABLE IF NOT EXISTS observations (time INTEGER PRIMARY KEY, sample TEXT NOT NULL)')
      // Refuse foreign or damaged databases instead of treating them as empty.
      if (connection.prepare('PRAGMA page_size').get().page_size !== 4096 ||
          connection.prepare('PRAGMA page_count').get().page_count > 4096 ||
          connection.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') {
        throw new Error('Invalid Native history database')
      }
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
      for (const [time, sample] of pending) insert.run(time, sample)
      // Each writer enforces the same bounds, even when two bridge processes
      // share a source. Freed pages can be reused without rewriting the file.
      const latest = connection.prepare('SELECT max(time) AS time FROM observations').get().time
      connection.prepare('DELETE FROM observations WHERE time <= ?').run(latest - RETENTION_MS)
      connection.prepare('DELETE FROM observations WHERE time < (SELECT time FROM observations ORDER BY time DESC LIMIT 1 OFFSET ?)').run(HISTORY_MAX_ROWS - 1)
      connection.exec('COMMIT')
    } catch (error) {
      // A failed insert must leave the entire pending batch eligible for retry.
      if (connection.isTransaction) connection.exec('ROLLBACK')
      throw error
    }
    pending.clear()
    return 1
  }

  return {
    record(sample, now) {
      const encoded = JSON.stringify(sample)
      if (Buffer.byteLength(encoded) > SAMPLE_BYTES) {
        throw new PodError('history_unavailable', "That reading is too large for my local history.")
      }
      if (sample.time < newest || sample.time === newest && lastSample === encoded) return 0
      newest = sample.time
      lastSample = encoded
      pending.set(sample.time, encoded)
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
      try {
        // Apply both caps before filtering the requested range. A pending
        // correction replaces its disk key without consuming another slot.
        if (!db && !existsSync(file())) {
          return [...pending].filter(([time]) => time > newest - RETENTION_MS && start <= time && time < end)
            .map(([time, encoded]) => decode(time, encoded))
        }
        // Use one SQLite snapshot even if a sibling bridge commits during a
        // read. Limit keys first, then fetch only the requested payloads.
        const rows = open().prepare(`
          WITH batch AS (
            SELECT CAST(key AS INTEGER) AS time, value AS sample FROM json_each(?)
          ), retained AS (
            SELECT time FROM observations UNION SELECT time FROM batch
            ORDER BY time DESC LIMIT ?
          )
          SELECT retained.time, COALESCE(batch.sample,
            CASE WHEN length(CAST(observations.sample AS BLOB)) <= ? THEN observations.sample END
          ) AS sample
          FROM retained LEFT JOIN batch USING (time) LEFT JOIN observations USING (time)
          WHERE retained.time > (SELECT max(time) FROM retained) - ?
            AND retained.time >= ? AND retained.time < ?
          ORDER BY retained.time
        `).all(JSON.stringify(Object.fromEntries(pending)), HISTORY_MAX_ROWS, SAMPLE_BYTES, RETENTION_MS, start, end)
        return rows.map(({ time, sample }) => decode(time, sample))
      } catch {
        throw new PodError('history_unavailable', "I can't read my local Pod history.")
      }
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
