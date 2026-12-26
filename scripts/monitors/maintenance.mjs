import { releaseNotes } from '../check-release-notes.mjs'
import { verifyReleaseRecord } from '../verify-published-links.mjs'
import { day, minute, requireEvidence, samples, time, verdict } from './common.mjs'

export function releaseDrift(data, now) {
  const { approved, reads } = data
  requireEvidence(approved?.version && approved.sha && approved.integrity && approved.archive)
  const latest = samples(reads).at(-1)
  requireEvidence(/^\d+\.\d+\.\d+$/.test(approved.version))
  const notes = releaseNotes(approved.version)
  const overdue = now >= time(approved.handoffEnd) + 60 * minute
  const issues = read => {
    const failures = []
    if (read.latest !== approved.version && read.latest !== approved.pendingLatest) failures.push('npm-latest')
    if (read.integrity !== approved.integrity && !(read.latest === approved.pendingLatest && !overdue)) failures.push('integrity')
    if (read.sha !== approved.sha && (read.sha || overdue)) failures.push('tag-sha')
    if (read.pagesVersion !== approved.version && overdue) failures.push('pages')
    if ((read.release && !read.release.draft) || overdue) {
      try { verifyReleaseRecord(read.release, approved.version, notes) }
      catch { failures.push('notes') }
    }
    return failures
  }
  const failures = issues(latest)
  const confirmed = reads.length > 1 ? failures.filter(code => issues(reads.at(-2)).includes(code)) : []
  const info = { failures, confirmed, published: latest.release?.draft === false && !failures.includes('notes'),
    installed: latest.installedVersion == null ? 'unverified' : latest.installedVersion === approved.version ? 'current' :
      latest.installedVersion === approved.pinnedVersion ? 'pinned' : 'different' }
  return verdict(failures.length ? 'Release metadata differs from the approved ledger.' : 'Release metadata agrees with the ledger.',
    info, confirmed.length ? 'alert' : failures.length ? 'warning' : 'ok')
}

export function ciHealth(data) {
  const groups = Map.groupBy(samples(data.runs), row => JSON.stringify([row.job, row.test, row.os, row.node, row.browser]))
  const variants = []
  let alerts = 0
  for (const runs of groups.values()) {
    const eligible = runs.filter(row => !row.superseded && row.started !== false)
    const recent = eligible.slice(-20)
    const times = eligible.map(row => row.seconds).sort((a, b) => a - b)
    const flakes = new Map()
    let unconfirmed = 0, blocked = 0
    for (const row of recent) {
      requireEvidence(row.sha && Number.isFinite(row.seconds) && ['pass', 'fail', 'timeout', 'cancelled'].includes(row.first))
      if (row.first === 'pass') continue
      if (row.sha !== row.rerunSha || !row.rerun) unconfirmed++
      else if (row.rerun === 'pass') {
        requireEvidence(row.signature)
        flakes.set(row.signature, (flakes.get(row.signature) ?? 0) + 1)
      } else if (row.required && row.candidate) blocked++
    }
    const confirmed = [...flakes.values()].reduce((sum, count) => sum + count, 0)
    const repeated = [...flakes.values()].some(count => count >= 2)
    if (blocked || repeated) alerts++
    const median = times.length < 20 ? null : (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2
    variants.push({ eligible: recent.length, confirmed, rate: recent.length ? confirmed / recent.length : null,
      blocked, repeated, unconfirmed, median, p95: times.length < 20 ? null : times[Math.ceil(times.length * .95) - 1],
      superseded: runs.filter(row => row.superseded).length, neverStarted: runs.filter(row => !row.superseded && row.started === false).length })
  }
  return verdict(alerts ? 'Repeated flakes or a blocked release candidate need review.' : 'First attempts and unchanged reruns checked.',
    { alerts, variants }, alerts ? 'alert' : variants.some(row => row.confirmed || row.unconfirmed) ? 'digest' : 'ok')
}

export function clientExpiry(data, now) {
  const results = samples(data.clients).map(client => {
    const age = client.verifiedAt ? now - time(client.verifiedAt) : null
    const valid = client.inApp && client.build && client.os && client.plugin && client.transport && client.observed &&
      ['fresh', 'zero', 'stale', 'recovery'].every(key => client[key] === true)
    const expiredAt = age === null || !valid ? null : Math.min(time(client.verifiedAt) + 30 * day,
      client.changedAt ? time(client.changedAt) : Infinity)
    const state = expiredAt === null ? 'staged' : now >= expiredAt ? 'expired' : age >= 21 * day ? 'remind' : 'verified'
    const alert = client.used && (client.failedProbes >= 2 ||
      (client.claimed && state === 'expired' && now - expiredAt >= 7 * day))
    return { state, days: age === null ? null : Math.floor(age / day), alert: Boolean(alert) }
  })
  return verdict('Client verification dates and changes checked.', { results },
    results.some(row => row.alert) ? 'alert' : results.some(row => row.state !== 'verified') ? 'digest' : 'ok')
}
