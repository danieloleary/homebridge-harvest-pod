import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate as nextTurn } from 'node:timers/promises'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { startPolling } from '../packages/homebridge/index.mjs'
import { fixtureTime, iso, loggerFixture, scratch } from './support.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { pollingPreview } from '../packages/homebridge/polling.mjs'
import { previewHandler } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { testTimeout } from './timeouts.mjs'

test('polling schema keeps the accepted range and explains the freshness gap', () => {
  const schema = JSON.parse(readFileSync(new URL('../packages/homebridge/config.schema.json', import.meta.url), 'utf8'))
  const { type, default: interval, minimum, maximum, description } = schema.schema.properties.pollIntervalSeconds
  assert.deepEqual({ type, interval, minimum, maximum }, { type: 'integer', interval: 300, minimum: 300, maximum: 3600 })
  assert.match(description, /5-minute default \(300 seconds\)/)
  assert.match(description, /current up to 30 minutes past the source observation/)
  assert.match(description, /1800 seconds or longer, HomeKit may show No Response between reads/)
  assert.match(description, /source lag, read time or retry delays/i)
  assert.match(description, /goes stale in UTC/)
})

test('source expiry can fault HomeKit between polls at and above 1800 seconds', async (t) => {
  const sampleAge = 500
  const freshThrough = FRESHNESS_MS - sampleAge
  const cases = [
    { interval: 1800, steps: [[freshThrough, 1, 'fresh'], [freshThrough + 1, 1, 'stale'], [1_800_000, 2, 'fresh']] },
    { interval: 1800, steps: [[freshThrough, 1, 'fresh'], [freshThrough + 1, 1, 'stale'], [1_800_000, 2, 'fresh']] },
  ]
  for (const { interval, steps } of cases) {
    await t.test(`${interval} seconds`, async (t) => {
      t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: fixtureTime })
      const sample = (time) => mapNative({ snapshot: { TS: time, SOC: 0 } }, null)
      const latest = t.mock.fn(async () => sample(Date.now()))
      latest.mock.mockImplementationOnce(async () => sample(fixtureTime - sampleAge))
      const state = podState({ source: 'native', latest })
      const update = t.mock.fn(() => state.read().meta.status)
      t.after(startPolling(state, update, interval))
      await nextTurn()
      assert.equal(update.mock.calls.at(-1).result, 'fresh')
      let elapsed = 0
      for (const [time, polls, status] of steps) {
        t.mock.timers.tick(time - elapsed)
        await nextTurn()
        assert.equal(latest.mock.callCount(), polls)
        assert.equal(update.mock.calls.at(-1).result, status)
        assert.equal(state.read().meta.status, status)
        elapsed = time
      }
    })
  }
})

test('polling doubles after failures, caps at one hour and resets on success', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const results = ['fresh', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'stale', 'fresh']
  const refresh = t.mock.fn(async () => ({ meta: { status: results.shift() } }))
  const stop = startPolling({ refresh }, () => {})
  await Promise.resolve()
  let calls = 1
  for (const seconds of [300, 600, 1200, 2400, 3600, 3600, 300]) {
    t.mock.timers.tick(seconds * 1000 - 1)
    assert.equal(refresh.mock.callCount(), calls)
    t.mock.timers.tick(1)
    await Promise.resolve()
    assert.equal(refresh.mock.callCount(), ++calls)
  }
  stop()
  t.mock.timers.tick(3600000)
  assert.equal(refresh.mock.callCount(), calls)
})

