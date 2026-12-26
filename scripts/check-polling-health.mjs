import { run } from './monitors/common.mjs'
import { polling } from './monitors/house.mjs'

await run(polling, { 'base-url': { type: 'string' }, 'key-file': { type: 'string' } })
