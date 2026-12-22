import type { recoveryPose } from './recovery.ts'
import * as T from 'three'
import { clamp, smooth, lerp, texture, type Painting } from './art.ts'
import { braceHand, centerHeight, gap, palmAngles, stoneRotation } from './stone.ts'
import { bracingHands } from './hand.ts'
import { rollAway, summit } from './summit.ts'
import type { Simulation } from './sim.ts'
const V = T.Vector3
const v = (x = 0, y = 0, z = 0) => new V(x, y, z)
const mix = (a: T.Vector3, b: T.Vector3, k: number) => a.clone().lerp(b, k)
const sides = [-1, 1]
const hip = v(0, 0.92, 0),
  neck = v(0, 1.61, -0.26)
const bind = [hip, neck]
for (const d of sides) {
  bind.push(
    v(d * 0.132, 0.93, -0.015),
    v(d * 0.128, 0.62, -0.131),
    v(d * 0.132, 0.115, 0.055),
    v(d * 0.191, 1.463, -0.263),
    v(d * 0.39, 1.4, -0.247),
    v(d * 0.37, 1.596, -0.53),
  )
}

// Generate a closed relief surface around the articulated skeleton. The
// distance to each contour controls the depth of the muscle cross section.
function bodySurface(art: Painting) {
  const w = art.width,
    h = art.height,
    step = 5,
    cols = Math.floor(w / step),
    rows = Math.floor(h / step)
  const alpha = art.getContext('2d')!.getImageData(0, 0, w, h).data
  const dist = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i
      // End the figure drawing at the wrists. The hands have their own geometry.
      if (j * step < 214 && Math.abs(i * step - 509) > 165) continue
      if (i * j && i < cols - 1 && j < rows - 1 && alpha[4 * (i * step + j * step * w) + 3] > 120)
        dist[n] =
          1 +
          Math.min(dist[n - 1], dist[n - cols], 0.414 + dist[n - cols - 1], 0.414 + dist[n - cols + 1])
    }
  for (let n = dist.length - 1; n >= 0; n--)
    if (dist[n])
      dist[n] = Math.min(
        dist[n],
        1 + dist[n + 1],
        1 + dist[n + cols],
        1.414 + dist[n + cols + 1],
        1.414 + dist[n + cols - 1],
      )
  const pos: number[] = [],
    uv: number[] = [],
    wt: number[] = [],
    ids: number[] = [],
    index: number[] = [],
    colors: number[] = []
  const inside = (i: number) =>
    dist[i] > 0 || dist[i - 1] > 0 || dist[i + 1] > 0 || dist[i + cols] > 0 || dist[i - cols] > 0
  const front = new Int32Array(dist.length).fill(-1),
    back = front.slice()
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i
      if (!inside(n)) continue
      const u = i * step,
        y = j * step,
        x = Math.abs(u - 509),
        side = u < 509 ? 0 : 1,
        b = side ? 8 : 2
      // Separate the hand and forearm from the deltoid along the inner elbow.
      const arm = Math.max(
        smooth(156, 237, x) * (1 - smooth(406, 478, y)),
        smooth(130, 188, x) * smooth(250, 215, y),
      )
      const leg = smooth(758, 902, y) * Math.max(smooth(0, 45, x), smooth(842, 903, y))
      const shin = smooth(911, 1060, y),
        foot = smooth(1302, 1413, y)
      // The shoulder cap and the forearm overlap in height in the drawing.
      // Only the outer column of pixels follows the wrist toward the stone.
      const forearm = smooth(245, 340, x + 0.75 * (342 - y)) * smooth(235, 263, x)
      // Blend the last part of the forearm into the hand's wrist rotation.
      const palm = smooth(251, 211, y) * smooth(130, 188, x)
      const weights = [
        1 - arm - leg,
        leg * (1 - shin),
        leg * shin * (1 - foot),
        leg * foot,
        arm * (1 - forearm) * (1 - palm),
        arm * forearm * (1 - palm),
        arm * palm,
      ]
      const which = [0, b, b + 1, b + 2, b + 3, b + 4, b + 5]
      const bones = weights
        .map((weight, k) => ({ weight, id: which[k] }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 4)
      let yy = (1489 - y) * 0.001247
      const torsoDepth = lerp(-0.265, 0, smooth(270, 758, y))
      const legDepth = lerp(-0.13, 0.054, smooth(995, 1390, y)) * smooth(755, 1015, y)
      const armDepth = lerp(-0.248, -0.53, smooth(358, 211, y) * Math.max(forearm, palm))
      const z = lerp(lerp(torsoDepth, legDepth, leg), armDepth, arm)
      const r = lerp(0.157, 0.089, Math.max(leg, arm)),
        thick = (1 - 0.78 * palm) * r * Math.sqrt(1 - Math.pow(1 - clamp((dist[n] * step * 0.00099) / r), 2))
      for (const d of [1, -1]) {
        if (d === -1 && !dist[n]) {
          back[n] = front[n]
          continue
        }
        ;(d === 1 ? front : back)[n] = pos.length / 3
        const shade = (d === 1 ? 1 : 0.58) * (0.76 + 0.24 * smooth(0, 4, dist[n]))
        colors.push(shade, shade, shade)
        pos.push((u - 509) * 0.001253, yy, z + d * thick)
        uv.push(u / w, 1 - y / h)
        for (const bone of bones) {
          wt.push(bone.weight)
          ids.push(bone.id)
        }
      }
    }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const n = j * cols + i
      for (const idx of [front, back]) {
        const a = idx[n],
          b = idx[n + 1],
          c = idx[n + cols],
          d = idx[n + cols + 1]

        if (Math.min(a, b, c) >= 0) index.push(a, c, b)
        if (Math.min(b, c, d) >= 0) index.push(c, d, b)
      }
    }
  const g = new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(wt, 4))
  return g
}

