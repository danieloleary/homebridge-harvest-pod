import assert from 'node:assert/strict'
import { writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, tankSummary, transportFor } from '../packages/core/index.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { familyRows, familyTime, minute } from './fixtures/brain.mjs'
import { iso, loggerFixture, repo, scratch, toolArguments } from './support.mjs'

test('planned demand and complete uses share one budget at every source age', async t => {
  let age = 0
  const now = () => familyTime + age
  const { path, write } = loggerFixture(t, { rows: [{ time: familyTime, gallons: 110 }] })
  const state = podState(transportFor({ dbPath: path }), {
    now, plannedGallons: 51, reserveGallons: 60, galPerShower: 12, galPerBath: 25,
  })
  await state.refresh()
  const ask = askTools(state, { now })
  for (const [elapsed, confidence] of [[0, 'moderate'], [5 * minute, 'low'], [15 * minute, 'low'], [30 * minute, 'low'], [30 * minute + 1, 'unavailable']]) {
    age = elapsed
    const tank = await ask('tank_state')
    const uses = await ask('showers_available')
    for (const key of ['confidence', 'reserve_source', 'reserve_gal', 'soc_gal', 'gallons_above_reserve']) {
      assert.equal(tank[key], uses[key], key)
    }
    assert.equal(tank.confidence, confidence)
    const stale = elapsed > 30 * minute
    assert.equal(tank.enough_for_plan, stale ? null : false)
    assert.equal((await ask('tank_state', { plannedGallons: 50 })).enough_for_plan, stale ? null : true)
    assert.equal(uses.showers_available, stale ? null : 4)
    assert.equal(uses.baths_available, stale ? null : 2)
    assert.equal(uses.showers_after_one_bath, stale ? null : 2)
    if (confidence === 'low') {
      for (const answer of [tank, uses]) assert.match(answer.sentence, /minutes old.*missed/)
    }
  }
  age = 0
  for (const gallons of [null, 0, 60]) {
    write({ time: familyTime, gallons })
    await state.refresh()
    const tank = await ask('tank_state')
    assert.equal(tank.enough_for_plan, gallons === null ? null : false)
    assert.equal((await ask('showers_available')).showers_available, gallons === null ? null : 0)
    if (gallons === null) assert.match(tank.sentence, /can.t see a Thermal Battery reading/)
    else assert.match((await ask('showers_available')).sentence, /don't have enough above the reserve/)
  }
})

test('fractional gallons at a complete shower boundary agree with planned demand', async t => {
  const { path } = loggerFixture(t, { rows: [{ time: familyTime, gallons: 70.1 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => familyTime, galPerShower: 10.1, plannedGallons: 10.1 })
  const { observation, meta, answers } = await state.refresh()
  assert.equal(answers.tank_state.enough_for_plan, true)
  assert.equal(answers.showers_available.showers_available, 1)
  assert.match(tankSummary(observation, meta, 10.11).sentence, /short/)
})

test('a trickle is measurable without implying use across all three flow answers', async t => {
  const { path, write } = loggerFixture(t, { rows: [] })
  const state = podState(transportFor({ dbPath: path }), { now: () => familyTime })
  const ask = askTools(state)
  for (const [draw, measured_flow, in_use] of [[0, false, false], [0.1, true, false], [0.3, true, true], [null, null, null]]) {
    write({ time: familyTime, draw })
    await state.refresh()
    const water = await ask('hot_water_now')
    assert.equal(water.active, measured_flow)
    for (const answer of [water.shower_in_progress, await ask('hot_water_running'), await ask('shower_in_progress')]) {
      assert.partialDeepStrictEqual(answer, { measured_flow, in_use, hot_water_gpm: draw })
      if (draw === 0.1) assert.match(answer.sentence, /trickle/)
    }
  }
})

test('fixture grades cover 25 catalog questions and thirteen additions with validated output contracts', async t => {
  const catalog = readFileSync(join(repo, 'docs/HARVEST-POD-MCP-TEST-CASES.md'), 'utf8')
  const questions = [...catalog.matchAll(/^\d+\. \*\*(\w+)\*\*/gm)].map(match => match[1])
  assert.equal(questions.length, 25)
  const added = ['showers_available', 'shower_in_progress', 'hot_water_running', 'will_it_last', 'time_to_full',
    'yesterday_summary', 'week_summary', 'guests_tonight', 'laundry_ok', 'comfort_ledger', 'leak_watch', 'glance', 'selftest']
  assert.deepEqual(toolDefinitions.map(tool => tool.name), [...questions.slice(0, 10), ...added])
  const rows = [
    { time: familyTime - 45 * minute, gallons: 100, power: 0 },
    ...[100, 105, 110].map((gallons, i) => ({ time: familyTime - (40 - i * 5) * minute, gallons, power: 900 })),
  ]
  const { path } = loggerFixture(t, { rows: [...rows, ...familyRows] })
  let clock = familyTime
  const now = () => clock
  const range = { from: iso(clock - 15 * minute), to: iso(clock + minute) }
  const state = podState(transportFor({ dbPath: path }), { now })
  const evidencePath = join(scratch(t), 'paired.json')
  const ask = askTools(state, { now, evidencePath })
  for (const name of questions.slice(10)) assert.equal((await ask(name)).reason, 'unknown_tool', name)
  const validator = new AjvJsonSchemaValidator()
  const checks = toolDefinitions.map(tool => ({ ...tool, validate: validator.getValidator(tool.outputSchema) }))
  for (const status of ['unavailable', 'fresh', 'stale', 'dead']) {
    if (status === 'fresh') await state.refresh()
    if (status === 'stale') clock += 31 * minute
    if (status === 'dead') clock = familyTime + 60 * minute
    writeFileSync(evidencePath, JSON.stringify(status === 'unavailable' ? {} : {
      recovery: [{ date: '2026-01-05', room: 'A', observedAt: range.from, targetF: 68, actualF: 67 }],
      currency: 'USD', heatingIntervals: [{ ...range, kwh: 0, ratePerKwh: 0.1, window: 'Peak' }],
    }))
    for (const { name, inputSchema, validate } of checks) {
      const result = await ask(name, toolArguments(inputSchema, range))
      const check = validate(JSON.parse(JSON.stringify(result)))
      assert.ok(check.valid, `${name} ${status} ${check.errorMessage}`)
      assert.equal(validate({ ...result, ageSeconds: 'unknown' }).valid, false)
      assert.equal(validate({ ...result, units: {} }).valid, false)
      if (status === 'fresh') {
        const limited = ['energy_report', 'schedule_read'].includes(name)
        if (name === 'schedule_read') {
          assert.equal(result.last_charge_start, iso(familyTime - 40 * minute))
          assert.deepEqual(result.limits, ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'])
        }
        // The fixture history sits around familyTime, so the Pacific
        // yesterday and last-week windows can honestly lack samples.
        const noSamples = ['yesterday_summary', 'week_summary'].includes(name) &&
          result.reason === 'insufficient_samples'
        assert.equal(result.availability,
          limited || noSamples ? 'unavailable' : name === 'comfort_ledger' ? 'partial' : 'available', name)
        if (['cost_truth', 'last_night_recovery'].includes(name)) assert.equal(result.status, 'historical')
      }
    }
  }
})
