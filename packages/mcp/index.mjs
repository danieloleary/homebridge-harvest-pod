import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {
  CallToolRequestSchema, ListToolsRequestSchema, ListPromptsRequestSchema, GetPromptRequestSchema,
  ListResourcesRequestSchema, ReadResourceRequestSchema, McpError, ErrorCode,
} from '@modelcontextprotocol/sdk/types.js'
import { serverVersion } from './envelope.mjs'
import { readRequest } from './request.mjs'
import { askTools, toolDefinitions, toolError } from './tools.mjs'

export { askTools, toolDefinitions }

const prompts = [
  { name: 'glance', description: 'Summarize the tank, evening outlook, pump and health in one read.',
    text: 'Call glance once. Quote headline.verdict and include the caveats. Label stale charge as historical.' },
  { name: 'overnight', description: 'Explain the evening forecast and schedule limits.',
    text: 'Use will_it_last for the next cheap window and schedule_read for observed recharge and limits. Set horizon to tomorrow_morning for a question about tomorrow morning. Explain what I cannot predict through morning.' },
  { name: 'selftest', description: 'Check the evidence behind the current answers.',
    text: 'Run selftest and report each failed check with its reason and fix. Do not infer equipment safety.' },
]
const resource = {
  uri: 'harvest://current-state', name: 'Current state', mimeType: 'application/json',
  description: 'The same single reading as glance, including source time, freshness and caveats.',
}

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
    const server = new Server({ name: 'harvest-pod', version: serverVersion },
      { capabilities: { tools: {}, prompts: {}, resources: {} } })
    server.setRequestHandler(ListPromptsRequestSchema, () => ({
      prompts: prompts.map(({ name, description }) => ({ name, description })),
    }))
    server.setRequestHandler(GetPromptRequestSchema, ({ params }) => {
      const prompt = prompts.find(({ name }) => name === params.name)
      if (!prompt) throw new McpError(ErrorCode.InvalidParams, 'Unknown prompt.')
      return { description: prompt.description, messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }] }
    })
    server.setRequestHandler(ListResourcesRequestSchema, () => ({ resources: [resource] }))
    server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
      if (params.uri !== resource.uri) throw new McpError(ErrorCode.InvalidParams, 'Unknown resource.')
      const { data } = await answer('glance')
      return { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: JSON.stringify(data) }] }
    })
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: toolDefinitions }))
    async function answer(name, args) {
      running = true
      // Only catalog names can enter the audit. An unknown name is client input.
      if (toolDefinitions.some(tool => tool.name === name)) recordTool?.(name)
      try {
        const data = await ask(name, args)
        return { data, isError: data.reason === 'unknown_tool' }
      } catch (error) {
        return { data: toolError(error, name), isError: true }
      } finally {
        running = false
        if (closed) active--
      }
    }
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const { data, isError } = await answer(params.name, params.arguments)
      return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError }
    })
    response.once('close', () => { void server.close().catch(() => {}) })
    await server.connect(transport)
    await transport.handleRequest(request, response, body)
  }
}