test('scheduled polls refresh the worker logger snapshot without restarting the bridge', { timeout: testTimeout(10_000) }, async (t) => {
  for (const journal of ['DELETE', 'WAL']) {
    await t.test(journal, async (t) => {
      t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: fixtureTime })
      const { path, write } = loggerFixture(t, { rows: [{ tank: 135 }] })
      const writer = new DatabaseSync(path)
      t.after(() => writer.close())
      writer.exec(`PRAGMA journal_mode = ${journal}; PRAGMA wal_autocheckpoint = 0;`)
      const storagePath = scratch(t)
      const retained = transportFor({ dbPath: path }, { storagePath, retainSnapshot: true })
      t.after(() => retained.close())
      const direct = transportFor({ dbPath: path }, { storagePath })
      const state = podState(retained)
      const ask = askTools(state)
      let update = Promise.withResolvers()
      const stop = startPolling(state, () => update.resolve(state.read()), 300)
      t.after(stop)
      assert.equal((await update.promise).observation.TankTemp.fahrenheit, 135)

      t.mock.timers.tick(60_000)
      const observedAt = Date.now()
      write({ time: observedAt, tank: 145 }, writer)
      assert.equal((await direct.latest()).TankTemp.fahrenheit, 145)
      assert.equal(state.read().meta.observedAt, iso(fixtureTime))
      assert.equal((await ask('tank_state')).tank_temp_f, 135)

      update = Promise.withResolvers()
      t.mock.timers.tick(240_000)
      assert.equal((await update.promise).observation.TankTemp.fahrenheit, 145)
      assert.partialDeepStrictEqual(await ask('tank_state'), { tank_temp_f: 145, observedAt: iso(observedAt), ageSeconds: 240 })

      // A temperature correction is visible on the next poll, but is still
      // the same observation. WAL also exercises a checkpoint and truncation.
      write({ time: observedAt, tank: 146 }, writer)
      if (journal === 'WAL') assert.equal(writer.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy, 0)
      update = Promise.withResolvers()
      t.mock.timers.tick(300_000)
      assert.equal((await update.promise).observation.TankTemp.fahrenheit, 146)
      assert.partialDeepStrictEqual(await ask('tank_state'), { tank_temp_f: 146, observedAt: iso(observedAt), ageSeconds: 540 })
    })
  }
})

test('shutdown during a refresh cancels future work', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const refresh = t.mock.fn(async () => ({ meta: { status: 'fresh' } }))
  const update = t.mock.fn()
  const stop = startPolling({ refresh }, update, 5)
  stop()
  await Promise.resolve()
  t.mock.timers.tick(3_600_000)
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(update.mock.callCount(), 0)
})

test('a refresh rejection during shutdown cannot fault or restart the poller', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = Promise.withResolvers()
  const refresh = t.mock.fn(() => pending.promise)
  const faultPolling = t.mock.fn()
  const update = t.mock.fn()
  const stop = startPolling({ refresh, faultPolling }, update)
  stop()
  pending.reject(new Error('Synthetic refresh failure.'))
  await nextTurn()
  t.mock.timers.tick(3_600_000)
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(faultPolling.mock.callCount(), 0)
  assert.equal(update.mock.callCount(), 0)
})

test('shutdown clears the retry queued after a callback failure', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const refresh = t.mock.fn(async () => { throw new Error('Synthetic refresh failure.') })
  const faultPolling = t.mock.fn()
  const stop = startPolling({ refresh, faultPolling }, () => {})
  await nextTurn()
  assert.equal(faultPolling.mock.callCount(), 1)
  stop()
  t.mock.timers.tick(3_600_000)
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(faultPolling.mock.callCount(), 1)
})

test('an expiry failure during a slow poll shares that poll’s next attempt', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = Promise.withResolvers()
  const fresh = { meta: { status: 'fresh' } }
  const refresh = t.mock.fn(async () => fresh)
  refresh.mock.mockImplementationOnce(() => pending.promise, 1)
  const expiryDelay = t.mock.fn(() => null)
  expiryDelay.mock.mockImplementationOnce(() => 400_000)
  const checkFreshness = () => { throw new Error('Synthetic expiry failure.') }
  const faultPolling = t.mock.fn(() => { throw new Error('Synthetic log failure.') })
  const stop = startPolling({ refresh, expiryDelay, checkFreshness, faultPolling }, () => {})
  t.after(stop)
  await nextTurn()
  t.mock.timers.tick(300_000)
  assert.equal(refresh.mock.callCount(), 2)
  t.mock.timers.tick(100_000)
  assert.equal(faultPolling.mock.callCount(), 1)
  assert.deepEqual(faultPolling.mock.calls[0].arguments, ['expiry'])
  t.mock.timers.tick(3_600_000)
  assert.equal(refresh.mock.callCount(), 2)
  pending.resolve(fresh)
  await nextTurn()
  t.mock.timers.tick(299_999)
  assert.equal(refresh.mock.callCount(), 2)
  t.mock.timers.tick(1)
  assert.equal(refresh.mock.callCount(), 3)
})


