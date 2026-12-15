import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import test from 'node:test'
import hap from 'hap-controller/lib/transport/ip/http-client.js'
import { pairingView, setupUri } from '../packages/homebridge/homebridge-ui/pairing.mjs'
import { instruments } from '../packages/core/presentation.mjs'
import { stagePackage } from '../scripts/pack-local.mjs'
import { loggerFixture, repo, scratch } from './support.mjs'

const HttpClient = hap.default
const short = (type) => type.split('-')[0].replace(/^0+/, '').toUpperCase()
const names = ['Thermal Battery', 'Tank Temp', 'Hot Water Temp', 'Water Flow', 'Heat Call', 'Heat Pump']
const types = ['96', '8A', '8A', 'D0', '80', '49']
const keys = ['68', '11', '11', 'D2', '6A', '25']

async function port() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise((resolve) => socket.close(resolve))
  return port
}

async function waitUntil(check, reason, alive = () => true) {
  for (let attempt = 0; attempt < 120 && alive(); attempt++) {
    if (await check()) return
    await pause(100)
  }
  assert.fail(reason)
}

async function stage(name, operation) {
  const timer = new AbortController()
  try {
    return await Promise.race([
      operation(),
      pause(8_000, undefined, { signal: timer.signal }).then(() => assert.fail(`Timed out during ${name}.`)),
    ])
  } finally {
    timer.abort()
  }
}

async function startBridge(t, storage, plugins, pairingPort, readyEvent) {
  const child = spawn(process.execPath, [
    join(repo, 'node_modules', 'homebridge', 'bin', 'homebridge.js'),
    '-U', storage, '-P', plugins, '--strict-plugin-resolution', '-T',
  ], {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, DEBUG: process.env.HARVEST_HAP_DEBUG ? 'HAP-NodeJS:HAPServer,HAP-NodeJS:EventedHTTPServer' : '', HOMEBRIDGE_STORAGE_PATH: storage },
  })
  let logs = ''
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (chunk) => { logs += chunk })
  const exited = once(child, 'close')
  const stop = async () => {
    child.kill('SIGTERM')
    await exited
  }
  t.after(stop)
  const listening = () => new Promise((resolve) => {
    const socket = createConnection(pairingPort, '127.0.0.1')
    socket.once('error', () => resolve(false))
    socket.once('connect', () => { socket.destroy(); resolve(true) })
  })
  try {
    await waitUntil(() => logs.includes(`"event":"${readyEvent}"`) && listening(),
      `Disposable child bridge did not emit ${readyEvent} and start listening.`, () => child.exitCode === null)
  } catch (error) {
    if (process.env.HARVEST_HAP_DEBUG) {
      for (const line of logs.split('\n').filter((line) => /error|exited|uncaught|shutdown|terminat|signal|running on port/i.test(line)).slice(-18)) {
        t.diagnostic(line.replace(/\b\d{3}-\d{2}-\d{3}\b/g, '[PIN]').replace(/(?:[0-9a-f]{2}:){5}[0-9a-f]{2}/gi, '[BRIDGE]').replace(/X-HM:\/\/\w+/g, '[QR]'))
      }
    }
    throw error
  }
  return { stop, logs: () => logs }
}

function directoryMap(database) {
  return Object.fromEntries(database.accessories.flatMap((accessory) => accessory.services.flatMap((service) => {
    const name = service.characteristics.find(({ type }) => short(type) === '23')?.value
    const index = names.indexOf(name)
    if (index < 0 || short(service.type) !== types[index]) return []
    const characteristic = service.characteristics.find(({ type }) => short(type) === keys[index])
    if (!characteristic) return []
    const fault = service.characteristics.find(({ type }) => short(type) === '77')
    return [[name, { aid: accessory.aid, service: service.iid, iid: characteristic.iid, faultIid: fault?.iid }]]
  })))
}

const id = ({ aid, iid }) => `${aid}.${iid}`
const mac = () => ['02', ...randomBytes(5).toString('hex').match(/../g)].join(':').toUpperCase()
const pinFormat = (digits) => `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`

