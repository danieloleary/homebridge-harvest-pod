import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { podState, transportFor } from '../../packages/core/index.mjs'
import openFixture from '../../packages/fake-pod/fixtures/open-snapshot.json' with { type: 'json' }
import { missingTankTop, mistypedLoggerFlow, mistypedLoggerPower } from '../fixtures/realtests-drift.mjs'
import { capacity, nativeSnapshot, properties, reserve, sample, sampleMs, simulate } from '../fixtures/simulator.mjs'
import { surfaceReads } from '../fixtures/surface-reads.mjs'
import { fake, iso, loggerFixture, scratch } from '../support.mjs'
import { questionTime } from './corpus.mjs'

const minute = 60_000
const day = 24 * 60 * minute
const weekStart = Date.parse('2026-01-05T00:00:00-08:00')

export const scenarios = {
  'fresh-half': { label: 'Fresh, half full, pump idle, no flow', week: true,
    expected: { ThermalBattery: { percent: 50.3, equivalentGallons: 110 }, HeatPump: { running: false }, WaterFlow: { gallonsPerMinute: 0 } } },
  'stale-31': { label: 'Stale at 31 minutes', age: 31, status: 'stale', week: true },
  'dead-61': { label: 'Dead at 61 minutes', age: 61, status: 'dead', week: true },
  full: { label: 'Tank full', gallons: capacity, expected: { ThermalBattery: { percent: 100, equivalentGallons: capacity } } },
  'near-reserve': { label: 'Tank just above reserve', gallons: 61.25, expected: { ThermalBattery: { equivalentGallons: 61.25 } } },
  empty: { label: 'Tank empty', gallons: 0, expected: { ThermalBattery: { percent: 0, equivalentGallons: 0 } } },
  charging: { label: 'Charging with a measured rate', gallons: 97,
    run: { intervals: 6, chargePerHour: 26, power: 1234.567 }, expected: { HeatPump: { running: true, watts: 1234.567 } } },
  shower: { label: 'Sustained shower-sized draw', run: { intervals: 3, draw: 1.65 }, expected: { WaterFlow: { active: true } } },
  trickle: { label: 'Flow too small to count as use', native: {}, fields: { draw: 0.0001 },
    expected: { WaterFlow: { active: true, gallonsPerMinute: 0.0001 } } },
  'capacity-missing': { label: 'Tank capacity missing', native: { withoutCapacity: true },
    expected: { ThermalBattery: { percent: null, equivalentGallons: null, capacityEquivalentGallons: null } } },
  'probe-missing': { label: 'Tank-top probe missing while pipe probes remain', native: { snapshot: { ...openFixture.data.snapshot, ...missingTankTop } },
    expected: { TankTemp: { fahrenheit: null }, thermalEvidence: { T1: 138.2, T10: 120.1 } } },
  disagree: { label: 'Logger and Pod disagree on stored heat', fields: { rawGallons: 120, charge: 50.3 },
    expected: { tankGallonsAgreement: 'disagree', estimatesPaused: true, ThermalBattery: { equivalentGallons: null } } },
  'logger-power-drift': { label: 'Logger power column becomes text', fields: { power: mistypedLoggerPower },
    expected: { HeatPump: { running: null, watts: null } } },
  'logger-flow-drift': { label: 'Logger flow column becomes text', fields: { draw: mistypedLoggerFlow },
    expected: { WaterFlow: { active: null, gallonsPerMinute: null } } },
}

