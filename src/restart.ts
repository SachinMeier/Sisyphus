import { gap, radius } from './stone.ts'
import { smooth } from './art.ts'

// Stop just short of the lens so the front of the textured mesh still
// renders when its silhouette extends beyond all four corners.
export const cameraDistance = 3.76
export const coverDistance = gap + cameraDistance - radius - 0.15

export function restart(cover: number) {
  const black = cover + 0.35
  const recovery = black + 0.2
  return { cover, black, recovery, end: recovery + 2.85 }
}

export function blackout(t: number, cues: ReturnType<typeof restart>) {
  return smooth(cues.cover + 0.08, cues.black, t) * (1 - smooth(cues.recovery, cues.recovery + 0.55, t))
}
