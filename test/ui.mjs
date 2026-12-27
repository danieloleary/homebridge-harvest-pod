import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { FRESHNESS_MS, podState, siriState, transportFor } from '../packages/core/index.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { pollingPreview } from '../packages/homebridge/polling.mjs'
import { fake, fixtureTime, loggerFixture, repo, scratch } from './support.mjs'
import { safetyWording, scaldWording } from './fixtures/safety-bounds.mjs'
import { testTimeout } from './timeouts.mjs'

const require = createRequire(import.meta.url)
const { chromium, webkit } = require(process.env.HARVEST_PLAYWRIGHT ?? 'playwright')
const executablePath = process.env.HARVEST_CHROMIUM
const browserName = process.env.HARVEST_UI_BROWSER ?? (executablePath ? 'chromium' : 'webkit')
assert.ok(['chromium', 'webkit'].includes(browserName), 'Set HARVEST_UI_BROWSER to chromium or webkit.')
const publicRoot = join(repo, 'packages', 'homebridge', 'homebridge-ui', 'public')
const batteryCss = readFileSync(join(publicRoot, 'pwa', 'battery.css'))
const batteryJs = readFileSync(join(publicRoot, 'pwa', 'battery.js'))
const css = readFileSync(join(publicRoot, 'dashboard.css'))
const js = readFileSync(join(publicRoot, 'dashboard.js'))
const html = readFileSync(join(publicRoot, 'index.html'), 'utf8')
const logo = readFileSync(join(publicRoot, 'homebridge-harvest-pod.png'))

async function closeServer(server) {
  await new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
}

async function launchBrowser(t) {
  // CI uses the pinned engine. The executable override supports local Chromium installs.
  const browser = browserName === 'chromium'
    ? await chromium.launch({ executablePath })
    : await webkit.launch()
  t.diagnostic(`Browser: ${browserName} ${browser.version()}`)
  t.after(() => browser.close())
  return browser
}

async function localPage(t, browser, viewport, options = {}) {
  const page = await browser.newPage({ viewport, colorScheme: 'light', timezoneId: 'UTC', ...options })
  page.setDefaultTimeout(5_000)
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text())
  })
  return { page, errors }
}

async function connectCompanion(page, key) {
  try {
    await page.locator('#unlock').getByLabel('Owner access key').fill(key)
  } catch (error) {
    // Playwright can include the form value in its action log on failure.
    throw new Error(error.message.replaceAll(key, '[redacted]'))
  }
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
}

// Compare the painted level to the reading, including fractional charge.
async function checkBattery(page, surface, status, percent, color) {
  const glance = surface === 'glance'
  const gauge = page.locator('.gauge')
  const label = page.locator(glance ? '#percent' : '#charge')
  const badge = page.locator(glance ? '#status' : '#badge')
  const original = page.viewportSize()
  for (const width of [390, 1024]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    if (status === 'fault') {
      assert.equal(await badge.textContent(), 'Unavailable')
      assert.ok(await gauge.isHidden())
      assert.equal(await label.textContent(), '–')
      assert.equal(await gauge.getAttribute('data-level'), 'unknown')
      assert.equal(await gauge.evaluate(el => el.style.getPropertyValue('--fill')), '0%')
    } else {
      assert.ok(await gauge.isVisible())
      assert.equal(await label.textContent(), String(Math.round(percent)) + (glance ? '' : '%'))
      const visual = await gauge.evaluate(el => {
        const fill = el.querySelector('.battery-fill')
        const track = fill.parentElement.getBoundingClientRect()
        const level = fill.getBoundingClientRect()
        const outline = getComputedStyle(el)
        return {
          percent: 100 * level.height / track.height, bottom: level.bottom - track.bottom,
          color: getComputedStyle(fill).backgroundColor, border: outline.borderTopWidth,
          terminal: getComputedStyle(el, '::before').height, filter: outline.filter,
        }
      })
      assert.ok(Math.abs(visual.percent - percent) < 0.1, JSON.stringify(visual))
      assert.ok(Math.abs(visual.bottom) < 0.1)
      assert.equal(visual.color, color)
      assert.equal(visual.border, '3px')
      assert.ok(parseFloat(visual.terminal) > 0)
      if (status === 'stale') {
        assert.equal(await badge.textContent(), 'Stale')
        assert.match(await page.locator(glance ? '#age' : '#measurement').textContent(), /At last reading/)
        const frost = glance ? await page.locator('#instruments').evaluate(el => getComputedStyle(el).filter) : visual.filter
        assert.match(frost, /opacity\(0.55\)/)
      }
    }
    // Playwright's WebKit screenshot helper injects a style blocked by the app's CSP.
    if (process.env.HARVEST_BATTERY_SCREENSHOTS && browserName === 'chromium') {
      const path = join(process.env.HARVEST_BATTERY_SCREENSHOTS, `${surface}-${status}-${width}.png`)
      await page.evaluate(() => {
        const note = document.createElement('p')
        note.id = 'fixture-label'
        note.className = 'hint'
        note.textContent = 'Synthetic fixture'
        document.querySelector('header').after(note)
      })
      await page.screenshot({ path, fullPage: true, caret: 'initial' })
      await page.locator('#fixture-label').evaluate(el => el.remove())
    }
  }
  await page.setViewportSize(original)
}

