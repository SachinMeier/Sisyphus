import { armRise, Palm } from './grip.ts'
import { centerHeight, stoneRotation } from './stone.ts'
import { fallCues } from './fall.ts'
import { rollAway, shove, summit } from './summit.ts'

// Distances are measured on the surface of the hill. The ball is the origin
// for the uphill axis of the pose. Left and right are the climber's own.
export const STEP = 1 / 120
export const FULL_LENGTH = 175
export const PLAYTEST_LENGTH = 55.5
const grace = 0.32
const tipTime = 3
const armRoom = 0.34
const compressionShare = 0.42
const baseGrade = (14 * Math.PI) / 180
const crestGrade = (27 * Math.PI) / 180
const downhillAcceleration = (grade: number) => 9.81 * Math.sin(grade)
const basePull = downhillAcceleration(baseGrade)
const extraPull = downhillAcceleration(crestGrade) - basePull
export const controls = ['KeyQ', 'KeyP', 'KeyW', 'KeyO', 'KeyE', 'KeyI'] as const
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
const follow = (x: number, target: number, rate: number, dt: number) =>
  target + (x - target) * Math.exp(-rate * dt)
const approach = (x: number, target: number, delta: number) => x + clamp(target - x, -delta, delta)

function foot() {
  return { lift: 0, extend: 0, offset: 0, load: 0.5, grounded: true, rise: 0, plant: 1 }
}

type Mode = 'climb' | 'fall' | 'summit'

export class Simulation {
  readonly length: number

  constructor(length = PLAYTEST_LENGTH) {
    this.length = length
  }

  mode: Mode = 'climb'
  t = 0
  distance = 0
  speed = 0
  x = 0
  rockX = 0
  summitRockX = 0
  lean = 0
  wobble = 0
  // Signed across the path. Zero in a fall means the stone went straight over him.
  fallSide = 0
  rollback = 0
  rollbackSpeed = 0
  slip = 0
  slipSide = 0
  legs = [foot(), foot()]
  hands = [new Palm(-1), new Palm(1)]

  get arms() {
    return this.hands.map(hand => hand.extension)
  }

  private legPress = [0, 0]
  private blocked = new Set<string>()
  private previous = new Set<string>()
  private lateralSpeed = 0
  private driveSpeed = 0
  private rockLateralSpeed = 0
  private tilt = 0
  private tiltSpeed = 0
  private skid = 0
  private supportTime = 0
  private imbalance = 0

  get grade() {
    return baseGrade + (crestGrade - baseGrade) * clamp(this.distance / this.length)
  }

  step(dt: number, keys: ReadonlySet<string>) {
    const previousTime = this.t
    this.t += dt
    const atTop = this.mode === 'summit'
    if (this.mode === 'fall' || (atTop && this.t + 1e-9 >= summit.cover)) {
      if (atTop) this.rockX = 0
      if (this.t + 1e-9 >= (atTop ? summit.end : fallCues(this).end)) {
        Object.assign(this, new Simulation(this.length))
        for (const k of controls) if (keys.has(k)) this.blocked.add(k)
      }
      return
    }

    for (const k of this.blocked) if (!keys.has(k)) this.blocked.delete(k)
    const down = (index: number) => keys.has(controls[index]) && !this.blocked.has(controls[index])
    const gravity = downhillAcceleration(this.grade)
    const steepness = (gravity - basePull) / extraPull
    let contacts = 0,
      stroke = 0,
      legSide = 0,
      reach = Infinity
    let catchSide = 0
    let legLeverage = 0, purchaseForce = 0

    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i]
      const sign = i === 0 ? 1 : -1
      // Finish the onset of a muscle contraction even on a very short tap.
      if (down(i) && !this.previous.has(controls[i])) leg.rise = 0.065
      if (down(i + 2) && !this.previous.has(controls[i + 2])) this.legPress[i] = 0.07
      const raising = down(i) || leg.rise > 0
      const pressing = down(i + 2) || this.legPress[i] > 0
      leg.rise = Math.max(0, leg.rise - dt)
      this.legPress[i] = Math.max(0, this.legPress[i] - dt)

      const hand = this.hands[i]
      if (!down(i + 4) || (atTop && this.t >= summit.rockKick)) hand.release()
      else if (!hand.gripping) hand.grip(stoneRotation(this.distance - this.rollback, this.rockX).invert())

