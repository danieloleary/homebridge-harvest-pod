import { run } from './monitors/common.mjs'
import { ciHealth } from './monitors/maintenance.mjs'

await run(ciHealth)
