import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { writeFileSync } from 'node:fs'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { HarvestPodPlatform } from '../packages/homebridge/index.mjs'
import { fake, fixtureTime } from './support.mjs'

test('structured startup, denied read, poll, drift, stale and recovery logs exclude synthetic secrets', async (t) => {
  const lines = []
  const log = Object.fromEntries(['debug', 'info', 'warn', 'error'].map((level) => [level, (line) => lines.push(line)]))
  const api = new EventEmitter()
  const platform = new HarvestPodPlatform(log, {}, api)
  api.emit('didFinishLaunching')
  let clock = fixtureTime
  const { host, pod } = await fake(t, { now: () => clock })
  const privateBody = randomBytes(22).toString('hex')
  const dependencies = { onEvent: platform.logEvent }
  const failed = podState(transportFor({ host }, {
    ...dependencies, request: async () => new Response(privateBody, { status: 403 }),
  }), { ...dependencies, now: () => clock })
  for (let attempt = 0; attempt < 4; attempt++) await failed.refresh()
  const active = podState(transportFor({ host }, dependencies), { ...dependencies, now: () => clock })
  for (let attempt = 0; attempt < 4; attempt++) await active.refresh()
  clock += FRESHNESS_MS + 1
  await active.refresh()
  pod.observe({ TS: clock })
  pod.firmware('9.9.9')
  await active.refresh()

  pod.firmware('unavailable')
  pod.observe({ TS: clock - 60_000 })
  await active.refresh()
  pod.firmware('9.9.9')
  pod.observe({ TS: clock - 30_000 })
  await active.refresh()

  const secured = await fake(t, { auth: true, now: () => clock })
  const authState = podState(transportFor({
    host: secured.host, podUsername: 'FixturePod', podAppPassword: 'test-app-password-fixture',
  }, dependencies), { ...dependencies, now: () => clock })
  await authState.refresh()
  secured.pod.expire()
  secured.pod.refuseLogin(true)
  await authState.refresh()
  secured.pod.refuseLogin(false)
  await authState.refresh()

  const events = lines.map((line) => JSON.parse(line))
  for (const event of ['startup', 'poll_success', 'poll_failure', 'stale_fault', 'recovery', 'api_drift', 'metadata_failure', 'source_clock_reset']) {
    assert.ok(events.some((entry) => entry.event === event))
  }
  assert.equal(events.find(({ event }) => event === 'poll_failure').message, '/api/installer-data returned HTTP 403.')
  assert.equal(events.filter(entry => entry.level === 'warn' && entry.event === 'poll_failure' && entry.message.includes('HTTP 403')).length, 1)
  assert.match(events.find(({ event }) => event === 'poll_failure').action, /Pod refused the read/)
  assert.equal(events.find(({ event }) => event === 'startup').level, 'debug')
  assert.equal(events.find(({ event }) => event === 'poll_success').level, 'debug')
  assert.equal(events.find(({ event }) => event === 'recovery').level, 'debug')
  assert.equal(events.find(({ event }) => event === 'stale_fault').level, 'warn')
  assert.ok(events.every(entry => entry.message && entry.level !== 'info'))
  assert.equal(events.filter(entry => entry.event === 'api_drift' && entry.scope === 'poll').every(entry => entry.level === 'debug'), true)
  assert.ok(events.every(entry => !('observedAt' in entry) && !('previousObservedAt' in entry)))
  const sample = `${lines.join('\n')}\n`
  assert.ok(!sample.includes(privateBody))
  assert.ok(events.some(entry => entry.event === 'pod_login'))
  assert.ok(events.some(entry => entry.code === 'pod_login_refused' && entry.action.includes('app password')))
  assert.doesNotMatch(sample, /test-app-password-fixture|fixture-session-/)
  assert.doesNotMatch(sample, /Bearer\s|authorization|set-cookie/i)
  if (process.env.HARVEST_LOG_SAMPLE) writeFileSync(process.env.HARVEST_LOG_SAMPLE, sample, { mode: 0o600 })
})

test('normal Homebridge output stays quiet and a recovered fault can warn again', t => {
  t.mock.timers.enable({ apis: ['Date'], now: fixtureTime })
  const lines = []
  const api = new EventEmitter()
  const platform = new HarvestPodPlatform({
    info: line => lines.push(line), warn: line => lines.push(line), error: line => lines.push(line),
  }, {}, api)
  const log = platform.logEvent
  const fields = { source: 'native', code: 'network_error', message: 'Pod request timed out.' }
  log('info', 'startup', { source: 'native' })
  for (let attempt = 0; attempt < 20; attempt++) log('info', 'poll_success', { source: 'native', status: 'fresh', sample: true })
  assert.deepEqual(lines, [])
  for (let attempt = 0; attempt < 20; attempt++) log('warn', 'poll_failure', fields)
  assert.equal(lines.length, 1)
  log('info', 'poll_success', { source: 'native', status: 'fresh', sample: true })
  log('warn', 'poll_failure', fields)
  log('warn', 'stale_fault', { source: 'native', status: 'stale' })
  log('info', 'recovery', { source: 'native' })
  log('info', 'poll_success', { source: 'native', status: 'fresh', sample: true })
  log('warn', 'stale_fault', { source: 'native', status: 'stale' })
  log('error', 'poll_callback_failed', { ...fields, phase: 'poll' })
  const entries = lines.map(JSON.parse)
  assert.deepEqual(entries.map(entry => [entry.level, entry.event]), [
    ['warn', 'poll_failure'], ['warn', 'poll_failure'], ['warn', 'stale_fault'],
    ['warn', 'stale_fault'], ['error', 'poll_callback_failed'],
  ])
  assert.match(entries[0].action, /Homebridge can reach the Pod/)
  log('error', 'poll_callback_failed', { ...fields, phase: 'poll' })
  assert.equal(lines.length, 5)
  t.mock.timers.tick(3600_000)
  log('error', 'poll_callback_failed', { ...fields, phase: 'poll' })
  assert.equal(lines.length, 6)
  const metadata = { endpoint: 'profile', code: 'api_drift', message: 'Pod details unavailable.' }
  log('warn', 'metadata_failure', metadata)
  log('warn', 'metadata_failure', metadata)
  log('info', 'metadata_recovery', { endpoint: 'profile' })
  log('warn', 'metadata_failure', metadata)
  assert.equal(lines.length, 8)
  log('info', 'poll_success', { source: 'logger-db', status: 'unavailable', sample: false })
  log('info', 'poll_success', { source: 'logger-db', status: 'unavailable', sample: false })
  assert.equal(lines.length, 9)
  assert.equal(JSON.parse(lines.at(-1)).event, 'reading_unavailable')
  log('info', 'poll_success', { source: 'logger-db', status: 'fresh', sample: true })
  log('info', 'poll_success', { source: 'logger-db', status: 'unavailable', sample: false })
  assert.equal(lines.length, 10)
})
