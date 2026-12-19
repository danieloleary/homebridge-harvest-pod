import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { loggerFixture } from './support.mjs'
import { familyTime, midCharge, minute, sampledEvening } from './fixtures/brain.mjs'

// Omit the interior of each gap, keeping samples at both boundaries.
async function forecast(t, { gaps = [], nulls = [], gallons = 36, tankGallons = 99,
  time = familyTime, options = {} } = {}) {
  const evening = sampledEvening(1, gallons)
  const start = evening[0].time
  const times = new Set(evening.map(({ time }) => (time - start) / minute))
  for (const boundary of gaps.flat()) times.add(boundary)
  const rows = [...times].sort((a, b) => a - b)
    .filter((time) => !gaps.some(([from, to]) => time > from && time < to))
    .map((time) => ({
      time: start + time * minute,
      draw: nulls.includes(time) ? null : evening[time / 5]?.draw ?? 0,
    }))
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 20), ...sampledEvening(2, 25), ...rows,
    { ...midCharge, time, gallons: tankGallons },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time, ...options })
  await state.refresh()
  return askTools(state)('will_it_last')
}

test('a perfect evening counts without scaling', async (t) => {
  const result = await forecast(t)
  assert.deepEqual(result.evenings[0], {
    ends_at: '2026-01-04T08:00:00.000Z', coverage_percent: 100, estimated: false,
  })
  assert.equal(result.estimated_draw_gal, 36)
  assert.doesNotMatch(result.sentence, /partial/)
})

test('90% coverage scales the remaining draw before comparing it with reserve', async (t) => {
  const result = await forecast(t, { gaps: [[0, 14], [200, 220], [466, 480]] })
  assert.equal(result.complete_evenings, 3)
  assert.equal(result.evenings[0].coverage_percent, 90)
  assert.equal(result.evenings[0].estimated, true)
  assert.equal(result.estimated_draw_gal, 40)
  assert.equal(result.lasts_to_next_charge, false)
  assert.equal(result.sentence, "I'm afraid my estimate puts us below reserve at midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 99 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 40 gallons of hot water if tonight follows a similar routine. That's roughly 4 showers or 1 shared bath at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start. My estimate leans on partial evenings.")
})

test('76% coverage fails even with each gap below 45 minutes', async (t) => {
  const result = await forecast(t, { gaps: [[0, 40], [200, 240], [300, 335.2]] })
  assert.equal(result.complete_evenings, 2)
  assert.equal(result.reason, 'insufficient_evening_history')
})

test('one 50-minute gap disqualifies an otherwise well sampled evening', async (t) => {
  const result = await forecast(t, { gaps: [[200, 250]] })
  assert.equal(result.complete_evenings, 2)
  assert.equal(result.estimated_draw_gal, null)
})

test('a null stretch removes adjoining intervals and is disclosed even when another evening wins', async (t) => {
  const result = await forecast(t, { nulls: [175, 180, 185], gallons: 50 })
  assert.equal(result.evenings[0].coverage_percent, 460 / 480 * 100)
  assert.equal(result.estimated_draw_gal, 25)
  assert.match(result.sentence, /partial evenings/)
})

test('85% coverage and a 45-minute gap are inclusive, including at midnight', async (t) => {
  const result = await forecast(t, { gaps: [[0, 27], [435, 480]] })
  assert.equal(result.evenings[0].coverage_percent, 85)
  assert.equal(result.estimated_draw_gal, 43)
})

test('an extra second beyond either evening limit removes the third evening', async (t) => {
  const second = 1 / 60
  for (const gaps of [[[0, 27 + second], [435, 480]], [[435 - second, 480]], [[0, 45 + second]]]) {
    const answer = await forecast(t, { gaps })
    assert.equal(answer.complete_evenings, 2)
    assert.equal(answer.reason, 'insufficient_evening_history')
    assert.equal(answer.lasts_to_next_charge, null)
  }
})

test('a null endpoint cancels the preceding draw while a measured zero closes it', async (t) => {
  const unknown = await forecast(t, { nulls: [185] })
  assert.equal(unknown.evenings[0].coverage_percent, 470 / 480 * 100)
  assert.equal(unknown.estimated_draw_gal, 25)
  assert.match(unknown.sentence, /partial evenings/)
  const zero = await forecast(t)
  assert.equal(zero.estimated_draw_gal, 36)
})

