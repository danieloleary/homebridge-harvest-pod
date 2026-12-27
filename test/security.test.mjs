import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import { existsSync, readdirSync, renameSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { localEndpoint, localHttpServer } from '../packages/homebridge/http.mjs'
import { HarvestPodPlatform, startPolling } from '../packages/homebridge/index.mjs'
import { dashboard, previewHandler } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { fake, fixtureTime, iso, loggerFixture, scratch, toolArguments } from './support.mjs'

const key = randomBytes(24).toString('hex')
const range = { from: iso(fixtureTime), to: iso(fixtureTime + 1000) }

test('legacy intervals cannot schedule a poll faster than five minutes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const seconds of [0, 5, 299, '5', Infinity, 2 ** 32]) {
    const refresh = t.mock.fn(async () => ({ reachable: true, meta: { status: 'fresh' } }))
    const stop = startPolling({ refresh }, () => {}, seconds, 'native')
    await Promise.resolve()
    t.mock.timers.tick(299999)
    assert.equal(refresh.mock.callCount(), 1)
    t.mock.timers.tick(1)
    assert.equal(refresh.mock.callCount(), 2)
    stop()
  }
})

test('schedule callers share success and failure, and all five native reads omit credentials', async () => {
  const requests = []
  let fail = false
  const request = async (url, options) => {
    requests.push([url, options])
    if (fail && url.pathname === '/charging-evaluator') throw new Error('private')
    return Response.json({ data: { snapshot: { TS: fixtureTime, DF1: 0 } }, value: 'Example' })
  }
  const state = podState(transportFor({ host: 'pod.local' }, { request }), { now: () => fixtureTime })
  const ask = askTools(state)
  await ask('schedule_read')
  assert.equal(requests.length, 0)
  await state.refresh()
  await Promise.all([ask('schedule_read'), ask('schedule_read')])
  assert.equal((await ask('schedule_read')).ratePlan, 'Example')
  assert.equal(requests.length, 5)
  fail = true
  await state.refresh()
  for (let i = 0; i < 2; i++) await assert.rejects(ask('schedule_read'), { code: 'network_error' })
  assert.equal(requests.length, 10)
  for (const [url, options] of requests) {
    assert.equal(url.origin, 'http://pod.local')
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.deepEqual(options.headers, { Accept: 'application/json' })
    assert.equal(options.body, undefined)
  }
})

test('UI bounds native previews and restricts dashboard reads to local interfaces', async (t) => {
  const { host, pod } = await fake(t)
  let time = fixtureTime
  const preview = previewHandler(() => time, scratch(t))
  assert.equal((await preview(null)).failure.code, 'invalid_config')
  await preview({ host })
  assert.equal((await preview({ host: 'pod.local' })).failure.code, 'busy')
  time += 300000
  await preview({ host })
  assert.equal(pod.requests.length, 8)
  const config = { agentToken: key, listenerEnabled: true }
  const request = t.mock.fn(async () => Response.json({ ok: true }))
  assert.equal(await dashboard({ ...config, listenerEnabled: false }, request), null)
  assert.equal(await dashboard({ ...config, agentToken: '' }, request), null)
  assert.equal(await dashboard({ ...config, listenerAddress: '10.255.255.254' }, request), null)
  assert.equal(request.mock.callCount(), 0)
  assert.deepEqual(await dashboard(config, request), { ok: true })
  assert.equal(await dashboard(config, async () => new Response(' '.repeat(524288) + '{}')), null)
  assert.equal(await dashboard(config, async () => new Response('bad')), null)
  assert.equal(await dashboard(config, async () => new Response(null, { status: 401 })), null)
})

