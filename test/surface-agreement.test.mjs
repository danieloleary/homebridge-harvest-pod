import assert from 'node:assert/strict'
import test from 'node:test'
import { costSentence } from '../packages/mcp/sentences.mjs'
import { podState } from '../packages/core/index.mjs'
import { mapLogger, mapNative } from '../packages/core/model.mjs'
import { surfaceReads } from './fixtures/surface-reads.mjs'
import { fixtureTime, iso } from './support.mjs'

const minute = 60_000
// Cross each independent snapshot with the three age bands. The raw SOC and
// expected display values differ in the capacity and disagreement cases.
const common = [
  { name: '100 watts and zero flow', soc: 110, percent: 50.3, gallons: 110, top: 145.4, watts: 100, draw: 0 },
  { name: '101 watts and a tiny trickle', soc: 73.2, percent: 33.4, gallons: 73.2, top: 143.4, watts: 101, draw: 0.0001 },
  { name: 'stored heat above capacity', soc: 260, percent: 100, gallons: 218.9, top: 147.5, watts: 1700, draw: 2.4,
    notice: /stored heat exceeds nominal capacity/ },
  { name: 'zero stored heat', soc: 0, percent: 0, gallons: 0, top: 139.1, watts: 0, draw: 0 },
  { name: 'missing top probe and pump power', soc: 88.5, percent: 40.4, gallons: 88.5, top: null, watts: null, draw: 0.0001 , notice: /did not include the tank-top temperature/ },
]
const nativeOnly = [
  { name: 'unknown tank capacity with positive SOC', soc: 150, percent: null, gallons: null, top: 145.7, watts: 101, draw: 0.0001,
    missingCapacity: true, notice: /Nominal capacity is unavailable/ },
  { name: 'unknown tank capacity with zero SOC', soc: 0, percent: null, gallons: 0, top: 141.2, watts: 100, draw: 0,
    missingCapacity: true },
]
const loggerOnly = [
  { name: 'two stored-heat readings disagree', soc: 120, loggedSoc: 110, reportedPercent: 50.3, percent: null, gallons: null,
    top: 145.1, watts: 100, draw: 0, notice: /stored-heat readings disagree/, spokenNotice: /readings disagree/, paused: true },
  { name: 'reported percentage disagrees with measured SOC', soc: 100, reportedPercent: 92, percent: 45.7, gallons: 100,
    top: 146.2, watts: 101, draw: 0.0001, notice: /Reported charge and stored heat disagree/, paused: true },
]

function sample(source, item) {
  if (source === 'native') {
    return mapNative({
      snapshot: {
        TS: fixtureTime, SOC: item.soc, T4: item.top, T1: 144, T2: 80, T10: 144,
        P1: item.watts, DF1: item.draw, DF2: 0, CALL: 0,
      },
      thermostat_call_mapping: { 0: 'OFF' },
    }, item.missingCapacity ? {} : { tank: { primary: { volume: 119 } } })
  }
  return mapLogger({
    timestamp: iso(fixtureTime), tank_gal: item.loggedSoc ?? item.soc, protocol_soc_gal: item.soc,
    tank_charge_pct: item.reportedPercent ?? item.percent, tank_top_f: item.top, tank_temp_f: 144, dhw_temp_f: 144,
    sanco2_w: item.watts, hot_water_gpm: item.draw, circ_pump_gpm: 0, thermostat_call: 'off',
  })
}

function answerValues(tank, pump) {
  return {
    percent: tank.percent ?? null, gallons: tank.equivalentGallons ?? null, top: tank.tank_temp_f,
    pump: pump.pump_status,
  }
}

function siriValues(siri) {
  return {
    percent: siri.tank_charge_pct, gallons: siri.tank_gal, top: siri.tank_temp_f, pump: siri.heat_pump_status,
  }
}

