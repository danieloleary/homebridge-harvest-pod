import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, webkit } from 'playwright'
import { podState, transportFor } from '../packages/core/index.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { fixtureTime, loggerFixture, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const executablePath = process.env.HARVEST_CHROMIUM
const browserName = process.env.HARVEST_UI_BROWSER ?? (executablePath ? 'chromium' : 'webkit')
const minute = 60_000

test('Harv installs its shell, shows the shared estimates and ages offline until expiry', { timeout: testTimeout(45_000) }, async t => {
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  t.after(() => keys.close())
  const { id, key } = keys.generate('Synthetic PWA')
  const owner = randomBytes(24).toString('hex')
  const rows = [
    { time: fixtureTime - 10 * minute, gallons: 110, power: 1500 },
    { time: fixtureTime - 5 * minute, gallons: 122, power: 1500 },
    { time: fixtureTime, gallons: 136, power: 1500 },
  ]
  let now = fixtureTime + 10_000
  const { path } = loggerFixture(t, { rows })
  const state = podState(transportFor({ dbPath: path }), { now: () => now })
  await state.refresh()
  const expected = state.read().answers
  assert.ok(expected.time_to_full.minutes_to_full > 0)
  const app = localHttpServer(state, { listenerPort: 0, agentToken: owner }, undefined, { storagePath })
  await once(app, 'listening')
  t.after(() => new Promise(resolve => { app.close(resolve); app.closeAllConnections() }))
  let requests = 0
  app.on('request', request => { if (request.url === '/pwa/glance.json') requests++ })
  const engine = browserName === 'chromium' ? chromium : webkit
  const context = await engine.launchPersistentContext(scratch(t), {
    ...(browserName === 'chromium' && { executablePath }),
    viewport: { width: 390, height: 844 }, timezoneId: 'UTC',
    colorScheme: 'light', reducedMotion: 'reduce',
  })
  t.after(() => context.close())
  t.diagnostic(`Browser: ${browserName} ${context.browser()?.version() ?? 'persistent context'}`)
  const page = context.pages()[0]
  page.setDefaultTimeout(8_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install({ time: new Date(now) })
  // Screenshot and browser scheduling must not consume the five-minute interval.
  await page.clock.pauseAt(new Date(now + 1000))
  await page.goto('http://127.0.0.1:' + app.address().port + '/pwa/')
  assert.equal(await page.title(), 'Harv · Thermal Battery')
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL.endsWith('/pwa/sw.js')), true)
  if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page)
    const manifest = await cdp.send('Page.getAppManifest')
    assert.deepEqual(manifest.errors, [])
    const installability = await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(installability.installabilityErrors, [])
  }

  async function connect(value) {
    try {
      await page.getByLabel('Household key').fill(value)
      await page.getByRole('button', { name: 'Connect', exact: true }).click()
    } catch (error) {
      throw new Error(error.message.replaceAll(value, '[redacted]'))
    }
  }
  async function screenshot(name) {
    if (!process.env.HARVEST_PWA_SCREENSHOTS) return
    await page.evaluate(() => {
      const label = document.createElement('p')
      label.id = 'fixture-label'
      label.className = 'hint'
      label.textContent = 'Synthetic fixture'
      document.querySelector('header').after(label)
    })
    await page.screenshot({ path: join(process.env.HARVEST_PWA_SCREENSHOTS, name + '.png') })
    await page.locator('#fixture-label').evaluate(el => el.remove())
  }

  await connect(owner)
  await page.getByText('Enter a household key from Homebridge settings.').waitFor()
  assert.equal(requests, 0)
  await connect(key)
  await page.getByText('Fresh', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '62')
  assert.equal(await page.locator('#showers').textContent(), String(expected.showers_available.showers_available))
  assert.equal(await page.locator('#baths').textContent(), String(expected.showers_available.baths_available))
  assert.equal(await page.locator('#refill').textContent(), 'About ' + expected.time_to_full.minutes_to_full + ' min')
  assert.equal(await page.locator('#refill-detail').textContent(), 'Charging now')
  assert.equal(await page.locator('#arc').getAttribute('stroke-dasharray'), '62.1 100')
  assert.equal(await page.locator('#harv').getAttribute('data-level'), 'half')
  assert.equal(await page.locator('#observed').textContent(), 'Observed 2026-01-01 12:00:00 UTC')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.ok(await page.locator('#observed').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
  const cache = await page.evaluate(async () => {
    const shell = await caches.open('harv-glance-v7')
    return (await shell.keys()).map(request => new URL(request.url).pathname)
  })
  assert.ok(cache.includes('/pwa/'))
  assert.ok(!cache.includes('/pwa/glance.json'))
  assert.equal(requests, 1)
  await screenshot('pwa-15-fresh')
  await page.getByText('Tank top 138.2 °F · Hot water –').waitFor()
  await page.getByRole('button', { name: 'Show °C' }).click()
  await page.getByText('Tank top 59 °C · Hot water –').waitFor()
  assert.equal(requests, 1)
  await page.setViewportSize({ width: 320, height: 740 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  assert.equal(await page.locator('header').evaluate(el => el.getBoundingClientRect().height), 44)
  await page.setViewportSize({ width: 390, height: 844 })

  await page.clock.fastForward(299_000)
  assert.equal(requests, 1)
  now += 300_000
  await page.clock.fastForward(2_000)
  await page.getByText(/5 minutes ago/).waitFor()
  await page.waitForFunction(() => document.querySelector('#capacity-note').textContent.includes('missed'))
  assert.equal(requests, 2)
  assert.equal(await page.locator('#observed').textContent(), 'Observed 2026-01-01 12:00:00 UTC')

  await context.setOffline(true)
  await page.getByText('Offline · stale', { exact: true }).waitFor()
  await page.reload()
  await page.getByText('Offline · stale', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '62')
  await page.getByRole('button', { name: 'Show °F' }).waitFor()
  await page.getByText('Tank top – · Hot water –').waitFor()
  assert.equal(await page.locator('#baths').textContent(), '–')
  assert.equal(await page.locator('#showers').textContent(), '–')
  assert.equal(await page.locator('#refill').textContent(), '–')
  assert.equal(await page.locator('#instruments').evaluate(el => getComputedStyle(el).filter), 'saturate(0.2) opacity(0.55)')
  await page.clock.fastForward(13 * minute)
  await page.getByText(/18 minutes ago/).waitFor()
  await screenshot('pwa-15-offline')
  // Synthetic saved reading from an older client. Keep it stale and reject impossible cached values.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('harv-glance-v1'))
    saved.past.percent = 120
    saved.past.gallons = -10
    localStorage.setItem('harv-glance-v1', JSON.stringify(saved))
  })
  await page.reload()
  await page.getByText('Offline · stale', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '–')
  assert.equal(await page.locator('#arc').getAttribute('stroke-dasharray'), '0 100')
  assert.equal(await page.locator('#gallons').textContent(), 'Charge unavailable')
  await page.clock.fastForward(42 * minute)
  await page.getByText('Offline · expired', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '–')
  assert.equal(await page.locator('#harv').getAttribute('data-level'), 'unknown')
  assert.equal(requests, 2)

  keys.revoke(id)
  // Make the next read due without firing its request timeout. WebKit can
  // start the fetch as soon as the browser comes back online.
  const due = await page.evaluate(() => Date.now() + 301_000)
  await page.clock.setSystemTime(due)
  const denied = page.waitForResponse(response => new URL(response.url()).pathname === '/pwa/glance.json' && response.status() === 401)
  await context.setOffline(false)
  await page.clock.runFor(1000)
  await denied
  await page.getByText(/That household key no longer opens Harv/).waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('harv-glance-v1') === null), true)
  assert.equal(await page.locator('#glance').isHidden(), true)
  assert.deepEqual(errors, [])
  const freshKey = keys.generate('Synthetic replacement').key
  await connect(freshKey)
  await page.locator('#glance').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  assert.equal(await page.evaluate(() => localStorage.getItem('harv-glance-v1') === null), true)
  assert.equal(await page.getByLabel('Household key').inputValue(), '')
})
