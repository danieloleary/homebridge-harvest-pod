import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { marked } from 'marked'
import { designTokens, instruments } from '../packages/core/presentation.mjs'
import { repo } from './support.mjs'

function readmeInstrumentRows(readme) {
  const tables = marked.lexer(readme).filter((token) => token.type === 'table' &&
    token.header[0]?.text === 'Suggested order' && token.header[1]?.text === 'Accessory')
  assert.equal(tables.length, 1, 'Expected one Apple Home accessory table in the README')
  return tables[0].rows.map(([order, accessory]) => [order.text, accessory.text])
}

test('the README accessory table can follow a renamed heading', () => {
  const readme = [
    '## Readings', '',
    '| Order | Other |', '| --- | --- |', '| 1 | Ignore this |', '',
    '## Renamed section', '',
    '| Suggested order | Accessory | Shows |', '| --- | --- | --- |',
    '| 1 | Fixture Sensor | A reading |', '',
    '```md', '| Suggested order | Accessory |', '| --- | --- |',
    '| 1 | Ignore this example |', '```',
  ].join('\r\n')
  assert.deepEqual(readmeInstrumentRows(readme), [['1', 'Fixture Sensor']])
  assert.throws(() => readmeInstrumentRows('## Apple Home'), /Expected one Apple Home accessory table/)
})

test('the canonical instruments agree with the README and the presentation guide order', () => {
  const readme = readFileSync(join(repo, 'README.md'), 'utf8')
  const presentation = readFileSync(join(repo, 'docs', 'ACCESSORY-PRESENTATION.md'), 'utf8')
  const guideRows = [...presentation.matchAll(/^\| ([1-6]|Optional) \| ([^|]+?) \|/gm)]
  const expected = instruments.map(({ name }) => name)
  const defaults = expected.filter(name => name !== 'Hot Water Temp')
  assert.deepEqual(readmeInstrumentRows(readme), defaults.map((name, index) => [String(index + 1), name]))
  assert.match(readme, /\*\*Hot Water Temp\*\* appears only with a verified delivery probe/)
  assert.deepEqual(guideRows.map(([, , name]) => name), expected)
  assert.deepEqual(guideRows.filter(([, order]) => order === 'Optional').map(([, , name]) => name), ['Hot Water Temp'])
  for (const { icon, name, appleIcon } of instruments) {
    const line = presentation.split('\n').find((row) => row.includes(`| ${name} |`))
    assert.ok(line?.includes(`\`${icon}\``) && line.includes(`| ${appleIcon} |`))
  }
})

test('design v2 material and vessel tokens remain aligned with the revised authority', () => {
  assert.equal(designTokens.revision, 2)
  assert.deepEqual(designTokens.radiusPx, { vessel: 22, card: 24, cardMinimum: 16, chip: 999 })
  assert.deepEqual(designTokens.material, {
    cardSurface: { color: 'paper', opacity: 0.72 },
    darkSurface: { color: 'ink', opacity: 0.78 },
    backdrop: { saturation: 1.6, blurPx: 18 },
    hairline: { color: '#FFFFFF', opacity: 0.5, widthPx: 1 },
    shadow: { color: 'ink', opacity: 0.1, offsetXPx: 0, offsetYPx: 8, blurPx: 28 },
    liquidHighlight: { color: '#FFFFFF', opacity: 0.35, blurred: true },
  })
  // Pin the design decision independently of the JSON served to both UIs.
  assert.deepEqual(designTokens.color, {
    ink: '#101418',
    paper: '#F7F4EF',
    heatGradient: { lowCharge: '#FFB03A', highCharge: '#FF6B35' },
    waterGradient: { surface: '#8ECDF5', middle: '#3E9BE0', deep: '#1668B4' },
    charge: { green: '#239B63', amber: '#E49A20', red: '#D94740' },
    cool: '#5B8DEF',
    muted: '#8A9199',
  })
  assert.equal(designTokens.vessel.fill, 'waterGradient')
  assert.deepEqual(designTokens.freshness.stale, { saturation: 0.2, opacity: 0.55, showAgeInWords: true })
})

test('Pages favicon and header share the Harv home-screen icon', () => {
  const layout = readFileSync(join(repo, 'docs/_layouts/default.html'), 'utf8')
  const icon = '/images/harv/icon-192.png'
  for (const tag of ['<link rel="icon"', '<img src=']) {
    assert.ok(layout.split('\n').some(line => line.includes(tag) && line.includes(icon)))
  }
  assert.deepEqual(readFileSync(join(repo, 'docs', icon)),
    readFileSync(join(repo, 'packages/homebridge/homebridge-ui/public/pwa/icon-192.png')))
})
