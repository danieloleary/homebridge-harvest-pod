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
import { instruments } from '../packages/core/presentation.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { openHouseholdKeys } from '../packages/homebridge/household-keys.mjs'
import { pollingPreview } from '../packages/homebridge/polling.mjs'
import { fake, fixtureTime, loggerFixture, repo, scratch } from './support.mjs'
import { pumpWording, safetyWording, scaldWording } from './fixtures/safety-bounds.mjs'
import { testTimeout } from './timeouts.mjs'

const require = createRequire(import.meta.url)
const { chromium, webkit } = require(process.env.HARVEST_PLAYWRIGHT ?? 'playwright')
const executablePath = process.env.HARVEST_CHROMIUM
const browserName = process.env.HARVEST_UI_BROWSER ?? (executablePath ? 'chromium' : 'webkit')
assert.ok(['chromium', 'webkit'].includes(browserName), 'Set HARVEST_UI_BROWSER to chromium or webkit.')
const publicRoot = join(repo, 'packages', 'homebridge', 'homebridge-ui', 'public')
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
  const glance = desktop.page.getByRole('link', { name: 'Open the home-screen glance' })
  await glance.waitFor()
  assert.equal(await glance.getAttribute('href'), '/pwa/')
  await connectCompanion(desktop.page, householdKey)
  await desktop.page.getByText('Enter the owner key from Harvest Pod settings.').waitFor()
  assert.ok(desktop.errors.every(line => /401/.test(line)))
  desktop.errors.length = 0
  await desktop.page.clock.install({ time: new Date(clock) })
  await glance.click()
  assert.equal(new URL(desktop.page.url()).pathname, '/pwa/')
  try {
    await desktop.page.getByLabel('Household key').fill(householdKey)
  } catch (error) {
    throw new Error(error.message.replaceAll(householdKey, '[redacted]'))
  }
  await desktop.page.getByRole('button', { name: 'Connect', exact: true }).click()
  await desktop.page.getByText('Fresh', { exact: true }).waitFor()
  assert.equal(await desktop.page.locator('#percent').textContent(), '22')
  await desktop.page.getByRole('button', { name: 'Sign out' }).click()
  await desktop.page.getByLabel('Household key').waitFor()
  await desktop.page.goto(base)
  await connectCompanion(desktop.page, '   ')
  await desktop.page.getByText('Enter the owner key from Harvest Pod settings.').waitFor()
  assert.equal(await desktop.page.locator('#unlock').isVisible(), true)
  await connectCompanion(desktop.page, key)
  await desktop.page.getByText('22%', { exact: true }).waitFor()
  await desktop.page.getByText(/short of the hot water you planned to use/).waitFor()
  assert.equal(await desktop.page.locator('#comfort').isVisible(), true)
  assert.match(await desktop.page.locator('#comfort-vacation').textContent(), /can't read a vacation hold/)
  const desktopSentence = desktop.page.locator('#sentence')
  const safety = await desktopSentence.textContent()
  assert.match(safety, safetyWording)
  assert.match(safety, scaldWording)
  assert.doesNotMatch(safety, /My mixed-water reading is above/)
  assert.deepEqual(await desktop.page.locator('.instrument dt').allTextContents(), instruments.slice(1).map(({ name }) => name))
  const toggle = desktop.page.locator('#units')
  await toggle.click()
  await desktop.page.getByText('184 L left · 43.33 °C equivalent').waitFor()
  await desktop.page.getByText('59.00 °C', { exact: true }).waitFor()
  assert.match(await desktop.page.locator('#pipe-probes').textContent(), /T10 48.94 °C/)
  await desktop.page.getByText('0.00 L/min', { exact: true }).waitFor()
  assert.doesNotMatch(await desktopSentence.textContent(), /Fahrenheit/)
  assert.match(await desktopSentence.textContent(), /no hotter than 48.89 degrees Celsius/)
  await toggle.click()
  assert.match(await desktop.page.locator('#pipe-probes').textContent(), /T10 120.1 °F/)
  const radii = await desktop.page.locator('.vessel-card').evaluate((card) => ({
    card: getComputedStyle(card).borderTopLeftRadius,
    vessel: getComputedStyle(card.querySelector('.vessel')).borderTopLeftRadius,
    backdrop: getComputedStyle(card).backdropFilter,
  }))
  assert.deepEqual(radii, { card: '24px', vessel: '22px', backdrop: 'saturate(1.6) blur(18px)' })

  const mobile = await localPage(t, browser, { width: 390, height: 844 })
  await mobile.page.clock.install()
  clock = fixtureTime + 1_800_000
  await mobile.page.goto(base)
  await connectCompanion(mobile.page, key)
  await mobile.page.getByText(/Logger · 30 minutes ago/).waitFor()
  assert.equal(await mobile.page.locator('.gauge').getAttribute('data-status'), 'fresh')
  clock++
  await mobile.page.clock.fastForward(15_000)
  await mobile.page.getByText('Stale · Logger · 30 minutes ago', { exact: true }).waitFor()
  await mobile.page.getByText(/last Thermal Battery reading/).waitFor()
  assert.equal(await mobile.page.locator('#comfort-morning').textContent(), 'Unavailable')
  assert.match(await mobile.page.locator('#comfort-coast').textContent(), /need a fresh tank reading/)
  assert.match(await mobile.page.locator('#comfort-vacation').textContent(), /need a fresh reading to show equipment status/)
  assert.equal(await mobile.page.locator('.gauge').getAttribute('data-status'), 'stale')
  await mobile.page.locator('#units').click()
  await mobile.page.getByText(/184 L at last read/).waitFor()
  await mobile.page.getByText('Stale · Logger · 30 minutes ago', { exact: true }).waitFor()
  const pumpRow = mobile.page.locator('[data-field="HeatPump"]')
  await pumpRow.getByText('Status stale').waitFor()
  assert.equal(await pumpRow.locator('.wattage').isHidden(), true)
  assert.doesNotMatch(await mobile.page.locator('#sentence').textContent(), /My mixed-water reading is above/)
  assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth), 390)

  const moved = path + '.saved'
  renameSync(path, moved)
  try {
    await state.refresh()
    await mobile.page.clock.fastForward(15_000)
    await mobile.page.getByText('Logger telemetry unavailable').waitFor()
    await pumpRow.getByText('Unavailable').waitFor()
    assert.ok((await mobile.page.locator('#sentence').textContent()).includes(pumpWording.loggerUnreadable))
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
  assert.equal(await settings.page.locator('#setup').evaluate(el => el.open), false)
  assert.equal(await settings.page.locator('#reading-details').evaluate(el => el.open), false)
  assert.equal(await settings.page.locator('#glance-pump').isVisible(), true)
  const phone = settings.page
  await phone.setViewportSize({ width: 375, height: 812 })
  await phone.getByLabel('Pod address').fill(host)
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
  await settings.page.getByRole('button', { name: /(?:Set up Harv|App settings)/ }).click()
  await settings.page.getByText(/LAN access uses unencrypted HTTP/).waitFor()
  assert.equal(await settings.page.locator('#dashboard-url').textContent(), 'http://127.0.0.1:8932/')
  assert.equal(await settings.page.locator('#glance-url').textContent(), 'http://127.0.0.1:8932/pwa/')
  assert.equal(await settings.page.locator('#mcp-url').textContent(), 'http://127.0.0.1:8932/mcp')
  await settings.page.getByText('Advanced', { exact: true }).click()
  await settings.page.getByLabel('Local app port').fill('8933')
  assert.equal(await settings.page.locator('#glance-url').textContent(), 'http://127.0.0.1:8933/pwa/')
  assert.equal(await settings.page.locator('#mcp-url').textContent(), 'http://127.0.0.1:8933/mcp')
  await settings.page.getByText(/Household enrollment is closed/).waitFor()
  await settings.page.getByRole('button', { name: 'Generate owner key' }).click()
  await settings.page.getByText(/Owner key generated/).waitFor()
  await settings.page.getByRole('button', { name: 'Show key', exact: true }).click()
  assert.equal(await settings.page.locator('#owner-key').getAttribute('type'), 'text')
  await settings.page.getByRole('button', { name: 'Hide key', exact: true }).click()
  assert.equal(await settings.page.locator('#owner-key').getAttribute('type'), 'password')
  await settings.page.getByText('Household keys', { exact: true }).click()
  await settings.page.getByLabel('Key name').fill('Kitchen Shortcut')
  await settings.page.getByRole('button', { name: 'Generate household key' }).click()
  await settings.page.getByText('Household key generated.', { exact: true }).waitFor()
  assert.ok(await settings.page.locator('#issued-key').inputValue())
  await settings.page.getByRole('button', { name: 'Hide key', exact: true }).click()
  assert.ok(!(await settings.page.locator('#issued-key').inputValue()))
  await settings.page.getByRole('button', { name: 'Revoke Kitchen Shortcut' }).click()
  await settings.page.getByText('Household key revoked.', { exact: true }).waitFor()
  assert.equal(await settings.page.getByRole('button', { name: 'Revoke Kitchen Shortcut' }).count(), 0)
  await settings.page.getByText('Siri Shortcuts', { exact: true }).click()
  await settings.page.getByText(/a household key from Homebridge settings/).waitFor()
  const perShower = settings.page.getByLabel('Hot water per shower (gal at 110 °F)')
  await perShower.fill('0')
  await perShower.dispatchEvent('change')
  assert.equal(await perShower.evaluate((input) => input.validity.customError), true)
  await perShower.fill('12')
  const perBath = settings.page.getByLabel('Hot water per shared bath (gal at 110 °F)')
  await perBath.fill('0')
  await perBath.dispatchEvent('change')
  assert.equal(await perBath.evaluate(input => input.validity.customError), true)
  await perBath.fill('24')
  await settings.page.getByLabel('Hot water to keep in reserve (gal at 110 °F)').fill('0')
  await settings.page.getByRole('button', { name: 'Test Connection' }).click()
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
  assert.match(await deadline.textContent(), /^My preview stays fresh through .+ UTC\.$/)
  const timing = settings.page.locator('#poll-timing')
  assert.match(await timing.textContent(), /source lag \d+ s, read time \d+ s/)
  assert.match(await timing.textContent(), /next wait is 300 s.+retry waits 600 s/)
  assert.match(await timing.textContent(), /Actual bridge retry timing may differ/)
  await settings.page.clock.fastForward(FRESHNESS_MS + 2000)
  await settings.page.getByText(/My preview went stale after .+ UTC/).waitFor()
  await settings.page.getByText(/scan its QR code/).waitFor()
  await settings.page.getByLabel('Connection type').selectOption('logger-db')
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  assert.match(await settings.page.locator('#save-state').textContent(), /Unsaved/)
  const loggerPreview = loggerFixture(t, { rows: [{ time: Date.now() - FRESHNESS_MS - 60_000 }] })
  await settings.page.getByLabel('Logger database path').fill(loggerPreview.path)
  await settings.page.getByRole('button', { name: 'Test Connection' }).click()
  try {
    await settings.page.getByText(/Stale · Logger/).waitFor()
  } catch (error) {
    t.diagnostic(await settings.page.locator('#age').textContent())
    t.diagnostic(await settings.page.locator('#connection-result').textContent())
    throw error
  }
  assert.equal(await settings.page.locator('#baths').textContent(), 'Unavailable')
  assert.equal(await settings.page.locator('#refill').textContent(), 'Unavailable')
  assert.equal(await settings.page.locator('#pump-status').textContent(), 'Status stale')
  assert.match(await settings.page.locator('#test-state').textContent(), /logger last wrote/)
  await settings.page.clock.fastForward(45 * 60_000)
  await settings.page.getByText(/Preview · Expired · Logger/).waitFor()
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  await settings.page.evaluate(() => {
    const request = window.homebridge.request
    window.homebridge.request = async (route, data) => route === '/preview'
      ? { failure: { code: window.failure } } : request(route, data)
  })
  for (const [code, action] of Object.entries({
    busy: /five minutes/, invalid_config: /full path/, network_error: /reach the Pod/,
    logger_unavailable: /database path/, logger_unreadable: /pod_status/, sqlite_error: /readable Harvest/,
    api_drift: /Pod observation time/, read_failed: /recent row/,
    pod_login_required: /app password in the logger/, pod_login_refused: /app password in the logger/,
  })) {
    await settings.page.evaluate(value => { window.failure = value }, code)
    await settings.page.locator('#test-connection').click()
    assert.match(await settings.page.locator('#test-state').textContent(), action)
    assert.equal(await settings.page.locator('#charge').textContent(), '–')
  }
  await settings.page.evaluate(() => {
    window.homebridge.request = () => new Promise(resolve => { window.finishTest = resolve })
  })
  await settings.page.locator('#test-connection').click()
  await settings.page.locator('#db-path').fill('/edited.db')
  await settings.page.evaluate(result => window.finishTest(result), preview)
  assert.match(await settings.page.locator('#test-state').textContent(), /Changed/)
  assert.equal(await settings.page.locator('#charge').textContent(), '–')
  // Simulate Homebridge Save and a new settings session, including logger-only use.
  const page = settings.page
  const address = page.getByLabel('Pod address')
  if (!await address.isVisible()) await page.getByText('Optional Pod address').click()
  assert.equal(await address.isVisible(), true)
  for (const value of ['127.0.0.1:8934', '']) {
    if (!await address.isVisible()) await page.getByText('Optional Pod address').click()
    await address.fill(value)
    await address.blur()
    await page.waitForFunction(expected => window.stagedConfig?.dbPath === '/edited.db' &&
      (window.stagedConfig.host ?? '') === expected, value)
    await page.evaluate(() => sessionStorage.setItem('savedSettings', JSON.stringify(window.stagedConfig)))
    await page.reload()
    await page.getByLabel('Logger database path').waitFor()
    assert.equal(await page.getByLabel('Connection type').inputValue(), 'logger-db')
    assert.equal(await page.getByLabel('Logger database path').inputValue(), '/edited.db')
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
  await page.getByLabel('Logger database path').waitFor()
  assert.equal(await page.getByLabel('Connection type').inputValue(), 'logger-db')
  assert.equal(await password.isVisible(), true)
  assert.equal(await password.getAttribute('type'), 'password')
  assert.equal(await page.getByLabel('Pod username').isVisible(), false)
  assert.equal(await page.locator('#pod-settings').evaluate(el => el.open), false)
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
  for (const { errors } of [desktop, mobile, settings]) assert.deepEqual(errors, [])
  if (process.env.HARVEST_UI_HERO) {
    mkdirSync(join(repo, 'docs', 'images'), { recursive: true })
    await desktop.page.waitForFunction(() => {
      const vessel = document.querySelector('.vessel')
      const liquid = document.querySelector('.liquid')
      return liquid.getBoundingClientRect().height / vessel.clientHeight >= 0.31
    })
    await desktop.page.locator('.vessel-card').screenshot({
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
  for (const surface of ['settings', 'dashboard']) {
    const { page, errors } = await localPage(t, browser, { width: 1024, height: 900 })
    if (surface === 'settings') {
      const saved = { transport: 'logger-db', dbPath: '/example.db', listenerEnabled: true, pollIntervalSeconds: 900 }
      await page.exposeFunction('fixtureRead', async (config) => {
        const reading = state.read()
        return { ...reading, childBridge: true, siri: siriState(reading), polling: pollingPreview(reading.meta, config?.pollIntervalSeconds, clock - 3500, clock) }
      })
      await page.addInitScript(({ saved, freshnessMs, appUrl }) => {
        window.homebridge = {
          getPluginConfig: async () => [saved],
          updatePluginConfig: async ([config]) => { window.stagedConfig = config },
          request: async (route, config) => {
            if (route === '/presentation') return { ...(await (await fetch(route)).json()), freshnessMs }
            if (route === '/pairing') return { status: 'paired' }
            if (route === '/household-keys') return []
            const reading = await window.fixtureRead(config)
            if (route === '/preview') return reading
            return { saved: true, child: true, source: 'logger-db', access: true, reading, appUrl }
          },
        }
      }, { saved, freshnessMs: FRESHNESS_MS, appUrl: base + '/' })
    }
    await page.goto(base)
    if (surface === 'dashboard') {
      await connectCompanion(page, key)
    } else {
      await page.getByText('71%', { exact: true }).waitFor()
      await page.getByRole('link', { name: 'Open Harv' }).waitFor()
      assert.equal(await page.getByRole('link', { name: 'Open Harv' }).getAttribute('href'), base + '/')
      assert.equal(await page.locator('#pump-status').textContent(), 'Running')
      assert.match(await page.locator('#baths').textContent(), /[1-9]/)
      assert.match(await page.locator('#glance-summary').textContent(), /Tank at or below 140 °F/)
      for (const id of ['advanced-settings', 'local-app-settings', 'setup', 'reading-details', 'siri', 'sentence-panel']) {
        assert.equal(await page.locator('#' + id).evaluate(el => el.open), false, id)
      }
      assert.equal(await page.locator('#pod-summary').isVisible(), true)
      assert.equal(await page.locator('#native-fields').isVisible(), false)
      assert.equal(await page.locator('#logger-fields').isVisible(), true)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      if (process.env.HARVEST_CONFIG_UX) {
        mkdirSync(join(repo, 'docs/images/config-ux-18'), { recursive: true })
        await page.locator('.brand').evaluate(el => {
          const badge = document.createElement('span')
          badge.className = 'hint'
          badge.textContent = '· Synthetic'
          el.append(badge)
        })
      }
      for (const width of [390, 1024]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await page.evaluate(() => window.scrollTo(0, 0))
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
        const pump = await page.locator('#glance-pump').boundingBox()
        const appCard = await page.locator('#app-card').boundingBox()
        assert.ok(pump.y + pump.height < page.viewportSize().height)
        assert.ok(appCard.y + appCard.height < page.viewportSize().height)
        const connection = await page.locator('#test-connection').boundingBox()
        assert.ok(connection.y + connection.height <= page.viewportSize().height)
        if (process.env.HARVEST_CONFIG_UX) {
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await page.screenshot({
            path: join(repo, 'docs/images/config-ux-18', `fresh-${width}.png`),
            animations: 'disabled', caret: 'hide',
          })
          await page.screenshot({
            path: join(repo, 'docs/images/config-ux-18', `collapsed-${width}.png`),
            fullPage: true, animations: 'disabled', caret: 'hide',
          })
        }
      }
      await page.getByText('Advanced', { exact: true }).click()
      const interval = page.getByLabel('Reading interval (seconds)')
      const warning = page.locator('#poll-warning')
      const deadline = page.locator('#poll-deadline')
      await page.getByText(/5-minute default/).waitFor()
      assert.equal(await interval.inputValue(), '900')
      assert.equal(await warning.textContent(), '')
      assert.equal(await page.evaluate(() => window.stagedConfig), undefined)
      await deadline.getByText('My bridge reading stays fresh through 2026-01-01 12:55:00 UTC.').waitFor()
      for (const seconds of [1799, 1800, 1801, 3600, 300]) {
        await interval.fill(String(seconds))
        assert.equal(Boolean(await warning.textContent()), seconds >= 1800)
        await interval.dispatchEvent('change')
        await page.waitForFunction(value => window.stagedConfig?.pollIntervalSeconds === value, seconds)
      }
      // A shorter interval can still exceed freshness because of source lag
      // and read duration. This preview is independent of the saved bridge.
      clock += 240_500
      await interval.fill('1560')
      await interval.dispatchEvent('change')
      await page.locator('#test-connection').click()
      await deadline.getByText('My preview stays fresh through 2026-01-01 12:55:00 UTC.').waitFor()
      const timing = page.locator('#poll-timing')
      assert.match(await timing.textContent(), /source lag 241 s, read time 4 s/)
      assert.match(await timing.textContent(), /next wait is 1560 s.+retry waits 3120 s/)
      assert.match(await timing.textContent(), /cadence exceeds freshness/)
      await page.locator('#return-live').click()
      assert.equal(await timing.isVisible(), false)
      clock -= 240_500
      await deadline.getByText('My bridge reading stays fresh through 2026-01-01 12:55:00 UTC.').waitFor()
      await page.locator('#setup > summary').click()
      await page.locator('#setup [data-state=complete]').nth(4).waitFor()
      assert.equal(await page.locator('#setup [data-state=complete]').count(), 5)
    }
    await page.getByText('71%', { exact: true }).waitFor()
    assert.match(await page.locator('#quality').textContent(), /23 of 35/)
    assert.match(await page.locator('#refill').textContent(), /63 min/)
    assert.match(await page.locator('#sentence').textContent(), scaldWording)
    assert.match(await page.locator('#baths').textContent(), /[1-9]/)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.evaluate(() => window.scrollTo(0, 0))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      const harv = page.locator('.masthead .brand img')
      assert.ok(await harv.isVisible())
      assert.equal(await harv.getAttribute('src'), 'homebridge-harvest-pod.png')
      assert.deepEqual(await harv.evaluate(async image => {
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }), [100, 100])
      if (process.env.HARVEST_FIRST_RUN) {
        // Stop before the local connection form and Shortcut URL.
        if (surface === 'settings') await page.locator('#reading-details').evaluate(el => { el.open = true })
        const height = await page.locator('#health').evaluate(el => Math.ceil(el.getBoundingClientRect().bottom) + 8)
        await page.screenshot({ path: join(repo, 'docs/images', `first-run-${surface}-${width}.png`),
          fullPage: true, clip: { x: 0, y: 0, width, height } })
      }
    }
    if (surface === 'settings') {
      const checkSetup = page.locator('#check-setup')
      const refreshSetup = async () => {
        await checkSetup.click()
        // Settings waits for both the bridge reading and pairing response.
        await page.locator('#check-setup:enabled').waitFor()
      }
      clock += FRESHNESS_MS
      await state.refresh() // A fresh duplicate has the same freshness deadline.
      await refreshSetup()
      assert.equal(await page.locator('#poll-deadline').textContent(), 'My bridge reading stays fresh through 2026-01-01 12:55:00 UTC.')
      clock++
      await refreshSetup()
      assert.equal(await page.locator('#poll-deadline').textContent(), 'My bridge reading went stale after 2026-01-01 12:55:00 UTC.')
      assert.equal(await page.locator('#baths').textContent(), 'Unavailable')
      assert.equal(await page.locator('#pump-status').textContent(), 'Status stale')
      assert.equal(await page.locator('.gauge').getAttribute('data-status'), 'stale')
      if (process.env.HARVEST_CONFIG_UX) {
        await page.locator('#advanced-settings > summary').click()
        await page.locator('#setup > summary').click()
        for (const width of [390, 1024]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
          await page.evaluate(() => window.scrollTo(0, 0))
          // Allow the resized glass backdrop to paint before capturing the frame.
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await page.locator('#glance-pump').getByText('Status stale').waitFor()
          await page.screenshot({ path: join(repo, 'docs/images/config-ux-18', `stale-${width}.png`),
            animations: 'disabled', caret: 'hide' })
        }
        await page.locator('#setup > summary').click()
        await page.locator('#advanced-settings > summary').click()
      }
      clock -= FRESHNESS_MS + 1
      await page.evaluate(() => {
        window.homebridge.request = async route => {
          if (route === '/pairing') return { status: 'setup' }
          return { saved: true, child: true, access: false }
        }
      })
      await refreshSetup()
      assert.match(await page.locator('#poll-deadline').textContent(), /I need a current reading/)
      assert.match(await page.locator('#bridge-state').textContent(), /Enable local access/)
      assert.match(await page.locator('#pair-state').textContent(), /Enable the child bridge/)
      assert.match(await page.locator('#fresh-state').textContent(), /Waiting/)
      await page.evaluate(() => {
        window.homebridge.request = async route => {
          if (route === '/pairing') return { status: 'pending' }
          return { saved: true, child: true, access: true, source: 'logger-db',
            reading: { childBridge: true, meta: { source: 'logger-db', status: 'unavailable' },
              failure: { code: 'logger_unavailable' } } }
        }
      })
      await refreshSetup()
      assert.match(await page.locator('#bridge-state').textContent(), /Running/)
      assert.match(await page.locator('#fresh-state').textContent(), /database path/)
      assert.match(await page.locator('#pair-state').textContent(), /QR/)
    } else {
      clock += 300000
      logger.write({ time: clock, gallons: 0, charge: 0, tank: null, mixed: null })
      await state.refresh()
      await page.reload()
      await connectCompanion(page, key)
      await page.getByText('0%', { exact: true }).waitFor()
      assert.equal(await page.locator('#baths').textContent(), '≈ 0')
      assert.match(await page.locator('#sensors').textContent(), /4 of 6/)
      assert.match(await page.locator('#gallons').textContent(), /^0 gal left/)
    }
    assert.deepEqual(errors, [])
  }
})

test('synthetic overfill keeps REST, dashboard text and vessel at the same nominal limit', async t => {
  const { path } = loggerFixture(t, { rows: [{ gallons: 260, charge: 99 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key }, undefined, { storagePath: scratch(t) })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const base = `http://127.0.0.1:${app.address().port}`
  const response = await fetch(base + '/tank.json', { headers: { Authorization: `Bearer ${key}` } })
  assert.partialDeepStrictEqual(await response.json(), { tank_charge_pct: 100, tank_gal: 218.9 })

  const browser = await launchBrowser(t)
  const { page } = await localPage(t, browser, { width: 1024, height: 900 })
  await page.goto(base)
  await connectCompanion(page, key)
  await page.getByText('100%', { exact: true }).waitFor()
  assert.equal(await page.locator('.gauge').evaluate(el => el.style.getPropertyValue('--fill')), '100%')
  assert.match(await page.locator('#gallons').textContent(), /^218.9 gal left/)
  assert.match(await page.locator('#sentence').textContent(), /capacity limit/)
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
  await page.goto('http://127.0.0.1:' + app.address().port)
  await connectCompanion(page, key)
  await page.locator('#unlock').waitFor({ state: 'hidden' })
  for (const metric of [false, true]) {
    if (metric) await page.getByText('Show °C and liters').click()
    assert.match(await page.locator('#gallons').textContent(), /unavailable/)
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
  await page.goto(base)
  await connectCompanion(page, key)
  await page.locator('#unlock').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#charge').textContent(), '–')
  assert.equal(await page.locator('#quality').textContent(), 'Unavailable')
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
    assert.match(await page.locator('#gallons').textContent(), /^210.1 gal left/)
    assert.equal(await page.locator('[data-field="TankTemp"] dd').textContent(), '148 °F')
    assert.equal(await page.locator('[data-field="HotWaterTemp"] dd').textContent(), 'Unavailable')
    assert.match(await page.locator('#pipe-probes').textContent(), /T1 106 °F · T10 84 °F/)
    assert.match(await page.locator('#sentence').textContent(), /conflicts.*estimates are paused/)
    for (const field of ['refill', 'baths']) assert.equal(await page.locator('#' + field).textContent(), 'Unavailable')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    // The visual fill and the headline must agree after the reading appears.
    const fill = await page.locator('.gauge .liquid').evaluate(element => element.getBoundingClientRect().height / element.parentElement.clientHeight)
    assert.ok(Math.abs(fill - 0.96) < 0.015)
    if (process.env.HARVEST_FULLSTACK_SCREENSHOTS) await page.locator('.vessel-card').screenshot({ path: join(process.env.HARVEST_FULLSTACK_SCREENSHOTS, `dashboard-${device}.png`) })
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
