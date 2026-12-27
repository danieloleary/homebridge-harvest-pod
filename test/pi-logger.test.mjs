import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs, { chmodSync, existsSync, readdirSync, readFileSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate as turn } from 'node:timers/promises'
import test from 'node:test'
import { Worker } from 'node:worker_threads'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { loggerTransport } from '../packages/core/logger-db.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { HISTORY_BATCH_SIZE, HISTORY_MAX_ROWS, nativeHistory } from '../packages/core/native-history.mjs'
import { previewHandler } from '../packages/homebridge/homebridge-ui/reads.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fixtureTime, iso, loggerFixture, repo, scratch } from './support.mjs'

const day = 86_400_000
const step = 300_000
const sample = (time, draw = 0) => mapNative({ snapshot: { TS: time, SOC: 0, DF1: draw, P1: 0 } })
const pluginPath = (storage) => join(storage, 'homebridge-harvest-pod')

test('native history records a day in 24 batches and applies age and row caps', (t) => {
  const storage = scratch(t)
  const history = nativeHistory(storage, 'pod.local')
  let writes = 0
  for (let index = 0; index < 288; index++) {
    const time = fixtureTime + index * step
    const observation = sample(time)
    writes += history.record(observation, time)
    assert.equal(history.record(observation, time), 0)
    if (index < HISTORY_BATCH_SIZE - 1) assert.deepEqual(readdirSync(storage), [])
  }
  assert.equal(writes, 24)
  assert.equal(history.close(), 0)
  t.diagnostic('288 distinct observations and 288 repeats, 24 batched commits per simulated day')

  const [name] = readdirSync(pluginPath(storage))
  assert.match(name, /^native-[a-f0-9]{64}\.db$/)
  const path = join(pluginPath(storage), name)
  const connection = new DatabaseSync(path)
  assert.equal(connection.prepare('SELECT count(*) AS rows FROM observations').get().rows, 288)
  // Seed a backlog in one transaction to exercise pruning independently of
  // the five-minute rate at which the real platform can collect observations.
  connection.exec('BEGIN')
  const insert = connection.prepare('INSERT OR REPLACE INTO observations VALUES (?, ?)')
  for (let index = 0; index <= HISTORY_MAX_ROWS; index++) {
    const time = fixtureTime + index * 1000
    insert.run(time, JSON.stringify(sample(time)))
  }
  insert.run(fixtureTime - 31 * day, JSON.stringify(sample(fixtureTime - 31 * day)))
  connection.exec('COMMIT')
  connection.close()

  const reopened = nativeHistory(storage, 'pod.local')
  const cutoff = fixtureTime + day
  assert.equal(reopened.record(sample(cutoff, null), cutoff), 0)
  assert.equal(reopened.close(), 1)
  const checked = new DatabaseSync(path, { readOnly: true })
  try {
    const { rows, oldest } = checked.prepare('SELECT count(*) AS rows, min(time) AS oldest FROM observations').get()
    assert.equal(rows, HISTORY_MAX_ROWS)
    assert.ok(oldest > cutoff - 31 * day)
    assert.equal(checked.prepare('SELECT count(*) AS rows FROM observations WHERE time = ?').get(fixtureTime - 31 * day).rows, 0)
    assert.equal(JSON.parse(checked.prepare('SELECT sample FROM observations WHERE time = ?').get(cutoff).sample).WaterFlow.gallonsPerMinute, null)
  } finally {
    checked.close()
  }
  assert.ok(statSync(path).size <= 16 * 1024 * 1024)
  assert.deepEqual(readdirSync(pluginPath(storage)), [name])
})

