import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { openHouseholdKeys } from '../../packages/homebridge/household-keys.mjs'
import { localHttpServer } from '../../packages/homebridge/http.mjs'
import { dashboard } from '../../packages/homebridge/homebridge-ui/reads.mjs'
import { scratch } from '../support.mjs'

export async function surfaceReads(t, state, clock, { pairedDataPath } = {}) {
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  const { key: householdKey } = keys.generate('Synthetic surface agreement')
  keys.close()
  const agentToken = randomBytes(24).toString('hex')
  const config = { listenerEnabled: true, listenerPort: 0, agentToken, pairedDataPath }
  const server = localHttpServer(state, config, undefined, { storagePath, clock })
  await once(server, 'listening')
  config.listenerPort = server.address().port
  const base = `http://127.0.0.1:${config.listenerPort}`
  const headers = { Authorization: 'Bearer ' + agentToken }
  const client = new Client({ name: 'surface-fixture', version: '1' })
  t.after(async () => {
    try {
      await client.close()
    } finally {
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
    }
  })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } }))

  async function get(path, token = agentToken) {
    const response = await fetch(base + path, { headers: { Authorization: 'Bearer ' + token } })
    assert.equal(response.status, 200, path)
    return response.json()
  }

  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args })
    assert.equal(typeof result.isError, 'boolean', name)
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, name)
    return { answer: result.structuredContent, isError: result.isError }
  }

  async function ask(name) {
    const { answer, isError } = await call(name)
    assert.equal(isError, false, name)
    return answer
  }

  return { client, get, call, ask, dashboard: () => dashboard(config), glance: () => get('/pwa/glance.json', householdKey) }
}
