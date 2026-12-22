import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { kickPose } from '../src/kick.ts'
import { STEP, Simulation } from '../src/sim.ts'
import { centerHeight, gap, radius } from '../src/stone.ts'
import { rollAway, summit } from '../src/summit.ts'

test('The knee leads the kick, the toe meets the rock on cue, and the same leg settles back', () => {
  const rest = kickPose(0)
  const length = rest.knee.distanceTo(rest.ankle)
  const windup = kickPose(summit.rockKick - 0.2)
  const contact = kickPose(summit.rockKick)
  const follow = kickPose(summit.rockKick + 0.13)
  assert.ok(kickPose(0.18).knee.x > rest.knee.x)
  assert.ok(windup.ankle.y > contact.ankle.y && windup.ankle.x > contact.ankle.x + 0.4)
  assert.ok(follow.ankle.x < contact.ankle.x - 0.4)
  for (let t = 0; t < summit.clear; t += STEP) {
    const { knee, ankle } = kickPose(t)
    assert.ok(Math.abs(knee.distanceTo(ankle) - length) < 1e-8)
  }
  for (const start of [-0.6, 0, 0.6]) {
    const { ankle, rotation } = kickPose(summit.rockKick, start)
    const toe = new Vector3(-0.468, -0.113, 0.045).applyEuler(rotation).add(ankle)
    const distance = toe.distanceTo(new Vector3(start, centerHeight, -gap))
    assert.ok(Math.abs(distance - radius) < 0.035)
  }
  assert.deepEqual(kickPose(summit.clear), rest)
})

test('The stone passes beside the raised elbow and reaches the foreground before crossing the body', () => {
  for (const start of [-0.6, 0, 0.6]) {
    for (const keys of ['', 'QOE', 'PWE', 'QP']) {
      const s = new Simulation()
      s.mode = 'summit'
      s.x = s.rockX = s.summitRockX = start
      const held = new Set([...keys].map(k => 'Key' + k))
      while (s.t < summit.cover) {
        s.step(STEP, held)
        if (s.t < summit.clear) continue
        const { downhill } = rollAway(s.t)
        const z = downhill - gap
        const dx = s.x - s.rockX
        // Approximate the near elbow and the back of the tunic in the ground plane.
        assert.ok(Math.hypot(dx - 0.60, z + 0.13) > radius)
        assert.ok(Math.hypot(Math.max(0, Math.abs(dx) - 0.20), z - 0.18) > radius)
      }
    }
  }
  const end = rollAway(summit.cover)
  assert.ok(end.roll > end.downhill * 1.15 && end.roll < end.downhill * 1.3)
})
