import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, siriState } from '../packages/core/index.mjs'
import { mapLogger, mapNative } from '../packages/core/model.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fixtureTime, iso } from './support.mjs'

for (const [scenario, gallons, percent, usable, baths, showers] of [
  ['above capacity', 260, 100, 158.9, 5, 15],
  ['at capacity', 218.9, 100, 158.9, 5, 15],
  ['one gallon over capacity', 219.9, 100, 158.9, 5, 15],
  ['below reserve', 44, 20.1, 0, 0, 0],
]) {
  test(`synthetic SOC ${scenario} shares one gauge and the capped gallon budget`, async () => {
    const native = mapNative({ snapshot: { TS: fixtureTime, SOC: gallons } }, { tank: { primary: { volume: 119 } } })
    const logger = mapLogger({ timestamp: iso(fixtureTime), tank_gal: gallons, tank_charge_pct: percent })
    for (const sample of [native, logger]) {
      const state = podState({ source: sample.source, latest: async () => sample }, { now: () => fixtureTime })
      await state.refresh()
      const ask = askTools(state)
      const tank = await ask('tank_state')
      const exactPercent = percent === 100 ? 100 : 100 * gallons / 218.9
      const capped = Math.min(gallons, 218.9)
      assert.partialDeepStrictEqual(tank, { percent, exactPercent, equivalentGallons: capped,
        soc_gal: capped, gallons_above_reserve: usable })
      if (gallons > capped) {
        assert.equal(sample.thermalEvidence.socGallons, gallons)
        assert.match(tank.thermalNotice, /exceeds nominal capacity/)
      }
      assert.match(tank.sentence, new RegExp(`at ${Math.round(percent)} percent`))
      assert.equal((await ask('time_to_full')).charge_percent, percent)
      assert.partialDeepStrictEqual(await ask('showers_available'), { baths_available: baths, showers_available: showers })
      assert.partialDeepStrictEqual(siriState(state.read()), { tank_charge_pct: percent, tank_gal: capped })
      assert.partialDeepStrictEqual(glance(state.read()), { percent, gallons: capped, baths, showers })
    }
  })
}

test('synthetic logger-only percentages remain unavailable without SOC', () => {
  for (const [charge, percent] of [[120, null], [-1, null], [96.3, null], [null, null]]) {
    const { ThermalBattery } = mapLogger({ timestamp: iso(fixtureTime), tank_charge_pct: charge })
    assert.partialDeepStrictEqual(ThermalBattery, { percent, equivalentGallons: null, exactPercent: null })
  }
})
