import * as T from 'three'
import { smooth } from './art.ts'

const V = T.Vector3
const axis = new V(1, 0, 0)

// Start prone behind the stone. Plant the palms, bring each knee under
// the hips and step forward as the hands return to the rock.
export function recoveryPose(t: number) {
  const plant = smooth(0.43, 0.83, t)
  const kneel = smooth(0.74, 1.37, t)
  const stand = smooth(1.45, 2.23, t)
  const release = smooth(1.17, 1.97, t)
  const pitch = 1.21 - 0.17 * kneel - 1.04 * stand
  const height = 0.17 + 0.29 * kneel + 0.42 * stand
  const travel = -0.52 * (1 - smooth(1.24, 2.28, t))
  const loose = 1 - smooth(1.91, 2.68, t)
  // Transform ground contacts back into the skeleton's frame about the pelvis.
  const local = (x: number, y: number, z: number) =>
    new V(x, y - height, z).applyAxisAngle(axis, pitch).add(new V(0, 0.88, 0))
  function legs(d: number, knee: T.Vector3, ankle: T.Vector3) {
    const step = d < 0 ? smooth(1.15, 1.64, t) : smooth(1.55, 2.04, t)
    const tuck = Math.sin(Math.PI * step)
    const thigh = local(d * 0.187, 0.105, 0.414 - 0.59 * kneel)
    const heel = local(d * 0.242, 0.104 + 0.15 * tuck, 0.852 - 0.55 * kneel - 0.28 * step)
    thigh.y += 0.27 * tuck
    thigh.z -= 0.19 * tuck
    knee.lerp(thigh, 1 - stand)
    ankle.lerp(heel, 1 - stand)
  }
  function arms(d: number, elbow: T.Vector3, palm: T.Vector3, hand: T.Quaternion) {
    palm.lerp(local(d * (0.44 - 0.1 * plant), 0.049, -0.91 + 0.42 * plant), 1 - release)
    elbow.lerp(local(d * (0.51 - 0.16 * kneel), 0.096 + 0.21 * kneel, -0.53 + 0.15 * plant), 1 - release)
    const flat = new T.Quaternion().setFromEuler(new T.Euler(pitch - Math.PI / 2, 0, -d * 0.2))
    hand.slerp(flat, 1 - release)
  }
  return { height, pitch, travel, loose, legs, arms }
}
