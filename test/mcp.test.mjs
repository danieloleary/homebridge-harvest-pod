import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { syntheticLabel } from '../packages/fake-pod/server.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import plugin from '../packages/homebridge/package.json' with { type: 'json' }
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { sustainedDrawRows } from './fixtures/brain.mjs'
import { fake, fixtureTime, iso, loggerFixture, repo, scratch } from './support.mjs'

test('MCP lists the 10 original Ask tools and three additions with catalog utterances and read-only hints', () => {
  const catalog = readFileSync(join(repo, 'docs', 'HARVEST-POD-MCP-CATALOG.md'), 'utf8')
  const expected = [...catalog.matchAll(/^\| (".*") \| (\w+) \|$/gm)].slice(0, 13)
  assert.equal(expected.length, 13)
  assert.deepEqual(toolDefinitions.slice(0, 10).map(({ name }) => name), [
    'tank_state', 'hot_water_now', 'heat_pump_state', 'house_calls', 'last_night_recovery',
    'energy_report', 'cost_truth', 'flow_events', 'schedule_read', 'system_health',
  ])
  assert.deepEqual(toolDefinitions.map(({ name }) => name), expected.map(([, , name]) => name))
  for (const [index, [, phrases]] of expected.entries()) {
    const utterances = [...phrases.matchAll(/"([^"]+)"/g)].map(([, question]) => question)
    const tool = toolDefinitions[index]
    assert.deepEqual(tool._meta['harvest/utterances'], utterances)
    assert.ok(utterances.every((question) => tool.description.includes(question)))
    assert.equal(tool.annotations.readOnlyHint, true)
  }
})

test('authenticated native Ask cases cover tank, water, heat pump, calls, schedule limits, and health', async (t) => {
  let clock = fixtureTime
  const { host, pod } = await fake(t, { authenticated: true, scenario: 'heat-call', now: () => clock })
  const state = podState(transportFor({ host, labelPassword: syntheticLabel }), { now: () => clock })
  const ask = askTools(state, { now: () => clock })
  await state.refresh()
  const tank = await ask('tank_state', { plannedGallons: 30 })
  assert.equal(tank.percent, 32)
  assert.equal(tank.equivalentGallons, 48.6)
  assert.match(tank.sentence, /covers your planned/)
  const water = await ask('hot_water_now')
  assert.equal(water.temperatureF, 120.1)
  assert.equal(water.active, false)
  assert.equal(water.gallonsPerMinute, 0)
  assert.equal((await ask('heat_pump_state')).running, true)
  assert.equal((await ask('house_calls')).heatRequested, true)
  const schedule = await ask('schedule_read')
  assert.equal(schedule.ratePlan, 'Example TOU')
  assert.equal(schedule.reserve, null)
  assert.equal(schedule.intervals, null)
  assert.equal((await ask('system_health')).firmwareKnown, true)
  pod.firmware('9.9.9')
  await state.refresh()
  assert.equal((await ask('system_health')).firmwareKnown, false)
  clock += FRESHNESS_MS + 1
  assert.equal((await ask('tank_state')).status, 'stale')
  assert.equal((await ask('flow_events', { from: iso(fixtureTime), to: iso(clock) })).reason, 'logger_history_required')
  assert.equal((await ask('energy_report', { from: iso(fixtureTime), to: iso(clock) })).reason, 'vendor_report_contract_uncaptured')
})

test('logger Ask estimates draws and runtime and does not fill unobserved gaps', async (t) => {
  const minute = 60_000
  const from = iso(fixtureTime)
  const to = iso(fixtureTime + 22 * minute)
  const { path } = loggerFixture(t, { rows: [
    { draw: 1.5, power: 500 },
    { time: fixtureTime + minute, draw: 1.5, power: 550 },
    { time: fixtureTime + 2 * minute, draw: 0, power: 0 },
    { time: fixtureTime + 21 * minute, draw: 0.4, power: 0 },
  ] })
  const clock = Date.parse(to)
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  const ask = askTools(state, { now: () => clock })
  await state.refresh()
  const flow = await ask('flow_events', { from, to })
  assert.equal(flow.events.length, 2)
  assert.equal(flow.events[0].gallons, 3)
  assert.equal(flow.events[0].seconds, 120)
  assert.equal(flow.events[1].partial, true)
  assert.equal(flow.events[1].gallons, null)
  assert.deepEqual((await ask('heat_pump_state', { from, to })).runtime, { coveredSeconds: 120, runtimeSeconds: 120 })
  assert.equal((await ask('system_health')).podReachable, null)
  await assert.rejects(ask('flow_events', { from: 'yesterday', to }), { code: 'invalid_range' })
})

