import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { capacity, coastStart, morning, nativeSnapshot, properties, sample, sampleMs, simulate } from './fixtures/simulator.mjs'
import { fake, iso, loggerFixture, scratch } from './support.mjs'

async function surfaces(t, state, clock) {
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  const { key } = keys.generate('Synthetic simulation')
  keys.close()
  const owner = randomBytes(24).toString('hex')
  const server = localHttpServer(state, { listenerPort: 0, agentToken: owner }, undefined, { storagePath, clock })
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  async function get(path, token = owner, init = {}) {
    const response = await fetch(base + path, {
      ...init, headers: { Authorization: 'Bearer ' + token, ...init.headers },
    })
    assert.equal(response.status, 200, path)
    return response.json()
  }
  return async ({ percent, gallons, status = 'fresh', sentence }) => {
    const rpc = await get('/mcp', owner, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'tank_state', arguments: {} } }),
    })
    assert.equal(rpc.result.isError, false)
    const mcp = rpc.result.structuredContent
    assert.deepEqual(JSON.parse(rpc.result.content[0].text), mcp)
    const [rest, tank, pwa, spoken] = await Promise.all([
      get('/state.json'), get('/tank.json'), get('/pwa/glance.json', key), get('/sentence'),
    ])
    for (const reading of [mcp, rest.meta, tank, pwa, spoken]) {
      assert.equal(reading.status, status)
      assert.equal(reading.observedAt, mcp.observedAt)
      assert.equal(reading.ageSeconds, mcp.ageSeconds)
    }
    assert.deepEqual([mcp.percent ?? null, rest.answers.tank_state.percent ?? null, tank.tank_charge_pct, pwa.percent], Array(4).fill(percent))
    assert.deepEqual([mcp.equivalentGallons ?? null, rest.answers.tank_state.equivalentGallons ?? null, tank.tank_gal, pwa.gallons], Array(4).fill(gallons))
    assert.equal(rest.answers.tank_state.sentence, mcp.sentence)
    assert.equal(tank.sentence, mcp.sentence)
    assert.equal(spoken.sentence, mcp.sentence)
    assert.equal(pwa.showers, rest.answers.showers_available.showers_available)
    assert.equal(pwa.baths, rest.answers.showers_available.baths_available)
    assert.equal(pwa.refillMinutes, rest.answers.time_to_full.minutes_to_full)
    if (percent !== null) {
      assert.ok(Number.isInteger(mcp.percent) && mcp.percent >= 0 && mcp.percent <= 100)
      assert.match(mcp.sentence, new RegExp(`\\b${percent} percent\\b`))
    }
    if (sentence) assert.match(mcp.sentence, sentence)
    assert.doesNotMatch(mcp.sentence, /\b(?:NaN|Infinity|undefined|null)\b/)
    return rest.answers
  }
}

const socCases = [
  { name: 'empty', gallons: 0, percent: 0, above: 0, showers: 0, baths: 0, afterBath: null },
  { name: 'below reserve', gallons: 44, percent: 20, above: 0, showers: 0, baths: 0, afterBath: null },
  { name: 'reserve floor', gallons: 60, percent: 27, above: 0, showers: 0, baths: 0, afterBath: null },
  { name: 'half', gallons: 109.48, percent: 50, above: 49.48, showers: 4, baths: 1, afterBath: 1 },
  { name: 'full', gallons: capacity, percent: 100, above: 158.96, showers: 15, baths: 5, afterBath: 12 },
  { name: '113% regression', gallons: 249.2, percent: 100, reported: 113, above: 189.2, showers: 18, baths: 6, afterBath: 15 },
  { name: 'over-capacity with lower reported gauge', gallons: 249.2, percent: 100, reported: 97, above: 189.2, showers: 18, baths: 6, afterBath: 15 },
]

