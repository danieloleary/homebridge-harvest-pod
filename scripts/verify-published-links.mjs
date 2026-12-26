import { releaseNotes } from './check-release-notes.mjs'
import { readFileSync } from 'node:fs'
import { toolDefinitions } from '../packages/mcp/tools.mjs'

const repository = 'https://github.com/danieloleary/homebridge-harvest-pod'
const site = 'https://danieloleary.github.io/homebridge-harvest-pod'
const main = 'https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/'
const readme = main + 'README.md'
const { version } = JSON.parse(readFileSync(new URL('../packages/homebridge/package.json', import.meta.url)))

// Run only after the authorized GitHub release and Pages updates. The candidate
// checks are entirely local; this gate reads the actual published destinations.
export async function verifyPublishedLinks(expectedVersion, get = fetch, notes = releaseNotes(expectedVersion)) {
  const release = repository + '/releases/tag/v' + expectedVersion
  const manifestUrl = main + 'package.json'
  const manifest = await get(manifestUrl, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (!manifest.ok) throw new Error(`Published destination failed (${manifest.status}): ${manifestUrl}`)
  const rootPackage = await manifest.json()
  if (rootPackage?.version !== expectedVersion) {
    throw new Error(`GitHub main package.json version differs: expected ${expectedVersion}, found ${rootPackage?.version}`)
  }
  const url = 'https://api.github.com/repos/danieloleary/homebridge-harvest-pod/releases/tags/v' + expectedVersion
  const response = await get(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`Published destination failed (${response.status}): ${url}`)
  verifyReleaseRecord(await response.json(), expectedVersion, notes)
  const summary = `Harvest Pod for Homebridge v${expectedVersion} · ${toolDefinitions.length} read-only MCP tools`
  for (const url of [release, readme, site + '/', site + '/demo.html', site + '/llms.txt']) {
    const response = await get(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`Published destination failed (${response.status}): ${url}`)
    const content = await response.text()
    if (url === release) continue
    if (!content.includes(summary)) throw new Error(`Published release copy differs: ${url}`)
    if (url === readme && !content.includes(`](${release})`)) {
      throw new Error('Published README release notes link differs.')
    }
  }
  return { status: 'verified', version: expectedVersion, release, checkedAt: new Date().toISOString() }
}

export function verifyReleaseRecord(record, version, notes) {
  if (record?.tag_name !== 'v' + version || record.draft !== false || !Number.isFinite(Date.parse(record.published_at))) {
    throw new Error('GitHub release record is unpublished or has the wrong tag.')
  }
  const normalize = text => text.replaceAll('\r\n', '\n').replace(/\n+$/, '')
  if (typeof record.body !== 'string' || !record.body.trim() || normalize(record.body) !== normalize(notes)) {
    throw new Error('GitHub release notes differ from the checked-in body.')
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await verifyPublishedLinks(version), null, 2))
  } catch (error) {
    console.error('Published link verification failed. ' + error.message)
    process.exitCode = 1
  }
}
