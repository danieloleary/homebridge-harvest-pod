import assert from 'node:assert/strict'
import { test } from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { mapLogger, supplementTankTemp } from '../packages/core/model.mjs'
import { withTemperatureSupplement } from '../packages/core/temp-supplement.mjs'
import { fake, loggerFixture, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const T0 = Date.parse('2026-12-23T12:00:00.000Z')
const loggerObs = (over = {}) => ({
  source: 'logger-db', time: T0, observedAt: new Date(T0).toISOString(),
  ThermalBattery: { percent: 61 }, TankTemp: { fahrenheit: null }, ...over,
})
const nativeObs = (over = {}) => ({
  source: 'native', time: T0 + 60_000, observedAt: new Date(T0 + 60_000).toISOString(),
  ThermalBattery: { percent: 60.4 }, TankTemp: { fahrenheit: 138.5 }, ...over,
})

test('the logger worker consults the optional Pod only for a missing top and rejects conflicting charge', {
  timeout: testTimeout(15_000),
}, async t => {
  const time = Date.now()
  const { pod, host } = await fake(t, { now: () => time })
  const { path, write } = loggerFixture(t, { rows: [] })
  const storagePath = scratch(t)
  const transport = transportFor({ dbPath: path, host }, { retainSnapshot: true, storagePath })
  t.after(() => transport.close())
  const state = podState(transport, { now: () => time })
  assert.equal((await state.refresh()).meta.status, 'unavailable')
  write({ time, tank: 142 })
  assert.equal((await state.refresh()).answers.tank_state.tank_temp_f, 142)
  assert.deepEqual(pod.requests, [])

  write({ time, tank: null, supply: 135 })
  const paired = await state.refresh()
  assert.equal(paired.answers.tank_state.tank_temp_f, 138.2)
  assert.equal(paired.observation.source, 'logger-db')
  assert.deepEqual(paired.observation.temperatureSupplement, {
    source: 'native', observedAt: new Date(time).toISOString(), deltaSeconds: 0,
  })
  const requests = pod.requests.length
  assert.ok(requests > 0)

  write({ time: time + 60_000, tank: null, supply: 135, gallons: 100 })
  const conflicting = await transport.latest()
  assert.equal(conflicting.TankTemp.fahrenheit, null)
  assert.equal(conflicting.temperatureSupplement, undefined)
  assert.equal(conflicting.ThermalBattery.equivalentGallons, 100)
  assert.equal(pod.requests.length, requests)
})

test('logger gap pairs in the direct tank top, labeled', () => {
  const out = supplementTankTemp(loggerObs(), nativeObs())
  assert.equal(out.TankTemp.fahrenheit, 138.5)
  assert.equal(out.temperatureSupplement.source, 'native')
  assert.equal(out.temperatureSupplement.deltaSeconds, 60)
})

test('logger temperature is never overridden', () => {
  const own = loggerObs({ TankTemp: { fahrenheit: 141 } })
  assert.equal(supplementTankTemp(own, nativeObs()), own)
})

test('stale pairing is refused', () => {
  const old = nativeObs({ time: T0 + 601_000, observedAt: new Date(T0 + 601_000).toISOString() })
  assert.equal(supplementTankTemp(loggerObs(), old).TankTemp.fahrenheit, null)
})

test('charge disagreement refuses the pairing', () => {
  const other = nativeObs({ ThermalBattery: { percent: 40 } })
  assert.equal(supplementTankTemp(loggerObs(), other).TankTemp.fahrenheit, null)
})

test('missing direct temperature keeps the gap', () => {
  assert.equal(supplementTankTemp(loggerObs(), nativeObs({ TankTemp: { fahrenheit: null } })).TankTemp.fahrenheit, null)
  assert.equal(supplementTankTemp(loggerObs(), null).TankTemp.fahrenheit, null)
})

test('wrapper passes the logger reading through when the direct feed fails', async () => {
  const base = { source: 'logger-db', latest: async () => loggerObs() }
  const broken = { latest: async () => { throw new Error('pod unreachable') } }
  const out = await withTemperatureSupplement(base, broken).latest()
  assert.equal(out.TankTemp.fahrenheit, null)
})

test('wrapper supplements through latest', async () => {
  const base = { source: 'logger-db', latest: async () => loggerObs() }
  const direct = { latest: async () => nativeObs() }
  const out = await withTemperatureSupplement(base, direct).latest()
  assert.equal(out.TankTemp.fahrenheit, 138.5)
})

test('a logger row with probes but no tank top says so out loud', () => {
  const row = {
    timestamp: '2026-12-23T12:00:00.000Z', tank_gal: 130, protocol_soc_gal: 130,
    tank_charge_pct: 59, tank_top_f: null, tank_temp_f: 96, dhw_temp_f: 81,
    hot_water_gpm: 0, thermostat_call: 'off', sanco2_w: 1, circ_pump_gpm: 0,
    outdoor_f: 45, heater_output_btu: 0, air_handler_va: 0, hpac_va: 0,
  }
  const obs = mapLogger(row)
  assert.equal(obs.TankTemp.fahrenheit, null)
  assert.match(obs.thermalNotice ?? '', /did not include the tank-top temperature/)
})

test('a logger row with a tank top carries no missing-temperature notice', () => {
  const row = {
    timestamp: '2026-12-23T12:00:00.000Z', tank_gal: 130, protocol_soc_gal: 130,
    tank_charge_pct: 59, tank_top_f: 133.7, tank_temp_f: 96, dhw_temp_f: 81,
    hot_water_gpm: 0, thermostat_call: 'off', sanco2_w: 1, circ_pump_gpm: 0,
    outdoor_f: 45, heater_output_btu: 0, air_handler_va: 0, hpac_va: 0,
  }
  const obs = mapLogger(row)
  assert.equal(obs.TankTemp.fahrenheit, 133.7)
  assert.doesNotMatch(obs.thermalNotice ?? '', /did not include the tank-top/)
})

test('pairing includes the exact ten-minute and five-point limits in either direction', () => {
  for (const [offset, percent, accepted] of [
    [0, 61, true], [600_000, 66, true], [-600_000, 56, true],
    [600_001, 61, false], [-600_001, 61, false], [0, 66.1, false], [0, 55.9, false],
  ]) {
    const observedAt = new Date(T0 + offset).toISOString()
    const direct = nativeObs({ time: T0 + offset, observedAt, ThermalBattery: { percent } })
    const paired = supplementTankTemp(loggerObs(), direct)
    assert.partialDeepStrictEqual(paired, loggerObs({ TankTemp: { fahrenheit: accepted ? 138.5 : null } }))
    if (accepted) assert.deepEqual(paired.temperatureSupplement, {
      source: 'native', observedAt, deltaSeconds: Math.abs(offset) / 1000,
    })
    else assert.equal(paired.temperatureSupplement, undefined)
  }
})
