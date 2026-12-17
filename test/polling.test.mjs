import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate as nextTurn } from 'node:timers/promises'
import test from 'node:test'
import { FRESHNESS_MS, podState } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { startPolling } from '../packages/homebridge/index.mjs'
import { fixtureTime } from './support.mjs'

test('polling schema keeps the accepted range and explains the freshness gap', () => {
  const schema = JSON.parse(readFileSync(new URL('../packages/homebridge/config.schema.json', import.meta.url), 'utf8'))
  const { type, default: interval, minimum, maximum, description } = schema.schema.properties.pollIntervalSeconds
  assert.deepEqual({ type, interval, minimum, maximum }, { type: 'integer', interval: 300, minimum: 300, maximum: 3600 })
  assert.match(description, /5-minute default \(300 seconds\)/)
  assert.match(description, /more than 15 minutes past its source timestamp/)
  assert.match(description, /900 seconds or longer, HomeKit may show No Response/)
  assert.match(description, /goes stale in UTC/)
})

test('source expiry can fault HomeKit between polls at and above 900 seconds', async (t) => {
  const sampleAge = 500
  const freshThrough = FRESHNESS_MS - sampleAge
  const cases = [
    { interval: 899, steps: [[898_999, 1, 'fresh'], [899_000, 2, 'fresh']] },
    { interval: 900, steps: [[freshThrough, 1, 'fresh'], [freshThrough + 1, 1, 'stale'], [900_000, 2, 'fresh']] },
    { interval: 1800, steps: [[freshThrough, 1, 'fresh'], [freshThrough + 1, 1, 'stale'], [1_799_999, 1, 'stale'], [1_800_000, 2, 'fresh']] },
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
