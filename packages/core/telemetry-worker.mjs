import { parentPort, workerData } from 'node:worker_threads'
import { currentDraw } from './answers.mjs'
import { recentHistory } from './forecast.mjs'
import { flowSummary, heatRuntime } from './history.mjs'
import { loggerTransport } from './logger-db.mjs'
import { sharedNative } from './pod-spacing.mjs'
import { nativeTransport, podOrigin } from './native.mjs'
import { withTemperatureSupplement } from './temp-supplement.mjs'
import { PodError } from './model.mjs'
import { nativeHistory } from './native-history.mjs'
import { reapSnapshots } from './storage.mjs'

const { source, input, storagePath, owner, host, deliveryTemperatureSource } = workerData
const loggerStore = source === 'logger-db'
  ? loggerTransport(input, { retainSnapshot: true, storagePath, owner, deliveryTemperatureSource }) : null
const store = source === 'logger-db'
  ? (typeof host === 'string' && host ? withTemperatureSupplement(loggerStore, {
      // A bad optional address or a cooldown must never block the logger.
      latest: () => sharedNative(nativeTransport({ host }), podOrigin(host), storagePath, Date.now).latest(),
    }) : loggerStore)
  : nativeHistory(storagePath, input)
const handlers = {
  ...store,
  recover: () => reapSnapshots(storagePath),
  draw: (latest, earlierDraw, historyFloor) => currentDraw(latest, earlierDraw, store.flowBefore, historyFloor),
  async recent(latest, historyFloor) { return recentHistory(store.history, latest, historyFloor) },
  async flow(from, to) { return flowSummary(await store.history(from, to)) },
  async runtime(from, to) { return heatRuntime(await store.history(from, to)) },
}

parentPort.on('message', async ({ id, method, args }) => {
  try {
    parentPort.postMessage({ id, result: await handlers[method](...args) })
  } catch (error) {
    // Preserve code and safe wording across the worker boundary.
    const failure = error instanceof PodError
      ? { code: error.code, message: error.message }
      : { code: error.code, errstr: error.errstr }
    parentPort.postMessage({ id, failure })
  }
})
