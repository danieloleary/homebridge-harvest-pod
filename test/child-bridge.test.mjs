import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate as nextTurn, setTimeout as pause } from 'node:timers/promises'
import test from 'node:test'
import hapNodeJs from '@homebridge/hap-nodejs'
import { HomebridgeAPI } from '../node_modules/homebridge/dist/api.js'
import hap from 'hap-controller/lib/transport/ip/http-client.js'
import { podState, transportFor } from '../packages/core/index.mjs'
import { configureAccessories } from '../packages/homebridge/accessories.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import register, { HarvestPodPlatform } from '../packages/homebridge/index.mjs'
import { setupView } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { pairingView, setupUri } from '../packages/homebridge/homebridge-ui/pairing.mjs'
import { instruments } from '../packages/core/presentation.mjs'
import { stagePackage } from '../scripts/pack-local.mjs'
import { fake, fixtureTime, iso, loggerFixture, repo, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const HttpClient = hap.default
const short = (type) => type.split('-')[0].replace(/^0+/, '').toUpperCase()
const legacyNames = ['Thermal Battery', 'Tank Temp', 'Hot Water Temp', 'Water Flow', 'Heat Call', 'Heat Pump']
const names = legacyNames.filter(name => name !== 'Hot Water Temp')
const serviceNames = ['Thermal Battery', 'Tank Temperature', 'Hot Water Temperature', 'Water Flow', 'Heat Call', 'Heat Pump']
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
  for (let attempt = 0; attempt < testTimeout(120) && alive(); attempt++) {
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
      pause(testTimeout(8_000), undefined, { signal: timer.signal }).then(() => assert.fail(`Timed out during ${name}.`)),
    ])
  } finally {
    timer.abort()
  }
}

