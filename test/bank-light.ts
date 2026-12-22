// Follow one strip of the hill with the camera to cancel forward motion.
// The normal pose test holds travel fixed, so it cannot see a moving light.
import * as T from 'three'
import { paintings } from '../src/art.ts'
import { hill, wheat, positionHill } from '../src/land.ts'
import { PLAYTEST_LENGTH } from '../src/sim.ts'

export async function bankLight() {
  const art = await paintings()
  const land = hill(art.path), field = wheat(art.field)
  field.material.uniforms.rollingStone.value.set(100, 0)
  const gl = new T.WebGLRenderer()
  const width = 720, height = 160
  gl.setSize(width, height)
  const ctx = gl.getContext()
  const scene = new T.Scene()
  scene.add(land, field)
  const camera = new T.OrthographicCamera(-4.5, 4.5, 1, -1, 0.1, 6)
  function sample(travel: number, stalks: boolean) {
    positionHill(land, field, travel, PLAYTEST_LENGTH, 2, 0)
    field.visible = stalks
    land.visible = !stalks
    // Look at the ears from the front and at the cut straw from above.
    camera.far = stalks ? 2.1 : 6
    camera.position.set(0, stalks ? 0.8 : 5, travel - (stalks ? 5 : 6.1))
    camera.rotation.x = stalks ? 0 : -Math.PI / 2
    camera.updateProjectionMatrix()
    gl.render(scene, camera)
    const pixels = new Uint8Array(width * height * 4)
    ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const changes = []
  for (const stalks of [true, false]) {
    const base = sample(3.5, stalks)
    // Cross both the field repeat and a ground mesh wrap at four metres.
    for (const travel of [3.79, 4.02, 4.5, 5.25]) {
      const next = sample(travel, stalks)
      let delta = 0, count = 0
      for (let i = 0; i < base.length; i += 4) {
        const x = (i / 4) % width
        if (Math.abs(x - width / 2) < 140 || !base[i] && !next[i]) continue
        for (let c = 0; c < 3; c++) delta += Math.abs(base[i+c] - next[i+c])
        count++
      }
      if (count < 1000) throw new Error('Empty bank sample')
      changes.push({ layer: stalks ? 'heads' : 'straw', travel, mean: delta / (3 * count) })
    }
  }
  gl.dispose()
  return changes
}
