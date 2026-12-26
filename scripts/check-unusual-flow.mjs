import { run } from './monitors/common.mjs'
import { unusualFlow } from './monitors/logger.mjs'

await run(unusualFlow, { 'db': { type: 'string' } })