async function startBridge(t, storage, plugins, pairingPort, readyEvent, env = {}) {
  const child = spawn(process.execPath, [
    join(repo, 'node_modules', 'homebridge', 'bin', 'homebridge.js'),
    '-U', storage, '-P', plugins, '--strict-plugin-resolution', '-T', '-D',
  ], {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env, DEBUG: process.env.HARVEST_HAP_DEBUG ? 'HAP-NodeJS:HAPServer,HAP-NodeJS:EventedHTTPServer' : '', HOMEBRIDGE_STORAGE_PATH: storage },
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
  return { stop, logs: () => logs, alive: () => child.exitCode === null }
}

function directoryMap(database) {
  return Object.fromEntries(database.accessories.flatMap((accessory) => {
    const info = accessory.services.find(({ type }) => short(type) === '3E')
    const name = characteristic(info, '23')?.value
    const index = legacyNames.indexOf(name)
    if (index < 0) return []
    const service = accessory.services.find(({ type }) => short(type) === types[index])
    const measured = characteristic(service, keys[index])
    const fault = characteristic(service, '77')
    return [[name, { aid: accessory.aid, service: service.iid, iid: measured.iid, faultIid: fault?.iid }]]
  }))
}

const characteristic = (service, key) => service.characteristics.find(({ type }) => short(type) === key)
const servicesAt = (database, aid) => database.accessories.find((accessory) => accessory.aid === aid).services
const id = ({ aid, iid }) => `${aid}.${iid}`
const mac = () => ['02', ...randomBytes(5).toString('hex').match(/../g)].join(':').toUpperCase()
const pinFormat = (digits) => `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`

function loggerAccessories(t, draw) {
  const { path, write } = loggerFixture(t, { rows: [{ draw }] })
  const clock = { time: fixtureTime }
  const state = podState(transportFor({ dbPath: path }), { now: () => clock.time })
  const accessories = []
  const events = []
  const update = configureAccessories({
    api: { hap: hapNodeJs, platformAccessory: hapNodeJs.Accessory,
      registerPlatformAccessories(_plugin, _platform, created) { accessories.push(...created) } },
    cache: new Map(), state, plugin: 'homebridge-harvest-pod', platform: 'HarvestPod',
    onEvent: (level, event, fields) => events.push({ level, event, ...fields }),
  })
  return { path, write, clock, state, accessories, events, update }
}

test('a failed HomeKit push is redacted and leaves other instruments and the next poll working', async t => {
  const { Characteristic, Service } = hapNodeJs
  const { path, write, clock, state, accessories, events, update } = loggerAccessories(t, 0)
  const temperature = accessories.find(item => item.displayName === 'Tank Temp')
    .getService(Service.TemperatureSensor).getCharacteristic(Characteristic.CurrentTemperature)
  const flow = accessories.find(item => item.displayName === 'Water Flow')
    .getService(Service.Valve).getCharacteristic(Characteristic.InUse)
  t.mock.method(temperature, 'updateValue', () => { throw new Error(path) }, { times: 1 })
  await state.refresh()
  update()
  assert.deepEqual(events, [{
    level: 'error', event: 'homekit_update_failed', accessory: 'Tank Temp',
    code: 'read_failed', message: 'The telemetry read failed.',
  }])
  assert.equal(flow.value, 0)
  assert.equal(await temperature.handleGetRequest(), 59)

  clock.time += 60_000
  write({ time: clock.time, tank: 140, draw: 2 })
  await state.refresh()
  update()
  assert.equal(temperature.value, 60)
  assert.equal(flow.value, 1)
  assert.equal(events.length, 1)
})

test('a HomeKit write accepted just before expiry snaps back to a fault instead of stale flow', async t => {
  const { Characteristic, Service, HAPStatus } = hapNodeJs
  const { clock, state, accessories, update } = loggerAccessories(t, 2)
  await state.refresh()
  update()
  const valve = accessories.find(item => item.displayName === 'Water Flow').getService(Service.Valve)
  const active = valve.getCharacteristic(Characteristic.Active)
  clock.time += 30 * 60_000
  assert.equal(await active.handleGetRequest(), 1)
  await active.handleSetRequest(0)
  clock.time++
  await nextTurn()
  assert.equal(active.statusCode, HAPStatus.SERVICE_COMMUNICATION_FAILURE)
  assert.equal(await valve.getCharacteristic(Characteristic.StatusFault).handleGetRequest(), 1)
  await assert.rejects(active.handleGetRequest(), status => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE)
})

test('an upgrade preserves cached names and adds a Battery to the existing tank sensor', () => {
  const { Accessory, Characteristic, Service, uuid } = hapNodeJs
  const plugin = 'homebridge-harvest-pod'
  const accessory = new Accessory('Storage Tank', uuid.generate(`${plugin}:tankTemperature`))
  const info = accessory.getService(Service.AccessoryInformation)
  info.setCharacteristic(Characteristic.Name, 'Tank in Utility Room')
  const sensor = accessory.addService(Service.TemperatureSensor, 'Tank Probe')
  sensor.setCharacteristic(Characteristic.Name, 'Storage Temperature')
  sensor.setPrimaryService()

  const cache = new Map([[accessory.UUID, accessory]])
  const api = { hap: hapNodeJs, platformAccessory: Accessory, registerPlatformAccessories() {}, updatePlatformAccessories() {} }
  const state = { read: () => ({ meta: { status: 'stale' } }) }
  configureAccessories({ api, cache, state, plugin, platform: 'HarvestPod' })

  assert.equal(accessory.displayName, 'Storage Tank')
  assert.equal(info.getCharacteristic(Characteristic.Name).value, 'Tank in Utility Room')
  assert.equal(accessory.getService(Service.TemperatureSensor), sensor)
  assert.equal(sensor.displayName, 'Tank Probe')
  assert.equal(sensor.getCharacteristic(Characteristic.Name).value, 'Storage Temperature')
  assert.equal(sensor.getCharacteristic(Characteristic.ConfiguredName).value, 'Storage Temperature')
  assert.equal(sensor.isPrimaryService, true)
  assert.equal(accessory.services.filter(({ UUID }) => UUID === Service.Battery.UUID).length, 1)
})

test('legacy services gain spoken defaults in place and keep controller names on the next restore', () => {
  const { Accessory, Characteristic, Service, uuid } = hapNodeJs
  const plugin = 'homebridge-harvest-pod'
  const cache = new Map()
  const services = instruments.map(({ key, name, service }, index) => {
    const accessory = new Accessory(name, uuid.generate(`${plugin}:${key}`))
    cache.set(accessory.UUID, accessory)
    const primary = accessory.addService(Service[service], name)
    if (index === 2) primary.addCharacteristic(Characteristic.ConfiguredName).updateValue(' ')
    if (index === 1) accessory.addService(Service.Battery).setPrimaryService()
    return primary
  })
  const api = { hap: hapNodeJs, updatePlatformAccessories() {} }
  const restore = () => configureAccessories({ api, cache, plugin, state: {}, deliveryTemperatureSource: 'delivery_temp_f' })
  restore()
  for (const [index, accessory] of [...cache.values()].entries()) {
    assert.equal(accessory.displayName, legacyNames[index])
    assert.deepEqual(accessory.services.filter(s => s.isPrimaryService), [services[index]])
    assert.equal(services[index].getCharacteristic(Characteristic.Name).value, serviceNames[index])
    assert.equal(services[index].getCharacteristic(Characteristic.ConfiguredName).value, serviceNames[index])
  }
  const tank = [...cache.values()][1]
  const battery = tank.getService(Service.Battery)
  assert.equal(battery.getCharacteristic(Characteristic.Name).value, 'Stored Heat')
  battery.updateCharacteristic(Characteristic.Name, 'Storage Charge')
  services[2].updateCharacteristic(Characteristic.ConfiguredName, 'Outlet Probe')
  restore()
  assert.equal(services[2].getCharacteristic(Characteristic.ConfiguredName).value, 'Outlet Probe')
  assert.equal(tank.services.length, 3)
  assert.equal(tank.getService(Service.Battery), battery)
  assert.equal(battery.getCharacteristic(Characteristic.Name).value, 'Storage Charge')
})

test('Hot Water Temp requires a verified logger delivery column and never falls back to T10', async t => {
  const storage = scratch(t)
  const { path } = loggerFixture(t, { rows: [{ time: Date.now(), mixed: 104 }] })
  const db = new DatabaseSync(path)
  db.exec('ALTER TABLE pod_status ADD COLUMN delivery_temp_f REAL')
  db.exec('UPDATE pod_status SET delivery_temp_f = 122')
  db.close()
  const api = new HomebridgeAPI()
  t.mock.method(api.user, 'storagePath', () => storage)
  const { Characteristic, Service, HAPStatus, uuid } = api.hap
  const plugin = 'homebridge-harvest-pod'
  for (const deliveryTemperatureSource of [undefined, 'T10', 'dhw_temp_f', 'delivery_temp_f']) {
    const registered = once(api, 'registerPlatformAccessories')
    const polled = Promise.withResolvers()
    const log = {
      debug(line) { if (JSON.parse(line).event === 'poll_success') polled.resolve() },
      warn(line) { if (JSON.parse(line).event === 'poll_failure') polled.reject(new Error(line)) },
    }
    const platform = new HarvestPodPlatform(log, { dbPath: path, deliveryTemperatureSource }, api)
    try {
      platform.start()
      const [accessories] = await registered
      await polled.promise
      const outlet = accessories.find(item => item.displayName === 'Hot Water Temp')
      if (deliveryTemperatureSource !== 'delivery_temp_f') {
        assert.equal(outlet, undefined)
        assert.equal(accessories.length, 5)
        continue
      }
      assert.equal(outlet.UUID, uuid.generate(`${plugin}:hotWaterTemperature`))
      const sensor = outlet.getService(Service.TemperatureSensor)
      const temperature = sensor.getCharacteristic(Characteristic.CurrentTemperature)
      assert.equal(await temperature.handleGetRequest(), 50)
      const missing = new DatabaseSync(path)
      missing.exec('UPDATE pod_status SET delivery_temp_f = NULL')
      missing.close()
      const transport = transportFor({ dbPath: path, deliveryTemperatureSource })
      const observation = await transport.latest()
      assert.equal(observation.thermalEvidence.T10, 104)
      assert.equal(observation.HotWaterTemp.fahrenheit, null)
      const state = podState(transport)
      await state.refresh()
      configureAccessories({ api, cache: new Map([[outlet.UUID, outlet]]), state, plugin, platform: 'HarvestPod', deliveryTemperatureSource })
      await assert.rejects(temperature.handleGetRequest(), status => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE)
    } finally {
      api.emit('shutdown')
      await platform.storageShutdown
    }
  }
})

test('the 1.6.5 cache retires the unverified outlet and keeps the other five accessories and owner names', { timeout: testTimeout(15_000) }, async t => {
  // Produced by the tagged 1.6.5 plugin and Homebridge's own serializer,
  // with synthetic controller names and the original abbreviated labels.
  const serialized = JSON.parse(readFileSync(new URL('./fixtures/cached-accessories-1.6.5.json', import.meta.url), 'utf8'))
  assert.deepEqual(serialized.map(item => item.displayName), legacyNames)
  assert.equal(new Set(serialized.map(item => item.UUID)).size, 6)
  const api = new HomebridgeAPI()
  const { Characteristic, Service } = api.hap
  const storage = scratch(t)
  t.mock.method(api.user, 'storagePath', () => storage)
  const cached = serialized.map(item => api.platformAccessory.deserialize(item))
  const labels = accessory => ({
    UUID: accessory.UUID, displayName: accessory.displayName,
    services: accessory.services.map(service => ({
      id: service.getServiceId(), displayName: service.displayName, primary: service.isPrimaryService,
      name: service.testCharacteristic(Characteristic.Name) ? service.getCharacteristic(Characteristic.Name).value : null,
      configuredName: service.testCharacteristic(Characteristic.ConfiguredName)
        ? service.getCharacteristic(Characteristic.ConfiguredName).value : null,
    })),
  })
  const retained = cached.filter(item => item.displayName !== 'Hot Water Temp')
  const originalLabels = retained.map(labels)
  const originalServices = retained.map(accessory => [...accessory.services])
  const tank = cached[1].getService(Service.TemperatureSensor)
  const water = cached[2].getService(Service.TemperatureSensor)
  const tankTemperature = tank.getCharacteristic(Characteristic.CurrentTemperature)
  const waterTemperature = water.getCharacteristic(Characteristic.CurrentTemperature)
  assert.equal(tankTemperature.value, 50) // 1.6.5 reported T1 (122 °F).
  assert.equal(waterTemperature.value, 40) // 1.6.5 reported T10 (104 °F).
  for (const accessory of cached) {
    assert.match(accessory.services.find(service => service.isPrimaryService)
      .getCharacteristic(Characteristic.ConfiguredName).value, /^Fixture /)
  }

  const { path } = loggerFixture(t, { rows: [{
    time: Date.now(), gallons: 110, rawGallons: 110, tank: 149, supply: 122, mixed: 104,
  }] })
  const created = [], restored = [], removed = []
  api.on('registerPlatformAccessories', accessories => created.push(...accessories))
  api.on('updatePlatformAccessories', accessories => restored.push(...accessories))
  api.on('unregisterPlatformAccessories', accessories => removed.push(...accessories))
  const polled = Promise.withResolvers()
  const log = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, line => {
    const entry = JSON.parse(line)
    if (entry.event === 'poll_success') polled.resolve()
    if (entry.event === 'poll_failure') polled.reject(new Error(entry.message))
  }]))
  const platform = new HarvestPodPlatform(log, { dbPath: path }, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  for (const accessory of cached) platform.configureAccessory(accessory)
  api.emit('didFinishLaunching')
  await polled.promise
  await nextTurn()

  assert.deepEqual(created, [])
  assert.deepEqual(removed, [cached[2]])
  assert.deepEqual(restored, retained)
  assert.deepEqual([...platform.cache.keys()], retained.map(item => item.UUID))
  for (const [index, accessory] of retained.entries()) {
    assert.equal(platform.cache.get(accessory.UUID), accessory)
    assert.equal(accessory.services.length, originalServices[index].length)
    for (const [serviceIndex, service] of accessory.services.entries()) {
      assert.equal(service, originalServices[index][serviceIndex])
    }
  }
  assert.deepEqual(retained.map(labels), originalLabels)
  assert.equal(await tankTemperature.handleGetRequest(), 65) // T4 (149 °F), distinct from both old pipe readings.
  assert.equal(await tank.getCharacteristic(Characteristic.StatusFault).handleGetRequest(), Characteristic.StatusFault.NO_FAULT)

  const saved = JSON.parse(JSON.stringify(retained.map(api.platformAccessory.serialize)))
  assert.deepEqual(saved.map(item => api.platformAccessory.deserialize(item)).map(labels), originalLabels)
})