      leg.lift = approach(leg.lift, raising ? 1 : 0, dt * (raising ? 3.35 : 6.6))
      if (raising) {
        leg.offset = approach(leg.offset, 0.318, dt * 2.5)
        leg.plant = 0
      }
      const landed = !leg.grounded && leg.lift === 0
      leg.grounded = leg.lift === 0
      if (!leg.grounded) {
        leg.extend = 0
        leg.load = 0
        continue
      }
      contacts++
      // Contact starts with a flat sole. Transfer the load over the next
      // few ticks, before the heel can peel away from the dirt.
      leg.plant = landed ? 0 : Math.min(1, leg.plant + 14 * dt)
      const oldExtension = leg.extend
      leg.extend = approach(
        leg.extend,
        pressing && leg.plant > 0.35 ? 1 : 0,
        dt * (pressing ? 3.8 : 2.55),
      )
      const drive = Math.max(0, leg.extend - oldExtension) / dt
      const purchase = clamp((leg.offset + 0.435) / 0.28)
      const effort = drive * leg.plant * purchase * (0.235 + 0.39 * leg.offset)
      stroke += effort
      legSide += sign * effort
      reach = Math.min(reach, leg.offset + 0.435)
      // A knee folded under the chest leaves less leverage for a static brace.
      const bent = clamp((leg.offset - 0.045) / 0.265) * (1 - leg.extend)
      const strength = (0.55 + 0.45 * leg.plant) * (1 - 0.82 * bent)
      legLeverage += strength
      purchaseForce += leg.plant * (2.5 + 3.6 * strength)
      catchSide = sign
    }

    this.previous.clear()
    for (const k of keys) this.previous.add(k)

    const single = contacts === 1
    const [left, right] = this.hands
    const leftLoad = left.leverage, rightLoad = right.leverage
    const totalLoad = leftLoad + rightLoad
    const armBias = leftLoad - rightLoad
    // Both palms share one leg stroke. A second low hand adds support
    // without doubling the available work. Neither grip generates work.
    const transfer = 1.05 * Math.max(leftLoad, rightLoad) + 0.12 * Math.min(leftLoad, rightLoad)
    const work = Math.min(stroke, 1.22) * (1 - 0.21 * steepness) * transfer
    // Project each palm's inward push onto the cross-slope axis. A left
    // contact steers right and loads the left shoulder in reaction. Weight
    // the two lines of action by how much load each arm can still carry.
    const palmSide = totalLoad > 0
      ? work * (leftLoad * left.lateralRatio + rightLoad * right.lateralRatio) / totalLoad
      : 0
    // Don't let momentum drag a locked wrist over the crown of the stone.
    for (const hand of this.hands) {
      if (hand.gripping) reach = Math.min(reach, armRise - hand.offset.y)
    }
    // Compare forces per unit mass along the slope. Each sole can brace
    // passively and exert additional force through leg leverage. Sliding
    // reduces traction. Surplus force brakes a rolling stone to rest.
    const brace = purchaseForce * (1 - 0.58 * this.slip)
    const acceleration = 0.42 * (gravity - brace)
    this.rollbackSpeed = atTop ? 0 : Math.max(0, this.rollbackSpeed + acceleration * dt)
    // Some downhill travel folds his arms, the rest shoves him downhill.
    // Once braced, he steps back to restore his reach without lifting the stone.
    const downhill = this.rollbackSpeed * dt
    const retreat = this.rollbackSpeed === 0 ? Math.min(this.rollback, 1.3 * dt) : 0
    this.rollback += compressionShare * downhill - retreat
    // The stone's impulse enters through the raised palms, above the
    // centre of mass. Use the same lateral and tipping integrators as a
    // counterpress. Once the fingers slip free there is no more load.
    let summitContact = 1
    if (atTop) {
      const rock = rollAway(this.t)
      if (previousTime + 1e-9 < summit.rockKick && this.t + 1e-9 >= summit.rockKick) {
        const palmHeight = centerHeight + (left.offset.y + right.offset.y) / 2
        this.lateralSpeed += 0.62 * shove
        this.tiltSpeed += 6.1 * shove * (palmHeight - 0.86)
      }
      summitContact = 1 - rock.release
      this.rockX = this.summitRockX * (1 - rock.recenter) + rock.side
    }
    const separation = (this.rockX - this.x) * summitContact
    const overload = single ? clamp((0.91 + 0.08 * steepness - legLeverage) / 0.72) : 0
    const toe = single ? this.legs[catchSide === 1 ? 0 : 1].extend : 0
    // A left sole drives to the right, and a left palm opposes it.
    // Give a normal stride time to land. After that, integrate the
    // unbalanced load, allowing a sustained counterpress to unwind it.
    this.supportTime = single && !atTop ? this.supportTime + dt : 0
    if (this.supportTime > grace) {
      const load = 1 + 0.18 * toe - 1.65 * catchSide * armBias
      this.imbalance = catchSide * Math.max(0, catchSide * this.imbalance + load * dt / (tipTime - grace))
    } else {
      this.imbalance = approach(this.imbalance, 0, 3 * dt)
    }
    const risk = Math.abs(this.imbalance)
    const oscillation = Math.sin((this.supportTime - grace) * 10.5)
    const sway = this.imbalance * (oscillation + (1 - oscillation) * clamp((risk - 0.85) / 0.15))
    const stress = single ? catchSide * (0.15 + 0.09 * steepness + 1.52 * overload * summitContact + 0.13 * toe) : 0
    const torque = stress + 0.36 * legSide - (single ? (0.34 + 0.44 * overload) * armBias : 0)
      - 0.85 * palmSide + 1.6 * separation
      + 0.54 * this.imbalance
    const restoring = contacts === 2 ? 48 : 20
    this.tiltSpeed += ((torque - this.tilt) * restoring - this.tiltSpeed * 8) * dt
    this.tilt += this.tiltSpeed * dt
    const predicted = Math.abs(this.tilt + 0.1 * this.tiltSpeed)
    const danger = Math.max(
      clamp((predicted - 0.51) / 0.64),
      clamp(risk * 1.35),
      clamp(this.rollback / armRoom * 2.5),
      clamp((Math.abs(separation) - 0.16) / 0.17),
    )
    this.wobble = approach(this.wobble, danger, dt * (danger > this.wobble ? 6 : 3))
    this.lean = follow(
      this.lean,
      clamp(this.tilt + (single ? 0.16 * catchSide : 0) + 0.28 * legSide - 0.52 * palmSide
        + 1.55 * sway, -1.35, 1.35),
      13,
      dt,
    )

    // Compare the projected tip with what a catching step could absorb.
    // A hard push into an existing lean can take both palms out of reach.
    const beyondReach = Math.abs(this.tilt) > 1.23 && Math.abs(this.tilt + 0.19 * this.tiltSpeed) > 1.92
    const lostBalance = this.rollback >= armRoom || risk >= 1 || Math.abs(separation) > 0.38 || beyondReach
    if (lostBalance && !atTop) {
      this.fallSide = this.rollback >= armRoom ? 0 : Math.sign(single ? catchSide : this.tilt || separation)
      for (const hand of this.hands) hand.release()
      this.enter('fall')
      return
    }
    if (this.skid <= 0 && contacts && (Math.abs(this.tilt) > 1.36 || beyondReach)) {
      this.slipSide = this.tilt > 0 ? -1 : 1
      this.skid = 0.44
      this.slip = 1
      this.tilt *= 0.55
      this.tiltSpeed *= 0.3
    }

    // Opposite reactions at each palm. The working leg moves the shoulders
    // toward the other foot. Only relative displacement tensions the arms.
    this.lateralSpeed = follow(
      this.lateralSpeed,
      0.25 * legSide - 0.65 * palmSide + 0.68 * separation + 0.10 * this.imbalance,
      10,
      dt,
    )
    this.x += dt * this.lateralSpeed
    if (!atTop) {
      // The edges of the worn trail bank upward. A moving ball on that
      // cross-slope rolls back toward the rut. Static friction holds at rest.
      const bank = Math.sign(this.rockX) * Math.max(0, Math.abs(this.rockX) - 0.23)
      const rolling = Math.min(1, Math.abs(this.speed) * 2)
      const crossSlope = bank * rolling
      const tension = 0.66 * separation * transfer * rolling
      this.rockLateralSpeed = follow(
        this.rockLateralSpeed,
        0.72 * palmSide - tension - 1.14 * crossSlope + 0.12 * this.imbalance + 0.45 * sway,
        7,
        dt,
      )
      this.rockX += dt * this.rockLateralSpeed
    }

    // Once both hands release, only existing momentum can carry the
    // stone uphill. Further leg extension cannot add to that motion.
    this.driveSpeed = follow(this.driveSpeed, work, 10, dt)
    if (this.skid > 0) {
      this.skid = Math.max(0, this.skid - dt)
      this.driveSpeed = -1.46 * Math.sin((Math.PI * this.skid) / 0.44)
      this.slip = Math.max(this.slip, this.skid / 0.44)
    }
    this.slip = Math.max(0, this.slip - dt * 1.7)
    if (Math.abs(this.driveSpeed) < 0.0001 && work === 0) this.driveSpeed = 0
    const drive = clamp(this.driveSpeed * dt, -this.distance, Math.max(0, reach))
    this.driveSpeed = drive / dt
    const advance = atTop ? 0 : Math.max(-this.distance, drive - (1 - compressionShare) * downhill - retreat)
    this.speed = advance / dt
    this.distance += advance
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i]
      if (!leg.grounded) continue
      if (this.skid > 0) {
        // The loaded sole ploughs a furrow and catches below the hip.
        leg.offset = approach(leg.offset, -0.064, dt * 1.25)
      } else {
        leg.offset = clamp(leg.offset - advance, -0.435, 0.318)
      }
      leg.load = single
        ? 1
        : clamp(
            0.5 + (i ? 1 : -1) * (0.25 * this.lean + 0.22 * (this.legs[1].extend - this.legs[0].extend)),
          )
    }
    if (!atTop && this.distance >= this.length && contacts && this.speed > 0 && this.wobble < 0.5) {
      this.distance = this.length
      this.summitRockX = this.rockX
      this.enter('summit')
    }
    // Match the rendered stone after both rolling axes and the summit
    // clamp have been integrated. Only free hands follow the torso sway.
    const rotation = stoneRotation(this.distance - this.rollback, this.rockX)
    const shift = this.x - this.rockX + 0.186 * this.lean + 0.071 * (this.legs[0].lift - this.legs[1].lift)
    for (const hand of this.hands) hand.follow(rotation, 0.7 * shift, dt)
  }

  private enter(mode: Mode) {
    this.mode = mode
    this.t = 0
    this.speed = 0
  }
}
