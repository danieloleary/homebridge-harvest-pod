import assert from 'node:assert/strict'
import test from 'node:test'
import { checkInput, toolDefinitions } from '../packages/mcp/tools.mjs'
import { adversarial, checkExpectation } from './qabattery/adversarial.mjs'
import { readSurfaces } from './qabattery/agreement.mjs'
import { countsFor, scoreAnswer } from './qabattery/analyzer.mjs'
import { corpus } from './qabattery/corpus.mjs'
import { writeScores } from './qabattery/evidence.mjs'
import { openScenario, scenarios } from './qabattery/states.mjs'

const rows = []
const output = process.env.QABATTERY_OUTPUT

test('the question corpus covers every MCP tool with distinct natural phrasings', () => {
  const normalized = corpus.map(({ question }) => question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim())
  assert.ok(corpus.length >= 200)
  assert.equal(new Set(normalized).size, corpus.length)
  assert.deepEqual(new Set(corpus.map(({ tool }) => tool)), new Set(toolDefinitions.map(({ name }) => name)))

  for (const tool of toolDefinitions) {
    const cases = corpus.filter(entry => entry.tool === tool.name)
    assert.ok(cases.length >= 8, tool.name)
    const styles = new Set(cases.map(({ style }) => style))
    for (const style of ['casual', 'terse', 'formal', 'typo', 'timed']) {
      assert.ok(styles.has(style), `${tool.name} needs a ${style} question`)
    }
    const casual = cases.find(({ style }) => style === 'casual')
    assert.deepEqual(casual.args, {}, casual.question)

    for (const { question, args, style } of cases) {
      if (style === 'casual' && tool.inputSchema.required?.length) {
        assert.throws(() => checkInput(tool, args), { code: 'invalid_arguments' }, question)
      } else {
        assert.doesNotThrow(() => checkInput(tool, args), question)
      }
    }
  }
})

test('the analyzer catches deliberate slop in a nested sentence', t => {
  const badSentence = 'I saw 12.345 degrees at noon UTC.'
  const row = scoreAnswer(corpus[0], 'deliberate slop', { isError: false, answer: {
    sentence: 'I have a tank reading.', temperature_safety: { sentence: badSentence },
  } })
  assert.deepEqual(row.violations.map(({ rule, field }) => [rule, field]), [
    ['utc', 'temperature_safety.sentence'], ['precision', 'temperature_safety.sentence'],
  ])
  t.diagnostic(`${JSON.stringify(badSentence)} triggers UTC and decimal precision rules`)
})

test('the analyzer distinguishes missing readings and raw fields from clear language', () => {
  const check = answer => scoreAnswer(corpus[0], 'proof', { isError: false, answer }).violations.map(({ rule }) => rule)
  assert.deepEqual(check({}), ['sentence'])
  assert.deepEqual(check({ sentence: 'word '.repeat(60) }), ['sentence'])
  assert.deepEqual(check({ sentence: 'I have 0 gallons.' }), [])
  assert.deepEqual(check({ sentence: "I don't have a live reading. My last reading is 31 minutes old.", availability: 'unavailable' }), [])
  assert.deepEqual(check({ sentence: "I can't read the tank, but you have 0 gallons.", availability: 'unavailable' }), ['unavailable'])
  assert.deepEqual(check({ sentence: 'The tank is ready.', availability: 'unavailable' }), ['unavailable'])
  assert.deepEqual(check({ sentence: 'The ageSeconds field gives 1,800 seconds.' }), ['raw', 'age'])
  assert.deepEqual(check({ sentence: 'I have {"gallons": 8} US gallons equivalent at 110 °F.' }), ['raw'])
  assert.deepEqual(check({ sentence: 'I see 0.3 gallons per minute.' }), [])
  assert.deepEqual(check({ sentence: 'I have 2.5 gallons and 50.1 percent charge.', percent: 50.1 }), ['whole'])
})

test('the adversarial questions have explicit checks and valid fixture assignments', () => {
  assert.ok(adversarial.length >= 25)
  for (const key of ['id', 'question']) assert.equal(new Set(adversarial.map(entry => entry[key])).size, adversarial.length)
  for (const { state, question, calls } of adversarial) {
    assert.ok(Object.hasOwn(scenarios, state), question)
    assert.ok(calls.length > 0, question)
    for (const { tool, expect } of calls) {
      assert.ok(expect.description && (expect.contains || expect.excludes || Object.keys(expect.fields ?? {}).length), question)
      assert.ok(toolDefinitions.some(({ name }) => name === tool) || expect.fields?.reason === 'unknown_tool', question)
    }
  }
  const { calls: [{ expect }] } = adversarial.find(({ id }) => id === 'dead-flow')
  assert.ok(checkExpectation(expect, { sentence: 'I see zero flow.', hot_water_gpm: 0 }).some(({ field }) => field === 'hot_water_gpm'))
  assert.deepEqual(checkExpectation(expect, { sentence: "I can't tell. My reading expired." }), [])
})

for (const [id, scenario] of Object.entries(scenarios)) {
  test(`All corpus questions get an MCP answer (${scenario.label})`, async t => {
    const reads = await openScenario(t, scenario)
    const surfaces = await readSurfaces(reads)
    let errors = 0
    for (const entry of corpus) {
      const response = await reads.call(entry.tool, entry.args)
      assert.ok(response.answer && typeof response.answer === 'object', entry.question)
      rows.push(scoreAnswer(entry, id, response, surfaces))
      if (response.isError) errors++
      if (id === 'fresh-half' && entry === corpus[0]) {
        const drift = { ...surfaces, glance: { ...surfaces.glance, gallons: surfaces.glance.gallons + 1 } }
        const control = scoreAnswer(entry, id, response, drift)
        assert.ok(control.violations.some(({ rule, field }) => rule === 'agreement' && field === 'glance.gallons'))
        t.diagnostic('Adding one gallon to the household glance triggers the agreement rule')
      }
    }
    for (const { id: caseId, question, calls } of adversarial.filter(entry => entry.state === id)) {
      for (const [index, { tool, args, expect }] of calls.entries()) {
        const response = await reads.call(tool, args)
        const entry = { id: `adversarial/${caseId}/${index + 1}`, caseId, question, tool, args, expectation: expect.description }
        const row = scoreAnswer(entry, id, response, surfaces)
        row.violations.push(...checkExpectation(expect, response.answer))
        rows.push(row)
      }
    }
    t.diagnostic(`${corpus.length} MCP answers scored, ${errors} marked as tool errors`)
  })
}

test.after(() => {
  if (!output) return
  const adversarialCalls = adversarial.reduce((total, entry) => total + entry.calls.length, 0)
  assert.equal(rows.length, corpus.length * Object.keys(scenarios).length + adversarialCalls)
  writeScores(output, rows)
  const { byRule, adversarial: results } = countsFor(rows)
  console.log(JSON.stringify({ byRule, adversarial: results }))
})
