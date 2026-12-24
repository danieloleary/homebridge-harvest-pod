import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { mistypedLoggerFlow, mistypedLoggerPower } from './fixtures/realtests-drift.mjs'
import { fixtureTime, iso, loggerFixture, toolArguments } from './support.mjs'

const now = () => fixtureTime
const priorTime = fixtureTime - 5 * 60_000
const priorRow = {
  time: priorTime, gallons: 80, rawGallons: 80, call: 'Off', power: 0, circulation: 0,
  draw: 0, output: 0, air: 0, cooling: 0, tank: 155, supply: 150, mixed: 130, outdoor: 40,
}
const latestRow = {
  gallons: 110, rawGallons: 110, charge: 50.3, call: 'Heat Stage 2', power: 800,
  circulation: 2.5, draw: 1.25, output: 12_000, air: 210, cooling: 160,
  tank: 145, supply: 140, mixed: 120, outdoor: 55,
}
const completeObservation = {
  source: 'logger-db', time: fixtureTime, observedAt: iso(fixtureTime),
  ThermalBattery: {
    percent: 50.3, exactPercent: 100 * 110 / 218.9, equivalentGallons: 110,
    capacityEquivalentGallons: 218.9, capacitySource: 'default',
  },
  reserveEquivalentGallons: null,
  TankTemp: { fahrenheit: 145 },
  HotWaterTemp: { fahrenheit: null },
  thermalEvidence: { socGallons: 110, T1: 140, T10: 120 },
  thermalNotice: null, estimatesPaused: false,
  WaterFlow: { gallonsPerMinute: 1.25, active: true },
  HeatCall: { label: 'heat stage 2', active: true },
  HeatPump: { watts: 800, running: true },
  circulationGpm: 2.5, tankDeliveringHeat: true, outdoorF: 55,
  heatOutputBtuPerHour: 12_000, airHandlerVA: 210, coolingVA: 160,
  firmware: null, tankGallonsAgreement: 'agree',
}

// SQLite REAL affinity turns a bare numeric string into a real number.
// Keep invalid status readings as text, and send numeric strings through the
// protocol JSON fields. A BLOB is the wrong type for the two text columns.
const columns = [
  // The two SOC columns corroborate one measurement. A surviving valid source
  // still provides gallons, but it can no longer claim agreement.
  ['tank_gal', 'gallons', '110 gallons', { tankGallonsAgreement: 'single' }],
  ['protocol_soc_gal', 'rawGallons', '110', { tankGallonsAgreement: 'single' }],
  // Percentage is calculated from SOC. An invalid reported gauge must never
  // override that calculation or create a false disagreement.
  ['tank_charge_pct', 'charge', '99 percent', {}],
  ['tank_top_f', 'tank', '145', { TankTemp: { fahrenheit: null } }],
  ['tank_temp_f', 'supply', '140', { thermalEvidence: { socGallons: 110, T1: null, T10: 120 } }],
  ['dhw_temp_f', 'mixed', '120', { thermalEvidence: { socGallons: 110, T1: 140, T10: null } }],
  ['hot_water_gpm', 'draw', mistypedLoggerFlow, { WaterFlow: { gallonsPerMinute: null, active: null } }],
  ['thermostat_call', 'call', Buffer.from('Heat Stage 2'), { HeatCall: { label: null, active: null } }],
  ['sanco2_w', 'power', mistypedLoggerPower, { HeatPump: { watts: null, running: null } }],
  ['circ_pump_gpm', 'circulation', '2.5 gpm', { circulationGpm: null, tankDeliveringHeat: null }],
  ['outdoor_f', 'outdoor', '55', { outdoorF: null }],
  ['heater_output_btu', 'output', '12000 BTU', { heatOutputBtuPerHour: null }],
  ['air_handler_va', 'air', '210 VA', { airHandlerVA: null }],
  ['hpac_va', 'cooling', '160 VA', { coolingVA: null }],
]

// These fixtures contain only nonnegative readings and increasing charge.
// Inspect numbers before JSON serialization can turn NaN or Infinity into null.
function assertHonestNumbers(value, path) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value) && value >= 0, path)
  else if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity|undefined/, path)
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) assertHonestNumbers(item, path + '.' + key)
  }
}

async function allAnswers(state) {
  const ask = askTools(state, { now })
  const range = { from: iso(priorTime), to: iso(fixtureTime + 1) }
  const answers = {}
  for (const tool of toolDefinitions) {
    answers[tool.name] = await ask(tool.name, toolArguments(tool.inputSchema, range))
  }
  assertHonestNumbers(state.read().answers, 'owner answers')
  assertHonestNumbers(answers, 'MCP answers')
  return answers
}

