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
  const { path, write } = loggerFixture(t, { rows })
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
  const network = []
  page.on('response', response => {
    if (response.url().endsWith('/pwa/glance.json')) network.push(response.status())
  })
  page.on('requestfailed', request => {
    if (request.url().endsWith('/pwa/glance.json')) network.push(request.failure()?.errorText)
  })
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
  assert.equal(await page.locator('.gauge').getAttribute('data-level'), 'green')
  assert.equal(await page.locator('.gauge').evaluate(el => el.style.getPropertyValue('--fill')), '62.1%')
  assert.equal(await page.locator('#observed').textContent(), 'Observed 2026-01-01 12:00:00 UTC')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.ok(await page.locator('#observed').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
  const cache = await page.evaluate(async () => {
    const shell = await caches.open('harv-glance-v9')
    return (await shell.keys()).map(request => new URL(request.url).pathname)
  })
  assert.ok(cache.includes('/pwa/'))
  assert.ok(cache.includes('/pwa/battery.css'))
  assert.ok(cache.includes('/pwa/battery.js'))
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
  assert.ok(await page.locator('.gauge').isVisible())
  assert.match(await page.locator('#age').textContent(), /At last reading/)
  await page.getByRole('button', { name: 'Show °F' }).waitFor()
  await page.getByText('Tank top – · Hot water –').waitFor()
  assert.equal(await page.locator('#baths').textContent(), '–')
  assert.equal(await page.locator('#showers').textContent(), '–')
  assert.equal(await page.locator('#refill').textContent(), '–')
  assert.equal(await page.locator('#instruments').evaluate(el => getComputedStyle(el).filter), 'saturate(0.2) opacity(0.55)')
  await page.clock.fastForward(13 * minute)
  await page.getByText(/18 minutes ago/).waitFor()
  await screenshot('pwa-15-offline')
  await page.clock.fastForward(42 * minute)
  await page.getByText('Offline · expired', { exact: true }).waitFor()
  await page.waitForFunction(() => !document.querySelector('#login-form button').disabled, null, { polling: 50 })
  now = await page.evaluate(() => Date.now())
  // Separate the simulated expiry jump from the browser's network transition.
  const dueNow = now + 301_000
  await page.clock.setSystemTime(dueNow)
  now = dueNow
  write({ time: now, gallons: 0, power: 0 })
  await state.refresh()
  const reconnected = page.waitForResponse(response => response.url().endsWith('/pwa/glance.json') && response.ok())
  await context.setOffline(false)
  await page.waitForFunction(() => navigator.onLine, null, { polling: 50 })
  await page.clock.runFor(1000)
  try {
    await reconnected
    await page.getByText('Fresh', { exact: true }).waitFor()
  } catch (error) {
    t.diagnostic(JSON.stringify({ network, requests, online: await page.evaluate(() => navigator.onLine), status: await page.locator('#status').textContent(),
      age: await page.locator('#age').textContent(), now, browser: await page.evaluate(() => Date.now()),
      visible: await page.evaluate(() => document.visibilityState) }))
    throw error
  }
  assert.equal(await page.locator('#percent').textContent(), '0')
  assert.ok(await page.locator('.gauge').isVisible())
  assert.equal(await page.locator('.battery-fill').evaluate(el => el.getBoundingClientRect().height), 0)
  assert.equal(await page.locator('#showers').textContent(), '0')
  assert.equal(await page.locator('#baths').textContent(), '0')
  assert.match(await page.locator('#age').textContent(), /less than a minute ago/)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('harv-glance-v1')).past.observedAt),
    new Date(now).toISOString())
  assert.equal(network.filter(status => status === 200).length, 3)
  const afterReconnect = requests
  now += 5 * minute
  write({ time: now, gallons: 110, power: 0 })
  await state.refresh()
  await page.clock.fastForward(5 * minute)
  await page.getByText('50', { exact: true }).waitFor()
  assert.equal(requests, afterReconnect + 1)
  assert.equal(await page.evaluate(async () => Boolean(await caches.match('/pwa/glance.json'))), false)
  // Keep the connected shell on the same observation across the source deadline.
  const dueAt = now + 1_800_000
  await page.clock.setSystemTime(dueAt)
  const atBoundary = page.waitForResponse(response => response.url().endsWith('/pwa/glance.json') && response.ok())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await atBoundary
  await page.waitForFunction(() => !document.querySelector('#login-form button').disabled)
  await page.getByText('Fresh', { exact: true }).waitFor()
  assert.equal(await page.locator('#instruments').getAttribute('data-status'), 'fresh')
  await page.clock.setSystemTime(dueAt + 1)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByText('Stale', { exact: true }).waitFor()
  assert.equal(await page.locator('#instruments').evaluate(el => getComputedStyle(el).filter), 'saturate(0.2) opacity(0.55)')
  await context.setOffline(true)
  await page.getByText('Offline · stale', { exact: true }).waitFor()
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
  assert.ok(await page.locator('.arc').isHidden())
  assert.equal(await page.locator('#gallons').textContent(), 'Charge unavailable')
  assert.ok(await page.locator('.gauge').isHidden())
  await page.clock.fastForward(60 * minute)
  await page.getByText('Offline · expired', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '–')
  assert.ok(await page.locator('.gauge').isHidden())
  assert.ok(await page.locator('.unit').isHidden())
  assert.equal(network.filter(status => status === 200).length, 5)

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
  // The installed service worker can bypass Playwright's route interception.
  await page.evaluate(() => {
    const request = window.fetch
    window.fetch = (url, options) => {
      if (url !== '/pwa/glance.json') return request(url, options)
      window.fetch = request
      return Promise.resolve(new Response(null, { status: 403 }))
    }
  })
  await connect(freshKey)
  await page.getByText('Check the saved address against the Harv link in Homebridge.').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('harv-glance-v1') === null), true)
  await connect(freshKey)
  await page.locator('#glance').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  assert.equal(await page.evaluate(() => localStorage.getItem('harv-glance-v1') === null), true)
  assert.equal(await page.getByLabel('Household key').inputValue(), '')
})
