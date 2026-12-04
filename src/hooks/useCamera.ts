import { useCallback, useRef, useState } from 'react'
import { isMobileDevice } from '../support'
import type { CameraErrorKind } from '../types'

export type CameraState = {
  starting: boolean
  active: boolean
  error: CameraErrorKind | null
  message: string
}

const INITIAL: CameraState = {
  starting: false,
  active: false,
  error: null,
  message: '',
}

function classifyError(err: unknown): { kind: CameraErrorKind; message: string } {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      kind: 'denied',
      message: '未获得摄像头权限。请在浏览器地址栏或系统设置中允许访问摄像头，然后点击重新尝试。',
    }
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      kind: 'not-found',
      message: '没有找到可用的摄像头。请确认设备已连接摄像头后重试。',
    }
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      kind: 'unknown',
      message: '摄像头正被其他程序占用，或无法启动。请关闭占用设备的应用后重试。',
    }
  }
  if (name === 'SecurityError') {
    return {
      kind: 'insecure',
      message: '当前页面无法使用摄像头。请在 HTTPS 或本机地址中打开后再试。',
    }
  }
  return {
    kind: 'unknown',
    message: '无法开启摄像头，请检查权限与设备后重试。',
  }
}

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [state, setState] = useState<CameraState>(INITIAL)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setState(INITIAL)
  }, [])

  const start = useCallback(async (): Promise<{ ok: true } | { ok: false; kind: CameraErrorKind; message: string }> => {
    setState({ starting: true, active: false, error: null, message: '' })
    try {
      const mobile = isMobileDevice()
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: mobile ? 960 : 1280 },
          height: { ideal: mobile ? 540 : 720 },
        },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stream.getTracks().forEach((track) => track.stop())
        throw new Error('video element missing')
      }
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play()
      setState({ starting: false, active: true, error: null, message: '' })
      return { ok: true }
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      const classified = classifyError(err)
      setState({
        starting: false,
        active: false,
        error: classified.kind,
        message: classified.message,
      })
      return { ok: false, kind: classified.kind, message: classified.message }
    }
  }, [])

  return { videoRef, streamRef, state, start, stop }
}
