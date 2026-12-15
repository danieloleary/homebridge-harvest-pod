import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { writeFileSync } from 'node:fs'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { syntheticLabel } from '../packages/fake-pod/server.mjs'
import { HarvestPodPlatform } from '../packages/homebridge/index.mjs'
import { fake, fixtureTime } from './support.mjs'

test('structured startup, auth, poll, drift, stale and recovery logs exclude synthetic secrets', async (t) => {
  const lines = []
  const log = Object.fromEntries(['info', 'warn', 'error'].map((level) => [level, (line) => lines.push(line)]))
  const api = new EventEmitter()
  const platform = new HarvestPodPlatform(log, {}, api)
  api.emit('didFinishLaunching')
  let clock = fixtureTime
  const { host, pod } = await fake(t, { authenticated: true, now: () => clock })
  const wrong = randomBytes(22).toString('hex')
  const dependencies = { onEvent: platform.logEvent }
  const failed = podState(transportFor({ host, labelPassword: wrong }, dependencies), { ...dependencies, now: () => clock })
  await failed.refresh()
  const active = podState(transportFor({ host, labelPassword: syntheticLabel }, dependencies), { ...dependencies, now: () => clock })
  await active.refresh()
  const session = pod.sessionSecret
  clock += FRESHNESS_MS + 1
  await active.refresh()
  pod.observe({ TS: clock })
  pod.firmware('9.9.9')
  await active.refresh()

  const events = lines.map((line) => JSON.parse(line))
  for (const event of ['startup', 'auth_failure', 'auth_success', 'poll_success', 'poll_failure', 'stale_fault', 'recovery', 'api_drift']) {
    assert.ok(events.some((entry) => entry.event === event))
  }
  assert.equal(events.find(({ event }) => event === 'auth_failure').message, 'Label login returned HTTP 403.')
  const sample = `${lines.join('\n')}\n`
  assert.ok([wrong, syntheticLabel, session].every((secret) => secret && !sample.includes(secret)))
  assert.doesNotMatch(sample, /fixture_session|Bearer\s|authorization|set-cookie/i)
  if (process.env.HARVEST_LOG_SAMPLE) writeFileSync(process.env.HARVEST_LOG_SAMPLE, sample, { mode: 0o600 })
})
