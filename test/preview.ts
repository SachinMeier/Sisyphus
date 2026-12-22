// Local-only renderer harness for checking poses and cinematic transitions.
// Run node build.mjs --preview, then open .playtest/show.html.
import { poseSheet } from './poses.ts'
import { bankLight } from './bank-light.ts'
import { createView } from '../src/view.ts'
import { Simulation, STEP } from '../src/sim.ts'
async function init() {
  const draw = await createView(document.querySelector('canvas')!)
  function show(mode: Simulation['mode'], t: number, move: [string, number][] = [], windTime = t) {
    const s = new Simulation()
    if (mode !== 'climb') {
      s.mode = mode
      s.distance = s.length
    } else {
      s.distance = t
    }
    if (mode === 'summit') {
      const idle = new Set<string>()
      for (let i = 0; i < Math.round(t / STEP); i++) s.step(STEP, idle)
    } else s.t = t
    for (const [letters, steps] of move || []) {
      const keys = new Set(Array.from(letters, (x) => 'Key' + x))
      for (let i = 0; i < steps; i++) s.step(STEP, keys)
    }
    draw(s, windTime)
    return s.distance
  }
  Object.assign(window, { show, poseSheet, bankLight })
  show('climb', 0)
}
void init()
