import assert from 'node:assert/strict'

const siriTank = { percent: 'tank_charge_pct', equivalentGallons: 'tank_gal', tank_temp_f: 'tank_temp_f', hot_water_temp_f: 'hot_water_temp_f' }
const projections = {
  tank_state: {
    siri: siriTank, dashboardSiri: siriTank,
    glance: { percent: 'percent', equivalentGallons: 'gallons', capacityEquivalentGallons: 'capacityGallons',
      tank_temp_f: 'tankF', hot_water_temp_f: 'mixedF', t1_probe_f: 't1F', t10_probe_f: 't10F' },
  },
  heat_pump_state: { siri: { watts: 'sanco2_w', pump_status: 'heat_pump_status' } },
  hot_water_now: { siri: { gallonsPerMinute: 'hot_water_gpm', temperatureF: 'hot_water_temp_f' } },
  hot_water_running: { siri: { hot_water_gpm: 'hot_water_gpm' } },
  house_calls: { siri: { call: 'thermostat_call' } },
  showers_available: { glance: { showers_available: 'showers', baths_available: 'baths' } },
  time_to_full: { glance: { minutes_to_full: 'refillMinutes', charging: 'charging' } },
}

export async function readSurfaces(reads) {
  const [rest, dashboard, siri, glance, tankSpeech, pumpSpeech] = await Promise.all([
    reads.get('/state.json'), reads.dashboard(), reads.get('/tank.json'), reads.glance(),
    reads.get('/sentence?question=tank_state'), reads.get('/sentence?question=heat_pump_state'),
  ])
  assert.ok(dashboard, 'the disposable listener should answer the dashboard read')
  return {
    rest, dashboard, siri, glance, dashboardSiri: dashboard.siri,
    speech: { tank_state: tankSpeech, heat_pump_state: pumpSpeech },
  }
}

function compareFigures(actual, expected, field, add) {
  if (expected === null || ['number', 'boolean'].includes(typeof expected)) {
    if ((actual ?? null) !== expected) add(field, `MCP ${actual} versus ${expected}`)
  } else if (expected && typeof expected === 'object') {
    for (const [key, value] of Object.entries(expected)) {
      // These fields describe a user-supplied plan. Other surfaces have no input.
      if (key !== 'planned_gal' && key !== 'enough_for_plan') compareFigures(actual?.[key], value, `${field}.${key}`, add)
    }
  }
}

const claims = {
  tank_state: [
    [/\b(\d+(?:\.\d+)?) percent\b/gi, 'percent'],
    [/\b(\d+(?:\.\d+)?) gallons? of hot water at\b/gi, 'equivalentGallons'],
    [/\btank top (?:is|was) (-?\d+(?:\.\d+)?) degrees (Fahrenheit|Celsius)\b/gi, 'tank_temp_f'],
    [/\bhot water (?:is|was) (-?\d+(?:\.\d+)?) degrees (Fahrenheit|Celsius)\b/gi, 'hot_water_temp_f'],
  ],
  heat_pump_state: [[/\b(\d+(?:\.\d+)?) watts?\b/gi, 'watts']],
  hot_water_now: [
    [/\b(\d+(?:\.\d+)?) gallons? per minute\b/gi, 'gallonsPerMinute'],
    [/\bhot water at (-?\d+(?:\.\d+)?) degrees (Fahrenheit|Celsius)\b/gi, 'temperatureF'],
  ],
  hot_water_running: [[/\b(\d+(?:\.\d+)?) gallons? per minute\b/gi, 'hot_water_gpm']],
  time_to_full: [[/\b(\d+(?:\.\d+)?) gallons? per hour\b/gi, 'charge_gal_per_hour']],
}

function compareSpeech(tool, text, values, field, add) {
  for (const [pattern, key] of claims[tool] ?? []) {
    for (const match of (text ?? '').matchAll(pattern)) {
      const amount = Number(match[1])
      const raw = values[key]
      const expected = match[2]?.toLowerCase() === 'celsius' && Number.isFinite(raw) ? (raw - 32) * 5 / 9 : raw
      const precision = match[1].split('.')[1]?.length ?? 0
      const lessThan = /less than $/i.test(text.slice(0, match.index))
      const agrees = lessThan ? expected > 0 && expected < amount
        : Math.abs(amount - expected) <= 0.5 * (10 ** -precision) + 1e-9
      if (!Number.isFinite(expected) || !agrees) add(field, `Spoken ${match[0]} versus ${key} ${expected}`, text)
    }
  }
}

export function checkAgreement(tool, answer, surfaces, add) {
  compareSpeech(tool, answer.sentence, answer, 'sentence', add)
  if (!surfaces || answer.source !== surfaces.rest.meta.source) return
  const { rest, dashboard, siri, glance, speech } = surfaces
  if (answer.headline && ['glance', 'tank_state', 'selftest', 'system_health', 'will_it_last', 'time_to_full',
    'comfort_ledger', 'showers_available', 'guests_tonight', 'laundry_ok'].includes(tool) && !answer.message) {
    compareFigures(answer.headline, { percent: glance.percent, gallons: glance.gallons }, 'headline', add)
  }
  const compared = [rest.meta, dashboard.meta, siri, glance, ...Object.values(speech)]
  if (compared.some(reading => reading.observedAt !== answer.observedAt || reading.ageSeconds !== answer.ageSeconds)) {
    add('observation time', 'The same-fixture surfaces report different timestamps or ages')
    return
  }

  for (const [name, view] of [['REST', rest], ['Dashboard', dashboard]]) {
    compareFigures(answer, view.answers[tool], name, add)
  }
  for (const [view, fields] of Object.entries(projections[tool] ?? {})) {
    for (const [field, projection] of Object.entries(fields)) {
      const expected = surfaces[view][projection]
      // The Siri tank projection can retain a historical temperature. MCP's
      // delivery tool emits a current reading only.
      if (tool === 'hot_water_now' && field === 'temperatureF' && answer.status !== 'fresh') continue
      if ((answer[field] ?? null) !== expected) add(`${view}.${projection}`, `MCP ${answer[field]} versus ${expected}`)
    }
  }
  if (speech[tool]) {
    const siriField = tool === 'tank_state' ? 'sentence' : 'heat_pump_sentence'
    compareSpeech(tool, speech[tool].sentence, answer, `/sentence?question=${tool}`, add)
    compareSpeech(tool, siri[siriField], answer, `Siri.${siriField}`, add)
    compareSpeech(tool, dashboard.answers[tool].sentence, answer, `Dashboard.${tool}`, add)
  }
}
