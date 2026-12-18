// The settings preview uses the same cadence and backoff as the bridge.
export function pollInterval(seconds) {
  return Number.isInteger(seconds) && seconds >= 300 && seconds <= 3600 ? seconds : 300
}

export function retryInterval(seconds) {
  return Math.min(seconds * 2, 3600)
}

export function nextPollInterval(status, base, previousDelay) {
  return status === 'unavailable' || status === 'dead' ? retryInterval(previousDelay) : base
}

// A single preview estimates the schedule from the base interval. It cannot
// inspect an already-running bridge's retry state or predict the next sample.
export function pollingPreview(meta, seconds, startedAt, completedAt) {
  const intervalSeconds = pollInterval(seconds)
  const nextDelaySeconds = nextPollInterval(meta.status, intervalSeconds, intervalSeconds)
  const retryDelaySeconds = retryInterval(nextDelaySeconds)
  const observationTime = Date.parse(meta.observedAt)
  const sourceLagMs = Number.isFinite(observationTime) ? Math.max(0, completedAt - observationTime) : null
  const readDurationMs = Math.max(0, completedAt - startedAt)
  return { intervalSeconds, nextDelaySeconds, retryDelaySeconds, sourceLagMs, readDurationMs }
}
