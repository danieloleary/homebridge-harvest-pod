import assert from 'node:assert/strict'
import test from 'node:test'
import { releaseNotes } from '../scripts/check-release-notes.mjs'
import { scratch } from './support.mjs'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { verifyPublishedLinks } from '../scripts/verify-published-links.mjs'

const version = '9.8.7'
const release = 'https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v' + version
const copy = `Harvest Pod for Homebridge v${version} · 21 read-only MCP tools`
const body = `${copy}\n[Release notes](${release})`
const manifestUrl = 'https://raw.githubusercontent.com/danieloleary/homebridge-harvest-pod/main/package.json'
const api = 'https://api.github.com/repos/danieloleary/homebridge-harvest-pod/releases/tags/v' + version
const notes = '# Harv 9.8.7\n\n## What changed\n\nNew readings.\n\n## What you need to do\n\nRestart the app.\n'
const record = { tag_name: 'v' + version, body: notes.replaceAll('\n', '\r\n') + '\r\n', draft: false, published_at: '2026-01-01T00:00:00Z' }
const published = (content, overrides) => url => url === manifestUrl ? Response.json({ version })
  : url === api ? Response.json({ ...record, ...overrides }) : new Response(content)

test('published links are checked separately against released destinations', async () => {
  const urls = []
  const result = await verifyPublishedLinks(version, async (url, options) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    return published(body)(url)
  }, notes)
  assert.equal(result.status, 'verified')
  assert.equal(result.release, release)
  assert.equal(urls.length, 7)
  assert.equal(urls[0], manifestUrl)
  assert.ok(urls.includes(release))
  assert.ok(urls.includes(api))
})

test('a missing GitHub release or stale published copy fails the published gate', async () => {
  await assert.rejects(verifyPublishedLinks(version, async url => (
    url === release ? new Response('', { status: 404 }) : published(body)(url)
  ), notes), /Published destination failed/)
  await assert.rejects(verifyPublishedLinks(version, async url => (
    url === manifestUrl ? new Response('', { status: 404 }) : published(body)(url)
  ), notes), /Published destination failed/)
  await assert.rejects(verifyPublishedLinks(version, published('old release copy'), notes), /Published release copy differs/)
  await assert.rejects(verifyPublishedLinks(version, published(copy), notes), /README release notes link differs/)
})

test('published verification rejects the original GitHub root version mismatch', async () => {
  await assert.rejects(verifyPublishedLinks(version, async url => {
    assert.equal(url, manifestUrl)
    return Response.json({ version: '0.0.0' })
  }, notes), /GitHub main package.json version differs: expected 9\.8\.7, found 0\.0\.0/)
})

test('a successful release page cannot hide missing, different or unpublished notes', async () => {
  for (const overrides of [{ body: '' }, { body: '   \n' }, { body: notes.replace('9.8.7', '9.8.6') },
    { body: notes + ' ' }, { draft: true }, { published_at: null }, { tag_name: 'v9.8.6' }]) {
    await assert.rejects(verifyPublishedLinks(version, published(body, overrides), notes), /release (?:notes|record)/i)
  }
})

test('publication input is the vetted body without Pages metadata or empty sections', t => {
  const file = join(scratch(t), 'notes.md')
  assert.throws(() => releaseNotes(version, file), /missing/)
  const closing = '## New to Harvest?\nhttps://www.harvest-thermal.com/\nHarvest Thermal does not sponsor or endorse it.\n'
  writeFileSync(file, '# Harv 9.8.7\n## What changed\n\n## What you need to do\n' + closing)
  assert.throws(() => releaseNotes(version, file), /incomplete/)
  writeFileSync(file, '---\ntitle: Fixture\n---\n' + notes + closing)
  assert.equal(releaseNotes(version, file), notes + closing)
})

test('the order link must point to the Harvest HTTPS homepage', t => {
  const file = join(scratch(t), 'notes.md')
  const order = 'https://www.harvest-thermal.com/'
  const withOrder = markdown => {
    const input = notes + '## New to Harvest?\n' + markdown + '\nHarvest Thermal does not sponsor or endorse it.\n'
    writeFileSync(file, input)
    return () => releaseNotes(version, file)
  }

  for (const markdown of [
    `[Order](https://example.org/?next=${order})`,
    `[${order}](https://example.org/)`,
    `\`${order}\``,
    `[Order](${order}other)`,
    '[Order](http://www.harvest-thermal.com/)',
    '[Order](https://www.harvest-thermal.com.example.org/)',
  ]) {
    assert.throws(withOrder(markdown), /order link/, markdown)
  }

  for (const markdown of [
    order,
    `[Order](${order})`,
    `![Order](${order})`,
    `[Order][site]\n\n[site]: ${order}\n`,
    `[Other](../help) and [Order](${order})`,
  ]) {
    assert.doesNotThrow(withOrder(markdown), markdown)
  }
})
