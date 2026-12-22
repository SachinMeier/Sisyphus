import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1216, height: 768 } })
  page.on('pageerror', e => console.error(e))
  page.on('console', m => { if (m.type() === 'log') console.log(m.text()) })
  await page.goto(pathToFileURL(resolve('.playtest/show.html')).href)
  await page.waitForFunction(() => typeof window.show === 'function')
  const url = await page.evaluate(() => window.poseSheet())
  const png = Buffer.from(url.split(',')[1], 'base64')
  // Bound the overhead reach in screen space, where the original stretch
  // was visible. Use the top-right pose and measure from the curls.
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = info.width / 3, h = info.height / 3
  const ink = (x, y) => data[(y * info.width + 2 * w + x) * 3 + 1] < 185
  let head = h, fingers = h, heel = 0
  for (let y = 0; y < h; y++) {
    if (ink(w / 2, y)) head = Math.min(head, y)
    for (let x = 0; x < w; x++) {
      if (!ink(x, y)) continue
      fingers = Math.min(fingers, y)
      heel = Math.max(heel, y)
    }
  }
  const reach = (head - fingers) / (heel - head)
  console.log('Extended fingertips above head:', (100 * reach).toFixed(1) + '% of body height')
  assert.ok(reach > 0.09 && reach < 0.19)
  await writeFile('art/in-game-poses.png', png)
  for (const ticks of [0, 17, 36]) {
    await page.evaluate(t => window.show('climb', 0, [['WOEI', t]], 0), ticks)
    await page.screenshot({ path: '.playtest/press-' + ticks + '.png' })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => window.show('climb', 5, [['WOEI', 36], ['EI', 68], ['WOEI', 32], ['EI', 60]], 2))
  await page.screenshot({ path: '.playtest/full-press.png' })
} finally {
  await browser.close()
}
