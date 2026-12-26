import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { releaseNotes } from '../scripts/check-release-notes.mjs'
import { fieldPresence, snapshotLag, storageHealth, unusualFlow } from '../scripts/monitors/logger.mjs'
import { polling, nativeShape, calibration, stability } from '../scripts/monitors/house.mjs'
import { releaseDrift, ciHealth, clientExpiry } from '../scripts/monitors/maintenance.mjs'
import { quality, parity } from '../scripts/monitors/answers.mjs'
import { fixtureTime as now, iso, loggerFixture, scratch } from './support.mjs'

const minute = 60_000
const day = 1440 * minute
const ago = minutes => now - minutes * minute

test('logger field presence inspects raw WAL joins and distinguishes missing, invalid, null and zero', async t => {
  const { path: db, write } = loggerFixture(t, { rows: [{ time: ago(20), tank: 0, draw: 0, power: 0 }] })
  const conn = new DatabaseSync(db)
  t.after(() => conn.close())
  conn.exec('PRAGMA journal_mode=WAL')
  const check = () => fieldPresence({ profile: { t4: true } }, now, { db })
  assert.equal((await check()).counts.T4.zero, 1)
  write({ time: ago(15), tank: undefined }, conn)
  assert.equal((await check()).level, 'warning')
  write({ time: ago(10), tank: null }, conn)
  write({ time: ago(5), tank: '144' }, conn)
  write({ time: now, tank: 130 }, conn)
  conn.prepare('DELETE FROM pod_protocol_status WHERE observed_at=?').run(iso(now))
  const result = await check()
  assert.equal(result.level, 'alert')
  assert.deepEqual(result.counts.T4, { zero: 1, absent: 2, null: 1, invalid: 1 })
  assert.equal(result.joins.unmatched, 1)
  assert.equal((await fieldPresence({}, now, { db })).t4, 'unsupported')
  conn.exec('DROP TABLE pod_protocol_status')
  assert.equal((await check()).level, 'alert')
})

test('lag separates the snapshot, the served child, a late commit and an unchanged writer', async () => {
  const poll = { startedAt: now, committedAt: ago(1), writer: now, retained: ago(5), served: ago(5) }
  const check = (...polls) => snapshotLag({ polls, rows: [ago(10), ago(5), now] }, now)
  assert.equal((await check(poll)).level, 'warning')
  assert.equal((await check(poll, { ...poll, startedAt: now + 1 })).level, 'alert')
  const stuck = await check({ ...poll, served: ago(10), retained: now })
  assert.equal(stuck.level, 'alert')
  assert.equal(stuck.side, 'child')
  assert.equal(stuck.servedRows, 2)
  assert.equal((await check({ ...poll, committedAt: now + 1 })).level, 'ok')
  assert.equal((await check({ ...poll, writer: ago(5) })).level, 'ok')
  assert.equal((await check({ ...poll, writer: ago(10) })).side, 'clock')
})

test('polling uses the real age boundary and distinguishes backoff from missed heartbeats', async () => {
  const poll = { at: now, usable: true, observedAt: now }
  const data = { polls: [poll], heartbeat: now, observedAt: ago(30) }
  assert.equal((await polling(data, now)).level, 'warning')
  assert.equal((await polling({ ...data, observedAt: ago(30) - 1 }, now)).level, 'alert')
  assert.equal((await polling({ ...data, heartbeat: ago(3) }, now)).level, 'alert')
  const failed = { at: now, usable: false }
  assert.equal((await polling({ ...data, polls: [failed, { ...failed, due: false }] }, now)).level, 'warning')
  assert.equal((await polling({ ...data, polls: [failed, failed] }, now)).level, 'alert')
  assert.equal((await polling({ ...data, heartbeat: ago(4), maintenanceUntil: now + 1 }, now)).level, 'ok')
})

test('quality separates a wording flag from semantic failures', () => {
  const score = { state: 'synthetic', tool: 'tank_state', violations: [{ rule: 'precision' }] }
  assert.equal(quality({ rows: [score] }).level, 'digest')
  assert.equal(quality({ rows: [{ ...score, violations: [{ rule: 'agreement' }] }] }).level, 'alert')
  assert.equal(quality({ rows: [{ ...score, caseId: 'guest-count-missing', violations: [{ rule: 'intent' }] }] }).level, 'alert')
})

