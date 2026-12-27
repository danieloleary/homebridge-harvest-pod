import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { packageMetadataProblems, packInventory, stagePackage } from '../scripts/pack-local.mjs'
import { scratch } from './support.mjs'

test('release metadata rejects workspace version drift and missing Homebridge keywords', () => {
  const version = '9.8.7'
  const workspace = { version }
  const manifest = { version, keywords: ['homebridge-plugin', 'supports-hap'] }
  const lock = { version, packages: { '': { version }, 'packages/homebridge': { version } } }
  assert.deepEqual(packageMetadataProblems(workspace, manifest, lock), [])

  const cases = [
    [{ version: '0.0.0' }, manifest, lock, /package\.json — expected version 9\.8\.7/],
    [workspace, manifest, { ...lock, version: '9.8.6' }, /top-level/],
    [workspace, manifest, { ...lock, packages: { ...lock.packages, '': { version: '9.8.6' } } }, /root package/],
    [workspace, manifest, { ...lock, packages: { ...lock.packages, 'packages/homebridge': { version: '9.8.6' } } }, /Homebridge workspace/],
    [workspace, { ...manifest, keywords: ['homebridge-plugin'] }, lock, /missing keyword supports-hap/],
    [workspace, { ...manifest, keywords: ['supports-hap'] }, lock, /missing keyword homebridge-plugin/],
    [workspace, { ...manifest, keywords: 'supports-hap homebridge-plugin' }, lock, /missing keyword supports-hap/],
  ]
  for (const [rootManifest, pluginManifest, lockfile, diagnostic] of cases) {
    assert.match(packageMetadataProblems(rootManifest, pluginManifest, lockfile).join('\n'), diagnostic)
  }
})

test('staging carries the synchronized version and HAP keyword into the npm manifest', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const workspace = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  const source = JSON.parse(readFileSync(new URL('../packages/homebridge/package.json', import.meta.url)))
  const packed = JSON.parse(readFileSync(join(root, 'package.json')))
  assert.equal(packed.version, workspace.version)
  assert.equal(packed.version, source.version)
  assert.deepEqual(packed.keywords, source.keywords)
  assert.ok(packed.keywords.includes('homebridge-plugin'))
  assert.ok(packed.keywords.includes('supports-hap'))
})

test('npm stages only owner docs and resolves their local links', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const guides = ['ACCESSORY-PRESENTATION.md', 'CONNECT-YOUR-AGENT.md', 'HOME-ASSISTANT.md', 'PAIRED-WALKTHROUGH.md', 'PRIVACY.md',
      'REMOTE-PILOT-15.md', 'REMOTE-PILOT-PRIVACY.md', 'SAFETY-AND-FAILURE-MODES.md', 'SIRI-FAMILY-TEST.md']
  assert.deepEqual(readdirSync(join(root, 'docs')).sort(), [...guides, 'assets', 'images'])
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

test('the pack includes the Harv verification, settings and install icons at their advertised sizes', (t) => {
  const root = scratch(t)
  stagePackage(root)
  const ui = 'packages/homebridge/homebridge-ui/public'
  function icon(path, size) {
    assert.ok(packInventory.includes(path), path)
    const png = readFileSync(join(root, path))
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], path)
    return png
  }
  const verification = 'assets/homebridge-harvest-pod.png'
  const readme = readFileSync(join(root, 'README.md'), 'utf8')
  const raw = 'https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main'
  assert.ok(readme.includes(`src="${raw}/${verification}"`))
  assert.ok(readme.includes(`](${raw}/docs/images/harv/harv.png)`))
  assert.deepEqual(icon(verification, 100), icon(`${ui}/homebridge-harvest-pod.png`, 100))
  for (const size of [192, 512]) icon(`${ui}/pwa/icon-${size}.png`, size)
})

test('the packed Claude Desktop guide uses synthetic runtimes and a generic reconnect example', t => {
  const root = scratch(t)
  stagePackage(root)
  const guide = readFileSync(join(root, 'docs/CONNECT-YOUR-AGENT.md'), 'utf8')
  const desktop = guide.split('## Claude Desktop\n')[1].split('## ')[0]
  assert.ok(!/live Pod|live system|upgraded live|the house still ran/i.test(desktop),
    'The packed guide must omit household observations and live upgrade details.')
  assert.match(desktop, /synthetic example/i)
  assert.match(desktop, /fully quit and reopen your agent app/)
  assert.match(desktop, /last_charge_start/)
})
