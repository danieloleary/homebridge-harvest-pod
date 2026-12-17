import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

test('the installed tarball registers Homebridge and reads logger history using its packaged worker', async (t) => {
  const prefix = resolve(process.argv[2])
  const require = createRequire(join(prefix, 'package.json'))
  const entry = pathToFileURL(require.resolve('homebridge-harvest-pod'))
  const { default: register } = await import(entry)
  let platform
  register({
    registerPlatform(plugin, name, constructor) {
      assert.equal(plugin, 'homebridge-harvest-pod')
      assert.equal(name, 'HarvestPod')
      platform = constructor
    },
  })
  assert.equal(typeof platform, 'function')
  const { podState, transportFor } = await import(new URL('../core/index.mjs', entry))
  const { askTools, toolDefinitions } = await import(new URL('../mcp/index.mjs', entry))
  assert.equal(toolDefinitions.length, 15)

  const storagePath = scratch(t)
  const { path, write } = loggerFixture(t)
  const writer = new DatabaseSync(path)
  t.after(() => writer.close())
  writer.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;')
  const time = fixtureTime + 300_000
  write({ time, charge: 0, gallons: 0, draw: 0, mixed: null }, writer)
  const transport = transportFor({ dbPath: path }, { storagePath, retainSnapshot: true })
  t.after(() => transport.close())
  const state = podState(transport, { now: () => time })
  assert.equal((await state.refresh()).meta.status, 'fresh')
  const ask = askTools(state)
  assert.equal((await ask('tank_state')).percent, 0)
  assert.equal((await ask('hot_water_now')).temperatureF, null)
  assert.equal((await ask('flow_events', { from: iso(fixtureTime), to: iso(time + 1) })).samples, 2)
  const root = join(storagePath, 'homebridge-harvest-pod')
  const [owner] = readdirSync(root)
  assert.ok(existsSync(join(root, owner, 'logger.db-shm')))
  assert.notEqual(dirname(path), root)
  await transport.close()
  assert.deepEqual(readdirSync(root), [])

  const native = transportFor({ host: 'pod.local' }, {
    storagePath, retainSnapshot: true,
    request: async (url) => url.pathname === '/api/installer-data'
      ? Response.json({ data: { snapshot: { TS: time, SOC: 0, DF1: 0 } } }) : new Response(null, { status: 204 }),
  })
  t.after(() => native.close())
  const nativeState = podState(native, { now: () => time })
  assert.equal((await nativeState.refresh()).observation.WaterFlow.gallonsPerMinute, 0)
  await native.close()
  assert.ok(readdirSync(root).some(name => /^native-[a-f0-9]{64}\.db$/.test(name)))
  assert.ok(existsSync(join(root, 'spacing.db')))
  t.diagnostic(process.platform + ' ' + process.arch + ' ' + process.version)
})
