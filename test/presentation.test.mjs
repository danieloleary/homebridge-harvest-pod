import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { designTokens, instruments } from '../packages/core/presentation.mjs'
import { repo } from './support.mjs'

test('the canonical instruments agree with the docs and README favorites order', () => {
  for (const path of ['README.md', 'docs/ACCESSORY-PRESENTATION.md']) {
    const read = readFileSync(join(repo, path), 'utf8')
    const rows = [...read.matchAll(/^\| [1-6] \| ([^|]+?) \|/gm)]
    assert.deepEqual(rows.map(([, name]) => name), instruments.map(({ name }) => name))
  }
  const presentation = readFileSync(join(repo, 'docs', 'ACCESSORY-PRESENTATION.md'), 'utf8')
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
  assert.deepEqual(designTokens.color.heatGradient, { lowCharge: '#FFB03A', highCharge: '#FF6B35' })
  assert.deepEqual(designTokens.color.waterGradient, { surface: '#8ECDF5', middle: '#3E9BE0', deep: '#1668B4' })
  assert.equal(designTokens.vessel.fill, 'waterGradient')
  assert.deepEqual(designTokens.freshness.stale, { saturation: 0.2, opacity: 0.55, showAgeInWords: true })
})
