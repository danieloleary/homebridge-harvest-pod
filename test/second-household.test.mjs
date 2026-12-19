import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { syntheticHouseholdAccess } from '../packages/mcp/second-household.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/tools.mjs'
import { fixtureTime, iso, loggerFixture, fake } from './support.mjs'

// All identities, observations and grants in this suite are synthetic.
const first = 'synthetic-house-a'
const second = 'synthetic-house-b'
const binding = (householdId, state, bridgeId = householdId.replace('house', 'bridge')) => ({
  synthetic: true, householdId, bridgeId, state,
})
const minute = 60_000
const range = { from: iso(fixtureTime - 15 * minute), to: iso(fixtureTime + minute) }
const denied = /household_access_denied/

function countReads(state) {
  const count = { read: 0, history: 0, refresh: 0 }
  const reader = { ...state,
    read(...args) { count.read++; return state.read(...args) },
    history(...args) { count.history++; return state.history(...args) },
    refresh() { count.refresh++; throw Error('Unexpected reader poll') },
  }
  return { reader, count }
}

async function setup(t) {
  let time = fixtureTime
  const now = () => time
  let verifyReadOnly = () => {}
  t.after(() => verifyReadOnly())
  const a = loggerFixture(t, { rows: [-15, -10, -5, 0].map((offset) => ({
    time: fixtureTime + offset * minute, charge: 32, gallons: 48.6, draw: 0,
  })) })
  const b = loggerFixture(t, { rows: [-15, -10, -5, 0].map((offset) => ({
    time: fixtureTime + offset * minute, charge: 81, gallons: 160, draw: offset === 0 ? 0 : 2,
  })) })
  const states = [a, b].map(({ path }) => podState(transportFor({ dbPath: path }), { now }))
  await Promise.all(states.map(state => state.refresh()))
  const [one, two] = states.map(countReads)
  const events = []
  const { client, owners } = syntheticHouseholdAccess([binding(first, one.reader), binding(second, two.reader)], {
    now, onEvent: (level, event, fields) => events.push({ level, event, ...fields }),
  })
  const original = [a, b].map(({ path }) => readFileSync(path))
  verifyReadOnly = () => {
    assert.deepEqual([a, b].map(({ path }) => readFileSync(path)), original)
    assert.equal(one.count.refresh + two.count.refresh, 0)
  }
  return { client, a: owners.get(first), b: owners.get(second), states, one, two, events, now,
    advance: ms => { time += ms } }
}

test('synthetic households have distinct canonical tank and historical answers at identical timestamps', async (t) => {
  const { client, a, b, states, now, one, two } = await setup(t)
  const tankA = a.grant('tank.read')
  const tankB = b.grant('tank.read')
  const historyA = a.grant('flow.history')
  const historyB = b.grant('flow.history')
  const [fullA, fullB, drawsA, drawsB] = await Promise.all([
    client.call(first, tankA.token, 'tank_state'), client.call(second, tankB.token, 'tank_state'),
    client.call(first, historyA.token, 'flow_events', range), client.call(second, historyB.token, 'flow_events', range),
  ])
  assert.deepEqual(fullA, { synthetic: true, householdId: first, answer: await askTools(states[0], { now })('tank_state') })
  assert.deepEqual(fullB, { synthetic: true, householdId: second, answer: await askTools(states[1], { now })('tank_state') })
  assert.equal(fullA.answer.percent, 32)
  assert.equal(fullB.answer.percent, 81)
  assert.equal(fullA.answer.observedAt, fullB.answer.observedAt)
  assert.deepEqual(drawsA.answer, await askTools(states[0], { now })('flow_events', range))
  assert.deepEqual(drawsB.answer, await askTools(states[1], { now })('flow_events', range))
  assert.equal(drawsA.answer.events.length, 0)
  assert.ok(drawsB.answer.events.length > 0)
  assert.deepEqual(one.count, { read: 2, history: 1, refresh: 0 })
  assert.deepEqual(two.count, { read: 2, history: 1, refresh: 0 })
  // Even an in-process caller cannot mutate the canonical result or catalog.
  fullA.answer.units.tank_temp_f = 'synthetic-tampered'
  assert.notEqual((await client.call(first, tankA.token, 'tank_state')).answer.units.tank_temp_f, 'synthetic-tampered')
  const listed = client.list(first, tankA.token)
  listed.tools[0].inputSchema.properties = {}
  assert.deepEqual(client.list(first, tankA.token).tools, toolDefinitions.filter(tool => tool.name === 'tank_state'))
})