function loggerRows(observed, { week, run, gallons = 110, fields }) {
  if (run) {
    const { intervals, chargePerHour, ...lastSignals } = run
    return simulate({ start: observed - intervals * sampleMs, gallons, phases: [run], final: lastSignals })
  }
  const latest = sample(observed, gallons, fields)
  if (!week) return [sample(observed - sampleMs, gallons), latest]

  // Place distinct draws on either side of 4 pm Pacific (midnight UTC), so
  // the same stored history can reveal a wrong calendar-day boundary.
  const rows = []
  for (let start = weekStart; start < observed; start += day) {
    const sunday = start === weekStart + 6 * day
    const daily = simulate({ start, gallons: 100, phases: [
      { intervals: 12, chargePerHour: 24, power: 1500 }, // Midnight recharge.
      { intervals: 72 },
      { intervals: 2, draw: sunday ? 2.4 : 1.25 }, // Breakfast.
      { intervals: 106 },
      { intervals: 3, draw: 0.75, power: 850 }, // Start of the Pacific evening.
      { intervals: 27 },
      { intervals: 2, draw: sunday ? 1.2 : 0.4 }, // Late dinner draw.
      { intervals: 64 },
    ] })
    rows.push(...daily.slice(0, -1).filter(row => row.time < observed))
  }
  return [...rows, latest]
}

function pairedEvidence(t) {
  const path = join(scratch(t), 'paired-evidence.json')
  writeFileSync(path, JSON.stringify({
    currency: 'USD',
    recovery: [
      { date: '2026-01-11', room: 'Front room', observedAt: '2026-01-11T07:10:00-08:00', actualF: 66, targetF: 68 },
      { date: '2026-01-12', room: 'Front room', observedAt: '2026-01-12T07:10:00-08:00', actualF: 67.25, targetF: 68.5 },
    ],
    heatingIntervals: [
      { from: '2026-01-11T04:00:00-08:00', to: '2026-01-11T05:00:00-08:00', kwh: 2, ratePerKwh: 0.22, window: 'off-peak' },
      { from: '2026-01-12T04:00:00-08:00', to: '2026-01-12T05:00:00-08:00', kwh: 2, ratePerKwh: 0.22, window: 'off-peak' },
      { from: '2026-01-12T16:00:00-08:00', to: '2026-01-12T17:00:00-08:00', kwh: 0.5, ratePerKwh: 0.46, window: 'peak' },
    ],
  }))
  return path
}

export async function openScenario(t, scenario) {
  const age = scenario.age ?? 0
  const observed = questionTime - age * minute
  let clock = observed
  const now = () => clock
  t.mock.method(Date, 'now', now)
  let transport, pairedDataPath
  if (scenario.native) {
    const { snapshot, withoutCapacity } = scenario.native
    const { host, pod } = await fake(t, { now, properties: withoutCapacity ? { data: { system_type: 'OPEN' } } : properties })
    pod.observe({ ...(snapshot ?? nativeSnapshot(sample(observed, 110, scenario.fields))), TS: observed })
    transport = transportFor({ host }, { now })
  } else {
    const { path, write } = loggerFixture(t, { rows: [] })
    const db = new DatabaseSync(path)
    try {
      for (const row of loggerRows(observed, scenario)) write(row, db)
    } finally {
      db.close()
    }
    transport = transportFor({ dbPath: path })
    pairedDataPath = pairedEvidence(t)
  }
  t.after(() => transport.close?.())
  const state = podState(transport, { now, reserveGallons: reserve })
  const initial = await state.refresh()
  assert.equal(initial.failure, null)
  assert.equal(initial.meta.status, 'fresh')
  if (scenario.expected) assert.partialDeepStrictEqual(initial.observation, scenario.expected)
  if (scenario.run?.draw) assert.equal(initial.answers.shower_in_progress.likely_shower, true)
  if (scenario === scenarios.trickle) assert.equal(initial.answers.hot_water_running.in_use, false)
  if (scenario.run?.chargePerHour) assert.ok(initial.answers.time_to_full.minutes_to_full > 0)

  clock = questionTime
  const { meta } = state.read()
  assert.partialDeepStrictEqual(meta, {
    source: scenario.native ? 'native' : 'logger-db', status: scenario.status ?? 'fresh',
    observedAt: iso(observed), ageSeconds: age * 60,
  })
  // The listener's monotonic rate clock models a request per second. The
  // observation clock remains frozen while the battery asks every question.
  let requestClock = 0
  return surfaceReads(t, state, () => (requestClock += 1000), { pairedDataPath })
}
