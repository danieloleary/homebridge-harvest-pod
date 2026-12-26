import { run } from './monitors/common.mjs'
import { storageHealth } from './monitors/logger.mjs'

await run(storageHealth, { 'db': { type: 'string' } })