test('release drift checks two independent reads, handoff time and pinned installs', () => {
  const approved = { version: '2.0.0', sha: 'fixture', integrity: 'fixture', archive: 'test', handoffEnd: now, pinnedVersion: '1.8.2' }
  const read = { latest: approved.version, integrity: approved.integrity, sha: approved.sha, pagesVersion: approved.version,
    installedVersion: '1.8.2', release: { tag_name: 'v2.0.0', draft: false, published_at: iso(now), body: releaseNotes('2.0.0') } }
  assert.equal(releaseDrift({ approved, reads: [read] }, now).installed, 'pinned')
  for (const change of [{ latest: 'other' }, { integrity: 'other' }, { sha: 'other' }, { release: { ...read.release, body: '' } }]) {
    const bad = { ...read, ...change }
    assert.equal(releaseDrift({ approved, reads: [bad] }, now).level, 'warning')
    assert.equal(releaseDrift({ approved, reads: [bad, bad] }, now).level, 'alert')
  }
  const missing = { ...read, release: null }
  assert.equal(releaseDrift({ approved, reads: [missing, missing] }, now).level, 'ok')
  assert.equal(releaseDrift({ approved, reads: [missing, missing] }, now + 60 * minute).level, 'alert')
})

test('CI health separates reruns, never-started tests, superseded runs and distinct variants', () => {
  const run = { job: 'verify', test: 'body', os: 'macOS', node: 24, sha: 'a', first: 'pass', seconds: 10 }
  const flake = { ...run, first: 'timeout', signature: 'stall', rerun: 'pass', rerunSha: 'a' }
  const runs = [...Array(18).fill(run), flake, { ...flake, rerunSha: 'b' }, { ...flake, started: false }, { ...flake, superseded: true }]
  const result = ciHealth({ runs })
  assert.equal(result.level, 'digest')
  assert.partialDeepStrictEqual(result.variants[0], { median: 10, p95: 10, confirmed: 1, rate: .05, unconfirmed: 1 })
  assert.equal(ciHealth({ runs: [...runs, flake] }).level, 'alert')
  assert.equal(ciHealth({ runs: [flake, { ...flake, node: 26 }] }).level, 'digest')
  assert.equal(ciHealth({ runs: [{ ...flake, candidate: true, required: true, rerun: 'fail' }] }).level, 'alert')
})

test('client expiry needs in-app proof and accounts for version changes', () => {
  const client = { build: 'a', plugin: 'b', os: 'c', transport: 'd', observed: 'e', fresh: true, zero: true, stale: true,
    recovery: true, used: true, claimed: true, inApp: true, verifiedAt: now }
  const check = (days, change = {}) => clientExpiry({ clients: [{ ...client, ...change }] }, now + days * day).results[0]
  assert.equal(check(21).state, 'remind')
  assert.equal(check(30).state, 'expired')
  assert.equal(check(37).alert, true)
  assert.equal(check(1, { changedAt: now + 1 }).state, 'expired')
  assert.equal(check(1, { inApp: false }).state, 'staged')
  assert.equal(check(1, { failedProbes: 2 }).alert, true)
})

test('native shape checks consecutive omissions, clock drift, recovery and firmware', () => {
  const poll = { at: now, firmware: '2.5.21', snapshot: { TS: now, SOC: 0, T4: 149, P1: 0, DF1: 0, CALL: 0 } }
  for (const fields of [{ T4: null }, { P1: '0' }, { TS: now + 15_001 }]) {
    const bad = { ...poll, snapshot: { ...poll.snapshot, ...fields } }
    assert.equal(nativeShape({ polls: [bad, bad] }).level, 'alert')
    assert.notEqual(nativeShape({ polls: [bad, poll] }).level, 'alert')
  }
  assert.equal(nativeShape({ polls: [poll, { ...poll, firmware: '2.5.22' }] }).level, 'digest')
  assert.equal(nativeShape({ source: 'logger-db' }).level, 'digest')
})

test('parity checks equal observations, HAP rounding, expiry and synthetic hosted drift', () => {
  const mcp = { observedAt: now, percent: 50.3, topF: 149, gpm: 0, gallons: 110, current: true }
  const hap = { observedAt: now, percent: 50, topC: 65, inUse: false }
  const check = (rest, clock = now) => parity({ readings: [{ mcp, hap, rest }] }, clock)
  assert.equal(check(mcp).level, 'ok')
  assert.equal(check({ ...mcp, gallons: 111 }).level, 'alert')
  assert.equal(check({ ...mcp, gallons: 111, observedAt: ago(5) }).level, 'ok')
  assert.equal(check(mcp, now + 30 * minute + 1).level, 'alert')
  assert.equal(parity({}, now).sites, 'open')
  const sites = { overfill: { percent: 100, equivalentGallons: 218.9, estimatesPaused: false },
    zero: { percent: 0, equivalentGallons: 0, estimatesPaused: false },
    conflict: { percent: 100, equivalentGallons: 218.9, estimatesPaused: true, notice: 'conflict' } }
  assert.equal(parity({ sites }, now).level, 'ok')
  sites.overfill.equivalentGallons++
  assert.equal(parity({ sites }, now).level, 'alert')
})

