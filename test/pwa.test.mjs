import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { designTokens } from '../packages/core/presentation.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { fixtureTime, iso, loggerFixture, repo, scratch } from './support.mjs'

test('brain serves public install assets and a narrow revocable household projection', async t => {
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  t.after(() => keys.close())
  const { id, key } = keys.generate('Synthetic glance')
  const owner = randomBytes(24).toString('hex')
  const { path } = loggerFixture(t, { rows: [{ charge: 0, gallons: 0, power: 0 }] })
  let now = fixtureTime
  const state = podState(transportFor({ dbPath: path }), { now: () => now })
  const server = localHttpServer(state, { listenerPort: 0, agentToken: owner }, undefined, { storagePath })
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port
  const request = (path, token, init = {}) => fetch(base + path, {
    ...init, headers: { ...(token && { Authorization: 'Bearer ' + token }), ...init.headers },
  })
  for (const path of ['/pwa/', '/pwa/battery.css', '/pwa/battery.js', '/pwa/glance.css', '/pwa/glance.js', '/pwa/sw.js', '/pwa/tokens.css',
    '/pwa/manifest.webmanifest', '/pwa/harv.png', '/pwa/icon-192.png', '/pwa/icon-512.png']) {
    const response = await request(path)
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.ok((await response.arrayBuffer()).byteLength > 0)
  }
  const manifest = await (await request('/pwa/manifest.webmanifest')).json()
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.scope, '/pwa/')
  assert.equal(manifest.start_url, '/pwa/')
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512'])
  const artwork = Buffer.from(await (await request('/pwa/harv.png')).arrayBuffer())
  assert.deepEqual(artwork, readFileSync(repo + '/docs/images/harv/harv-model-sheet.png'))
  const css = await (await request('/pwa/tokens.css')).text()
  assert.ok(css.includes(designTokens.color.waterGradient.middle))
  for (const color of Object.values(designTokens.color.charge)) assert.ok(css.includes(color))
  assert.ok(css.includes('saturate(0.2) opacity(0.55)'))

  const route = '/pwa/glance.json'
  for (const token of [undefined, owner, 'invalid']) {
    assert.equal((await request(route, token)).status, 401)
  }
  for (const denied of ['/state.json', '/mcp', '/audit.json', '/sentence', route + '?extra=1']) {
    assert.equal((await request(denied, key)).status, 401)
  }
  assert.equal((await request(route, key, { method: 'POST' })).status, 401)
  assert.equal((await request(route, key, { headers: { Origin: 'https://example.invalid' } })).status, 403)
  const read = async () => {
    const response = await request(route, key)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response.json()
  }
  const unavailable = await read()
  assert.equal(unavailable.status, 'unavailable')
  assert.equal(unavailable.percent, null)
  assert.equal(unavailable.gallons, null)
  await state.refresh()
  const refresh = t.mock.method(state, 'refresh', () => assert.fail('Glance must never poll the Pod'))
  const fresh = await read()
  assert.deepEqual(fresh, {
    source: 'logger-db', status: 'fresh', observedAt: iso(fixtureTime), ageSeconds: 0,
    tankF: 138.2, mixedF: null, t1F: 138.2, t10F: 120.1, notice: null, capacityGallons: 218.9, percent: 0, gallons: 0, baths: 0, showers: 0, reserveSource: 'default',
    confidence: 'low', refillMinutes: null, charging: false,
  })
  now += 1_800_001
  const stale = await read()
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAt, fresh.observedAt)
  assert.equal(stale.percent, 0)
  assert.equal(stale.baths, null)
  assert.equal(stale.showers, null)
  assert.equal(stale.refillMinutes, null)
  now = fixtureTime + 3600_000
  const dead = await read()
  assert.equal(dead.status, 'dead')
  assert.equal(dead.percent, null)
  assert.equal(refresh.mock.callCount(), 0)

  // Both routes use the same 1.3 key limit.
  for (let i = 0; i < 8; i++) assert.equal((await request('/tank.json', key)).status, 200)
  const limited = await request(route, key)
  assert.equal(limited.status, 429)
  assert.ok(limited.headers.has('retry-after'))
  keys.revoke(id)
  assert.equal((await request(route, key)).status, 401)
  const audit = await (await request('/audit.json', owner)).json()
  assert.ok(audit.entries.some(entry => entry.operation === 'glance' && entry.scope === 'household' && entry.httpStatus === 200))
  assert.ok(audit.entries.some(entry => entry.operation === 'glance' && entry.scope === 'denied' && entry.httpStatus === 401))
  const serialized = JSON.stringify(audit)
  assert.ok(!serialized.includes(key) && !serialized.includes(owner))
})
