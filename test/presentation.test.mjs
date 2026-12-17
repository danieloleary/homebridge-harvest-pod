import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { designTokens, instruments } from '../packages/core/presentation.mjs'
import { repo } from './support.mjs'

test('the canonical instruments agree with the README and the presentation guide order', () => {
  const readme = readFileSync(join(repo, 'README.md'), 'utf8')
  const appleHome = readme.match(/^## What you get in Apple Home\n([\s\S]*?)(?=^## )/m)?.[1] ?? ''
  const readmeRows = [...appleHome.matchAll(/^\| [1-6] \| ([^|]+?) \|/gm)]
  const presentation = readFileSync(join(repo, 'docs', 'ACCESSORY-PRESENTATION.md'), 'utf8')
  const guideRows = [...presentation.matchAll(/^\| [1-6] \| ([^|]+?) \|/gm)]
  const expected = instruments.map(({ name }) => name)
  assert.deepEqual(readmeRows.map(([, name]) => name), expected)
  assert.deepEqual(guideRows.map(([, name]) => name), expected)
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
    cool: '#5B8DEF',
    muted: '#8A9199',
  })
  assert.equal(designTokens.vessel.fill, 'waterGradient')
  assert.deepEqual(designTokens.freshness.stale, { saturation: 0.2, opacity: 0.55, showAgeInWords: true })
})

test('the packaged and docs logos use the same blue vessel and Ink wheat', () => {
  const logo = readFileSync(join(repo, 'assets/logo.svg'), 'utf8')
  assert.equal(logo, readFileSync(join(repo, 'docs/images/logo.svg'), 'utf8'))
  const { color, radiusPx } = designTokens
  const stops = [...logo.matchAll(/stop-color="([^"]+)"/g)]
  assert.deepEqual(stops.map(([, value]) => value), [
    color.waterGradient.surface, color.waterGradient.middle, color.waterGradient.deep,
  ])
  assert.ok(logo.includes('fill="url(#liquid)"'))
  assert.ok(logo.includes(`<g fill="${color.ink}">`))
  assert.ok(logo.includes(`fill="${color.paper}"`))
  // The clip, background and outline must agree at the water's edge.
  const corners = [...logo.matchAll(/<rect [^>]*rx="(\d+)"/g)]
  assert.deepEqual(corners.map(([, radius]) => Number(radius)), Array(3).fill(radiusPx.vessel))
})
