const minute = 60_000
const auditLimit = 128
const limits = { owner: 120, household: 120, denied: 30 }
const householdKeyLimit = 12

export function queryAccess(clock) {
  let windowEnds = clock() + minute
  const audit = []
  const counts = new Map()

  return {
    retryAfter(scope, keyId) {
      const now = clock()
      if (now >= windowEnds) {
        counts.clear()
        windowEnds = now + minute
      }
      const total = counts.get(scope) ?? 0
      const perKey = counts.get(keyId) ?? 0
      if (total >= limits[scope] || perKey >= householdKeyLimit) {
        return Math.ceil((windowEnds - now) / 1000)
      }
      counts.set(scope, total + 1)
      // The aggregate limit also bounds the number of key IDs in memory.
      if (keyId) counts.set(keyId, perKey + 1)
      return 0
    },
    record(scope, keyId, operation, response) {
      const entry = {
        at: new Date().toISOString(), level: scope === 'denied' ? 'warn' : 'info',
        scope, keyId, operation, tool: null, httpStatus: null,
      }
      audit.push(entry)
      if (audit.length > auditLimit) audit.shift()
      response.once('finish', () => { entry.httpStatus = response.statusCode })
      return (tool) => { entry.tool = tool }
    },
    entries: () => audit,
  }
}
