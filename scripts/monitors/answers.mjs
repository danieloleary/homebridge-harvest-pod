import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { thermalReading } from '../../docs/assets/thermal.mjs'
import { demoReading } from '../../docs/assets/demo.js'
import { countsFor } from '../../test/qabattery/analyzer.mjs'
import { requireEvidence, samples, sourceAge, time, verdict } from './common.mjs'

function matrix() {
  const output = mkdtempSync(join(tmpdir(), 'harv-answers-'))
  try {
    execFileSync(process.execPath, ['--test', 'test/qabattery.test.mjs'], {
      env: { ...process.env, QABATTERY_OUTPUT: output }, stdio: 'pipe', timeout: 600_000,
    })
    return JSON.parse(readFileSync(join(output, 'scores.json'), 'utf8')).rows
  } catch (error) {
    const failure = error.stdout?.toString().match(/(?:✖|not ok).*?\b(?:timeout|cancelled|fail|corpus questions)\b/i)
    console.error(failure ? 'An answer scenario failed before scoring completed.' : 'The answer battery did not finish.')
    throw error
  } finally {
    rmSync(output, { recursive: true, force: true })
  }
}

export function quality(data) {
  const rows = data.rows ? samples(data.rows) : matrix()
  const summary = countsFor(rows)
  for (const row of rows) {
    requireEvidence(/^[a-z0-9-]{1,40}$/.test(row.state) && /^[a-z_]{1,50}$/.test(row.tool))
    for (const violation of row.violations) requireEvidence(Object.hasOwn(summary.byRule, violation.rule))
  }
  const revision = data.revision ?? execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
  requireEvidence(/^[a-f0-9]{7,40}$/.test(revision))
  const fixed = new Set(['guest-count-missing', 'laundry-amount-missing', 'pacific-yesterday', 'pacific-last-week'])
  const material = rows.filter(row => row.violations.some(({ rule }) =>
    rule === 'agreement' || rule === 'intent' && fixed.has(row.caseId)) ||
    row.falseCurrent || row.unsupportedReserve || row.unsupportedIdentity ||
    (['dead', 'stale'].includes(row.status) && ['hot_water_running', 'shower_in_progress', 'showers_available', 'will_it_last'].includes(row.tool) &&
      row.availability === 'available'))
  const scenarios = Object.fromEntries([...Map.groupBy(rows, row => row.state)].map(([state, items]) => {
    requireEvidence(/^[a-z0-9-]{1,40}$/.test(state))
    const { answers, byRule, byTool } = countsFor(items)
    return [state, { answers, byRule, byTool }]
  }))
  return verdict(material.length ? 'A material answer contradiction or fixed case returned.' : 'Answer quality scored. Review the wording digest.',
    { revision, ...summary, material: material.length, scenarios }, material.length ? 'alert' : summary.answersWithViolations ? 'digest' : 'ok')
}

const vectors = [
  { name: 'overfill', input: { gallons: 260, capacity: 218.9 }, scenario: 'normal' },
  { name: 'zero', input: { gallons: 0, capacity: 218.9 }, scenario: 'normal' },
  { name: 'conflict', input: { gallons: 218.9, capacity: 218.9, supplyProbe: 85 }, scenario: 'cool' },
]

function demoDifferences(sites) {
  const failures = []
  for (const { name, input, scenario } of vectors) {
    const core = thermalReading(input)
    const page = demoReading(core.percent, scenario)
    for (const [route, reading] of [['pages', page], ...(sites ? [['sites', sites[name]]] : [])]) {
      if (reading?.percent !== core.percent || reading?.equivalentGallons !== core.equivalentGallons ||
          reading?.estimatesPaused !== core.estimatesPaused || core.estimatesPaused && !reading?.notice) {
        failures.push(route + '-' + name)
      }
    }
  }
  return failures
}

export function parity(data, now) {
  const demo = demoDifferences(data.sites)
  let compared = 0, differentTimes = 0, mismatches = 0
  const fields = ['percent', 'gallons', 'topF', 'pump', 'gpm', 'available', 'ageSeconds']
  for (const group of data.readings ?? []) {
    const reference = group.mcp
    const observed = time(reference.observedAt)
    const age = sourceAge(observed, group.mcp.checkedAt ? time(group.mcp.checkedAt) : now)
    for (const [route, reading] of Object.entries(group)) {
      if (reading.staged) continue
      if (time(reading.observedAt) !== observed) {
        differentTimes++
        continue
      }
      compared++
      const stale = age.status !== 'fresh' && reading.current === true
      const mismatch = fields.some(key => {
        if (route === 'hap') {
          if (age.status !== 'fresh' && ['percent', 'topF', 'gpm', 'pump'].includes(key)) {
            const measurement = { topF: 'topC', gpm: 'inUse' }[key] ?? key
            return reading[measurement] != null
          }
          if (key === 'percent') return reading.percent !== (reference.percent == null ? null : Math.round(reference.percent))
          if (key === 'topF') return reading.topC !== (reference.topF == null ? null : Number(((reference.topF - 32) * 5 / 9).toFixed(1)))
          if (key === 'gpm') return reading.inUse !== (reference.gpm == null ? null : reference.gpm > 0)
          if (['gallons', 'ageSeconds'].includes(key)) return false
        }
        return Object.hasOwn(reading, key) && reading[key] !== reference[key]
      })
      if (stale || mismatch) mismatches++
    }
  }
  return verdict(mismatches ? 'Active surfaces disagree on the same observation.' : demo.length ?
    'Synthetic demo differs from the core calculation.' : 'Same-reading comparisons and synthetic vectors checked.',
    { compared, differentTimes, mismatches, demo, sites: data.sites ? 'checked' : 'open' },
    mismatches || demo.length ? 'alert' : 'ok')
}
