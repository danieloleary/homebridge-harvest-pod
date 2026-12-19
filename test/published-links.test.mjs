import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyPublishedLinks } from '../scripts/verify-published-links.mjs'

const version = '9.8.7'
const release = 'https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v' + version
const copy = `Harvest Pod for Homebridge v${version} · 21 read-only MCP tools`
const body = `${copy}\n[Release notes](${release})`

test('published links are checked separately against released destinations', async () => {
  const urls = []
  const result = await verifyPublishedLinks(version, async (url, options) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    return new Response(body)
  })
  assert.equal(result.status, 'verified')
  assert.equal(result.release, release)
  assert.equal(urls.length, 5)
  assert.equal(urls[0], release)
})

test('a missing GitHub release or stale published copy fails the published gate', async () => {
  await assert.rejects(verifyPublishedLinks(version, async () => new Response('', { status: 404 })), /Published destination failed/)
  await assert.rejects(verifyPublishedLinks(version, async () => new Response('old release copy')), /Published release copy differs/)
  await assert.rejects(verifyPublishedLinks(version, async () => new Response(copy)), /README release notes link differs/)
})
