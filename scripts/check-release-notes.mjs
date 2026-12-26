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
import { marked } from 'marked'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const grandfathered = new Set(['1.6.1', '1.6.2', '1.6.3', '1.6.4', '1.6.5'])

function hasOrderLink(body) {
  const destinations = []
  marked.walkTokens(marked.lexer(body), token => {
    if (token.type === 'link' || token.type === 'image') destinations.push(token.href)
  })
  return destinations.some(href => {
    try {
      const url = new URL(href)
      return url.protocol === 'https:' && url.host === 'www.harvest-thermal.com' &&
        url.pathname === '/' && !url.username && !url.password
    } catch {
      return false
    }
  })
}

export function releaseNotes(version, file = join(root, 'docs', 'releases', `v${version}.md`)) {
  if (!existsSync(file)) throw new Error(`Release notes missing for v${version}.`)
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  const heading = text.search(/^# /m)
  const body = heading < 0 ? '' : text.slice(heading)
  const sections = ['What changed', 'What you need to do']
  if (!grandfathered.has(version)) sections.push('New to Harvest?')
  const missing = sections.filter(title => {
    const section = body.split('\n## ' + title + '\n')[1]?.split(/^#{1,2} /m)[0]
    return !section?.replace(/^#.*$/gm, '').trim()
  })
  if (!body) missing.push('title')
  if (!grandfathered.has(version)) {
    if (!hasOrderLink(body)) missing.push('order link')
    if (!body.includes('Harvest Thermal does not sponsor or endorse')) missing.push('independence line')
  }
  if (body.includes('—')) missing.push('no em dashes')
  if (missing.length) throw new Error(`Release notes for v${version} are incomplete: ${missing.join(', ')}`)
  return body
}

if (import.meta.main) {
  try {
    releaseNotes(pkg.version)
    console.log(`Release notes present and complete for v${pkg.version}.`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
