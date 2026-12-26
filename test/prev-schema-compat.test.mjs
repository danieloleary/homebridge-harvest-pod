import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { loggerFixture, toolArguments } from './support.mjs'

// Dec 23, 2026: Claude Desktop connected to the 1.7.1 server and kept that
// session's tool list through the live upgrade to 1.8.1. Version 1.8.0 had
// added one payload field, schedule_read.last_charge_start. The old tool
// list's schema says additionalProperties: false, so the client rejected
// every schedule_read answer as "an error or an invalid response" while the
// server logged clean 200s. A connected client holds the tool list it
// fetched at connect time; a payload that gains a field is a breaking
// change for that client until it reconnects.
//
// Check every outgoing contract, including its nested fields. Only the
// explicitly approved common additions may be outside the old schema.
const previous = JSON.parse(readFileSync(new URL('./fixtures/prev-release-schemas.json', import.meta.url), 'utf8'))

const now = () => familyTime

test(`all ${previous.release} fields survive the additive envelope and old clients must reconnect`, async t => {
  const { path } = loggerFixture(t, { rows: [
    { time: familyTime - 120 * minute, power: 0 },
    { time: familyTime - 110 * minute, power: 1500 },
    { time: familyTime - 100 * minute, power: 1500, flow: 0 },
    { time: familyTime - 30 * minute, power: 0, flow: 2.1 },
    { time: familyTime, power: 0, flow: 0 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const validator = new AjvJsonSchemaValidator()
  const range = { from: new Date(familyTime - minute).toISOString(), to: new Date(familyTime).toISOString() }
  const names = Object.keys(previous.schemas)
  assert.equal(names.length, 21)
  assert.deepEqual(toolDefinitions.map(tool => tool.name).filter(name => !names.includes(name)), ['glance', 'selftest'])
  for (const name of names) {
    const tool = toolDefinitions.find(tool => tool.name === name)
    assert.ok(tool, name)
    const schema = previous.schemas[name]
    // The schedule repair adds descriptions to existing fields. Check them
    // explicitly and keep the original schema intact for payload validation.
    const expected = structuredClone(schema.properties)
    if (name === 'schedule_read') {
      const starts = expected.learned.anyOf[0].properties
      starts.covered_days.description = 'Complete Pacific days with tank and pump readings. Same count as learned_schedule.complete_days.'
      starts.refill_window.description = 'The first refill start hour in Pacific time and how many complete days matched it.'
    }
    if (name === 'schedule_read' || name === 'comfort_ledger') {
      const windows = expected.learned_schedule.properties
      windows.complete_days.description = 'Complete Pacific days with tank and pump readings. Same count as learned.covered_days when present.'
      windows.refill_window.description = 'The sustained refill window in Pacific time, from the first qualifying hour to the end of the last.'
    }
    for (const [key, property] of Object.entries(expected)) {
      assert.deepEqual(tool.outputSchema.properties[key], property, `${name}.${key}`)
    }
    const validate = validator.getValidator(schema)
    const payload = JSON.parse(JSON.stringify(await ask(name, toolArguments(tool.inputSchema, range))))
    const { serverVersion, headline, caveats, fix, ...original } = payload
    assert.ok(serverVersion && headline.verdict && Array.isArray(caveats), name)
    if (payload.availability === 'unavailable') assert.ok(fix, name)
    const check = validate(original)
    assert.ok(check.valid, `${name}: ${check.errorMessage}`)
    assert.equal(validate(payload).valid, false, `${name} requires a fresh tool list`)
  }
})
