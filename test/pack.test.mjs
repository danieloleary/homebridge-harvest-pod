import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { stagePackage } from '../scripts/pack-local.mjs'
import { scratch } from './support.mjs'

test('npm stages only owner docs and resolves their local links', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const guides = ['ACCESSORY-PRESENTATION.md', 'CONNECT-YOUR-AGENT.md', 'HOME-ASSISTANT.md', 'PAIRED-WALKTHROUGH.md',
      'REMOTE-PILOT-15.md', 'REMOTE-PILOT-PRIVACY.md', 'SAFETY-AND-FAILURE-MODES.md', 'SIRI-FAMILY-TEST.md']
  assert.deepEqual(readdirSync(join(root, 'docs')).sort(), [...guides, 'images'])
  assert.deepEqual(readdirSync(join(root, 'docs/images')), ['harv', 'paired-room.svg', 'paired-stale.svg', 'thermal-battery.png'])
  for (const file of ['MAINTENANCE.md', 'llms.txt']) assert.ok(!existsSync(join(root, file)))

  for (const file of ['README.md', 'CHANGELOG.md', ...guides.map(guide => join('docs', guide))]) {
    const markdown = readFileSync(join(root, file), 'utf8')
    for (const [, href] of markdown.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:[a-z]+:|#)/i.test(href)) continue
      assert.ok(existsSync(join(root, dirname(file), href.split('#')[0])), `${file} links to missing ${href}`)
    }
  }
})
