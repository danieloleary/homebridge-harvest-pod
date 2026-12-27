import { request } from 'node:http'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, linkSync, readFileSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { localEndpoint, localHttpServer } from '../packages/homebridge/http.mjs'
import { fixtureTime, iso, loggerFixture, repo, scratch } from './support.mjs'

const bearer = (key) => ({ Authorization: 'Bearer ' + key })
const randomKey = () => randomBytes(24).toString('hex')

async function listener(t, state, options) {
  const owner = randomKey()
  const events = []
  const server = localHttpServer(state, { listenerPort: 0, agentToken: owner },
    (level, event) => events.push({ level, event }), options)
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const get = (path, key, init = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    ...init, headers: { ...bearer(key), ...init.headers },
  })
  return { owner, get, events }
}

async function settings(t, directory) {
  const ui = fork(join(repo, 'packages/homebridge/homebridge-ui/server.js'), {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    env: { ...process.env, HOMEBRIDGE_STORAGE_PATH: directory },
  })
  assert.equal((await once(ui, 'message'))[0].action, 'ready')
  t.after(async () => {
    const closed = once(ui, 'close')
    ui.kill()
    await closed
  })
  let id = 0
  return async (path, body) => {
    const requestId = ++id
    const reply = once(ui, 'message')
    ui.send({ action: 'request', requestId, path, body })
    const [{ payload }] = await reply
    assert.equal(payload.requestId, requestId)
    return payload
  }
}

test('settings issue a tank-only key and revoke it in a running listener', async (t) => {
  const storagePath = scratch(t)
  const { path } = loggerFixture(t, { rows: [{ charge: 0, gallons: 0, power: 0, draw: 0, mixed: null }] })
  let time = fixtureTime
  const state = podState(transportFor({ dbPath: path }), { now: () => time })
  const { owner, get } = await listener(t, state, { storagePath })
  const request = await settings(t, storagePath)
  assert.deepEqual((await request('/household-keys')).data, [])
  for (const label of [null, ' ', 'x'.repeat(49), 'line\nbreak']) {
    assert.equal((await request('/new-household-key', { label })).data.error.status, 400)
  }
  assert.equal((await request('/revoke-household-key', { id: 'bogus' })).data.error.status, 400)
  const { key, ...metadata } = (await request('/new-household-key', { label: ' Shortcut ' })).data
  assert.equal(localEndpoint({ agentToken: key }), null)
  assert.equal(metadata.label, 'Shortcut')
  assert.equal(new Date(metadata.createdAt).toISOString(), metadata.createdAt)
  assert.deepEqual((await request('/household-keys')).data, [metadata])
  const directory = join(storagePath, 'harvest-pod')
  assert.equal(statSync(directory).mode & 0o777, 0o700)
  assert.ok(!readFileSync(join(directory, 'access.sqlite')).includes(key))

  const tank = async (accessKey, status) => {
    const response = await get('/tank.json', accessKey)
    assert.equal(response.status, status)
    return response.json()
  }
  const missing = await tank(key, 200)
  assert.equal(missing.status, 'unavailable')
  assert.equal(missing.tank_charge_pct, null)
  assert.equal(missing.observed_at, null)
  assert.match(missing.sentence, /can.t see/i)
  await state.refresh()
  const fresh = await tank(key, 200)
  assert.equal(fresh.status, 'fresh')
  assert.equal(fresh.tank_charge_pct, 0)
  assert.equal(fresh.tank_gal, 0)
  assert.equal(fresh.hot_water_gpm, 0)
  assert.equal(fresh.hot_water_temp_f, null)
  assert.deepEqual(await tank(owner, 200), fresh)
  time += FRESHNESS_MS + 1
  const stale = await tank(key, 200)
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observed_at, iso(fixtureTime))
  assert.match(stale.sentence, /last|stale/i)

  for (const path of ['/state.json', '/state', '/sentence', '/audit.json', '/tank.json?extra=1', '/new-household-key']) {
    assert.equal((await get(path, key)).status, 401)
  }
  assert.equal((await get('/tank.json', key, { method: 'POST' })).status, 401)
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
  const rpc = { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body }
  assert.equal((await get('/mcp', key, rpc)).status, 401)
  assert.equal((await (await get('/mcp', owner, rpc)).json()).result.tools.length, 23)

  assert.deepEqual((await request('/revoke-household-key', { id: metadata.id })).data, [])
  assert.deepEqual((await request('/revoke-household-key', { id: metadata.id })).data, [])
  await tank(key, 401)
  await tank(owner, 200)
})

test('an unavailable key store leaves owner access intact', async (t) => {
  const storagePath = scratch(t)
  writeFileSync(join(storagePath, 'harvest-pod'), '')
  const { owner, get, events } = await listener(t, podState({ source: 'native' }), { storagePath })
  const request = await settings(t, storagePath)
  assert.equal((await request('/household-keys')).data.error.status, 503)
  assert.ok(events.some(({ event }) => event === 'household_keys_unavailable'))
  assert.equal((await get('/tank.json', owner)).status, 200)
  assert.equal((await get('/tank.json', randomKey())).status, 401)
})

