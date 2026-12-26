import { run } from './monitors/common.mjs'
import { fieldPresence } from './monitors/logger.mjs'

await run(fieldPresence, { 'db': { type: 'string' } })
