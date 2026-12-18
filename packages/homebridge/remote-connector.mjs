import { request } from 'node:https'
import { setTimeout as sleep } from 'node:timers/promises'
import { askTools } from '../mcp/index.mjs'
import { bodyLimit, jobLifetime, pilotClock, readBody, remoteTool, verifyJob } from '../mcp/remote-contract.mjs'

// This entry point is usable only by the synthetic pilot harness. It has no
// settings/config schema entry, LAN listener, or household enrollment path.
export function remoteConnector(state, { origin, bridge, tls, relayKey, now = Date.now, onEvent = () => {} }) {
  const address = new URL(origin)
  if (address.protocol !== 'https:' || address.hostname !== '127.0.0.1' || origin !== address.origin ||
      !address.port || !tls?.key || !tls.cert || !tls.ca || !relayKey) throw Error('pilot_setup_denied')
  const clock = pilotClock(now)
  const ask = askTools(state, { now })
  const consent = new Map()
  const retired = new Map()
  const seen = new Map()
  const controller = new AbortController()
  let running = false
  let inFlight = false
  let jobController
  let currentGrant

  async function exchange(path, { method = 'GET', data, signal = controller.signal } = {}) {
    // node:https does not follow redirects. Explicit trust material is scoped
    // to this client and no owner's MCP bearer ever enters these requests.
    return new Promise((resolve, reject) => {
      const body = data === undefined ? undefined : JSON.stringify(data)
      if (body && Buffer.byteLength(body) > bodyLimit) return reject(Error('pilot_body_limit'))
      const req = request(origin + path, {
        key: tls.key, cert: tls.cert, ca: tls.ca, method,
        signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]), rejectUnauthorized: true,
        headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {},
      }, async res => {
        try {
          const text = await readBody(res)
          if (res.statusCode === 204) resolve(null)
          else if (res.statusCode === 200) resolve(JSON.parse(text))
          else reject(Error('pilot_relay_denied'))
        } catch (error) { reject(error) }
      })
      req.once('error', reject)
      req.end(body)
    })
  }

  function prune(time) {
    for (const entries of [consent, retired, seen]) {
      for (const [id, value] of entries) {
        if ((typeof value === 'number' ? value : value.until) <= time) entries.delete(id)
      }
    }
  }

  function allowed(job) {
    const time = clock()
    prune(time)
    const grant = consent.get(job.grant)
    return grant && job.bridge === bridge && grant.scope === job.scope && time < grant.until &&
      time < job.deadline && job.deadline <= time + jobLifetime
  }

  async function serveOne() {
    if (inFlight || controller.signal.aborted) return false
    inFlight = true
    try {
      const job = await exchange('/pull')
      if (!job) return true
      const time = clock()
      prune(time)
      if (!verifyJob(job, relayKey) || !allowed(job) || seen.has(job.id) || seen.size >= 128) throw Error('pilot_job_denied')
      seen.set(job.id, job.deadline)
      currentGrant = job.grant
      jobController = new AbortController()
      const signal = AbortSignal.any([controller.signal, jobController.signal, AbortSignal.timeout(Math.max(0, job.deadline - clock()))])
      const data = await ask(job.name, job.args)
      if (!allowed(job) || signal.aborted) return false
      await exchange('/reply/' + job.id, { method: 'POST', data, signal })
      return true
    } catch {
      if (!controller.signal.aborted) onEvent('warn', 'remote_pilot_denied', { reason: 'relay_or_job_denied' })
      return false
    } finally {
      inFlight = false
      currentGrant = undefined
      jobController = undefined
    }
  }

  async function start() {
    if (running || controller.signal.aborted) return
    running = true
    let backoff = 1000
    while (!controller.signal.aborted) {
      if (await serveOne()) backoff = 1000
      else {
        const delay = Math.floor(backoff * (0.5 + Math.random() * 0.5))
        await sleep(delay, undefined, { signal: controller.signal }).catch(() => {})
        backoff = Math.min(backoff * 2, 300_000)
      }
    }
    running = false
  }

  return {
    // Only the authenticated synthetic owner control calls these methods.
    approve(grant) {
      const time = clock()
      prune(time)
      if (controller.signal.aborted || grant.bridge !== bridge || !remoteTool(grant.scope) ||
          !/^[A-Za-z0-9_-]{43}$/.test(grant.id) || !Number.isSafeInteger(grant.until) || grant.until <= time ||
          grant.until > time + 300_000 || consent.has(grant.id) || retired.has(grant.id) || consent.size + retired.size >= 64) return false
      consent.set(grant.id, { ...grant })
      return true
    },
    deny(id) {
      const grant = consent.get(id)
      if (grant) retired.set(id, grant.until)
      consent.delete(id)
      if (currentGrant === id) jobController.abort()
      return true
    },
    serveOne, start,
    stop() {
      consent.clear()
      retired.clear()
      seen.clear()
      controller.abort()
    },
  }
}