test('the companion app and custom settings render at desktop and mobile widths', { timeout: testTimeout(30_000) }, async (t) => {
  let clock = fixtureTime + 10_000
  const { path } = loggerFixture(t)
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  t.after(() => keys.close())
  const { key: householdKey } = keys.generate('Synthetic glance')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key, plannedGallons: 30 }, undefined, { storagePath })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const browser = await launchBrowser(t)
  const base = `http://127.0.0.1:${app.address().port}`
  const desktop = await localPage(t, browser, { width: 1024, height: 900 })
  await desktop.page.goto(base)
  assert.equal(await desktop.page.title(), 'Harvest Pod')
  const glance = desktop.page.getByRole('link', { name: 'Use a household key' })
  await glance.waitFor()
  assert.equal(await glance.getAttribute('href'), '/pwa/')
  await connectCompanion(desktop.page, householdKey)
  await desktop.page.getByText('Check your owner key.').waitFor()
  assert.ok(desktop.errors.every(line => /401/.test(line)))
  desktop.errors.length = 0
  await desktop.page.route('**/state.json', route => route.fulfill({ status: 403 }))
  await connectCompanion(desktop.page, key)
  await desktop.page.getByText('Check the saved address against the Harv link in Homebridge.').waitFor()
  await desktop.page.unroute('**/state.json')
  desktop.errors.length = 0
  const household = await localPage(t, browser, { width: 390, height: 844 }, { reducedMotion: 'reduce' })
  await household.page.clock.setFixedTime(new Date(clock))
  await household.page.goto(base + await glance.getAttribute('href'))
  assert.equal(await household.page.title(), 'Harv · Thermal Battery')
  try {
    await household.page.getByLabel('Household key').fill(householdKey)
  } catch (error) {
    throw new Error(error.message.replaceAll(householdKey, '[redacted]'))
  }
  await household.page.getByRole('button', { name: 'Connect', exact: true }).click()
  await household.page.getByText('Fresh', { exact: true }).waitFor()
  await checkBattery(household.page, 'glance', 'fresh', 22.2, 'rgb(228, 154, 32)')
  await desktop.page.clock.setFixedTime(new Date(clock))
  await connectCompanion(desktop.page, '   ')
  await desktop.page.getByText('Check your owner key.').waitFor()
  assert.equal(await desktop.page.locator('#unlock').isVisible(), true)
  await connectCompanion(desktop.page, key)
  await desktop.page.getByText('22%', { exact: true }).waitFor()
  await desktop.page.getByText(/short of the hot water you planned to use/).waitFor()
  assert.equal(await desktop.page.locator('#comfort').isVisible(), true)
  assert.equal(await desktop.page.locator('#comfort-vacation').count(), 0)
  const desktopSentence = desktop.page.locator('#sentence')
  const safety = await desktopSentence.textContent()
  assert.match(safety, safetyWording)
  assert.match(safety, scaldWording)
  assert.doesNotMatch(safety, /My mixed-water reading is above/)
  assert.deepEqual(await desktop.page.locator('.instrument dt').allTextContents(), ['Tank top', 'Mixed hot water', 'Water Flow', 'Thermostat request', 'Heat Pump'])
  const toggle = desktop.page.locator('#units')
  await toggle.click()
  await desktop.page.getByText('184 L stored at 43.33 °C').waitFor()
  await desktop.page.getByText('59.00 °C', { exact: true }).waitFor()
  assert.match(await desktop.page.locator('#pipe-probes').textContent(), /T10 48.94 °C/)
  await desktop.page.getByText('0.00 L/min', { exact: true }).waitFor()
  assert.doesNotMatch(await desktopSentence.textContent(), /Fahrenheit/)
  assert.match(await desktopSentence.textContent(), /no hotter than 48.89 degrees Celsius/)
  await toggle.click()
  assert.match(await desktop.page.locator('#pipe-probes').textContent(), /T10 120.1 °F/)
  const radii = await desktop.page.locator('.battery-card').evaluate((card) => ({
    card: getComputedStyle(card).borderTopLeftRadius,
    battery: getComputedStyle(card.querySelector('.gauge')).borderTopLeftRadius,
    backdrop: getComputedStyle(card).backdropFilter,
  }))
  assert.deepEqual(radii, { card: '24px', battery: '12px', backdrop: 'saturate(1.6) blur(18px)' })

  const mobile = await localPage(t, browser, { width: 390, height: 844 }, { reducedMotion: 'reduce' })
  await mobile.page.clock.install({ time: new Date(fixtureTime + 1_800_000) })
  clock = fixtureTime + 1_800_000
  await mobile.page.clock.setFixedTime(new Date(clock))
  await mobile.page.goto(base)
  await connectCompanion(mobile.page, key)
  await mobile.page.getByText(/Logger file · 30 minutes ago/).waitFor()
  assert.equal(await mobile.page.locator('.gauge').getAttribute('data-status'), 'fresh')
  await checkBattery(mobile.page, 'dashboard', 'fresh', 22.2, 'rgb(228, 154, 32)')
  clock++
  await mobile.page.clock.setFixedTime(new Date(clock))
  await mobile.page.clock.fastForward(15_000)
  await mobile.page.getByText('Stale', { exact: true }).waitFor()
  await mobile.page.getByText('At last reading', { exact: true }).waitFor()
  assert.ok(await mobile.page.locator('#comfort').isHidden())
  assert.ok(await mobile.page.locator('#outlook').isHidden())
  assert.equal(await mobile.page.locator('.gauge').getAttribute('data-status'), 'stale')
  await checkBattery(mobile.page, 'dashboard', 'stale', 22.2, 'rgb(138, 145, 153)')
  await household.page.clock.setFixedTime(new Date(clock))
  await household.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await household.page.getByText('Stale', { exact: true }).waitFor()
  await checkBattery(household.page, 'glance', 'stale', 22.2, 'rgb(138, 145, 153)')
  await mobile.page.locator('#units').click()
  await mobile.page.getByText(/184 L stored/).waitFor()
  await mobile.page.getByText('Stale', { exact: true }).waitFor()
  const pumpRow = mobile.page.locator('[data-field="HeatPump"]')
  await pumpRow.getByText(/at last reading/).waitFor()
  assert.equal(await pumpRow.locator('.wattage').isHidden(), true)
  assert.doesNotMatch(await mobile.page.locator('#sentence').textContent(), /My mixed-water reading is above/)
  assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth), 390)

  const moved = path + '.saved'
  renameSync(path, moved)
  try {
    await state.refresh()
    await mobile.page.clock.fastForward(15_000)
    await mobile.page.getByText('Unavailable', { exact: true }).first().waitFor()
    await pumpRow.getByText('Unavailable').waitFor()
    assert.match(await mobile.page.locator('#sentence').textContent(), /file|permissions/)
    await checkBattery(mobile.page, 'dashboard', 'fault')
    await household.page.reload()
    await household.page.getByText('Unavailable', { exact: true }).waitFor()
    await checkBattery(household.page, 'glance', 'fault')
    await household.page.getByRole('button', { name: 'Sign out' }).click()
    await household.page.getByLabel('Household key').waitFor()
  } finally {
    renameSync(moved, path)
    await state.refresh()
  }

  const { host } = await fake(t, { auth: true })
  const storage = scratch(t)
  const uiProcess = fork(join(publicRoot, '..', 'server.js'), {
    cwd: repo, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    env: { ...process.env, HOMEBRIDGE_STORAGE_PATH: storage, HOMEBRIDGE_CONFIG_PATH: join(storage, 'config.json') },
  })
  t.after(() => uiProcess.kill())
  const [ready] = await once(uiProcess, 'message')
  assert.equal(ready.action, 'ready')
  let requestId = 0
  let preview
  const settings = await localPage(t, browser, { width: 720, height: 900 })
  await settings.page.clock.install()
  await settings.page.exposeFunction('customUiRequest', async (path, payload) => {
    const id = ++requestId
    const result = new Promise((resolve) => {
      const listener = (reply) => {
        if (reply.payload?.requestId !== id) return
        uiProcess.off('message', listener)
        resolve(reply.payload)
      }
      uiProcess.on('message', listener)
    })
    uiProcess.send({ action: 'request', requestId: id, path, body: payload })
    const { success, data } = await result
    if (!success) throw new Error(data.message)
    if (path === '/preview') {
      assert.doesNotMatch(JSON.stringify(data), /test-app-password-fixture|fixture-session-/)
      preview = data
    }
    return data
  })
  await settings.page.addInitScript(() => {
    window.homebridge = {
      request: (path, payload) => {
        if (payload && 'labelPassword' in payload) window.forwardedLegacyField = true
        return window.customUiRequest(path, payload)
      },
      getPluginConfig: async () => [JSON.parse(sessionStorage.getItem('savedSettings')) ?? {
        platform: 'HarvestPod', name: 'Harvest Pod', labelPassword: crypto.randomUUID(),
        pollIntervalSeconds: 60, _bridge: { name: 'Scratch Child' },
      }],
      updatePluginConfig: async ([config]) => { window.stagedConfig = config },
    }
  })
  const hostServer = createServer((request, response) => {
    if (request.url === '/settings') response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html>${html}`)
    else if (request.url === '/pwa/battery.css') response.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }).end(batteryCss)
    else if (request.url === '/pwa/battery.js') response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(batteryJs)
    else if (request.url === '/dashboard.css') response.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }).end(css)
    else if (request.url === '/dashboard.js') response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(js)
    else if (request.url === '/homebridge-harvest-pod.png') response.writeHead(200, { 'Content-Type': 'image/png' }).end(logo)
    else response.writeHead(404).end()
  })
  hostServer.listen(0, '127.0.0.1')
  await once(hostServer, 'listening')
  t.after(() => closeServer(hostServer))
  await settings.page.goto(`http://127.0.0.1:${hostServer.address().port}/settings`)
  assert.equal(await settings.page.locator('#local-app-settings').evaluate(el => el.open), false)
  assert.equal(await settings.page.locator('#advanced-settings').evaluate(el => el.open), false)
  assert.equal(await settings.page.locator('#setup').count(), 0)
  assert.equal(await settings.page.locator('#reading-details').evaluate(el => el.open), false)
  assert.equal(await settings.page.locator('.battery-card').isVisible(), false)
  const phone = settings.page
  await phone.setViewportSize({ width: 375, height: 812 })
  await phone.getByLabel('Pod address').fill(host)
  await phone.getByText('Advanced', { exact: true }).click()
  await phone.locator('#connection-help > summary').click()
  await phone.getByLabel('Pod username').fill('FixturePod')
  const password = phone.getByLabel('Pod app password')
  const secret = 'test-app-password-fixture'
  assert.equal(await password.isVisible(), true)
  assert.equal(await password.getAttribute('type'), 'password')
  await password.fill(secret)
  await password.blur()
  await phone.waitForFunction(value => window.stagedConfig?.podAppPassword === value, secret)
  await phone.evaluate(() => sessionStorage.setItem('savedSettings', JSON.stringify(window.stagedConfig)))
  await phone.reload()
  await password.waitFor()
  assert.equal(await password.inputValue() === secret, true)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal((await phone.content()).includes(secret), false)
  assert.equal((await phone.locator('body').innerText()).includes(secret), false)
  const screenshot = await phone.screenshot()
  assert.equal(screenshot.includes(secret) || screenshot.includes('fixture-session-'), false)
  await phone.setViewportSize({ width: 720, height: 900 })
  await phone.getByText('Advanced', { exact: true }).click()
  await phone.locator('#local-app-settings > summary').click()
  await phone.getByLabel('Allow local access').check()
  await phone.getByLabel('Homebridge computer’s IP address').fill('192.168.1.10')
  await phone.getByText(/Anyone who can see this network traffic/).waitFor()
  await phone.getByLabel('Local app port').fill('8933')
  assert.equal(await phone.locator('#open-app').isVisible(), false)
  assert.equal(await phone.locator('#mcp-url').textContent(), '')
  await settings.page.getByRole('button', { name: 'Generate owner key' }).click()
  await settings.page.getByText(/Save and restart the child bridge to use this key/).waitFor()
  await settings.page.getByRole('button', { name: 'Show key', exact: true }).click()
  assert.equal(await settings.page.locator('#owner-key').getAttribute('type'), 'text')
  await phone.locator('#local-app-settings > summary').click()
  await phone.locator('#owner-key[type=password]').waitFor({ state: 'attached' })
  assert.equal(await settings.page.locator('#owner-key').getAttribute('type'), 'password')
  await settings.page.getByText('Household keys', { exact: true }).click()
  await settings.page.getByLabel('Device or Shortcut name').fill('Kitchen Shortcut')
  await settings.page.getByRole('button', { name: 'Generate household key' }).click()
  await settings.page.locator('#issued-key').waitFor()
  assert.ok(await settings.page.locator('#issued-key').inputValue())
  await phone.getByText('Done copying').click()
  assert.ok(!(await settings.page.locator('#issued-key').inputValue()))
  await settings.page.getByRole('button', { name: 'Revoke Kitchen Shortcut' }).click()
  await settings.page.getByText('Household key revoked.', { exact: true }).waitFor()
  assert.equal(await settings.page.getByRole('button', { name: 'Revoke Kitchen Shortcut' }).count(), 0)
  await settings.page.getByText('Siri Shortcuts', { exact: true }).click()
  await phone.getByText(/Use a household key for each Shortcut/).waitFor()
  await phone.locator('#hot-water > summary').click()
  const perShower = settings.page.getByLabel('Water per shower')
  await perShower.fill('0')
  await perShower.dispatchEvent('change')
  assert.equal(await perShower.evaluate((input) => input.validity.customError), true)
  await perShower.fill('12')
  const perBath = settings.page.getByLabel('Water per shared bath')
  await perBath.fill('0')
  await perBath.dispatchEvent('change')
  assert.equal(await perBath.evaluate(input => input.validity.customError), true)
  await perBath.fill('24')
  await settings.page.getByLabel('Water to leave in reserve').fill('0')
  await settings.page.getByRole('button', { name: 'Check a reading' }).click()
  await settings.page.getByText('22%', { exact: true }).waitFor()
  // Loading an old config must preserve child settings without forwarding the retired field.
  assert.deepEqual(await settings.page.evaluate(() => ({
    forwarded: Boolean(window.forwardedLegacyField),
    retained: 'labelPassword' in window.stagedConfig,
    interval: window.stagedConfig.pollIntervalSeconds,
    bridge: window.stagedConfig._bridge,
  })), { forwarded: false, retained: false, interval: 300, bridge: { name: 'Scratch Child' } })
  assert.equal(preview.answers.showers_available.gal_per_shower, 12)
  assert.equal(preview.answers.showers_available.gal_per_shared_bath, 24)
  assert.equal(preview.answers.showers_available.baths_available, 2)
  assert.equal(preview.answers.showers_available.reserve_gal, 0)
  assert.equal(preview.answers.showers_available.showers_available, 4)
  const deadline = settings.page.locator('#poll-deadline')
  assert.match(await deadline.getAttribute('title'), /Z$/)
  const timing = settings.page.locator('#poll-timing')
  assert.match(await timing.textContent(), /About \d+ seconds if no new reading arrives/)
  await settings.page.clock.fastForward(FRESHNESS_MS + 2000)
  await phone.getByText('Stale', { exact: true }).waitFor()
  assert.equal(await phone.locator('#deadline-label').textContent(), 'Went stale at')
  await phone.getByText(/No pairing code available here/).waitFor()
  await settings.page.getByLabel('Where do readings come from?').selectOption('logger-db')
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  assert.match(await settings.page.locator('#save-state').textContent(), /saved settings/)
  await phone.clock.setFixedTime(new Date())
  const loggerPreview = loggerFixture(t, { rows: [{ time: Date.now() - FRESHNESS_MS - 60_000 }] })
  await settings.page.getByLabel('Logger file on Homebridge').fill(loggerPreview.path)
  await settings.page.getByRole('button', { name: 'Check a reading' }).click()
  try {
    await settings.page.getByText('Stale', { exact: true }).waitFor()
  } catch (error) {
    t.diagnostic(await settings.page.locator('#age').textContent())
    t.diagnostic(await settings.page.locator('#connection-result').textContent())
    throw error
  }
  assert.equal(await settings.page.locator('#baths').textContent(), 'Unavailable')
  assert.equal(await settings.page.locator('#refill').textContent(), 'Unavailable')
  assert.ok(await phone.locator('#outlook').isHidden())
  assert.match(await settings.page.locator('#next-action').textContent(), /logger last updated/)
  await settings.page.clock.setFixedTime(new Date(Date.now() + 45 * 60_000))
  await settings.page.clock.fastForward(60_000)
  await settings.page.getByText('Expired', { exact: true }).waitFor()
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  await settings.page.evaluate(() => {
    const request = window.homebridge.request
    window.homebridge.request = async (route, data) => route === '/preview'
      ? { failure: window.failure } : request(route, data)
  })
  for (const [code, action] of Object.entries({
    busy: /five minutes/, invalid_config: /full path/, network_error: /reach the Pod/,
    logger_unavailable: /open this file/, logger_unreadable: /regular files/, sqlite_error: /schema, file health and read access/,
    storage_unavailable: /Homebridge storage, free space and write access/,
    api_drift: /reading time/, read_failed: /writing to this file/,
    pod_login_required: /logger’s Pod username and app password/, pod_login_refused: /logger’s Pod username and app password/,
  })) {
    await settings.page.evaluate(value => { window.failure = { code: value } }, code)
    await settings.page.locator('#test-connection').click()
    await phone.locator('#test-connection:enabled').waitFor()
    assert.match(await settings.page.locator('#next-action').textContent(), action)
    assert.equal(await settings.page.locator('#charge').textContent(), '–')
  }
  await settings.page.evaluate(() => {
    window.failure = { code: 'logger_unreadable', message: 'The logger database has no pod_status table.' }
  })
  await settings.page.locator('#test-connection').click()
  await settings.page.getByText('Check the logger schema. The database needs a pod_status table.').waitFor()
  await settings.page.evaluate(() => {
    window.homebridge.request = () => new Promise(resolve => { window.finishTest = resolve })
  })
  await settings.page.locator('#test-connection').click()
  await settings.page.locator('#db-path').fill('/edited.db')
  await settings.page.evaluate(result => window.finishTest(result), preview)
  assert.match(await settings.page.locator('#next-action').textContent(), /Settings changed/)
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  // Simulate Homebridge Save and a new settings session, including logger-only use.
  const page = settings.page
  const address = page.getByLabel('Pod address for missing tank temperature')
  if (!await address.isVisible()) {
    if (!await page.locator('#advanced-settings').evaluate(el => el.open)) await page.locator('#advanced-settings > summary').click()
    await page.locator('#connection-help > summary').click()
  }
  assert.equal(await address.isVisible(), true)
  for (const value of ['127.0.0.1:8934', '']) {
    if (!await address.isVisible()) {
      await page.locator('#advanced-settings > summary').click()
      await page.locator('#connection-help > summary').click()
    }
    await address.fill(value)
    await address.blur()
    await page.waitForFunction(expected => window.stagedConfig?.dbPath === '/edited.db' &&
      (window.stagedConfig.host ?? '') === expected, value)
    await page.evaluate(() => sessionStorage.setItem('savedSettings', JSON.stringify(window.stagedConfig)))
    await page.reload()
    await page.getByLabel('Logger file on Homebridge').waitFor()
    assert.equal(await page.getByLabel('Where do readings come from?').inputValue(), 'logger-db')
    assert.equal(await page.getByLabel('Logger file on Homebridge').inputValue(), '/edited.db')
    assert.equal(await address.inputValue(), value)
    assert.equal(await password.isVisible(), true)
    assert.equal(await password.inputValue() === secret, true)
  }
  // A legacy logger block has no transport. Homebridge Save lives outside
  // the iframe and can read the draft while the password still has focus.
  const loggerBlock = {
    platform: 'HarvestPod', name: 'Harvest Pod', dbPath: '/example.db', pollIntervalSeconds: 300,
    listenerEnabled: true, agentToken: key, _bridge: { name: 'Scratch Child' },
  }
  await page.evaluate(block => sessionStorage.setItem('savedSettings', JSON.stringify(block)), loggerBlock)
  await page.reload()
  await page.getByLabel('Logger file on Homebridge').waitFor()
  assert.equal(await page.getByLabel('Where do readings come from?').inputValue(), 'logger-db')
  assert.equal(await password.isVisible(), false)
  assert.equal(await password.getAttribute('type'), 'password')
  assert.equal(await page.getByLabel('Pod username').isVisible(), false)
  assert.ok(await password.evaluate(el => el.compareDocumentPosition(document.querySelector('#test-connection')) & Node.DOCUMENT_POSITION_FOLLOWING))
  assert.equal(await page.locator('#pod-settings').evaluate(el => el.open), false)
  await page.locator('#pod-settings > summary').click()
  await password.fill(secret)
  assert.equal(await password.evaluate(el => el === document.activeElement), true)
  assert.equal(await page.evaluate(value => window.stagedConfig?.podAppPassword === value, secret), true)
  const draft = await page.evaluate(() => {
    sessionStorage.setItem('savedSettings', JSON.stringify(window.stagedConfig))
    const { podAppPassword, ...rest } = window.stagedConfig
    return rest
  })
  assert.deepEqual(draft, { ...loggerBlock, transport: 'logger-db' })
  await page.reload()
  await password.waitFor()
  assert.equal(await password.inputValue() === secret, true)
  assert.equal((await page.locator('body').innerText()).includes(secret), false)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  for (const { errors } of [desktop, mobile, household, settings]) assert.deepEqual(errors, [])
  if (process.env.HARVEST_UI_HERO) {
    mkdirSync(join(repo, 'docs', 'images'), { recursive: true })
    await desktop.page.waitForFunction(() => {
      const fill = document.querySelector('.battery-fill')
      return fill.getBoundingClientRect().height / fill.parentElement.clientHeight >= 0.31
    })
    await desktop.page.locator('.battery-card').screenshot({
      path: join(repo, 'docs', 'images', 'thermal-battery.png'), caret: 'initial',
    })
  }
})


