import { clamp, copy, dist, lerp, vec } from './math'
import type { Vec3 } from '../types'

/** Exponential moving average for 3D points. */
export class EmaSmoother {
  private value: Vec3 | null = null
  private readonly alpha: number

  constructor(alpha: number) {
    this.alpha = alpha
  }

  reset(): void {
    this.value = null
  }

  update(next: Vec3): Vec3 {
    if (!this.value) {
      this.value = copy(next)
      return copy(this.value)
    }
    this.value = lerp(this.value, next, this.alpha)
    return copy(this.value)
  }
}

/**
 * One-Euro-inspired filter: lag less on fast motion, damp jitter when still.
 */
export class OneEuroVec3 {
  private prev: Vec3 | null = null
  private prevTs = 0
  private dx = vec()

  private readonly minCutoff: number
  private readonly beta: number
  private readonly dCutoff: number

  constructor(minCutoff = 1.4, beta = 0.32, dCutoff = 1.0) {
    this.minCutoff = minCutoff
    this.beta = beta
    this.dCutoff = dCutoff
  }

  reset(): void {
    this.prev = null
    this.prevTs = 0
    this.dx = vec()
  }

  update(next: Vec3, timestamp: number): Vec3 {
    if (!this.prev) {
      this.prev = copy(next)
      this.prevTs = timestamp
      return copy(next)
    }

    const dt = clamp((timestamp - this.prevTs) / 1000, 1 / 240, 0.1)
    this.prevTs = timestamp

    const rawDx = {
      x: (next.x - this.prev.x) / dt,
      y: (next.y - this.prev.y) / dt,
      z: (next.z - this.prev.z) / dt,
    }
    const aD = smoothingFactor(dt, this.dCutoff)
    this.dx = lerp(this.dx, rawDx, aD)
    const speed = dist(this.dx, vec())
    const cutoff = this.minCutoff + this.beta * speed
    const a = smoothingFactor(dt, cutoff)
    this.prev = lerp(this.prev, next, a)
    return copy(this.prev)
  }
}

function smoothingFactor(dt: number, cutoff: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dt)
}

export function clampStep(from: Vec3, to: Vec3, maxDist: number): Vec3 {
  const d = dist(from, to)
  if (d <= maxDist || d < 1e-6) return copy(to)
  return lerp(from, to, maxDist / d)
}

/** Hysteresis gate: needs stable frames to turn on, and more misses to turn off. */
export class StableGate {
  private onFrames = 0
  private offFrames = 0
  private active = false
  private lastOffAt = 0

  private readonly enterFrames: number
  private readonly exitFrames: number
  private readonly cooldownMs: number

  constructor(enterFrames = 6, exitFrames = 8, cooldownMs = 280) {
    this.enterFrames = enterFrames
    this.exitFrames = exitFrames
    this.cooldownMs = cooldownMs
  }

  reset(): void {
    this.onFrames = 0
    this.offFrames = 0
    this.active = false
    this.lastOffAt = 0
  }

  update(satisfied: boolean, now: number): boolean {
    if (satisfied) {
      this.onFrames += 1
      this.offFrames = 0
      if (!this.active) {
        const cooled = now - this.lastOffAt >= this.cooldownMs
        if (cooled && this.onFrames >= this.enterFrames) this.active = true
      }
    } else {
      this.offFrames += 1
      this.onFrames = 0
      if (this.active && this.offFrames >= this.exitFrames) {
        this.active = false
        this.lastOffAt = now
      }
    }
    return this.active
  }

  get isActive(): boolean {
    return this.active
  }
}
