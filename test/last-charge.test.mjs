import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { loggerFixture } from './support.mjs'

const now = () => familyTime

test('schedule_read names the last observed recharge start from history', async t => {
  const { path } = loggerFixture(t, { rows: [
    { time: familyTime - 120 * minute, power: 0 },
    { time: familyTime - 115 * minute, power: 0 },
    { time: familyTime - 110 * minute, power: 1500, gallons: 50 },
    { time: familyTime - 105 * minute, power: 1500, gallons: 55 },
    { time: familyTime - 100 * minute, power: 1500, gallons: 60 },
    { time: familyTime - 95 * minute, power: 0 },
    { time: familyTime - 30 * minute, power: 0 },
    { time: familyTime, power: 0 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const schedule = await ask('schedule_read')
  assert.equal(schedule.last_charge_start, new Date(familyTime - 110 * minute).toISOString())
  assert.match(schedule.sentence, /I last saw the tank start recharging at .* Pacific/)
})

test('schedule_read stays silent about a recharge it never saw', async t => {
  const { path } = loggerFixture(t, { rows: [
    { time: familyTime - 30 * minute, power: 0 },
    { time: familyTime, power: 0 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const schedule = await ask('schedule_read')
  assert.equal(schedule.last_charge_start, null)
  assert.doesNotMatch(schedule.sentence, /start recharging/)
})