// Both layouts use the same synthetic charging run. The settings fixture
// simulates Homebridge IPC. Dashboard reads go through HTTP.
test('first-run evidence at phone and desktop widths', { timeout: testTimeout(30_000) }, async (t) => {
  const logger = loggerFixture(t, { rows: [] })
  let clock = fixtureTime
  const state = podState(transportFor({ dbPath: logger.path }), { now: () => clock })
  for (let i = 0; i < 5; i++) {
    clock += 300000
    logger.write({ time: clock, gallons: 136 + i * 5, charge: 62 + i * 2.25, power: 840 })
    await state.refresh()
  }
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const base = `http://127.0.0.1:${app.address().port}`
  const browser = await launchBrowser(t)
  const capture = async (page, name) => {
    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.evaluate(() => window.scrollTo(0, 0))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      const check = await page.locator('#test-connection').boundingBox()
      assert.ok(check.y + check.height <= page.viewportSize().height)
      if (process.env.HARVEST_CONFIG_UX) {
        const folder = join(repo, 'docs/images/config-ux-23')
        mkdirSync(folder, { recursive: true })
        await page.screenshot({ path: join(folder, `${name}-${width}.png`), fullPage: true, animations: 'disabled', caret: 'hide' })
      }
    }
  }
  const setup = async (config, paired) => {
    const { page, errors } = await localPage(t, browser, { width: 390, height: 844 }, { reducedMotion: 'reduce' })
    await page.clock.setFixedTime(new Date(clock))
    await page.exposeFunction('fixtureRead', async (draft) => {
      const reading = state.read()
      const source = draft?.transport ?? config.transport
      return { ...reading, meta: { ...reading.meta, source }, childBridge: true, siri: siriState(reading),
        polling: pollingPreview(reading.meta, draft?.pollIntervalSeconds, clock - 3500, clock) }
    })
    await page.addInitScript(({ config, paired, appUrl }) => {
      window.homebridge = {
        getPluginConfig: async () => [config],
        updatePluginConfig: async ([draft]) => { window.stagedConfig = draft },
        request: async (route, draft) => {
          if (route === '/presentation') return (await fetch(route)).json()
          if (route === '/pairing') return { status: paired ? 'paired' : 'setup' }
          if (route === '/household-keys') return []
          const reading = await window.fixtureRead(draft)
          if (route === '/preview') return reading
          const saved = !window.stagedConfig
          return { saved, child: paired, source: config.transport, access: paired, reading: paired ? reading : null, appUrl }
        },
      }
    }, { config, paired, appUrl: base })
    await page.goto(base)
    await page.getByText('Saved in Homebridge.', { exact: true }).waitFor()
    if (process.env.HARVEST_CONFIG_UX) {
      await page.locator('.brand').evaluate(el => {
        const badge = document.createElement('span')
        badge.className = 'hint'
        badge.textContent = '· Synthetic'
        el.append(badge)
      })
    }
    assert.deepEqual(await page.locator('main > section:not([hidden]) > h2, main > details > summary').allTextContents(),
      ['Connect to your Pod', 'Your reading', 'Apple Home', 'Advanced'])
    assert.equal(await page.locator('#connection-result').count(), 1)
    assert.equal(await page.locator('.battery-card').count(), 1)
    assert.equal(await page.locator('#setup, [data-state=complete]').count(), 0)
    assert.equal(await page.locator('#advanced-settings[open], #advanced-settings details[open]').count(), 0)
    assert.deepEqual(await page.locator('#advanced-settings > details > summary').allTextContents(), [
      'Connection help', 'Reading details', 'Harv and local access', 'Household keys', 'Siri Shortcuts',
      'Reading schedule', 'Hot water estimates', 'History for local agents',
    ])
    assert.deepEqual(errors, [])
    return page
  }
  const check = async page => {
    await page.locator('#test-connection').click()
    await page.locator('#test-connection:enabled').waitFor()
    assert.equal(await page.getByText('Test reading', { exact: true }).count(), 1)
    assert.equal(await page.locator('#connection-result #charge').textContent(), '71%')
    assert.equal(await page.locator('#badge').isVisible(), false)
    assert.equal(await page.locator('#connection-result').getByText('71%', { exact: true }).count(), 1)
  }
  const direct = await setup({ transport: 'native', host: 'harvest-pod.local' }, false)
  await check(direct)
  assert.match(await direct.locator('#next-action').textContent(), /reuse a recent reading/)
  assert.equal(await direct.locator('#return-live').isVisible(), false)
  await capture(direct, 'fresh-direct')
  await direct.evaluate(() => {
    const request = window.homebridge.request
    window.homebridge.request = (route, data) => route === '/preview'
      ? Promise.resolve({ failure: { code: 'pod_login_refused' } }) : request(route, data)
  })
  await direct.locator('#test-connection').click()
  await direct.getByText(/Check the Pod username and app password.*HARVEST_POD_APP_PASSWORD overrides/).waitFor()
  await direct.locator('#help-link').click()
  assert.ok(await direct.locator('#pod-username').isVisible())
  assert.equal(await direct.locator('#return-live').isVisible(), false)

  const segmented = await setup({ transport: 'logger-db', dbPath: '/example.db' }, false)
  assert.equal(await segmented.locator('#pod-settings').evaluate(el => el.open), false)
  assert.ok(await segmented.locator('#pod-settings').evaluate(el =>
    el.compareDocumentPosition(document.querySelector('#test-connection')) & Node.DOCUMENT_POSITION_FOLLOWING))
  if (browserName === 'chromium') {
    await segmented.locator('#pod-settings > summary').focus()
    await segmented.keyboard.press('Tab')
    assert.equal(await segmented.evaluate(() => document.activeElement.id), 'test-connection')
  }
  await check(segmented)
  await capture(segmented, 'segmented')
  await segmented.locator('#advanced-settings > summary').click()
  await segmented.locator('#hot-water > summary').click()
  await segmented.locator('#gal-per-bath').fill('0')
  await segmented.locator('#gal-per-bath').blur()
  assert.equal(await segmented.locator('#gal-per-bath').getAttribute('aria-invalid'), 'true')
  await check(segmented)
  assert.equal(await segmented.evaluate(() => window.stagedConfig), undefined)

  const page = await setup({ transport: 'logger-db', dbPath: '/example.db', listenerEnabled: true, pollIntervalSeconds: 900 }, true)
  await page.getByText('Pairing recorded. Check for Thermal Battery in Apple Home.').waitFor()
  await page.getByText('Latest bridge reading', { exact: true }).waitFor()
  assert.equal(await page.locator('#compact').isVisible(), true)
  assert.equal(await page.locator('#open-app').isVisible(), false)
  assert.match(await page.locator('#warnings').textContent(), /Tank at or below 140 °F/)
  await capture(page, 'paired')
  await checkBattery(page, 'settings', 'fresh', 71.3, 'rgb(35, 155, 99)')
  await page.getByText('Edit connection').click()
  await page.locator('#advanced-settings > summary').click()
  await page.locator('#local-app-settings > summary').click()
  assert.equal(await page.getByRole('link', { name: 'Open Harv' }).getAttribute('href'), base + '/')
  await page.locator('#reading-details > summary').click()
  assert.match(await page.locator('#refill').textContent(), /63 min/)
  assert.match(await page.locator('#sentence').textContent(), scaldWording)
  assert.match(await page.locator('#baths').textContent(), /[1-9]/)
  assert.equal(await page.locator('#first-reading').isVisible(), true)
  const deadline = page.locator('#poll-deadline')
  assert.equal(await deadline.getAttribute('title'), '2026-01-01T12:55:00.000Z')
  await page.locator('#schedule > summary').click()
  const interval = page.getByLabel('Seconds between checks')
  assert.equal(await interval.inputValue(), '900')
  assert.equal(await page.evaluate(() => window.stagedConfig), undefined)
  for (const seconds of [1799, 1800, 1801, 3600, 300]) {
    await interval.fill(String(seconds))
    assert.equal(Boolean(await page.locator('#poll-warning').textContent()), seconds >= 1800)
    await interval.dispatchEvent('change')
    await page.waitForFunction(value => window.stagedConfig?.pollIntervalSeconds === value, seconds)
  }
  clock += 240_500
  await page.clock.setFixedTime(new Date(clock))
  await interval.fill('1560')
  await interval.dispatchEvent('change')
  await check(page)
  assert.equal(await page.locator('#poll-timing').textContent(), 'About 1804 seconds if no new reading arrives.')
  assert.match(await page.locator('#retry-warning').textContent(), /No Response/)
  await page.getByLabel('Local app port').fill('8933')
  assert.equal(await page.locator('#reading-scope').textContent(), 'Test reading')
  assert.equal(await page.locator('#mcp-url').textContent(), base + '/mcp')
  await page.locator('#return-live').click()
  await page.getByText('Latest bridge reading', { exact: true }).waitFor()
  assert.ok(await page.locator('#timing').isHidden())
  await page.locator('#advanced-settings > summary').click()
  const refresh = async () => {
    await page.locator('#check-setup').click()
    await page.locator('#check-setup:enabled').waitFor()
    await page.waitForFunction(() => document.querySelector('#bridge-state').textContent.includes('responded'))
  }
  clock += FRESHNESS_MS - 240_500
  await page.clock.setFixedTime(new Date(clock))
  await state.refresh()
  await refresh()
  assert.equal(await deadline.getAttribute('title'), '2026-01-01T12:55:00.000Z')
  assert.equal(await page.locator('#badge').isVisible(), false)
  clock++
  await page.clock.setFixedTime(new Date(clock))
  await refresh()
  await page.getByText('Stale', { exact: true }).waitFor()
  assert.equal(await page.locator('#deadline-label').textContent(), 'Went stale at')
  assert.equal(await page.locator('#baths').textContent(), 'Unavailable')
  assert.equal(await page.locator('.gauge').getAttribute('data-status'), 'stale')
  assert.equal(await page.locator('[data-state=complete]').count(), 0)
  const stale = await setup({ transport: 'logger-db', dbPath: '/example.db', listenerEnabled: true }, true)
  await stale.getByText('Stale', { exact: true }).waitFor()
  await capture(stale, 'stale')
  await checkBattery(stale, 'settings', 'stale', 71.3, 'rgb(138, 145, 153)')
  const transport = transportFor({ dbPath: logger.path })
  const outage = podState(transport, { now: () => clock })
  logger.write({ time: clock })
  const healthy = await outage.refresh()
  transport.latest = async () => null
  const failed = await outage.refresh()
  assert.ok(failed.firstFreshAt)
  await page.evaluate(() => {
    const request = window.homebridge.request
    window.homebridge.request = async (route, data) => {
      if (route === '/pairing') return { status: 'pending' }
      return request(route, data)
    }
  })
  await refresh()
  await page.getByText('No pairing code available here. Check the child bridge in Homebridge.').waitFor()
  await page.evaluate(reading => {
    const request = window.homebridge.request
    window.fixtureBridge = reading
    window.homebridge.request = async (route, data) => {
      if (route !== '/setup') return request(route, data)
      return { saved: true, child: true, access: true, source: 'logger-db', reading: { ...window.fixtureBridge, childBridge: true } }
    }
  }, healthy)
  await refresh()
  await page.getByText('Latest bridge reading', { exact: true }).waitFor()
  assert.equal(await page.locator('#badge').isVisible(), false)
  assert.ok(await page.locator('.battery-card').isVisible())
  await page.evaluate(reading => { window.fixtureBridge = reading }, failed)
  await refresh()
  await page.getByText('Latest bridge reading unavailable.').waitFor()
  assert.equal(await page.locator('#badge').textContent(), 'Unavailable')
  assert.equal(await page.locator('.battery-card').isVisible(), false)
  assert.equal(await page.locator('#charge').textContent(), '–')
  assert.equal(await page.locator('[data-state=complete]').count(), 0)
  assert.equal(await page.locator('#first-time').getAttribute('title'), failed.firstFreshAt)
  assert.equal(await page.locator('#connection-result').getByText(/No reading/).count(), 1)
  await checkBattery(page, 'settings', 'fault')

  clock += 300000
  logger.write({ time: clock, gallons: 0, charge: 0, tank: null, mixed: null })
  await state.refresh()
  const dashboard = await localPage(t, browser, { width: 1024, height: 900 })
  await dashboard.page.clock.setFixedTime(new Date(clock))
  await dashboard.page.goto(base)
  await connectCompanion(dashboard.page, key)
  await dashboard.page.getByText('0%', { exact: true }).waitFor()
  assert.ok(await dashboard.page.locator('.gauge').isVisible())
  assert.equal(await dashboard.page.locator('.battery-fill').evaluate(el => el.getBoundingClientRect().height), 0)
  assert.equal(await dashboard.page.locator('.gauge').getAttribute('data-level'), 'red')
  assert.equal(await dashboard.page.locator('#baths').textContent(), '≈ 0')
  assert.match(await dashboard.page.locator('#sensors').textContent(), /4 of 6/)
  assert.match(await dashboard.page.locator('#gallons').textContent(), /^0 gal stored/)
  assert.deepEqual(dashboard.errors, [])
})

