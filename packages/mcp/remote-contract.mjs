// Explicit, closed pilot scope. New catalog tools never become remote tools.
import { createHash, randomBytes, sign, verify } from 'node:crypto'
import { toolDefinitions, checkInput } from './catalog.mjs'

export const scopes = Object.freeze({ 'tank.read': 'tank_state', 'flow.history': 'flow_events' })
export const codeLifetime = 60_000
export const tokenLifetime = 300_000
export const jobLifetime = 3000
export const bodyLimit = 64 * 1024
export const nonce = () => randomBytes(32).toString('base64url')
export const digest = value => createHash('sha256').update(value).digest('base64url')

export function pilotClock(now) {
  let previous = -Infinity
  return () => {
    const current = now()
    if (!Number.isSafeInteger(current) || current < previous || current < 0) throw Error('pilot_clock_invalid')
    previous = current
    return current
  }
}

export function remoteTool(scope) {
  return toolDefinitions.find(tool => tool.name === scopes[scope])
}

export function validateCall(scope, name, args) {
  const tool = remoteTool(scope)
  if (!tool || name !== tool.name) throw Error('pilot_scope_denied')
  checkInput(tool, args)
}

// Catalog arguments are flat and validated on both sides. Sort their keys
// before hashing so equivalent JSON property order has the same signature.
function signaturePayload({ id, bridge, grant, scope, name, args, deadline }) {
  const argumentDigest = digest(JSON.stringify(Object.entries(args).sort(([a], [b]) => a.localeCompare(b))))
  return JSON.stringify([id, bridge, grant, scope, name, argumentDigest, deadline])
}

export function signedJob(job, key) {
  return { ...job, signature: sign(null, Buffer.from(signaturePayload(job)), key).toString('base64url') }
}

export function verifyJob(job, key) {
  const fields = ['id', 'bridge', 'grant', 'scope', 'name', 'args', 'deadline', 'signature']
  if (!job || Object.keys(job).length !== fields.length || fields.some(field => !Object.hasOwn(job, field)) ||
      !/^[A-Za-z0-9_-]{43}$/.test(job.id) || !Number.isSafeInteger(job.deadline)) return false
  validateCall(job.scope, job.name, job.args)
  return verify(null, Buffer.from(signaturePayload(job)), key, Buffer.from(job.signature, 'base64url'))
}

export async function readBody(stream, limit = bodyLimit) {
  const chunks = []
  let size = 0
  for await (const chunk of stream) {
    size += chunk.length
    if (size > limit) throw Error('pilot_body_limit')
    chunks.push(chunk)
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
}