test('a partial evening counts only the remaining fraction of a draw at observation time', async (t) => {
  // The reading lands two minutes into a five-minute draw. At 90% coverage
  // the remaining 3 × 2 gallons become 6.67, rounded up to seven.
  const evening = sampledEvening(1, 10).slice(5, 92)

  // Leave 23 minutes at the start and 25 at the end uncovered.
  evening.unshift({ time: evening[0].time - 2 * minute, draw: 0 })
  const time = familyTime + 62 * minute
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 0), ...sampledEvening(2, 0), ...evening, { time, gallons: 66 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time + 5 * minute })
  await state.refresh()
  const answer = await askTools(state)('will_it_last')
  assert.equal(answer.evenings[0].coverage_percent, 90)
  assert.equal(answer.estimated_draw_gal, 7)
  assert.equal(answer.lasts_to_next_charge, false)
})

test('synthetic busy evening gives good news first and translates demand using household sizes', async t => {
  const answer = await forecast(t, { tankGallons: 205, gallons: 70 })
  assert.partialDeepStrictEqual(answer, {
    lasts_to_next_charge: true, soc_gal: 205, reserve_gal: 60, reserve_source: 'default',
    gallons_above_reserve: 145, estimated_draw_gal: 70, complete_evenings: 3,
  })
  assert.equal(answer.sentence, "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 205 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 70 gallons of hot water if tonight follows a similar routine. That's roughly 7 showers or 2 shared baths at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start.")
})

test('synthetic custom estimates and reserve stay distinct from the forecast verdict', async t => {
  const answer = await forecast(t, { tankGallons: 205.2, gallons: 72,
    options: { reserveGallons: 61.2, galPerShower: 12, galPerBath: 36 } })
  assert.partialDeepStrictEqual(answer, {
    lasts_to_next_charge: true, soc_gal: 205.2, reserve_gal: 61.2, reserve_source: 'configured',
    gallons_above_reserve: 144, estimated_draw_gal: 72,
  })
  assert.equal(answer.sentence, "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of about 205 gallons of hot water at 110 degrees Fahrenheit, with about 61 gallons as my configured reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 72 gallons of hot water if tonight follows a similar routine. That's roughly 6 showers or 2 shared baths at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start.")
})

test('synthetic invalid use sizes suppress only their own translations', async t => {
  const onlyBath = await forecast(t, { tankGallons: 205, gallons: 70,
    options: { galPerShower: -1, galPerBath: 35 } })
  assert.equal(onlyBath.lasts_to_next_charge, true)
  assert.equal(onlyBath.sentence, "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 205 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 70 gallons of hot water if tonight follows a similar routine. That's roughly 2 shared baths at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start.")
  const neither = await forecast(t, { tankGallons: 205, gallons: 70,
    options: { galPerShower: -1, galPerBath: 0 } })
  assert.equal(neither.lasts_to_next_charge, true)
  assert.equal(neither.sentence, "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 205 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 70 gallons of hot water if tonight follows a similar routine. I've left out home heating and tank heat loss. I don't know when charging will start.")
})

test('synthetic zero draw still respects reserve, and the early hour is disclosed', async t => {
  const answer = await forecast(t, { time: familyTime + 3 * 60 * minute, tankGallons: 59 })
  assert.partialDeepStrictEqual(answer, {
    estimated_draw_gal: 0, gallons_above_reserve: 0, lasts_to_next_charge: false,
  })
  assert.equal(answer.sentence, "I'm afraid my estimate puts us below reserve at midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 59 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 0 gallons of hot water if tonight follows a similar routine. I've left out home heating and tank heat loss. I don't know when charging will start.")

  const early = await forecast(t, { time: familyTime - 150 * minute, tankGallons: 205, gallons: 70 })
  assert.partialDeepStrictEqual(early, { estimated_draw_gal: 120, lasts_to_next_charge: true })
  assert.equal(early.sentence, "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific. That's when the lower rate starts on the EV2-A plan I'm assuming. I've got the equivalent of 205 gallons of hot water at 110 degrees Fahrenheit, with 60 gallons as my assumed reserve target. Based on 3 of the last 7 evenings, I'd budget for up to an estimated 120 gallons of hot water if tonight follows a similar routine. That's roughly 12 showers or 4 shared baths at my estimated sizes. I've left out home heating and tank heat loss. I don't know when charging will start. My evening history starts at 4 p.m.")
})
