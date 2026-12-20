// Private synthetic HA contract. This adapter is never started by Homebridge.
// The binding is assigned by the fixture provisioner, not by an HTTP request.
import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'

const path = '/ha/v2/snapshot'
const digest = value => createHash('sha256').update(value).digest()
const opaqueId = /^[a-f0-9]{32}$/
const accessKey = /^hp-ha\+[a-f0-9]{64}$/

export function snapshot(state, { householdId, deviceId }) {
  const { meta, observation } = state.read()
  const fresh = meta.status === 'fresh' ? observation : null
  return {
    schemaVersion: 2,
    synthetic: true,
    householdId,
    deviceId,
    source: meta.source,
    status: meta.status,
    observedAtMs: meta.observedAt === null ? null : Date.parse(meta.observedAt),
    values: {
      ThermalBattery_percent: fresh?.ThermalBattery.percent ?? null,
      TankTemp_fahrenheit: fresh?.TankTemp.fahrenheit ?? null,
      HotWaterTemp_fahrenheit: fresh?.HotWaterTemp.fahrenheit ?? null,
      WaterFlow_active: fresh?.WaterFlow.active ?? null,
      HeatCall_active: fresh?.HeatCall.active ?? null,
      HeatPump_running: fresh?.HeatPump.running ?? null,
      HeatPump_watts: fresh?.HeatPump.watts ?? null,
    },
  }
}

export function syntheticCacheServer(state, binding, onEvent = () => {}) {
  const { householdId, deviceId, key } = binding
  if (typeof householdId !== 'string' || !opaqueId.test(householdId) ||
      typeof deviceId !== 'string' || !opaqueId.test(deviceId) ||
      typeof key !== 'string' || !accessKey.test(key)) {
    throw Error('Invalid synthetic scope binding')
  }
  let authorized = digest('Bearer ' + key)
  const scope = { householdId, deviceId }
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (request, response) => {
    function send(status, body) {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(body))
    }
    const fields = request.headersDistinct
    if (request.socket.localAddress !== '127.0.0.1' || request.socket.remoteAddress !== '127.0.0.1' ||
        fields.host?.length !== 1 || request.headers.host !== '127.0.0.1:' + request.socket.localPort ||
        fields.origin || fields.authorization?.length > 1 ||
        fields['transfer-encoding'] || Number(request.headers['content-length']) > 0) {
      send(400, { error: 'Invalid request' })
      return
    }
    if (!authorized || !timingSafeEqual(authorized, digest(request.headers.authorization ?? ''))) {
      onEvent('warn', 'auth_denied', { synthetic: true })
      send(401, { error: 'Access denied' })
      return
    }
    if (request.method !== 'GET' || request.url !== path) {
      send(404, { error: 'Unknown operation' })
      return
    }
    let frame
    try {
      frame = snapshot(state, scope)
    } catch {
      send(503, { error: 'Snapshot unavailable' })
      return
    }
    send(200, frame)
    onEvent('debug', 'cache_read', { synthetic: true })
  })
  server.maxConnections = 16
  server.setTimeout(5000)
  return {
    server,
    revoke() { authorized = null },
  }
}