test('bridge history reads the poll snapshot without creating client scratch files', async (t) => {
  const { path } = loggerFixture(t)
  const storagePath = scratch(t)
  const directory = join(storagePath, 'homebridge-harvest-pod')
  const transport = transportFor({ dbPath: path }, { retainSnapshot: true, storagePath })
  t.after(() => transport.close())
  const state = podState(transport, { now: () => fixtureTime })
  const ask = askTools(state)
  await assert.rejects(state.history(range.from, range.to), { code: 'logger_unavailable' })
  const beforePoll = await ask('flow_events', range)
  assert.equal(beforePoll.availability, 'unavailable')
  assert.equal(beforePoll.reason, 'logger_history_unavailable')
  assert.equal(beforePoll.samples, 0)
  assert.equal(existsSync(directory), false)
  await state.refresh()
  await state.refresh()
  const files = readdirSync(directory)
  assert.equal(files.length, 1)
  renameSync(path, path + '.moved')
  assert.equal((await ask('flow_events', range)).samples, 1)
  await ask('heat_pump_state', range)
  assert.deepEqual(readdirSync(directory), files)
  await transport.close()
  assert.deepEqual(readdirSync(directory), [])
})

test('all tool schemas reject undeclared, inherited, invalid and out-of-range inputs before reading', async () => {
  const ask = askTools({ read: assert.fail })
  for (const { name, inputSchema } of toolDefinitions) {
    const valid = toolArguments(inputSchema, range)
    for (const extra of ['path', '__proto__', 'prototype', 'constructor']) {
      await assert.rejects(ask(name, { ...valid, [extra]: {} }), { code: 'invalid_arguments' })
    }
    for (const args of [null, [], Object.create({ plannedGallons: 1 })]) {
      await assert.rejects(ask(name, args), { code: 'invalid_arguments' })
    }
    for (const field of Object.keys(inputSchema.properties)) {
      await assert.rejects(ask(name, { ...valid, [field]: [] }), { code: 'invalid_arguments' })
    }
    if (inputSchema.properties.from) {
      await assert.rejects(ask(name, { from: range.from }), {
        code: inputSchema.required ? 'invalid_arguments' : 'invalid_range',
      })
      for (const args of [{ ...range, to: range.from },
        { from: '2026-02-30T00:00:00Z', to: '2026-03-05T00:00:00Z' }]) {
        await assert.rejects(ask(name, args), { code: 'invalid_range' })
      }
      await assert.rejects(ask(name, { ...range, to: iso(fixtureTime + 32 * 86400000) }), { code: 'history_limit' })
    }
  }
  for (const plannedGallons of [0, -1, '1', Infinity, NaN, 10001]) {
    await assert.rejects(ask('tank_state', { plannedGallons }), { code: 'invalid_arguments' })
  }
  await assert.rejects(ask('last_night_recovery', { date: '2025-02-29' }), { code: 'invalid_arguments' })
})

test('production endpoint defaults to localhost and requires a valid owner key and port', () => {
  for (const invalid of [null, [], 'invalid']) {
    assert.equal(localEndpoint(invalid), null)
    assert.equal(localHttpServer(podState({ source: 'native' }), invalid), null)
  }
  const config = { agentToken: key }
  assert.deepEqual(localEndpoint(config), { host: '127.0.0.1', port: 8932 })
  for (const agentToken of [undefined, '', 'a'.repeat(31), 'a'.repeat(257), key + ' ']) {
    assert.equal(localEndpoint({ agentToken }), null)
  }
  for (const listenerPort of [0, 1023, 65536, '8932']) {
    assert.equal(localEndpoint({ ...config, listenerPort }), null)
  }
  // Validate address selection without binding a LAN socket.
  for (const listenerAddress of ['10.0.0.1', '172.16.0.1', '172.31.0.1', '192.168.0.1']) {
    assert.equal(localEndpoint({ ...config, listenerAddress }).host, listenerAddress)
  }
  for (const listenerAddress of ['172.15.0.1', '172.32.0.1', '192.0.2.1', 'localhost', '::1']) {
    assert.equal(localEndpoint({ ...config, listenerAddress }), null)
  }
})