test('authorization limits keep working keys independent and the private audit stays bounded', async (t) => {
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  t.after(() => keys.close())
  const issued = Array.from({ length: 32 }, (_, i) => keys.generate(`Shortcut ${i}`))
  assert.throws(() => keys.generate('One more'), RangeError)
  const [first, second] = issued
  let time = 0
  const { owner, get } = await listener(t, podState({ source: 'native' }), { storagePath, clock: () => time })
  const status = async (path, key, expected, init) => {
    const response = await get(path, key, init)
    assert.equal(response.status, expected)
    await response.arrayBuffer()
    return response
  }
  const rpc = (name) => ({
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name } }),
  })
  const privateValue = randomKey()
  await status('/mcp', owner, 200, rpc('tank_state'))
  await status('/mcp', owner, 200, rpc(privateValue))
  for (let i = 0; i < 12; i++) await status('/tank.json', first.key, 200)
  const limited = await status('/tank.json', first.key, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
  await status('/tank.json', second.key, 200)
  for (let i = 0; i < 30; i++) await status('/tank.json', privateValue, 401)
  await status('/tank.json', privateValue, 429)
  const audit = await (await get('/audit.json', owner)).json()
  assert.deepEqual(audit.entries.slice(0, 2).map(({ tool }) => tool), ['tank_state', null])
  assert.ok(audit.entries.some(({ scope, httpStatus, level }) => scope === 'denied' && httpStatus === 401 && level === 'warn'))
  assert.ok(audit.entries.some(({ keyId, httpStatus }) => keyId === second.id && httpStatus === 200))
  for (const value of [privateValue, owner, first.key, second.key, first.label]) {
    assert.ok(!JSON.stringify(audit).includes(value))
  }
  for (const { at } of audit.entries) assert.equal(new Date(at).toISOString(), at)

  time += 60_000
  for (const { key } of issued.slice(0, 10)) {
    for (let i = 0; i < 12; i++) await status('/tank.json', key, 200)
  }
  await status('/tank.json', issued[10].key, 429)
  for (let i = 0; i < 119; i++) await status('/state.json', owner, 200)
  const bounded = await (await get('/audit.json', owner)).json()
  assert.equal(bounded.entries.length, 128)
  assert.ok(bounded.entries.slice(0, 9).every(({ operation }) => operation === 'tank'))
  assert.ok(bounded.entries.slice(9).every(({ operation }) => operation === 'dashboard'))
  await status('/mcp', owner, 429, rpc('tank_state'))
  time += 60_000
  await status('/mcp', owner, 200, rpc('tank_state'))
  await status('/tank.json', first.key, 200)
})

test('a malformed key store denies household access and a repaired store can issue and revoke keys', async t => {
  const storagePath = scratch(t)
  const path = join(storagePath, 'harvest-pod', 'access.sqlite')
  const store = openHouseholdKeys(storagePath)
  const { key } = store.generate('Fixture')
  store.close()
  writeFileSync(path, 'not a database')
  const { owner, get, events } = await listener(t, podState({ source: 'native' }), { storagePath })
  assert.deepEqual(events.filter(({ event }) => event === 'household_keys_unavailable'),
    [{ level: 'warn', event: 'household_keys_unavailable' }])
  assert.equal((await get('/tank.json', key)).status, 401)
  assert.equal((await get('/tank.json', owner)).status, 200)
  unlinkSync(path)
  const repaired = openHouseholdKeys(storagePath)
  t.after(() => repaired.close())
  for (const label of [null, ' ', 'x'.repeat(49), 'line\nbreak']) {
    assert.throws(() => repaired.generate(label), RangeError)
  }
  assert.deepEqual(repaired.list(), [])
  const { key: replacement, ...metadata } = repaired.generate('x'.repeat(48))
  assert.deepEqual(repaired.list().map(row => ({ ...row })), [metadata])
  assert.equal(repaired.identify(bearer(key).Authorization), null)
  assert.equal(repaired.identify(bearer(replacement).Authorization), metadata.id)
  assert.throws(() => repaired.revoke(null), RangeError)
  assert.deepEqual(repaired.revoke(metadata.id), [])
  assert.equal(repaired.identify(bearer(replacement).Authorization), null)
})

test('household store tightens older files and rejects linked storage', (t) => {
  const root = scratch(t)
  const file = join(root, 'harvest-pod', 'access.sqlite')
  const store = openHouseholdKeys(root)
  const { key, id } = store.generate('Fixture')
  store.close()
  assert.equal(statSync(file).mode & 0o777, 0o600)
  chmodSync(file, 0o644)
  const reopened = openHouseholdKeys(root)
  assert.equal(reopened.identify(bearer(key).Authorization), id)
  reopened.close()
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const other = scratch(t)
  symlinkSync(join(root, 'harvest-pod'), join(other, 'harvest-pod'))
  assert.throws(() => openHouseholdKeys(other))
  linkSync(file, join(root, 'alias'))
  assert.throws(() => openHouseholdKeys(root))
})

test('listener rejects ambiguous headers and records audit reads without reflecting credentials', async t => {
  const { owner, get } = await listener(t, podState({ source: 'native' }))
  const first = await get('/audit.json', owner)
  assert.deepEqual((await first.json()).entries, [])
  const duplicate = await new Promise((resolve, reject) => {
    request(first.url, { headers: { Authorization: ['Bearer ' + owner, 'Bearer ' + randomKey()] } }, res => {
      res.resume()
      resolve(res.statusCode)
    }).on('error', reject).end()
  })
  assert.equal(duplicate, 400)
  assert.equal((await get('/audit.json', owner, { headers: { Origin: '' } })).status, 403)
  assert.equal((await get('/audit.json', randomKey())).status, 401)
  const { entries } = await (await get('/audit.json', owner)).json()
  assert.deepEqual(entries.map(e => [e.operation, e.scope, e.httpStatus]),
    [['audit', 'owner', 200], ['audit', 'denied', 401]])
  assert.ok(!JSON.stringify(entries).includes(owner))
})
