import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fake, fixtureTime, iso, scratch } from './support.mjs'

// Each call uses a new process. Synchronize startup so module loading can't
// mask simultaneous claims. Only the five-minute clock is simulated.
async function reader(t) {
  const child = fork(new URL('./fixtures/pod-reader.mjs', import.meta.url))
  t.after(() => child.kill())
  assert.equal((await once(child, 'message'))[0], 'ready')
  return { child, async run(input) {
    const reply = once(child, 'message')
    child.send(input)
    return (await reply)[0]
  } }
}

test('preview and bridge race, reuse only fresh matching data and batch schedule demand', async t => {
  const storagePath = scratch(t)
  const { host, pod } = await fake(t, { now: () => fixtureTime })
  const arrivals = []
  pod.server.on('request', () => arrivals.push(performance.now()))
  const input = { host, storagePath, time: fixtureTime }
  const [ui, bridge] = await Promise.all([reader(t), reader(t)])
  const results = await Promise.all([ui.run({ ...input, role: 'preview' }), bridge.run(input)])
  assert.deepEqual(results.map(r => r.failure?.code ?? r.meta.status).sort(), ['busy', 'fresh'])
  assert.equal(pod.requests.length, 4)
  const check = async overrides => (await reader(t)).run({ ...input, ...overrides })
  const cached = await check({ host: 'http://' + host + '/', time: fixtureTime + 299999 })
  assert.equal(cached.meta.observedAt, iso(fixtureTime))
  assert.equal(cached.meta.ageSeconds, 299)
  assert.deepEqual(cached.plans, [null, null])
  assert.equal((await check({ host: 'pod.local', role: 'preview' })).failure.code, 'busy')
  assert.equal(pod.requests.length, 4)
  input.time += 300000
  const next = await check({})
  assert.deepEqual(next.plans, ['Example TOU', 'Example TOU'])
  assert.equal(pod.requests.length, 9)
  assert.equal(pod.requests.at(-1).path, '/charging-evaluator')
  assert.ok(pod.requests.every(r => r.method === 'GET'))
  const gaps = arrivals.slice(1).map((time, index) => time - arrivals[index]).filter((_, index) => index !== 3)
  t.diagnostic('Minimum within-cycle arrival gap in ms ' + Math.min(...gaps))
  assert.ok(Math.min(...gaps) >= 990)
  const path = join(storagePath, 'homebridge-harvest-pod', 'spacing.db')
  assert.equal(statSync(path).mode & 0o077, 0)
  assert.ok(!readFileSync(path).includes(host))

  input.time += 300000
  pod.drop(true)
  assert.equal((await check({ role: 'preview' })).failure.code, 'api_drift')
  assert.equal((await check({ time: input.time + 299999 })).failure.code, 'busy')
  assert.equal(pod.requests.length, 10)
  pod.drop(false)
  input.time += 300000
  assert.equal((await check({})).meta.ageSeconds, 900)
  assert.equal((await check({ time: input.time + 1, role: 'preview' })).failure.code, 'busy')
  assert.equal(pod.requests.length, 14)
})

test('killing a reader mid-cycle leaves the reservation intact', async t => {
  const { host, pod } = await fake(t)
  const input = { host, storagePath: scratch(t), time: fixtureTime }
  const { child } = await reader(t)
  const request = once(pod.server, 'request')
  child.send(input)
  await request
  const exit = once(child, 'exit')
  child.kill('SIGKILL')
  await exit
  const retry = await (await reader(t)).run({ ...input, role: 'preview', time: fixtureTime + 299999 })
  assert.equal(retry.failure.code, 'busy')
  assert.equal(pod.requests.length, 1)
})
