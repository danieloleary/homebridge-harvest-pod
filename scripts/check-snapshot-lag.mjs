import { run } from './monitors/common.mjs'
import { snapshotLag } from './monitors/logger.mjs'

await run(snapshotLag, { 'db': { type: 'string' } })
