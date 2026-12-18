import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, siriState } from '../packages/core/index.mjs'
import { mapLogger, mapNative } from '../packages/core/model.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fixtureTime, iso } from './support.mjs'

for (const [scenario, gallons, percent, usable, baths, showers] of [
  ['above capacity', 260, 100, 200, 6, 20],
  ['at capacity', 218.96, 100, 158.96, 5, 15],
  ['below reserve', 44, 20, 0, 0, 0],
]) {
  test(`synthetic SOC ${scenario} shares one gauge and an independent gallon budget`, async () => {
    const native = mapNative({ snapshot: { TS: fixtureTime, SOC: gallons } }, { tank: { primary: { volume: 119 } } })
    const logger = mapLogger({ timestamp: iso(fixtureTime), tank_gal: gallons, tank_charge_pct: gallons >= 218.96 ? 97 : percent })
    for (const sample of [native, logger]) {
      const state = podState({ source: sample.source, latest: async () => sample }, { now: () => fixtureTime })
      await state.refresh()
      const ask = askTools(state)
      const tank = await ask('tank_state')
      const exactPercent = percent === 100 ? 100 : 100 * gallons / 218.96
      assert.partialDeepStrictEqual(tank, { percent, exactPercent, equivalentGallons: gallons,
        soc_gal: gallons, gallons_above_reserve: usable })
      assert.match(tank.sentence, new RegExp(`at ${percent} percent`))
      assert.equal((await ask('time_to_full')).charge_percent, exactPercent)
      assert.partialDeepStrictEqual(await ask('showers_available'), { baths_available: baths, showers_available: showers })
      assert.partialDeepStrictEqual(siriState(state.read()), { tank_charge_pct: percent, tank_gal: gallons })
      assert.partialDeepStrictEqual(glance(state.read()), { percent, gallons, baths, showers })
    }
  })
}

test('synthetic logger-only percentages saturate without inventing gallons', () => {
  for (const [charge, percent] of [[120, 100], [-1, 0], [null, null]]) {
    const { ThermalBattery } = mapLogger({ timestamp: iso(fixtureTime), tank_charge_pct: charge })
    assert.partialDeepStrictEqual(ThermalBattery, { percent, equivalentGallons: null, exactPercent: null })
  }
})