test('synthetic household and scope substitution, missing credentials and writes deny before any reader is reached', async (t) => {
  const { client, a, b, one, two, events } = await setup(t)
  const tankA = a.grant('tank.read')
  const historyB = b.grant('flow.history')
  for (const [house, token] of [[second, tankA.token], [first, historyB.token],
    ['synthetic-house-unknown', tankA.token], [undefined, tankA.token], [first, undefined],
    [first, tankA.token + 'x'], [first, tankA.id], [first, {}]]) {
    assert.throws(() => client.list(house, token), denied)
    await assert.rejects(client.call(house, token, 'tank_state'), denied)
  }
  assert.deepEqual(client.list(first, tankA.token).tools.map(tool => tool.name), ['tank_state'])
  assert.deepEqual(client.list(second, historyB.token).tools.map(tool => tool.name), ['flow_events'])
  for (const { name } of toolDefinitions.filter(tool => tool.name !== 'tank_state')) {
    await assert.rejects(client.call(first, tankA.token, name, range), denied)
  }
  for (const name of ['boost_hot_water', 'set_reserve', 'constructor', 'refresh', 'tank_state']) {
    await assert.rejects(client.call(second, historyB.token, name), denied)
  }
  for (const args of [{ householdId: second }, { bridgeId: 'synthetic-bridge-b' }, { scope: 'flow.history' },
    { plannedGallons: -1 }, null, []]) {
    await assert.rejects(client.call(first, tankA.token, 'tank_state', args), denied)
  }
  await assert.rejects(client.call(second, historyB.token, 'flow_events', { ...range, householdId: first }), denied)
  await assert.rejects(client.call(second, historyB.token, 'flow_events', {}), denied)
  assert.throws(() => a.grant('constructor'), denied)
  assert.throws(() => a.grant('owner'), denied)
  assert.equal(a.revoke(historyB.id), false)
  assert.equal(client.list(second, historyB.token).tools.length, 1)
  assert.deepEqual(one.count, { read: 0, history: 0, refresh: 0 })
  assert.deepEqual(two.count, { read: 0, history: 0, refresh: 0 })
  assert.ok(events.some(event => event.level === 'warn' && event.operation === 'call' && event.outcome === 'denied'))
  assert.ok(events.some(event => event.level === 'info' && event.operation === 'list' && event.outcome === 'allowed'))
  const log = JSON.stringify(events)
  for (const privateValue of [first, second, tankA.token, tankA.id, historyB.token, historyB.id, range.from, range.to]) {
    assert.ok(!log.includes(privateValue))
  }
  for (const event of events) {
    assert.deepEqual(Object.keys(event).sort(), ['event', 'level', 'operation', 'outcome'])
    assert.equal(event.event, 'second_house_auth')
  }
})

