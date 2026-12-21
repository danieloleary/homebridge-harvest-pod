import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fake, loggerFixture } from './support.mjs'
import { openTankProperties } from './fixtures/brain.mjs'

const capacity = 119 * 1.84
const cases = [
  { name: 'Dec 20 both cold (synthetic reconstruction)', percent: 100, t1: 85, t10: 83, disagreement: true },
  { name: 'Dec 21 mixed (requested replay)', percent: 96.3, t1: 104.4, t10: 83.9, topF: 146.7, disagreement: true },
  { name: 'cold T1 alone', percent: 96.3, t1: 83.9, t10: 120, disagreement: true },
  { name: 'cold T10 with missing T1', percent: 96.3, t1: null, t10: 83.9, disagreement: true },
  { name: 'gate boundary', percent: 95, t1: 99.9, t10: 115, disagreement: true },
  { name: 'below near-full threshold', percent: 94, t1: 85, t10: 83, disagreement: false },
  { name: 'near-full with no probes', percent: 100, t1: null, t10: null, disagreement: null },
  { name: 'cold boundary', percent: 100, t1: 100, t10: 115, disagreement: false },
  { name: 'genuinely hot synthetic snapshot', percent: 100, t1: 146.7, t10: 120, disagreement: false },
]

for (const source of ['native', 'logger-db']) {
  test(`${source} replays near-full temperature disagreement through the shared owner model`, async t => {
    for (const sample of cases) await t.test(sample.name, async t => {
      // The audit supplied the top temperature, but no verified protocol key.
      // Keep it as fixture context; never invent a mapping from its value.
      const { percent, t1, t10, disagreement } = sample
      const time = Date.UTC(2026, 11, sample.name.startsWith('Dec 20') ? 20 : 21, 12)
      const gallons = capacity * percent / 100
      const now = () => time
      let transport, original, path
      if (source === 'native') {
        const { host, pod } = await fake(t, { now, properties: openTankProperties })
        pod.observe({ TS: time, SOC: gallons, T1: t1, T10: t10, P1: 0, DF1: 0, DF2: 0 })
        transport = transportFor({ host })
      } else {
        ({ path } = loggerFixture(t, { rows: [{ time, gallons, rawGallons: gallons, charge: percent, tank: t1, mixed: t10, power: 0 }] }))
        original = readFileSync(path)
        transport = transportFor({ dbPath: path })
      }
      const state = podState(transport, { now, reserveGallons: 60, plannedGallons: 30 })
      const reading = await state.refresh()
      const ask = askTools(state, { now })
      const [tank, counts, refill, forecast, water, guests, health] = await Promise.all([
        ask('tank_state', { plannedGallons: 30 }), ask('showers_available'), ask('time_to_full'),
        ask('will_it_last'), ask('hot_water_now'), ask('guests_tonight', { showers: 2, baths: 1 }), ask('system_health'),
      ])
      assert.equal(reading.meta.status, 'fresh')
      assert.deepEqual(reading.observation.unverifiedProbes, { T1: t1, T10: t10 })
      assert.equal(reading.observation.TankTemp.fahrenheit, null)
      assert.equal(reading.observation.HotWaterTemp.fahrenheit, null)
      assert.equal(tank.equivalentGallons, gallons)
      assert.ok(Math.abs(tank.exactPercent - percent) < 1e-9)
      assert.equal(tank.temperature_disagreement, disagreement)
      assert.equal(health.temperature_disagreement, disagreement)
      assert.equal(tank.tank_temp_f, null)
      assert.equal(tank.hot_water_temp_f, null)
      assert.equal(water.temperatureF, null)
      assert.equal(water.gallonsPerMinute, 0)
      assert.equal(tank.temperature_safety.tank_at_or_below_floor, null)
      assert.equal(tank.temperature_safety.mixed_above_ceiling, null)
      assert.equal(siriState(reading).temperature_disagreement, disagreement)
      assert.equal(glance(reading).temperatureDisagreement, disagreement)
      if (disagreement) {
        for (const answer of [tank, counts, refill, forecast, guests, health]) assert.match(answer.sentence, /readings disagree/)
        assert.equal(tank.enough_for_plan, null)
        assert.equal(counts.showers_available, null)
        assert.equal(counts.baths_available, null)
        assert.equal(counts.showers_after_one_bath, null)
        assert.equal(refill.minutes_to_full, null)
        assert.equal(refill.gallons_to_full, null)
        assert.equal(refill.reason, 'temperature_disagreement')
        assert.equal(forecast.lasts_to_next_charge, null)
        assert.equal(guests.enough_for_plan, null)
        assert.partialDeepStrictEqual(glance(reading), { baths: null, showers: null, refillMinutes: null })
      } else {
        assert.equal(counts.showers_available, Math.floor((gallons - 60) / 10))
        assert.equal(counts.baths_available, Math.floor((gallons - 60) / 30))
        if (percent === 100) assert.equal(refill.minutes_to_full, 0)
      }
      if (path) assert.deepEqual(readFileSync(path), original)
    })
  })
}
