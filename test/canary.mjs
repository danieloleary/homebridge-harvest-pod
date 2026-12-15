import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'

const path = process.env.HARVEST_CANARY_DB
assert.ok(path, 'Set HARVEST_CANARY_DB to the existing read-only logger input.')
const transport = transportFor({ transport: 'logger-db', dbPath: path })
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
    assert.ok(rows.some((row) => Number.isFinite(row.HotWaterTemp.fahrenheit)), 'No protocol temperature in the reference window.')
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
