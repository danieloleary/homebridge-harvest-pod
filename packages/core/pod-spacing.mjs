import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'
import { freshness, podAuth, PodError } from './model.mjs'
import { decodeNativeObservation } from './native-history.mjs'
import { pluginStorage } from './storage.mjs'

const floor = 300_000
const busy = () => new PodError('busy', "I'm waiting for the next Pod check.")

// One clock per installation also covers aliases and edits in settings. Only
// the exact normalized origin can reuse a reading. Never store raw replies.
function transaction(storagePath, change) {
  let db
  try {
    const path = join(pluginStorage(storagePath), 'spacing.db')
    closeSync(openSync(path, constants.O_NOFOLLOW | constants.O_CREAT | constants.O_RDWR, 0o600))
    db = new DatabaseSync(path, { allowExtension: false })
    db.exec(`PRAGMA busy_timeout = 250;
      PRAGMA trusted_schema = OFF;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS cycle (id INTEGER PRIMARY KEY CHECK(id = 1), source TEXT,
        owner TEXT, until_ms INTEGER, sample TEXT, requested INTEGER) STRICT`)
    const row = db.prepare('SELECT * FROM cycle').get()
    const result = change(db, row)
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (error instanceof PodError) throw error
    throw new PodError('storage_unavailable', "I can't check when the Pod was last read.")
  } finally {
    db?.close()
  }
}

export function sharedNative(transport, origin, storagePath, now) {
  const source = createHash('sha256').update(origin).digest('hex')
  const update = change => transaction(storagePath, change)
  let sample
  // A question records demand for the next cycle. It cannot open a socket.
  async function settingsFor(cycle) {
    if (cycle && freshness(cycle.observation, now()).status === 'fresh') {
      update(db => db.prepare('UPDATE cycle SET requested = 1 WHERE source = ?').run(source))
      if (cycle.settings) return cycle.settings
    }
    return { ratePlan: null, intervals: null, reserve: null }
  }
  return {
    source: 'native',
    sharedCycle: true,
    metadata: () => sample?.metadata ?? null,
    software: () => sample?.software ?? null,
    async latest() {
      const owner = randomUUID()
      sample = null
      // Commit before sending anything. Failure or process death must never
      // roll back the reservation or leave an older success available.
      const claim = update((db, row) => {
        const time = now()
        if (row && time < row.until_ms) {
          if (row.source !== source || !row.sample) throw busy()
          const cached = JSON.parse(row.sample)
          if (freshness(cached.observation, time).status !== 'fresh') throw busy()
          cached.observation = decodeNativeObservation(cached.observation.time, cached.observation)
          return { cached }
        }
        db.prepare('INSERT OR REPLACE INTO cycle VALUES (1, ?, ?, ?, NULL, 0)').run(source, owner, time + floor)
        return { schedule: row?.source === source && row.requested }
      })
      if (claim.cached) {
        sample = claim.cached
        return sample.observation
      }

      // Fence a suspended reader before it can continue a superseded cycle.
      // No SQLite transaction spans an HTTP request or a timer.
      let first = true
      async function beforeRead() {
        if (!first) await wait(1000)
        first = false
        update((db, row) => {
          if (row?.owner !== owner) throw busy()
          db.prepare('UPDATE cycle SET until_ms = max(until_ms, ?)').run(now() + floor)
        })
      }
      const observation = await transport.latest(beforeRead)
      const settings = claim.schedule && freshness(observation, now()).status === 'fresh'
        ? await transport.settings(beforeRead).catch(error => {
          if (Object.hasOwn(podAuth, error.code)) throw error
          return null
        }) : null
      const result = { observation, metadata: transport.metadata(), software: transport.software(), settings }
      update((db, row) => {
        // The final response can arrive after another process has claimed the cycle.
        if (row?.owner !== owner) throw busy()
        // Never let a future timestamp become credible just by waiting.
        if (freshness(observation, now()).status === 'fresh') {
          db.prepare('UPDATE cycle SET sample = ?').run(JSON.stringify(result))
        }
      })
      sample = result
      return observation
    },
    settings: () => settingsFor(sample),
    settingsForCycle: () => settingsFor.bind(null, sample),
  }
}
