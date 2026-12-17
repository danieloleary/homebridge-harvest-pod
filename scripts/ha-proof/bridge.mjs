import { spawn } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { stagePackage } from '../pack-local.mjs'
import { loggerFixture, repo } from '../../test/support.mjs'

const proof = '/proof'
const storage = join(proof, 'bridge')
const evidence = (name, value) => writeFileSync(join(proof, name), value, { mode: 0o600 })
const mac = () => ['02', ...randomBytes(5).toString('hex').match(/../g)].join(':').toUpperCase()
async function port() {
  const probe = createServer().listen(0)
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise(resolve => probe.close(resolve))
  return port
}

mkdirSync(storage, { mode: 0o700 })
const plugins = join(proof, 'plugins')
stagePackage(join(plugins, 'homebridge-harvest-pod'))
symlinkSync(join(repo, 'node_modules'), join(proof, 'node_modules'))
const parentPort = await port()
let childPort = await port()
while (childPort === parentPort) childPort = await port()
const digits = String(randomInt(10_000_000, 98_765_432))
const pin = digits.replace(/^(...)(..)(...)$/, '$1-$2-$3')

// Set up HA first, then give the first row 90 seconds of remaining
// freshness. Keep serving that one row until after HA has read it stale.
while (!existsSync(join(proof, 'start'))) await pause(250)
const time = Date.now() - 810_000
const logger = loggerFixture(null, { directory: proof, rows: [{
  time, charge: 25, gallons: 54.5, call: 'Heat Stage 2', draw: 1.4, power: 720, circulation: 3,
  tank: 138.2, mixed: 120.1,
}] })
evidence('source.json', JSON.stringify({ observedAt: new Date(time).toISOString() }))
writeFileSync(join(storage, 'config.json'), JSON.stringify({
  bridge: { name: 'Proof Parent', username: mac(), port: parentPort, pin },
  platforms: [{ platform: 'HarvestPod', name: 'Harvest Pod', dbPath: logger.path,
    pollIntervalSeconds: 300, listenerEnabled: false,
    _bridge: { username: mac(), port: childPort, pin, name: 'Harvest Proof Child' } }],
}), { mode: 0o600 })
evidence('pairing', pin)

const bridge = spawn(process.execPath, [
  join(repo, 'node_modules', 'homebridge', 'bin', 'homebridge.js'),
  '-U', storage, '-P', plugins, '--strict-plugin-resolution', '-T',
], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, DEBUG: '', HOMEBRIDGE_STORAGE_PATH: storage } })

// Homebridge's console can contain a pairing code. Discard it and emit
// only selected structured plugin events with a fixed set of fields.
for (const [name, stream] of [['stdout', bridge.stdout], ['stderr', bridge.stderr]]) {
  stream.setEncoding('utf8')
  let tail = ''
  stream.on('data', chunk => {
    const lines = (tail + chunk).split('\n')
    tail = lines.pop()
    for (const line of lines) {
      const match = line.match(/"event":"(poll_success|poll_failure|stale_fault|recovery)"/)
      if (!match) continue
      const status = line.match(/"status":"(fresh|stale|dead|unavailable)"/)?.[1]
      const event = { time: new Date().toISOString(), event: match[1], status }
      console.log(JSON.stringify(event))
      if (event.event === 'stale_fault') evidence('stale.json', JSON.stringify(event))
    }
  })
  stream.on('error', () => console.error(`Homebridge ${name} stream failed.`))
}
const exited = once(bridge, 'exit')
process.on('SIGTERM', () => bridge.kill())
while (bridge.exitCode === null && bridge.signalCode === null && !existsSync(join(proof, 'recover'))) await pause(250)
if (bridge.exitCode === null && bridge.signalCode === null) {
  const recovered = Date.now()
  logger.write({ time: recovered, charge: 44, gallons: 75, tank: 140, mixed: 110 })
  evidence('recovery.json', JSON.stringify({ observedAt: new Date(recovered).toISOString() }))
}
const [status] = await exited
process.exitCode = status ?? 1
