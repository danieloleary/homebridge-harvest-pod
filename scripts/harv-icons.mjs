// Export the same square from the original portrait at every shipping size.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const root = new URL('../', import.meta.url)
const ui = 'packages/homebridge/homebridge-ui/public'
const portrait = readFileSync(new URL('docs/images/harv/harv.png', root))
const browser = await chromium.launch({ executablePath: process.env.HARVEST_CHROMIUM })
try {
  const page = await browser.newPage()
  await page.setContent('<img src="data:image/png;base64,' + portrait.toString('base64') + '">')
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
      context.drawImage(document.images[0], 240, 34, 320, 320, 0, 0, size, size)
      return canvas.toDataURL().split(',')[1]
    }, size)
    for (const path of paths) writeFileSync(new URL(path, root), Buffer.from(png, 'base64'))
  }
} finally {
  await browser.close()
}