test('preview timing includes source lag, read duration, base cadence and retry', async (t) => {
  const observedAt = new Date(fixtureTime).toISOString()
  const logger = loggerFixture(t)
  const preview = await previewHandler(() => fixtureTime + 240_500)({ dbPath: logger.path, pollIntervalSeconds: 660 })
  assert.equal(preview.meta.status, 'fresh')
  assert.deepEqual(preview.polling, {
    intervalSeconds: 660, sourceLagMs: 240_500, readDurationMs: 0,
    nextDelaySeconds: 660, retryDelaySeconds: 1320,
  })
  const timing = (status, seconds) => pollingPreview({ status, observedAt }, seconds, fixtureTime + 237_000, fixtureTime + 240_500)
  assert.deepEqual(timing('fresh', 660), { ...preview.polling, readDurationMs: 3500 })
  assert.deepEqual(timing('stale', 660), timing('fresh', 660))
  assert.deepEqual(timing('dead', 1800), {
    intervalSeconds: 1800, sourceLagMs: 240_500, readDurationMs: 3500,
    nextDelaySeconds: 3600, retryDelaySeconds: 3600,
  })
  const missing = await previewHandler(() => fixtureTime)({ dbPath: scratch(t) + '/absent.db' })
  assert.equal(missing.meta.status, 'unavailable')
  assert.deepEqual(missing.polling, {
    intervalSeconds: 300, sourceLagMs: null, readDurationMs: 0,
    nextDelaySeconds: 600, retryDelaySeconds: 1200,
  })
})

test('source return to fresh publication is measured under stale, expired and capped failure cadence', async (t) => {
  const cases = [
    { status: 'stale', initialAge: FRESHNESS_MS + 1, waits: [], delay: 300 },
    { status: 'dead', initialAge: 3600_000, waits: [], delay: 600 },
    { status: 'unavailable', initialAge: null, waits: [600, 1200, 2400], delay: 3600 },
  ]
  for (const { status, initialAge, waits, delay } of cases) {
    await t.test(status, async (t) => {
      t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: fixtureTime })
      const sample = time => mapNative({ snapshot: { TS: time, SOC: 0 } }, null)
      let returned = false
      const latest = t.mock.fn(async () => {
        if (!returned) return initialAge === null ? null : sample(fixtureTime - initialAge)
        const observation = sample(Date.now())
        await new Promise(resolve => setTimeout(resolve, 2000))
        return observation
      })
      const state = podState({ source: 'native', latest })
      const update = t.mock.fn(() => state.read().meta.status)
      t.after(startPolling(state, update, 300))
      await nextTurn()
      assert.equal(update.mock.calls.at(-1).result, status)
      for (const seconds of waits) {
        t.mock.timers.tick(seconds * 1000)
        await nextTurn()
        assert.equal(update.mock.calls.at(-1).result, status)
      }
      const calls = latest.mock.callCount()
      t.mock.timers.tick(1000)
      returned = true
      const returnedAt = Date.now()
      t.mock.timers.tick((delay - 1) * 1000 - 1)
      assert.equal(latest.mock.callCount(), calls)
      t.mock.timers.tick(1)
      assert.equal(latest.mock.callCount(), calls + 1)
      t.mock.timers.tick(1999)
      assert.equal(state.read().meta.status === 'fresh', false)
      t.mock.timers.tick(1)
      await nextTurn()
      assert.equal(update.mock.calls.at(-1).result, 'fresh')
      assert.equal(state.read().meta.ageSeconds, 2)
      const recoveryMs = Date.now() - returnedAt
      assert.equal(recoveryMs, (delay + 1) * 1000)
      t.diagnostic(`Source return to fresh publication: ${recoveryMs / 1000} s (including 2 s read).`)
      t.mock.timers.tick(299_999)
      assert.equal(latest.mock.callCount(), calls + 1)
      t.mock.timers.tick(1)
      assert.equal(latest.mock.callCount(), calls + 2)
      t.mock.timers.tick(2000)
      await nextTurn()
      assert.equal(update.mock.calls.at(-1).result, 'fresh')
    })
  }
})
