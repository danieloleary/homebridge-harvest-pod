import { Worker } from 'node:worker_threads'
import { PodError } from './model.mjs'
import { removeSnapshot, snapshotName } from './storage.mjs'

export function workerTransport(source, input, storagePath, onEvent = () => {}, host, deliveryTemperatureSource) {
  const owner = snapshotName()
  const logger = source === 'logger-db'
  let worker
  let closed = false
  let nextId = 0
  const pending = new Map()
  const unavailable = () => new PodError(logger ? 'logger_unavailable' : 'history_unavailable',
    logger ? 'The logger reader is unavailable.' : 'Local Pod history is unavailable.')

  function start() {
    const active = new Worker(new URL('./telemetry-worker.mjs', import.meta.url), {
      workerData: { source, input, storagePath, owner, host, deliveryTemperatureSource },
    })
    active.on('message', ({ id, result, failure }) => {
      const { resolve, reject } = pending.get(id)
      pending.delete(id)
      if (!pending.size) active.unref()
      if (failure) {
        reject(failure.message ? new PodError(failure.code, failure.message) : Object.assign(new Error(), failure))
      } else resolve(result)
    })
    active.on('error', () => {
      // An exit follows, even for worker initialization errors.
    })
    active.on('exit', () => {
      worker = undefined
      for (const { reject } of pending.values()) reject(unavailable())
      pending.clear()
      // Explicit termination can interrupt a copy before its finally block.
      if (logger && storagePath) {
        try {
          removeSnapshot(storagePath, owner)
        } catch {
          onEvent('warn', 'snapshot_cleanup_failed', { source })
        }
      }
    })
    return active
  }

  function call(method, ...args) {
    if (closed) return Promise.reject(unavailable())
    const active = worker ??= start()
    const id = nextId++
    active.ref()
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      active.postMessage({ id, method, args })
    })
  }

  return {
    source,
    recover: () => call('recover'),
    ...(logger ? {
      latest: () => call('latest'),
      draw: (latest, earlierDraw, historyFloor) => call('draw', latest, earlierDraw, historyFloor),
    } : {
      record: (latest, now) => call('record', latest, now),
    }),
    history: (from, to) => call('history', from, to),
    recent: (latest, historyFloor) => call('recent', latest, historyFloor),
    flow: (from, to) => call('flow', from, to),
    runtime: (from, to) => call('runtime', from, to),
    async close() {
      const active = worker
      if (closed) return
      // Flush the native batch during a normal shutdown. A logger snapshot
      // is disposable, including when shutdown interrupts the first copy.
      const flushed = !logger && active ? call('close') : null
      closed = true
      try {
        await flushed
      } finally {
        await active?.terminate()
      }
    },
  }
}
