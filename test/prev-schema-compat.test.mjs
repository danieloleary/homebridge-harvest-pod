import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { loggerFixture, toolArguments } from './support.mjs'

// A connected client holds the schema it fetched at connection time.
const previous = JSON.parse(readFileSync(new URL('./fixtures/prev-release-schemas.json', import.meta.url), 'utf8'))

const now = () => familyTime

test(`all ${previous.release} schemas still accept the complete answers`, async t => {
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
  assert.equal(names.length, 23)
  assert.deepEqual(toolDefinitions.map(tool => tool.name).sort(), names.sort())
  for (const name of names) {
    const tool = toolDefinitions.find(tool => tool.name === name)
    const schema = previous.schemas[name]
    assert.deepEqual(tool.outputSchema, schema, name)
    const validate = validator.getValidator(schema)
    const payload = JSON.parse(JSON.stringify(await ask(name, toolArguments(tool.inputSchema, range))))
    assert.ok(payload.serverVersion && payload.headline.verdict && Array.isArray(payload.caveats), name)
    if (payload.availability === 'unavailable') assert.ok(payload.fix, name)
    const check = validate(payload)
    assert.ok(check.valid, `${name}: ${check.errorMessage}`)
  }
})
