import {
  CallToolRequestSchema, CancelledNotificationSchema, InitializedNotificationSchema,
  ListPromptsRequestSchema, GetPromptRequestSchema, ListResourcesRequestSchema, ReadResourceRequestSchema,
  InitializeRequestSchema, ListToolsRequestSchema, PingRequestSchema, SUPPORTED_PROTOCOL_VERSIONS,
} from '@modelcontextprotocol/sdk/types.js'

const methods = new Map([
  ['initialize', InitializeRequestSchema], ['ping', PingRequestSchema],
  ['notifications/initialized', InitializedNotificationSchema],
  ['notifications/cancelled', CancelledNotificationSchema],
  ['prompts/list', ListPromptsRequestSchema], ['prompts/get', GetPromptRequestSchema],
  ['resources/list', ListResourcesRequestSchema], ['resources/read', ReadResourceRequestSchema],
  ['tools/list', ListToolsRequestSchema], ['tools/call', CallToolRequestSchema],
])
const limit = 64 * 1024

// Check raw keys before schema parsing can strip them. Stop descending at
// a fixed depth, including inside client capabilities and metadata.
function safeShape(value, depth = 0) {
  if (typeof value === 'number') return Number.isFinite(value)
  if (value === null || typeof value !== 'object') return true
  return depth < 16 && Object.keys(value).every((key) =>
    !['__proto__', 'prototype', 'constructor'].includes(key) && safeShape(value[key], depth + 1))
}

export async function readRequest(request, response) {
  function fail(status, code, message, id = null) {
    response.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' })
    response.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }))
  }
  if (request.method !== 'POST') return fail(405, -32600, 'POST required.')
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '') ||
      request.headers['content-encoding']) return fail(415, -32600, 'Expected uncompressed JSON.')
  // Reject locally so the SDK never reflects the supplied header value.
  const version = request.headers['mcp-protocol-version']
  if (version !== undefined && !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
    return fail(400, -32600, 'Unsupported protocol version.')
  }
  if (Number(request.headers['content-length']) > limit) return fail(413, -32600, 'Request too large.')

  let body
  try {
    const bytes = Buffer.allocUnsafe(limit)
    let size = 0
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      if (size + chunk.length > limit) return fail(413, -32600, 'Request too large.')
      size += chunk.copy(bytes, size)
    }
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
  } catch {
    return fail(400, -32700, 'Invalid JSON.')
  }

  const { id, method } = body ?? {}
  const validId = Number.isSafeInteger(id) || (typeof id === 'string' && id.length <= 128)
  if (body?.jsonrpc !== '2.0' || typeof method !== 'string' || !safeShape(body) ||
      Object.keys(body).some((key) => !['jsonrpc', 'method', 'params', 'id'].includes(key)) ||
      (method.startsWith('notifications/') ? id !== undefined : !validId)) {
    return fail(400, -32600, 'Invalid request.')
  }
  const schema = methods.get(method)
  if (!schema) return fail(200, -32601, 'Method not found.', id)
  if (!schema.safeParse(body).success || body.params?.task !== undefined ||
      (method === 'prompts/get' && Object.keys(body.params.arguments ?? {}).length !== 0) ||
      (method === 'tools/call' && Object.keys(body.params).some((key) => !['name', 'arguments', '_meta'].includes(key)))) {
    return fail(400, -32602, 'Invalid parameters.', id)
  }
  return body
}