for (const source of ['native', 'logger-db']) {
  test(`synthetic ${source}: SOC matrix agrees across actual MCP, REST, PWA and speech`, async t => {
    let time = morning
    const now = () => time
    let transport, observe, verifyReadOnly
    if (source === 'native') {
      const { host, pod } = await fake(t, { now, properties })
      transport = transportFor({ host })
      observe = row => pod.observe(nativeSnapshot(row))
      verifyReadOnly = () => {
        assert.equal(pod.requests.length, (socCases.length + 1) * 4)
        assert.ok(pod.requests.every(request => request.method === 'GET'))
        assert.deepEqual([...new Set(pod.requests.map(request => request.path))], [
          '/api/installer-data', '/api/properties', '/get-system-profile', '/get-software-status',
        ])
      }
    } else {
      const { path, write } = loggerFixture(t, { rows: [] })
      transport = transportFor({ dbPath: path })
      let baseline
      observe = row => { write(row); baseline = readFileSync(path) }
      verifyReadOnly = () => assert.deepEqual(readFileSync(path), baseline)
    }
    const state = podState(transport, { now })
    const check = await surfaces(t, state, now)
    for (const scenario of socCases) {
      time += sampleMs
      const { gallons, percent, above, showers, baths, afterBath, reported } = scenario
      observe(sample(time, gallons, reported === undefined ? {} : { charge: reported }))
      await state.refresh()
      const disputed = source === 'logger-db' && reported === 97
      const answers = await check({ percent: disputed ? reported : percent, gallons })
      assert.partialDeepStrictEqual(answers.showers_available, {
        soc_gal: gallons, reserve_gal: 60, gallons_above_reserve: above,
        showers_available: showers, baths_available: baths, showers_after_one_bath: afterBath,
        gal_per_shower: 10, gal_per_shared_bath: 30,
      }, scenario.name)
      if (disputed) {
        assert.equal(answers.tank_state.exactPercent, null)
        assert.equal(answers.time_to_full.reason, 'capacity_unavailable')
      } else assert.equal(answers.tank_state.exactPercent, Math.min(100, 100 * gallons / capacity))
      assert.ok(answers.tank_state.exactPercent >= 0 && answers.tank_state.exactPercent <= 100)
      if (!disputed && percent === 100) assert.partialDeepStrictEqual(answers.time_to_full, {
        charge_percent: 100, soc_gal: gallons, gallons_to_full: 0, minutes_to_full: 0, reason: 'already_full',
      })
      const plan = await askTools(state, { now })('guests_tonight', { showers: 2, baths: 1 })
      assert.equal(plan.planned_gal, 50)
      assert.equal(plan.enough_for_plan, above >= 50)
      if (source === 'logger-db') verifyReadOnly()
    }
    // Fresh at the exact 15-minute limit, stale one millisecond later.
    time += 15 * 60_000
    const lastFresh = await check({ percent: source === 'logger-db' ? 97 : 100, gallons: 249.2 })
    assert.equal(lastFresh.showers_available.confidence, 'low')
    // Successful duplicate polls cannot refresh source age. Queries never poll.
    time++
    await state.refresh()
    const stale = await check({ percent: source === 'logger-db' ? 97 : 100, gallons: 249.2, status: 'stale', sentence: /stale/ })
    assert.equal(stale.showers_available.showers_available, null)
    assert.equal(stale.time_to_full.minutes_to_full, null)
    assert.equal(stale.heat_pump_state.pump_status, 'stale')
    time += 45 * 60_000
    await check({ percent: null, gallons: null, status: 'dead', sentence: /expired/ })
    verifyReadOnly()
  })
}

async function replay(t, rows, options = {}) {
  const { path } = loggerFixture(t, { rows })
  const baseline = readFileSync(path)
  const now = () => rows.at(-1).time
  const state = podState(transportFor({ dbPath: path }), { now, ...options })
  const reading = await state.refresh()
  const query = askTools(state, { now, ...options })
  assert.deepEqual(readFileSync(path), baseline)
  const ask = async (...args) => {
    const answer = await query(...args)
    assert.deepEqual(readFileSync(path), baseline)
    return answer
  }
  return { reading, ask, state }
}