test('pairing view waits for persisted child identity and keeps paired status when setup data is unavailable', async t => {
  const storage = scratch(t)
  const configPath = join(storage, 'config.json')
  const save = platforms => writeFileSync(configPath, JSON.stringify({ platforms }))
  assert.deepEqual(await pairingView(storage, configPath), { status: 'pending' })
  save([])
  assert.deepEqual(await pairingView(storage, configPath), { status: 'setup' })
  save([{ platform: 'HarvestPod', _bridge: { username: 'invalid' } }])
  assert.deepEqual(await pairingView(storage, configPath), { status: 'setup' })
  const username = mac()
  save([{ platform: 'homebridge-harvest-pod.HarvestPod', _bridge: { username } }])
  assert.deepEqual(await pairingView(storage, configPath), { status: 'pending' })
  mkdirSync(join(storage, 'persist'))
  const accessoryPath = join(storage, 'persist', `AccessoryInfo.${username.replaceAll(':', '')}.json`)
  const pin = pinFormat(String(randomInt(10_000_000, 98_765_432)))
  const accessory = { pincode: pin, category: 2, setupID: 'TEST' }
  for (const missing of [{ pincode: undefined }, { category: 1 }, { setupID: 'bad' }, { setupID: undefined }]) {
    writeFileSync(accessoryPath, JSON.stringify({ ...accessory, ...missing }), { mode: 0o600 })
    assert.deepEqual(await pairingView(storage, configPath), { status: 'pending' })
  }
  writeFileSync(accessoryPath, JSON.stringify(accessory), { mode: 0o600 })
  const ready = await pairingView(storage, configPath)
  assert.equal(ready.status, 'ready')
  assert.ok(ready.fallback === pin && ready.image.startsWith('data:image/png;base64,'))
  // Even an incomplete persisted setup payload must never offer to pair again.
  const paired = JSON.stringify({ pairedClients: { fixture: {} } })
  writeFileSync(accessoryPath, paired, { mode: 0o600 })
  assert.deepEqual(await pairingView(storage, configPath), { status: 'paired' })
  assert.equal(readFileSync(accessoryPath, 'utf8'), paired)
})

