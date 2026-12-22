import test from 'node:test'
import assert from 'node:assert/strict'
import { summit, rollAway } from '../src/summit.ts'
import { recoveryPose } from '../src/recovery.ts'
import { blackout, coverDistance } from '../src/restart.ts'
import { fallCues, fallPose } from '../src/fall.ts'
import { gap, radius, stoneRotation } from '../src/stone.ts'
import { FULL_LENGTH, PLAYTEST_LENGTH, Simulation, STEP } from '../src/sim.ts'

const keys = (letters: string) => new Set(Array.from(letters, (letter) => 'Key' + letter))
function run(s: Simulation, letters: string, duration: number) {
  const held = keys(letters)
  for (let j = 0; j < Math.round(duration / STEP); j++) s.step(STEP, held)
}
const close = (a: number, b: number, tolerance = 1e-8) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`)

test('A short contact starts a lift, then the heel returns flat', () => {
  const s = new Simulation()
  run(s, 'Q', STEP)
  run(s, '', 0.05)
  assert.ok(s.legs[0].lift > 0.1)
  assert.equal(s.legs[0].load, 0)
  assert.equal(s.legs[1].load, 1)
  run(s, '', 0.35)
  assert.equal(s.legs[0].lift, 0)
  assert.ok(s.legs[0].offset > 0)
  assert.equal(s.legs[0].extend, 0)
})

test('A raise overrides either order of extension until the sole has landed', () => {
  for (const [i, up, drive] of [
    [0, 'Q', 'W'],
    [1, 'P', 'O'],
  ] as const) {
    for (const first of [up, drive]) {
      for (const release of [up, drive]) {
        const s = new Simulation()
        run(s, first, 0.17)
        run(s, up + drive, 0.5)
        const leg = s.legs[i]
        assert.equal(leg.lift, 1)
        assert.equal(leg.extend, 0)
        if (release === drive) {
          run(s, up, 0.5)
          assert.equal(leg.lift, 1)
          run(s, '', 0.5)
          assert.equal(leg.extend, 0)
        } else {
          while (!leg.grounded) {
            run(s, drive, STEP)
            assert.equal(leg.extend, 0)
          }
          run(s, drive, 0.45)
          assert.equal(leg.extend, 1)
        }
      }
    }
  }
})

test('A grip alone, a bare leg drive, or a grip after the stroke does no uphill work', () => {
  for (const letters of ['E', 'I', 'EI', 'W', 'O', 'WO']) {
    const s = new Simulation()
    run(s, letters, 1)
    assert.equal(s.distance, 0)
    assert.equal(s.rockX, 0)
    assert.deepEqual(s.arms, [0, 0])
    run(s, letters + 'EI', 1)
    assert.equal(s.distance, 0)
    assert.deepEqual(s.arms, [0, 0])
  }
})

test('One grip steers across the hill and loads the opposite side from the rock', () => {
  const drive = (letters: string) => {
    const s = new Simulation()
    run(s, 'WO' + letters, 0.3)
    return s
  }
  const left = drive('E'), right = drive('I'), both = drive('EI')
  assert.ok(left.rockX > 0.03 && left.x < -0.03 && left.lean < 0)
  assert.ok(right.rockX < -0.03 && right.x > 0.03 && right.lean > 0)
  assert.ok(Math.abs(both.rockX) < 0.002 && Math.abs(both.x) < 0.002)
  assert.ok(both.distance > left.distance && both.distance > right.distance)
  close(left.distance, right.distance, 0.001)
})

test('A grip holds the same point and orientation through uphill, sideways and downhill roll', () => {
  const s = new Simulation()
  s.distance = 3.5
  run(s, 'E', STEP)
  const hand = s.hands[0]
  const inverse = () => stoneRotation(s.distance - s.rollback, s.rockX).invert()
  const point = hand.offset.clone().applyQuaternion(inverse())
  const frame = hand.orientation.clone().premultiply(inverse())
  const follow = (keys: string, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      run(s, keys, STEP)
      close(hand.offset.clone().applyQuaternion(inverse()).distanceTo(point), 0)
      close(hand.orientation.clone().premultiply(inverse()).angleTo(frame), 0, 1e-7)
    }
  }
  follow('WOE', 38)
  follow('E', 75)
  const high = hand.extension
  assert.ok(high > 0.5 && s.rockX > 0.02)
  follow('QPE', 42)
  assert.ok(hand.extension < high - 0.1)
})

test('Letting go removes load immediately, then each hand resets independently', () => {
  const s = new Simulation()
  run(s, 'WOEI', 0.9)
  const [left, right] = s.hands
  const raised = left.extension
  run(s, 'I', STEP)
  assert.ok(!left.gripping && left.leverage === 0 && right.gripping)
  assert.ok(left.extension < raised && left.extension > raised * 0.9)
  run(s, 'EI', STEP)
  assert.ok(left.gripping && left.extension > raised * 0.9)
  run(s, 'I', 0.4)
  assert.equal(left.extension, 0)
  assert.ok(right.extension > 0.6)
  run(s, 'EI', STEP)
  close(left.leverage, 1)
  assert.ok(right.leverage < 0.6)
  run(s, '', 0.4)
  assert.deepEqual(s.arms, [0, 0])
})

test('Regripping low drives farther than keeping the same high contacts on an identical step', () => {
  function secondDrive(hold: string) {
    const s = new Simulation()
    run(s, 'WEI', 0.35)
    run(s, 'EI', 0.65)
    for (const lift of ['Q', 'P']) {
      run(s, lift + hold, 0.3)
      run(s, hold, 0.23)
    }
    const start = s.distance
    run(s, 'WEI', 0.3)
    run(s, 'EI', 0.75)
    assert.equal(s.mode, 'climb')
    return s.distance - start
  }
  const high = secondDrive('EI')
  assert.ok(high > 0 && secondDrive('') > 1.4 * high)
})

test('With the feet unchanged, the lower of two grips carries more of the next drive', () => {
  function push(held: string) {
    const s = new Simulation()
    run(s, 'WOEI', 0.35)
    run(s, 'EI', 0.9)
    run(s, held, 0.4)
    const start = s.distance, side = s.rockX
    // Compare early in the stroke, well before the limit of either arm.
    run(s, 'WOEI', 0.12)
    assert.ok(s.arms.every(extension => extension < 0.85))
    return { advance: s.distance - start, across: s.rockX - side }
  }
  const high = push('EI'), low = push('')
  const leftLow = push('I'), rightLow = push('E')
  assert.ok(high.advance > 0 && low.advance > 2 * high.advance)
  assert.ok(leftLow.advance > high.advance && leftLow.advance < low.advance)
  assert.ok(rightLow.advance > high.advance && rightLow.advance < low.advance)
  assert.ok(leftLow.across > 0 && rightLow.across < 0)
})

test('After release, further leg work cannot add to the existing roll', () => {
  const coast = (letters: string) => {
    const s = new Simulation()
    run(s, 'WE', 0.12)
    run(s, letters, 1)
    return s.distance
  }
  close(coast('WO'), coast(''))
  assert.ok(coast('WOE') > 2 * coast('WO'))
})

test('Holding cannot pump and a flat sole stays planted through a push', () => {
  for (const held of ['WE', 'OI', 'WI', 'OE', 'WOEI']) {
    const s = new Simulation()
    run(s, held, 2)
    const finish = s.distance
    assert.ok(finish > 0 && finish <= 0.435 + 1e-9)
    for (const foot of s.legs) close(foot.offset + finish, 0)
    run(s, held, 20)
    close(s.distance, finish)
    for (let j = 0; j < 20; j++) {
      run(s, '', 0.55)
      run(s, held, 0.6)
    }
    assert.ok(s.distance <= 0.435 + 1e-9)
  }
})

test('Clean and mirrored strokes produce opposite lateral motion', () => {
  const a = new Simulation(),
    b = new Simulation()
  for (const [left, right, seconds] of [
    ['Q', 'P', 0.3],
    ['', '', 0.2],
    ['WE', 'OI', 0.3],
    ['P', 'Q', 0.3],
    ['OI', 'WE', 0.5],
  ] as const) {
    run(a, left, seconds)
    run(b, right, seconds)
    // The two palms sit on slightly different ridges of the irregular stone.
    close(a.distance, b.distance, 0.001)
    close(a.x, -b.x, 0.002)
    close(a.rockX, -b.rockX, 0.002)
    close(a.lean, -b.lean, 0.006)
    close(a.legs[0].offset, b.legs[1].offset, 0.001)
  }
})

test('Alternating ground contact beats the same key durations with work wasted in midair', () => {
  const a = new Simulation(),
    b = new Simulation()
  for (let j = 0; j < 10; j++) {
    for (const [lift, drive] of [
      ['Q', 'WE'],
      ['P', 'OI'],
    ]) {
      run(a, lift, 0.3)
      run(a, '', 0.2)
      run(a, drive, 0.3)
      run(a, '', 0.1)
      run(b, lift + drive, 0.3)
      run(b, '', 0.6)
    }
  }
  assert.ok(a.distance > 4 && a.distance > 4 * b.distance)
})

function precarious() {
  const s = new Simulation(FULL_LENGTH)
  s.distance = 42
  run(s, 'Q', 0.32)
  run(s, '', 0.25)
  run(s, 'P', 0.3)
  assert.ok(s.wobble > 0.5 && s.lean > 0)
  assert.equal(s.slip, 0)
  return s
}

test('A high bent support gives time for a plant, leg drive or counterpush to save the step', () => {
  for (const correction of ['', 'PW', 'PE']) {
    const s = precarious()
    run(s, correction, 0.5)
    assert.equal(s.slip, 0)
    run(s, '', 2)
    assert.ok(s.distance >= 42 - 1e-8)
    assert.equal(s.wobble, 0)
    assert.equal(s.mode, 'climb')
  }
})

test('Pushing into a fast tip on a folded leg can carry the stone out of reach', () => {
  const s = new Simulation(FULL_LENGTH)
  s.distance = 42
  run(s, 'Q', 0.32)
  run(s, '', 0.25)
  run(s, 'PI', 0.25)
  assert.ok(s.wobble > 0 && s.mode === 'climb')
  run(s, 'PI', 0.45)
  assert.equal(s.mode, 'fall')
})

test('A late release still skids, costing about a foot or two without ending the climb', () => {
  const s = precarious()
  run(s, 'P', 0.23)
  run(s, '', 0.28)
  assert.ok(s.slip > 0)
  assert.equal(s.slipSide, -1)
  run(s, '', 2)
  assert.ok(42 - s.distance >= 0.3 && 42 - s.distance <= 0.6)
  assert.equal(s.mode, 'climb')
  assert.equal(s.wobble, 0)
})

test('The grade rises and a stable brace stays put for ten minutes at every grade', () => {
  let grade = 0
  for (const fraction of [0, 0.5, 1]) {
    const s = new Simulation()
    s.distance = fraction * s.length
    assert.ok(s.grade > grade)
    grade = s.grade
    run(s, '', 600)
    assert.equal(s.mode, 'climb')
    assert.equal(s.distance, fraction * s.length)
    assert.deepEqual([s.speed, s.wobble, s.x, s.lean, s.rockX, s.slip], [0, 0, 0, 0, 0, 0])
  }
})

test('A single sole gives a short grace period, then sway and a fall toward the raised knee', () => {
  for (const [lift, side] of [['Q', -1], ['P', 1]] as const) {
    const s = new Simulation()
    run(s, lift, 0.3)
    assert.equal(s.wobble, 0)
    run(s, lift, 0.6)
    assert.ok(s.wobble > 0 && s.wobble < 0.5)
    const leans = []
    for (let i = 0; i < 240; i++) {
      run(s, lift, STEP)
      leans.push(s.lean * side)
    }
    assert.ok(Math.min(...leans) < -0.1 && Math.max(...leans) > 1)
    assert.equal(s.mode, 'climb')
    assert.ok(s.wobble > 0.9)
    run(s, lift, 0.1)
    assert.equal(s.mode, 'fall')
    assert.equal(s.fallSide, side)
    assert.ok(s.rockX * side > 0 && s.x * side > 0)
    for (const [t, frame] of [[0.2, 0], [0.45, 1], [0.65, 2], [0.9, 3]]) {
      run(s, '', t - s.t)
      const pose = fallPose(s)
      assert.equal(pose.frame, frame)
      assert.ok(pose.slide * side > 0 && pose.across * side > 0)
    }
  }
})

test('Planting or gripping on the supporting side recovers balance, the other arm hastens the fall', () => {
  for (const [lift, brace, wrong] of [['Q', 'I', 'E'], ['P', 'E', 'I']]) {
    for (const save of ['', lift + brace]) {
      const s = new Simulation()
      run(s, lift, 2.25)
      assert.ok(s.wobble > 0.8)
      run(s, save, 8)
      assert.equal(s.mode, 'climb')
      assert.equal(s.wobble, 0)
      run(s, lift, 3.6)
      assert.equal(s.mode, 'fall')
    }
    const s = new Simulation()
    run(s, lift + wrong, 1.7)
    assert.equal(s.mode, 'fall')
  }
})

test('An early plant brakes downhill motion, a late plant can be overrun even with two soles down', () => {
  const s = new Simulation()
  s.distance = s.length / 2
  run(s, 'QP', 0.3)
  const early = s.rollbackSpeed
  run(s, '', 0.2)
  assert.ok(s.legs.every(l => l.grounded) && s.rollbackSpeed > early)
  const atPlant = s.rollbackSpeed
  run(s, '', 0.1)
  assert.ok(s.rollbackSpeed > 0 && s.rollbackSpeed < atPlant)
  run(s, '', 2)
  assert.equal(s.mode, 'climb')
  assert.ok(s.distance < s.length / 2)
  assert.equal(s.rollbackSpeed, 0)
  assert.equal(s.rollback, 0)
  run(s, 'QP', 0.65)
  run(s, '', 1.2)
  assert.ok(s.legs.every(l => l.grounded))
  assert.equal(s.mode, 'fall')
  assert.equal(s.fallSide, 0)
})

test('A folded leg can lack the force to hold a steep slope even with a supporting grip', () => {
  const s = new Simulation()
  s.distance = 0.95 * s.length
  run(s, 'Q', 0.32)
  run(s, '', 0.25)
  run(s, 'PE', 0.5)
  assert.ok(s.legs[0].grounded && s.rollbackSpeed > 0 && s.rollback > 0)
  run(s, 'PE', 2)
  assert.equal(s.mode, 'fall')
  assert.equal(s.fallSide, 0)
})

test('Unsupported rollback accelerates with grade and passes over the player, then blocks held keys', () => {
  let lastSpeed = 0
  for (const fraction of [0, 0.5, 0.9999]) {
    const s = new Simulation()
    s.distance = fraction * s.length
    run(s, 'QP', 0.3)
    assert.ok(s.wobble > 0 && s.rollbackSpeed > lastSpeed)
    lastSpeed = s.rollbackSpeed
    const start = s.rollback
    run(s, 'QP', 0.3)
    assert.ok(s.rollbackSpeed > lastSpeed && s.rollback > 3 * start)
    while (s.mode === 'climb' && s.t < 1.5) run(s, 'QP', STEP)
    assert.equal(s.mode, 'fall')
    assert.equal(s.fallSide, 0)
    close(fallPose(s).downhill, s.rollback)
    const lost = s.distance
    run(s, '', 1.6)
    const pose = fallPose(s)
    assert.equal(pose.across, 0)
    assert.ok(pose.downhill > gap + pose.back)
    run(s, '', 1.45)
    assert.equal(s.mode, 'fall')
    assert.equal(s.distance, lost)
    run(s, 'QP', fallCues(s).end - s.t + STEP)
    assert.equal(s.mode, 'climb')
    run(s, 'QP', 1)
    assert.equal(s.distance, 0)
    assert.equal(s.legs[0].lift + s.legs[1].lift, 0)
    run(s, '', STEP)
    run(s, 'P', 0.2)
    assert.ok(s.legs[1].lift > 0)
  }
})

test('A fixed-step recording agrees at 30, 60 and 120 frames per second', () => {
  const snapshots = [30, 60, 120].map((fps) => {
    const s = new Simulation()
    const tape = ['Q', '', 'WE', 'P', '', 'OI', 'Q', '', 'P', 'P', '', '']
    for (let f = 0; f < tape.length * fps * 0.3; f++) {
      const held = keys(tape[Math.floor((f * 10) / (fps * 3))])
      for (let tick = 0; tick < 120 / fps; tick++) s.step(STEP, held)
    }
    return s
  })
  assert.deepEqual(snapshots[0], snapshots[1])
  assert.deepEqual(snapshots[1], snapshots[2])
})

function checkClimb(length: number, minSeconds: number, maxSeconds: number) {
  const s = new Simulation(length)
  for (const rhythm of [
    [
      [0.3, 'Q'],
      [0.15, ''],
      [0.33, 'WE'],
      [0.1, ''],
    ],
    [
      [0.31, 'Q'],
      [0.22, ''],
      [0.27, 'WEI'],
      [0.2, 'EI'],
    ],
  ] as const) {
    let ticks = 0
    const mirror = (key: string) => key.replace('Q', 'P').replace('W', 'O').replace(/[EI]/g, k => k === 'E' ? 'I' : 'E')
    for (let i = 0; i < 1000 && s.mode === 'climb'; i++) {
      for (const [d, letters] of rhythm) {
        const held = keys(i % 2 ? mirror(letters) : letters)
        for (let j = 0; j < Math.round(d / STEP) && s.mode === 'climb'; j++) {
          s.step(STEP, held)
          ticks++
        }
      }
    }
    assert.equal(s.mode, 'summit')
    assert.equal(s.distance, s.length)
    const seconds = ticks * STEP
    assert.ok(seconds >= minSeconds && seconds <= maxSeconds, `climb took ${seconds}s`)
    run(s, 'QP', summit.end - 0.1)
    assert.equal(s.mode, 'summit')
    assert.equal(s.distance, s.length)
    run(s, '', 0.1)
    assert.deepEqual(s, new Simulation(length))
  }
}

test('Practiced playtest climbs take about 3 minutes and reset after the landing', () => {
  assert.equal(new Simulation().length, PLAYTEST_LENGTH)
  checkClimb(PLAYTEST_LENGTH, 175, 185)
})

test('Full climbs take 8–10 minutes and reset after the landing', () => {
  checkClimb(FULL_LENGTH, 480, 600)
})

test('Unequal strokes on a long climb stay within the banks and still allow rest', () => {
  const s = new Simulation(FULL_LENGTH)
  for (let i = 0; i < 180; i++) {
    for (const [letters, duration] of [
      ['Q', 0.3],
      ['', 0.15],
      ['WE', 0.35],
      ['', 0.1],
      ['P', 0.3],
      ['', 0.15],
      ['OI', 0.15],
      ['', 0.1],
    ] as const) {
      run(s, letters, duration)
      assert.ok(Math.abs(s.rockX) < 0.74)
      assert.ok(Math.abs(s.x) < 0.83)
    }
  }
  assert.ok(s.distance > 60)
  run(s, '', 10)
  const pos = s.rockX
  run(s, '', 60)
  close(s.rockX, pos)
})

function atCrest() {
  const s = new Simulation()
  s.distance = s.length - 0.05
  run(s, 'WE', 0.25)
  assert.equal(s.mode, 'summit')
  run(s, '', summit.rockKick - s.t - STEP)
  return s
}

test('The boot dislodges the rock and transfers the shove through the hands', () => {
  const s = atCrest()
  const before = s.x
  close(s.rockX, s.summitRockX)
  run(s, '', 0.15)
  assert.ok(s.rockX < s.summitRockX - 0.5)
  assert.ok(s.x < before - 0.15 && s.lean < -0.4 && s.wobble > 0.4)
  const arc = rollAway(s.t)
  assert.ok(arc.lift > 0.08 && arc.lift < 0.12 && arc.downhill > 0)
  run(s, '', 0.6)
  assert.equal(rollAway(s.t).lift, 0)
  assert.equal(s.wobble, 0)
})

test('Support changes his reaction while the rock sweeps back from the left on the same path', () => {
  const states = ['Q', 'P', 'QP', ''].map((letters) => {
    const s = atCrest()
    run(s, letters, 0.32)
    return s
  })
  assert.ok(states[0].lean < states[1].lean)
  for (const s of states) close(s.rockX, states[0].rockX)
  for (const [i, s] of states.entries()) {
    run(s, i === 2 ? 'QP' : '', summit.clear - s.t)
    assert.equal(s.mode, 'summit')
    assert.ok(s.rockX < -1.9 && rollAway(s.t).downhill > 0)
    run(s, i % 2 ? 'QOI' : 'PWE', 0.5)
    assert.equal(s.legs[i % 2 ? 0 : 1].lift, 1)
    assert.equal(s.legs[i % 2].extend, 1)
    assert.ok(s.hands.every(hand => !hand.gripping && hand.extension === 0))
    run(s, '', summit.cover - s.t)
    close(s.rockX, 0, 0.001)
    run(s, 'QP', summit.end - s.t)
    assert.equal(s.mode, 'climb')
    run(s, 'QP', 1)
    assert.equal(s.distance, 0)
    assert.ok(s.legs.every(leg => leg.grounded))
  }
})

test('The kicked stone eases back to center and only spins downhill, even from an off-center start', () => {
  const s = atCrest()
  s.rockX = s.summitRockX = -0.25
  const atKick = stoneRotation(s.distance, s.summitRockX)
  let peakReturnSpeed = 0
  while (s.t < summit.cover) {
    const previous = s.rockX
    run(s, '', STEP)
    peakReturnSpeed = Math.max(peakReturnSpeed, (s.rockX - previous) / STEP)
    const { roll } = rollAway(s.t)
    const delta = stoneRotation(s.distance, s.summitRockX, roll).multiply(atKick.clone().invert())
    close(delta.x, Math.sin(roll / (2 * radius)))
    close(delta.y, 0)
    close(delta.z, 0)
  }
  assert.ok(peakReturnSpeed < 1.3)
  close(s.rockX, 0)
})

test('All exits cover the lens before black, then fade in prone and finish standing', () => {
  const timings = [summit]
  let previous = 0
  for (let t = summit.rockKick; t < summit.cover; t += STEP) {
    const rock = rollAway(t)
    assert.ok(rock.downhill >= previous)
    previous = rock.downhill
  }
  const cover = rollAway(summit.cover)
  close(cover.downhill, coverDistance)
  close(cover.side, 0)
  for (const lift of ['P', 'Q', 'QP']) {
    const s = new Simulation()
    s.distance = s.length * 0.7
    s.x = s.rockX = 0.17
    while (s.mode === 'climb' && s.t < 4) run(s, lift, STEP)
    assert.equal(s.mode, 'fall')
    const cues = fallCues(s)
    timings.push(cues)
    run(s, '', cues.cover + STEP)
    close(fallPose(s).downhill, coverDistance)
    close(s.rockX + fallPose(s).across, 0)
    run(s, '', cues.end - s.t + STEP)
    assert.equal(s.mode, 'climb')
    assert.equal(s.distance, 0)
  }
  for (const cues of timings) {
    close(blackout(cues.cover, cues), 0)
    close(blackout(cues.black, cues), 1)
    close(blackout(cues.recovery, cues), 1)
    close(blackout(cues.recovery + 0.6, cues), 0)
    const prone = recoveryPose(0.6)
    close(prone.height, 0.17)
    close(prone.pitch, 1.21)
    const standing = recoveryPose(cues.end - cues.recovery)
    close(standing.height, 0.88)
    close(standing.pitch, 0)
    close(standing.travel, 0)
    close(standing.loose, 0)
  }
})
