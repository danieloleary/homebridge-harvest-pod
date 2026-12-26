import { CLOCK_SKEW_MS, firmwareVersion, flowRate, mapNative } from '../../packages/core/model.mjs'
import { inRange, waterTemperature, volume } from '../../docs/assets/thermal.mjs'
import { minute, readChild, requireEvidence, samples, sourceAge, time, verdict } from './common.mjs'

export async function polling(data, now, options = {}) {
  const child = options['base-url'] ? await readChild(options) : data
  const meta = child.meta ?? data
  const age = meta.observedAt ? sourceAge(meta.observedAt, now) : { status: 'unavailable', ageSeconds: null }
  const polls = samples(data.polls)
  let failures = 0, duplicates = 0, lastSuccess = null, lastAdvance = null, previous = null
  for (const poll of polls) {
    const at = time(poll.at)
    if (poll.due === false) continue
    if (!poll.usable) {
      failures++
      continue
    }
    failures = 0
    lastSuccess = at
    const observed = time(poll.observedAt)
    duplicates = observed === previous ? duplicates + 1 : 0
    if (previous === null || observed > previous) lastAdvance = at
    previous = observed
  }
  const heartbeatSeconds = (now - time(data.heartbeat)) / 1000
  const maintenance = data.maintenanceUntil && now < time(data.maintenanceUntil)
  const alert = !maintenance && (heartbeatSeconds >= 180 || failures >= 2 || ['stale', 'dead'].includes(age.status))
  const warning = !maintenance && (failures || age.ageSeconds >= 600 || age.status === 'unavailable')
  return verdict(alert ? 'Check the source, due polls or monitor heartbeat.' : maintenance ? 'Maintenance window acknowledged.' :
    warning ? 'Check the age of the last reading.' : 'Polling and heartbeat are current.',
    { ...age, heartbeatSeconds, failures, duplicates, lastSuccess, lastAdvance, lastAttempt: time(polls.at(-1).at),
      retryAt: data.retryAt ? time(data.retryAt) : null }, alert ? 'alert' : warning ? 'warning' : 'ok')
}

export function nativeShape(data) {
  if (data.source === 'logger-db') return verdict('Logger transport has no native firmware evidence.', {}, 'digest')
  const polls = samples(data.polls)
  let previous, firmware, changes = 0, consecutive = 0, stalls = 0, optionalFailures = 0
  let issues = [], skewSeconds = null
  const counts = {}
  for (const poll of polls) {
    const snapshot = poll.snapshot ?? {}
    const ts = snapshot.TS
    const current = firmwareVersion(poll.firmware)
    if (firmware && current && firmware !== current) changes++
    firmware = current ?? firmware
    const types = {
      TS: Number.isSafeInteger(ts) && ts > 0 && ts < 8.64e15, SOC: volume(snapshot.SOC) !== null,
      T4: waterTemperature(snapshot.T4) !== null, P1: inRange(snapshot.P1, 0, 30000) !== null,
      DF1: flowRate(snapshot.DF1) !== null, CALL: Number.isInteger(snapshot.CALL),
    }
    issues = []
    for (const [key, valid] of Object.entries(types)) {
      const type = !Object.hasOwn(snapshot, key) ? 'absent' : snapshot[key] === null ? 'null' : valid ? 'valid' : 'invalid'
      counts[key] ??= {}
      counts[key][type] = (counts[key][type] ?? 0) + 1
      if (!valid) issues.push(key)
    }
    if (poll.unitsValid === false) issues.push('units')
    if (types.TS) {
      skewSeconds = (ts - time(poll.at)) / 1000
      if (skewSeconds * 1000 > CLOCK_SKEW_MS) issues.push('future')
      if (previous && ts < previous) issues.push('rollback')
      if (previous === ts) stalls++
      if (skewSeconds * 1000 <= CLOCK_SKEW_MS) previous = ts
      if (poll.properties && mapNative({ snapshot, thermostat_call_mapping: poll.calls }, poll.properties)
        .ThermalBattery.equivalentGallons === null) issues.push('capacity')
    }
    optionalFailures += Object.values(poll.metadata ?? {}).filter(entry => entry?.failure).length
    consecutive = issues.length ? consecutive + 1 : 0
  }
  const endpoints = Object.fromEntries(['properties', 'profile', 'software'].map(key => {
    const entry = polls.at(-1).metadata?.[key]
    return [key, { ageSeconds: entry?.observedAt ? (time(polls.at(-1).at) - time(entry.observedAt)) / 1000 : null,
      code: entry?.failure?.code && /^[a-z_]{1,40}$/.test(entry.failure.code) ? entry.failure.code : null }]
  }))
  return verdict(consecutive ? 'Native readings have missing fields, invalid units or clock drift.' : 'Native field and clock checks completed.',
    { firmware, changes, counts, issues, consecutive, skewSeconds, stalls, optionalFailures, endpoints },
    consecutive >= 2 ? 'alert' : changes || stalls || optionalFailures || consecutive ? 'digest' : 'ok')
}

