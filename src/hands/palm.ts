import { average, clamp, cross, dist, length, normalize, sub, vec } from './math'
import type { LandmarkLike, Vec3 } from '../types'

export const WRIST = 0
export const INDEX_MCP = 5
export const INDEX_PIP = 6
export const INDEX_TIP = 8
export const MIDDLE_MCP = 9
export const MIDDLE_PIP = 10
export const MIDDLE_TIP = 12
export const RING_MCP = 13
export const RING_PIP = 14
export const RING_TIP = 16
export const PINKY_MCP = 17
export const PINKY_PIP = 18
export const PINKY_TIP = 20

const FINGERS = [
  { tip: INDEX_TIP, pip: INDEX_PIP, mcp: INDEX_MCP },
  { tip: MIDDLE_TIP, pip: MIDDLE_PIP, mcp: MIDDLE_MCP },
  { tip: RING_TIP, pip: RING_PIP, mcp: RING_MCP },
  { tip: PINKY_TIP, pip: PINKY_PIP, mcp: PINKY_MCP },
] as const

function lm(points: LandmarkLike[], i: number): Vec3 {
  const p = points[i]
  return p ? vec(p.x, p.y, p.z) : vec()
}

/** Positive curl means the fingertip has moved toward the wrist. */
function fingerCurl(points: LandmarkLike[], finger: (typeof FINGERS)[number]): number {
  const tip = lm(points, finger.tip)
  const mcp = lm(points, finger.mcp)
  const wrist = lm(points, WRIST)
  const tipDist = dist(tip, wrist)
  const mcpDist = dist(mcp, wrist)
  return (mcpDist - tipDist) / (mcpDist + 1e-6)
}

export function palmCenterOf(points: LandmarkLike[]): Vec3 {
  return average([
    lm(points, WRIST),
    lm(points, INDEX_MCP),
    lm(points, MIDDLE_MCP),
    lm(points, RING_MCP),
    lm(points, PINKY_MCP),
  ])
}

/** Unit normal of the palm from wrist-index-pinky. MediaPipe z toward camera is negative; y is down. */
export function palmNormalOf(points: LandmarkLike[]): Vec3 {
  const wrist = lm(points, WRIST)
  const index = lm(points, INDEX_MCP)
  const pinky = lm(points, PINKY_MCP)
  return normalize(cross(sub(index, wrist), sub(pinky, wrist)))
}

export type PalmPose = {
  open: boolean
  facing: boolean
  ready: boolean
  extendedCount: number
  facingScore: number
  curlAverage: number
}

/**
 * Open, roughly flat palm. Accepts palm facing the camera or tilted upward
 * (as in the reference: hand held out, fingers spread). Rejects a clearly
 * edge-on / sideways hand.
 */
export function evaluatePalm(points: LandmarkLike[], worldPoints?: LandmarkLike[]): PalmPose {
  if (points.length < 21) {
    return { open: false, facing: false, ready: false, extendedCount: 0, facingScore: 0, curlAverage: 0 }
  }

  const curls = FINGERS.map((f) => fingerCurl(points, f))
  const curlAverage = curls.reduce((s, c) => s + c, 0) / curls.length
  const extendedCount = curls.filter((c) => c < 0.02).length
  const open = extendedCount >= 3 && curlAverage < 0.06

  const normal = palmNormalOf(worldPoints && worldPoints.length >= 21 ? worldPoints : points)
  const ax = Math.abs(normal.x)
  const ay = Math.abs(normal.y)
  const az = Math.abs(normal.z)
  const len = length(normal) + 1e-6
  // Prefer not being edge-on: upward (ay) or toward-camera (az) should dominate x.
  const facingScore = clamp((ay + az) / len, 0, 1)
  const facing = facingScore >= 0.48 && ax < 0.78

  return { open, facing, ready: open && facing, extendedCount, facingScore, curlAverage }
}
