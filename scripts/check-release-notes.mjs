// Release notes gate: the current package version must have a checked-in
// notes file, complete, before anything ships. The GitHub release is
// published from this file, so the checked text and the public text match.
// Homebridge shows these notes to users when they update.
//
// The "New to Harvest?" closing block is required for every release after
// v1.6.5. The v1.6.1 to v1.6.5 notes were backfilled on Dec 23, 2026 and
// the owner chose to leave those published notes as they are, so they are
// grandfathered without the block.
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const file = join(root, 'docs', 'releases', `v${version}.md`)
const grandfathered = new Set(['1.6.1', '1.6.2', '1.6.3', '1.6.4', '1.6.5'])

const required = [
  ['## What changed', 'a "What changed" section'],
  ['## What you need to do', 'a "What you need to do" section'],
]
if (!grandfathered.has(version)) {
  required.push(
    ['## New to Harvest?', 'the "New to Harvest?" closing section'],
    ['https://www.harvest-thermal.com/', 'the Harvest Thermal order link'],
    ['Harvest Thermal does not sponsor or endorse', 'the independence line'],
  )
}

if (!existsSync(file)) {
  console.error(`Release notes missing for v${version}: expected docs/releases/v${version}.md`)
  console.error('Write the notes from docs/HARV-RELEASE-NOTES.md guidance, then release.')
  process.exit(1)
}
const text = readFileSync(file, 'utf8')
const missing = required.filter(([needle]) => !text.includes(needle)).map(([, label]) => label)
if (text.includes('—')) missing.push('no em dashes (found one)')
if (missing.length) {
  console.error(`Release notes for v${version} are incomplete: missing ${missing.join(', ')}`)
  process.exit(1)
}
console.log(`Release notes present and complete for v${version}.`)
