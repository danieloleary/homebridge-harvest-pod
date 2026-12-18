import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { packInventory, stagePackage } from '../scripts/pack-local.mjs'
import { scratch } from './support.mjs'

test('npm stages only owner docs and resolves their local links', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const guides = ['ACCESSORY-PRESENTATION.md', 'CONNECT-YOUR-AGENT.md', 'HOME-ASSISTANT.md', 'PAIRED-WALKTHROUGH.md', 'PRIVACY.md',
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


test('the reviewed package inventory is exact and the lab and workspace schema stay outside it', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(root.length + 1))
    .sort()
  assert.deepEqual(files, packInventory)
  for (const file of ['packages/homebridge/remote-connector.mjs', 'packages/mcp/remote-contract.mjs',
    'packages/mcp/remote-relay.mjs', 'packages/homebridge/config.schema.json']) {
    assert.ok(!existsSync(join(root, file)), file)
  }
  const schema = JSON.parse(readFileSync(join(root, 'config.schema.json'), 'utf8'))
  assert.equal(schema.customUiPath, 'packages/homebridge/homebridge-ui')
  for (const file of ['server.js', 'public/index.html']) {
    assert.ok(existsSync(join(root, schema.customUiPath, file)))
  }
})
