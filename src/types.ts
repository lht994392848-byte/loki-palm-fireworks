export type SessionPhase =
  | 'loading'
  | 'searching'
  | 'open-palm'
  | 'firing'
  | 'resting'
  | 'error'

export type CameraErrorKind = 'denied' | 'not-found' | 'insecure' | 'unknown'

export type Vec3 = { x: number; y: number; z: number }

export type LandmarkLike = { x: number; y: number; z: number }
