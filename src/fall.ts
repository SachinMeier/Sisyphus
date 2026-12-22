import { smooth } from './art.ts'
import { coverDistance, restart } from './restart.ts'
import type { Simulation } from './sim.ts'

export const impactTime = (side: number) => side ? 0.78 : 0.48
const rollingAcceleration = (grade: number) => (5 / 7) * 9.81 * Math.sin(grade)

export function fallCues(s: Simulation) {
  const a = rollingAcceleration(s.grade)
  const v = s.rollbackSpeed
  return restart((Math.sqrt(v * v + 2 * a * (coverDistance - s.rollback)) - v) / a)
}

// Metres from the last braced position. The same travel drives the centre
// and rotation of the stone, including the speed it had when the grip failed.
export function fallPose(s: Simulation) {
  const { cover } = fallCues(s)
  const t = Math.min(s.t, cover)
  const side = s.fallSide
  const downhill = s.rollback + s.rollbackSpeed * t + 0.5 * rollingAcceleration(s.grade) * t * t
  const recenter = smooth(0.49, 1, t / cover)
  const across = side * 1.86 * smooth(0, 0.91, t) * (1 - recenter) - s.rockX * recenter
  const impact = impactTime(side)
  const frame = side
    ? t < 0.13 ? -1 : t < 0.36 ? 0 : t < 0.56 ? 1 : t < impact ? 2 : 3
    : t < 0.12 ? -1 : t < 0.26 ? 1 : t < impact ? 2 : 3
  // Keep the trailing foot near its last plant until the knee buckles.
  const slide = side * (0.26 * smooth(0, 0.19, t) + 0.39 * smooth(0.16, 0.84, t))
  const back = 0.12 * smooth(0, 0.4, t) + (side ? 0.16 : 0.41) * smooth(0.25, 0.91, t)
  return { downhill, across, frame, slide, back, impact }
}