test('storage accounts for thresholds, slow service and a low-space write streak', async () => {
  const poll = { sourceBytes: 96 * 1024 ** 2, intervalMs: 300_000 }
  const check = async changes => (await storageHealth({ polls: [poll, { ...poll, ...changes }] }, now)).level
  assert.equal(await check({}), 'warning')
  const large = { ...poll, sourceBytes: 120 * 1024 ** 2 }
  assert.equal((await storageHealth({ polls: [large, large] }, now)).level, 'alert')
  for (const change of [{ queryMs: 150001, delayed: true }, { writeCode: 'ENOSPC' }, { snapshotLimit: true }]) {
    const bad = { ...poll, ...change }
    assert.equal((await storageHealth({ polls: [bad, bad] }, now)).level, 'alert')
  }
})

test('calibration uses seven eligible nights, excluding changes, unusual draws and gaps', () => {
  const night = { requestedMinutes: 300, coveredMinutes: 300, prediction: true, comparableEvenings: 3,
    evidenceAvailable: true, completeFollowup: true, crossedReserve: false }
  const miss = { ...night, crossedReserve: true }
  const excluded = [{ ...miss, changedPlan: true }, { ...miss, unusualDraw: true }, { ...miss, coveredMinutes: 200 }]
  const result = calibration({ nights: [miss, ...Array(6).fill(night), ...excluded] })
  assert.equal(result.level, 'ok')
  assert.equal(result.optimistic, 1)
  assert.equal(calibration({ nights: [miss, ...excluded, miss] }).level, 'alert')
  assert.equal(calibration({ nights: [{ ...night, comparableEvenings: 2 }] }).unsupported, 1)
})

test('no-use window requires 30 minutes with strictly sub-7.5-minute gaps', async () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({ time: ago(30 - i * 5), gpm: .3 }))
  const window = { enabled: true, from: ago(30), to: now + 1 }
  assert.equal((await unusualFlow({ rows, window }, now)).level, 'alert')
  for (const change of [{ gpm: null }, { gpm: 0 }, { gpm: .29 }, { time: ago(12.5) }]) {
    const modified = rows.map((row, index) => index === 3 ? { ...row, ...change } : row)
    assert.equal((await unusualFlow({ rows: modified, window }, now)).level, 'ok')
  }
  assert.equal((await unusualFlow({ rows, window: { ...window, enabled: false } }, now)).level, 'ok')
})

test('bridge stability distinguishes planned restarts, identity loss and paired readback', () => {
  const expected = ['Battery', 'TemperatureSensor', 'TemperatureSensor', 'Valve', 'ContactSensor', 'Switch']
    .map((type, id) => ({ type, id: String(id) }))
  const start = { at: ago(1), planned: true, firstFreshAt: now, pairingReadback: true }
  const check = (starts, actual = expected) => stability({ expected, actual, starts }, now)
  assert.equal(check([start]).level, 'ok')
  assert.equal(check([start], expected.slice(1)).level, 'alert')
  assert.equal(check([{ ...start, pairingReadback: false }]).level, 'alert')
  assert.equal(check([3, 2, 1].map(offset => ({ ...start, at: ago(offset), planned: false }))).level, 'alert')
})

test('monitor CLI gives distinct success, alert and incomplete exits without printing private data', t => {
  const input = join(scratch(t), 'evidence.json')
  for (const [data, code] of [[{ window: { enabled: false } }, 0], [{ window: { enabled: true, from: ago(30), to: now + 1 },
    rows: Array.from({ length: 7 }, (_, i) => ({ time: ago(30 - i * 5), gpm: .3 })) }, 1], [{ window: { enabled: true } }, 2]]) {
    writeFileSync(input, JSON.stringify({ ...data, now, canary: 'private-fixture-value' }))
    const run = spawnSync(process.execPath, ['scripts/check-unusual-flow.mjs', '--input', input], { encoding: 'utf8' })
    assert.equal(run.status, code)
    assert.doesNotMatch(run.stdout + run.stderr, /private-fixture-value/)
  }
})
