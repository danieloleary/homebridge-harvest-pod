import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import plugin from '../homebridge/package.json' with { type: 'json' }
import { readRequest } from './request.mjs'
import { askTools, toolDefinitions, toolError } from './tools.mjs'

export { askTools, toolDefinitions }

export function mcpHandler(state, options) {
  const ask = askTools(state, options)
  let active = 0
  return async (request, response, recordTool) => {
    // Bound both SDK instances and responses queued for slow readers.
    if (active >= 4) {
      response.writeHead(503, { Connection: 'close' })
      response.end()
      return
    }
    active++
    // A disconnected reader can leave an asynchronous file read in flight.
    // Keep the slot until both the socket and the operation are finished.
    let running = false
    let closed = false
    response.once('close', () => {
      closed = true
      if (!running) active--
    })
    const body = await readRequest(request, response)
    if (!body || response.destroyed) return
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true })
    const server = new Server({ name: 'harvest-pod', version: plugin.version }, { capabilities: { tools: {} } })
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: toolDefinitions }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      running = true
      // Only catalog names can enter the audit. An unknown name is client input.
      if (toolDefinitions.some(({ name }) => name === params.name)) recordTool?.(params.name)
      let data
      let isError = false
      try {
        data = await ask(params.name, params.arguments)
        isError = data.reason === 'unknown_tool'
      } catch (error) {
        data = toolError(error, params.name)
        isError = true
      } finally {
        running = false
        if (closed) active--
      }
      return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError }
    })
    response.once('close', () => { void server.close().catch(() => {}) })
    await server.connect(transport)
    await transport.handleRequest(request, response, body)
  }
}
