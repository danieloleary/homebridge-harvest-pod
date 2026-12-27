import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { clearTimeout, setTimeout } from 'node:timers'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { mapNative } from '../core/model.mjs'

const host = '127.0.0.1'
const idle = { CALL: 0, DF1: 0, DF2: 0, P1: 1, P2: 0 }
const scenarios = new Map([
  ['normal', idle],
  ['stale', idle],
  ['heat-call', { DF1: 0 }],
  ['shower-event', { ...idle, DF1: 1.7 }],
  ['auth-flip', idle],
  ['renamed-t4', idle],
  ['extra-field', idle],
  ['null-flow', idle],
  ['html', idle],
  ['malformed-json', idle],
  ['intermittent-503', idle],
  ['slow-response', idle],
])
const staleAgeMs = 31 * 60_000
const usage = `Usage: node server.mjs [--scenario ${[...scenarios.keys()].join('|')}] [--auth login-required] [--port 0-65535]`

function fixture(name) {
  return JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'))
}

function json(value) {
  return { type: 'application/json; charset=utf-8', body: JSON.stringify(value) }
}

function html(title, content) {
  return {
    type: 'text/html; charset=utf-8',
    body: `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>${title} | Fake Pod</title>
<h1>${title}</h1>
<p>Synthetic Harvest Pod fixture.</p>
${content}
</html>`,
  }
}

function send(response, status, { type, body }, headers = {}) {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    ...headers,
  }).end(body)
}

// A successful first poll gives clients a real reading to withdraw. Count
// primary reads only, so metadata and login requests never advance the script.
function sendSnapshot(response, scenario, snapshot, read) {
  const fields = { ...snapshot.data.snapshot }
  if (read > 1) {
    if (scenario === 'renamed-t4') {
      fields.tankTopF = fields.T4
      delete fields.T4
    }
    if (scenario === 'extra-field') fields.futureSensor = { value: 72, unit: 'F' }
    if (scenario === 'null-flow') fields.DF1 = null
  }
  if (scenario === 'intermittent-503' && read % 2 === 0) {
    return send(response, 503, json({ error: 'Fixture unavailable' }))
  }
  if (read === 2) {
    if (scenario === 'html') return send(response, 200, html('Sign in', ''))
    if (scenario === 'malformed-json') {
      return send(response, 200, { type: 'application/json', body: '{"data":' })
    }
    if (scenario === 'slow-response') {
      // Send headers and part of a valid body before the eight-second deadline.
      const { type, body } = json(snapshot)
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
      response.write(body.slice(0, 8))
      const timer = setTimeout(() => response.end(body.slice(8)), 12_000)
      response.once('close', () => clearTimeout(timer))
      return
    }
  }
  send(response, 200, json({ data: { ...snapshot.data, snapshot: fields } }))
}

function log(level, event, fields) {
  const line = JSON.stringify({ level, event, ...fields })
  if (level === 'error') console.error(line)
  else console.log(line)
}

