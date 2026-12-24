import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools, toolDefinitions } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { loggerFixture } from './support.mjs'

// Dec 23, 2026: Claude Desktop connected to the 1.7.1 server and kept that
// session's tool list through the live upgrade to 1.8.1. Version 1.8.0 had
// added one payload field, schedule_read.last_charge_start. The old tool
// list's schema says additionalProperties: false, so the client rejected
// every schedule_read answer as "an error or an invalid response" while the
// server logged clean 200s. A connected client holds the tool list it
// fetched at connect time; a payload that gains a field is a breaking
// change for that client until it reconnects.
//
// This test runs every tool and checks each payload against the PREVIOUS
// release's output schemas (test/fixtures/prev-release-schemas.json): no
// payload key the old schema does not declare, and no missing key the old
// schema requires. When it fails on purpose, because a field addition is
// intended, regenerate the fixture from the outgoing release's tag at
// release time and put a "restart your agent app after updating" line in
// that release's notes.
const previous = JSON.parse(readFileSync(new URL('./fixtures/prev-release-schemas.json', import.meta.url), 'utf8'))

const now = () => familyTime

test(`payloads stay valid for clients holding the ${previous.release} tool list`, async t => {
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
  const problems = []
  for (const { name } of toolDefinitions) {
    const schema = previous.schemas[name]
    assert.ok(schema, `prev-release fixture has no schema for ${name}; regenerate it from the outgoing tag`)
    let payload
    try { payload = await ask(name, {}) } catch { continue } // a tool that errors outright is covered by its own tests
    if (!payload || typeof payload !== 'object') continue
    const declared = new Set(Object.keys(schema.properties ?? {}))
    for (const key of Object.keys(payload)) {
      if (!declared.has(key)) problems.push(`${name}: payload key "${key}" is not in the ${previous.release} schema; a client holding the old tool list will reject this answer`)
    }
    for (const key of schema.required ?? []) {
      if (!(key in payload)) problems.push(`${name}: payload is missing "${key}", required by the ${previous.release} schema`)
    }
  }
  assert.deepEqual(problems, [])
})
