import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { missingTankTop } from './fixtures/realtests-drift.mjs'
import { fake, fixtureTime, iso } from './support.mjs'

const { data: { snapshot } } = JSON.parse(readFileSync(
  new URL('../packages/fake-pod/fixtures/open-snapshot.json', import.meta.url), 'utf8',
))
const minute = 60_000
// Keep the open fixture's tap draw and distinct pipe temperatures. Set the
// hydronic pulses low enough for a plausible, independently testable heat rate.
const baseline = { ...snapshot, DF2: 2.4 }
const tapGpm = 0.38 * (138.2 - 57.3) / (120.1 - 57.3)
const loopGpm = 2.4 * 60 / 64
const complete = {
  source: 'native', time: fixtureTime, observedAt: iso(fixtureTime),
  ThermalBattery: {
    percent: 22.2, exactPercent: 100 * 48.6 / 218.9, equivalentGallons: 48.6,
    capacityEquivalentGallons: 218.9, capacitySource: 'pod_properties',
  },
  reserveEquivalentGallons: null,
  TankTemp: { fahrenheit: 138.2 },
  HotWaterTemp: { fahrenheit: null },
  thermalEvidence: { socGallons: 48.6, T1: 138.2, T10: 120.1 },
  thermalNotice: null, estimatesPaused: false,
  WaterFlow: { gallonsPerMinute: tapGpm, active: true },
  HeatCall: { label: 'heat', active: true },
  HeatPump: { watts: 879, running: true },
  circulationGpm: loopGpm, tankDeliveringHeat: true, outdoorF: 54.8,
  heatOutputBtuPerHour: loopGpm * (138.2 - 109.4) * 8.34 * 60,
  airHandlerVA: 131, coolingVA: 0, firmware: '2.5.22', tankGallonsAgreement: 'single',
}
const missingSoc = {
  ThermalBattery: { ...complete.ThermalBattery, percent: null, exactPercent: null, equivalentGallons: null },
  thermalEvidence: { ...complete.thermalEvidence, socGallons: null },
  tankGallonsAgreement: 'missing',
}
const missingCall = { HeatCall: { label: null, active: null } }

async function nativeFixture(t) {
  let clock = fixtureTime
  const now = () => clock
  const { pod, host } = await fake(t, { now })
  pod.observe({ ...baseline, TS: clock })
  const state = podState(transportFor({ host }, { now }), { now })
  const initial = await state.refresh()
  assert.equal(initial.failure, null)
  assert.deepEqual(initial.observation, complete)
  return {
    state, now,
    async next(change) {
      clock += minute
      pod.observe({ TS: clock, ...change(clock) })
      return state.refresh()
    },
  }
}

async function assertAnswers(state, now, expected) {
  const ask = askTools(state, { now })
  const { ThermalBattery, TankTemp, HeatPump, HeatCall, WaterFlow } = expected
  const pumpStatus = HeatPump.running === null ? 'unavailable' : 'running'
  assert.partialDeepStrictEqual(await ask('tank_state'), {
    status: 'fresh', observedAt: expected.observedAt, ...ThermalBattery,
    tank_temp_f: TankTemp.fahrenheit, hot_water_temp_f: null,
    t1_probe_f: 138.2, t10_probe_f: 120.1,
    availability: ThermalBattery.percent === null ? 'unavailable' : 'available',
  })
  assert.partialDeepStrictEqual(await ask('hot_water_now'), {
    ...WaterFlow, temperatureF: null,
    availability: WaterFlow.gallonsPerMinute === null ? 'unavailable' : 'available',
  })
  assert.partialDeepStrictEqual(await ask('heat_pump_state'), {
    ...HeatPump, pump_status: pumpStatus, availability: HeatPump.running === null ? 'unavailable' : 'available',
  })
  assert.partialDeepStrictEqual(await ask('house_calls'), {
    call: HeatCall.label, heatRequested: HeatCall.active, tankDeliveringHeat: true,
    heatPumpRunning: HeatPump.running, coolingApparentVA: 0,
    availability: HeatCall.label === null ? 'unavailable' : 'available',
  })
  assert.partialDeepStrictEqual(siriState(state.read()), {
    tank_charge_pct: ThermalBattery.percent, tank_gal: ThermalBattery.equivalentGallons,
    tank_temp_f: TankTemp.fahrenheit, hot_water_temp_f: null,
    hot_water_gpm: WaterFlow.gallonsPerMinute, thermostat_call: HeatCall.label,
    sanco2_w: HeatPump.watts, heat_pump_status: pumpStatus,
  })
}

for (const [name, change, affected] of [
  ['T4 disappears', missingTankTop, { TankTemp: { fahrenheit: null } }],
  ['SOC disappears', { SOC: undefined }, missingSoc],
  ['P1 disappears', { P1: undefined }, { HeatPump: { watts: null, running: null } }],
  ['DF1 disappears', { DF1: undefined }, { WaterFlow: { gallonsPerMinute: null, active: null } }],
  ['CALL disappears', { CALL: undefined }, missingCall],
  ['SOC becomes a numeric string', { SOC: '48.6' }, missingSoc],
  ['CALL has an unknown stage code', { CALL: 9 }, missingCall],
  ['T4 reports an impossible temperature', { T4: 1000 }, { TankTemp: { fahrenheit: null } }],
]) {
  test(`when native ${name}, only that evidence is withdrawn`, async t => {
    const { state, now, next } = await nativeFixture(t)
    // The fake Pod serializes undefined fields as absent JSON keys.
    const reading = await next(() => change)
    const expected = { ...complete, time: now(), observedAt: iso(now()), ...affected }
    if (name.startsWith('T4')) expected.thermalNotice = 'The reading did not include the tank-top temperature.'
    assert.equal(reading.failure, null)
    assert.equal(reading.meta.status, 'fresh')
    assert.deepEqual(reading.observation, expected)
    await assertAnswers(state, now, expected)
  })
}

test('a native timestamp with microsecond precision cannot give the other readings a fabricated age', async t => {
  const { state, now, next } = await nativeFixture(t)
  // Both fractional milliseconds and epoch microseconds describe the new
  // instant, but neither is the Pod's documented integer-millisecond clock.
  for (const timestamp of [time => time + 0.123, time => time * 1000 + 123]) {
    const reading = await next(time => ({ TS: timestamp(time) }))
    assert.equal(reading.failure.code, 'api_drift')
    assert.equal(reading.observation, null)
    assert.partialDeepStrictEqual(reading.meta, {
      status: 'unavailable', observedAt: iso(fixtureTime), ageSeconds: (now() - fixtureTime) / 1000,
    })
    const ask = askTools(state, { now })
    assert.partialDeepStrictEqual(await ask('tank_state'), { availability: 'unavailable', tank_temp_f: null })
    assert.partialDeepStrictEqual(await ask('hot_water_now'), { availability: 'unavailable', temperatureF: null })
    assert.equal((await ask('heat_pump_state')).pump_status, 'unavailable')
    assert.partialDeepStrictEqual(await ask('house_calls'), { call: null, heatRequested: null, tankDeliveringHeat: null })
    assert.partialDeepStrictEqual(siriState(reading), {
      tank_charge_pct: null, tank_gal: null, tank_temp_f: null, sanco2_w: null,
      thermostat_call: null, hot_water_gpm: null, heat_pump_status: 'unavailable',
    })
  }
})