test('synthetic overfill keeps REST, dashboard text and battery at the same nominal limit', async t => {
  const { path, write } = loggerFixture(t, { rows: [{ gallons: 260, charge: 99 }] })
  let now = fixtureTime
  const state = podState(transportFor({ dbPath: path }), { now: () => now })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key }, undefined, { storagePath: scratch(t) })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const base = `http://127.0.0.1:${app.address().port}`
  const response = await fetch(base + '/tank.json', { headers: { Authorization: `Bearer ${key}` } })
  assert.partialDeepStrictEqual(await response.json(), { tank_charge_pct: 100, tank_gal: 218.9 })

  const browser = await launchBrowser(t)
  const { page } = await localPage(t, browser, { width: 1024, height: 900 }, { reducedMotion: 'reduce' })
  await page.clock.install({ time: new Date(now) })
  await page.clock.setFixedTime(new Date(now))
  await page.goto(base)
  await connectCompanion(page, key)
  await page.getByText('100%', { exact: true }).waitFor()
  assert.equal(await page.locator('.gauge').evaluate(el => el.style.getPropertyValue('--fill')), '100%')
  assert.match(await page.locator('#gallons').textContent(), /^218.9 gal stored/)
  assert.match(await page.locator('#sentence').textContent(), /capacity limit/)

  // A change in charge and digit count must leave the outline and label in place.
  const bounds = async () => {
    const boxes = []
    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: 900 })
      boxes.push(await page.locator('.gauge, #charge').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().toJSON())))
    }
    return boxes
  }
  const initial = await bounds()
  for (const [charge, level] of [[50, 'amber'], [20, 'amber'], [19, 'red']]) {
    now += 300_000
    write({ time: now, charge })
    await state.refresh()
    await page.clock.setFixedTime(new Date(now))
    await page.clock.fastForward(15_000)
    await page.getByText(`${charge}%`, { exact: true }).waitFor()
    assert.equal(await page.locator('.gauge').getAttribute('data-level'), level)
    assert.deepEqual(await bounds(), initial)
  }
  await checkBattery(page, 'dashboard', 'low', 19, 'rgb(217, 71, 64)')
})

