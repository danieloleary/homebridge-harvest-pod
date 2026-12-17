import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { instruments } from '../packages/core/presentation.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { fake, fixtureTime, loggerFixture, repo, scratch } from './support.mjs'
import { pumpWording, safetyWording, scaldWording } from './fixtures/safety-bounds.mjs'

const require = createRequire(import.meta.url)
const { chromium, webkit } = require(process.env.HARVEST_PLAYWRIGHT ?? 'playwright')
const publicRoot = join(repo, 'packages', 'homebridge', 'homebridge-ui', 'public')
const css = readFileSync(join(publicRoot, 'dashboard.css'))
const js = readFileSync(join(publicRoot, 'dashboard.js'))
const html = readFileSync(join(publicRoot, 'index.html'), 'utf8')
const logo = readFileSync(join(publicRoot, 'homebridge-harvest-pod.png'))

async function closeServer(server) {
  await new Promise((resolve) => server.close(resolve))
}

async function localPage(t, browser, viewport) {
  const page = await browser.newPage({ viewport, colorScheme: 'light' })
  page.setDefaultTimeout(5_000)
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text())
  })
  return { page, errors }
}

test('the companion app and custom settings render at desktop and mobile widths', { timeout: 30_000 }, async (t) => {
  let clock = fixtureTime + 10_000
  const { path } = loggerFixture(t)
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  const key = randomBytes(24).toString('hex')
  const app = localHttpServer(state, { listenerPort: 0, agentToken: key, plannedGallons: 30 })
  await once(app, 'listening')
  t.after(() => closeServer(app))
  // Use the built-in WebKit harness by default. An installed Chromium can
  // run the same assertions on hosts that cannot fetch browser binaries.
  const executablePath = process.env.HARVEST_CHROMIUM
  const browser = executablePath ? await chromium.launch({ executablePath }) : await webkit.launch()
  t.after(() => browser.close())
  const base = `http://127.0.0.1:${app.address().port}`
  const desktop = await localPage(t, browser, { width: 1024, height: 900 })
  await desktop.page.goto(base)
  assert.equal(await desktop.page.title(), 'Harvest Pod')
  await desktop.page.locator('#unlock').getByLabel('Owner access key').fill(key)
  await desktop.page.getByRole('button', { name: 'Connect', exact: true }).click()
  await desktop.page.getByText('32%', { exact: true }).waitFor()
  await desktop.page.getByText(/short of the hot water you planned to use/).waitFor()
  const desktopSentence = desktop.page.locator('#sentence')
  const safety = await desktopSentence.textContent()
  assert.match(safety, safetyWording)
  assert.match(safety, scaldWording)
  assert.match(safety, /My mixed-water reading is above the scald ceiling/)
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
  await mobile.page.locator('#unlock').getByLabel('Owner access key').fill(key)
  await mobile.page.getByRole('button', { name: 'Connect', exact: true }).click()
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
  await settings.page.getByLabel('Pod address').fill(host)
  await settings.page.getByText('Local app, agents, and Siri', { exact: true }).click()
  await settings.page.getByText(/LAN access uses unencrypted HTTP/).waitFor()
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
  await settings.page.getByLabel('Hot water reserve override (equivalent gal)').fill('0')
  await settings.page.getByRole('button', { name: 'Test Connection' }).click()
  await settings.page.getByText('32%', { exact: true }).waitFor()
  // Loading an old config must preserve child settings without forwarding the retired field.
  assert.deepEqual(await settings.page.evaluate(() => ({
    forwarded: Boolean(window.forwardedLegacyField),
    retained: 'labelPassword' in window.stagedConfig,
    interval: window.stagedConfig.pollIntervalSeconds,
    bridge: window.stagedConfig._bridge,
  })), { forwarded: false, retained: false, interval: 60, bridge: { name: 'Scratch Child' } })
  assert.equal(preview.answers.showers_available.gal_per_shower, 12)
  assert.equal(preview.answers.showers_available.gal_per_shared_bath, 24)
  assert.equal(preview.answers.showers_available.baths_available, 2)
  assert.equal(preview.answers.showers_available.reserve_gal, 0)
  assert.equal(preview.answers.showers_available.showers_available, 4)
  await settings.page.getByText(/scan its QR code/).waitFor()
  await settings.page.getByLabel('Connection type').selectOption('logger-db')
  await settings.page.getByLabel('Logger database path').fill(path)
  await settings.page.getByRole('button', { name: 'Test Connection' }).click()
  try {
    await settings.page.getByText(/Stale · Logger/).waitFor()
  } catch (error) {
    t.diagnostic(await settings.page.locator('#age').textContent())
    t.diagnostic(await settings.page.locator('#connection-result').textContent())
    throw error
  }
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