test('recovery and priced electricity use paired evidence with observation age and coverage', async (t) => {
  const evidencePath = join(scratch(t), 'synthetic-analysis.json')
  const from = iso(fixtureTime)
  const end = iso(fixtureTime + 30 * 60_000)
  const to = iso(fixtureTime + 60 * 60_000)
  const now = () => Date.parse(to)
  writeFileSync(evidencePath, JSON.stringify({
    currency: 'USD',
    recovery: [{ date: '2026-01-01', room: 'Room A', observedAt: from, actualF: 67, targetF: 69 }],
    heatingIntervals: [{ from, to: end, kwh: 2, ratePerKwh: 0.4, window: 'Peak' }],
  }))
  const state = podState({ source: 'logger-db' }, { now })
  const ask = askTools(state, { now, evidencePath })
  const recovery = await ask('last_night_recovery', { date: '2026-01-01' })
  assert.equal(recovery.rooms[0].differenceF, -2)
  assert.equal(recovery.rooms[0].metTarget, false)
  assert.equal(recovery.rooms[0].ageSeconds, 3600)
  const cost = await ask('cost_truth', { from, to })
  assert.equal(cost.cost, 0.8)
  assert.equal(cost.coveredSeconds, 1800)
  assert.equal(cost.requestedSeconds, 3600)
  assert.equal((await ask('last_night_recovery', { date: '2026-01-02' })).availability, 'unavailable')
  assert.equal((await askTools(state)('cost_truth', { from, to })).reason, 'no_priced_heating_intervals')
})

test('local Streamable HTTP authenticates an SDK client and all four answers match the HTTP state and sentences', async (t) => {
  let clock = fixtureTime
  const { path } = loggerFixture(t, { rows: sustainedDrawRows })
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const server = localHttpServer(state, { listenerPort: 0, agentToken: key, plannedGallons: 30 })
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const headers = { Authorization: `Bearer ${key}` }
  const icon = await fetch(`${base}/homebridge-harvest-pod.png`)
  assert.equal(icon.status, 200)
  assert.equal(icon.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await icon.arrayBuffer()), readFileSync(
    join(repo, 'packages', 'homebridge', 'homebridge-ui', 'public', 'homebridge-harvest-pod.png'),
  ))
  assert.equal((await fetch(`${base}/state.json`)).status, 401)
  assert.equal((await fetch(`${base}/sentence`)).status, 401)
  assert.equal((await fetch(`${base}/tank.json`, { headers: { ...headers, Origin: 'https://example.invalid' } })).status, 403)
  const client = new Client({ name: 'local-test', version: '0.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } })
  await client.connect(transport)
  t.after(() => client.close())
  assert.equal(client.getServerVersion()?.version, plugin.version)
  const listing = await client.listTools()
  assert.equal(listing.tools.length, 13)
  const read = async (route) => {
    const response = await fetch(`${base}${route}`, { headers })
    assert.equal(response.status, 200)
    return response.json()
  }
  const snapshot = await read('/state.json')
  assert.deepEqual(await read('/state'), snapshot)
  const siri = await read('/tank.json')
  assert.equal(siri.sentence, snapshot.answers.tank_state.sentence)
  assert.equal((await read('/sentence')).sentence, siri.sentence)
  assert.match(siri.sentence, /covers your planned hot water/)
  assert.equal(siri.tank_charge_pct, 50)
  assert.equal(siri.tank_gal, 110)
  assert.equal(siri.tank_temp_f, 140)
  assert.equal(siri.hot_water_temp_f, 118)
  assert.equal((await fetch(`${base}/sentence?question=unknown`, { headers })).status, 400)

  const planned = await client.callTool({ name: 'tank_state', arguments: { plannedGallons: 120 } })
  assert.match(planned.structuredContent.sentence, /planned hot water use is above the current reading/)
  const water = await client.callTool({ name: 'hot_water_now' })
  assert.deepEqual(water.structuredContent.shower_in_progress, snapshot.answers.shower_in_progress)

  for (const status of ['fresh', 'stale']) {
    const { meta, answers } = await read('/state.json')
    assert.equal(meta.status, status)
    for (const [question, answer] of Object.entries(answers)) {
      const response = await client.callTool({ name: question })
      assert.equal(response.isError, false)
      const { instruments: _instruments, ...content } = response.structuredContent
      assert.deepEqual(content, { ...meta, ...answer })
      assert.deepEqual(await read(`/sentence?question=${question}`), { ...meta, question, sentence: answer.sentence })
    }
    clock += FRESHNESS_MS + 60_000
  }
  assert.equal((await client.callTool({ name: 'set_reserve' })).isError, true)
})
