/**
 * Lightweight synthesized sparks. No recorded film or character audio.
 */

let ctx: AudioContext | null = null
let fizz: { gain: GainNode; stop: () => void } | null = null
let muted = false

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  return ctx
}

export async function unlockAudio(): Promise<void> {
  const audio = getCtx()
  if (!audio) return
  if (audio.state === 'suspended') {
    try {
      await audio.resume()
    } catch {
      /* ignore */
    }
  }
}

export function setMuted(value: boolean): void {
  muted = value
  if (value) stopFizz()
}

function noiseBuffer(audio: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(audio.sampleRate * seconds)
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** A short crackle when a burst blooms. */
export function playBurst(): void {
  if (muted) return
  const audio = getCtx()
  if (!audio) return
  const now = audio.currentTime

  const noise = audio.createBufferSource()
  noise.buffer = noiseBuffer(audio, 0.35)
  const band = audio.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1800 + Math.random() * 900
  band.Q.value = 0.8
  const noiseGain = audio.createGain()
  noiseGain.gain.setValueAtTime(0.0001, now)
  noiseGain.gain.exponentialRampToValueAtTime(0.22, now + 0.02)
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)
  noise.connect(band)
  band.connect(noiseGain)
  noiseGain.connect(audio.destination)
  noise.start(now)
  noise.stop(now + 0.32)

  const osc = audio.createOscillator()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(420 + Math.random() * 160, now)
  osc.frequency.exponentialRampToValueAtTime(90, now + 0.22)
  const oscGain = audio.createGain()
  oscGain.gain.setValueAtTime(0.0001, now)
  oscGain.gain.exponentialRampToValueAtTime(0.08, now + 0.015)
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
  osc.connect(oscGain)
  oscGain.connect(audio.destination)
  osc.start(now)
  osc.stop(now + 0.26)
}


/** A soft rising whoosh when a shell leaves the palm. */
export function playLaunch(): void {
  if (muted) return
  const audio = getCtx()
  if (!audio) return
  const now = audio.currentTime
  const osc = audio.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(180, now)
  osc.frequency.exponentialRampToValueAtTime(640, now + 0.28)
  const oscGain = audio.createGain()
  oscGain.gain.setValueAtTime(0.0001, now)
  oscGain.gain.exponentialRampToValueAtTime(0.045, now + 0.04)
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
  osc.connect(oscGain)
  oscGain.connect(audio.destination)
  osc.start(now)
  osc.stop(now + 0.34)

  const noise = audio.createBufferSource()
  noise.buffer = noiseBuffer(audio, 0.3)
  const high = audio.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 900
  const noiseGain = audio.createGain()
  noiseGain.gain.setValueAtTime(0.0001, now)
  noiseGain.gain.exponentialRampToValueAtTime(0.06, now + 0.03)
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26)
  noise.connect(high)
  high.connect(noiseGain)
  noiseGain.connect(audio.destination)
  noise.start(now)
  noise.stop(now + 0.28)
}

export function startFizz(): void {
  if (muted || fizz) return
  const audio = getCtx()
  if (!audio) return
  const now = audio.currentTime
  const noise = audio.createBufferSource()
  noise.buffer = noiseBuffer(audio, 1.5)
  noise.loop = true
  const high = audio.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 1200
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.2)
  noise.connect(high)
  high.connect(gain)
  gain.connect(audio.destination)
  noise.start(now)
  fizz = {
    gain,
    stop: () => {
      const t = audio.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
      try {
        noise.stop(t + 0.3)
      } catch {
        /* already stopped */
      }
    },
  }
}

export function stopFizz(): void {
  fizz?.stop()
  fizz = null
}

export function haptic(pattern: number | number[] = 14): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(pattern)
  } catch {
    /* ignore */
  }
}
