import { run } from './monitors/common.mjs'
import { clientExpiry } from './monitors/maintenance.mjs'

await run(clientExpiry)
