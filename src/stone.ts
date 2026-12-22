import * as T from 'three'

export const radius = 1.32
export const gap = 1.94
export const centerHeight = radius - 0.018

// The mesh and palm contacts use the same radial relief in stone-local space.
export function stoneRadius(x: number, y: number, z: number) {
  const a = Math.sin(6 * x + 4 * z) * Math.cos(7 * y - 2 * x)
  const b = Math.sin(15 * x - 6 * y) * Math.sin(12 * z + 10 * y)
  return radius * (1 + 0.021 * a + 0.008 * b + 0.004 * Math.sin(28 * x + 15 * z) * Math.cos(34 * y - 13 * z))
}

const acrossHill = new T.Vector3(1, 0, 0)
export function stoneRotation(roll: number, x: number, downhill = 0) {
  const side = -x / radius
  const rotation = new T.Quaternion().setFromEuler(new T.Euler(-roll / radius, side * 0.13, side, 'ZXY'))
  // After the kick, slide sideways and roll only about the hill's fixed axis.
  if (downhill) rotation.premultiply(new T.Quaternion().setFromAxisAngle(acrossHill, downhill / radius))
  return rotation
}

// Intersect a line parallel to the uphill axis with the player-facing surface.
export function stoneFront(x: number, y: number, inverseRoll: T.Quaternion) {
  const r2 = x * x + y * y
  let z = Math.sqrt(Math.max(0, radius * radius - r2))
  const local = new T.Vector3()
  for (let i = 0; i < 3; ++i) {
    local.set(x, y, z).normalize().applyQuaternion(inverseRoll)
    const r = stoneRadius(local.x, local.y, local.z)
    z = Math.sqrt(Math.max(0, r * r - r2))
  }
  return z - gap
}

// Contact points in metres on the hand, from the heel of the palm to the
// thumb and fingertips. Mirror across the wrist for the opposite hand.
const pads = [
  [0, 0], [-0.032, 0.041], [0, 0.051], [0.04, 0.06], [-0.069, 0.073],
  [-0.034, 0.145], [-0.001, 0.16], [0.027, 0.142], [0.054, 0.106],
]
// Fit a plane over the span of a hand. A normal at one point would snap
// the whole wrist around every time a small ridge passes under the palm.
export function palmAngles(x: number, y: number, inverseRoll: T.Quaternion) {
  const front = (dx: number, dy: number) => stoneFront(x + dx, y + dy, inverseRoll)
  const yaw = Math.atan2(front(-0.055, 0.07) - front(0.055, 0.07), 0.11)
  const pitch = Math.atan2((front(0, 0.15) - front(0, 0)) * Math.cos(yaw), 0.15)
  return { yaw, pitch }
}
export function braceHand(
  x: number, y: number, side: number, inverseRoll: T.Quaternion, orientation: T.Quaternion,
) {
  // A rigid hand rests on its most prominent contact. Elbow motion must
  // never pull the thumb away from the palm or bury the tips in a ridge.
  const pad = new T.Vector3()
  let depth = -Infinity
  for (const [dx, dy] of pads) {
    pad.set(side * dx, dy, 0).applyQuaternion(orientation)
    depth = Math.max(depth, stoneFront(x + pad.x, y + pad.y, inverseRoll) - pad.z)
  }
  return depth + 0.012
}
