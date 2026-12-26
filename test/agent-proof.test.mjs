import assert from 'node:assert/strict'
import test from 'node:test'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, transportFor } from '../packages/core/index.mjs'
import { toolDefinitions as catalog } from '../packages/mcp/catalog.mjs'
import { toolDefinitions } from '../packages/mcp/tools.mjs'
import { familyRows, familyTime, minute } from './fixtures/brain.mjs'
import { surfaceReads } from './fixtures/surface-reads.mjs'
import { loggerFixture } from './support.mjs'

test('both catalog entry points give a named companion and a limit for every tool', () => {
  assert.equal(toolDefinitions, catalog)
  for (const { name, description } of catalog) {
    const other = catalog.find(tool => tool.name !== name && description.includes('Use ' + tool.name))
    assert.ok(other, name)
    assert.match(description, /cannot|only|exclude|neither|assumed|no standing|not a verified/i, name)
    assert.match(description, /headline\.verdict.*caveats/, name)
  }
  const schedule = catalog.find(tool => tool.name === 'schedule_read')
  assert.match(schedule.description, /schedule_intervals_uncaptured.*reserve_read_contract_uncaptured/)
  assert.match(schedule.description, /heat_pump_state for live pump status/)
  for (const [name, companion] of [['will_it_last', 'schedule_read'], ['schedule_read', 'will_it_last'],
    ['hot_water_now', 'hot_water_running'], ['shower_in_progress', 'hot_water_running']]) {
    assert.ok(catalog.find(tool => tool.name === name).description.includes(companion))
  }
})

async function fixture(t, rows) {
  let clock = familyTime
  const now = () => clock
  t.mock.method(Date, 'now', now)
  const { path } = loggerFixture(t, { rows })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const read = t.mock.method(state, 'read')
  const { client } = await surfaceReads(t, state, now)
  const { tools } = await client.listTools()
  assert.deepEqual(tools, catalog)
  const validator = new AjvJsonSchemaValidator()
  const schemas = new Map(tools.map(tool => [tool.name, validator.getValidator(tool.outputSchema)]))
  async function call(name, args = {}) {
    const before = read.mock.callCount()
    const result = await client.callTool({ name, arguments: args })
    assert.equal(read.mock.callCount() - before, result.isError ? 0 : 1, name)
    const data = result.structuredContent
    assert.deepEqual(JSON.parse(result.content[0].text), data)
    const check = schemas.get(name)(data)
    assert.ok(check.valid, check.errorMessage)
    assert.equal(data.serverVersion, client.getServerVersion().version)
    assert.equal(data.headline.verdict, data.sentence)
    if (data.availability === 'unavailable') assert.ok(data.reason && data.fix)
    return data
  }
  return { call, client, read, state, age: minutes => { clock = familyTime + minutes * minute } }
}