export function calibration(data) {
  const nights = samples(data.nights)
  let requested = 0, covered = 0, zero = 0, weak = 0, gaps = 0, changed = 0, unusual = 0, unsupported = 0
  const eligible = []
  for (const night of nights) {
    requireEvidence(Number.isFinite(night.requestedMinutes) && night.requestedMinutes > 0 &&
      night.coveredMinutes >= 0 && night.coveredMinutes <= night.requestedMinutes)
    requested += night.requestedMinutes
    covered += night.coveredMinutes
    zero += night.zeroMinutes ?? 0
    const sufficient = night.comparableEvenings >= 3 && night.evidenceAvailable === true
    if (!sufficient || night.prediction == null) {
      weak++
      if (night.prediction != null) unsupported++
    } else if (night.changedPlan) changed++
    else if (night.unusualDraw) unusual++
    else if (!night.completeFollowup || night.coveredMinutes < night.requestedMinutes) gaps++
    else {
      requireEvidence(typeof night.prediction === 'boolean' && typeof night.crossedReserve === 'boolean')
      eligible.push({ optimistic: night.prediction && night.crossedReserve, pessimistic: !night.prediction && !night.crossedReserve })
    }
  }
  const recent = eligible.slice(-7)
  const optimistic = recent.filter(night => night.optimistic).length
  const pessimistic = recent.filter(night => night.pessimistic).length
  const alert = unsupported > 0 || optimistic >= 2
  return verdict(unsupported ? 'Readiness was asserted without enough evidence.' : alert ?
    'Two optimistic forecasts missed reserve in the last seven eligible nights.' : 'History coverage and eligible forecasts checked.',
    { requestedMinutes: requested, coveredMinutes: covered, zeroMinutes: zero, eligible: recent.length,
      comparableEvenings: nights.at(-1).comparableEvenings, weak, gaps, changed, unusual, optimistic, pessimistic, unsupported },
    alert ? 'alert' : 'ok')
}

export function stability(data, now) {
  const starts = samples(data.starts)
  const recent = starts.filter(entry => !entry.planned && time(entry.at) > now - 30 * minute && time(entry.at) <= now)
  const last = starts.at(-1)
  const types = ['Battery', 'TemperatureSensor', 'TemperatureSensor', 'Valve', 'ContactSensor', 'Switch']
  const expected = samples(data.expected)
  const actual = samples(data.actual)
  const matches = expected.length === 6 && actual.length === 6 &&
    types.every((type, index) => expected[index].type === type && expected[index].id &&
      actual.some(item => item.type === type && item.id === expected[index].id))
  const paired = last.pairingReadback
  const fresh = last.firstFreshAt ? time(last.firstFreshAt) : null
  const alert = recent.length >= 3 || !matches || (fresh && paired === false)
  return verdict(alert ? 'Check child restarts, accessory identity or the existing pairing.' : 'Child bridge evidence checked.',
    { unplanned: recent.length, accessories: actual.length, identitiesMatch: matches, paired: paired ?? null,
      secondsToFresh: fresh ? (fresh - time(last.at)) / 1000 : null },
    alert ? 'alert' : !fresh || paired == null ? 'warning' : 'ok')
}
