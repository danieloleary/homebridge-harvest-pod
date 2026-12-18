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
import { pollingPreview } from '../packages/homebridge/polling.mjs'
import { fake, fixtureTime, loggerFixture, repo, scratch } from './support.mjs'
import { pumpWording, safetyWording, scaldWording } from './fixtures/safety-bounds.mjs'

const require = createRequire(import.meta.url)
const { chromium, webkit } = require(process.env.HARVEST_PLAYWRIGHT ?? 'playwright')
const executablePath = process.env.HARVEST_CHROMIUM
const browserName = process.env.HARVEST_UI_BROWSER ?? (executablePath ? 'chromium' : 'webkit')
assert.ok(['chromium', 'webkit'].includes(browserName), 'Set HARVEST_UI_BROWSER to chromium or webkit.')
const publicRoot = join(repo, 'packages', 'homebridge', 'homebridge-ui', 'public')
const css = readFileSync(join(publicRoot, 'dashboard.css'))
const js = readFileSync(join(publicRoot, 'dashboard.js'))
const html = readFileSync(join(publicRoot, 'index.html'), 'utf8')
const auditEvidence = process.env.HARVEST_PLUGIN_UX_SCREENSHOTS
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

async function localPage(t, browser, viewport) {
  const page = await browser.newPage({ viewport, colorScheme: 'light', timezoneId: 'UTC' })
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

test('the companion app and custom settings render at desktop and mobile widths', { timeout: auditEvidence ? 60_000 : 30_000 }, async (t) => {
  let clock = fixtureTime + 10_000
  const { path } = loggerFixture(t)
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key, plannedGallons: 30 })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  const browser = await launchBrowser(t)
  const base = `http://127.0.0.1:${app.address().port}`
  const desktop = await localPage(t, browser, { width: 1024, height: 900 })
  await desktop.page.goto(base)
  assert.equal(await desktop.page.title(), 'Harvest Pod')
  await connectCompanion(desktop.page, key)
  await desktop.page.getByText('32%', { exact: true }).waitFor()
  await desktop.page.getByText(/short of the hot water you planned to use/).waitFor()
  const desktopSentence = desktop.page.locator('#sentence')
  const safety = await desktopSentence.textContent()
  assert.match(safety, safetyWording)
  assert.match(safety, scaldWording)
  assert.match(safety, /My mixed-water reading is above 120 degrees Fahrenheit/)
  assert.deepEqual(await desktop.page.locator('.instrument dt').allTextContents(), instruments.slice(1).map(({ name }) => name))
  const radii = await desktop.page.locator('.vessel-card').evaluate((card) => ({
    card: getComputedStyle(card).borderTopLeftRadius,
    vessel: getComputedStyle(card.querySelector('.vessel')).borderTopLeftRadius,
    backdrop: getComputedStyle(card).backdropFilter,
  }))
  assert.deepEqual(radii, { card: '24px', vessel: '22px', backdrop: 'saturate(1.6) blur(18px)' })

  const mobile = await localPage(t, browser, { width: 390, height: 844 })
  await mobile.page.clock.install()
  clock = fixtureTime + FRESHNESS_MS + 10_000
  await mobile.page.goto(base)
  await connectCompanion(mobile.page, key)
  await mobile.page.getByText('Stale · Logger · 15 minutes ago', { exact: true }).waitFor()
  await mobile.page.getByText(/last Thermal Battery reading/).waitFor()
  assert.equal(await mobile.page.locator('.gauge').getAttribute('data-status'), 'stale')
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

  const { host } = await fake(t)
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
    if (path === '/preview') preview = data
    return data
  })
  await settings.page.addInitScript(() => {
    window.homebridge = {
      request: (path, payload) => {
        if (payload && 'labelPassword' in payload) window.forwardedLegacyField = true
        return window.customUiRequest(path, payload)
      },
      getPluginConfig: async () => [{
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
  assert.equal(await settings.page.getByLabel('Name', { exact: true }).inputValue(), 'Harvest Pod')
  assert.equal(await settings.page.getByLabel('Connection type').inputValue(), 'native')
  assert.equal(await settings.page.getByLabel('Pod address').inputValue(), '')
  if (auditEvidence) await settings.page.locator('#settings').screenshot({ path: join(auditEvidence, 'connection-defaults.png') })
  await settings.page.getByLabel('Name', { exact: true }).fill('Synthetic Harvest')
  await settings.page.getByLabel('Pod address').fill(host)
  await settings.page.getByText('Local app, agents, and Siri', { exact: true }).click()
  await settings.page.getByText(/LAN access uses unencrypted HTTP/).waitFor()
  assert.equal(await settings.page.getByLabel('Enable local access').isChecked(), false)
  for (const [label, placeholder] of [
    ['Local service address', '127.0.0.1'], ['Local service port', '8932'],
    ['Hot water per shower (equivalent gal)', '10'], ['Hot water per shared bath (equivalent gal)', '30'],
    ['Hot water estimate reserve override (equivalent gal)', 'Pod setting or 60'],
  ]) assert.equal(await settings.page.getByLabel(label).getAttribute('placeholder'), placeholder)
  assert.match(await settings.page.locator('#glance-url').textContent(), /\/pwa\/$/)
  assert.equal(await settings.page.getByLabel('Paired analysis export path').inputValue(), '')
  assert.equal(await settings.page.getByLabel('Planned hot water use (equivalent gal)').inputValue(), '')
  if (auditEvidence) await settings.page.locator('#settings details').first().screenshot({ path: join(auditEvidence, 'local-access-defaults.png') })
  await settings.page.getByLabel('Enable local access').check()
  assert.equal(await settings.page.locator('#owner-key').evaluate(input => input.validity.valueMissing), true)
  const listener = settings.page.getByLabel('Local service address')
  await listener.fill('0.0.0.0')
  await listener.dispatchEvent('change')
  assert.equal(await listener.evaluate(input => input.validity.customError), true)
  await settings.page.getByText(/Enter a loopback or private IPv4 address/).waitFor()
  await listener.fill('127.0.0.1')
  assert.equal(await listener.evaluate(input => input.validity.customError), false)
  await settings.page.getByLabel('Local service port').fill('8933')
  await settings.page.getByLabel('Paired analysis export path').fill('/example-analysis.json')
  await settings.page.getByLabel('Planned hot water use (equivalent gal)').fill('30')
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
  await settings.page.getByText(/a household key from Homebridge settings/).waitFor()
  const perShower = settings.page.getByLabel('Hot water per shower (equivalent gal)')
  await perShower.fill('0')
  await perShower.dispatchEvent('change')
  assert.equal(await perShower.evaluate((input) => input.validity.customError), true)
  await perShower.fill('12')
  const perBath = settings.page.getByLabel('Hot water per shared bath (equivalent gal)')
  await perBath.fill('0')
  await perBath.dispatchEvent('change')
  assert.equal(await perBath.evaluate(input => input.validity.customError), true)
  await perBath.fill('24')
  await settings.page.getByLabel('Hot water estimate reserve override (equivalent gal)').fill('0')
  await settings.page.getByRole('button', { name: 'Test Connection' }).click()
  await settings.page.getByText('32%', { exact: true }).waitFor()
  await settings.page.getByRole('link', { name: 'View preview' }).click()
  assert.equal(await settings.page.locator('#vessel-title').evaluate(el => el === document.activeElement), true)
  if (auditEvidence) await settings.page.locator('.vessel-card').screenshot({ path: join(auditEvidence, 'native-preview.png'), animations: 'disabled' })
  // Loading an old config must preserve child settings without forwarding the retired field.
  assert.deepEqual(await settings.page.evaluate(() => ({
    forwarded: Boolean(window.forwardedLegacyField),
    retained: 'labelPassword' in window.stagedConfig,
    name: window.stagedConfig.name,
    listener: window.stagedConfig.listenerEnabled,
    port: window.stagedConfig.listenerPort,
    address: window.stagedConfig.listenerAddress,
    analysis: window.stagedConfig.pairedDataPath,
    plan: window.stagedConfig.plannedGallons,
    interval: window.stagedConfig.pollIntervalSeconds,
    bridge: window.stagedConfig._bridge,
  })), { forwarded: false, retained: false, name: 'Synthetic Harvest', listener: true, port: 8933, address: '127.0.0.1', analysis: '/example-analysis.json', plan: 30, interval: 300, bridge: { name: 'Scratch Child' } })
  assert.equal(preview.answers.showers_available.gal_per_shower, 12)
  assert.equal(preview.answers.showers_available.gal_per_shared_bath, 24)
  assert.equal(preview.answers.showers_available.baths_available, 2)
  assert.equal(preview.answers.showers_available.reserve_gal, 0)
  assert.equal(preview.answers.showers_available.showers_available, 4)
  await settings.page.getByText('Advanced', { exact: true }).click()
  const deadline = settings.page.locator('#poll-deadline')
  assert.match(await deadline.textContent(), /^My preview stays fresh through .+ UTC\.$/)
  const timing = settings.page.locator('#poll-timing')
  assert.match(await timing.textContent(), /source lag \d+ s, read time \d+ s/)
  assert.match(await timing.textContent(), /next wait is 300 s.+retry waits 600 s/)
  assert.match(await timing.textContent(), /Actual bridge retry timing may differ/)
  await settings.page.clock.fastForward(FRESHNESS_MS + 2000)
  await settings.page.getByText(/My preview went stale after .+ UTC/).waitFor()
  await settings.page.getByText(/scan its QR code/).waitFor()
  await settings.page.getByRole('link', { name: 'Pairing', exact: true }).click()
  assert.equal(await settings.page.locator('#pairing-title').evaluate(el => el === document.activeElement), true)
  if (auditEvidence) await settings.page.locator('#pairing').screenshot({ path: join(auditEvidence, 'pairing-pending.png') })
  await settings.page.getByLabel('Connection type').selectOption('logger-db')
  assert.equal(await settings.page.locator('#charge').textContent(), '—')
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
  if (auditEvidence) await settings.page.locator('.vessel-card').screenshot({ path: join(auditEvidence, 'stale-logger-preview.png'), animations: 'disabled' })
  assert.match(await settings.page.locator('#test-state').textContent(), /logger last wrote/)
  await settings.page.clock.fastForward(45 * 60_000)
  await settings.page.getByText(/Preview · Expired · Logger/).waitFor()
  assert.equal(await settings.page.locator('#charge').textContent(), '—')
  await settings.page.evaluate(() => {
    const request = window.homebridge.request
    window.homebridge.request = async (route, data) => route === '/preview'
      ? { failure: { code: window.failure } } : request(route, data)
  })
  for (const [code, action] of Object.entries({
    busy: /five minutes/, invalid_config: /full path/, network_error: /reach the Pod/,
    logger_unavailable: /database path/, logger_unreadable: /pod_status/, sqlite_error: /readable Harvest/,
    api_drift: /source timestamp/, read_failed: /recent row/,
  })) {
    await settings.page.evaluate(value => { window.failure = value }, code)
    await settings.page.locator('#test-connection').click()
    assert.match(await settings.page.locator('#test-state').textContent(), action)
    assert.equal(await settings.page.locator('#charge').textContent(), '—')
    if (auditEvidence && code === 'logger_unavailable') await settings.page.locator('#connection-result').screenshot({ path: join(auditEvidence, 'logger-error.png') })
  }
  await settings.page.evaluate(() => {
    window.homebridge.request = () => new Promise(resolve => { window.finishTest = resolve })
  })
  await settings.page.locator('#test-connection').click()
  await settings.page.locator('#db-path').fill('/edited.db')
  await settings.page.evaluate(result => window.finishTest(result), preview)
  assert.match(await settings.page.locator('#test-state').textContent(), /Changed/)
  assert.equal(await settings.page.locator('#charge').textContent(), '—')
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
test('first-run evidence at phone and desktop widths', { timeout: auditEvidence ? 60_000 : 30_000 }, async (t) => {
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
      const saved = { transport: 'logger-db', dbPath: '/example.db', listenerEnabled: true, agentToken: randomBytes(24).toString('hex'), pollIntervalSeconds: 900 }
      await page.exposeFunction('fixtureRead', async (config) => {
        const reading = state.read()
        return { ...reading, childBridge: true, siri: siriState(reading), polling: pollingPreview(reading.meta, config?.pollIntervalSeconds, clock - 3500, clock) }
      })
      await page.addInitScript(({ saved, freshnessMs }) => {
        window.homebridge = {
          getPluginConfig: async () => [saved],
          updatePluginConfig: async ([config]) => { window.stagedConfig = config },
          request: async (route, config) => {
            if (route === '/presentation') return { ...(await (await fetch(route)).json()), freshnessMs }
            if (route === '/pairing') return { status: 'paired' }
            if (route === '/household-keys') return []
            const reading = await window.fixtureRead(config)
            if (route === '/preview') return reading
            return { saved: true, child: true, source: 'logger-db', access: true, reading }
          },
        }
      }, { saved, freshnessMs: FRESHNESS_MS })
    }
    await page.goto(base)
    if (surface === 'dashboard') {
      await connectCompanion(page, key)
    } else {
      await page.getByText('Advanced', { exact: true }).click()
      const interval = page.getByLabel('Polling interval (seconds)')
      const warning = page.locator('#poll-warning')
      const deadline = page.locator('#poll-deadline')
      await page.getByText(/5-minute default/).waitFor()
      assert.equal(await interval.inputValue(), '900')
      assert.match(await warning.textContent(), /unsuitable for continuous HomeKit availability/)
      assert.equal(await page.evaluate(() => window.stagedConfig), undefined)
      await deadline.getByText('My bridge reading stays fresh through 2026-01-01 12:40:00 UTC.').waitFor()
      for (const seconds of [899, 900, 901, 3600, 300]) {
        await interval.fill(String(seconds))
        assert.equal(Boolean(await warning.textContent()), seconds >= 900)
        await interval.dispatchEvent('change')
        await page.waitForFunction(value => window.stagedConfig?.pollIntervalSeconds === value, seconds)
      }
      // A shorter interval can still exceed freshness because of source lag
      // and read duration. This preview is independent of the saved bridge.
      clock += 240_500
      await interval.fill('660')
      await interval.dispatchEvent('change')
      await page.locator('#test-connection').click()
      await deadline.getByText('My preview stays fresh through 2026-01-01 12:40:00 UTC.').waitFor()
      const timing = page.locator('#poll-timing')
      assert.match(await timing.textContent(), /source lag 241 s, read time 4 s/)
      assert.match(await timing.textContent(), /next wait is 660 s.+retry waits 1320 s/)
      assert.match(await timing.textContent(), /cadence exceeds freshness/)
      await page.locator('#return-live').click()
      assert.equal(await timing.isVisible(), false)
      clock -= 240_500
      await deadline.getByText('My bridge reading stays fresh through 2026-01-01 12:40:00 UTC.').waitFor()
      await page.locator('#setup [data-state=complete]').nth(4).waitFor()
      assert.equal(await page.locator('#setup [data-state=complete]').count(), 5)
    }
    await page.getByText('71%', { exact: true }).waitFor()
    assert.match(await page.locator('#quality').textContent(), /23 of 30/)
    assert.match(await page.locator('#refill').textContent(), /63 min/)
    assert.match(await page.locator('#sentence').textContent(), scaldWording)
    assert.match(await page.locator('#baths').textContent(), /[1-9]/)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.evaluate(() => window.scrollTo(0, 0))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      if (process.env.HARVEST_FIRST_RUN || auditEvidence) {
        // Stop before the local connection form and Shortcut URL.
        const height = await page.locator('#health').evaluate(el => Math.ceil(el.getBoundingClientRect().bottom) + 8)
        await page.screenshot({ path: join(auditEvidence ?? join(repo, 'docs/images'), `first-run-${surface}-${width}.png`),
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
      assert.equal(await page.locator('#poll-deadline').textContent(), 'My bridge reading stays fresh through 2026-01-01 12:40:00 UTC.')
      clock++
      await refreshSetup()
      assert.equal(await page.locator('#poll-deadline').textContent(), 'My bridge reading went stale after 2026-01-01 12:40:00 UTC.')
      assert.equal(await page.locator('#baths').textContent(), 'Unavailable')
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