test('listener limits requests, keeps errors generic and remains usable after invalid input', async (t) => {
  for (const listenerAddress of ['0.0.0.0', '::', 'example.invalid', [], false]) {
    assert.equal(localEndpoint({ listenerAddress, agentToken: key }), null)
  }
  const server = localHttpServer(podState({ source: 'native' }), { listenerPort: 0, agentToken: key })
  await once(server, 'listening')
  t.after(() => server.close())
  assert.equal(server.maxConnections, 32)
  assert.equal(server.requestTimeout, 15000)
  const base = 'http://127.0.0.1:' + server.address().port
  const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }
  for (const path of ['/', '/presentation', '/dashboard.js', '/dashboard.css', '/homebridge-harvest-pod.png']) {
    const result = await fetch(base + path)
    assert.equal(result.status, 200)
    const first = await result.arrayBuffer()
    assert.deepEqual(await (await fetch(base + path)).arrayBuffer(), first)
  }
  for (const path of ['/state', '/state.json', '/tank.json', '/sentence', '/mcp', '/pairing', '/preview']) {
    const denied = await fetch(base + path)
    assert.equal(denied.status, 401)
    const wrong = await fetch(base + path, { headers: { Authorization: 'Bearer wrong' } })
    assert.equal(wrong.status, 401)
    assert.equal(await denied.text(), await wrong.text())
  }
  for (const query of ['?x=y', '?question=tank_state&question=tank_state', '?question=constructor', '?' + 'x'.repeat(256)]) {
    assert.equal((await fetch(base + '/sentence' + query, { headers })).status, 400)
  }
  assert.equal((await fetch(base + '/mcp', { headers })).status, 405)
  const post = (body, h = headers) => fetch(base + '/mcp', { method: 'POST', headers: h, body, duplex: 'half' })
  assert.equal((await post('{}', { ...headers, 'Content-Type': 'text/plain' })).status, 415)
  const encoded = await post('{}', { ...headers, 'Content-Encoding': 'gzip' })
  assert.equal(encoded.status, 415)
  assert.deepEqual((await encoded.json()).error, { code: -32600, message: 'Expected uncompressed JSON.' })
  assert.equal((await post(' '.repeat(65537))).status, 413)
  async function * chunks() { yield ' '.repeat(32768); yield ' '.repeat(32769) }
  assert.equal((await post(chunks())).status, 413)
  const version = await post('{}', { ...headers, 'MCP-Protocol-Version': 'private' })
  assert.equal(version.status, 400)
  assert.ok(!(await version.text()).includes('private'))
  const rpc = { jsonrpc: '2.0', id: 1, method: 'tools/call' }
  const ping = JSON.stringify({ ...rpc, method: 'ping' })
  assert.equal((await post(ping.padEnd(65536))).status, 200)
  const deep = Array.from({ length: 20 }).reduce((value) => [value], 0)
  for (const [body, code] of [['{private', -32700], ['null', -32600], ['[]', -32600],
    [JSON.stringify({ ...rpc, id: {} }), -32600],
    [JSON.stringify({ ...rpc, method: 'private' }), -32601],
    [JSON.stringify({ ...rpc, params: { name: [] } }), -32602],
    [JSON.stringify({ ...rpc, params: { name: 'tank_state', arguments: { ['__proto__']: {} } } }), -32600],
    [JSON.stringify({ ...rpc, params: { name: 'tank_state', arguments: { x: deep } } }), -32600]]) {
    const result = await (await post(body)).json()
    assert.equal(result.error.code, code)
    assert.ok(!JSON.stringify(result).includes('private'))
  }
  assert.equal((await post(JSON.stringify({ ...rpc, method: 'ping' }))).status, 200)
})

test('the listener refuses excess simultaneous tools and releases completed slots', async (t) => {
  const started = Promise.withResolvers()
  const gate = Promise.withResolvers()
  const state = podState({ source: 'native' })
  let calls = 0
  state.settings = async () => {
    if (++calls === 4) started.resolve()
    return gate.promise
  }
  const server = localHttpServer(state, { listenerPort: 0, agentToken: key })
  await once(server, 'listening')
  t.after(() => server.close())
  const call = () => fetch('http://127.0.0.1:' + server.address().port + '/mcp', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'schedule_read' } }),
  })
  const batch = Promise.all(Array.from({ length: 4 }, call))
  try {
    await started.promise
    assert.equal((await call()).status, 503)
  } finally {
    gate.resolve({ ratePlan: null })
  }
  for (const response of await batch) assert.equal(response.status, 200)
  assert.equal((await call()).status, 200)
})