test('native history merges pending corrections, flushes at an hour, and withholds reads without safe spacing storage', async (t) => {
  const storagePath = scratch(t)
  let time = fixtureTime
  let data = { TS: time, SOC: 0, DF1: 0, P1: 0 }
  const request = async (url) => url.pathname === '/api/installer-data'
    ? Response.json({ data: { snapshot: data } }) : new Response(null, { status: 204 })
  const options = { retainSnapshot: true, storagePath, request, now: () => time }
  let transport = transportFor({ host: 'pod.local' }, options)
  t.after(() => transport.close())
  const state = podState(transport, { now: () => time })
  assert.equal((await state.refresh()).observation.WaterFlow.gallonsPerMinute, 0)
  time += step
  data = { ...data, DF1: null }
  await state.refresh()
  const from = iso(fixtureTime)
  const to = iso(fixtureTime + day)
  assert.equal((await askTools(state)('flow_events', { from, to })).samples, 0)
  assert.equal((await askTools(state)('heat_pump_state', { from, to })).runtime, null)
  time += FRESHNESS_MS + 1
  assert.equal((await state.refresh()).meta.status, 'stale')
  time = fixtureTime + 3_600_000
  data = { ...data, TS: time, DF1: 0 }
  await state.refresh()
  const historyFiles = readdirSync(pluginPath(storagePath)).filter(name => name.startsWith('native-'))
  assert.equal(historyFiles.length, 1)
  await transport.close()

  // A restored backup can have broader permissions than the original.
  const databases = ['spacing.db', ...historyFiles].map(name => join(pluginPath(storagePath), name))
  for (const path of databases) {
    assert.equal(statSync(path).mode & 0o777, 0o600)
    chmodSync(path, 0o644)
  }
  transport = transportFor({ host: 'pod.local' }, options)
  await transport.latest()
  const rows = await transport.history(from, to)
  for (const path of databases) assert.equal(statSync(path).mode & 0o777, 0o600)
  assert.deepEqual(rows.map((row) => row.WaterFlow.gallonsPerMinute), [null, 0])
  assert.equal(rows.at(-1).ThermalBattery.equivalentGallons, 0)
  assert.equal(rows.at(-1).HotWaterTemp.fahrenheit, null)
  assert.deepEqual(await transport.history(iso(time + 1), to), [])
  await transport.close()
  await assert.rejects(transport.history(from, to), { code: 'history_unavailable' })

  const blocked = scratch(t)
  const outside = scratch(t)
  symlinkSync(outside, pluginPath(blocked), 'dir')
  transport = transportFor({ host: 'pod.local' }, { ...options, storagePath: blocked })
  const live = podState(transport, { now: () => time })
  assert.equal((await live.refresh()).failure.code, 'storage_unavailable')
  await transport.close()

  // A history-only failure must still leave the coordinated live read usable.
  const partial = scratch(t)
  fs.mkdirSync(pluginPath(partial))
  symlinkSync(outside, join(pluginPath(partial), historyFiles[0]), 'dir')
  const events = []
  transport = transportFor({ host: 'pod.local' }, { ...options, storagePath: partial })
  const active = podState(transport, { now: () => time, onEvent: (_, event) => events.push(event) })
  for (const advance of [0, 3_600_000, step]) {
    time += advance
    data = { ...data, TS: time }
    assert.equal((await active.refresh()).meta.status, 'fresh')
  }
  assert.deepEqual(events.filter(event => event === 'history_write_failed'), ['history_write_failed'])
  await assert.rejects(transport.close())
  assert.deepEqual(readdirSync(outside), [])
})

test('a killed snapshot owner is reaped on startup while a live sibling and unrelated data survive', async (t) => {
  const storagePath = scratch(t)
  const tmp = scratch(t)
  const { path } = loggerFixture(t)
  const start = async () => {
    const child = spawn(process.execPath, ['test/fixtures/snapshot-owner.mjs', path, storagePath], {
      cwd: repo, stdio: ['ignore', 'ignore', 'inherit', 'ipc'], env: { ...process.env, TMPDIR: tmp },
    })
    const running = once(child, 'exit')
    t.after(async () => { child.kill(); await running })
    assert.equal(await Promise.race([once(child, 'message').then(([message]) => message), running]), 'ready')
    return { child, running }
  }
  const dead = await start()
  const live = await start()
  const root = pluginPath(storagePath)
  const leases = readdirSync(root)
  const lease = (pid) => leases.find((name) => name.startsWith('snapshot-' + pid + '-'))
  assert.equal(leases.length, 2)
  assert.ok(existsSync(join(root, lease(dead.child.pid), 'logger.db')))
  assert.deepEqual(readdirSync(tmp), [])
  writeFileSync(join(root, 'owner-file'), 'fixture')
  dead.child.kill('SIGKILL')
  await dead.running
  assert.ok(existsSync(join(root, lease(dead.child.pid))))

  const recovered = transportFor({ dbPath: path + '.missing' }, { storagePath, retainSnapshot: true })
  t.after(() => recovered.close())
  await recovered.recover()
  assert.deepEqual(readdirSync(root).sort(), ['owner-file', lease(live.child.pid)].sort())
  await assert.rejects(recovered.latest(), { code: 'logger_unavailable' })
  await recovered.close()
  live.child.send('close')
  assert.equal((await live.running)[0], 0)
  assert.deepEqual(readdirSync(root), ['owner-file'])
})