export function fakePod({
  scenario = 'normal', now = Date.now,
  installerData, properties = fixture('open-properties'), auth = false,
} = {}) {
  const snapshot = installerData ? structuredClone(installerData) : fixture('open-snapshot')
  const observation = snapshot.data.snapshot
  // Replay payloads keep their own source clock and missing fields.
  if (!installerData) {
    Object.assign(observation, scenarios.get(scenario), {
      TS: now() - (scenario === 'stale' ? staleAgeMs : 0),
    })
  }
  const profile = fixture('system-profile')
  const requests = []
  let dropped = false
  const charge = () => {
    const { percent } = mapNative(snapshot.data, properties.data).ThermalBattery
    return percent === null ? '—' : `${percent}%`
  }
  const observedAt = () => new Date(observation.TS).toISOString()

  const routes = new Map([
    ['/', html('Harvest Pod', `<ul>
<li><a href="/user/pod-status">Pod Status</a></li>
<li><a href="/user/data">Data</a></li>
</ul>`)],
    ['/user/pod-status', () => html('Pod Status', `<dl>
<dt>Thermal Battery</dt><dd>${charge()}</dd>
<dt>Scenario</dt><dd>${scenario}</dd>
<dt>Observation time (UTC)</dt><dd><time datetime="${observedAt()}">${observedAt()}</time></dd>
</dl>
<p><a href="/api/installer-data">Snapshot JSON</a></p>`)],
    ['/user/data', html('Data', '<p>Energy Usage Reports require a captured response contract.</p>')],
    ['/api/properties', json(properties)],
    ['/get-system-profile', () => json(profile)],
    ['/get-software-status', json(fixture('software-status'))],
  ])

  let snapshotReads = 0
  let loginRequired = auth
  let flipPending = scenario === 'auth-flip'
  let session
  let logins = 0
  let refuse = false
  const denied = new Set()
  const server = createServer(async (request, response) => {
    const pathname = request.url.split('?', 1)[0]
    requests.push({ method: request.method, path: pathname })
    if (flipPending && snapshotReads === 1 && request.method === 'GET' && pathname === '/api/installer-data') {
      flipPending = false
      loginRequired = true
      session = undefined
    }
    if (loginRequired) {
      log('info', 'fake_pod_request', { method: request.method, path: pathname })
      if (request.method === 'POST' && request.url === '/login') {
        logins++
        const chunks = []
        for await (const chunk of request) chunks.push(chunk)
        const form = new URLSearchParams(Buffer.concat(chunks).toString())
        if (refuse || form.get('username') !== 'FixturePod' || form.get('password') !== 'test-app-password-fixture') {
          send(response, 401, json({ error: 'Login refused' }))
          return
        }
        session = 'fixture-session-' + logins
        send(response, 200, json({ ok: true }), { 'Set-Cookie': 'session=' + session + '; Path=/; HttpOnly' })
        return
      }
      if (request.method === 'GET' && (denied.has(pathname) || !session || request.headers.cookie !== 'session=' + session)) {
        send(response, 401, json({ error: 'Read refused' }), { 'X-Harvest-Login': 'required' })
        return
      }
    }
    if (request.method !== 'GET') {
      send(response, 405, json({ error: 'Method not allowed' }), { Allow: 'GET' })
      return
    }

    if (dropped) {
      send(response, 503, json({ error: 'Fixture unavailable' }))
      return
    }
    if (pathname === '/api/installer-data') {
      sendSnapshot(response, scenario, snapshot, ++snapshotReads)
      return
    }
    if (request.url === '/charging-evaluator?api_path=/api/v1/settings/tou-rate') {
      send(response, 200, json({ value: 'Example TOU' }))
      return
    }
    const body = routes.get(pathname)
    if (body) send(response, 200, typeof body === 'function' ? body() : body)
    else send(response, 404, json({ error: 'Fixture route not found' }))
  })

  return {
    server,
    requests,
    expire() { session = undefined },
    refuseLogin(value) { refuse = value },
    deny(route) { denied.add(route) },
    observe(fields) { Object.assign(observation, fields) },
    firmware(version) { profile.version = version },
    drop(value) { dropped = value },
  }
}

function main() {
  let options
  try {
    options = parseArgs({
      options: {
        scenario: { type: 'string', default: 'normal' },
        auth: { type: 'string' },
        port: { type: 'string', default: '8787' },
        help: { type: 'boolean', short: 'h' },
      },
    }).values
  } catch {
    log('error', 'fake_pod_invalid_arguments', { message: usage })
    process.exitCode = 1
    return
  }

  const { scenario, auth, port: portArg, help } = options
  if (help) {
    console.log(usage)
    return
  }

  const port = Number(portArg)
  if (!scenarios.has(scenario) || (auth !== undefined && auth !== 'login-required')
    || !/^\d+$/.test(portArg) || port > 65_535) {
    log('error', 'fake_pod_invalid_arguments', { message: usage })
    process.exitCode = 1
    return
  }

  const { server } = fakePod({ scenario, auth: auth === 'login-required' })
  server.once('error', (error) => {
    log('error', 'fake_pod_start_failed', { message: error.message })
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    log('info', 'fake_pod_listening', { host, port: server.address().port, scenario })
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