test('disconnecting an MCP reader holds its slot until the pending tool finishes', { timeout: 10_000 }, async t => {
  const state = podState({ source: 'native' })
  const started = Promise.withResolvers()
  const gate = Promise.withResolvers()
  const disconnected = Promise.withResolvers()
  let calls = 0
  state.settings = async () => {
    if (++calls === 4) started.resolve()
    return gate.promise
  }
  const server = localHttpServer(state, { listenerPort: 0, agentToken: key })
  await once(server, 'listening')
  t.after(() => {
    gate.resolve({ ratePlan: null })
    server.close()
    server.closeAllConnections()
  })
  const url = 'http://127.0.0.1:' + server.address().port + '/mcp'
  const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'schedule_read' } })
  const call = () => fetch(url, { method: 'POST', headers, body })
  server.prependOnceListener('request', (_req, res) => res.once('close', disconnected.resolve))
  const reader = request(url, { method: 'POST', headers })
  reader.on('error', () => {}) // The client deliberately resets this connection.
  reader.end(body)
  const others = Promise.all(Array.from({ length: 3 }, call))
  await started.promise
  reader.destroy()
  await disconnected.promise
  assert.equal((await call()).status, 503)
  assert.equal(calls, 4)
  gate.resolve({ ratePlan: null })
  for (const response of await others) assert.equal(response.status, 200)
  assert.equal((await call()).status, 200)
  assert.equal(calls, 5)
})

test('a listener bind collision reports a safe failure and the original listener remains usable', async t => {
  const state = podState({ source: 'native' })
  const listener = localHttpServer(state, { listenerPort: 0, agentToken: key })
  await once(listener, 'listening')
  t.after(() => new Promise(resolve => listener.close(resolve)))
  const port = listener.address().port
  const events = []
  const logged = []
  const platform = new HarvestPodPlatform({ warn: line => logged.push(JSON.parse(line)) }, {}, new EventEmitter())
  const duplicate = localHttpServer(state, { listenerPort: port, agentToken: key }, (...args) => {
    events.push(args)
    platform.logEvent(...args)
  })
  const [error] = await once(duplicate, 'error')
  assert.equal(error.code, 'EADDRINUSE')
  assert.deepEqual(events, [['warn', 'local_server_error', {
    code: 'EADDRINUSE', message: 'The local MCP and app listener could not start.',
  }]])
  assert.deepEqual(logged, [{
    level: 'warn', event: 'local_server_error', code: 'EADDRINUSE',
    message: 'The local MCP and app listener could not start.',
    action: 'Check the Homebridge network address and app port in settings.',
  }])
  const response = await fetch(`http://127.0.0.1:${port}/tank.json`, { headers: { Authorization: 'Bearer ' + key } })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).status, 'unavailable')
})

test('an unexpected read failure returns a generic HTTP response and releases the listener', async t => {
  const state = podState({ source: 'native' })
  const read = state.read
  const privateValue = randomBytes(24).toString('hex')
  state.read = () => { throw Error(privateValue) }
  const listener = localHttpServer(state, { listenerPort: 0, agentToken: key })
  await once(listener, 'listening')
  t.after(() => new Promise(resolve => listener.close(resolve)))
  const get = path => fetch(`http://127.0.0.1:${listener.address().port}${path}`, {
    headers: { Authorization: 'Bearer ' + key },
  })
  const failed = await get('/tank.json')
  assert.equal(failed.status, 500)
  assert.deepEqual(await failed.json(), { error: 'Request could not be completed.' })
  state.read = read
  const recovered = await get('/tank.json')
  assert.equal(recovered.status, 200)
  assert.equal((await recovered.json()).status, 'unavailable')
})
