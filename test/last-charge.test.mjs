import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { mapNative, PodError } from '../packages/core/model.mjs'
import { sharedNative } from '../packages/core/pod-spacing.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { iso, loggerFixture, scratch } from './support.mjs'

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
  assert.ok(!schedule.caveats.some(c => c.field === 'last_charge_start'))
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
  assert.equal(schedule.caveats.find(c => c.field === 'last_charge_start')?.reason, 'no_observed_recharge')
})

test('a poll in flight cannot put a later recharge in the previous observation', async t => {
  const start = Date.UTC(2026, 0, 5, 19, 45)
  const { path, write } = loggerFixture(t, { rows: [{ time: start - 5 * minute, power: 0 }] })
  const transport = transportFor({ dbPath: path, transport: 'logger-db' },
    { retainSnapshot: true, storagePath: scratch(t) })
  t.after(() => transport.close())
  let time = start - 5 * minute
  const now = () => time
  const state = podState(transport, { now })
  const ask = askTools(state, { now })
  await state.refresh()
  for (const offset of [0, 5, 10]) {
    write({ time: start + offset * minute, power: 1500, gallons: 50 + offset })
  }
  time = start + 10 * minute
  const reached = Promise.withResolvers()
  const release = Promise.withResolvers()
  const draw = transport.draw
  transport.draw = async (...args) => {
    reached.resolve()
    await release.promise
    return draw(...args)
  }
  const poll = state.refresh()
  await reached.promise
  try {
    const during = await ask('schedule_read')
    assert.equal(during.observedAt, iso(start - 5 * minute))
    assert.equal(during.last_charge_start, null)
    assert.doesNotMatch(during.sentence, /saw the tank .*recharging/)
    const overnight = await ask('will_it_last', { horizon: 'tomorrow_morning' })
    assert.equal(overnight.schedule_read.last_charge_start, null)
  } finally {
    release.resolve()
    await poll
  }
  const after = await ask('schedule_read')
  assert.equal(after.observedAt, iso(time))
  assert.equal(after.last_charge_start, iso(start))
})

test('native software and metadata stay with the published sample until the next poll completes', async t => {
  let time = familyTime
  const now = () => time
  const entered = Promise.withResolvers()
  const release = Promise.withResolvers()
  const request = async url => {
    if (url.pathname === '/api/installer-data') {
      if (time !== familyTime) {
        entered.resolve()
        await release.promise
      }
      return Response.json({ data: { snapshot: { TS: time, DF1: 0 } } })
    }
    return Response.json({ data: { reboot_pending: time !== familyTime }, version: '2.5.24' })
  }
  const transport = transportFor({ host: 'pod.local' }, { now, request })
  const state = podState(transport, { now })
  const first = await state.refresh()
  assert.equal(first.software.rebootPending, false)
  time += 5 * minute
  const poll = state.refresh()
  await entered.promise
  try {
    const during = state.read()
    assert.equal(during.meta.observedAt, first.meta.observedAt)
    assert.deepEqual(during.software, first.software)
    assert.deepEqual(during.metadata, first.metadata)
  } finally {
    release.resolve()
    await poll
  }
  assert.equal(state.read().software.rebootPending, true)
})

test('first sighting without a transition leaves the start unknown in both schedule answers', async t => {
  const first = Date.UTC(2026, 0, 4, 21, 50)
  const { path } = loggerFixture(t, { rows: [
    { time: first, power: 1500, gallons: 50 },
    { time: first + 5 * minute, power: 1500, gallons: 55 },
    { time: first + 10 * minute, power: 1500, gallons: 60 },
    { time: familyTime, power: 0 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const schedule = await ask('schedule_read')
  const overnight = await ask('will_it_last', { horizon: 'tomorrow_morning' })
  for (const [answer, evidence, field] of [
    [schedule, schedule, 'last_charge_start'],
    [overnight, overnight.schedule_read, 'schedule_read.last_charge_start'],
  ]) {
    assert.match(answer.sentence, /first saw the tank recharging at 1:50 PM Pacific.*actual start is unknown/)
    assert.equal(evidence.last_charge_start, null)
    assert.equal(answer.caveats.find(c => c.field === field)?.reason, 'recharge_start_unknown')
    assert.ok(!answer.caveats.some(c => c.reason === 'no_observed_recharge'))
  }
})

test('a question during publication uses the rate plan from the published native cycle', async t => {
  let time = familyTime
  const now = () => time
  const native = {
    latest: async () => mapNative({ snapshot: { TS: time, DF1: 0 } }),
    metadata: () => null,
    software: () => null,
    settings: async () => ({ ratePlan: time === familyTime + 5 * minute ? 'Plan A' : 'Plan B' }),
  }
  const transport = sharedNative(native, 'http://pod.local', scratch(t), now)
  const state = podState(transport, { now })
  const ask = askTools(state, { now })
  await state.refresh()
  // Register demand for the next cycle without starting a request.
  assert.equal((await transport.settings()).ratePlan, null)
  time += 5 * minute
  await state.refresh()
  assert.equal((await transport.settings()).ratePlan, 'Plan A')

  const entered = Promise.withResolvers()
  const release = Promise.withResolvers()
  transport.record = async () => {
    entered.resolve()
    await release.promise
  }
  time += 5 * minute
  const poll = state.refresh()
  await entered.promise
  try {
    const during = await ask('schedule_read')
    assert.equal(during.observedAt, iso(time - 5 * minute))
    assert.equal(during.ratePlan, 'Plan A')
  } finally {
    release.resolve()
    await poll
  }
  const after = await ask('schedule_read')
  assert.equal(after.observedAt, iso(time))
  assert.equal(after.ratePlan, 'Plan B')

  // A failed optional read on the following cycle must withdraw the old plan.
  native.settings = async () => { throw new Error('fixture settings failure') }
  time += 5 * minute
  await state.refresh()
  const failed = await ask('schedule_read')
  assert.equal(failed.observedAt, iso(time))
  assert.equal(failed.ratePlan, null)
  assert.doesNotMatch(failed.sentence, /Plan B/)

  // An explicit login refusal withdraws the whole cycle, including its metadata.
  native.settings = async () => { throw new PodError('pod_login_refused', 'Login refused.') }
  time += 5 * minute
  const refused = await state.refresh()
  assert.equal(refused.meta.status, 'unavailable')
  assert.equal(refused.failure.code, 'pod_login_refused')
  assert.equal(refused.observation, null)
  assert.equal((await ask('schedule_read')).ratePlan, null)
})