test('glance, selftest and the current-state resource share one observation per SDK call', async t => {
  const { call, client, read, age, state } = await fixture(t, familyRows)
  const { prompts, resources } = client.getServerCapabilities()
  assert.deepEqual(prompts, {})
  assert.deepEqual(resources, {})
  const listed = await client.listPrompts()
  assert.deepEqual(listed.prompts.map(p => p.name), ['glance', 'overnight', 'selftest'])
  for (const { name } of listed.prompts) {
    const { messages } = await client.getPrompt({ name })
    assert.equal(messages[0].role, 'user')
    assert.match(messages[0].content.text, name === 'overnight' ? /will_it_last.*schedule_read/ : new RegExp(name))
  }
  await assert.rejects(client.getPrompt({ name: 'unknown' }), /Unknown prompt/)
  await assert.rejects(client.getPrompt({ name: 'glance', arguments: { path: 'canary' } }), /Invalid parameters/)
  const { resources: list } = await client.listResources()
  assert.deepEqual(list.map(r => r.uri), ['harvest://current-state'])
  await assert.rejects(client.readResource({ uri: 'harvest://unknown' }), /Unknown resource/)
  const glance = await call('glance')
  const tank = await call('tank_state')
  const forecast = await call('will_it_last')
  assert.deepEqual(glance.headline, { verdict: glance.sentence, percent: tank.percent, gallons: tank.equivalentGallons })
  assert.partialDeepStrictEqual(glance, { availability: 'available', complete_evenings: 3, estimated_draw_gal: 40,
    lasts_to_next_charge: true, gallons_above_reserve: 50, running: false, pump_status: 'idle', sourceReachable: true })
  assert.equal(glance.cheap_window_starts_at, forecast.cheap_window_starts_at)
  assert.match(glance.sentence, /50 percent.*110 gallons.*midnight Pacific.*resting.*logger/)
  assert.ok(glance.caveats.some(c => c.reason === 'storage_at_or_below_floor'))
  const before = read.mock.callCount()
  const { contents } = await client.readResource({ uri: list[0].uri })
  assert.equal(read.mock.callCount() - before, 1)
  assert.equal(contents[0].mimeType, 'application/json')
  assert.deepEqual(JSON.parse(contents[0].text), glance)
  const overnight = await call('will_it_last', { horizon: 'tomorrow_morning' })
  const schedule = await call('schedule_read')
  for (const field of ['ratePlan', 'intervals', 'reserve', 'last_charge_start', 'limits']) {
    assert.deepEqual(overnight.schedule_read[field], schedule[field])
  }
  assert.equal(overnight.reason, 'forecast_horizon')
  assert.match(overnight.headline.verdict, /January 5, 2026.*schedule or reserve/)
  state.settings = async () => { throw new Error('synthetic settings failure') }
  const failed = await call('will_it_last', { horizon: 'tomorrow_night' })
  assert.equal(failed.reason, 'forecast_horizon')
  assert.equal(failed.schedule_read.reason, 'read_failed')
  assert.ok(failed.schedule_read.fix)
  assert.doesNotMatch(JSON.stringify(failed), /synthetic settings failure/)
  const diagnostic = await call('selftest')
  assert.equal(diagnostic.ok, true)
  assert.equal(diagnostic.passed, diagnostic.total)
  assert.deepEqual(diagnostic.checks.map(c => c.name), ['source', 'freshness', 'charge', 'pump', 'flow', 'forecast'])
  age(31)
  const stale = await call('glance')
  assert.partialDeepStrictEqual(stale, { status: 'stale', availability: 'partial', ageSeconds: 1860,
    headline: { percent: tank.percent, gallons: tank.equivalentGallons }, running: null, watts: null,
    lasts_to_next_charge: null, forecast_reason: 'stale', pump_status: 'stale' })
  assert.match(stale.sentence, /stale.*last saw/)
  assert.equal((await call('selftest')).ok, false)
  age(60)
  const dead = await call('glance')
  assert.partialDeepStrictEqual(dead, { status: 'dead', percent: null, equivalentGallons: null, running: null,
    lasts_to_next_charge: null, forecast_reason: 'dead' })
  for (const name of ['glance', 'selftest']) {
    const error = await call(name, { extra: true })
    assert.equal(error.reason, 'invalid_arguments')
    assert.deepEqual(error.headline, { verdict: error.sentence, percent: null, gallons: null })
  }
})

test('glance keeps zero and false distinct from missing inputs and missing history', async t => {
  const { call } = await fixture(t, [...familyRows, { time: familyTime, gallons: 0, power: 0, draw: 0 }])
  const zero = await call('glance')
  assert.partialDeepStrictEqual(zero, { availability: 'available', percent: 0, equivalentGallons: 0,
    headline: { percent: 0, gallons: 0 }, running: false, watts: 0, lasts_to_next_charge: false,
    gallons_above_reserve: 0, forecast_reason: null })
  assert.match(zero.sentence, /0 percent.*0 gallons.*dip below/)
  assert.equal((await call('selftest')).ok, true)
  assert.equal((await call('hot_water_running')).measured_flow, false)
})

test('glance and selftest name missing readings and insufficient evening history', async t => {
  const { call } = await fixture(t, [{ time: familyTime, gallons: 110, power: null, draw: null }])
  const data = await call('glance')
  assert.partialDeepStrictEqual(data, { availability: 'partial', running: null, watts: null,
    lasts_to_next_charge: null, forecast_reason: 'insufficient_evening_history', complete_evenings: 0 })
  assert.match(data.headline.verdict, /need 3 evenings of flow readings/)
  assert.ok(data.headline.verdict.split(/\s+/).length < 60)
  for (const reason of ['insufficient_evening_history', 'pump_power_unavailable']) {
    assert.ok(data.caveats.some(c => c.reason === reason && c.fix))
  }
  const diagnostic = await call('selftest')
  assert.equal(diagnostic.ok, false)
  assert.deepEqual(diagnostic.checks.filter(c => !c.passed).map(c => c.name), ['pump', 'flow', 'forecast'])
  assert.ok(diagnostic.checks.filter(c => !c.passed).every(c => c.reason && c.fix))
})

test('glance cannot infer an idle pump or charge from an empty logger', async t => {
  const { call } = await fixture(t, [])
  const data = await call('glance')
  assert.partialDeepStrictEqual(data, { status: 'unavailable', running: null, watts: null, lasts_to_next_charge: null,
    headline: { percent: null, gallons: null } })
  assert.ok(data.caveats.some(c => c.field === 'observation'))
  assert.equal(data.availability, 'unavailable')
})
