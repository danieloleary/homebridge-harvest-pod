// Run separately under a socket tracer. Keep test traffic on numeric loopback
// and exercise the actual settings child without pairing or advertising HAP.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { HomebridgeAPI } from '../node_modules/homebridge/dist/api.js'
import { fake, repo, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

// Point at a disposable npm prefix to exercise the published package and its
// consumer dependency graph. The default still checks the working tree.
const prefix = process.env.HARVEST_AUDIT_PREFIX
const entry = prefix
  ? pathToFileURL(createRequire(resolve(prefix, 'package.json')).resolve('homebridge-harvest-pod'))
  : new URL('../packages/homebridge/index.mjs', import.meta.url)
const { HarvestPodPlatform } = await import(entry)
const { nativeTransport } = await import(new URL('../core/native.mjs', entry))
const uiEntry = fileURLToPath(new URL('homebridge-ui/server.js', entry))

test('unconfigured startup stays idle and a denied Native read stops at the first GET', { timeout: testTimeout(10000) }, async (t) => {
  const storage = scratch(t)
  const api = new HomebridgeAPI()
  // Homebridge shares its storage class across API instances in this process.
  t.mock.method(api.user, 'storagePath', () => storage)
  const idle = new HarvestPodPlatform({ info() {}, warn() {} }, { listenerEnabled: true }, api)
  api.emit('didFinishLaunching')
  assert.equal(idle.transport, undefined)
  assert.equal(idle.server, undefined)
  assert.equal(idle.stopPolling, undefined)
  assert.deepEqual(readdirSync(storage), [])

  const requests = []
  const deniedPod = createHttpServer((request, response) => {
    requests.push({ method: request.method, url: request.url, credentialFree: !request.headers.authorization && !request.headers.cookie })
    response.writeHead(403).end()
  }).listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => deniedPod.close(resolve)))
  await once(deniedPod, 'listening')
  const denied = Promise.withResolvers()
  const platform = new HarvestPodPlatform({
    info() {},
    warn(line) {
      if (JSON.parse(line).event === 'poll_failure') denied.resolve()
    },
  }, { host: `127.0.0.1:${deniedPod.address().port}` }, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  platform.start()
  await denied.promise
  assert.deepEqual(requests, [{ method: 'GET', url: '/api/installer-data', credentialFree: true }])
})

test('trace polling, settings, REST and MCP', { timeout: testTimeout(25000) }, async (t) => {
  const storage = scratch(t)
  const { host, pod } = await fake(t)
  const routes = new Map()
  const sensitiveHeaders = []
  pod.server.on('request', ({ url, headers }) => {
    routes.set(url, (routes.get(url) ?? 0) + 1)
    if (headers.authorization || headers.cookie) sensitiveHeaders.push(url)
  })

  // Platform configuration requires a nonzero port. Fail if the bind races.
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const listenerPort = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  const config = { host, listenerEnabled: true, listenerPort, agentToken: randomBytes(24).toString('hex'),
    pollIntervalSeconds: 5 }
  const api = new HomebridgeAPI()
  api.user.setStoragePath(storage)
  let polls = 0
  const completed = [Promise.withResolvers(), Promise.withResolvers()]
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const platform = new HarvestPodPlatform({
    debug(line) {
      if (JSON.parse(line).event === 'poll_success') completed[polls++]?.resolve()
    },
    warn(line) { completed[polls]?.reject(new Error(JSON.parse(line).event)) },
  }, config, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  api.emit('didFinishLaunching')
  await once(platform.server, 'listening')
  console.log('Pod', host, 'listener', listenerPort)
  await completed[0].promise
  await nextTurn()
  // A saved five-second interval still respects the Native Pod floor.
  t.mock.timers.tick(299_999)
  assert.equal(polls, 1)
  t.mock.timers.tick(1)
  await completed[1].promise
  platform.stopPolling()
  t.mock.timers.reset()

  const ui = fork(uiEntry, {
    env: { ...process.env, HOMEBRIDGE_STORAGE_PATH: storage, HOMEBRIDGE_CONFIG_PATH: join(storage, 'config.json') },
  })
  t.after(() => ui.kill())
  assert.equal((await once(ui, 'message'))[0].action, 'ready')
  for (const [requestId, path] of ['/preview', '/dashboard'].entries()) {
    ui.send({ action: 'request', requestId, path, body: config })
    const [{ payload }] = await once(ui, 'message')
    assert.equal(payload.requestId, requestId)
    assert.ok(payload.data.answers.tank_state)
  }
  // Exercise the settings process's SQLite writes without printing the key.
  ui.send({ action: 'request', requestId: 2, path: '/new-household-key', body: { label: 'Fixture' } })
  const [{ payload: created }] = await once(ui, 'message')
  assert.equal(created.requestId, 2)
  assert.equal(typeof created.data?.key, 'string')
  const glance = await fetch('http://127.0.0.1:' + listenerPort + '/pwa/glance.json', {
    headers: { Authorization: 'Bearer ' + created.data.key },
  })
  assert.equal(glance.status, 200)
  assert.ok(Object.hasOwn(await glance.json(), 'percent'))
  ui.send({ action: 'request', requestId: 3, path: '/revoke-household-key', body: { id: created.data.id } })
  const [{ payload: revoked }] = await once(ui, 'message')
  assert.equal(revoked.requestId, 3)
  assert.deepEqual(revoked.data, [])

  const base = 'http://127.0.0.1:' + listenerPort
  const headers = { Authorization: 'Bearer ' + config.agentToken }
  for (const path of ['/presentation', '/state.json', '/tank.json', '/sentence']) {
    const response = await fetch(base + path, { headers, redirect: 'error' })
    assert.equal(response.status, 200)
    await response.json()
  }
  const client = new Client({ name: 'fixture', version: '1' })
  t.after(() => client.close())
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } }))
  const catalog = readFileSync(join(repo, 'docs/HARVEST-POD-MCP-CATALOG.md'), 'utf8')
  const expectedNames = [...catalog.matchAll(/^\| ".*" \| (\w+) \|$/gm)].slice(0, 21).map(([, name]) => name)
  assert.equal(expectedNames.length, 21)
  assert.deepEqual((await client.listTools()).tools.map(({ name }) => name), expectedNames)
  for (const name of ['tank_state', 'schedule_read']) {
    const result = await client.callTool({ name, arguments: {} })
    assert.ok(result.structuredContent && !result.isError)
  }
  // Only the scheduler timer advanced. The real shared cooldown still
  // covers the second poll, settings process and schedule question.
  assert.deepEqual(Object.fromEntries(routes), {
    '/api/installer-data': 1, '/api/properties': 1, '/get-system-profile': 1, '/get-software-status': 1,
  })
  // Test the optional route directly after checking the shared cooldown.
  const settings = await nativeTransport({ host }).settings()
  assert.equal(settings.ratePlan, 'Example TOU')
  assert.equal(routes.get('/charging-evaluator?api_path=/api/v1/settings/tou-rate'), 1)
  assert.deepEqual(pod.requests.map(({ method }) => method), Array(5).fill('GET'))
  assert.deepEqual(sensitiveHeaders, [])
  t.diagnostic('Observed five credential-free GETs on the configured fixture Pod.')
})
