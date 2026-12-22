import { Audio } from './audio.ts'
import { controls, Simulation, STEP } from './sim.ts'
import { createView } from './view.ts'

declare const SUMMIT_PREVIEW: boolean

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  const pad = document.querySelector<HTMLElement>('#controls')!
  const sim = new Simulation()
  if (SUMMIT_PREVIEW) sim.distance = sim.length - 0.095
  const audio = new Audio()
  const held = new Set<string>()
  const taps = new Set<string>()
  const buttons = new Map<string, HTMLButtonElement>()
  // A keyboard code or a pointer ID owns a press until that source lets go.
  const presses = new Map<string | number, string>()
  let paused = document.hidden
  let last = performance.now()
  let remainder = 0
  let time = 0
  let ready = false

  // Integrate up to each input edge, independent of display refresh. Preserve
  // a down/up pair shorter than one step for the next tick.
  function advance(now: number) {
    if (paused || !ready) return
    remainder += Math.min(0.25, Math.max(0, (now - last) / 1000))
    last = now
    while (remainder >= STEP) {
      const mode = sim.mode
      sim.step(STEP, taps.size ? new Set([...held, ...taps]) : held)
      taps.clear()
      time += STEP
      if (mode !== sim.mode) {
        pad.hidden = sim.mode !== 'climb'
        if (sim.mode === 'climb') time = 0
      }
      remainder -= STEP
    }
  }

  function press(source: string | number, code: string) {
    if (document.hidden || presses.has(source)) return
    presses.set(source, code)
    if (held.has(code)) return
    advance(performance.now())
    if (paused) {
      last = performance.now()
      paused = false
    }
    held.add(code)
    taps.add(code)
    buttons.get(code)!.ariaPressed = 'true'
    audio.resume()
  }
  function release(source: string | number) {
    const code = presses.get(source)
    if (!code) return
    presses.delete(source)
    if ([...presses.values()].includes(code)) return
    advance(performance.now())
    held.delete(code)
    buttons.get(code)!.ariaPressed = 'false'
  }

  for (const code of controls) {
    const button = document.createElement('button')
    button.textContent = code.slice(3)
    button.ariaPressed = 'false'
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      press(event.pointerId, code)
    })
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      button.addEventListener(event, (e) => release(e.pointerId))
    buttons.set(code, button)
    pad.append(button)
  }
  pad.addEventListener('contextmenu', (event) => event.preventDefault())
  // Some mobile browsers grant audio playback only when a touch ends.
  pad.addEventListener('pointerup', (event) => {
    if (!paused && event.pointerType === 'touch') audio.resume()
  })

  window.addEventListener('keydown', (event) => {
    if (!buttons.has(event.code) || event.altKey || event.metaKey || event.ctrlKey || event.isComposing)
      return
    event.preventDefault()
    if (!event.repeat) press(event.code, event.code)
  })
  window.addEventListener('keyup', (event) => release(event.code))

  function suspend() {
    paused = true
    taps.clear()
    presses.clear()
    for (const code of held) buttons.get(code)!.ariaPressed = 'false'
    held.clear()
    remainder = 0
    audio.pause()
  }
  function refocus() {
    if (!document.hidden && document.hasFocus() && sim.mode !== 'climb' && paused) {
      paused = false
      last = performance.now()
      audio.resume()
    }
  }
  window.addEventListener('blur', suspend)
  window.addEventListener('focus', refocus)
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : refocus()))

  const draw = await createView(canvas)
  ready = true
  pad.hidden = false
  last = performance.now()
  draw(sim, time)
  function frame() {
    if (!paused) {
      advance(performance.now())
      draw(sim, time)
      audio.update(sim, time)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
void start().catch((error) => {
  console.error(error)
  const message = document.createElement('p')
  message.id = 'error'
  message.textContent =
    'The scene could not load. Open this file in a browser with WebGL 2 and hardware acceleration enabled.'
  document.body.appendChild(message)
})
