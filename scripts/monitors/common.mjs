import { readFileSync, statSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { FRESHNESS_MS, freshness } from '../../packages/core/model.mjs'

export const minute = 60_000
export const day = 1440 * minute
export function requireEvidence(value) {
  if (!value) throw new Error('Missing or invalid evidence')
}
export function time(value) {
  const ms = typeof value === 'string' ? (/^\d+$/.test(value) ? Number(value) : Date.parse(value)) : value
  requireEvidence(Number.isSafeInteger(ms) && ms > 0)
  return ms
}
export function samples(rows) {
  requireEvidence(Array.isArray(rows) && rows.length)
  return rows
}
export function verdict(message, details = {}, level = 'ok') {
  return { level, message, ...details }
}

// Each invocation evaluates a bounded set of receipts. Only counts, safe
// codes and timing leave the check. The private collector owns persistence.
export async function run(check, options = {}) {
  try {
    const { values } = parseArgs({ options: {
      input: { type: 'string' }, now: { type: 'string' }, ...options,
    } })
    const data = values.input ? JSON.parse(readFileSync(values.input, 'utf8')) : {}
    const now = time(values.now ?? data.now ?? Date.now())
    const result = await check(data, now, values)
    console.log(result.message)
    console.log(JSON.stringify(result))
    if (result.level === 'alert') process.exitCode = 1
  } catch (error) {
    if (error?.code === 'ETIMEDOUT') console.error('The check timed out before evidence was complete.')
    console.error('Check incomplete. Verify the private evidence, input paths and required fields.')
    process.exitCode = 2
  }
}

export async function readChild(values) {
  const url = new URL(values['base-url'])
  requireEvidence(url.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(url.hostname) &&
    !url.username && !url.password && !url.search && !url.hash && url.pathname === '/')
  const keyPath = resolve(values['key-file'])
  requireEvidence((statSync(keyPath).mode & 0o077) === 0)
  const response = await fetch(new URL('/state.json', url), {
    headers: { Authorization: 'Bearer ' + readFileSync(keyPath, 'utf8').trim() },
    redirect: 'error', signal: AbortSignal.timeout(8000),
  })
  requireEvidence(response.ok)
  return response.json()
}

export function sourceAge(observedAt, now) {
  const meta = freshness({ time: time(observedAt) }, now)
  return { status: meta.status, ageSeconds: meta.ageSeconds, staleAfterSeconds: FRESHNESS_MS / 1000 }
}