for (const [name, start, draw, total, expected] of [
  ['idle', morning, 0, 0, { measured_flow: false, in_use: false, likely_shower: false, likely_bath: false, approximate_gallons: null }],
  ['shower', morning, 1, 10, { measured_flow: true, in_use: true, likely_shower: true, likely_bath: false, approximate_gallons: 10 }],
  ['bath', coastStart + 3600_000, 3, 30, { measured_flow: true, in_use: true, likely_shower: false, likely_bath: true, approximate_gallons: 30 }],
  ['possible leak', morning, 0.1, 1, { measured_flow: true, in_use: false, likely_shower: false, likely_bath: false, approximate_gallons: null }],
]) {
  test(`synthetic draw: ${name}`, async t => {
    const input = { start, gallons: 150, phases: [{ intervals: 2, draw }], final: { draw } }
    const rows = simulate(input)
    assert.deepEqual(rows, simulate(input))
    assert.deepEqual(rows.map(row => row.time), [start, start + sampleMs, start + 2 * sampleMs])
    assert.equal(rows.at(-1).gallons, 150 - total)
    const { ask, reading } = await replay(t, rows)
    const flow = await ask('shower_in_progress')
    assert.partialDeepStrictEqual(flow, expected)
    assert.equal(flow.sentence, reading.answers.shower_in_progress.sentence)
    assert.equal((await ask('hot_water_now')).gallonsPerMinute, draw)
    const range = { from: iso(start), to: iso(start + 2 * sampleMs + 1_000) }
    const history = await ask('flow_events', range)
    assert.equal(history.coveredSeconds, 600)
    assert.equal(history.events.length, draw === 0 ? 0 : 1)
    if (draw > 0) assert.equal(history.events[0].gallons, total)
    const watch = await ask('leak_watch', range)
    assert.equal(watch.positiveSamples, draw > 0 ? 3 : 0)
    assert.equal(watch.longest?.seconds ?? null, draw > 0 ? 600 : null)
    assert.match(watch.sentence, /can't confirm or rule out a leak/)
  })
}

test('synthetic late-morning refill and idle forecast use measured charging, with no schedule promise', async t => {
  const rows = simulate({ start: morning, gallons: 100, phases: [{ intervals: 2, chargePerHour: 60, power: 1200 }], final: { power: 1200 } })
  const { reading, ask } = await replay(t, rows)
  assert.deepEqual(rows.map(row => row.gallons), [100, 105, 110])
  const refill = await ask('time_to_full')
  assert.partialDeepStrictEqual(refill, {
    charging: true, charge_gal_per_hour: 60, charging_episodes: 1, gallons_to_full: 108.96,
    minutes_to_full: 109, cheap_window_open: true, cheap_window_starts_at: '2026-01-05T08:00:00.000Z',
  })
  assert.match(refill.sentence, /charging away.*60 gallons per hour.*1 hour and 49 minutes/)
  assert.equal(refill.sentence, reading.answers.time_to_full.sentence)
  const idleRows = [...rows, sample(morning + 3 * sampleMs, 115)]
  const idle = await replay(t, idleRows)
  assert.partialDeepStrictEqual(await idle.ask('time_to_full'), { charging: false, minutes_to_full: 104, cheap_window_open: true })
  assert.match((await idle.ask('time_to_full')).sentence, /once charging starts/)

  for (const competing of [{ draw: 1 }, { call: 'heat stage 1', spaceUsePerHour: 12 }, { circulation: 3, spaceUsePerHour: 12 }]) {
    const loadedRows = simulate({ start: morning, gallons: 100,
      phases: [{ intervals: 2, power: 1200, chargePerHour: 60, ...competing }],
      final: { power: 1200, ...competing } })
    const loaded = await replay(t, loadedRows)
    assert.partialDeepStrictEqual(await loaded.ask('time_to_full'), {
      charging: false, charge_gal_per_hour: null, minutes_to_full: null, reason: 'insufficient_charging_history',
    })
  }
})

test('synthetic 15–21 Pacific coast excludes charging and measures six hours of covered idle pump', async t => {
  const rows = simulate({ start: coastStart, gallons: 170, phases: [{ intervals: 72, lossPerHour: 2.4 }], final: {} })
  assert.equal(rows.at(-1).time, Date.UTC(2026, 0, 6, 5))
  assert.equal(rows.at(-1).gallons, 155.6)
  const { ask } = await replay(t, rows)
  const pump = await ask('heat_pump_state', { from: iso(coastStart), to: iso(rows.at(-1).time + 1_000) })
  assert.deepEqual(pump.runtime, { runtimeSeconds: 0, coveredSeconds: 21600 })
  const refill = await ask('time_to_full')
  assert.partialDeepStrictEqual(refill, { charging: false, cheap_window_open: false, cheap_window_starts_at: '2026-01-06T08:00:00.000Z', minutes_to_full: null })
  const forecast = await ask('will_it_last')
  assert.equal(forecast.reason, 'insufficient_evening_history')
  assert.equal(forecast.lasts_to_next_charge, null)
  assert.equal((await ask('coast_grade')).reason, 'unknown_tool')
  const ledger = await ask('comfort_ledger')
  assert.partialDeepStrictEqual(ledger.coast_tonight, {
    lasts_to_next_charge: null,
    observed_peak: { requested_minutes: 300, covered_minutes: 300, pump_runtime_minutes: 0, net_charge_change_gal: -12 },
  })

  // Three completed comparable evenings include a later 20-gallon draw.
  const evenings = [3, 4, 5].flatMap(day => simulate({ start: Date.UTC(2026, 0, day), gallons: 150,
    phases: [{ intervals: 72 }, { intervals: 2, draw: 2 }, { intervals: 22 }] }))
  const enough = await replay(t, [...evenings, ...rows])
  assert.partialDeepStrictEqual(await enough.ask('will_it_last'), {
    complete_evenings: 3, estimated_draw_gal: 20, lasts_to_next_charge: true,
  })
  const short = await replay(t, [...evenings, ...rows.slice(0, -1), sample(rows.at(-1).time, 70)])
  assert.partialDeepStrictEqual(await short.ask('will_it_last'), {
    estimated_draw_gal: 20, gallons_above_reserve: 10, lasts_to_next_charge: false,
  })
})

test('synthetic vacation hold 60 °F is a historical room measurement with idle equipment', async t => {
  const rows = simulate({ start: morning, gallons: 110, phases: [{ intervals: 12, lossPerHour: 1.2 }], final: {} })
  const evidencePath = join(scratch(t), 'synthetic-vacation.json')
  writeFileSync(evidencePath, JSON.stringify({ recovery: [{ date: '2026-01-05', room: 'Synthetic room',
    observedAt: iso(rows.at(-1).time), actualF: 60, targetF: 60 }] }))
  const { ask } = await replay(t, rows, { evidencePath })
  const recovery = await ask('last_night_recovery', { date: '2026-01-05' })
  assert.equal(recovery.status, 'historical')
  assert.partialDeepStrictEqual(recovery.rooms[0], { actualF: 60, targetF: 60, differenceF: 0, metTarget: true })
  assert.match(recovery.sentence, /60 degrees Fahrenheit.*60 degrees Fahrenheit/)
  assert.partialDeepStrictEqual(await ask('house_calls'), { heatRequested: false, tankDeliveringHeat: false, heatPumpRunning: false })
  assert.equal((await ask('schedule_read')).intervals, null)
  assert.equal((await ask('vacation_hold')).reason, 'unknown_tool')
  const ledger = await ask('comfort_ledger')
  assert.partialDeepStrictEqual(ledger, { vacation_hold: null,
    vacation_observations: { heat_pump_running: false, heat_requested: false, tank_delivering_heat: false } })
  assert.match(ledger.vacation_sentence, /can't read a vacation hold.*heat pump resting.*don't see a call for heat/)
})

test('synthetic native equipment matrix distinguishes contacts, stages, watts, circulation and units', async t => {
  const scenarios = [
    { call: 'off', power: 0, circulation: 0, heat: false, running: false },
    { call: 'off', power: 100, circulation: 0, heat: false, running: false },
    { call: 'off', power: 101, circulation: 0, heat: false, running: true },
    { call: 'heat stage 1', power: 0, circulation: 3, heat: true, running: false },
    { call: 'heat stage 2', power: 1200, circulation: 3, heat: true, running: true },
    { call: null, power: null, circulation: null, heat: null, running: null },
  ]
  let time = morning
  const now = () => time
  const { host, pod } = await fake(t, { now, properties })
  const state = podState(transportFor({ host }), { now })
  const ask = askTools(state, { now })
  for (const { heat, running, ...fields } of scenarios) {
    time += sampleMs
    pod.observe(nativeSnapshot(sample(time, 110, fields)))
    const { observation } = await state.refresh()
    const pump = await ask('heat_pump_state')
    assert.equal(pump.running ?? null, running)
    assert.equal(pump.watts ?? null, fields.power)
    assert.equal(pump.stage, null)
    assert.equal(pump.pump_status, running === null ? 'unavailable' : running ? 'running' : 'idle')
    const call = await ask('house_calls')
    assert.equal(call.call, fields.call)
    assert.equal(call.heatRequested, heat)
    assert.equal(call.tankDeliveringHeat, fields.circulation === null ? null : fields.circulation > 0)
    assert.equal(call.heatPumpRunning, running)
    assert.equal(observation.WaterFlow.gallonsPerMinute, 0)
    const tank = await ask('tank_state')
    assert.partialDeepStrictEqual(tank, {
      tank_temp_f: 145, tank_temp_c: 62.778, hot_water_temp_f: 115, hot_water_temp_c: 46.111,
      equivalentAtFahrenheit: 110, equivalentAtCelsius: 43.333, equivalentLiters: 416.395,
    })
    assert.partialDeepStrictEqual(tank.temperature_safety, { tank_at_or_below_floor: false, mixed_above_ceiling: false })
    assert.equal(tank.exactPercent, 100 * 110 / capacity)
  }
  const row = sample(time, 110, { call: 'heat stage 1', circulation: 3, air: 130, cooling: 20 })
  const open = mapNative({ snapshot: nativeSnapshot(row), thermostat_call_mapping: { 1: 'HEAT' } }, properties.data)
  const closed = mapNative({ snapshot: nativeSnapshot(row), thermostat_call_mapping: { 1: 'HEAT' } }, { ...properties.data, system_type: 'CLOSED' })
  assert.equal(open.airHandlerVA, 130)
  assert.equal(open.coolingVA, 20)
  assert.equal(closed.airHandlerVA, null)
  assert.equal(closed.coolingVA, null)
  assert.equal(closed.HeatCall.label, 'heat stage 1')
  assert.ok(pod.requests.every(request => request.method === 'GET'))
})

test('synthetic sensor loss and limits preserve zero, reject implausible readings and age honestly', async t => {
  for (const [tank, mixed, tankF, mixedF, storage, delivery] of [
    [140, 120, 140, 120, true, false], [140.01, 120.01, 140.01, 120.01, false, true],
    [105, 130, 105, 130, true, true], [-41, 251, null, null, null, null],
    [null, null, null, null, null, null], [0, 0, 0, 0, true, false],
  ]) {
    const { ask } = await replay(t, [sample(morning, 0, { tank, mixed })])
    const current = await ask('tank_state')
    assert.equal(current.tank_temp_f, tankF)
    assert.equal(current.hot_water_temp_f, mixedF)
    assert.equal(current.tank_temp_c, tankF === null ? null : Number(((tankF - 32) * 5 / 9).toFixed(3)))
    assert.equal(current.hot_water_temp_c, mixedF === null ? null : Number(((mixedF - 32) * 5 / 9).toFixed(3)))
    assert.partialDeepStrictEqual(current.temperature_safety, { tank_at_or_below_floor: storage, mixed_above_ceiling: delivery })
  }
  const { ask } = await replay(t, [sample(morning, null, { tank: null, mixed: null, power: null, draw: null, call: null, circulation: null })])
  assert.equal((await ask('tank_state')).availability, 'unavailable')
  assert.equal((await ask('showers_available')).showers_available, null)
  assert.equal((await ask('hot_water_running')).hot_water_gpm, null)
  assert.equal((await ask('heat_pump_state')).pump_status, 'unavailable')
})


test('synthetic native draw math and bad measurements preserve probe independence', () => {
  const map = row => mapNative({ snapshot: nativeSnapshot(row), thermostat_call_mapping: { 0: 'OFF' } }, properties.data)
  for (const draw of [0, 1, 3, 0.1]) {
    const observation = map(sample(morning, 110, { draw }))
    assert.ok(Math.abs(observation.WaterFlow.gallonsPerMinute - draw) < 1e-12)
    assert.equal(observation.WaterFlow.active, draw > 0)
  }
  const missing = map(sample(morning, null, { mixed: null, power: -1, circulation: null, draw: null }))
  assert.equal(missing.ThermalBattery.equivalentGallons, null)
  assert.equal(missing.HotWaterTemp.fahrenheit, null)
  assert.equal(missing.HeatPump.running, null)
  assert.equal(missing.WaterFlow.active, null)
  assert.equal(missing.tankDeliveringHeat, null)
})


test('synthetic logger-only display bounds do not create a gallon budget', async t => {
  for (const [charge, percent] of [[113, null], [-1, null], [null, null]]) {
    const { ask } = await replay(t, [sample(morning, null, { charge })])
    const tank = await ask('tank_state')
    assert.equal(tank.percent, percent)
    assert.equal(tank.equivalentGallons, null)
    assert.equal(tank.exactPercent, null)
    assert.equal(tank.gallons_above_reserve, null)
    assert.equal((await ask('showers_available')).showers_available, null)
    assert.equal((await ask('time_to_full')).minutes_to_full, null)
  }
})

test('schedule_read learns Pacific hours across spring forward and expires with the source', async t => {
  // Three synthetic local days, March 7–9. The middle day has 23 hours.
  const midnight = Date.UTC(2026, 2, 7, 8)
  const rows = [0, 24, 47].flatMap((offset, index) => simulate({
    start: midnight + offset * 3600000, gallons: 120,
    phases: [
      { intervals: (index === 1 ? 6 : 7) * 12, lossPerHour: 2 },
      { intervals: 12, power: 1200, chargePerHour: 60 },
      { intervals: 16 * 12, lossPerHour: 2 },
    ],
  }).slice(0, -1))
  const end = midnight + 71 * 3600000
  rows.push(sample(end, 130))
  let now = end
  const { ask } = await replay(t, rows, { now: () => now })
  const result = await ask('schedule_read')
  assert.partialDeepStrictEqual(result, {
    source: 'logger-db', availability: 'partial', ratePlan: null, intervals: null, reserve: null,
    learned: { time_zone: 'America/Los_Angeles', covered_days: 3, covered_peaks: 3,
      refill_window: { hour: 7, matches: 3 }, daily_trough: { hour: 7, matches: 3 },
      peak_coast: { start_hour: 16, end_hour: 21, matches: 3 } },
  })
  assert.match(result.sentence, /first refill.*7 am.*low point.*coasted.*Pacific.*can't read/)
  now += 16 * 60000
  assert.partialDeepStrictEqual(await ask('schedule_read'), { status: 'stale', learned: null, availability: 'unavailable' })
})

test('schedule_read learns coast independently and rejects gaps, unknown power and sparse evidence', async t => {
  const peaks = [0, 1, 2].flatMap(day => simulate({
    start: coastStart + day * 86400000, gallons: 170,
    phases: [{ intervals: 72, lossPerHour: 2 }],
  }))
  const query = async rows => (await replay(t, rows)).ask('schedule_read')
  assert.partialDeepStrictEqual(await query(peaks), {
    availability: 'partial', learned: { covered_days: 0, covered_peaks: 3,
      refill_window: null, daily_trough: null, peak_coast: { matches: 3 } },
  })
  for (const rows of [
    peaks.slice(73), peaks.filter((_, i) => i !== 20),
    ...[null, 1200].map(power => peaks.map((row, i) => i === 20 ? { ...row, power } : row)),
  ]) {
    assert.partialDeepStrictEqual(await query(rows), { learned: null, availability: 'unavailable' })
  }
})