test('synthetic malformed dashboard instruments stay unavailable in both unit systems', async t => {
  const { path } = loggerFixture(t)
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key }, undefined, { storagePath: scratch(t) })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const browser = await launchBrowser(t)
  const { page } = await localPage(t, browser, { width: 1024, height: 900 })
  await page.route('**/state.json', async route => {
    const reading = await (await route.fetch()).json()
    reading.observation.ThermalBattery.equivalentGallons = -4
    reading.observation.ThermalBattery.percent = 119
    reading.observation.TankTemp.fahrenheit = -500
    reading.observation.HotWaterTemp.fahrenheit = 10000
    reading.observation.WaterFlow.gallonsPerMinute = -1
    reading.observation.HeatPump.watts = -40
    reading.siri.heat_pump_status = 'running'
    reading.answers.time_to_full.minutes_to_full = -1
    reading.answers.showers_available.baths_available = 2.5
    await route.fulfill({ json: reading })
  })
  await page.clock.setFixedTime(new Date(fixtureTime))
  await page.goto('http://127.0.0.1:' + app.address().port)
  await connectCompanion(page, key)
  await page.locator('#unlock').waitFor({ state: 'hidden' })
  for (const metric of [false, true]) {
    if (metric) await page.getByText('Show °C and liters').click()
    assert.match(await page.locator('#gallons').textContent(), /unavailable/i)
    assert.equal(await page.locator('#charge').textContent(), '–')
    for (const field of ['TankTemp', 'HotWaterTemp', 'WaterFlow']) {
      assert.equal(await page.locator('[data-field="' + field + '"] dd').textContent(), 'Unavailable')
    }
    assert.equal(await page.locator('.wattage').textContent(), '')
    for (const id of ['refill', 'baths']) assert.equal(await page.locator('#' + id).textContent(), 'Unavailable')
  }
})

