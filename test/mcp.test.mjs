import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { FRESHNESS_MS, PodError, podState, transportFor } from '../packages/core/index.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import plugin from '../packages/homebridge/package.json' with { type: 'json' }
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { toolError } from '../packages/mcp/tools.mjs'
import { normalizeObservation } from '../packages/core/model.mjs'
import { spokenTemperature } from '../packages/core/speech.mjs'
import { costSentence } from '../packages/mcp/sentences.mjs'
import { familyCapacitySentence, familyForecastSentence, familyRows, familyTime, midCharge,
  minute, sampledEvening } from './fixtures/brain.mjs'
import { fake, fixtureTime, iso, loggerFixture, repo, scratch, toolArguments } from './support.mjs'

test('MCP lists the 10 original Ask tools and thirteen additions with catalog utterances and read-only hints', () => {
  const catalog = readFileSync(join(repo, 'docs', 'HARVEST-POD-MCP-CATALOG.md'), 'utf8')
  const expected = [...catalog.matchAll(/^\| (".*") \| (\w+) \|$/gm)].slice(0, 23)
  assert.equal(expected.length, 23)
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

function assertSpoken({ sentence, availability }, context) {
  assert.match(sentence, /^[A-Z].*[.!?]$/, context)
  assert.ok(sentence.length <= 900, `${context}: reply is too long for Siri`)
  assert.doesNotMatch(sentence, /[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u20E3]/u, context)
  for (const line of sentence.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    assert.match(line, /\b(?:I|me|my|we|our)\b/i, `${context}: ${line}`)
    assert.ok(line.split(/\s+/).length <= 32, `${context}: sentence is too long: ${line}`)
  }
  assert.doesNotMatch(sentence, /\d+\.\d{3}|\d[eE][+-]\d|\b(?:NaN|Infinity|null|undefined|telemetry|gpm)\b|couldn't get that answer/i, context)
  for (const [, seconds] of sentence.matchAll(/(\d+(?:\.\d+)?) seconds?\b/g)) {
    assert.ok(Number(seconds) < 3600, context)
  }
  if (availability === 'unavailable') {
    assert.match(sentence, /\b(?:need|without|stale|expired|because|haven't checked|already open|too much history|overlap|don't have|can't (?:read|see|reach)|couldn't (?:read|reach))\b/i, context)
  }
}

test('every catalog tool gives Harv a top-level sentence with or without fresh readings', async (t) => {
  let clock = fixtureTime
  const now = () => clock
  const { host } = await fake(t, { scenario: 'heat-call', now })
  const state = podState(transportFor({ host }), { now })
  const ask = askTools(state, { now })
  const range = { from: iso(fixtureTime - minute), to: iso(fixtureTime) }
  for (const status of ['unavailable', 'fresh', 'stale']) {
    if (status === 'fresh') await state.refresh()
    if (status === 'stale') clock += 31 * minute
    assert.equal(state.read().meta.status, status)
    const openings = new Set()
    for (const { name, inputSchema } of toolDefinitions) {
      const args = toolArguments(inputSchema, range)
      const result = await ask(name, args)
      if (name === 'guests_tonight') assert.equal(result.showers, 2)
      if (name === 'laundry_ok') assert.equal(result.planned_gal, 5)
      if (name === 'leak_watch') assert.partialDeepStrictEqual(result, range)
      const context = `${name} (${status})`
      assert.notEqual(result.reason, 'unknown_tool', context)
      assertSpoken(result, context)
      openings.add(result.sentence.split(/\s+/).slice(0, 3).join(' '))
      if (status === 'stale' && ['hot_water_now', 'heat_pump_state', 'house_calls', 'system_health'].includes(name)) {
        assert.match(result.sentence, /31 minutes old/, context)
        assert.match(result.sentence, /stale/, context)
      }
    }
    if (status === 'fresh') assert.ok(openings.size >= 13, [...openings].join(' | '))
  }
})

test('schedule_read describes both refill measures and their shared day count in the tool schema', () => {
  const { properties } = toolDefinitions.find(tool => tool.name === 'schedule_read').outputSchema
  const starts = properties.learned.anyOf[0].properties
  const windows = properties.learned_schedule.properties
  assert.match(starts.refill_window.description, /first refill start hour/)
  assert.match(windows.refill_window.description, /sustained refill window/)
  assert.match(starts.covered_days.description, /complete_days/)
  assert.match(windows.complete_days.description, /covered_days/)
})

test('Harv is quietly proud when full and gentle when the reserve is all that is left', async (t) => {
  let clock = fixtureTime
  const now = () => clock
  const { path, write } = loggerFixture(t, { rows: [
    { charge: 100, gallons: 218.9, tank: 145, mixed: 118, power: 0 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  const ask = askTools(state, { now })
  await state.refresh()
  const full = await ask('tank_state')
  assertSpoken(full, 'full tank state')
  assert.match(full.sentence, /^I'm comfortably full at 100 percent, about 219 gallons of hot water at 110 degrees Fahrenheit/)
  assert.partialDeepStrictEqual(full, {
    status: 'fresh', observedAt: iso(clock), percent: 100, equivalentGallons: 218.9,
    reserve_gal: 60, gallons_above_reserve: 158.9,
  })

  clock += 5 * minute
  write({ time: clock, charge: 10, gallons: 20, tank: 145, mixed: 118, power: 0 })
  await state.refresh()
  const low = await ask('tank_state')
  assertSpoken(low, 'low tank state')
  assert.match(low.sentence, /I estimate 0 gallons above the assumed reserve of 60 gallons. I'd be careful with hot water./)
  assert.partialDeepStrictEqual(low, {
    status: 'fresh', observedAt: iso(clock), percent: 9.1, equivalentGallons: 20,
    gallons_above_reserve: 0,
  })

  clock += 31 * minute
  const stale = await ask('tank_state')
  assertSpoken(stale, 'stale tank state')
  assert.match(stale.sentence, /My last Thermal Battery reading is stale. I was at 9 percent, about 20 gallons of hot water at 110 degrees Fahrenheit, 31 minutes ago./)
  assert.partialDeepStrictEqual(stale, {
    status: 'stale', ageSeconds: 1860, observedAt: low.observedAt,
    percent: 9.1, equivalentGallons: 20, gallons_above_reserve: null,
  })
})

test('hot_water_now distinguishes a delivery measurement without flow from an entirely unknown reading', async () => {
  let clock = fixtureTime
  const now = () => clock
  let hotWaterTemp = 121
  let draw = null
  // Supply a measured delivery temperature at the shared model boundary.
  // Neither T1 nor T10 establishes a fixture temperature.
  const state = podState({
    source: 'native',
    latest: async () => normalizeObservation('native', { time: clock, hotWaterTemp, draw, watts: 0,
      gallons: 100, capacity: 200, capacitySource: 'pod_properties' }),
  }, { now })
  const ask = askTools(state, { now })
  await state.refresh()
  const measured = await ask('hot_water_now')
  assert.partialDeepStrictEqual(measured, {
    availability: 'available', temperatureF: 121, gallonsPerMinute: null, litersPerMinute: null,
    active: null, temperature_safety: { mixed_above_ceiling: true },
  })
  assert.match(measured.sentence, /hot water at 121 degrees Fahrenheit. I don't have a flow reading/)
  assert.match(measured.sentence, /mixed-water reading is above 120 degrees Fahrenheit/)
  assert.ok(measured.caveats.some(item => item.reason === 'delivery_above_ceiling'))
  assert.ok(measured.caveats.some(item => item.reason === 'flow_unavailable'))
  assert.match((await ask('tank_state')).sentence, /hot water is 121 degrees Fahrenheit/)

  clock += minute
  draw = 0
  await state.refresh()
  const idle = await ask('hot_water_now')
  assert.partialDeepStrictEqual(idle, { temperatureF: 121, gallonsPerMinute: 0, active: false })
  assert.match(idle.sentence, /121 degrees Fahrenheit and a flow of 0 gallons per minute/)
  assert.ok(!idle.caveats.some(item => item.reason === 'flow_unavailable'))

  clock += minute
  draw = null
  hotWaterTemp = null
  await state.refresh()
  const missing = await ask('hot_water_now')
  assert.partialDeepStrictEqual(missing, {
    availability: 'unavailable', temperatureF: null, gallonsPerMinute: null, active: null,
    temperature_safety: { mixed_above_ceiling: null },
  })
  assert.match(missing.sentence, /can't read the hot water temperature or flow right now/)
  assert.ok(missing.caveats.some(item => item.reason === 'delivery_probe_unverified'))
  assert.ok(!missing.caveats.some(item => item.reason === 'delivery_above_ceiling'))
})

test('native Ask cases cover tank, water, heat pump, calls, schedule limits, and health', async (t) => {
  let clock = fixtureTime
  const { host, pod } = await fake(t, { scenario: 'heat-call', now: () => clock })
  const state = podState(transportFor({ host }), { now: () => clock })
  const ask = askTools(state, { now: () => clock })
  await state.refresh()
  const tank = await ask('tank_state', { plannedGallons: 30 })
  assert.equal(tank.percent, 22.2)
  assert.equal(tank.equivalentGallons, 48.6)
  assert.equal(tank.equivalentLiters, 183.971)
  assert.equal(tank.hot_water_temp_c, null)
  assert.equal(tank.equivalentAtCelsius, 43.333)
  assert.equal(tank.units.tank_temp_c, 'Degrees Celsius')
  assert.equal(tank.enough_for_plan, false)
  assertSpoken(tank, 'low tank')
  assert.match(tank.sentence, /I'm afraid I'm short/)
  assert.match(tank.sentence, /I'm short of the hot water you planned to use\./)
  const water = await ask('hot_water_now')
  assert.equal(water.temperatureF, null)
  assert.equal(water.temperatureC, null)
  assert.equal(water.litersPerMinute, 0)
  assert.equal(water.active, false)
  assert.equal(water.gallonsPerMinute, 0)
  assert.match(water.sentence, /flow of 0 gallons per minute.*don't have a hot water temperature reading/)
  const pump = await ask('heat_pump_state')
  assert.equal(pump.running, true)
  assert.equal(pump.sentence, "My heat pump is running, drawing 879 watts.")
  assert.equal((await ask('house_calls')).sentence, "I see the thermostat's asking for heat, and I'm sending heat to the house.")
  assert.equal((await ask('house_calls')).heatRequested, true)
  const schedule = await ask('schedule_read')
  assert.equal(schedule.availability, 'partial')
  assert.equal(schedule.ratePlan, 'Example TOU')
  assert.match(schedule.sentence, /^I can see the Example TOU rate plan, but I can't read the schedule or reserve yet\./)
  assert.match(schedule.sentence, /tank and pump readings across 0 of the last 7 midnight-to-midnight Pacific days/)
  assert.equal((await ask('system_health')).sentence, 'I can reach the Pod, and my latest reading is fresh. My tank is at 22 percent.')
  assert.equal(schedule.reserve, null)
  assert.equal(schedule.intervals, null)
  assert.equal((await ask('system_health')).firmwareKnown, true)
  pod.firmware('9.9.9')
  await state.refresh()
  assert.equal((await ask('system_health')).firmwareKnown, false)
  clock += FRESHNESS_MS + 1
  assert.equal((await ask('tank_state')).status, 'stale')
  assert.partialDeepStrictEqual(await ask('flow_events', { from: iso(fixtureTime), to: iso(clock) }), {
    reason: 'logger_history_required', coveredSeconds: null, requestedSeconds: 1800.001,
    sentence: "I need saved flow readings to show when hot water flowed. I read water flow and can't tell who's using it.",
  })
  assert.equal((await ask('energy_report', { from: iso(fixtureTime), to: iso(clock) })).reason, 'vendor_report_contract_uncaptured')
  assert.match((await ask('heat_pump_state', { from: iso(fixtureTime), to: iso(clock) })).sentence, /don't have enough readings to estimate runtime for that period/)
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
  assert.equal(flow.sentence, "I saw hot water flowing 2 times, but I missed part of one. My interval readings cover only part of that time, about 2 minutes out of 22 minutes. I read water flow and can't tell who's using it.")
  assert.equal((await ask('heat_pump_state')).sentence, "My heat pump is resting, and I'm seeing 0 watts. I tracked it for 2 minutes since midnight Pacific. I estimate it ran for 2 minutes.")
  assert.equal(flow.coveredSeconds, 120)
  assert.equal(flow.requestedSeconds, 1320)
  assert.equal(flow.events.length, 2)
  assert.equal(flow.events[0].gallons, 3)
  assert.equal(flow.events[0].seconds, 120)
  assert.equal(flow.events[1].partial, true)
  assert.equal(flow.events[1].gallons, null)
  assert.deepEqual((await ask('heat_pump_state', { from, to })).runtime, { coveredSeconds: 120, runtimeSeconds: 120 })
  assert.equal((await ask('system_health')).podReachable, null)
  await assert.rejects(ask('flow_events', { from: 'yesterday', to }), { code: 'invalid_range' })
})

test('missing pump power keeps observed runtime separate from the current state', async (t) => {
  const now = () => fixtureTime + 2 * minute
  const { path } = loggerFixture(t, { rows: [
    { power: 500 }, { time: fixtureTime + minute, power: 0 }, { time: now(), power: null },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const pump = await ask('heat_pump_state')
  assert.equal(pump.running, null)
  assert.equal(pump.sentence, "I can't tell if the heat pump is running. I don't have a current power reading. I tracked it for 1 minute since midnight Pacific. I estimate it ran for 1 minute.")
  assert.equal(pump.pump_status, 'unavailable')
  assert.match((await ask('system_health')).sentence, /don't have a current power reading/)
  const from = iso(fixtureTime)
  assert.equal((await ask('flow_events', { from, to: iso(now()) })).sentence, "I didn't see hot water flowing in those readings. My interval readings cover only part of that time, about 1 minute out of 2 minutes. I read water flow and can't tell who's using it.")
  assert.equal((await ask('flow_events', { from: iso(fixtureTime - minute), to: from })).sentence,
    "I don't have any flow readings for that stretch. I read water flow and can't tell who's using it.")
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
  assert.equal(recovery.sentence, 'That morning, I saw 67 degrees Fahrenheit in the room with the thermostat set to 69 degrees Fahrenheit.')
  const metric = await ask('last_night_recovery', { date: '2026-01-01', temperatureUnit: 'C' })
  assert.match(metric.sentence, /19\.4 degrees Celsius.*20\.6 degrees Celsius/)
  assert.deepEqual(metric.rooms, recovery.rooms)
  assert.equal(recovery.rooms[0].differenceF, -2)
  assert.equal(recovery.rooms[0].metTarget, false)
  assert.equal(recovery.rooms[0].ageSeconds, 3600)
  const cost = await ask('cost_truth', { from, to })
  assert.equal(cost.sentence, "I've added up 80 cents in heating costs. My readings cover only part of that time, about 30 minutes out of 1 hour.")
  assert.equal(cost.cost, 0.8)
  assert.equal(cost.coveredSeconds, 1800)
  assert.equal(cost.requestedSeconds, 3600)
  assert.equal((await ask('last_night_recovery', { date: '2026-01-02' })).availability, 'unavailable')
  assert.equal((await askTools(state)('cost_truth', { from, to })).reason, 'no_priced_heating_intervals')
})

test('local Streamable HTTP authenticates an SDK client and family answers match the HTTP state and sentences', async (t) => {
  let clock = familyTime
  const { path } = loggerFixture(t, { rows: familyRows })
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  // MCP calendar windows use the wall clock. Match it to the synthetic Pod.
  t.mock.method(Date, 'now', () => clock)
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
  assert.equal(listing.tools.length, 23)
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
  assert.match(siri.sentence, /I've got enough for the hot water you planned to use\./)
  assert.equal(siri.tank_charge_pct, 50.3)
  assert.equal(siri.tank_gal, 110)
  assert.equal(siri.tank_temp_f, 140)
  assert.equal(siri.hot_water_temp_f, null)
  assert.equal((await fetch(`${base}/sentence?question=unknown`, { headers })).status, 400)

  const planned = await client.callTool({ name: 'tank_state', arguments: { plannedGallons: 120 } })
  assert.match(planned.structuredContent.sentence, /I'm short of the hot water you planned to use\./)
  for (const tool of listing.tools.slice(15)) {
    const args = toolArguments(tool.inputSchema, { from: iso(familyTime - 15 * minute), to: iso(familyTime + minute) })
    const result = await client.callTool({ name: tool.name, arguments: args })
    assert.equal(result.isError, false, tool.name)
    // The fake Pod history holds no Pacific-yesterday samples, so the two
    // period summaries may honestly report insufficient samples here;
    // period correctness itself is covered by the census tests.
    const expectedAvailability = tool.name === 'comfort_ledger' ? 'partial'
      : ['yesterday_summary', 'week_summary'].includes(tool.name) &&
        result.structuredContent.reason === 'insufficient_samples' ? 'unavailable' : 'available'
    assert.equal(result.structuredContent.availability, expectedAvailability, tool.name)
    assertSpoken(result.structuredContent, tool.name)
  }
  const water = await client.callTool({ name: 'hot_water_now' })
  assert.deepEqual(water.structuredContent.shower_in_progress, snapshot.answers.shower_in_progress)

  // The household shares a single bath, so the mixed budget deducts one fill.
  const { showers_available: capacity, will_it_last: forecast } = snapshot.answers
  assert.equal(capacity.sentence, familyCapacitySentence)
  assert.equal(capacity.showers_after_one_bath, 2)
  assert.equal(capacity.baths_available, 1)
  assert.equal(forecast.sentence, familyForecastSentence)
  assert.equal(forecast.lasts_to_next_charge, true)
  assert.equal(forecast.estimated_draw_gal, 40)
  assert.equal(forecast.cheap_window_starts_at, '2026-01-05T08:00:00.000Z')
  // It is already January 5 in UTC while it is still January 4 Pacific.
  const tonight = await client.callTool({ name: 'will_it_last', arguments: { date: '2026-01-04' } })
  assert.equal(tonight.isError, false)
  assert.equal(tonight.structuredContent.sentence, forecast.sentence)
  const yesterday = await client.callTool({ name: 'will_it_last', arguments: { date: '2026-01-03' } })
  assert.equal(yesterday.isError, false)
  assert.partialDeepStrictEqual(yesterday.structuredContent, { availability: 'unavailable', reason: 'forecast_horizon',
    lasts_to_next_charge: null, estimated_draw_gal: null })
  assert.match(yesterday.structuredContent.sentence, /Saturday, January 3, 2026 is in the past in Pacific time\./)
  assert.doesNotMatch(yesterday.structuredContent.sentence, /will last/)
  assert.equal((await read('/sentence?question=will_it_last&date=2026-01-03')).sentence,
    yesterday.structuredContent.sentence)
  const tomorrow = await client.callTool({ name: 'will_it_last', arguments: { date: '2026-01-05' } })
  assert.equal(tomorrow.isError, false)
  assert.partialDeepStrictEqual(tomorrow.structuredContent, { availability: 'unavailable', reason: 'forecast_horizon',
    lasts_to_next_charge: null, estimated_draw_gal: null })
  assert.equal(tomorrow.structuredContent.sentence, "I can't estimate whether the hot water will last on Monday, January 5, 2026 in Pacific time. My outlook only reaches the next assumed low-rate window. I would watch tank charge, water flow and whether the pump starts overnight. I can't promise a recharge from an assumed rate.")
  assert.match(tomorrow.structuredContent.sentence, /^I can't estimate whether the hot water will last on Monday, January 5, 2026 in Pacific time\./)
  assert.match(tomorrow.structuredContent.headline.verdict, /watch tank charge, water flow.*pump starts overnight/)
  assert.match(tomorrow.structuredContent.fix, /schedule_read.*schedule limits/)
  assert.equal(tomorrow.structuredContent.cheap_window_starts_at, undefined)
  assert.equal((await read('/sentence?question=will_it_last&date=2026-01-05')).sentence,
    tomorrow.structuredContent.sentence)
  for (const horizon of ['tomorrow_morning', 'tomorrow_night']) {
    const relative = await client.callTool({ name: 'will_it_last', arguments: { horizon } })
    const { schedule_read: schedule, ...answer } = relative.structuredContent
    assert.partialDeepStrictEqual(schedule, { ratePlan: null, intervals: null, reserve: null,
      limits: ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'] })
    assert.equal(answer.message, tomorrow.structuredContent.message)
    assert.equal(answer.headline.verdict, tomorrow.structuredContent.sentence + ' ' + schedule.sentence)
    assert.match(answer.headline.verdict, /can't read the configured rate plan, schedule or reserve/)
    assert.equal(answer.lasts_to_next_charge, null)
    assert.equal(answer.estimated_draw_gal, null)
    assert.ok(answer.caveats.some(c => c.field === 'schedule_read.intervals' && c.fix))
  }
  const both = await client.callTool({ name: 'will_it_last', arguments: { date: '2026-01-05', horizon: 'tomorrow_morning' } })
  assert.equal(both.isError, true)
  assert.equal(both.structuredContent.reason, 'invalid_arguments')
  assert.match(both.structuredContent.sentence, /either a horizon or a date/)
  const badDate = await client.callTool({ name: 'will_it_last', arguments: { date: '2026-02-30' } })
  assert.equal(badDate.isError, true)
  assert.equal(badDate.structuredContent.reason, 'invalid_arguments')
  assert.match(badDate.structuredContent.sentence, /date.*calendar date/)

  const bath = water.structuredContent.shower_in_progress
  assert.equal(bath.likely_bath, true)
  assert.equal(bath.likely_shower, false)
  assert.match(bath.sentence, /^From my readings, that's likely a bath fill\..*about 10 minutes and 30 gallons.*every 5 minutes/)
  const events = await client.callTool({ name: 'flow_events', arguments: {
    from: iso(familyTime - 15 * minute), to: iso(familyTime + minute),
  } })
  assert.equal(events.structuredContent.events[0].classification, 'likely_bath')
  const identity = /I read water flow and can't tell who's using it\./
  assert.match(events.structuredContent.sentence, identity)
  assert.match(water.structuredContent.sentence, identity)
  assert.match(bath.sentence, identity)
  assert.match(snapshot.answers.hot_water_running.sentence, identity)

  for (const status of ['fresh', 'stale']) {
    const { meta, answers } = await read('/state.json')
    assert.equal(meta.status, status)
    for (const [question, answer] of Object.entries(answers)) {
      const response = await client.callTool({ name: question })
      assert.equal(response.isError, false)
      const { instruments: _instruments, units: _units, serverVersion, headline, caveats, fix, ...content } = response.structuredContent
      assert.equal(serverVersion, plugin.version)
      assert.equal(headline.verdict, content.sentence)
      assert.ok(Array.isArray(caveats))
      if (content.availability === 'unavailable') {
        assert.ok(fix)
        if (!Object.hasOwn(answer, 'reason')) delete content.reason
      }
      if (question === 'heat_pump_state') {
        // The current reading is shared. MCP adds a historical runtime window.
        const { pump_status, sentence } = content
        assert.equal(pump_status, answer.pump_status)
        assert.ok(sentence.startsWith(answer.sentence))
        assert.match(sentence, /I tracked it for (?:10|15) minutes.*didn't see it run/)
      } else {
        assert.deepEqual(content, { ...meta, ...answer })
      }
      assert.deepEqual(await read(`/sentence?question=${question}`), { ...meta, question, sentence: answer.sentence })
    }
    clock += FRESHNESS_MS + 60_000
  }
  // Guests belong to the later planning surface and have no callable tool in this candidate.
  assert.equal(listing.tools.some(({ name }) => name === 'guest_ready'), false)
  const guests = await client.callTool({ name: 'guest_ready' })
  assert.match(guests.structuredContent.sentence, /I don't know/)
  for (const [name, prompt] of [
    ['guests_tonight', /how many showers/i], ['laundry_ok', /how many gallons.*wash/i],
    ['flow_events', /what period/i], ['cost_truth', /what period/i], ['leak_watch', /what period/i],
    ['energy_report', /can't show the energy report.*don't have access/],
  ]) {
    const tool = listing.tools.find(tool => tool.name === name)
    assert.ok(!tool.inputSchema.required?.length)
    const result = await client.callTool({ name, arguments: {} })
    assert.equal(result.isError, false, name)
    const answer = result.structuredContent
    assert.equal(answer.availability, 'unavailable')
    assert.match(answer.sentence, prompt)
    if (name === 'guests_tonight' || name === 'laundry_ok') {
      const guests = name === 'guests_tonight'
      assert.equal(answer.reason, 'input_needed')
      assert.match(answer.fix, guests ? /number of showers/ : /gallons of hot water/)
      assert.deepEqual(answer.caveats[0], { field: guests ? 'showers' : 'hotGallons', reason: answer.reason, fix: answer.fix })
    }
    assert.equal((answer.sentence.match(/\?/g) ?? []).length, name === 'energy_report' ? 0 : 1)
    assert.doesNotMatch(answer.sentence, /10,000|invalid|assuming|assumed|\bzero\b/i)
    for (const field of ['planned_gal', 'enough_for_plan', 'showers', 'cost', 'from', 'to', 'events']) {
      assert.ok(answer[field] == null, name + ' ' + field)
    }
    if (name === 'energy_report') assert.equal(answer.reason, 'vendor_report_contract_uncaptured')
  }
  for (const [name, args] of [['guests_tonight', { showers: 1.5 }], ['laundry_ok', { hotGallons: -1 }],
    ...['flow_events', 'cost_truth', 'leak_watch', 'energy_report'].map(name => [name, { from: iso(familyTime) }])]) {
    assert.equal((await client.callTool({ name, arguments: args })).isError, true, name)
  }
  const cost = await client.callTool({ name: 'cost_truth', arguments: { from: iso(familyTime - minute), to: iso(familyTime) } })
  assert.equal(cost.structuredContent.availability, 'unavailable')
  assert.equal(cost.structuredContent.cost, undefined)
  assert.equal(guests.isError, true)
  assert.partialDeepStrictEqual(guests.structuredContent, { reason: 'unknown_tool', status: 'unavailable',
    source: null, observedAt: null, ageSeconds: null, units: { ageSeconds: 'Seconds' } })
  assert.equal((await client.callTool({ name: 'set_reserve' })).isError, true)
})

test('the forecaster rejects gapped, missing, and old evening data before judging reserve', async (t) => {
  const rows = [
    ...sampledEvening(8, 90), ...sampledEvening(5, 90).map((row, index) => index >= 24 && index <= 32 ? { ...row, draw: null } : row),
    ...sampledEvening(4, 90).filter((_, index) => index < 25 || index > 33),
    ...sampledEvening(2, 35), ...sampledEvening(1, 40),
    { ...midCharge, time: familyTime, gallons: 99 },
  ]
  const { path, write } = loggerFixture(t, { rows })
  let clock = familyTime
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  const ask = askTools(state)
  await state.refresh()
  const thin = await ask('will_it_last')
  assert.equal(thin.reason, 'insufficient_evening_history')
  assert.equal(thin.complete_evenings, 2)
  assert.equal(thin.lasts_to_next_charge, null)
  assert.equal(thin.estimated_draw_gal, null)
  assert.match(thin.sentence, /^I need at least 3 evenings with enough flow readings/)
  assert.match(thin.sentence, /flow readings from 3 pm to midnight Pacific on 2 of the last 7 evenings/)

  for (const row of sampledEvening(3, 30)) write(row)
  clock += minute
  write({ ...midCharge, time: clock, gallons: 99 })
  await state.refresh()
  const short = await ask('will_it_last')
  assert.equal(short.estimated_draw_gal, 40)
  assert.equal(short.gallons_above_reserve, 39)
  assert.equal(short.lasts_to_next_charge, false)
  assert.match(short.sentence, /^My estimate puts us below reserve/)
  write({ ...midCharge, time: clock, gallons: 100 })
  await state.refresh()
  assert.equal((await ask('will_it_last')).lasts_to_next_charge, true)
  write({ ...midCharge, time: clock, gallons: null })
  await state.refresh()
  assert.equal((await ask('will_it_last')).reason, 'tank_gallons_unavailable')
})

test('Pacific cheap windows follow daylight saving time and can open before the tank reading expires', async (t) => {
  let clock = Date.UTC(2026, 10, 2, 7, 55) // 11:55 p.m. Pacific Standard Time.
  const { path, write } = loggerFixture(t, { rows: [{ ...midCharge, time: clock }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  const ask = askTools(state)
  await state.refresh()
  const waiting = await ask('will_it_last')
  assert.equal(waiting.cheap_window_starts_at, '2026-11-02T08:00:00.000Z')
  assert.equal(waiting.cheap_window_open, false)
  clock += 5 * minute
  const open = await ask('will_it_last')
  assert.equal(open.cheap_window_starts_at, waiting.cheap_window_starts_at)
  assert.equal(open.cheap_window_open, true)
  assert.equal(open.reason, 'cheap_window_open')
  assert.equal(open.observedAt, waiting.observedAt)

  clock = Date.UTC(2026, 2, 8, 22) // 3 p.m. Pacific Daylight Time.
  write({ ...midCharge, time: clock })
  await state.refresh()
  const summer = await ask('will_it_last')
  assert.equal(summer.cheap_window_open, false)
  assert.equal(summer.cheap_window_starts_at, '2026-03-09T07:00:00.000Z')
})

function refillFixture(t, rows, time = familyTime) {
  const logger = loggerFixture(t, { rows })
  let clock = time
  const state = podState(transportFor({ dbPath: logger.path }), { now: () => clock })
  const ask = askTools(state)
  return async (row, age = 0) => {
    clock = time + age
    logger.write({ time, gallons: 160, power: 0, ...row })
    await state.refresh()
    const answer = await ask('time_to_full')
    assert.equal(answer.sentence, state.read().answers.time_to_full.sentence)
    return answer
  }
}

const run = (minutesAgo, readings, time = familyTime) => readings.map((gallons, index) => ({
  time: time - (minutesAgo - 5 * index) * minute, power: 1200, gallons,
}))

test('logger refill and tank state share the decoder capacity despite display rounding', async (t) => {
  const gallons = 202.57650658980302
  const { path } = loggerFixture(t, { rows: [{ time: familyTime, charge: 93, gallons }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => familyTime })
  await state.refresh()
  const ask = askTools(state)
  const tank = await ask('tank_state')
  assert.equal(tank.percent, 92.5)
  assert.equal(tank.exactPercent, 100 * gallons / 218.9)
  assert.equal(tank.capacityEquivalentGallons, 218.9)
  assert.equal(tank.capacitySource, 'default')
  assert.equal((await ask('time_to_full')).gallons_to_full, 16.32)
})

test('rounding up to 98 percent does not suppress the remaining deficit', async (t) => {
  const refill = refillFixture(t, [])
  const answer = await refill({ charge: 98, gallons: 214.48 })
  assert.equal(answer.gallons_to_full, 4.42)
  assert.equal(answer.reason, 'insufficient_charging_history')
})

test('refill needs no history at 98 percent but still expires after 30 minutes', async (t) => {
  const refill = refillFixture(t, [])
  const full = { charge: 98, gallons: 215 }
  const answer = await refill(full, FRESHNESS_MS)
  assert.equal(answer.minutes_to_full, 0)
  assertSpoken(answer, 'full tank')
  assert.equal(answer.sentence, "I'm already comfortably full at 98 percent. I've got nothing to refill.")
  const stale = await refill(full, FRESHNESS_MS + 1)
  assert.equal(stale.reason, 'stale')
  assert.equal(stale.minutes_to_full, null)
  assertSpoken(stale, 'stale refill')
  assert.match(stale.sentence, /30 minutes old, so it's stale/)
})

test('refill pools net gains over charging time, including plateaus and the latest sample', async (t) => {
  const refill = refillFixture(t, [...run(90, [90, 90, 96]), ...run(20, [146, 150, 149, 156])])
  const answer = await refill({ power: 1200 })
  assert.equal(answer.charging_episodes, 2)
  assert.equal(answer.charge_gal_per_hour, 40)
  assert.equal(answer.gallons_to_full, 58.9)
  assert.equal(answer.minutes_to_full, 89)
  assertSpoken(answer, 'charging tank')
  assert.equal(answer.sentence, "I'm charging away at an estimated 40 gallons per hour. I should be full in about 1 hour and 29 minutes.")
})

test('idle refill separates charging time from the wait for cheap power', async (t) => {
  const refill = refillFixture(t, run(60, [100, 102, 104]))
  const answer = await refill({})
  assert.equal(answer.cheap_window_starts_at, '2026-01-05T08:00:00.000Z')
  assert.equal(answer.minutes_to_full, 148)
  assert.equal(answer.sentence, "On the EV2-A plan I'm assuming, the lower rate starts at midnight Pacific. I should fill up in about 2 hours and 28 minutes once charging starts at 24 gallons per hour.")
  const morning = familyTime + 8 * 60 * minute
  const open = refillFixture(t, run(60, [100, 102, 104], morning), morning)
  assert.match((await open({})).sentence, /already applies/)
  const missingPower = await open({ power: null, draw: 1 })
  assert.equal(missingPower.charging, null)
  assert.equal(missingPower.minutes_to_full, null)
  assert.equal(missingPower.reason, 'charging_unknown')
  assert.match(missingPower.sentence, /without a current heat pump power reading/)
})

test('refill withholds estimates for thin or interrupted history and unknown capacity', async (t) => {
  const rows = [...run(8 * 24 * 60, [90, 99, 105]), ...run(180, [120, 120, 119]), ...run(20, [120, 125])]
  for (const [index, interruption] of [{ draw: 1 }, { call: 'heat' }, { circulation: 1 },
    { power: 0 }, { gallons: null }].entries()) {
    const samples = run(150 - index * 25, [100, 105, 110])
    Object.assign(samples[1], interruption)
    rows.push(...samples)
  }
  const refill = refillFixture(t, rows)
  const answer = await refill({ power: 1200 })
  assert.equal(answer.charge_gal_per_hour, null)
  assert.equal(answer.minutes_to_full, null)
  assert.equal(answer.sentence, "I need more recent charging history to measure my refill rate.")
  assert.equal((await refill({ charge: 0, gallons: 0 })).gallons_to_full, 218.9)
  assert.equal((await refill({ gallons: null })).soc_gal, null)
})

test('refill excludes null flow and a gap of exactly 7.5 minutes from the learned rate', async (t) => {
  const interrupted = run(90, [80, 90, 100])
  interrupted[1].draw = null
  const gapped = run(60, [100, 110, 120])
  gapped[2].time += 2.5 * minute
  const refill = refillFixture(t, [...interrupted, ...gapped, ...run(30, [130, 131, 133])])
  const answer = await refill({})
  assert.equal(answer.charging_episodes, 1)
  assert.equal(answer.charge_gal_per_hour, 18)
  assert.equal(answer.gallons_to_full, 58.9)
  assert.equal(answer.minutes_to_full, 197)
  const unknown = await refill({ power: 1200, draw: null })
  assert.equal(unknown.charging, null)
  assert.equal(unknown.reason, 'charging_unknown')
  assert.equal(unknown.minutes_to_full, null)
})

test('refill counts exactly ten minutes at the week boundary and rounds a short wait up', async (t) => {
  const week = 7 * 24 * 60
  const refill = refillFixture(t, run(week + 5, [60, 80, 105, 130]))
  // The first jump is outside the week. The remaining 4.42 gallons take
  // under a minute at the observed rate, with exact charge below 98%.
  const answer = await refill({ charge: 98, gallons: 214.48, power: 1200 })
  assert.equal(answer.charge_gal_per_hour, 300)
  assert.equal(answer.gallons_to_full, 4.42)
  assert.equal(answer.minutes_to_full, 1)
  assert.match(answer.sentence, /about 1 minute\./)
})

test('a lost logger withholds current readings and reports their last source age over the SDK', async (t) => {
  const directory = scratch(t)
  const { path } = loggerFixture(t, { directory })
  const now = () => fixtureTime + minute
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  renameSync(path, join(directory, 'offline.db'))
  await state.refresh()
  const agentToken = randomBytes(24).toString('hex')
  const server = localHttpServer(state, { listenerPort: 0, agentToken })
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const headers = { Authorization: `Bearer ${agentToken}` }
  const client = new Client({ name: 'outage-test', version: '0.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } }))
  t.after(() => client.close())
  const range = { from: iso(fixtureTime), to: iso(now()) }
  const result = await client.callTool({ name: 'flow_events', arguments: range })
  assert.equal(result.isError, false)
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent)
  assert.partialDeepStrictEqual(result.structuredContent, {
    ...range, status: 'unavailable', observedAt: range.from, ageSeconds: 60,
    availability: 'unavailable', reason: 'logger_history_unavailable',
    sentence: "I can't read the logger's flow history for that stretch. I read water flow and can't tell who's using it.", events: [], samples: 0,
  })
  const invalid = await client.callTool({
    name: 'flow_events', arguments: { ...range, to: iso(fixtureTime + 32 * 24 * 60 * minute) },
  })
  assert.equal(invalid.isError, true)
  assert.deepEqual(JSON.parse(invalid.content[0].text), invalid.structuredContent)
  assert.deepEqual(invalid.structuredContent, {
    units: { ageSeconds: 'Seconds', coveredSeconds: 'Seconds', requestedSeconds: 'Seconds' }, source: null, status: 'unavailable', observedAt: null, ageSeconds: null,
    availability: 'unavailable', reason: 'history_limit', sentence: "I have too much history to read at once. I can check up to 31 days at a time.",
    message: 'Request up to 31 days at a time.',
    serverVersion: plugin.version,
    headline: { verdict: "I have too much history to read at once. I can check up to 31 days at a time.", percent: null, gallons: null },
    fix: 'Request a shorter period or check the logger snapshot size.',
    caveats: [{ field: 'answer', reason: 'history_limit', fix: 'Request a shorter period or check the logger snapshot size.' }],
  })
  const health = await client.callTool({ name: 'system_health' })
  assert.partialDeepStrictEqual(health.structuredContent, {
    status: 'unavailable', ageSeconds: 60, loggerReadable: false,
    failure: { code: 'logger_unavailable', message: 'The logger database could not be found.' },
  })
  const tank = await client.callTool({ name: 'tank_state' })
  assert.partialDeepStrictEqual(tank.structuredContent, {
    status: 'unavailable', observedAt: range.from, ageSeconds: 60, availability: 'unavailable',
  })
  assert.equal(tank.structuredContent.equivalentGallons, undefined)
})

test('Harv names the invalid field without repeating the supplied value', async () => {
  const ask = askTools({})
  for (const [name, field] of [
    ['tank_state', 'temperatureUnit'], ['tank_state', 'plannedGallons'], ['last_night_recovery', 'temperatureUnit'],
    ['last_night_recovery', 'date'], ['guests_tonight', 'showers'], ['guests_tonight', 'baths'],
    ['guests_tonight', 'extraGallons'], ['laundry_ok', 'hotGallons'], ['will_it_last', 'horizon'],
    ['comfort_ledger', 'focus'], ['flow_events', 'from'], ['heat_pump_state', 'to'],
  ]) {
    await assert.rejects(ask(name, { [field]: ['synthetic detail'] }), error => {
      const answer = toolError(error, name)
      assert.equal(answer.reason, 'invalid_arguments')
      assertSpoken(answer, name)
      assert.match(answer.sentence, new RegExp(field))
      assert.doesNotMatch(answer.sentence, /synthetic/)
      if (field === 'temperatureUnit') assert.match(answer.sentence, /F for Fahrenheit or C for Celsius/)
      return true
    })
  }
})

test('Harv explains errors without speaking raw details', () => {
  for (const [name, code, reason] of [
    ['system_health', 'invalid_arguments', /input fields listed/],
    ['leak_watch', 'invalid_range', /time zones/],
    ['week_summary', 'history_limit', /too much history/],
    ['cost_truth', 'overlapping_intervals', /overlap/],
    ['cost_truth', 'evidence_unavailable', /file/],
    ['flow_events', 'sqlite_error', /logger/],
    ['schedule_read', 'network_error', /reach the Pod/],
    ['system_health', 'read_failed', /read the data/],
  ]) {
    const result = toolError(new PodError(code, 'synthetic detail'), name)
    assertSpoken(result, name)
    assert.match(result.sentence, reason)
    assert.doesNotMatch(result.sentence, /synthetic/)
    assert.equal(result.reason, code)
  }
  const tooLarge = toolError(new PodError('history_limit', 'The logger database and its sidecars exceed the 128 MiB snapshot limit.'), 'flow_events')
  assert.match(tooLarge.sentence, /snapshot is too large to read/)
  const tooMany = toolError(new PodError('history_limit', 'Shorten the requested history range.'), 'flow_events')
  assert.match(tooMany.sentence, /shorter period/)
  assert.doesNotMatch(tooMany.sentence, /31 days/)
})

test('Harv rounds speech alone across a nearly complete day of fractional intervals', async () => {
  const start = Date.UTC(2026, 0, 4, 8) // Pacific midnight: the rows are one Pacific day.
  const now = () => start + 86400000
  const range = { from: iso(start), to: iso(now()) }
  const rows = Array.from({ length: 289 }, (_, index) => ({
    time: start + Math.round(index * 86152000 / 288),
    WaterFlow: { active: true, gallonsPerMinute: 0.0123456789 },
    HeatPump: { running: index < 12 },
  }))
  const state = podState({ source: 'native' }, { now })
  const ask = askTools({ ...state, history: async () => rows }, { now })
  for (const name of ['yesterday_summary', 'week_summary', 'leak_watch', 'heat_pump_state']) {
    const result = await ask(name, ['leak_watch', 'heat_pump_state'].includes(name) ? range : {})
    assertSpoken(result, name)
    assert.match(result.sentence, /23 hours and 56 minutes/)
    if (name === 'leak_watch') {
      assert.equal(result.longest.seconds, 86152)
    } else {
      assert.ok(Math.abs(result.runtime.coveredSeconds - 86152) < 0.000001)
      assert.match(result.sentence, /1 hour/)
    }
    if (name === 'yesterday_summary') {
      assert.partialDeepStrictEqual(result, { ...range, estimatedGallons: 17.73 })
      assert.match(result.sentence, /about 18 gallons/)
    }
  }
  const sentence = costSentence({ cost: 0.01, currency: 'USD', coveredSeconds: 86152.0000000001, requestedSeconds: 86400 })
  assertSpoken({ sentence }, 'cost_truth')
  assert.match(sentence, /1 cent.*23 hours and 56 minutes out of 24 hours/)
})

test('synthetic temperature speech converts before rounding at the probe limits and freezing point', () => {
  for (const [f, c] of [[-40, -40], [0, -17.8], [32, 0], [110, 43.3], [212, 100], [250, 121.1]]) {
    assert.equal(spokenTemperature(f, 'C'), `${c} degrees Celsius`)
    assert.equal(spokenTemperature(f, 'F'), `${f} degrees Fahrenheit`)
  }
})

test('synthetic MCP temperatures use per-call units and preserve safety boundaries', async t => {
  const now = () => fixtureTime
  const { path } = loggerFixture(t, { rows: [{ tank: 140, mixed: 120, gallons: 100 }] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  for (const name of ['tank_state', 'hot_water_now']) {
    const original = await ask(name)
    if (name === 'tank_state') assert.match(original.sentence, /140 degrees Fahrenheit/)
    else assert.match(original.sentence, /don't have a hot water temperature reading/)
    const metric = await ask(name, { temperatureUnit: 'C' })
    assert.doesNotMatch(metric.sentence, /Fahrenheit/)
    assert.match(metric.temperature_safety.sentence, /above 60 degrees Celsius/)
    assert.equal(metric.temperature_safety.mixed_above_ceiling, null)
    if (name === 'tank_state') {
      assert.equal(metric.temperature_safety.tank_at_or_below_floor, true)
      assert.match(metric.sentence, /43.3 degrees Celsius/)
      assert.equal(metric.tank_temp_f, 140)
    }
    assert.deepEqual(await ask(name), original)
    await assert.rejects(ask(name, { temperatureUnit: 'K' }), { code: 'invalid_arguments' })
  }
})

test('daily and weekly totals cover only known endpoints within 15 minutes', async t => {
  const now = () => Date.UTC(2026, 0, 12, 18)
  const start = Date.UTC(2026, 0, 11, 19)
  for (const [gap, gallons, seconds] of [[20 * minute, 15, 600], [15 * minute, 150, 1500], [15 * minute + 1, 15, 600]]) {
    const rows = [0, 5 * minute, 5 * minute + gap, 10 * minute + gap].map((offset, i) => ({
      time: start + offset, draw: [2, 9, 1, 0][i], power: 1500,
    }))
    const { path } = loggerFixture(t, { rows })
    const ask = askTools(podState(transportFor({ dbPath: path }), { now }), { now })
    for (const name of ['yesterday_summary', 'week_summary']) {
      const summary = await ask(name)
      assert.partialDeepStrictEqual(summary, { estimatedGallons: gallons, flowSeconds: seconds,
        runtime: { coveredSeconds: seconds, runtimeSeconds: seconds } })
      const flow = await ask('flow_events', { from: summary.from, to: summary.to })
      assert.equal(flow.coveredSeconds, seconds)
      assert.equal(flow.events.reduce((sum, event) => sum + event.gallons, 0), gallons)
    }
  }
})

test('schedule_read distinguishes the last sustained recharge from the usual window and later pump use', async t => {
  const midnight = Date.UTC(2026, 0, 12, 8)
  const start = midnight + 395 * minute
  const now = () => midnight + 12 * 60 * minute
  const rows = Array.from({ length: 7 * 288 }, (_, i) => {
    const slot = i % 288
    return { time: midnight - 7 * 86400000 + i * 5 * minute, power: slot < 12 ? 1500 : 0,
      gallons: 90 + Math.min(slot, 12) }
  })
  for (const [offset, power, gallons, other] of [
    [-5, 0, 90], [0, 1500, 90], [5, 1500, 95], [10, 1500, 100],
    [15, 0, 100], [20, 1500, 100, { call: 'Heat' }], [25, 1500, 95, { draw: 1 }],
    [30, 0, 90], [35, 1500, 90], [40, 1500, 85], [45, 1500, 80], [50, 0, 80],
  ]) rows.push({ time: start + offset * minute, power, gallons, ...other })
  rows.push({ time: now() })
  for (const preceding of ['idle', 'missing', 'gap']) {
    const { path } = loggerFixture(t, { rows: rows.filter(row => preceding === 'idle' ||
      (row.time !== start - 5 * minute && (preceding !== 'gap' || row.time !== start - 10 * minute))) })
    const state = podState(transportFor({ dbPath: path }), { now })
    await state.refresh()
    const answer = await askTools(state, { now })('schedule_read')
    assert.match(answer.sentence, /6:35 AM Pacific/i)
    assert.match(answer.sentence, /12 am.*1 am/i)
    if (preceding === 'idle') {
      assert.equal(answer.last_charge_start, iso(start))
      assert.match(answer.sentence, /6:30 AM.*6:35 AM/i)
    } else {
      assert.equal(answer.last_charge_start, null)
      assert.match(answer.sentence, /first saw.*start.*unknown/i)
    }
  }
})

test('first flowing sample speaks the Pacific day and distinguishes both fall hours', async t => {
  for (const [stamp, spoken] of [
    ['2026-01-05T02:15:00.000Z', /Jan 4.*6:15 PM PST/i],
    ['2026-11-01T08:15:00.000Z', /Nov 1.*1:15 AM PDT/i],
    ['2026-11-01T09:15:00.000Z', /Nov 1.*1:15 AM PST/i],
  ]) {
    const start = Date.parse(stamp)
    let clock = start + 5 * minute
    const { path } = loggerFixture(t, { rows: [{ time: start, draw: 2 }, { time: clock, draw: 2 }] })
    const state = podState(transportFor({ dbPath: path }), { now: () => clock })
    await state.refresh()
    const ask = askTools(state)
    for (const expired of [false, true]) {
      if (expired) clock += 60 * minute
      for (const answer of [await ask('shower_in_progress'), (await ask('hot_water_now')).shower_in_progress]) {
        assert.equal(answer.draw_started_at, expired ? null : stamp)
        if (expired) assert.doesNotMatch(answer.sentence, /first saw/)
        else {
          assert.match(answer.sentence, /first saw flow/)
          assert.match(answer.sentence, spoken)
        }
      }
    }
  }
})