test('a disposable Homebridge child pairs, keeps IDs across restart and reinstall, faults stale, recovers, and rolls back a logger source change', { timeout: testTimeout(65_000) }, async (t) => {
  const base = scratch(t)
  const storage = join(base, 'storage')
  const plugins = join(base, 'plugins')
  const reinstalled = join(base, 'reinstalled')
  mkdirSync(storage)
  const released = process.env.HARVEST_UPGRADE_SOURCE
  if (released) cpSync(released, join(plugins, 'homebridge-harvest-pod'), { recursive: true })
  else stagePackage(join(plugins, 'homebridge-harvest-pod'))
  const loopback = Object.entries(networkInterfaces()).find(([, addresses]) =>
    addresses.some(({ address }) => address === '127.0.0.1'))[0]
  const observation = Date.now()
  const logger = loggerFixture(t, { directory: base, rows: [{
    time: observation, charge: 25, gallons: 54.5, call: 'Heat Stage 2', draw: 1.4, power: 720, circulation: 3,
  }] })
  const username = mac()
  const pairingPort = await port()
  const listenerPort = await port()
  const ownerKey = randomBytes(24).toString('hex')
  const householdKeys = openHouseholdKeys(storage)
  const householdKey = householdKeys.generate('Shortcut').key
  householdKeys.close()
  const tankStatus = async (key) => {
    const response = await fetch(`http://127.0.0.1:${listenerPort}/tank.json`, {
      headers: { Authorization: 'Bearer ' + key },
    })
    await response.arrayBuffer()
    return response.status
  }
  const pin = pinFormat(String(randomInt(10_000_000, 98_765_432)))
  const configPath = join(storage, 'config.json')
  writeFileSync(configPath, JSON.stringify({
    bridge: { name: 'Harvest Test Parent', username: mac(), port: await port(), pin, bind: [loopback] },
    platforms: [{ platform: 'HarvestPod', name: 'Harvest Pod', dbPath: logger.path,
      listenerEnabled: true, listenerPort, agentToken: ownerKey,
      _bridge: { username, port: pairingPort, pin, name: 'Harvest Test Child' } }],
  }), { mode: 0o600 })

  const first = await startBridge(t, storage, plugins, pairingPort, 'poll_success')
  assert.equal(await tankStatus(ownerKey), 200)
  assert.equal(await tankStatus(householdKey), 200)
  const proof = await setupView(configPath, JSON.parse(readFileSync(configPath)).platforms[0])
  assert.equal(proof.saved, true)
  assert.equal(proof.reading?.childBridge, true)
  assert.equal(proof.reading.firstFreshAt, new Date(observation).toISOString())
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
  const database = await stage('first paired accessory read', () => client.getAccessories())
  const initial = directoryMap(database)
  assert.deepEqual(Object.keys(initial), names)
  assert.equal(database.accessories.length, names.length + 1)
  const configuredNames = names.map(name => {
    const serviceName = serviceNames[legacyNames.indexOf(name)]
    const { aid, service } = initial[name]
    const primary = servicesAt(database, aid).find(({ iid }) => iid === service)
    assert.equal(primary.primary, true)
    assert.equal(characteristic(primary, '23').value, serviceName)
    const configured = characteristic(primary, 'E3')
    assert.equal(configured.value, serviceName)
    return id({ aid, iid: configured.iid })
  })
  const battery = id(initial['Thermal Battery'])
  const tank = initial['Tank Temp']
  const secondaryBattery = servicesAt(database, tank.aid).find(({ type }) => short(type) === '96')
  assert.equal(secondaryBattery.primary, undefined)
  assert.equal(characteristic(secondaryBattery, '23').value, 'Stored Heat')
  assert.deepEqual(characteristic(secondaryBattery, '23').perms, ['pr'])
  const batteryLevels = [battery, id({ aid: tank.aid, iid: characteristic(secondaryBattery, '68').iid })]
  for (const service of [servicesAt(database, initial['Thermal Battery'].aid).find(({ type }) => short(type) === '96'), secondaryBattery]) {
    const level = characteristic(service, '68')
    assert.deepEqual({ format: level.format, unit: level.unit, min: level.minValue, max: level.maxValue, step: level.minStep },
      { format: 'uint8', unit: 'percentage', min: 0, max: 100, step: 1 })
    assert.deepEqual([...level.perms].sort(), ['ev', 'pr'])
    assert.equal(characteristic(service, '8F').value, 0) // The pump is running while the house calls for heat.
    assert.equal(characteristic(service, '79').value, 1) // Below 25% even though the tile rounds up.
  }
  const readBatteryLevels = async (controller) =>
    (await controller.getCharacteristics(batteryLevels)).characteristics.map(({ value }) => value)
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
  assert.deepEqual(await stage('fresh fault flags', () => readFaults(client)), [0, 0, 0, 0])
  assert.deepEqual(await stage('battery reads', () => readBatteryLevels(client)), [25, 25])
  assert.equal((await stage('valve read', () => client.getCharacteristics([waterFlow]))).characteristics[0].value, 1)
  const observed = await stage('temperature and heat-call read', () =>
    client.getCharacteristics(['Tank Temp', 'Heat Call'].map((name) => id(initial[name]))))
  const measured = Object.fromEntries(observed.characteristics.map(row => [id(row), row]))
  assert.equal(measured[id(initial['Tank Temp'])].value, 59)
  assert.equal(measured[id(initial['Heat Call'])].value, 1)
  await stage('status switch write', () => client.setCharacteristics({ [heatPump]: false }))
  assert.equal((await stage('status switch readback', () => client.getCharacteristics([heatPump]))).characteristics[0].value, 1)
  await stage('owner service rename', () => client.setCharacteristics({ [configuredNames[1]]: 'Storage Probe' }))
  assert.ok(first.logs().includes('"event":"startup"'))
  await client.close()
  const snapshotRoot = join(storage, 'homebridge-harvest-pod')
  assert.equal(readdirSync(snapshotRoot).length, 1)
  await stage('first bridge shutdown', first.stop)
  assert.deepEqual(readdirSync(snapshotRoot), [])

  const rotatedOwnerKey = randomBytes(24).toString('hex')
  const rotatedConfig = JSON.parse(readFileSync(configPath))
  const ask = async (name, args) => {
    const response = await fetch(`http://127.0.0.1:${listenerPort}/mcp`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + rotatedOwnerKey, 'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    })
    assert.equal(response.status, 200)
    const { result } = await response.json()
    assert.equal(result.isError, false)
    return result.structuredContent
  }
  const historyRange = () => ({
    from: new Date(observation - 35 * 60_000).toISOString(),
    to: new Date(Date.now() + 1).toISOString(),
  })
  rotatedConfig.platforms[0].agentToken = rotatedOwnerKey
  writeFileSync(configPath, JSON.stringify(rotatedConfig), { mode: 0o600 })
  const restart = await startBridge(t, storage, plugins, pairingPort, 'poll_success')
  assert.equal(await tankStatus(ownerKey), 401)
  assert.equal(await tankStatus(rotatedOwnerKey), 200)
  assert.equal(await tankStatus(householdKey), 200)
  const restored = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => restored.close())
  assert.deepEqual(directoryMap(await stage('read after restart', () => restored.getAccessories())), initial)
  assert.equal((await stage('owner name after restart', () => restored.getCharacteristics([configuredNames[1]])))
    .characteristics[0].value, 'Storage Probe')
  assert.deepEqual(await stage('battery reads after restart', () => readBatteryLevels(restored)), [25, 25])
  assert.equal((await pairingView(storage, configPath)).status, 'paired')
  await restored.close()
  await stage('restarted bridge shutdown', restart.stop)

  // The child's disposable storage holds generated HAP pairing material.
  const stale = loggerFixture(t, { rows: [{ time: observation - 31 * 60_000 }] })
  const pluginConfig = JSON.parse(readFileSync(configPath))
  pluginConfig.platforms[0].dbPath = stale.path
  writeFileSync(configPath, JSON.stringify(pluginConfig), { mode: 0o600 })
  stagePackage(join(reinstalled, 'homebridge-harvest-pod'))
  const second = await startBridge(t, storage, reinstalled, pairingPort, 'stale_fault')
  const afterInstall = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => afterInstall.close())
  assert.deepEqual(directoryMap(await stage('read after reinstall', () => afterInstall.getAccessories())), initial)
  const rejected = await stage('stale characteristic read', () =>
    afterInstall.getCharacteristics([...Object.values(initial).map(id), batteryLevels[1]]))
  assert.equal(rejected.characteristics.length, 6)
  assert.ok(rejected.characteristics.every(({ status }) => status === -70402))
  assert.deepEqual(await stage('stale fault flags', () => readFaults(afterInstall)), [1, 1, 1, 1])
  stale.write({ time: Date.now(), charge: 44, power: 0 })
  await afterInstall.close()
  await stage('reinstalled bridge shutdown', second.stop)
  const recovered = await startBridge(t, storage, reinstalled, pairingPort, 'poll_success')
  const afterRecovery = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => afterRecovery.close())
  assert.deepEqual(directoryMap(await stage('candidate source identity', () => afterRecovery.getAccessories())), initial)
  assert.deepEqual(await stage('recovered battery reads', () => readBatteryLevels(afterRecovery)), [44, 44])
  assert.deepEqual(await stage('recovered fault flags', () => readFaults(afterRecovery)), [0, 0, 0, 0])
  const candidateHistory = await ask('flow_events', historyRange())
  assert.equal(candidateHistory.samples, 2)
  assert.equal(candidateHistory.events.length, 0)
  await afterRecovery.close()
  await stage('recovered bridge shutdown', recovered.stop)
  // Rehearse a compatible logger-db rollback using the original source and
  // unchanged paired storage. Keep both archives and all owner access keys.
  const candidateArchive = readFileSync(stale.path)
  const rolledBackAt = Date.now()
  logger.write({ time: rolledBackAt, charge: 51, power: 0, draw: 0 })
  const originalArchive = readFileSync(logger.path)
  writeFileSync(configPath, JSON.stringify(rotatedConfig), { mode: 0o600 })
  const rollback = await startBridge(t, storage, reinstalled, pairingPort, 'poll_success')
  const afterRollback = new HttpClient(username, '127.0.0.1', pairingPort, identity)
  t.after(() => afterRollback.close())
  assert.deepEqual(directoryMap(await stage('rollback paired identity', () => afterRollback.getAccessories())), initial)
  assert.equal((await stage('rollback owner name', () => afterRollback.getCharacteristics([configuredNames[1]])))
    .characteristics[0].value, 'Storage Probe')
  assert.deepEqual(await stage('rollback batteries', () => readBatteryLevels(afterRollback)), [51, 51])
  assert.deepEqual(await stage('rollback faults', () => readFaults(afterRollback)), [0, 0, 0, 0])
  assert.deepEqual((await stage('rollback measured states', () => afterRollback.getCharacteristics([waterFlow, heatPump])))
    .characteristics.map(({ value }) => value), [0, 0])
  assert.equal((await pairingView(storage, configPath)).status, 'paired')
  const rollbackProof = await setupView(configPath, rotatedConfig.platforms[0])
  assert.equal(rollbackProof.saved, true)
  assert.equal(rollbackProof.reading.meta.status, 'fresh')
  assert.equal(rollbackProof.reading.meta.observedAt, new Date(rolledBackAt).toISOString())
  assert.equal(await tankStatus(ownerKey), 401)
  assert.equal(await tankStatus(rotatedOwnerKey), 200)
  assert.equal(await tankStatus(householdKey), 200)
  assert.equal((await ask('tank_state', {})).percent, 51)
  const rollbackHistory = await ask('flow_events', historyRange())
  assert.equal(rollbackHistory.samples, 2)
  assert.equal(rollbackHistory.events.length, 1)
  await afterRollback.close()
  await stage('rollback shutdown', rollback.stop)
  assert.deepEqual(readFileSync(logger.path), originalArchive)
  assert.deepEqual(readFileSync(stale.path), candidateArchive)
  assert.ok(![first, restart, second, recovered, rollback].some((run) => run.logs().split('\n')
    .filter((line) => line.includes('"event":')).some((line) => line.includes(pin))))
})