export class Figure {
  root = new T.Group()
  joints = bind.map(() => new T.Bone())
  heels = [v(), v()]
  readonly grips: ReturnType<typeof bracingHands>
  constructor(art: Painting, handArt: Painting) {
    const skin = texture(art)
    this.grips = bracingHands(handArt, skin)
    const mesh = new T.SkinnedMesh(
      bodySurface(art),
      new T.MeshBasicMaterial({
        map: skin,
        alphaTest: 0.49,
        side: T.DoubleSide,
        vertexColors: true,
      }),
    )
    mesh.frustumCulled = false
    for (const joint of this.joints) mesh.add(joint)
    mesh.bind(new T.Skeleton(this.joints))
    this.root.add(mesh, ...this.grips)
  }
  // Each segment maps from its bind axis to a target axis. Axial scale
  // changes are separate from thickness so knees don't inflate with reach.
  segment(i: number, a: T.Vector3, b: T.Vector3, width = 1, upperArm = false) {
    const joint = this.joints[i],
      ba = bind[i],
      axis = bind[i + 1].clone().sub(ba)
    const dest = b.clone().sub(a)
    const len = dest.length() / axis.length()
    axis.normalize()
    dest.normalize()
    const matrix = joint.matrix
    if (upperArm) {
      // Let the humerus rotate outwards as it rises, keeping the triceps
      // facing the viewer through the overhead part of the stroke.
      const frame = (along: T.Vector3, normal: T.Vector3) => {
        const across = v().crossVectors(along, normal).normalize()
        return new T.Matrix4().makeBasis(across, along, v().crossVectors(across, along))
      }
      matrix.copy(frame(dest, v(0, 0.38, 1)))
        .scale(v(width, len, width))
        .multiply(frame(axis, v(0, 0, 1)).transpose())
    } else {
      const from = new T.Matrix4().makeRotationFromQuaternion(
        new T.Quaternion().setFromUnitVectors(v(0, 1, 0), axis),
      )
      matrix.makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(axis, dest))
        .multiply(from)
        .scale(v(width, len, width))
        .multiply(from.transpose())
    }
    matrix.setPosition(a.clone().sub(ba.clone().applyMatrix4(matrix)))
    joint.matrixAutoUpdate = false
    joint.matrixWorldNeedsUpdate = true
  }
  end(i: number, a: T.Vector3, rotation: T.Quaternion, scale = 1) {
    const j = this.joints[i]
    j.quaternion.copy(rotation)
    j.scale.setScalar(scale)
    j.position.copy(a).sub(bind[i].clone().multiplyScalar(scale).applyQuaternion(j.quaternion))
  }
  pose(s: Simulation, time: number, rest: number, crumple: number, loose: number, recovery?: ReturnType<typeof recoveryPose>) {
    const action = 1 - rest,
      breath = Math.sin(time * 2.45) * 0.009
    const lean = action * s.lean
    const compression = action * s.rollback
    const lifts = s.legs.map((l) => l.lift * action)
    const arms = s.hands.map(hand => hand.extension * action)
    const ext = s.legs.map((l) => l.extend * action)
    const support = (lifts[0] - lifts[1]) * 0.071
    const press = (arms[0] + arms[1]) * 0.5
    const drop =
      (lifts[0] + lifts[1]) * 0.047 +
      action *
        ((0.044 * Math.max(0, s.legs[0].offset, s.legs[1].offset)) / 0.318 +
          0.085 * s.slip +
          0.05 * s.wobble)
    const pelvis = v(
      support + lean * 0.046,
      0.88 + 0.108 * Math.max(...ext) - drop - 0.29 * crumple,
      0.009 + 0.04 * press + 0.077 * crumple + 0.18 * compression,
    )
    const top = pelvis
      .clone()
      .add(
        v(
          lean * 0.14,
          0.688 + breath - 0.042 * press - 0.115 * crumple,
          -0.268 + 0.04 * press - 0.23 * crumple + 0.59 * compression,
        ),
      )
    this.segment(0, pelvis, top)
    const afterKick = s.mode === 'summit' ? s.t - summit.rockKick : 0
    const shock = smooth(0.19, 0.81, afterKick)
    const torso = this.joints[0].matrix
    const turn = shock ? new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(torso)) : null
    const departing = s.mode === 'summit' && s.t >= summit.rockKick && s.t < summit.clear
    const stone = departing ? rollAway(s.t) : null
    const gripX = action * (s.rockX - s.x) * (1 - loose)
    const inverseRoll = stoneRotation(
      s.distance - compression, s.mode === 'summit' ? s.summitRockX : s.rockX, stone?.roll,
    ).invert()
    for (const i of [0, 1]) {
      const d = sides[i],
        b = i ? 8 : 2,
        leg = s.legs[i],
        lift = lifts[i],
        raise = smooth(0, 1, lift)
      const drive = ext[i],
        toe = smooth(0.47, 1, drive)
      const off = leg.offset * action
      const groin = pelvis.clone().add(v(d * 0.132, 0.01 + 0.041 * raise, -0.015))
      const ankle = v(
        d * (0.177 - 0.042 * raise + 0.062 * crumple),
        0.115 + 0.254 * raise + 0.072 * toe,
        0.039 - off * (1 - raise) - 0.19 * raise - 0.062 * toe,
      )
      const axis = ankle.clone().sub(groin),
        span = axis.length()
      const pole = v(d * (0.158 + raise * 0.071), 0.05, -1)
      axis.normalize()
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      // Two-link knee, anchored heel, thigh and shin lengths in meters.
      const h = Math.sqrt(Math.max(0.0005, 0.453 ** 2 - span ** 2 / 4))
      const knee = mix(groin, ankle, 0.48).addScaledVector(pole, h)
      recovery?.legs(d, knee, ankle)
      this.segment(b, groin, knee)
      this.segment(b + 1, knee, ankle)
      this.end(b + 2, ankle, new T.Quaternion().setFromEuler(
        new T.Euler(-0.025 * raise - 0.39 * toe, d * 0.04, -d * (toe * 0.14)),
      ))
      this.heels[i].copy(ankle)
      const reach = arms[i]
      const shoulder = top
        .clone()
        .add(v(d * 0.204, -0.083 - 0.045 * lean * d + 0.031 * reach, 0.01 - 0.04 * reach))
      const middle = Math.sin(reach * Math.PI)
      const contact = s.hands[i]
      const locked = contact.gripping && !stone && !loose
      const drag = stone ? Math.max(-0.18, stone.side * 0.65) * (1 - loose) : 0
      const palm = v(
        gripX + contact.offset.x + drag,
        centerHeight + contact.offset.y + (stone?.lift ?? 0) * (1 - loose),
      )
      const hand = contact.orientation.clone()
      if (locked) {
        // Transform the entire grip with the stone. Neither breathing nor
        // shifts in weight may slide a fingertip over the texture.
        palm.z = contact.offset.z - gap + compression
      } else {
        const dx = palm.x - gripX
        const dy = palm.y - centerHeight - (stone?.lift ?? 0)
        const { pitch, yaw } = palmAngles(dx, dy, inverseRoll)
        // Relax the wrists outward as the palms come away, even when
        // releasing a low grip on a stationary stone.
        hand.setFromEuler(new T.Euler(
          lerp(pitch + 0.21 * contact.clearance, 0.45, loose), lerp(yaw, d * 0.13, loose),
          -d * lerp(0.04 * reach + 0.26 * contact.clearance, 0.48, loose), 'YXZ',
        ))
        palm.z = braceHand(dx, dy, d, inverseRoll, hand) + compression + (stone?.downhill ?? 0)
          + contact.clearance * (0.045 + 0.045 * middle)
      }
      palm.lerp(
        shoulder.clone().add(v(
          d * (0.235 + 0.097 * crumple - 0.092 * reach) + 0.09 * lean,
          -0.06 - 0.039 * crumple + 0.36 * reach,
          -0.33 - 0.14 * reach,
        )),
        loose,
      )
      if (stone && stone.side > -2.3) {
        const surface = braceHand(palm.x + s.x - s.rockX, palm.y - centerHeight - stone.lift, d, inverseRoll, hand)
        palm.z = Math.max(palm.z, surface + stone.downhill + 0.025 * loose)
      }
      // Bend out and down around the shoulder-to-wrist axis. As the
      // anchored hand rolls away, the elbow opens to take up the span.
      const along = palm.clone().sub(shoulder)
      const length = Math.max(0.001, along.length())
      along.divideScalar(length)
      const bend = v(d * (0.55 + 0.4 * middle), -1 + 0.62 * reach, 0.55)
      bend.addScaledVector(along, -bend.dot(along)).normalize()
      const upper = 0.3, lower = 0.34
      const projection = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length)
      const elbow = shoulder.clone().addScaledVector(along, projection)
        .addScaledVector(bend, Math.sqrt(Math.max(0.0004, upper ** 2 - projection ** 2)))
      elbow.lerp(shoulder.clone().add(v(d * 0.19, -0.24 + 0.32 * reach, 0.03 - 0.26 * reach)), loose)
      if (turn) {
        // Sweep around the ears, then settle against the curls. Use the
        // head's bind frame so both hands stay put as the torso sways.
        const arc = Math.sin(Math.PI * shock)
        palm.lerp(v(d * 0.149, 1.696, -0.167).applyMatrix4(torso), shock)
        palm.x += d * 0.036 * arc
        palm.y += (0.218 - 0.105 * reach) * arc
        palm.z += 0.126 * arc
        elbow.lerp(v(d * 0.453, 1.694, -0.25).applyMatrix4(torso), shock)
        elbow.x += d * 0.073 * arc
        const restHand = new T.Quaternion().setFromEuler(new T.Euler(0.10, d * 0.41, d * 0.97, 'YXZ'))
        hand.slerp(restHand.premultiply(turn), shock)
      }
      recovery?.arms(d, elbow, palm, hand)
      this.segment(b + 3, shoulder, elbow, 0.9, true)
      this.segment(b + 4, elbow, palm, 0.92)
      this.end(b + 5, palm, hand, 0.82)
      this.grips[i].position.copy(palm)
      this.grips[i].quaternion.copy(hand)
    }
  }
}