test('synthetic inconsistent age and malformed live estimates cannot appear current', async t => {
  const { path } = loggerFixture(t)
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key }, undefined, { storagePath: scratch(t) })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const base = 'http://127.0.0.1:' + app.address().port
  const browser = await launchBrowser(t)
  // This fixture intercepts malformed network responses. Keep the service
  // worker from bypassing Playwright routes, especially in WebKit. The
  // dedicated PWA test exercises the real service worker and offline shell.
  const { page } = await localPage(t, browser, { width: 768, height: 900 }, { serviceWorkers: 'block' })
  await page.route('**/state.json', async route => {
    const reading = await (await route.fetch()).json()
    reading.meta.ageSeconds = 3600
    reading.recentQuality = [{ available: -1, total: 0 }]
    await route.fulfill({ json: reading })
  })
  await page.clock.setFixedTime(new Date(fixtureTime))
  await page.goto(base)
  await connectCompanion(page, key)
  await page.locator('#unlock').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#charge').textContent(), '–')
  assert.equal(await page.locator('#badge').textContent(), 'Expired')
  assert.equal(await page.locator('#baths').textContent(), 'Unavailable')

  await page.clock.setFixedTime(new Date(fixtureTime))
  const payload = { source: 'native', status: 'fresh', ageSeconds: 0, observedAt: new Date(fixtureTime).toISOString(),
    gallons: 10000, percent: '100', baths: -1, showers: 0.1, refillMinutes: 1000000 }
  await page.route('**/pwa/glance.json', route => route.fulfill({ json: payload }))
  await page.goto(base + '/pwa/')
  await page.getByLabel('Household key').fill('hp-tank+' + randomBytes(24).toString('hex'))
  const mockedResponse = page.waitForResponse(base + '/pwa/glance.json')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  assert.deepEqual(await (await mockedResponse).json(), payload)
  await page.getByText('Fresh', { exact: true }).waitFor()
  for (const id of ['percent', 'baths', 'showers', 'refill']) assert.equal(await page.locator('#' + id).textContent(), '–')
  assert.equal(await page.locator('#gallons').textContent(), 'Charge unavailable')
  Object.assign(payload, { ageSeconds: 'bad', percent: 55, gallons: 120 })
  await page.reload()
  await page.getByText('Unavailable', { exact: true }).waitFor()
  assert.equal(await page.locator('#percent').textContent(), '–')
  assert.match(await page.locator('#age').textContent(), /age unavailable/)
})