test('a missing Homebridge snapshot directory faults the tank and identifies the storage problem', {
  timeout: testTimeout(10_000),
}, async (t) => {
  const { path } = loggerFixture(t, { rows: [{ time: Date.now() }] })
  const direct = await transportFor({ dbPath: path }).latest()
  assert.equal(direct.TankTemp.fahrenheit, 138.2)

  const missing = join(scratch(t), 'missing')
  const api = new HomebridgeAPI()
  t.mock.method(api.user, 'storagePath', () => missing)
  const created = once(api, 'registerPlatformAccessories')
  const log = { warn(line) {
    const event = JSON.parse(line)
    api.emit(event.event, event)
  } }
  const platform = new HarvestPodPlatform(log, { dbPath: path }, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  const cleanup = once(api, 'snapshot_cleanup_failed')
  const poll = once(api, 'poll_failure')
  api.emit('didFinishLaunching')

  assert.deepEqual((await cleanup)[0], {
    level: 'warn', event: 'snapshot_cleanup_failed', code: 'read_failed', message: 'The telemetry read failed.',
  })
  const [failure] = await poll
  assert.partialDeepStrictEqual(failure, { source: 'logger-db', status: 'unavailable' })
  assert.ok(!JSON.stringify(failure).includes(missing))
  const [accessories] = await created
  const { Characteristic, Service, HAPStatus } = api.hap
  const tank = accessories.find(item => item.displayName === 'Tank Temp').getService(Service.TemperatureSensor)
  assert.equal(await tank.getCharacteristic(Characteristic.StatusFault).handleGetRequest(), 1)
  await assert.rejects(tank.getCharacteristic(Characteristic.CurrentTemperature).handleGetRequest(),
    status => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE)
  assert.equal(failure.message, 'The Homebridge storage directory for logger snapshots could not be found.')
  assert.equal(failure.code, 'storage_unavailable')
})

test('a logger outage faults HomeKit reads and writes, then measured values return without restarting', async (t) => {
  const { Accessory, Characteristic, Service, HAPStatus } = hapNodeJs
  const directory = scratch(t)
  const dbPath = join(directory, 'fixture.db')
  const accessories = []
  const events = []
  const api = Object.assign(new EventEmitter(), {
    hap: hapNodeJs, platformAccessory: Accessory, user: { storagePath: () => directory },
    registerPlatformAccessories(_plugin, _platform, created) { accessories.push(...created) },
    updatePlatformAccessories() {},
  })
  const log = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, line => {
    const entry = JSON.parse(line)
    events.push(entry)
    api.emit(entry.event, entry)
  }]))
  // Advance the real platform poller without waiting for the retry delay.
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const platform = new HarvestPodPlatform(log, { dbPath, pollIntervalSeconds: 5, listenerEnabled: true }, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  const failed = once(api, 'poll_failure')
  api.emit('didFinishLaunching')
  const [failure] = await failed
  await nextTurn()
  assert.ok(events.some(entry => entry.event === 'local_server_setup_required'))
  assert.partialDeepStrictEqual(failure, {
    code: 'logger_unavailable', message: 'The logger database could not be found.',
  })
  const service = (name, type) => accessories.find(item => item.displayName === name).getService(type)
  const pump = service('Heat Pump', Service.Switch)
  const on = pump.getCharacteristic(Characteristic.On)
  const fault = pump.getCharacteristic(Characteristic.StatusFault)
  const offline = status => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE
  assert.equal(await fault.handleGetRequest(), Characteristic.StatusFault.GENERAL_FAULT)
  await assert.rejects(on.handleGetRequest(), offline)
  await assert.rejects(on.handleSetRequest(true), offline)

  loggerFixture(t, { directory, rows: [{ time: Date.now(), power: 800, tank: 140, mixed: null, charge: 20 }] })
  const success = once(api, 'poll_success')
  t.mock.timers.tick(600_000)
  await success
  await nextTurn()
  assert.equal(await fault.handleGetRequest(), Characteristic.StatusFault.NO_FAULT)
  assert.equal(await on.handleGetRequest(), true)
  await on.handleSetRequest(false)
  await nextTurn()
  assert.equal(on.value, true)
  const tank = service('Tank Temp', Service.TemperatureSensor)
  assert.equal(await tank.getCharacteristic(Characteristic.CurrentTemperature).handleGetRequest(), 60)
  const battery = service('Tank Temp', Service.Battery)
  assert.equal(await battery.getCharacteristic(Characteristic.BatteryLevel).handleGetRequest(), 20)
  assert.equal(await battery.getCharacteristic(Characteristic.StatusLowBattery).handleGetRequest(), 1)
  assert.equal(accessories.some(item => item.displayName === 'Hot Water Temp'), false)
})


