// Run separately under a socket tracer. Keep test traffic on numeric loopback
// and exercise the actual settings child without pairing or advertising HAP.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { setImmediate as nextTurn } from 'node:timers/promises'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { HomebridgeAPI } from '../node_modules/homebridge/dist/api.js'
import { HarvestPodPlatform } from '../packages/homebridge/index.mjs'
import { fake, repo, scratch } from './support.mjs'

test('trace polling, settings, REST and MCP', { timeout: 25000 }, async (t) => {
  const storage = scratch(t)
  const { host, pod } = await fake(t)
  const routes = new Map()
  pod.server.on('request', ({ url }) => routes.set(url, (routes.get(url) ?? 0) + 1))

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
    info(line) {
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

  const ui = fork(join(repo, 'packages/homebridge/homebridge-ui/server.js'), {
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
  assert.equal((await client.listTools()).tools.length, 20)
  for (const name of ['tank_state', 'schedule_read']) {
    const result = await client.callTool({ name, arguments: {} })
    assert.ok(result.structuredContent && !result.isError)
  }
  // Only the scheduler timer advanced. The real shared cooldown still
  // covers the second poll, settings process and schedule question.
  assert.deepEqual(Object.fromEntries(routes), {
    '/api/installer-data': 1, '/api/properties': 1, '/get-system-profile': 1, '/get-software-status': 1,
  })
  console.log('Pod reads', Object.fromEntries(routes))
})
