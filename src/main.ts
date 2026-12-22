import { Audio } from './audio.ts'
import { controls, Simulation, STEP } from './sim.ts'
import { createView } from './view.ts'

declare const SUMMIT_PREVIEW: boolean

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  const sim = new Simulation()
  if (SUMMIT_PREVIEW) sim.distance = sim.length - 0.095
  const audio = new Audio()
  const held = new Set<string>()
  const taps = new Set<string>()
  const relevant = new Set<string>(controls)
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
      if (mode !== 'climb' && sim.mode === 'climb') time = 0
      remainder -= STEP
    }
  }

  window.addEventListener('keydown', (event) => {
    if (
      !relevant.has(event.code) ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.isComposing ||
      document.hidden
    )
      return
    event.preventDefault()
    if (event.repeat || held.has(event.code)) return
    advance(performance.now())
    if (paused) {
      last = performance.now()
      paused = false
    }
    held.add(event.code)
    taps.add(event.code)
    audio.resume()
  })
  window.addEventListener('keyup', (event) => {
    if (!held.has(event.code)) return
    advance(performance.now())
    held.delete(event.code)
  })

  function suspend() {
    paused = true
    taps.clear()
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
    'The scene could not load. Open this file in a desktop browser with WebGL 2 and hardware acceleration enabled.'
  document.body.appendChild(message)
})
