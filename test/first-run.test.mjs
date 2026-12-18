import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { setupView } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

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
  logger.write({ time: now - 901000 })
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