// A spoken answer may omit the independent thermometer when charge is
// unavailable. Every numerical charge or temperature claim it does make
// must match the corresponding structured reading.
function assertSpeech(tank, pump, expected, item, status) {
  const claims = pattern => [...tank.matchAll(pattern)].map(match => Number(match[1]))
  assert.deepEqual(claims(/\b(\d+(?:\.\d+)?) percent\b/g), expected.percent === null ? [] : [Math.round(expected.percent)])
  assert.deepEqual(claims(/\b(\d+(?:\.\d+)?) gallons? of hot water at 110 degrees Fahrenheit\b/g),
    expected.gallons === null ? [] : [Math.round(expected.gallons)])
  const spokenTop = claims(/\btank top (?:is|was) (-?\d+(?:\.\d+)?) degrees Fahrenheit\b/g)
  if (expected.percent !== null || expected.gallons !== null || spokenTop.length) {
    assert.deepEqual(spokenTop, expected.top === null ? [] : [expected.top])
  }
  if (status === 'dead') {
    assert.match(tank, /expired/)
    assert.match(pump, /expired.*can't tell if the heat pump is running now/)
  } else if (status === 'stale') {
    assert.match(tank, /stale/)
    assert.match(pump, /stale.*can't tell if the heat pump is running now/)
  } else if (expected.pump === 'unavailable') {
    assert.match(pump, /can't tell if the heat pump is running.*don't have a current power reading/)
  } else {
    const verb = expected.pump === 'running' ? 'running, drawing' : "resting, and I'm seeing"
    assert.equal(pump, `My heat pump is ${verb} ${item.watts} watts.`)
  }
  if (item.notice && status !== 'dead') assert.match(tank, item.spokenNotice ?? item.notice)
}

for (const [source, scenarios] of [['native', [...common, ...nativeOnly]], ['logger-db', [...common, ...loggerOnly]]]) {
  for (const item of scenarios) {
    test(`${source} ${item.name} agrees across MCP, REST, dashboard and Siri as it ages`, async t => {
      let clock = fixtureTime
      const now = () => clock
      t.mock.method(Date, 'now', now)
      const observation = sample(source, item)
      const state = podState({ source, latest: async () => observation }, { now })
      await state.refresh()
      const reads = await surfaceReads(t, state, now)
      for (const [status, age] of [['fresh', 0], ['stale', 40 * minute], ['dead', 65 * minute]]) {
        clock = fixtureTime + age
        const fresh = status === 'fresh'
        const dead = status === 'dead'
        const observedRunning = item.watts === null ? null : item.watts > 100
        const running = fresh ? observedRunning : null
        const pumpStatus = !fresh ? 'stale' : running === null ? 'unavailable' : running ? 'running' : 'idle'
        const expected = {
          percent: dead ? null : item.percent, gallons: dead ? null : item.gallons,
          top: dead ? null : item.top, pump: pumpStatus,
        }
        // No additional Pod poll or wall-clock advance occurs between clients.
        const [tank, pump, flow] = await Promise.all([
          reads.ask('tank_state'), reads.ask('heat_pump_state'), reads.ask('hot_water_running'),
        ])
        const [rest, view, siri, tankSpeech, pumpSpeech, glance] = await Promise.all([
          reads.get('/state.json'), reads.dashboard(), reads.get('/tank.json'),
          reads.get('/sentence?question=tank_state'), reads.get('/sentence?question=heat_pump_state'), reads.glance(),
        ])
        assert.ok(view, 'Homebridge dashboard read')
        const dashboardValues = {
          percent: view.observation?.ThermalBattery.percent ?? null,
          gallons: view.observation?.ThermalBattery.equivalentGallons ?? null,
          top: view.observation?.TankTemp.fahrenheit ?? null,
          pump: view.siri.heat_pump_status,
        }
        for (const [surface, values] of [
          ['MCP', answerValues(tank, pump)],
          ['REST', answerValues(rest.answers.tank_state, rest.answers.heat_pump_state)],
          ['dashboard', dashboardValues],
          ['Siri', siriValues(siri)],
          ['REST Siri projection', siriValues(rest.siri)],
        ]) {
          assert.deepEqual(values, expected, `${status}: ${surface}`)
        }
        assert.deepEqual(view, rest, `${status}: dashboard data path`)
        assert.partialDeepStrictEqual(glance, { percent: expected.percent, gallons: expected.gallons, tankF: expected.top })
        const meta = { source, status, observedAt: iso(fixtureTime), ageSeconds: age / 1000 }
        for (const surface of [tank, pump, flow, rest.meta, view.meta, siri, tankSpeech, pumpSpeech, glance]) {
          assert.partialDeepStrictEqual(surface, meta)
        }
        const notice = !dead && item.notice ? rest.meta.thermalNotice : undefined
        if (!dead && item.notice) assert.match(notice, item.notice)
        assert.equal(glance.notice, notice ?? null)
        const agreement = source === 'native' ? 'single' : item.loggedSoc === undefined ? 'agree' : 'disagree'
        for (const surface of [tank, pump, view.meta, rest.meta, siri, tankSpeech, pumpSpeech]) {
          assert.equal(surface.thermalNotice, notice)
          assert.equal(surface.estimatesPaused, !dead && item.paused ? true : undefined)
          assert.equal(surface.tankGallonsAgreement, agreement)
        }
        assert.equal(tank.availability, expected.percent === null && expected.gallons === null ? 'unavailable' : 'available')
        assert.equal(pump.running ?? null, running)
        assert.equal(pump.watts ?? null, fresh ? item.watts : null)
        assert.equal(siri.sanco2_w, fresh ? item.watts : null)
        if (dead) assert.equal(rest.observation, null)
        else assert.deepEqual(rest.observation.HeatPump, { running: observedRunning, watts: item.watts })
        const flowExpected = {
          hot_water_gpm: fresh ? item.draw : null,
          measured_flow: fresh ? item.draw > 0 : null,
          in_use: fresh ? item.draw >= 0.3 : null,
        }
        assert.partialDeepStrictEqual(flow, flowExpected)
        assert.partialDeepStrictEqual(rest.answers.hot_water_running, flowExpected)
        assert.equal(siri.hot_water_gpm, flowExpected.hot_water_gpm)
        assert.equal(view.observation?.WaterFlow.gallonsPerMinute ?? null, dead ? null : item.draw)
        if (fresh && item.draw === 0) assert.match(flow.sentence, /0 gallons per minute/)
        if (fresh && item.draw > 0 && item.draw < 0.3) assert.match(flow.sentence, /trickle.*less than 0\.3 gallons per minute/)
        for (const speech of [tankSpeech.sentence, siri.sentence, rest.answers.tank_state.sentence, view.siri.sentence]) {
          assert.equal(speech, tank.sentence)
        }
        for (const speech of [pumpSpeech.sentence, siri.heat_pump_sentence, rest.answers.heat_pump_state.sentence, view.siri.heat_pump_sentence]) {
          assert.equal(speech, pump.sentence)
        }
        assertSpeech(tank.sentence, pump.sentence, expected, item, status)
      }
    })
  }
}

test('spoken rounding leaves the reserve decision, measured flow and currency intact', async t => {
  const now = () => fixtureTime
  for (const source of ['native', 'logger-db']) {
    let observation = sample(source, { soc: 110.4, percent: 50.4, top: 142.34, watts: 1, draw: 0.004 })
    const state = podState({ source, latest: async () => observation }, { now, reserveGallons: 100.5, plannedGallons: 10 })
    const reads = await surfaceReads(t, state, now)
    await state.refresh()
    const tank = await reads.ask('tank_state')
    assert.partialDeepStrictEqual(tank, { equivalentGallons: 110.4, percent: 50.4, tank_temp_f: 142.34,
      gallons_above_reserve: 9.9, planned_gal: 10, enough_for_plan: false })
    assert.match(tank.sentence, /50 percent, about 110 gallons.*142\.3 degrees.*short/)
    const siri = await reads.get('/tank.json')
    assert.partialDeepStrictEqual(siri, { tank_gal: 110.4, tank_charge_pct: 50.4, hot_water_gpm: 0.004,
      tank_temp_f: 142.34, sentence: tank.sentence })
    assert.equal((await reads.get('/sentence')).sentence, tank.sentence)
    const water = await reads.ask('hot_water_now')
    assert.partialDeepStrictEqual(water, { gallonsPerMinute: 0.004, active: true,
      shower_in_progress: { hot_water_gpm: 0.004, measured_flow: true, in_use: false } })
    assert.match(water.shower_in_progress.sentence, /trickle/)
    assert.match(water.sentence, /less than 0\.3 gallons/)
    for (const sentence of [tank.sentence, tank.temperature_safety.sentence, water.sentence,
      water.shower_in_progress.sentence, (await reads.ask('hot_water_running')).sentence]) {
      assert.doesNotMatch(sentence, /\d\.\d{2,}/)
    }
    observation = sample(source, { soc: 110, percent: 50.3, top: 142.34, watts: 1, draw: 1.246 })
    await state.refresh()
    const precise = await reads.ask('hot_water_now')
    assert.equal(precise.gallonsPerMinute, 1.246)
    assert.match(precise.sentence, /1\.2 gallons per minute/)
    assert.equal((await reads.ask('tank_state')).percent, 50.3)
  }
  assert.match(costSentence({ cost: 1.23, currency: 'USD', coveredSeconds: 60, requestedSeconds: 60 }), /1\.23 US dollars/)
})
