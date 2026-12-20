import { writeFileSync } from 'node:fs'
import { toolDefinitions } from '../../packages/mcp/tools.mjs'
import manifest from './manifest.json' with { type: 'json' }

// The manifest is an explicit reviewed allowlist. Fail on any upstream
// addition, removal or ordering change so new capabilities need review.
if (JSON.stringify(toolDefinitions.map(({ name }) => name)) !== JSON.stringify(manifest.tools) ||
    toolDefinitions.some(({ annotations }) => !annotations.readOnlyHint || annotations.destructiveHint)) {
  throw Error('Review the changed Harv catalog before regenerating Muse schemas.')
}

const schema = 'http://json-schema.org/draft-07/schema#'
const request = {
  $schema: schema,
  type: 'object',
  additionalProperties: false,
  required: ['name', 'arguments'],
  oneOf: toolDefinitions.map(({ name, inputSchema }) => ({
    properties: { name: { const: name }, arguments: inputSchema },
  })),
  properties: { name: { type: 'string' }, arguments: { type: 'object' } },
}
const response = {
  $schema: schema,
  type: 'object',
  additionalProperties: false,
  required: ['mode', 'result'],
  properties: { mode: { const: 'synthetic' }, result: { type: 'object' } },
  description: 'Validate result against the requested tool outputSchema in tools.json before release.',
}

for (const [file, content] of [['tools', toolDefinitions], ['request', request], ['response', response]]) {
  writeFileSync(new URL(`./schemas/${file}.json`, import.meta.url), JSON.stringify(content, null, 2) + '\n')
}