test('synthetic revocation and expiry isolate grants and recheck asynchronous history before releasing it', { timeout: 10000 }, async (t) => {
  const { states, now, advance } = await setup(t)
  let unblock
  let started
  const hold = () => new Promise(resolve => { unblock = resolve; started() })
  const { client, owners } = syntheticHouseholdAccess([
    binding(first, { ...states[0], async history(...args) { await hold(); return states[0].history(...args) } }),
    binding(second, states[1]),
  ], { now })
  const a = owners.get(first)
  const b = owners.get(second)
  const tankB = b.grant('tank.read')
  const historyA = a.grant('flow.history')
  const ready = new Promise(resolve => { started = resolve })
  const pending = client.call(first, historyA.token, 'flow_events', range)
  await ready
  assert.equal(a.revoke(historyA.id), true)
  const revoked = assert.rejects(pending, denied)
  unblock()
  await revoked
  assert.throws(() => client.list(first, historyA.token), denied)
  assert.equal((await client.call(second, tankB.token, 'tank_state')).answer.percent, 81)

  const next = a.grant('flow.history')
  const waiting = new Promise(resolve => { started = resolve })
  const late = client.call(first, next.token, 'flow_events', range)
  await waiting
  advance(next.expiresAt - now())
  const expired = assert.rejects(late, denied)
  unblock()
  await expired
  assert.throws(() => client.list(first, next.token), denied)
  const freshB = b.grant('tank.read')
  assert.equal((await client.call(second, freshB.token, 'tank_state')).answer.percent, 81)
  advance(-1)
  assert.throws(() => client.list(second, freshB.token), denied)
})

test('synthetic Native and logger households keep their own source clock and missing values', async (t) => {
  let time = fixtureTime
  const now = () => time
  const { host, pod } = await fake(t, { scenario: 'heat-call', now })
  const native = podState(transportFor({ host }), { now })
  const { path, write } = loggerFixture(t, { rows: [{ charge: 0, gallons: 0, power: null, tank: null }] })
  const logger = podState(transportFor({ dbPath: path }), { now })
  await Promise.all([native.refresh(), logger.refresh()])
  const { client, owners } = syntheticHouseholdAccess([binding(first, native), binding(second, logger)], { now })
  const read = (house) => client.call(house, owners.get(house).grant('tank.read').token, 'tank_state')
  const initialRequests = pod.requests.length
  const zero = (await read(second)).answer
  assert.equal(zero.source, 'logger-db')
  assert.equal(zero.percent, 0)
  assert.equal(zero.equivalentGallons, 0)
  assert.equal(zero.tank_temp_f, null)
  assert.equal((await read(first)).answer.source, 'native')
  assert.equal(pod.requests.length, initialRequests)
  time += 16 * minute
  // The production poller is represented by explicit fixture refreshes here.
  pod.observe({ TS: time })
  await native.refresh()
  await logger.refresh()
  const stale = (await read(second)).answer
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAt, zero.observedAt)
  assert.equal(stale.ageSeconds, 960)
  assert.equal((await read(first)).answer.status, 'fresh')
  write({ time, charge: 81, gallons: 160 })
  await logger.refresh()
  assert.equal((await read(second)).answer.status, 'fresh')
  assert.equal((await read(second)).answer.percent, 81)
  pod.drop(true)
  await native.refresh()
  const unavailable = (await read(first)).answer
  assert.equal(unavailable.status, 'unavailable')
  assert.equal(unavailable.source, 'native')
  assert.equal(unavailable.availability, 'unavailable')
  assert.equal(unavailable.percent, undefined)
  assert.equal((await read(second)).answer.percent, 81)
  assert.ok(pod.requests.every(request => request.method === 'GET'))
})

test('synthetic registry rejects unmarked homes and duplicate household, bridge or state bindings', () => {
  const a = { read() {} }
  const b = { read() {} }
  const valid = binding(first, a)
  for (const invalid of [{ ...binding(second, b), synthetic: false }, binding(first, b),
    binding(second, b, valid.bridgeId), binding(second, a), binding(second, null), binding('unmarked', b)]) {
    assert.throws(() => syntheticHouseholdAccess([valid, invalid]), /invalid_synthetic_household_binding/)
  }
})


test('synthetic reader failures are isolated and never disclose the exception or fall back', async (t) => {
  const { states, now } = await setup(t)
  const { client, owners } = syntheticHouseholdAccess([
    binding(first, { read() { throw Error('synthetic-private-reader-detail') } }),
    binding(second, states[1]),
  ], { now })
  const a = owners.get(first).grant('tank.read')
  const b = owners.get(second).grant('tank.read')
  await assert.rejects(client.call(first, a.token, 'tank_state'), { message: 'household_read_failed' })
  assert.equal((await client.call(second, b.token, 'tank_state')).answer.percent, 81)
})
