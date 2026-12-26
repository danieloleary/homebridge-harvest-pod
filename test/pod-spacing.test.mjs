import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { transportFor } from '../packages/core/index.mjs'
import { fake, fixtureTime, iso, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

// Each call uses a new process. Only the five-minute clock is simulated.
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

  // The first request proves the reservation committed. Hold its response
  // until the bridge checks the lease, before the preview can cache a sample.
  const [serve] = pod.server.listeners('request')
  pod.server.off('request', serve)
  const firstRequest = once(pod.server, 'request')
  const preview = ui.run({ ...input, role: 'preview' })
  const first = await Promise.race([firstRequest, preview])
  assert.ok(Array.isArray(first), 'Preview finished before reaching the Pod')
  pod.server.on('request', serve)
  const competing = await bridge.run(input)
  serve(...first)
  const results = [await preview, competing]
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
  input.time += 1200000
  assert.equal((await check({})).meta.ageSeconds, 1800)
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


test('a suspended Native cycle cannot continue or publish after another reader takes its lease', { timeout: testTimeout(20_000) }, async t => {
  let time = fixtureTime
  const now = () => time
  const { host, pod } = await fake(t, { now })
  for (const route of ['/api/installer-data', '/get-software-status']) {
    const storagePath = scratch(t)
    const entered = Promise.withResolvers()
    const resume = Promise.withResolvers()
    t.after(() => resume.resolve())
    const old = transportFor({ host }, { storagePath, now, request: async (url, options) => {
      const response = await fetch(url, options)
      if (url.pathname === route) {
        entered.resolve()
        await resume.promise
      }
      return response
    } })
    const suspended = old.latest()
    const rejected = assert.rejects(suspended, { code: 'busy' })
    await entered.promise
    const oldReads = pod.requests.length
    time += 300_000
    pod.observe({ TS: time, SOC: 80 })
    const current = transportFor({ host }, { storagePath, now })
    const accepted = await current.latest()
    assert.equal(accepted.time, time)
    assert.equal(accepted.ThermalBattery.equivalentGallons, 80)
    resume.resolve()
    await rejected
    assert.equal(pod.requests.length, oldReads + 4)
    const cached = transportFor({ host }, { storagePath, now })
    assert.deepEqual(await cached.latest(), accepted)
    assert.equal(pod.requests.length, oldReads + 4)
    pod.observe({ TS: time, SOC: 48.6 })
  }
})

test('missing or damaged Native spacing storage fails closed before any Pod request', async t => {
  const storagePath = scratch(t)
  const directory = join(storagePath, 'homebridge-harvest-pod')
  mkdirSync(directory)
  const path = join(directory, 'spacing.db')
  writeFileSync(path, 'fixture invalid SQLite')
  const { host, pod } = await fake(t)
  for (const path of [undefined, 'relative-storage', storagePath]) {
    const transport = transportFor({ host }, { storagePath: path, now: () => fixtureTime })
    await assert.rejects(transport.latest(), { code: 'storage_unavailable' })
  }
  assert.deepEqual(pod.requests, [])
  assert.equal(readFileSync(path, 'utf8'), 'fixture invalid SQLite')
})
