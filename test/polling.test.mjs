import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { startPolling } from '../packages/homebridge/index.mjs'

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
