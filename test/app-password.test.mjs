import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { nextPollInterval } from '../packages/homebridge/polling.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { fake, fixtureTime, iso, loggerFixture, toolArguments } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const password = 'test-app-password-fixture'
const settings = { podUsername: 'FixturePod', podAppPassword: password }
const now = () => fixtureTime
const routes = ['/api/installer-data', '/api/properties', '/get-system-profile', '/get-software-status']
const paths = pod => pod.requests.map(request => request.path)
const clean = data => assert.equal(/test-app-password-fixture|fixture-session-/.test(JSON.stringify(data)), false)
const options = { timeout: testTimeout(10_000) }

test('a private session survives repeated polls and renews once after expiry', options, async t => {
  const { host, pod } = await fake(t, { auth: true, now })
  const events = []
  const onEvent = (...event) => events.push(event)
  const state = podState(transportFor({ host, ...settings }, { now, onEvent }), { now, onEvent })
  const readings = []
  for (let i = 0; i < 3; i++) readings.push(await state.refresh())
  assert.deepEqual(paths(pod), ['/login', ...routes, ...routes, ...routes])
  assert.ok(readings.every(r => r.meta.status === 'fresh' && r.meta.observedAt === iso(fixtureTime)))
  pod.expire()
  readings.push(await state.refresh())
  assert.deepEqual(paths(pod).slice(-6), [routes[0], '/login', ...routes])
  assert.equal(readings.at(-1).meta.status, 'fresh')
  assert.equal(events.filter(event => event[1] === 'pod_login').length, 2)
  clean([events, readings, pod.requests])
})

for (const route of routes) {
  test('a second challenge withdraws coverage at ' + route, options, async t => {
    const { host, pod } = await fake(t, { auth: true, now })
    const state = podState(transportFor({ host, ...settings }), { now })
    assert.equal((await state.refresh()).meta.status, 'fresh')
    pod.deny(route)
    const reading = await state.refresh()
    assert.deepEqual(paths(pod).slice(5), [...routes.slice(0, routes.indexOf(route) + 1), '/login', route])
    assert.equal(reading.meta.status, 'unavailable')
    assert.equal(reading.failure.code, 'pod_login_refused')
    assert.equal(reading.failure.message, 'The Pod refused the login or session.')
    assert.equal(reading.observation, null)
    assert.equal(siriState(reading).tank_charge_pct, null)
    clean(reading)
  })
}

