import * as T from 'three'
import { lerp, smooth, texture, type Painting } from './art.ts'
import { summit } from './summit.ts'

const V = T.Vector3
const shinLength = 1.44
const throne = new V(1.055, 0, -3.68)

// Angles describe a rigid shin swinging from the seated knee. The knee
// opens first, then the ankle sweeps in and the leg folds back under him.
export function kickPose(time: number, rockX = 0) {
  const hit = time - summit.rockKick
  const open = smooth(-0.68, -0.20, hit) * (1 - smooth(0.14, 0.74, hit))
  const lift = smooth(-0.54, -0.09, hit) * (1 - smooth(0.11, 0.65, hit))
  const sweep = smooth(-0.135, 0.135, hit)
  const cock = smooth(-0.61, -0.18, hit) * (1 - sweep)
  const follow = sweep * (1 - smooth(0.15, 0.58, hit))
  const knee = new V(0.06 + 0.34 * open, 1.99 + 0.115 * open + 0.065 * cock, 0.19 + 0.13 * open)
  knee.add(throne)
  knee.x += rockX
  const forward = 0.08 + 0.69 * lift
  const side = 0.06 + 0.72 * cock - 0.35 * follow
  const ankle = new V(Math.sin(side) * Math.cos(forward), -Math.cos(side) * Math.cos(forward), Math.sin(forward))
    .multiplyScalar(shinLength).add(knee)
  const pitch = -0.15 * cock + 0.09 * follow
  const turn = 0.55 * (1 - lift) + 0.12 + 0.15 * cock
  return { knee, ankle, rotation: new T.Euler(-0.06, turn, pitch, 'YXZ') }
}

// Use the folds on either side of the illustrated leg as the dark lining
// behind the moving knee. The plinth remains visible under the raised sole.
function lining(map: T.Texture) {
  const g = new T.PlaneGeometry(1, 1, 48, 96)
  const { uv, position } = g.attributes
  const colors = []
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i)
    const y = 665 + 654 * v
    const edge = Math.abs(2 * u - 1)
    const x = lerp(lerp(505, 388, v), lerp(625, 838, v), u) + 11 * Math.sin(8 * v)
    const base = smooth(1262, 1284, y)
    const alpha = smooth(0, 0.10, v) * (1 - smooth(0.80, 1, edge)) * (1 - smooth(1307, 1319, y))
    const shade = lerp(0.11 + 0.40 * edge ** 2, 0.83, base)
    colors.push(shade, shade, shade, alpha)
    const fold = 225 + 191 * u + 236 * (1 - v)
    uv.setXY(i, lerp(fold, 210 + 268 * u, base) / 1122, 1 - lerp(758 + 515 * v, y, base) / 1402)
    position.setXYZ(i, (x - 561) * 3.28 / 1122, (701 - y) * 4.1 / 1402, 0.01)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  return new T.Mesh(g, new T.MeshBasicMaterial({ map, vertexColors: true, transparent: true }))
}

// Rounded knee, tapered wool leg and a slightly flared cuff. The UVs follow
// the long charcoal creases in the original seated figure.
function trouser(map: T.Texture) {
  const profile = [[0.005, 0.24], [0.14, 0.20], [0.23, 0.12], [0.265, 0], [0.26, -0.20],
    [0.232, -0.57], [0.20, -0.94], [0.196, -1.11], [0.207, -1.18], [0.211, -1.21],
    [0.20, -1.225], [0.141, -1.21], [0.142, -1.26], [0.135, -1.39], [0.107, -1.45], [0.005, -1.46]]
  const g = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 48, Math.PI)
  const { position, uv } = g.attributes
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const v = (0.24 - y) / 1.48
    const fold = 1 + 0.036 * Math.sin(39 * x + 3 * y) + 0.025 * Math.sin(26 * z - 2 * y)
    const hem = smooth(0.78, 0.98, v) * (1 - smooth(1, 1.08, v)) * (0.028 * Math.cos(12 * x) + 0.012 * Math.sin(16 * z))
    position.setXYZ(i, x * fold, y + hem, z * fold)
    uv.setXY(i, (566 + 354 * x + 6 * v) / 1122, 1 - (682 + 379 * v) / 1402)
    // Continue the boot shaft inside the hem where the lifted foot exposes it.
    const inner = y < -1.215 || (y < -1.15 && Math.hypot(x, z) < 0.15)
    if (y < -1.24) uv.setXY(i, (638 + x * 310) / 1122, 1 - (1110 - (y + 1.24) * 365) / 1402)
    const light = inner ? 0.07 + 0.56 * smooth(1.22, 1.39, -y) : 0.39 + 0.61 * smooth(-0.04, 0.18, z) - 0.72 * x
    colors.push(light, light, light)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Mesh(g, new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide }))
}

function bootMesh(art: Painting) {
  const g = new T.PlaneGeometry(1, 1, 48, 40)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i) * (0.58 + 0.055 * Math.cos((u - 0.55) * 6))
    const width = lerp(0.41, 0.16, smooth(0.17, 0.42, v))
    const mid = lerp(0.46, 0.66, smooth(0.15, 0.45, v))
    const cap = Math.sqrt(Math.max(0, 1 - ((u - mid) / width) ** 2))
    uv.setY(i, v)
    position.setXYZ(i, (u - 0.67) * 0.78, (v - 0.30) * 0.85, 0.11 * cap)
  }
  return new T.Mesh(g, new T.MeshBasicMaterial({
    map: texture(art), alphaTest: 0.5, side: T.DoubleSide,
  }))
}

export function seatedHades(art: Painting, boot: Painting) {
  const map = texture(art)
  const root = new T.Group()
  const king = new T.Mesh(new T.PlaneGeometry(3.28, 4.1), new T.MeshBasicMaterial({ map, alphaTest: 0.01, transparent: true }))
  king.rotation.x = -0.07
  const coat = lining(map)
  king.add(coat)
  king.renderOrder = -2
  coat.renderOrder = -1
  const shin = trouser(map), foot = bootMesh(boot)
  root.add(king, shin, foot)
  const up = new V(0, 1, 0)
  const vertices = foot.geometry.attributes.position
  const leather = vertices.clone()
  const point = new V(), shaft = new V()
  function pose(time: number, rockX: number) {
    king.position.set(throne.x + rockX, 2, throne.z)
    const { knee, ankle, rotation } = kickPose(time, rockX)
    shin.position.copy(knee)
    shin.quaternion.setFromUnitVectors(up, knee.clone().sub(ankle).normalize())
    foot.position.copy(ankle)
    foot.rotation.copy(rotation)
    // Let just the upper leather flex with the calf. Keep the sole rigid.
    const relative = foot.quaternion.clone().invert().multiply(shin.quaternion)
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(leather, i)
      if (point.y <= 0) continue
      const weight = smooth(0, 0.24, point.y)
      shaft.set(0, point.y, 0).applyQuaternion(relative)
      shaft.y -= point.y
      point.addScaledVector(shaft, weight)
      vertices.setXYZ(i, point.x, point.y, point.z)
    }
    vertices.needsUpdate = true
    const light = smooth(0, 0.43, time)
    king.material.opacity = smooth(0.04, 0.44, time)
    coat.material.opacity = king.material.opacity
    king.material.color.setScalar(0.4 + 0.6 * light)
    shin.material.color.setScalar(light)
    foot.material.color.setScalar(0.60 * light)
    coat.material.color.setScalar(light)
  }
  return { root, pose }
}
