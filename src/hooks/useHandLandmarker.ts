import { useCallback, useRef } from 'react'
import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { assetUrl } from '../support'

export function useHandLandmarker() {
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const loadingRef = useRef<Promise<HandLandmarker> | null>(null)

  const load = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current
    if (loadingRef.current) return loadingRef.current

    loadingRef.current = (async () => {
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'))
      const options = {
        runningMode: 'VIDEO' as const,
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      }
      const modelAssetPath = assetUrl('models/hand_landmarker.task')
      try {
        const gpu = await HandLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: { modelAssetPath, delegate: 'GPU' },
        })
        landmarkerRef.current = gpu
        return gpu
      } catch {
        const cpu = await HandLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: { modelAssetPath, delegate: 'CPU' },
        })
        landmarkerRef.current = cpu
        return cpu
      }
    })()

    try {
      return await loadingRef.current
    } finally {
      loadingRef.current = null
    }
  }, [])

  const detect = useCallback((video: HTMLVideoElement, timestamp: number): HandLandmarkerResult | null => {
    const landmarker = landmarkerRef.current
    if (!landmarker) return null
    if (video.readyState < 2) return null
    return landmarker.detectForVideo(video, timestamp)
  }, [])

  const close = useCallback(() => {
    landmarkerRef.current?.close()
    landmarkerRef.current = null
    loadingRef.current = null
  }, [])

  return { load, detect, close, landmarkerRef }
}
