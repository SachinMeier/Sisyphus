// Render isolated sprites through the same mesh and projection as the climb.
// The fixed viewport crop keeps the scale and the baseline comparable.
import * as T from 'three'
import { paintings } from '../src/art.ts'
import { Figure } from '../src/figure.ts'
import { FULL_LENGTH, Simulation, STEP } from '../src/sim.ts'
import { climbCamera } from '../src/view.ts'
import { centerHeight, gap, stoneRotation, stoneFront } from '../src/stone.ts'

// Measure the centre of each finger between its two surfaces. Highlights or
// a thicker knuckle alone shouldn't make a straight digit pass this check.
function checkCurl(geometry: T.BufferGeometry) {
  const { position, uv } = geometry.attributes
  function depthAt(x: number, y: number) {
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < uv.count; ++i) {
      if (Math.abs(uv.getX(i) * 1024 - x) > 5 || Math.abs((1 - uv.getY(i)) * 1536 - y) > 5) continue
      lo = Math.min(lo, position.getZ(i))
      hi = Math.max(hi, position.getZ(i))
    }
    return (lo + hi) / 2
  }
  for (const [jx, jy, tx, ty] of [[330, 420, 310, 220], [520, 350, 520, 130],
    [700, 410, 700, 230], [860, 580, 870, 460]]) {
    const curl = depthAt(jx, jy) - depthAt(tx, ty)
    if (!(curl > 0.005 && curl < 0.018)) throw new Error('Unexpected finger bend at ' + [jx, jy, curl])
  }
}

function checkHands(man: Figure) {
  checkCurl(man.grips[0].geometry)
  const { position, normal } = man.grips[0].geometry.attributes
  const digits: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0 || normal.getZ(i) < 0.08) continue
    digits.push(i)
  }
  if (digits.length < 2000) throw new Error('Missing hand geometry')
  const vertex = new T.Vector3()
  let clearance = Infinity
  for (const [n, keys] of ['WOEI', 'WOE', 'WOI', 'QOEI', 'PWI'].entries()) {
    const s = new Simulation(FULL_LENGTH)
    s.distance = 1 + n * 1.67
    const held = new Set(Array.from(keys, k => 'Key' + k))
    const anchors: T.Vector3[] = []
    for (let t = 0; t <= 84; t++) {
      if (t === 46) held.clear()
      s.step(STEP, held)
      const inverse = stoneRotation(s.distance - s.rollback, s.rockX).invert()
      man.pose(s, s.t, 0, 0, 0)
      man.root.updateMatrixWorld(true)
      for (const [index, grip] of man.grips.entries()) {
        if (s.hands[index].gripping) {
          const pad = new T.Vector3(0, 0.14, 0).applyMatrix4(grip.matrixWorld)
          pad.add(new T.Vector3(s.x - s.rockX, -centerHeight, gap - s.rollback)).applyQuaternion(inverse)
          anchors[index] ??= pad
          if (pad.distanceTo(anchors[index]) > 1e-6) throw new Error('Fingers slid on a held grip')
        }
        for (const i of digits) {
          vertex.fromBufferAttribute(position, i).applyMatrix4(grip.matrixWorld)
          const z = stoneFront(vertex.x + s.x - s.rockX, vertex.y - centerHeight, inverse) + s.rollback
          clearance = Math.min(clearance, vertex.z - z)
        }
      }
    }
  }
  console.log('Front-facing hand vertices:', digits.length, 'minimum clearance (mm):', clearance * 1000)
  if (!(clearance > 0)) throw new Error('A finger went inside the rock')
}

export async function poseSheet() {
  const art = await paintings()
  const man = new Figure(art.hero, art['bracing-hand'])
  checkHands(man)
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true })
  const scene = new T.Scene()
  scene.add(man.root)
  const { height, distance, target, fov } = climbCamera
  const w = 478, h = 680
  const camera = new T.PerspectiveCamera(fov, w / h, 0.06, 90)
  camera.position.set(0, height, distance)
  camera.lookAt(0, target, 0)
  camera.setViewOffset(1420, 910, (1420 - w) / 2, 198, w, h)
  gl.setSize(3 * w, 3 * h)
  gl.setClearColor(0xfbf7ee, 1)
  gl.autoClear = false
  gl.clear()
  const cases: [string, number][][] = [
    [], [['WOEI', 23]], [['WOEI', 36], ['EI', 68], ['WOEI', 32], ['EI', 60]],
    [['WOE', 64]], [['WOE', 50], ['EI', 20]], [['WOI', 64]],
    [['Q', 36]], [['Q', 36], ['', 22], ['WE', 34]], [['P', 36]],
  ]
  for (const [n, moves] of cases.entries()) {
    const s = new Simulation()
    for (const [keys, ticks] of moves) {
      const held = new Set(Array.from(keys, k => 'Key' + k))
      for (let i = 0; i < ticks; ++i) s.step(STEP, held)
    }
    man.pose(s, 0, 0, 0, 0)
    gl.setViewport((n % 3) * w, (2 - Math.floor(n / 3)) * h, w, h)
    gl.render(scene, camera)
  }
  const url = gl.domElement.toDataURL()
  gl.dispose()
  return url
}