async function assertCurrentAnswers(state, expected) {
  const answers = await allAnswers(state)
  const { ThermalBattery, TankTemp, thermalEvidence, WaterFlow, HeatCall, HeatPump } = expected
  const pumpStatus = HeatPump.running === null ? 'unavailable' : 'running'
  assert.partialDeepStrictEqual(answers.tank_state, {
    status: 'fresh', observedAt: iso(fixtureTime), tankGallonsAgreement: expected.tankGallonsAgreement,
    ...ThermalBattery, tank_temp_f: TankTemp.fahrenheit, hot_water_temp_f: null,
    t1_probe_f: thermalEvidence.T1, t10_probe_f: thermalEvidence.T10,
    gallons_above_reserve: 50,
  })
  assert.partialDeepStrictEqual(answers.showers_available, { showers_available: 5, baths_available: 1 })
  assert.partialDeepStrictEqual(answers.hot_water_now, { ...WaterFlow, temperatureF: null })
  assert.partialDeepStrictEqual(answers.hot_water_running, {
    hot_water_gpm: WaterFlow.gallonsPerMinute, measured_flow: WaterFlow.active, in_use: WaterFlow.active,
  })
  assert.partialDeepStrictEqual(answers.heat_pump_state, { ...HeatPump, pump_status: pumpStatus })
  assert.partialDeepStrictEqual(answers.house_calls, {
    call: HeatCall.label, heatRequested: HeatCall.active, heatPumpRunning: HeatPump.running,
    tankDeliveringHeat: expected.tankDeliveringHeat, coolingApparentVA: expected.coolingVA,
  })
  assert.partialDeepStrictEqual(answers.comfort_ledger, {
    vacation_observations: { heat_pump_running: HeatPump.running, heat_requested: HeatCall.active,
      tank_delivering_heat: expected.tankDeliveringHeat },
  })
  assert.partialDeepStrictEqual(glance(state.read()), {
    percent: 50.3, gallons: 110, tankF: TankTemp.fahrenheit, mixedF: null,
    t1F: thermalEvidence.T1, t10F: thermalEvidence.T10,
  })
  assert.partialDeepStrictEqual(siriState(state.read()), {
    tank_charge_pct: 50.3, tank_gal: 110, tank_temp_f: TankTemp.fahrenheit, hot_water_temp_f: null,
    hot_water_gpm: WaterFlow.gallonsPerMinute, thermostat_call: HeatCall.label,
    sanco2_w: HeatPump.watts, heat_pump_status: pumpStatus,
  })
  if (TankTemp.fahrenheit === null) {
    assert.doesNotMatch(answers.tank_state.sentence, /tank top is \d/)
  } else {
    assert.match(answers.tank_state.sentence, /tank top is 145 degrees Fahrenheit/)
  }
}

for (const [column, field, wrongType, changed] of columns) {
  for (const [type, value] of [['null', null], ['wrong type', wrongType]]) {
    test(`latest logger row with ${column} ${type} loses only that evidence`, async t => {
      const { path, write } = loggerFixture(t, { rows: [priorRow] })
      const transport = transportFor({ dbPath: path })
      t.after(() => transport.close())
      const state = podState(transport, { now })
      const prior = await state.refresh()
      assert.equal(prior.meta.observedAt, iso(priorTime))
      assert.equal(prior.observation.TankTemp.fahrenheit, 155)

      write({ ...latestRow, [field]: value })
      const expected = { ...completeObservation, ...changed }
      if (column === 'tank_charge_pct' && type === 'wrong type') {
        expected.thermalNotice = 'The reported charge percentage is invalid.'
      }
      if (column === 'tank_top_f') {
        expected.thermalNotice = 'The reading did not include the tank-top temperature.'
      }
      const reading = await state.refresh()
      assert.equal(reading.failure, null)
      assert.equal(reading.meta.status, 'fresh')
      assert.deepEqual(reading.observation, expected)
      await assertCurrentAnswers(state, expected)
    })
  }
}

for (const [type, timestamp] of [['null', null], ['wrong type', Buffer.from(iso(fixtureTime))]]) {
  test(`latest logger row with timestamp ${type} cannot publish any current readings`, async t => {
    const { path, write } = loggerFixture(t, { rows: [priorRow] })
    const transport = transportFor({ dbPath: path })
    t.after(() => transport.close())
    const state = podState(transport, { now })
    const prior = await state.refresh()
    assert.equal(prior.observation.ThermalBattery.equivalentGallons, 80)
    write(latestRow)
    const db = new DatabaseSync(path)
    try {
      db.prepare('UPDATE pod_status SET timestamp = ? WHERE timestamp = ?').run(timestamp, iso(fixtureTime))
    } finally {
      db.close()
    }
    await assert.rejects(transport.latest(), { code: 'api_drift' })
    const reading = await state.refresh()
    assert.equal(reading.failure.code, 'api_drift')
    assert.equal(reading.observation, null)
    assert.partialDeepStrictEqual(reading.meta, {
      status: 'unavailable', observedAt: iso(priorTime), ageSeconds: 300,
    })
    const answers = await allAnswers(state)
    assert.partialDeepStrictEqual(answers.tank_state, { availability: 'unavailable', tank_temp_f: null })
    assert.equal(answers.tank_state.equivalentGallons, undefined)
    assert.equal(answers.tank_state.percent, undefined)
    assert.partialDeepStrictEqual(answers.hot_water_running, { hot_water_gpm: null, in_use: null })
    assert.equal(answers.heat_pump_state.pump_status, 'unavailable')
    assert.partialDeepStrictEqual(answers.house_calls, {
      call: null, heatRequested: null, heatPumpRunning: null, tankDeliveringHeat: null, coolingApparentVA: null,
    })
    assert.partialDeepStrictEqual(glance(reading), { percent: null, gallons: null, tankF: null })
    assert.partialDeepStrictEqual(siriState(reading), {
      tank_charge_pct: null, tank_gal: null, tank_temp_f: null, sanco2_w: null, heat_pump_status: 'unavailable',
    })
  })
}
