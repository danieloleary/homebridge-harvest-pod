import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { appendFileSync, truncateSync, writeFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, transportFor } from '../packages/core/index.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import plugin from '../packages/homebridge/package.json' with { type: 'json' }
import { toolError } from '../packages/mcp/tools.mjs'
import { flowSentence } from '../packages/mcp/sentences.mjs'
import { familyRows, familyTime, minute } from './fixtures/brain.mjs'
import { fake, iso, loggerFixture, scratch, toolArguments } from './support.mjs'

// Real SDK discovery and calls on both disposable transports. Performance
// diagnostics are observational, with no timing threshold on shared runners.
for (const source of ['native', 'logger-db']) {
  test(`MCP audit: all twenty-three wire contracts and latency (${source})`, async t => {
    let clock = familyTime
    const now = () => clock
    t.mock.method(Date, 'now', now)
    const config = source === 'native'
      ? { host: (await fake(t, { now })).host }
      : { dbPath: loggerFixture(t, { rows: familyRows }).path }
    const state = podState(transportFor(config), { now })
    const range = { from: iso(familyTime - 15 * minute), to: iso(familyTime + minute) }
    const evidencePath = join(scratch(t), 'paired.json')
    writeFileSync(evidencePath, JSON.stringify({
      currency: 'USD',
      recovery: [{ date: '2026-01-04', room: 'Room A', observedAt: range.from, actualF: 67, targetF: 69 }],
      heatingIntervals: [{ from: range.from, to: iso(familyTime), kwh: 2, ratePerKwh: 0.4, window: 'Peak' }],
    }))
    const agentToken = randomBytes(24).toString('hex')
    const server = localHttpServer(state, { listenerPort: 0, agentToken, pairedDataPath: evidencePath }, undefined, { clock: now })
    await once(server, 'listening')
    t.after(() => server.close())
    const client = new Client({ name: 'fixture-audit', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.address().port}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${agentToken}` } },
    }))
    t.after(() => client.close())
    const { tools } = await client.listTools()
    assert.equal(tools.length, 23)
    const version = client.getServerVersion().version
    assert.equal(version, plugin.version)
    const validator = new AjvJsonSchemaValidator()
    const schemas = new Map(tools.map(tool => [tool.name, validator.getValidator(tool.outputSchema)]))
    function verify(name, result) {
      const data = result.structuredContent
      assert.equal(data.serverVersion, version, name)
      assert.equal(data.headline.verdict, data.sentence, name)
      assert.ok(data.caveats.every(c => c.field && c.reason && c.fix), name)
      if (data.availability === 'unavailable') assert.ok(data.reason && data.fix, name)
      const check = schemas.get(name)(data)
      assert.ok(check.valid, `${name}: ${check.errorMessage}`)
    }
    const call = async tool => {
      const start = performance.now()
      const result = await client.callTool({ name: tool.name, arguments: toolArguments(tool.inputSchema, range) })
      const elapsed = performance.now() - start
      verify(tool.name, result)
      assert.equal(result.isError, false, tool.name)
      assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, tool.name)
      assert.ok(result.structuredContent.sentence, tool.name)
      if (['cost_truth', 'last_night_recovery'].includes(tool.name)) {
        assert.equal(result.structuredContent.status, 'historical', tool.name)
        assert.equal(result.structuredContent.availability, 'available', tool.name)
      } else {
        assert.equal(result.structuredContent.status, state.read().meta.status, tool.name)
      }
      return elapsed
    }
    for (const tool of tools) await call(tool)
    await state.refresh()
    assert.equal(state.read().meta.status, 'fresh')
    for (const tool of tools) {
      const samples = []
      for (let i = 0; i < 4; i++) samples.push(await call(tool))
      samples.sort((a, b) => a - b)
      t.diagnostic(`${tool.name}: median ${((samples[1] + samples[2]) / 2).toFixed(2)} ms, max ${samples[3].toFixed(2)} ms`)
    }
    for (const age of [31, 60]) {
      clock = familyTime + age * minute
      assert.equal(state.read().meta.status, age === 31 ? 'stale' : 'dead')
      for (const tool of tools) await call(tool)
    }
    for (const tool of tools) {
      const result = await client.callTool({ name: tool.name, arguments: { fixtureUnknownField: 'canary-private-value' } })
      verify(tool.name, result)
      assert.equal(result.isError, true, tool.name)
      assert.equal(result.structuredContent.reason, 'invalid_arguments', tool.name)
      assert.equal(result.structuredContent.status, 'unavailable', tool.name)
      assert.doesNotMatch(JSON.stringify(result), /canary-private-value|fixtureUnknownField/, tool.name)
    }
  })
}


test('agent input schema requires both optional runtime bounds and rejects undeclared fields', () => {
  const validator = new AjvJsonSchemaValidator()
  const schema = toolDefinitions.find(tool => tool.name === 'heat_pump_state').inputSchema
  const validate = validator.getValidator(schema)
  const from = iso(familyTime - minute)
  const to = iso(familyTime)
  for (const args of [{}, { from, to }]) assert.equal(validate(args).valid, true)
  for (const args of [{ from }, { to }, { from, to, path: 'fixture' }, { from: '2026-01-05T02:00Z', to }]) assert.equal(validate(args).valid, false)
})

test('an analysis export that grows during a read cannot supply a partial recovery answer', async t => {
  const evidencePath = join(scratch(t), 'analysis.json')
  const state = podState({ source: 'native' }, { now: () => familyTime })
  const ask = askTools(state, { evidencePath, now: () => familyTime })
  writeFileSync(evidencePath, JSON.stringify({ recovery: [{
    room: 'Room A', date: '2026-01-05', observedAt: iso(familyTime), actualF: 68, targetF: 70,
  }] }))
  const { open } = fs
  t.mock.method(fs, 'open', async (...args) => {
    const file = await open(...args)
    const stat = file.stat.bind(file)
    file.stat = async () => {
      const before = await stat()
      appendFileSync(evidencePath, ' ')
      return before
    }
    return file
  }, { times: 1 })
  syncBuiltinESMExports()
  try {
    await assert.rejects(ask('last_night_recovery'), {
      code: 'evidence_unavailable', message: 'The paired analysis export changed during the read.',
    })
  } finally {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  }
  const recovered = await ask('last_night_recovery')
  assert.equal(recovered.availability, 'available')
  assert.partialDeepStrictEqual(recovered.rooms, [{ actualF: 68, targetF: 70, metTarget: false }])
})

test('paired evidence gives bounded errors and rejects impossible dates and unsafe aggregates', async t => {
  const evidencePath = join(scratch(t), 'analysis.json')
  const state = podState({ source: 'native' }, { now: () => familyTime })
  const ask = askTools(state, { evidencePath, now: () => familyTime })
  const range = { from: '2026-02-28T00:00:00Z', to: '2026-03-02T00:00:00Z' }
  await assert.rejects(ask('last_night_recovery'), { code: 'evidence_unavailable' })
  writeFileSync(evidencePath, Buffer.from([255]))
  await assert.rejects(ask('last_night_recovery'), { code: 'evidence_unavailable' })
  truncateSync(evidencePath, 8 * 1024 * 1024 + 1)
  await assert.rejects(ask('cost_truth', range), { code: 'evidence_unavailable' })

  const room = { room: 'Room A', actualF: 68, targetF: 70, observedAt: iso(familyTime) }
  const interval = { from: '2026-02-30T00:00:00Z', to: range.to, kwh: 1, ratePerKwh: 2, window: 'Peak' }
  writeFileSync(evidencePath, JSON.stringify({ currency: 'USD', heatingIntervals: [interval], recovery: [
    { ...room, date: '2026-01-32' },
    { ...room, date: '2026-01-05', observedAt: '2026-01-04T24:00:00Z' },
    { ...room, date: '2026-01-05', actualF: 1e308 },
    { ...room, date: '2026-01-05', targetF: 1e308 },
    { ...room, date: '2026-01-05', actualF: 8e13, targetF: -8e13 },
  ] }))
  assert.equal((await ask('last_night_recovery')).availability, 'unavailable')
  assert.equal((await ask('cost_truth', range)).availability, 'unavailable')
  const valid = { ...interval, ...range }
  writeFileSync(evidencePath, JSON.stringify({ currency: ['USD'], heatingIntervals: [valid] }))
  assert.equal((await ask('cost_truth', range)).availability, 'unavailable')
  for (const excessive of [{ kwh: 1e308, ratePerKwh: 2 }, { kwh: 1e14, ratePerKwh: 0 }]) {
    writeFileSync(evidencePath, JSON.stringify({ currency: 'USD', heatingIntervals: [{ ...valid, ...excessive }] }))
    await assert.rejects(ask('cost_truth', range), error => {
      assert.equal(error.code, 'invalid_evidence_amount')
      assert.match(toolError(error, 'cost_truth').sentence, /too large to price reliably/)
      return true
    })
  }
})

test('flow coverage distinguishes observed zero from missing intervals', () => {
  assert.equal(flowSentence([], 2, 60, 60), "I didn't see hot water flowing in those readings.")
  assert.match(flowSentence([], 1, 0, 60), /don't have any bounded intervals/)
})