test('a disposable Homebridge child pairs, keeps IDs across restart and reinstall, faults stale, and recovers', { timeout: 50_000 }, async (t) => {
  const base = scratch(t)
  const storage = join(base, 'storage')
  const plugins = join(base, 'plugins')
  const reinstalled = join(base, 'reinstalled')
  mkdirSync(storage)
  stagePackage(join(plugins, 'homebridge-harvest-pod'))
  const loopback = Object.entries(networkInterfaces()).find(([, addresses]) =>
    addresses.some(({ address }) => address === '127.0.0.1'))[0]
  const observation = Date.now()
  const logger = loggerFixture(t, { directory: base, rows: [{
    time: observation, charge: 34, call: 'Heat Stage 2', draw: 1.4, power: 720, circulation: 3,
  }] })
  const username = mac()
  const pairingPort = await port()
  const pin = pinFormat(String(randomInt(10_000_000, 98_765_432)))
  const configPath = join(storage, 'config.json')
  writeFileSync(configPath, JSON.stringify({
    bridge: { name: 'Harvest Test Parent', username: mac(), port: await port(), pin, bind: [loopback] },
    platforms: [{ platform: 'HarvestPod', name: 'Harvest Pod', dbPath: logger.path,
      _bridge: { username, port: pairingPort, pin, name: 'Harvest Test Child' } }],
  }), { mode: 0o600 })

  const first = await startBridge(t, storage, plugins, pairingPort, 'poll_success')
  const persisted = JSON.parse(readFileSync(join(storage, 'persist', `AccessoryInfo.${username.replaceAll(':', '')}.json`)))
  const uri = setupUri(persisted)
  assert.ok(uri?.startsWith('X-HM://'))
  const pairing = await pairingView(storage, configPath)
  assert.equal(pairing.status, 'ready')
  assert.ok(pairing.image.startsWith('data:image/png;base64,'))
  const decoded = String(parseInt(uri.slice(7, 16), 36) & ((1 << 27) - 1)).padStart(8, '0')
  assert.ok(pinFormat(decoded) === pin)
  const client = new HttpClient(username, '127.0.0.1', pairingPort)
  t.after(() => client.close())
  try {
    const challenge = await stage('HAP pair setup request', () => client.startPairing(0))
    await stage('HAP pair setup confirmation', () => client.finishPairing(challenge, pinFormat(decoded)))
  } catch (error) {
    if (process.env.HARVEST_HAP_DEBUG) {
      const trace = first.logs()
      for (const marker of ['Pair step 1/5', 'Pair step 2/5', 'Pair step 3/5', 'Pair step 4/5', 'Pair step 5/5',
        '/pair-setup', 'socket connection', 'invalid internal proxy', 'rejecting']) {
        t.diagnostic(`${marker}: ${trace.split(marker).length - 1}`)
      }
      for (const line of trace.split('\n').filter((line) => /Error:|exited|uncaught|shutdown|terminat|signal/i.test(line)).slice(-12)) {
        t.diagnostic(line.replaceAll(pin, '[PIN]').replaceAll(username, '[BRIDGE]').replace(/X-HM:\/\/\w+/g, '[QR]'))
      }
    }
    throw error
  }
  const identity = client.getLongTermData()
  const initial = directoryMap(await stage('first paired accessory read', () => client.getAccessories()))
  assert.deepEqual(Object.keys(initial), instruments.map(({ name }) => name))
  const battery = id(initial['Thermal Battery'])
  const heatPump = id(initial['Heat Pump'])
  const waterFlow = id(initial['Water Flow'])
  assert.equal(initial['Thermal Battery'].faultIid, undefined)
  const faultIds = names.slice(1).map((name) => {
    const { aid, faultIid } = initial[name]
    assert.ok(Number.isInteger(faultIid), `${name} exposes StatusFault`)
    return id({ aid, iid: faultIid })
  })
  const readFaults = async (controller) =>
    (await controller.getCharacteristics(faultIds)).characteristics.map(({ value }) => value)
  assert.deepEqual(await stage('fresh fault flags', () => readFaults(client)), [0, 0, 0, 0, 0])
  assert.equal((await stage('battery read', () => client.getCharacteristics([battery]))).characteristics[0].value, 34)
  assert.equal((await stage('valve read', () => client.getCharacteristics([waterFlow]))).characteristics[0].value, 1)
  const observed = await stage('temperature and heat-call read', () =>
    client.getCharacteristics(['Tank Temp', 'Hot Water Temp', 'Heat Call'].map((name) => id(initial[name]))))
  assert.deepEqual(observed.characteristics.map(({ value }) => value), [59, 48.9, 1])
  await stage('status switch write', () => client.setCharacteristics({ [heatPump]: false }))
  assert.equal((await stage('status switch readback', () => client.getCharacteristics([heatPump]))).characteristics[0].value, 1)
  assert.ok(first.logs().includes('"event":"startup"'))
  await client.close()
  await stage('first bridge shutdown', first.stop)

  const restart = await startBridge(t, storage, plugins, pairingPort, 'poll_success')
  const restored = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => restored.close())
  assert.deepEqual(directoryMap(await stage('read after restart', () => restored.getAccessories())), initial)
  assert.equal((await pairingView(storage, configPath)).status, 'paired')
  await restored.close()
  await stage('restarted bridge shutdown', restart.stop)

  // The child's disposable storage holds generated HAP pairing material.
  const stale = loggerFixture(t, { rows: [{ time: observation - 16 * 60_000 }] })
  const pluginConfig = JSON.parse(readFileSync(configPath))
  pluginConfig.platforms[0].dbPath = stale.path
  pluginConfig.platforms[0].pollIntervalSeconds = 5
  writeFileSync(configPath, JSON.stringify(pluginConfig), { mode: 0o600 })
  stagePackage(join(reinstalled, 'homebridge-harvest-pod'))
  const second = await startBridge(t, storage, reinstalled, pairingPort, 'stale_fault')
  const afterInstall = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => afterInstall.close())
  assert.deepEqual(directoryMap(await stage('read after reinstall', () => afterInstall.getAccessories())), initial)
  const rejected = await stage('stale characteristic read', () => afterInstall.getCharacteristics(Object.values(initial).map(id)))
  assert.equal(rejected.characteristics.length, 6)
  assert.ok(rejected.characteristics.every(({ status }) => status === -70402))
  assert.deepEqual(await stage('stale fault flags', () => readFaults(afterInstall)), [1, 1, 1, 1, 1])
  stale.write({ time: Date.now(), charge: 44, power: 0 })
  await waitUntil(() => second.logs().includes('"event":"recovery"'), 'Disposable child bridge did not recover.')
  assert.equal((await stage('recovered battery read', () => afterInstall.getCharacteristics([battery]))).characteristics[0].value, 44)
  assert.deepEqual(await stage('recovered fault flags', () => readFaults(afterInstall)), [0, 0, 0, 0, 0])
  await afterInstall.close()
  await stage('reinstalled bridge shutdown', second.stop)
  assert.ok(![first, restart, second].some((run) => run.logs().split('\n')
    .filter((line) => line.includes('"event":')).some((line) => line.includes(pin))))
})
