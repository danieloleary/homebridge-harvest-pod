import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import manifest from './manifest.json' with { type: 'json' }
import definitions from './schemas/tools.json' with { type: 'json' }
import responseSchema from './schemas/response.json' with { type: 'json' }

const ajv = new Ajv({ strict: false, ownProperties: true })
addFormats(ajv)
const tools = new Map(definitions.map(definition => [definition.name, {
  definition,
  input: ajv.compile(definition.inputSchema),
  output: ajv.compile(definition.outputSchema),
}]))
const validateResponse = ajv.compile(responseSchema)
const limits = manifest.limits
const day = 86_400_000

const messages = {
  invalid_tool: 'This tool is unavailable in Harv.',
  scope_denied: 'Review sharing permissions for this Harv connection.',
  invalid_arguments: 'Use the fields and limits in the Harv tool definition.',
  connection_needs_attention: 'Reconnect this Harv installation.',
  busy: 'Harv is busy. Try again later.',
  unavailable: 'This Harv connection is unavailable.',
  invalid_response: 'Harv could not verify the response.',
}

class ConnectorError extends Error {
  constructor(code) {
    super(messages[code])
    this.name = 'ConnectorError'
    this.code = code
  }
}

function fail(code) {
  throw new ConnectorError(code)
}

function checkArguments(tool, args) {
  if (!args || ![Object.prototype, null].includes(Object.getPrototypeOf(args)) ||
      Object.entries(args).some(([key, value]) =>
        !Object.hasOwn(tool.definition.inputSchema.properties, key) || value === undefined) ||
      !tool.input(args)) fail('invalid_arguments')

  // Match the Harv cross-field history contract in addition to JSON Schema.
  if (Object.hasOwn(args, 'from') || Object.hasOwn(args, 'to')) {
    const span = Date.parse(args.to) - Date.parse(args.from)
    if (!Number.isFinite(span) || span <= 0 || span > 31 * day) fail('invalid_arguments')
  }
}

function approvedScope(approvedTools) {
  if (!Array.isArray(approvedTools) || approvedTools.some(name => !manifest.tools.includes(name))) {
    fail('scope_denied')
  }
  return new Set(approvedTools)
}

// The trusted host supplies one dispatcher bound to one authenticated
// installation and the approved subset of the manifest. Neither is a
// model/tool input. The dispatcher resolves the vault slot at send time;
// the helper never handles a bearer value or performs raw network I/O.
export function createHelper({ request, approvedTools = [] }) {
  if (typeof request !== 'function') fail('connection_needs_attention')
  const scope = approvedScope(approvedTools)

  return {
    listTools() {
      return definitions.filter(({ name }) => scope.has(name)).map(definition => structuredClone(definition))
    },
    async callTool(name, args = {}) {
      if (!manifest.tools.includes(name) || !tools.has(name)) fail('invalid_tool')
      if (!scope.has(name)) fail('scope_denied')
      const tool = tools.get(name)
      checkArguments(tool, args)
      const body = JSON.stringify({ name, arguments: args })
      if (Buffer.byteLength(body) > limits.maxRequestBytes) fail('invalid_arguments')

      const controller = new AbortController()
      const deadlineAt = performance.now() + limits.timeoutMs
      let timer
      let response
      try {
        const deadline = new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new ConnectorError('unavailable'))
            controller.abort()
          }, limits.timeoutMs)
        })
        response = await Promise.race([deadline, request({
          url: manifest.endpoint,
          method: manifest.method,
          headers: { Accept: manifest.contentType, 'Content-Type': manifest.contentType },
          vaultSurrogate: manifest.authentication.surrogate,
          followRedirects: false,
          maxResponseBytes: limits.maxResponseBytes,
          body,
          signal: controller.signal,
        })])
      } catch {
        // A transport exception can include headers, URLs or raw payloads.
        fail('unavailable')
      } finally {
        clearTimeout(timer)
      }

      if (controller.signal.aborted || performance.now() >= deadlineAt) fail('unavailable')
      if (response?.status === 401) fail('connection_needs_attention')
      if (response?.status === 403) fail('scope_denied')
      if ([429, 503].includes(response?.status)) fail('busy')
      if (response?.status !== 200) fail('unavailable')
      if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.contentType ?? '') ||
          typeof response.body !== 'string' || Buffer.byteLength(response.body) > limits.maxResponseBytes) {
        fail('invalid_response')
      }

      let payload
      try {
        payload = JSON.parse(response.body)
      } catch {
        fail('invalid_response')
      }
      if (!validateResponse(payload) || !tool.output(payload.result)) fail('invalid_response')
      return payload
    },
  }
}
