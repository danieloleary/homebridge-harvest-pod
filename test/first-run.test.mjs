import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { previewHandler, setupView } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { fake, fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

test('saved settings require a matching disk block and never probe the draft listener', async t => {
  const path = join(scratch(t), 'config.json')
  const save = platforms => writeFileSync(path, JSON.stringify({ platforms }))
  save([])
  assert.deepEqual(await setupView(path, {}), { saved: false })
  const draft = { host: 'pod.example', transport: 'native', listenerEnabled: false }
  save([{ platform: 'HarvestPod', host: draft.host }])
  assert.deepEqual(await setupView(path, draft), {
    saved: true, child: false, access: false, reading: null, source: 'native',
  })
  assert.equal((await setupView(path, { ...draft, podAppPassword: 'test-app-password-fixture' })).saved, false)
  assert.equal((await setupView(path, { ...draft, galPerBath: 25 })).saved, false)
  assert.equal((await setupView(path, { ...draft, name: 'Harvest Pod' })).saved, true)
  assert.equal((await setupView(path, { ...draft, name: 'Synthetic Harvest' })).saved, false)
  const config = { platform: 'HarvestPod', dbPath: '/example.db', listenerEnabled: true }
  save([config])
  const result = await setupView(path, draft, async saved => {
    assert.deepEqual(saved, config)
    return null
  })
  assert.equal(result.saved, false)
  assert.equal(result.source, 'logger-db')
  // An explicit selection overrides a leftover path from the previous source.
  save([{ ...config, transport: 'native', listenerEnabled: false, host: draft.host }])
  assert.deepEqual(await setupView(path, { ...draft, dbPath: config.dbPath }), {
    saved: true, child: false, access: false, reading: null, source: 'native',
  })
})

test('first fresh proof and recent answer coverage follow distinct observations through failure', async t => {
  let now = fixtureTime
  const logger = loggerFixture(t, { rows: [] })
  const transport = transportFor({ dbPath: logger.path })
  const state = podState(transport, { now: () => now })
  assert.equal((await state.refresh()).firstFreshAt, null)
  logger.write({ time: now - 1801000 })
  const stale = await state.refresh()
  assert.equal(stale.firstFreshAt, null)
  assert.equal(stale.recentQuality[0].available, 0)
  logger.write({ charge: 0, gallons: 0, draw: 0 })
  const fresh = await state.refresh()
  assert.equal(fresh.firstFreshAt, iso(now))
  assert.equal(fresh.answers.showers_available.baths_available, 0)
  assert.equal(fresh.recentQuality.at(-1).available, 4)
  logger.write({ charge: null, gallons: null, draw: null })
  const missing = await state.refresh()
  assert.equal(missing.recentQuality.length, 2)
  assert.equal(missing.recentQuality.at(-1).available, 0)
  for (let i = 0; i < 6; i++) {
    now += 300000
    logger.write({ time: now })
    await state.refresh()
  }
  transport.latest = async () => null
  const outage = await state.refresh()
  assert.equal(outage.recentQuality.length, 5)
  assert.equal(outage.meta.observedAt, iso(now))
  assert.equal(outage.firstFreshAt, iso(fixtureTime))
  assert.equal(outage.observation, null)
})

test('the app link describes a responding saved listener and excludes its owner key', async t => {
  const path = join(scratch(t), 'config.json')
  const saved = { platform: 'HarvestPod', host: 'pod.example', listenerEnabled: true,
    listenerPort: 8932, agentToken: randomBytes(24).toString('hex') }
  writeFileSync(path, JSON.stringify({ platforms: [saved] }))
  const draft = { ...saved, listenerPort: 8933 }
  const proof = await setupView(path, draft, async config => {
    assert.deepEqual(config, saved)
    return { meta: { status: 'fresh' } }
  })
  assert.equal(proof.saved, false)
  assert.equal(proof.appUrl, 'http://127.0.0.1:8932/')
  assert.ok(!JSON.stringify(proof).includes(saved.agentToken))
  assert.equal((await setupView(path, draft, async () => null)).appUrl, undefined)
})

test('settings reports only the presence of a Pod password override', async t => {
  const { host } = await fake(t)
  const previous = process.env.HARVEST_POD_APP_PASSWORD
  t.after(() => {
    if (previous === undefined) delete process.env.HARVEST_POD_APP_PASSWORD
    else process.env.HARVEST_POD_APP_PASSWORD = previous
  })
  const secret = randomBytes(24).toString('hex')
  process.env.HARVEST_POD_APP_PASSWORD = secret
  const reading = await previewHandler(Date.now, scratch(t))({ host })
  assert.equal(reading.passwordOverride, true)
  assert.ok(!JSON.stringify(reading).includes(secret))
  const { path } = loggerFixture(t)
  const logger = await previewHandler(() => fixtureTime)({ dbPath: path })
  assert.equal(logger.passwordOverride, false)
})
