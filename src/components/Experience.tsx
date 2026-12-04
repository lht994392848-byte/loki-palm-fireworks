import { useCallback, useEffect, useRef, useState } from 'react'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { playBurst, playLaunch, haptic, unlockAudio } from '../audio/sfx'
import { landmarkToPlane, visibleUv, type ViewMetrics } from '../hands/coordinates'
import { evaluatePalm, palmCenterOf } from '../hands/palm'
import { clampStep, OneEuroVec3, StableGate } from '../hands/smoother'
import { useCamera } from '../hooks/useCamera'
import { useHandLandmarker } from '../hooks/useHandLandmarker'
import { FireworksScene } from '../scene/FireworksScene'
import { loadFireworkTextures } from '../scene/textures'
import type { SessionPhase, Vec3 } from '../types'

type ExperienceProps = {
  onClose: () => void
}

const STATUS_TEXT: Record<Exclude<SessionPhase, 'error'>, string> = {
  loading: '正在开启摄像头并加载识别模型…',
  searching: '请站在光线充足的位置，伸出一只手平放，五指自然张开，掌心向上或朝向镜头。',
  'open-palm': '已看到手。请把掌心摊平向上，五指张开。',
  firing: '燃放中',
  resting: '烟花已熄灭。再次平放手掌，即可继续。',
}

function pickHandIndex(result: HandLandmarkerResult, metrics: ViewMetrics): number | null {
  let best = -1
  let bestScore = -1
  result.landmarks.forEach((points, index) => {
    if (!points || points.length < 21) return
    const palm = palmCenterOf(points)
    const { u, v } = visibleUv(palm.x, palm.y, metrics)
    if (u < -0.05 || u > 1.05 || v < -0.05 || v > 1.05) return
    const presence = result.handedness[index]?.[0]?.score ?? 0.5
    const center = 1.2 - Math.hypot(u - 0.5, v - 0.5)
    const score = presence * Math.max(0.15, center)
    if (score > bestScore) {
      bestScore = score
      best = index
    }
  })
  return best < 0 ? null : best
}

export function Experience({ onClose }: ExperienceProps) {
  const { videoRef, start, stop } = useCamera()
  const { load, detect, close } = useHandLandmarker()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [phase, setPhase] = useState<SessionPhase>('loading')
  const [message, setMessage] = useState(STATUS_TEXT.loading)
  const phaseRef = useRef<SessionPhase>('loading')

  const setPhaseText = useCallback((next: SessionPhase, text?: string) => {
    phaseRef.current = next
    setPhase(next)
    if (next === 'error') setMessage(text ?? '出现了问题，请重试。')
    else setMessage(text ?? STATUS_TEXT[next])
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    const wrap = wrapRef.current
    if (!canvas || !video || !wrap) return

    let cancelled = false
    let raf = 0
    let scene: FireworksScene | null = null
    const smoother = new OneEuroVec3(1.5, 0.3, 1)
    const gate = new StableGate(6, 8, 280)
    let lastPalm: Vec3 | null = null
    let hadFired = false

    const onResize = () => {
      const rect = wrap.getBoundingClientRect()
      scene?.resize(rect.width, rect.height)
    }

    const metricsOf = (): ViewMetrics => {
      const rect = wrap.getBoundingClientRect()
      return {
        videoWidth: video.videoWidth || 1280,
        videoHeight: video.videoHeight || 720,
        viewWidth: Math.max(1, rect.width),
        viewHeight: Math.max(1, rect.height),
        mirrored: true,
      }
    }

    const loop = (now: number) => {
      if (cancelled || !scene) return
      raf = requestAnimationFrame(loop)

      const metrics = metricsOf()
      const plane = scene.planeSize()
      let seen = false
      let ready = false

      if (video.readyState >= 2 && phaseRef.current !== 'error' && phaseRef.current !== 'loading') {
        let result: HandLandmarkerResult | null = null
        try {
          result = detect(video, now)
        } catch {
          result = null
        }
        const index = result ? pickHandIndex(result, metrics) : null
        const points = index !== null ? result?.landmarks[index] : undefined
        if (points && points.length >= 21) {
          seen = true
          const world = index !== null ? result?.worldLandmarks[index] : undefined
          const pose = evaluatePalm(points, world)
          ready = pose.ready
          const palmImg = palmCenterOf(points)
          const raw = landmarkToPlane(palmImg.x, palmImg.y, palmImg.z, metrics, plane.width, plane.height)
          const filtered = smoother.update(raw, now)
          const maxStep = Math.max(plane.width, plane.height) * 0.085
          const next = lastPalm ? clampStep(lastPalm, filtered, maxStep) : filtered
          lastPalm = next
          scene.setPalm(next, true)
        }
      }

      if (!seen) {
        smoother.reset()
        lastPalm = null
        scene.setPalm(null, false)
      }

      const armed = gate.update(ready, now)
      scene.setReady(armed)
      if (armed) {
        hadFired = true
        if (phaseRef.current !== 'firing' && phaseRef.current !== 'error') setPhaseText('firing')
      } else if (phaseRef.current !== 'error' && phaseRef.current !== 'loading') {
        if (!seen) setPhaseText(hadFired ? 'resting' : 'searching')
        else setPhaseText('open-palm')
      }

      scene.update()
    }

    const boot = async () => {
      setPhaseText('loading')
      await unlockAudio()
      const cam = await start()
      if (cancelled) return
      if (!cam.ok) {
        setPhaseText('error', cam.message)
        return
      }
      try {
        await load()
      } catch {
        if (cancelled) return
        setPhaseText('error', '手部识别模型加载失败。请检查网络后点击重新尝试。模型在本地运行，不会上传画面。')
        return
      }
      if (cancelled) return
      let textures
      try {
        textures = await loadFireworkTextures()
      } catch {
        if (cancelled) return
        setPhaseText('error', '烟花粒子贴图加载失败。请刷新页面后重试。')
        return
      }
      if (cancelled) return
      scene = new FireworksScene(canvas, textures)
      scene.events = {
        onLaunch: () => {
          playLaunch()
          haptic(8)
        },
        onBurst: () => {
          playBurst()
          haptic([10, 28, 16])
        },
      }
      onResize()
      window.addEventListener('resize', onResize)
      setPhaseText('searching')
      raf = requestAnimationFrame(loop)
    }

    void boot()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      stop()
      close()
      scene?.dispose()
    }
  }, [close, detect, load, setPhaseText, start, stop, videoRef])

  const retry = () => {
    stop()
    close()
    onClose()
  }

  return (
    <main className="page experience">
      <div className="stage" ref={wrapRef}>
        <video
          ref={videoRef}
          className="camera"
          autoPlay
          muted
          playsInline
          aria-hidden="true"
        />
        <canvas ref={canvasRef} className="fx" />
        <div className="vignette" />
      </div>

      <header className="topbar">
        <p className="brand">
          掌心烟花
          <span>恶作剧之火</span>
        </p>
        <div className="actions">
          <button type="button" onClick={retry}>
            重新开始
          </button>
          <button type="button" className="ghost" onClick={() => { stop(); close(); onClose() }}>
            关闭摄像头
          </button>
        </div>
      </header>

      <div className={`status ${phase === 'firing' ? 'live' : ''} ${phase === 'error' ? 'bad' : ''}`} role="status">
        <p>{message}</p>
        {phase === 'error' && (
          <button type="button" className="cta compact" onClick={retry}>
            重新尝试
          </button>
        )}
      </div>

      <p className="privacy">画面仅在本地处理，不会上传。建议在光线充足处使用最新版 Chrome、Edge 或 Safari。</p>
    </main>
  )
}
