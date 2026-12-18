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

export function startPolling(state, refreshHomeKit, seconds) {
  // Existing faster intervals fall back to five minutes on upgrade.
  const base = pollInterval(seconds)
  let delay = base
  let timer
  let expiryTimer
  let polling = false
  let stopped = false

  function schedulePoll() {
    clearTimeout(timer)
    timer = setTimeout(poll, delay * 1000)
  }

  function callbackFailed(phase) {
    if (stopped) return
    clearTimeout(expiryTimer)
    delay = retryInterval(delay)
    try {
      state.faultPolling(phase)
    } catch {
      // The state is already faulted if its log sink throws.
    }
    try {
      if (!stopped) refreshHomeKit()
    } catch {
      // A second push failure leaves direct reads faulted. Retry once by timer.
    }
  }

  function scheduleExpiry() {
    clearTimeout(expiryTimer)
    const remaining = state.expiryDelay?.()
    if (remaining == null || stopped) return
    expiryTimer = setTimeout(() => {
      try {
        state.checkFreshness()
        refreshHomeKit()
        // Recheck the source deadline if the local clock moved during the wait.
        scheduleExpiry()
      } catch {
        callbackFailed('expiry')
        // An in-flight poll will schedule its own successor when it settles.
        if (!stopped && !polling) schedulePoll()
      }
    }, remaining)
  }

  async function poll() {
    polling = true
    try {
      const { meta } = await state.refresh()
      if (stopped) return
      scheduleExpiry()
      refreshHomeKit()
      // A stale observation can still describe the past. With no usable
      // observation, leave more time between attempts.
      delay = nextPollInterval(meta.status, base, delay)
    } catch {
      callbackFailed('poll')
    } finally {
      polling = false
      // Schedule after completion so slow reads never overlap.
      if (!stopped) schedulePoll()
    }
  }

  void poll()
  return () => {
    // A read in flight during shutdown must not restart the timer.
    stopped = true
    clearTimeout(timer)
    clearTimeout(expiryTimer)
  }
}
