import { chromium, webkit, firefox } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const engine = process.argv[2] || 'chromium'
const browser = await { chromium, webkit, firefox }[engine].launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: engine === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
})
try {
  await mkdir('.playtest', { recursive: true })
  // WebKit blocks the file navigation itself when this option is set.
  // Also reject external requests independently of the engine's offline support.
  const p = await browser.newPage({
    viewport: { width: 1216, height: 768 },
    offline: engine === 'chromium',
  })
  const errors = [],
    net = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('request', (req) => {
    if (/^https?:/.test(req.url())) net.push(req.url())
  })
  await p.goto(pathToFileURL(resolve('index.html')).href)
  await p.waitForFunction(() => document.querySelector('canvas').width === 1216, null, {
    timeout: 15000,
  })
  for (const [letters, duration, name] of [
    ['', 250, 'open'],
    ['q', 350, 'raise'],
    ['', 180, null],
    ['we', 330, 'extend'],
    ['', 300, null],
    ['qp', 1700, 'falling'],
    ['', 4500, 'recovered'],
  ]) {
    for (const k of letters) await p.keyboard.down(k)
    await p.waitForTimeout(duration)
    if (name) {
      const image = await p.screenshot({ path: '.playtest/' + engine + '-' + name + '.png' })
      assert.ok(image.length > 100000, 'Unexpectedly empty frame: ' + name)
    }
    for (const k of letters) await p.keyboard.up(k)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(net, [])
  console.log(
    engine +
      ' opened the standalone build and rendered five frames with no network requests or runtime errors.',
  )
} finally {
  await browser.close()
}