// These public-demo-style synthetic values are independent of household data.
test('a hot top with cool pipe probes stays coherent in the dashboard and household glance', async t => {
  const { path } = loggerFixture(t, { rows: [{ gallons: 210.144, rawGallons: 210.144, charge: 96,
    tank: 148, supply: 106, mixed: 84, power: 0 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  await state.refresh()
  const storagePath = scratch(t)
  const keys = openHouseholdKeys(storagePath)
  t.after(() => keys.close())
  const { key: householdKey } = keys.generate('Synthetic mixed-probe check')
  const owner = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: owner }, undefined, { storagePath })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const base = `http://127.0.0.1:${app.address().port}`
  const browser = await launchBrowser(t)
  for (const [device, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]]) {
    const { page, errors } = await localPage(t, browser, viewport, { reducedMotion: 'reduce' })
    await page.clock.install({ time: new Date(fixtureTime) })
    await page.goto(base)
    await connectCompanion(page, owner)
    await page.getByText('96%', { exact: true }).waitFor()
    assert.match(await page.locator('#gallons').textContent(), /^210.1 gal stored/)
    assert.equal(await page.locator('[data-field="TankTemp"] dd').textContent(), '148 °F')
    assert.equal(await page.locator('[data-field="HotWaterTemp"] dd').textContent(), 'Unavailable')
    assert.match(await page.locator('#pipe-probes').textContent(), /T1 106 °F · T10 84 °F/)
    assert.match(await page.locator('#sentence').textContent(), /conflicts.*estimates are paused/)
    for (const field of ['refill', 'baths']) assert.equal(await page.locator('#' + field).textContent(), 'Unavailable')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    // The visual fill and the headline must agree after the reading appears.
    const fill = await page.locator('.gauge .battery-fill').evaluate(element => element.getBoundingClientRect().height / element.parentElement.clientHeight)
    assert.ok(Math.abs(fill - 0.96) < 0.015)
    if (process.env.HARVEST_FULLSTACK_SCREENSHOTS) await page.locator('.battery-card').screenshot({ path: join(process.env.HARVEST_FULLSTACK_SCREENSHOTS, `dashboard-${device}.png`) })
    await page.goto(base + '/pwa/')
    try { await page.getByLabel('Household key').fill(householdKey) }
    catch (error) { throw new Error(error.message.replaceAll(householdKey, '[redacted]')) }
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page.getByText('Fresh', { exact: true }).waitFor()
    assert.equal(await page.locator('#percent').textContent(), '96')
    assert.equal(await page.locator('#gallons').textContent(), '210.1 equivalent gal')
    assert.equal(await page.locator('#temperatures').textContent(), 'Tank top 148 °F · Hot water –')
    assert.match(await page.locator('#reading-notice').textContent(), /conflicts.*estimates are paused/)
    for (const field of ['refill', 'baths', 'showers']) assert.equal(await page.locator('#' + field).textContent(), '–')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.HARVEST_FULLSTACK_SCREENSHOTS) await page.screenshot({ path: join(process.env.HARVEST_FULLSTACK_SCREENSHOTS, `glance-${device}.png`), fullPage: true })
    assert.deepEqual(errors, [])
  }
})
