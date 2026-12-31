// Capture the Pages storefront and synthetic demo with a headless browser.
// HARVEST_PAGES_BUILD may point to a locally built Jekyll site. Otherwise use
// the existing Markdown and Liquid layout with a local-only LiquidJS install.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'
import { parse } from 'yaml'
import { chromium } from 'playwright'

const repo = fileURLToPath(new URL('../', import.meta.url))
const docs = join(repo, 'docs')
const site = parse(await readFile(join(docs, '_config.yml'), 'utf8'))
const built = process.env.HARVEST_PAGES_BUILD
const root = built ? resolve(built) : docs
const output = resolve(process.argv[2] ?? join(repo, 'assets/site-sync-18'))
const rendered = new Map()

if (!built) {
  // The fallback exercises the actual layout, styles and demo JS without
  // requiring Ruby. It is a preview of these two routes, not a Jekyll build.
  const { Liquid } = await import('../.local-build/pages-render/node_modules/liquidjs/dist/liquid.node.mjs')
  const liquid = new Liquid()
  const relative = path => site.baseurl + '/' + path.replace(/^\//, '')
  liquid.registerFilter('relative_url', relative)
  liquid.registerFilter('absolute_url', path => site.url + relative(path))
  liquid.registerFilter('jsonify', JSON.stringify)
  const layout = await readFile(join(docs, '_layouts/default.html'), 'utf8')
  for (const name of ['index', 'demo']) {
    const path = `${name}.md`
    const source = await readFile(join(docs, path), 'utf8')
    const [, header, body] = source.match(/^---\n([\s\S]+?)\n---\n([\s\S]*)$/)
    const page = { ...parse(header), path, url: name === 'index' ? '/' : `/${name}.html` }
    const content = marked.parse(body).replace(/href="(?![a-z]+:|\/)([^"#]+)\.md(#[^"]*)?"/g, 'href="$1.html$2"')
    rendered.set(`${name}.html`, await liquid.parseAndRender(layout, { site, page, content }))
  }
}

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4' }
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname
    assert.ok(pathname.startsWith(site.baseurl + '/'))
    const name = decodeURIComponent(pathname.slice(site.baseurl.length + 1)) || 'index.html'
    const path = resolve(root, name)
    assert.ok(path.startsWith(root + sep))
    response.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream')
    response.end(rendered.get(name) ?? await readFile(path))
  } catch {
    response.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = `http://127.0.0.1:${server.address().port}`
const base = origin + site.baseurl + '/'
let browser
try {
  await mkdir(output, { recursive: true })
  browser = await chromium.launch({ executablePath: process.env.HARVEST_CHROMIUM || undefined, headless: true })
  for (const [device, viewport] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } })) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', isMobile: device === 'phone', hasTouch: device === 'phone' })
    const unexpectedRequests = []
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue()
      unexpectedRequests.push(route.request().url())
      return route.abort()
    })
    const page = await context.newPage()
    await page.addInitScript(() => {
      window.layoutShift = 0
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.layoutShift += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      }
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()) })
    async function open(name) {
      assert.equal((await page.goto(base + (name === 'home' ? '' : 'demo.html'))).status(), 200)
      await page.locator('img').evaluateAll(images => Promise.all(images.map(image => {
        image.loading = 'eager'
        return image.decode()
      })))
      await page.evaluate(() => document.fonts.ready)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${device} ${name} overflows`)
      assert.match(await page.locator('main').innerText(), name === 'demo' ? /Synthetic demo/ : /Demo readings are synthetic/)
      const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())['@graph']
      const faq = graph.find(entity => entity['@type'] === (name === 'home' ? 'FAQPage' : 'WebPage'))
      assert.equal(faq['@id'], site.url + site.baseurl + (name === 'home' ? '/' : '/demo.html') + '#webpage')
      if (name === 'demo') return
      for (const question of faq.mainEntity) {
        assert.ok(await page.getByRole('heading', { name: question.name, exact: true }).isVisible())
        assert.ok((await page.locator('main').innerText()).includes(question.acceptedAnswer.text))
      }
    }
    await open('home')
    const home = await page.locator('main').innerText()
    assert.match(home, /218\.9 equivalent gallons \(100%\)/)
    assert.match(home, /HomeKit Accessory Protocol \(HAP\)/)
    assert.match(home, /Matter bridge for five readings/)
    assert.match(home, /three of the last seven Pacific evenings/)
    await page.screenshot({ path: join(output, `home-${device}.png`), fullPage: true })

    await open('demo')
    const text = id => page.locator(`#${id}`).textContent()
    const charge = page.locator('#charge')
    const toggle = page.locator('#temperature-unit')
    assert.equal(await text('pct'), '79')
    assert.equal(await text('showers'), '11')
    assert.equal(await text('baths'), '3')
    assert.equal(await text('left'), '112.9')
    assert.equal(await text('gal'), '172.9 equivalent gallons')
    assert.equal(await text('temperatures'), 'Tank Temp 146 °F')
    assert.deepEqual(await page.locator('.demo-room li').allTextContents(), ['Tank Charge', 'Tank Temp', 'Water Flow', 'Heat Call', 'Heat Pump'])
    assert.deepEqual(await page.locator('.demo-harv div a').allTextContents(), ['Muse', 'Codex', 'Siri'])
    assert.match(await page.locator('.demo-room').innerText(), /Apple Home via Matter/)
    assert.match(await page.locator('.demo-room').innerText(), /Home Assistant via HomeKit/)
    await page.screenshot({ path: join(output, `demo-${device}.png`), fullPage: true })
    await page.locator('.demo-card').screenshot({ path: join(output, `reading-${device}.png`) })
    const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, shift: window.layoutShift }))
    console.log(device, layout)
    assert.equal(layout.shift, 0)
    await toggle.click()
    assert.equal(await text('temperatures'), 'Tank Temp 63.33 °C')
    await page.reload()
    assert.equal(await text('temperatures'), 'Tank Temp 63.33 °C')
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.evaluate(() => window.layoutShift), 0, `${device} shifted with saved Celsius`)
    await toggle.click()
    await charge.press('Home')
    assert.equal(await text('pct'), '0')
    assert.equal(await text('showers'), '0')
    assert.equal(await text('sentence'), 'Below reserve')
    assert.equal(await page.locator('#battery').evaluate(el => el.style.getPropertyValue('--fill')), '0%')
    assert.equal(await page.locator('#jar').getAttribute('data-level'), 'low')
    await charge.press('End')
    assert.equal(await text('pct'), '100')
    assert.equal(await text('gal'), '218.9 equivalent gallons')
    assert.equal(await text('showers'), '15')
    assert.equal(await text('baths'), '5')
    assert.equal(await page.locator('#liquid').evaluate(element => element.style.height), '100%')
    assert.equal(await page.locator('#battery').evaluate(el => el.style.getPropertyValue('--fill')), '100%')
    assert.equal(await page.locator('#jar').getAttribute('data-level'), 'full')
    await page.locator('.demo-details summary').click()
    await page.locator('#scenario').selectOption('cool')
    assert.equal(await text('pct'), '100')
    assert.equal(await text('notice'), 'Cool pipes. Estimates paused.')
    assert.equal(await text('showers'), '—')
    await page.locator('#scenario').selectOption('mixed')
    assert.equal(await text('pct'), '96')
    assert.equal(await text('gal'), '210.1 equivalent gallons')
    assert.equal(await text('temperatures'), 'Tank Temp 148 °F')
    assert.match(await text('probes'), /T1 106 °F · T10 84 °F/)
    assert.equal(await text('notice'), 'Cool pipes. Estimates paused.')
    for (const id of ['left', 'showers', 'baths']) assert.equal(await text(id), '—')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${device} demo overflows`)
    await page.screenshot({ path: join(output, `paused-${device}.png`), fullPage: true })
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpectedRequests, [])
    await context.close()
    console.log(`${device} ${viewport.width}×${viewport.height}: Pages landing, demo, FAQ, 0/79/100%, cool and mixed snapshots, F/C persistence, layout and request checks passed`)
  }
} finally {
  await browser?.close()
  server.close()
}
