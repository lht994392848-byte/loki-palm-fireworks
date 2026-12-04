import type { Vec3 } from '../types'

export type ViewMetrics = {
  videoWidth: number
  videoHeight: number
  viewWidth: number
  viewHeight: number
  mirrored: boolean
}

/**
 * Convert a MediaPipe normalized landmark into a unit that fills the
 * visible (object-fit: cover) viewport, then into a camera-facing plane
 * in 3D, with optional mirroring so on-screen motion matches the video.
 */
export function landmarkToPlane(
  nx: number,
  ny: number,
  nz: number,
  metrics: ViewMetrics,
  planeWidth: number,
  planeHeight: number,
): Vec3 {
  const { u, v } = visibleUv(nx, ny, metrics)
  return {
    x: (u - 0.5) * planeWidth,
    y: (0.5 - v) * planeHeight,
    z: -nz * planeWidth * 0.22,
  }
}

export function visibleUv(
  nx: number,
  ny: number,
  metrics: ViewMetrics,
): { u: number; v: number } {
  const { videoWidth, videoHeight, viewWidth, viewHeight, mirrored } = metrics
  const videoAspect = videoWidth / Math.max(videoHeight, 1e-6)
  const viewAspect = viewWidth / Math.max(viewHeight, 1e-6)

  let visibleW: number
  let visibleH: number
  let offX: number
  let offY: number
  if (videoAspect > viewAspect) {
    visibleH = videoHeight
    visibleW = videoHeight * viewAspect
    offX = (videoWidth - visibleW) / 2
    offY = 0
  } else {
    visibleW = videoWidth
    visibleH = videoWidth / viewAspect
    offX = 0
    offY = (videoHeight - visibleH) / 2
  }

  const u0 = (nx * videoWidth - offX) / Math.max(visibleW, 1e-6)
  const v0 = (ny * videoHeight - offY) / Math.max(visibleH, 1e-6)
  return { u: mirrored ? 1 - u0 : u0, v: v0 }
}

export function isUvCentered(u: number, v: number, margin = 0.08): boolean {
  return u >= margin && u <= 1 - margin && v >= margin && v <= 1 - margin
}
