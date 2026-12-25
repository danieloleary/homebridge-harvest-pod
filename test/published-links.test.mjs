import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyPublishedLinks } from '../scripts/verify-published-links.mjs'

const version = '9.8.7'
const release = 'https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v' + version
const copy = `Harvest Pod for Homebridge v${version} · 23 read-only MCP tools`
const body = `${copy}\n[Release notes](${release})`
const manifestUrl = 'https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/package.json'
const published = content => url => url === manifestUrl ? Response.json({ version }) : new Response(content)

test('published links are checked separately against released destinations', async () => {
  const urls = []
  const result = await verifyPublishedLinks(version, async (url, options) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    return published(body)(url)
  })
  assert.equal(result.status, 'verified')
  assert.equal(result.release, release)
  assert.equal(urls.length, 6)
  assert.equal(urls[0], manifestUrl)
  assert.equal(urls[1], release)
})

test('a missing GitHub release or stale published copy fails the published gate', async () => {
  await assert.rejects(verifyPublishedLinks(version, async url => (
    url === release ? new Response('', { status: 404 }) : published(body)(url)
  )), /Published destination failed/)
  await assert.rejects(verifyPublishedLinks(version, async url => (
    url === manifestUrl ? new Response('', { status: 404 }) : published(body)(url)
  )), /Published destination failed/)
  await assert.rejects(verifyPublishedLinks(version, published('old release copy')), /Published release copy differs/)
  await assert.rejects(verifyPublishedLinks(version, published(copy)), /README release notes link differs/)
})

test('published verification rejects the original GitHub root version mismatch', async () => {
  await assert.rejects(verifyPublishedLinks(version, async url => {
    assert.equal(url, manifestUrl)
    return Response.json({ version: '0.0.0' })
  }), /GitHub main package.json version differs: expected 9\.8\.7, found 0\.0\.0/)
})
