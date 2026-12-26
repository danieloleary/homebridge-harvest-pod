import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import plugin from '../packages/homebridge/package.json' with { type: 'json' }
import { askTools } from '../packages/mcp/index.mjs'
import { fixtureTime, loggerFixture, scratch } from './support.mjs'

// A compact five-minute logger series gives the canary both a confirmed draw
// and covered pump runtime. Its observation clock is fixed in UTC.
const path = process.env.HARVEST_CANARY_DB
const fixture = path ? null : loggerFixture({ after }, { rows: [
  { time: fixtureTime - 15 * 60_000 },
  { time: fixtureTime - 10 * 60_000, draw: 1.2, power: 720 },
  { time: fixtureTime - 5 * 60_000, draw: 1.4, power: 720 },
  { time: fixtureTime, gallons: 47, power: 720, call: 'Heat Stage 2' },
] })
const originalBytes = fixture && readFileSync(fixture.path)
const transport = transportFor({ transport: 'logger-db', dbPath: path || fixture.path }, { storagePath: scratch({ after }) })
let ask
let range
let replay

before(async () => {
  const observation = await transport.latest()
  assert.ok(observation?.source === 'logger-db', 'Expected a readable reference observation.')
  const now = () => observation.time + 60_000
  range = { from: new Date(now() - 86_400_000).toISOString(), to: new Date(now()).toISOString() }
  const state = podState(transport, { now })
  await state.refresh()
  replay = state.read()
  ask = askTools(state, { now })
})

test('canary tank_state has a bounded charge, equivalent gallons, and observation age', async () => {
  const result = await ask('tank_state')
  assert.ok(result.percent >= 0 && result.percent <= 100 && Number.isFinite(result.equivalentGallons) &&
    result.status === 'fresh' && result.observedAt === replay.meta.observedAt)
})

test('canary hot_water_now keeps logger flow and protocol temperature under the source clock', async () => {
  const result = await ask('hot_water_now')
  if (result.temperatureF === null) {
    const rows = await transport.history(range.from, range.to)
    assert.ok(rows.some((row) => Number.isFinite(row.thermalEvidence.T10)), 'No protocol temperature in the reference window.')
  }
  assert.ok(Number.isFinite(result.gallonsPerMinute) && result.active === (result.gallonsPerMinute > 0))
})

test('canary heat_pump_state reports watts and bounded observed runtime', async () => {
  const result = await ask('heat_pump_state', range)
  assert.ok(Number.isFinite(result.watts) && result.running === (result.watts > 100) &&
    result.runtime?.coveredSeconds > 0 && result.runtime.runtimeSeconds <= result.runtime.coveredSeconds)
})

test('canary house_calls shows demand and equipment activity from the same sample', async () => {
  const result = await ask('house_calls')
  assert.ok(typeof result.heatRequested === 'boolean' && typeof result.heatPumpRunning === 'boolean' &&
    result.observedAt === replay.meta.observedAt)
})

test('canary flow_events extracts observed events and marks estimated coverage', async () => {
  const result = await ask('flow_events', range)
  assert.ok(result.samples > 0 && result.events.length > 0 && result.events.some((event) => event.gallons > 0))
})

test('canary system_health distinguishes database readability from Pod reachability', async () => {
  const result = await ask('system_health')
  assert.ok(result.loggerReadable === true && result.podReachable === null &&
    result.observedAt === replay.meta.observedAt && result.ageSeconds >= 0)
})

test('canary capacity counts complete shared baths using the same usable gallons as showers', async () => {
  const result = await ask('showers_available')
  const usable = Math.max(0, result.soc_gal - result.reserve_gal)
  assert.equal(result.soc_gal, replay.answers.tank_state.equivalentGallons)
  assert.ok(Math.abs(result.gallons_above_reserve - usable) < 1e-9)
  const tank = await ask('tank_state', { plannedGallons: result.gal_per_shower })
  assert.equal(tank.gallons_above_reserve, result.gallons_above_reserve)
  assert.equal(tank.enough_for_plan, result.showers_available > 0)
  assert.equal(result.baths_available, Math.floor(usable / result.gal_per_shared_bath))
})

function checkSnapshot(name, payload) {
  const { instruments, units, serverVersion, headline, caveats, fix, ...answer } = payload
  const tank = replay.answers.tank_state
  assert.equal(serverVersion, plugin.version)
  assert.deepEqual(headline, { verdict: answer.sentence, percent: tank.percent, gallons: tank.equivalentGallons })
  assert.ok(Array.isArray(caveats) && caveats.every(c => c.field && c.reason && c.fix))
  if (answer.availability === 'unavailable') {
    assert.ok(fix && caveats.some(c => c.reason === answer.reason && c.fix === fix))
  }
  assert.deepEqual(answer, { ...replay.meta, ...replay.answers[name] })
  return answer
}

test('canary forecaster uses the current snapshot and withholds estimates when evidence is thin', async () => {
  const result = await ask('will_it_last')
  checkSnapshot('will_it_last', result)
  assert.ok(Number.isFinite(Date.parse(result.cheap_window_starts_at)))
  if (result.availability === 'available') {
    assert.ok(result.complete_evenings >= result.minimum_evenings && Number.isFinite(result.estimated_draw_gal))
  } else {
    assert.equal(result.lasts_to_next_charge, null)
    assert.equal(result.estimated_draw_gal, null)
  }
})

test('canary refill time requires a measured rate for a nonzero estimate', async () => {
  const answer = checkSnapshot('time_to_full', await ask('time_to_full'))
  if (replay.answers.tank_state.exactPercent >= 98 && !replay.meta.estimatesPaused) {
    assert.equal(answer.minutes_to_full, 0)
  } else if (answer.availability === 'available') {
    assert.ok(answer.charging_episodes > 0 && answer.charge_gal_per_hour > 0)
    assert.ok(Number.isFinite(answer.minutes_to_full) && answer.minutes_to_full > 0)
  } else {
    assert.equal(answer.minutes_to_full, null)
  }
})

if (fixture) {
  test('canary leaves the synthetic SQLite source unchanged', () => {
    assert.ok(originalBytes.equals(readFileSync(fixture.path)), 'Canary reads changed the database bytes.')
  })
}
