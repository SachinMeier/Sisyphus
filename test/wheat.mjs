// Compare the two banks at equal distance and wind time, isolating pose and camera motion.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(pathToFileURL(resolve('.playtest/show.html')).href)
  await page.waitForFunction(() => typeof window.show === 'function')
  assert.deepEqual(errors, [])
  async function frame(at, moves, wind, name) {
    const distance = await page.evaluate((args) => window.show('climb', ...args), [at, moves, wind])
    const screenshot = await page.screenshot(name ? { path: '.playtest/' + name + '.png' } : {})
    // Reach into the painted margins below the boulder's widest point.
    const banks = await Promise.all([20, 884].map(async (left, side) =>
      Buffer.concat(await Promise.all([
        sharp(screenshot).extract({ left, top: 40, width: 296, height: 620 }).raw().toBuffer(),
        sharp(screenshot).extract({ left: side ? 852 : 316, top: 380, width: 32, height: 280 }).raw().toBuffer(),
      ])),
    ))
    return { distance, banks }
  }
  const cases = {
    raise: [['Q', 35]],
    drive: [['Q', 36], ['', 22], ['WE', 40]],
    mirror: [['P', 36], ['', 22], ['OI', 40]],
    trailing: [['WOEI', 110]],
    transfer: [['Q', 36], ['', 22], ['WE', 40], ['', 15], ['P', 17]],
  }
  const midClimb = 5
  for (const [name, moves] of Object.entries(cases)) {
    const action = await frame(midClimb, moves, 2, 'wheat-' + name)
    const idle = await frame(action.distance, [], 2)
    action.banks.forEach((image, i) =>
      assert.ok(image.equals(idle.banks[i]), name + ' moved bank ' + i),
    )
  }
  const still = await frame(midClimb, [], 2)
  const later = await frame(midClimb, [], 2.8)
  later.banks.forEach((image, i) => assert.ok(!image.equals(still.banks[i]), 'Wind stopped on bank ' + i))
  console.log('Both banks match pixel for pixel across five poses. Wind still animates both banks.')
  const light = await page.evaluate(() => window.bankLight())
  assert.deepEqual(errors, [])
  for (const { layer, travel, mean } of light) {
    console.log(layer, travel + ' m, mean change per channel:', mean.toFixed(4))
    // Allow subpixel rasterization differences across the mesh wrap.
    assert.ok(mean < 0.15, 'Walking changed the light on the ' + layer + ' at ' + travel + ' m')
  }
} finally {
  await browser.close()
}
