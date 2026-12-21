// Export the same sprout-free Thermal Battery vessel from the PWA at each size.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { tokenStyles } from '../packages/homebridge/pwa.mjs'

const root = new URL('../', import.meta.url)
const ui = 'packages/homebridge/homebridge-ui/public'
const css = readFileSync(new URL(ui + '/pwa/glance.css', root), 'utf8')
const browser = await chromium.launch({ executablePath: process.env.HARVEST_CHROMIUM })
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await page.setContent(`<style>${tokenStyles}${css}
    .hero { width: 100%; height: 100%; margin: 0; }
    .harv { width: 58%; height: 76%; top: 12%; left: 21%; border-width: 7px; }
    .harv::after { width: 18px; left: 20px; }
    </style><div class="hero"><div class="harv" style="--fill: 68%"><div class="liquid"></div></div></div>`)
  const portrait = await page.screenshot()
  await page.setContent('<img src="data:image/png;base64,' + portrait.toString('base64') + '">')
  await page.locator('img').evaluate(image => image.decode())
  for (const [size, paths] of [
    [100, ['assets/homebridge-harvest-pod.png', ui + '/homebridge-harvest-pod.png']],
    [192, ['docs/images/harv/icon-192.png', ui + '/pwa/icon-192.png']],
    [512, [ui + '/pwa/icon-512.png']],
  ]) {
    const png = await page.evaluate(size => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d')
      context.imageSmoothingQuality = 'high'
      context.drawImage(document.images[0], 0, 0, size, size)
      return canvas.toDataURL().split(',')[1]
    }, size)
    for (const path of paths) writeFileSync(new URL(path, root), Buffer.from(png, 'base64'))
  }
} finally {
  await browser.close()
}
