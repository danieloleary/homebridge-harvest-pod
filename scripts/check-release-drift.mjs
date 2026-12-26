import { run } from './monitors/common.mjs'
import { releaseDrift } from './monitors/maintenance.mjs'

await run(releaseDrift)
