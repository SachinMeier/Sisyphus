import { Euler, Quaternion, Vector3 } from 'three'
import { braceHand, gap, palmAngles } from './stone.ts'

// Wrist height above the stone's equator at the end of a comfortable reach.
export const armRise = 0.42
const spacing = 0.371
const approach = (x: number, target: number, delta: number) =>
  x + Math.max(-delta, Math.min(delta, target - x))

export class Palm {
  readonly side: number
  // Relative to the stone centre, in hill axes. A closed grip also records
  // the same frame in material coordinates, including the local rock relief.
  readonly offset: Vector3
  readonly orientation = new Quaternion()
  private anchor?: { point: Vector3, rotation: Quaternion }
  clearance = 1

  constructor(side: number) {
    this.side = side
    this.offset = new Vector3(side * spacing, 0, 0)
  }

  get gripping() {
    return !!this.anchor
  }

  get extension() {
    return Math.min(1, Math.max(0, this.offset.y / armRise))
  }

  get leverage() {
    // Remaining squared reach falls away as the elbow straightens.
    return this.gripping ? 1 - this.extension ** 2 : 0
  }

  get lateralRatio() {
    // The inward normal points across the path as well as uphill.
    return this.gripping ? -this.offset.x / this.offset.z : 0
  }

  grip(inverse: Quaternion) {
    const { x, y } = this.offset
    const { pitch, yaw } = palmAngles(x, y, inverse)
    this.orientation.setFromEuler(new Euler(pitch, yaw, -this.side * 0.04 * this.extension, 'YXZ'))
    this.offset.z = gap + braceHand(x, y, this.side, inverse, this.orientation)
    this.anchor = {
      point: this.offset.clone().applyQuaternion(inverse),
      rotation: this.orientation.clone().premultiply(inverse),
    }
    this.clearance = 0
  }

  release() {
    this.anchor = undefined
  }

  follow(rotation: Quaternion, shoulderShift: number, dt: number) {
    if (this.anchor) {
      this.offset.copy(this.anchor.point).applyQuaternion(rotation)
      this.orientation.multiplyQuaternions(rotation, this.anchor.rotation)
    } else {
      // The released hand clears the surface and drops independently. A
      // quick re-grip catches the current height, without a free reset.
      this.clearance = Math.min(1, this.clearance + 12 * dt)
      this.offset.x = approach(this.offset.x, this.side * spacing + shoulderShift, 1.6 * dt)
      this.offset.y = approach(this.offset.y, 0, 1.35 * dt)
    }
  }
}
