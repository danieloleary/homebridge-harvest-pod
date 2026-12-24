import assert from 'node:assert/strict'
import test from 'node:test'
import { checkInput, toolDefinitions } from '../packages/mcp/tools.mjs'
import { corpus } from './qabattery/corpus.mjs'
import { openScenario, scenarios } from './qabattery/states.mjs'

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

for (const scenario of Object.values(scenarios)) {
  test(`All corpus questions get an MCP answer (${scenario.label})`, async t => {
    const reads = await openScenario(t, scenario)
    let errors = 0
    for (const { tool, args, question } of corpus) {
      const { answer, isError } = await reads.call(tool, args)
      assert.ok(answer && typeof answer === 'object', question)
      if (isError) errors++
    }
    t.diagnostic(`${corpus.length} MCP answers, ${errors} marked as tool errors`)
  })
}