test('logger snapshot retries a disappearing source, discards a failed copy and recovers on the next poll', async t => {
  const { path, write } = loggerFixture(t)
  const storagePath = scratch(t)
  const transport = loggerTransport(path, { storagePath, retainSnapshot: true })
  t.after(transport.close)
  const { readSync } = fs
  let fault = 'ENOENT'
  t.mock.method(fs, 'readSync', (fd, buffer, offset, length, position) => {
    // Skip the two-byte SQLite header probe and interrupt the first copy block.
    if (position === 0 && fault) {
      const code = fault
      fault = null
      throw Object.assign(new Error('synthetic copy failure'), { code })
    }
    return readSync(fd, buffer, offset, length, position)
  })
  syncBuiltinESMExports()
  try {
    assert.equal((await transport.latest()).time, fixtureTime)
    assert.equal(fault, null)
    write({ time: fixtureTime + step, draw: 2 })
    fault = 'EIO'
    await assert.rejects(transport.latest(), { code: 'EIO' })
    assert.deepEqual(readdirSync(pluginPath(storagePath)), [])
    await assert.rejects(transport.history(iso(fixtureTime), iso(fixtureTime + step)), { code: 'logger_unavailable' })
    const recovered = await transport.latest()
    assert.equal(recovered.time, fixtureTime + step)
    assert.equal(recovered.WaterFlow.gallonsPerMinute, 2)
  } finally {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  }
})

test('a poll reuses unchanged snapshots and writes only changed pages across a logger day', async (t) => {
  const { path, write } = loggerFixture(t)
  const storagePath = scratch(t)
  const writer = new DatabaseSync(path)
  t.after(() => writer.close())
  writer.exec('CREATE TABLE padding (payload); INSERT INTO padding VALUES (zeroblob(1048576));')
  const transport = loggerTransport(path, { storagePath, retainSnapshot: true })
  t.after(transport.close)
  let snapshotWrites = 0
  let snapshotBytes = 0
  const opened = new Set()
  const { openSync, closeSync, writeSync } = fs
  t.mock.method(fs, 'openSync', (path, ...args) => {
    const fd = openSync(path, ...args)
    if (path.startsWith(pluginPath(storagePath))) opened.add(fd)
    return fd
  })
  t.mock.method(fs, 'closeSync', (fd) => { opened.delete(fd); closeSync(fd) })
  t.mock.method(fs, 'writeSync', (fd, ...args) => {
    const bytes = writeSync(fd, ...args)
    if (opened.has(fd)) {
      snapshotWrites++
      snapshotBytes += bytes
    }
    return bytes
  })
  syncBuiltinESMExports()
  try {
    assert.equal((await transport.latest()).time, fixtureTime)
    const cold = snapshotBytes
    assert.equal(cold, statSync(path).size)
    snapshotWrites = snapshotBytes = 0
    for (let index = 1; index <= 288; index++) {
      const time = fixtureTime + index * step
      write({ time, draw: index % 2 }, writer)
      assert.equal((await transport.latest()).time, time)
      const written = snapshotBytes
      assert.equal((await transport.latest()).time, time)
      assert.equal(snapshotBytes, written)
    }
    assert.ok(snapshotWrites <= 1600)
    assert.ok(snapshotBytes <= 6_553_600)
    t.diagnostic('Logger fixture cold snapshot ' + cold + ' bytes, then ' + snapshotWrites + ' write calls and ' + snapshotBytes + ' bytes per simulated day')
  } finally {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  }
  transport.close()
  assert.deepEqual(readdirSync(pluginPath(storagePath)), [])
})

