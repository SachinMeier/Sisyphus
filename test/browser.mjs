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
  assert.equal(await p.locator('#controls button:visible').count(), 0)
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
  if (engine !== 'firefox') {
    const url = p.url()
    await p.close()
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    phone.on('pageerror', (e) => errors.push(String(e)))
    await phone.goto(url)
    await phone.waitForSelector('#controls button')
    const buttons = phone.locator('#controls button')
    assert.deepEqual(await buttons.allTextContents(), ['Q', 'P', 'W', 'O', 'E', 'I'])
    for (const [width, height] of [[390, 844], [844, 390], [568, 320], [1024, 768]]) {
      await phone.setViewportSize({ width, height })
      const portrait = width < height
      const canvas = await phone.locator('canvas').evaluate(c => [c.clientWidth, c.clientHeight])
      assert.deepEqual(canvas, [Math.max(width, height), Math.min(width, height)])
      const rects = await buttons.evaluateAll((nodes, rotated) => nodes.map(node => {
        const r = node.getBoundingClientRect()
        // Measure the button edges in the landscape game's coordinate system.
        return rotated
          ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left }
          : r.toJSON()
      }), portrait)
      for (const [i, rect] of rects.entries()) {
        const edge = i % 2 ? canvas[0] - rect.left : rect.right
        assert.ok(edge < canvas[0] * 0.2, 'Keep the controls along the sides')
        assert.ok(rect.bottom - rect.top >= canvas[1] * 0.25, 'Large touch targets')
        const center = (rect.top + rect.bottom) / 2
        const row = Math.floor(i / 2)
        assert.ok(Math.abs(center / canvas[1] - (row + 0.5) / 3) < 0.02, 'Even vertical spacing')
      }
    }
    if (engine === 'chromium') {
      await phone.setViewportSize({ width: 390, height: 844 })
      const session = await phone.context().newCDPSession(phone)
      const points = await buttons.evaluateAll(nodes => nodes.map((node, id) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return { id, x: x + width / 2, y: y + height / 2 }
      }))
      const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
      const pressed = () => phone.locator('button[aria-pressed="true"]').allTextContents()
      const [, , w, , e, i] = points
      await touch('touchStart', w, e, i)
      assert.deepEqual(await pressed(), ['W', 'E', 'I'])
      await touch('touchEnd', w)
      assert.deepEqual(await pressed(), ['E', 'I'])
      await phone.keyboard.down('e')
      await touch('touchCancel')
      assert.deepEqual(await pressed(), ['E'])
      await phone.keyboard.up('e')
      assert.deepEqual(await pressed(), [])
    }
    console.log(engine + ' verified the mobile controls in portrait and landscape.')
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