for (const missing of [false, true]) {
  test((missing ? 'missing app password' : 'refused login') + ' backs off and resets after recovery', options, async t => {
    const { host, pod } = await fake(t, { auth: true, now })
    const events = []
    const onEvent = (...event) => events.push(event)
    const config = missing ? { host } : { host, ...settings }
    const state = podState(transportFor(config, { onEvent }), { now, onEvent })
    const ask = askTools(state, { now })
    const code = missing ? 'pod_login_required' : 'pod_login_refused'
    const expected = missing ? '/api/installer-data' : '/login'
    pod.refuseLogin(true)
    let delay = 300
    const delays = [delay]
    for (let i = 0; i < 5; i++) {
      const reading = await state.refresh()
      assert.equal(reading.failure.code, code)
      assert.equal(reading.meta.status, 'unavailable')
      assert.equal(reading.observation, null)
      delay = nextPollInterval(reading.meta.status, 300, delay)
      delays.push(delay)
    }
    assert.deepEqual(paths(pod), Array(5).fill(expected))
    assert.equal(events.filter(e => e[1] === 'poll_failure').length, 5)
    const validator = new AjvJsonSchemaValidator()
    const range = { from: iso(fixtureTime - 60_000), to: iso(fixtureTime) }
    for (const tool of toolDefinitions) {
      const result = await ask(tool.name, toolArguments(tool.inputSchema, range))
      clean(result)
      const check = validator.getValidator(tool.outputSchema)(result)
      assert.ok(check.valid, tool.name + ' ' + check.errorMessage)
      if (['glance', 'tank_state', 'system_health'].includes(tool.name)) {
        assert.equal(result.availability, 'unavailable')
        assert.equal(result.reason, code)
        assert.match(result.fix, /Harv's settings/)
        assert.equal(result.headline.percent, null)
        assert.match(result.sentence, missing ? /app password/ : /refused the login or session/)
        if (!missing) assert.match(result.fix, /username.*HARVEST_POD_APP_PASSWORD overrides/)
      }
      if (tool.name === 'selftest') assert.equal(result.checks[0].reason, code)
    }
    assert.equal(paths(pod).length, 5)
    for (const name of ['guests_tonight', 'laundry_ok']) {
      const answer = await ask(name)
      assert.equal(answer.reason, 'input_needed')
      assert.equal(answer.caveats[0].reason, 'input_needed')
      assert.ok(answer.caveats.some(caveat => caveat.reason === code))
      assert.match(answer.sentence, /^How many/)
    }
    pod.refuseLogin(false)
    const recovered = missing
      ? await podState(transportFor({ host, ...settings }), { now }).refresh()
      : await state.refresh()
    assert.equal(recovered.meta.status, 'fresh')
    delays.push(nextPollInterval(recovered.meta.status, 300, delay))
    assert.deepEqual(delays, [300, 600, 1200, 2400, 3600, 3600, 300])
    t.diagnostic(code + ' seconds ' + delays.join(' → '))
    clean([events, recovered, pod.requests])
  })
}

test('the headless override wins only for native reads', options, async t => {
  const { host, pod } = await fake(t, { auth: true, now })
  process.env.HARVEST_POD_APP_PASSWORD = password
  t.after(() => { delete process.env.HARVEST_POD_APP_PASSWORD })
  const native = transportFor({ host, podUsername: 'FixturePod', podAppPassword: 'wrong' })
  assert.equal((await native.latest()).time, fixtureTime)
  const logger = loggerFixture(t)
  const db = transportFor({ host, dbPath: logger.path, ...settings })
  assert.equal((await db.latest()).time, fixtureTime)
  assert.deepEqual(paths(pod), ['/login', ...routes])
})

test('a newer logger auth failure suppresses old readings and never echoes the database error', async t => {
  const logger = loggerFixture(t)
  const db = new DatabaseSync(logger.path)
  t.after(() => db.close())
  db.exec('CREATE TABLE failures (timestamp TEXT, error TEXT)')
  const state = podState(transportFor({ dbPath: logger.path }), { now })
  assert.equal((await state.refresh()).meta.status, 'fresh')
  for (const code of ['pod_login_required', 'pod_login_refused']) {
    db.prepare('INSERT INTO failures VALUES (?, ?)').run(iso(fixtureTime + 1000), code + ' ' + password)
    const reading = await state.refresh()
    assert.equal(reading.observation, null)
    assert.equal(reading.failure.code, code)
    const answer = await askTools(state)('tank_state')
    assert.equal(answer.reason, code)
    assert.match(answer.fix, /logger/)
    assert.match(answer.fix, /username and app password/)
    assert.doesNotMatch(answer.fix, /HARVEST_POD_APP_PASSWORD/)
    if (code === 'pod_login_refused') assert.match(answer.sentence, /refused the login or session/)
    clean([reading, answer])
    db.exec('DELETE FROM failures')
  }
  logger.write({ time: fixtureTime + 2000 })
  assert.equal((await state.refresh()).meta.status, 'fresh')
})

test('login stays on the Pod origin and reflected secrets never become rate plans', async () => {
  const replies = [password, 'fixture-session-1', 'Example TOU']
  const request = async (url, options) => {
    if (url.pathname === '/login') {
      assert.equal(options.redirect, 'manual')
      return new Response(null, { status: 302, headers: { 'Set-Cookie': 'session=fixture-session-1; Path=/' } })
    }
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Cookie === 'session=fixture-session-1', true)
    return Response.json({ value: replies.shift() })
  }
  const client = transportFor({ host: 'pod.local', ...settings }, { request })
  assert.equal((await client.settings()).ratePlan, null)
  assert.equal((await client.settings()).ratePlan, null)
  assert.equal((await client.settings()).ratePlan, 'Example TOU')
})

test('login failures distinguish timeout, refusal and drift without disclosing request data', async () => {
  for (const [code, request] of [
    ['network_error', () => { throw new DOMException(password, 'TimeoutError') }],
    ['network_error', () => { throw new Error(password) }],
    ['pod_login_refused', () => new Response(password, { status: 401 })],
    ['api_drift', () => new Response(password)],
    ['api_drift', () => new Response(password, { status: 503 })],
    ['api_drift', () => new Response(password, { headers: { 'Set-Cookie': 'session=' } })],
  ]) {
    const transport = transportFor({ host: 'pod.local', ...settings }, { request })
    await assert.rejects(transport.latest(), error => {
      clean([error.message, error.stack, error.cause])
      return error.code === code
    })
  }
})
