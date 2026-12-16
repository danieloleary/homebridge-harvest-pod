import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import plugin from '../homebridge/package.json' with { type: 'json' }
import { askTools, toolDefinitions, toolError } from './tools.mjs'

export { askTools, toolDefinitions }

export function mcpHandler(state, options) {
  const ask = askTools(state, options)
  return async (request, response) => {
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true })
    const server = new Server({ name: 'harvest-pod', version: plugin.version }, { capabilities: { tools: {} } })
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: toolDefinitions }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      let data
      let isError = false
      try {
        data = await ask(params.name, params.arguments)
        isError = data.reason === 'unknown_tool'
      } catch (error) {
        data = toolError(error)
        isError = true
      }
      return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError }
    })
    response.once('close', () => { void server.close().catch(() => {}) })
    await server.connect(transport)
    await transport.handleRequest(request, response)
  }
}