test('WAL refresh and preview observe commits across checkpoint and truncation', async (t) => {
  const { path, write } = loggerFixture(t)
  const storagePath = scratch(t)
  const uiStorage = scratch(t)
  const writer = new DatabaseSync(path)
  t.after(() => writer.close())
  writer.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;')
  const transport = transportFor({ dbPath: path }, { storagePath, retainSnapshot: true })
  t.after(() => transport.close())
  for (const index of [1, 2, 3]) {
    const time = fixtureTime + index * step
    write({ time, draw: 0, mixed: null }, writer)
    const baseline = ['', '-wal', '-shm'].map(suffix => readFileSync(path + suffix))
    assert.equal((await transport.latest()).time, time)
    const result = await previewHandler(() => time, uiStorage)({ dbPath: path })
    assert.equal(result.observation.time, time)
    assert.equal(result.observation.HotWaterTemp.fahrenheit, null)
    assert.equal(result.observation.WaterFlow.gallonsPerMinute, 0)
    assert.deepEqual(readdirSync(pluginPath(uiStorage)), [])
    assert.deepEqual(['', '-wal', '-shm'].map(suffix => readFileSync(path + suffix)), baseline)
    if (index === 2) assert.equal(writer.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy, 0)
  }
  await transport.close()
  assert.deepEqual(readdirSync(pluginPath(storagePath)), [])
})

test('oversized snapshot input and shutdown during a read leave no scratch', async (t) => {
  const storagePath = scratch(t)
  const { path } = loggerFixture(t)
  const transport = transportFor({ dbPath: path }, { storagePath, retainSnapshot: true })
  const polling = assert.rejects(transport.latest(), { code: 'logger_unavailable' })
  await transport.close()
  await polling
  const large = transportFor({ dbPath: path }, { storagePath, retainSnapshot: true })
  t.after(() => large.close())
  truncateSync(path, 128 * 1024 * 1024 + 1)
  await assert.rejects(large.latest(), { code: 'history_limit' })
  await large.close()
  assert.deepEqual(readdirSync(pluginPath(storagePath)), [])
})

test('large logger copy and query let the Homebridge event loop turn', async (t) => {
  const { path } = loggerFixture(t, { protocol: false, rows: [] })
  const writer = new DatabaseSync(path)
  writer.exec('CREATE TABLE padding (payload); INSERT INTO padding VALUES (zeroblob(25165824));')
  writer.prepare("WITH RECURSIVE ticks(i) AS (VALUES(0) UNION ALL SELECT i + 1 FROM ticks WHERE i < 49999) " +
    "INSERT INTO pod_status (timestamp, hot_water_gpm) SELECT strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+' || i || ' seconds'), i % 90 = 0 FROM ticks").run(iso(fixtureTime))
  writer.close()
  const storagePath = scratch(t)
  const settings = { storagePath, retainSnapshot: true }
  const direct = loggerTransport(path, settings)
  const worker = transportFor({ dbPath: path }, settings)
  t.after(direct.close)
  t.after(() => worker.close())
  const from = iso(fixtureTime)
  const to = iso(fixtureTime + day)
  const timings = []
  // A fast worker can reply before setImmediate runs, especially when the
  // bridge thread is descheduled. Hold the actual request at the worker
  // boundary until the bridge has taken a turn, then run the full operation.
  const postMessage = Worker.prototype.postMessage
  let request
  t.mock.method(Worker.prototype, 'postMessage', function (message) {
    assert.equal(request, undefined)
    request = { worker: this, message }
  })
  for (const [label, operation, method] of [
    ['inline copy and latest', () => direct.latest()],
    ['inline 50,000-row query', () => direct.history(from, to)],
    ['worker copy and latest', () => worker.latest(), 'latest'],
    ['worker 50,000-row query and aggregation', () => worker.flow(from, to), 'flow'],
  ]) {
    const start = performance.now()
    let done = false
    const result = operation().then((value) => { done = true; return value })
    const dispatch = performance.now() - start
    await turn()
    if (method) {
      assert.equal(request?.message.method, method)
      assert.equal(done, false)
      postMessage.call(request.worker, request.message)
      request = undefined
    }
    const value = await result
    if (label.includes('query')) assert.equal(value.samples ?? value.length, 50_000)
    timings.push({ label, dispatchMs: Number(dispatch.toFixed(2)), wallMs: Number((performance.now() - start).toFixed(2)) })
  }
  t.diagnostic(JSON.stringify(timings))
})