test('the registered platform restores its cached accessory and serves the same logger reading locally', async t => {
  const storage = scratch(t)
  const { path } = loggerFixture(t, { rows: [{ time: Date.now(), charge: 41, gallons: 90 }] })
  const api = new HomebridgeAPI()
  t.mock.method(api.user, 'storagePath', () => storage)
  const registration = once(api, 'registerPlatform')
  register(api)
  const [name, Platform, plugin] = await registration
  assert.equal(name, 'HarvestPod')
  assert.equal(plugin, 'homebridge-harvest-pod')
  const cached = new api.platformAccessory('Fixture Tank', api.hap.uuid.generate(`${plugin}:tankTemperature`))
  const probe = cached.addService(api.hap.Service.TemperatureSensor, 'Fixture Probe')
  const restored = once(api, 'updatePlatformAccessories')
  const created = once(api, 'registerPlatformAccessories')
  const polled = Promise.withResolvers()
  const events = []
  const log = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, line => {
    const event = JSON.parse(line)
    events.push(event)
    if (event.event === 'poll_success') polled.resolve()
  }]))
  const config = { dbPath: path, listenerEnabled: true, listenerPort: await port(), agentToken: randomBytes(24).toString('hex') }
  const platform = new Platform(log, config, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  platform.configureAccessory(cached)
  let connectorCalled = false
  platform.start({}, () => { connectorCalled = true })
  assert.equal(connectorCalled, false)
  assert.ok(events.some(({ event }) => event === 'remote_pilot_denied'))
  assert.deepEqual((await restored)[0], [cached])
  assert.equal((await created)[0].length, names.length - 1)
  assert.equal(cached.getService(api.hap.Service.TemperatureSensor), probe)
  await polled.promise
  const response = await fetch(`http://127.0.0.1:${config.listenerPort}/tank.json`, {
    headers: { Authorization: 'Bearer ' + config.agentToken },
  })
  assert.equal(response.status, 200)
  assert.partialDeepStrictEqual(await response.json(), { source: 'logger-db', status: 'fresh', tank_charge_pct: 41.1, tank_gal: 90 })
  assert.equal(await probe.getCharacteristic(api.hap.Characteristic.CurrentTemperature).handleGetRequest(), 59)
})

