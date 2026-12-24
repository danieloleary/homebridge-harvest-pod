import assert from 'node:assert/strict'
import test from 'node:test'
import { checkInput, toolDefinitions } from '../packages/mcp/tools.mjs'
import { corpus } from './qabattery/corpus.mjs'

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
