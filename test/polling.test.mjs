import assert from 'node:assert/strict'
import test from 'node:test'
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
  t.mock.timers.tick(5000)
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(update.mock.callCount(), 0)
})