test('installed paired child follows WAL commits and recovers missing T4 without restarting', { timeout: testTimeout(55_000) }, async t => {
  const base = scratch(t)
  const storage = join(base, 'storage')
  const plugins = join(base, 'plugins')
  const staged = join(base, 'staged')
  mkdirSync(storage)
  stagePackage(staged)
  const [receipt] = JSON.parse(execFileSync('npm', ['pack', staged, '--ignore-scripts', '--json',
    '--pack-destination', base, '--cache', join(base, 'npm')], { encoding: 'utf8' }))
  const installed = join(plugins, 'homebridge-harvest-pod')
  mkdirSync(installed, { recursive: true })
  execFileSync('tar', ['-xzf', join(base, receipt.filename), '--strip-components=1', '-C', installed])
  const schema = JSON.parse(readFileSync(join(installed, 'config.schema.json')))
  const connection = schema.layout.find(item => item.title === 'Connect to your Pod')
  const help = schema.layout.find(item => item.title === 'Advanced').items.find(item => item.title === 'Connection help')
  const hostVisible = (section, model) => Function('model', section.items.find(item => item.key === 'host').condition.functionBody)(model)
  assert.equal(hostVisible(connection, {}), true)
  assert.equal(hostVisible(help, { dbPath: '/example.db' }), true)
  assert.ok(!schema.required?.includes('host'))

  // Drive only the installed poller's five-minute timer. Homebridge, HAP
  // and HTTP retain their real timers. Each tick comes after the commit.
  const clockFile = join(base, 'clock')
  const preload = join(base, 'poll-clock.cjs')
  const start = Date.UTC(2026, 0, 1, 12)
  let clock = start
  writeFileSync(clockFile, String(clock))
  writeFileSync(preload, `
    const fs = require('node:fs')
    const file = process.env.HARVEST_TEST_CLOCK
    const read = () => Number(fs.readFileSync(file, 'utf8'))
    const timer = global.setTimeout
    global.setTimeout = (callback, delay, ...args) => {
      if (delay !== 300000 || callback.name !== 'poll') return timer(callback, delay, ...args)
      const due = read() + delay
      const handle = setInterval(() => {
        if (read() >= due) {
          clearInterval(handle)
          callback()
        }
      }, 20)
      return handle
    }
    Date.now = read
  `)
  const { pod, host } = await fake(t, { now: () => clock })
  pod.observe({ TS: start - 20 * 60_000, SOC: 110, T4: 149, T1: 122, T10: 104 })
  const logger = loggerFixture(t, { rows: [{ time: start, gallons: 90, tank: 140, supply: 122, mixed: 104 }] })
  const writer = new DatabaseSync(logger.path)
  t.after(() => writer.close())
  writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0')
  const username = mac()
  const pairingPort = await port()
  const listenerPort = await port()
  const agentToken = randomBytes(24).toString('hex')
  const pin = pinFormat(String(randomInt(10_000_000, 98_765_432)))
  const loopback = Object.keys(networkInterfaces()).find(name => networkInterfaces()[name].some(a => a.address === '127.0.0.1'))
  writeFileSync(join(storage, 'config.json'), JSON.stringify({
    bridge: { name: 'Harvest Test Parent', username: mac(), port: await port(), pin, bind: [loopback] },
    platforms: [{ platform: 'HarvestPod', name: 'Harvest Pod', transport: 'logger-db', dbPath: logger.path, host,
      listenerEnabled: true, listenerPort, agentToken, _bridge: { username, port: pairingPort, pin, name: 'Harvest Test Child' } }],
  }), { mode: 0o600 })
  const child = await startBridge(t, storage, plugins, pairingPort, 'poll_success', {
    NODE_OPTIONS: '--require=' + preload, HARVEST_TEST_CLOCK: clockFile,
  })
  const client = new HttpClient(username, '127.0.0.1', pairingPort)
  t.after(() => client.close())
  const challenge = await stage('installed child pairing', () => client.startPairing(0))
  await stage('installed child confirmation', () => client.finishPairing(challenge, pin))
  const initial = directoryMap(await client.getAccessories())
  const headers = { Authorization: 'Bearer ' + agentToken }
  const read = async (path, params) => {
    const response = await fetch('http://127.0.0.1:' + listenerPort + path, params ? {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params }),
    } : { headers })
    assert.equal(response.status, 200)
    const body = await response.json()
    return params ? body.result.structuredContent : body
  }
  const head = () => writer.prepare('SELECT timestamp, tank_gal FROM pod_status ORDER BY rowid DESC LIMIT 1').get()
  const check = async (time, gallons, percent, fahrenheit, samples) => {
    assert.partialDeepStrictEqual(head(), { timestamp: iso(time), tank_gal: gallons })
    const state = await read('/state.json')
    const siri = await read('/tank.json')
    const tank = await read('/mcp', { name: 'tank_state', arguments: {} })
    const sentence = await read('/sentence')
    const lag = (time - Date.parse(state.meta.observedAt)) / 1000
    assert.equal(lag, 0, `Committed logger head leads the paired child by ${lag} seconds`)
    assert.partialDeepStrictEqual(tank, { source: 'logger-db', observedAt: iso(time), equivalentGallons: gallons,
      percent, tank_temp_f: fahrenheit, ageSeconds: (clock - time) / 1000 })
    assert.partialDeepStrictEqual(siri, { observed_at: iso(time), tank_gal: gallons, tank_charge_pct: percent,
      tank_temp_f: fahrenheit, sentence: tank.sentence })
    assert.equal(sentence.sentence, tank.sentence)
    const history = await read('/mcp', { name: 'flow_events', arguments: { from: iso(start), to: iso(time + 1) } })
    assert.equal(history.samples, samples)
    const probe = initial['Tank Temp']
    const readHap = async key => (await client.getCharacteristics([key])).characteristics[0]
    const battery = await readHap(id(initial['Thermal Battery']))
    const temperature = await readHap(id(probe))
    const fault = await readHap(id({ aid: probe.aid, iid: probe.faultIid }))
    assert.equal(battery.value, Math.round(percent))
    if (fahrenheit === null) {
      assert.equal(temperature.status, -70402)
      assert.equal(fault.value, 1)
      assert.match(tank.sentence, /did not include the tank-top temperature/)
    } else {
      assert.equal(temperature.value, (fahrenheit - 32) * 5 / 9)
      assert.equal(fault.value, 0)
      assert.match(tank.sentence, new RegExp('tank top is ' + fahrenheit + ' degrees Fahrenheit'))
    }
    return state
  }
  const tick = async () => {
    const polls = () => child.logs().split('"event":"poll_success"').length
    const prior = polls()
    clock += 300_000
    writeFileSync(clockFile + '.next', String(clock))
    renameSync(clockFile + '.next', clockFile)
    await waitUntil(() => polls() > prior, 'The installed child did not finish its scheduled poll.', child.alive)
  }
  await check(start, 90, 41.1, 140, 1)
  // Advance the writer by two five-minute samples, then hold it fixed.
  const first = clock + 300_000
  logger.write({ time: first, gallons: 100, tank: 131, supply: 122, mixed: 104 }, writer)
  await tick()
  await check(first, 100, 45.7, 131, 2)
  writer.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  logger.write({ time: first + 300_000, gallons: 110, tank: 149, supply: 122, mixed: 104 }, writer)
  await tick()
  await check(first + 300_000, 110, 50.3, 149, 3)
  await tick()
  await check(first + 300_000, 110, 50.3, 149, 3)
  logger.write({ time: clock + 300_000, gallons: 110, tank: undefined, supply: 122, mixed: 104 }, writer)
  await tick()
  await check(clock, 110, 50.3, null, 4)
  pod.observe({ TS: clock + 240_000, SOC: 110, T4: 149, T1: 122, T10: 104 })
  logger.write({ time: clock + 300_000, gallons: 110, tank: undefined, supply: 122, mixed: 104 }, writer)
  await tick()
  const recovered = await check(clock, 110, 50.3, 149, 5)
  assert.deepEqual(recovered.observation.temperatureSupplement, { source: 'native', observedAt: iso(clock - 60_000), deltaSeconds: 60 })
  assert.match(recovered.answers.tank_state.sentence, /paired.*Pod/i)
  assert.doesNotMatch(recovered.answers.tank_state.sentence, /did not include/)
  assert.deepEqual(directoryMap(await client.getAccessories()), initial)
  assert.equal(child.logs().split('"event":"startup"').length, 2)
})
