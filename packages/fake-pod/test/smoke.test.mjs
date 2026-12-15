import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const server = fileURLToPath(new URL('../server.mjs', import.meta.url))
const freshnessMs = 15 * 60_000

function fixture(name) {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'))
}

async function boot(t, scenario) {
  const startedAt = Date.now()
  const child = spawn(process.execPath, [server, '--port', '0', '--scenario', scenario], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const closed = once(child, 'close')
  t.after(async () => {
    child.kill()
    await closed
  })

  let stderr = ''
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk })
  const lines = createInterface({ input: child.stdout })
  const [line] = await Promise.race([
    once(lines, 'line', { signal: AbortSignal.timeout(5_000) }),
    closed.then(([code, signal]) => {
      throw new Error(`Fake Pod exited before listening (${code ?? signal}). ${stderr}`)
    }),
  ])
  const ready = JSON.parse(line)
  assert.equal(ready.event, 'fake_pod_listening')
  assert.equal(ready.level, 'info')
  assert.equal(ready.host, '127.0.0.1')
  assert.equal(ready.scenario, scenario)
  assert.ok(Number.isInteger(ready.port) && ready.port > 0)

  const request = (route, options) => fetch(`http://127.0.0.1:${ready.port}${route}`, {
    ...options,
    signal: AbortSignal.timeout(5_000),
  })
  return { startedAt, request }
}

async function getJson(request, route) {
  const response = await request(route, { headers: { 'Mode-source': '5' } })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^application\/json\b/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return response.json()
}

test('normal boots on loopback and serves the seven fixture routes', async (t) => {
  const { request, startedAt } = await boot(t, 'normal')
  const current = await getJson(request, '/api/installer-data')
  const observedAt = current.data.snapshot.TS
  assert.ok(Number.isInteger(observedAt) && observedAt >= startedAt && observedAt <= Date.now())

  const expected = fixture('open-snapshot')
  Object.assign(expected.data.snapshot, {
    TS: observedAt, CALL: 0, DF1: 0, DF2: 0, P1: 1, P2: 0,
  })
  assert.deepEqual(current, expected)
  assert.deepEqual(await getJson(request, '/api/installer-data'), expected)

  for (const [route, name] of [
    ['/api/properties', 'open-properties'],
    ['/get-system-profile', 'system-profile'],
    ['/get-software-status', 'software-status'],
  ]) {
    assert.deepEqual(await getJson(request, route), fixture(name))
  }

  for (const [route, expectedText] of [
    ['/', /href="\/user\/pod-status"/],
    ['/user/pod-status', /Thermal Battery<\/dt><dd>32%/],
    ['/user/data', /Energy Usage Reports/],
  ]) {
    const response = await request(route)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^text\/html\b/)
    const body = await response.text()
    assert.match(body, /Synthetic Harvest Pod fixture/)
    assert.match(body, expectedText)
    if (route === '/user/pod-status') assert.ok(body.includes(new Date(observedAt).toISOString()))
  }

  for (const route of ['/user/status', '/system-timezone', '/charging-evaluator', '/restart-harvester']) {
    const response = await request(route)
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { error: 'Fixture route not found' })
  }

  for (const route of ['/api/properties', '/api/installer-login']) {
    const response = await request(route, { method: 'POST' })
    assert.equal(response.status, 405)
    assert.equal(response.headers.get('allow'), 'GET')
    assert.deepEqual(await response.json(), { error: 'Method not allowed' })
  }
})

test('stale holds an observation beyond the freshness limit', async (t) => {
  const { request, startedAt } = await boot(t, 'stale')
  const { data: { snapshot } } = await getJson(request, '/api/installer-data')
  assert.ok(Number.isInteger(snapshot.TS) && startedAt - snapshot.TS > freshnessMs)
  assert.equal(snapshot.CALL, 0)
  assert.equal(snapshot.DF1, 0)
  assert.equal((await getJson(request, '/api/installer-data')).data.snapshot.TS, snapshot.TS)
})

test('heat-call shows a demand and a running heat pump with zero domestic flow', async (t) => {
  const { request } = await boot(t, 'heat-call')
  const { data: { snapshot, thermostat_call_mapping: calls } } = await getJson(request, '/api/installer-data')
  assert.equal(calls[snapshot.CALL], 'HEAT')
  assert.equal(snapshot.P1, fixture('open-snapshot').data.snapshot.P1)
  assert.equal(snapshot.DF1, 0)
  assert.ok(snapshot.DF2 > 0)
})

test('shower-event shows domestic flow with heat call off', async (t) => {
  const { request } = await boot(t, 'shower-event')
  const { data: { snapshot, thermostat_call_mapping: calls } } = await getJson(request, '/api/installer-data')
  assert.equal(snapshot.DF1, 1.7)
  assert.equal(calls[snapshot.CALL], 'OFF')
  assert.equal(snapshot.DF2, 0)
  assert.equal(snapshot.P1, 1)
})

test('invalid command-line input fails without echoing its value', () => {
  const result = spawnSync(process.execPath, [server, '--scenario', 'unrecognized-input'], {
    encoding: 'utf8',
    timeout: 5_000,
  })
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  const error = JSON.parse(result.stderr)
  assert.equal(error.event, 'fake_pod_invalid_arguments')
  assert.equal(error.level, 'error')
  assert.doesNotMatch(result.stderr, /unrecognized-input/)
})
