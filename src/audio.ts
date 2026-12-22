import { summit } from './summit.ts'
import { fallCues, impactTime } from './fall.ts'
import type { Simulation } from './sim.ts'

// One shared bed of air and grit. Shape it with resonances and short
// envelopes instead of playing a recording for every repeated footfall.
class Soundscape {
  ctx = new AudioContext()
  private noise: AudioBuffer
  private mix = this.ctx.createGain()
  private air: GainNode
  private roll: GainNode
  private grit: GainNode
  private effort = 0
  private lastBreath = -Infinity
  private nextBreath = 0
  private nextStone = 0
  private lastMode = 'climb'
  private lastTime = 0
  private ground = [true, true]
  private warning = false
  private skid = false
  private previousGrips = [false, false]

  constructor() {
    const c = this.ctx
    this.mix.gain.value = 0.72
    this.mix.connect(c.destination)
    this.noise = c.createBuffer(1, 6 * c.sampleRate, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    this.air = this.layer(385, 0.72)
    this.roll = this.layer(94, 1.05, 'lowpass')
    this.grit = this.layer(710, 0.85)
  }

  private layer(
    freq: number,
    q: number,
    type: BiquadFilterType = 'bandpass',
    start = this.ctx.currentTime,
    duration = 0,
  ) {
    const c = this.ctx
    const source = c.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.mix)
    source.start(start, Math.random() * this.noise.duration)
    if (duration) source.stop(start + duration + 0.01)
    return gain
  }

  private burst(freq: number, q: number, peak: number, attack: number, duration: number, delay = 0) {
    const start = this.ctx.currentTime + delay
    const { gain } = this.layer(freq * (0.93 + Math.random() * 0.14), q, 'bandpass', start, duration)
    gain.setValueAtTime(0, start)
    gain.linearRampToValueAtTime(peak, start + attack)
    gain.exponentialRampToValueAtTime(0.0001, start + duration)
  }

  private soil(force: number) {
    this.burst(119, 0.95, force * 0.73, 0.012, 0.26)
    this.burst(475, 0.75, force * 0.17, 0.015, 0.18)
    this.burst(2300, 0.8, force * 0.048, 0.026, 0.19, 0.018)
  }

  private breath(force: number) {
    const length = 1.02 - 0.41 * force
    this.burst(543, 2.6, 0.098 + 0.25 * force, 0.11, length)
    this.burst(1160, 3.1, 0.036 + 0.072 * force, 0.084, length * 0.86)
    this.burst(2330, 1.8, 0.012 + 0.024 * force, 0.13, length * 0.88)
    this.lastBreath = this.ctx.currentTime
    this.nextBreath = this.lastBreath + 3.95 - 2.89 * force + Math.random() * 0.28
  }

  update(s: Simulation, time: number) {
    const now = this.ctx.currentTime
    const t = s.t
    const dt = this.lastMode === s.mode ? t - this.lastTime : 0
    const crosses = (at: number) => t >= at && this.lastTime < at
    let rolling = 0,
      wind = 1
    if (s.mode !== this.lastMode) {
      this.lastTime = -1
      this.lastMode = s.mode
      this.warning = this.skid = false
      this.effort = 0
      this.ground = [true, true]
      this.previousGrips = [false, false]
      this.nextBreath = now + 1.6
    }
    if (s.mode === 'climb' || (s.mode === 'summit' && t < summit.cover)) {
      rolling = Math.min(1, Math.max(Math.abs(s.speed), s.rollbackSpeed))
      this.effort = Math.max(this.effort - 0.39 * dt, rolling, 0.7 * s.wobble)
      for (let i = 0; i < 2; i++) {
        const leg = s.legs[i]
        if (leg.grounded !== this.ground[i]) {
          if (leg.grounded) this.soil(0.42 + 0.3 * leg.load)
          else this.burst(1700, 0.82, 0.052, 0.059, 0.36)
          this.ground[i] = leg.grounded
        }
        if (!this.previousGrips[i] && s.hands[i].gripping) {
          this.burst(630, 2.6, 0.13, 0.07, 0.36)
        }
        this.previousGrips[i] = s.hands[i].gripping
      }
      if (s.wobble > 0.5 && !this.warning) {
        this.burst(990, 2, 0.17, 0.034, 0.39)
        this.burst(2100, 1, 0.044, 0.014, 0.2)
        this.warning = true
      }
      if (s.wobble < 0.2) this.warning = false
      if (s.slip > 0.5 && !this.skid) {
        this.burst(720, 0.7, 0.27, 0.12, 0.69)
        for (const delay of [0.16, 0.24, 0.39]) this.burst(2800, 3, 0.17, 0.002, 0.059, delay)
        this.skid = true
      }
      if (s.slip <= 0.05 && this.skid) {
        this.soil(0.72)
        this.skid = false
      }
      if (
        now >= this.nextBreath ||
        (this.effort > 0.6 && now - this.lastBreath > 1.18 && this.nextBreath - now > 1.9)
      ) {
        this.breath(this.effort)
      }
    }
    if (s.mode !== 'climb') {
      const falling = s.mode === 'fall'
      const cues = falling ? fallCues(s) : summit
      const elapsed = t - (falling ? 0 : summit.rockKick)
      if (falling) {
        if (crosses(0.14)) this.burst(840, 1.7, 0.32, 0.055, 0.48)
        if (crosses(impactTime(s.fallSide))) this.soil(0.94)
      } else {
        if (crosses(summit.rockKick)) {
          this.soil(0.83)
          this.burst(310, 1.7, 0.26, 0.014, 0.33)
        }
        if (crosses(summit.rockKick + 0.29)) this.soil(0.74)
      }
      const approach = s.rollbackSpeed + elapsed * (falling ? 1.25 : 0.4)
      rolling = Math.max(0, Math.min(1, approach, (cues.black - t) * 3))
      if (crosses(cues.recovery + 0.68)) this.breath(0.96)
      if (crosses(cues.recovery + 1.63) || crosses(cues.recovery + 2.03)) this.soil(0.47)
      if (crosses(cues.cover)) this.burst(78, 1.4, 0.9, 0.04, 0.35)
    }
    if (rolling > 0.14 && now >= this.nextStone) {
      this.burst(185 + 160 * Math.random(), 0.84, 0.18 * rolling, 0.009, 0.14)
      this.nextStone = now + (0.035 + Math.random() * 0.086) / rolling
    }
    const gust = 1 + 0.31 * Math.sin(0.95 * time) + 0.23 * Math.sin(0.37 * time)
    this.air.gain.setTargetAtTime(0.065 * wind * gust, now, 0.34)
    this.roll.gain.setTargetAtTime(1.23 * rolling, now, 0.089)
    this.grit.gain.setTargetAtTime(0.08 * rolling, now, 0.051)
    this.lastTime = t
  }
}

// Start only from a user gesture. A browser without Web Audio still plays.
export class Audio {
  private scene?: Soundscape
  resume() {
    try {
      this.scene ??= new Soundscape()
      if (this.scene.ctx.state !== 'running') void this.scene.ctx.resume().catch(() => {})
    } catch {
      /* Audio is optional. */
    }
  }
  pause() {
    if (this.scene) void this.scene.ctx.suspend().catch(() => {})
  }
  update(s: Simulation, time: number) {
    if (this.scene?.ctx.state === 'running') this.scene.update(s, time)
  }
}
