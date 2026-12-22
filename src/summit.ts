import { clamp, smooth } from './art.ts'
import { coverDistance, restart } from './restart.ts'

// The kick clears the sightline to Hades. Play the downhill roll in slow
// motion so the throne stays visible as the stone comes back from the left.
const rockKick = 0.8
export const summit = { rockKick, clear: 1.85, ...restart(4.8) }
export const shove = -4.8
export function rollAway(time: number) {
  const t = Math.max(0, Math.min(time, summit.cover) - rockKick)
  const airborne = 0.29
  const u = t / (summit.cover - rockKick)
  // Ease in and out with a flatter middle so the wider arc never snaps back.
  const r = clamp((time - summit.clear) / (summit.cover - summit.clear))
  const recenter = smooth(0, 1, r) + 1.5 * r ** 2 * (1 - r) ** 2 * (1 - 2 * r)
  // Pass his raised elbows while still out to the left. Ease the approach
  // to the lens once the stone is between the camera and Sisyphus.
  const pass = smooth(0.10, 0.51, u)
  const downhill = coverDistance * (0.70 * pass + 0.30 * u * u)
  const reach = 2.50
  return {
    side: reach * Math.tanh(shove * t / reach) * (1 - recenter),
    recenter,
    lift: 4.905 * t * Math.max(0, airborne - t),
    downhill,
    roll: downhill + 0.9 * smooth(0, 1, u),
    release: Math.min(1, t / 0.17),
  }
}
