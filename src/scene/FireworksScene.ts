import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { isMobileDevice } from '../support'
import type { Vec3 } from '../types'

type Rocket = {
  start: THREE.Vector3
  end: THREE.Vector3
  lateral: THREE.Vector3
  age: number
  duration: number
  traveled: number
  beadGap: number
  headColor: THREE.Color
  burstKind: BurstKind
  pendingSide: boolean
}

type Bead = {
  pos: THREE.Vector3
  color: THREE.Color
  size: number
  age: number
  life: number
}

type Spark = {
  pos: THREE.Vector3
  vel: THREE.Vector3
  color: THREE.Color
  size: number
  age: number
  life: number
  star: boolean
}

type Flash = {
  pos: THREE.Vector3
  age: number
  life: number
  size: number
  color: THREE.Color
}

type Quality = {
  mobile: boolean
  burstCount: number
  sideCount: number
  bloomStrength: number
  bloomRadius: number
  pixelRatio: number
}

type BurstKind = 'gold' | 'red' | 'purple' | 'blue' | 'emerald' | 'orange' | 'pink' | 'cyan'

const WHITE = new THREE.Color(1.0, 0.98, 0.94)
const GOLD = new THREE.Color(1.0, 0.86, 0.28)
const KIND_ORDER: BurstKind[] = ['gold', 'red', 'purple', 'blue', 'emerald', 'orange', 'pink', 'cyan']
const KIND_HEAD: Record<BurstKind, THREE.Color> = {
  gold: new THREE.Color(1.0, 0.88, 0.28),
  red: new THREE.Color(1.0, 0.28, 0.22),
  purple: new THREE.Color(0.78, 0.32, 1.0),
  blue: new THREE.Color(0.28, 0.58, 1.0),
  emerald: new THREE.Color(0.2, 1.0, 0.48),
  orange: new THREE.Color(1.0, 0.52, 0.12),
  pink: new THREE.Color(1.0, 0.38, 0.72),
  cyan: new THREE.Color(0.2, 0.96, 1.0),
}
const KIND_SPARKS: Record<BurstKind, THREE.Color[]> = {
  gold: [new THREE.Color(1.0, 0.9, 0.3), new THREE.Color(1.0, 0.75, 0.15), WHITE, new THREE.Color(1.0, 0.55, 0.12)],
  red: [new THREE.Color(1.0, 0.22, 0.18), new THREE.Color(1.0, 0.45, 0.28), new THREE.Color(1.0, 0.7, 0.35), WHITE],
  purple: [new THREE.Color(0.72, 0.28, 1.0), new THREE.Color(0.95, 0.4, 1.0), new THREE.Color(0.45, 0.2, 1.0), WHITE],
  blue: [new THREE.Color(0.2, 0.5, 1.0), new THREE.Color(0.45, 0.75, 1.0), new THREE.Color(0.15, 0.85, 1.0), WHITE],
  emerald: [new THREE.Color(0.15, 1.0, 0.42), new THREE.Color(0.55, 1.0, 0.35), new THREE.Color(0.9, 1.0, 0.45), WHITE],
  orange: [new THREE.Color(1.0, 0.48, 0.08), new THREE.Color(1.0, 0.7, 0.18), new THREE.Color(1.0, 0.85, 0.35), WHITE],
  pink: [new THREE.Color(1.0, 0.32, 0.62), new THREE.Color(1.0, 0.55, 0.82), new THREE.Color(1.0, 0.7, 0.85), WHITE],
  cyan: [new THREE.Color(0.15, 0.95, 1.0), new THREE.Color(0.45, 1.0, 0.85), new THREE.Color(0.7, 1.0, 1.0), WHITE],
}

function defaultQuality(): Quality {
  const mobile = isMobileDevice()
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return {
    mobile,
    burstCount: mobile ? 90 : 180,
    sideCount: mobile ? 22 : 42,
    bloomStrength: mobile ? 1.25 : 1.7,
    bloomRadius: mobile ? 0.48 : 0.7,
    pixelRatio: Math.min(dpr, mobile ? 1.35 : 1.75),
  }
}

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return new THREE.CanvasTexture(canvas)
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.18, 'rgba(255,250,230,0.95)')
  glow.addColorStop(0.42, 'rgba(255,220,140,0.45)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeStarTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return new THREE.CanvasTexture(canvas)
  g.translate(64, 64)
  g.fillStyle = 'rgba(255,255,255,1)'
  const spike = (len: number, w: number) => {
    g.beginPath()
    g.moveTo(0, -len)
    g.lineTo(w, 0)
    g.lineTo(0, len)
    g.lineTo(-w, 0)
    g.closePath()
    g.fill()
  }
  spike(60, 5)
  g.rotate(Math.PI / 2)
  spike(60, 5)
  g.rotate(Math.PI / 4)
  spike(36, 3.5)
  g.rotate(Math.PI / 2)
  spike(36, 3.5)
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 22)
  core.addColorStop(0, 'rgba(255,255,255,1)')
  core.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = core
  g.beginPath()
  g.arc(0, 0, 22, 0, Math.PI * 2)
  g.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeRingTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return new THREE.CanvasTexture(canvas)
  const cx = 128
  const cy = 128
  g.shadowColor = 'rgba(90, 255, 170, 0.95)'
  g.shadowBlur = 18
  g.beginPath()
  g.arc(cx, cy, 70, 0, Math.PI * 2)
  g.strokeStyle = 'rgba(140, 255, 200, 0.95)'
  g.lineWidth = 16
  g.stroke()
  g.shadowBlur = 0
  const inner = g.createRadialGradient(cx, cy, 40, cx, cy, 88)
  inner.addColorStop(0, 'rgba(80,255,170,0)')
  inner.addColorStop(0.72, 'rgba(80,255,170,0)')
  inner.addColorStop(0.86, 'rgba(170,255,210,0.85)')
  inner.addColorStop(1, 'rgba(80,255,170,0)')
  g.fillStyle = inner
  g.beginPath()
  g.arc(cx, cy, 96, 0, Math.PI * 2)
  g.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

class SpriteCloud {
  readonly mesh: THREE.InstancedMesh
  private readonly dummy = new THREE.Object3D()
  private readonly tint = new THREE.Color()
  private readonly capacity: number

  constructor(texture: THREE.Texture, capacity: number) {
    this.capacity = capacity
    const geom = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    })
    this.mesh = new THREE.InstancedMesh(geom, mat, capacity)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // InstancedMesh instanceColor defaults to black. Seed white, then overwrite per instance.
    const white = new THREE.Color(1, 1, 1)
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, white)
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
  }

  begin(): void {
    this.mesh.count = 0
  }

  push(position: THREE.Vector3, size: number, color: THREE.Color, alpha: number, camQuat: THREE.Quaternion): void {
    if (this.mesh.count >= this.capacity) return
    const i = this.mesh.count
    this.dummy.position.copy(position)
    this.dummy.quaternion.copy(camQuat)
    this.dummy.scale.setScalar(Math.max(0.001, size))
    this.dummy.updateMatrix()
    this.mesh.setMatrixAt(i, this.dummy.matrix)
    // Keep a floor so additive sparks stay colorful instead of collapsing to black.
    this.tint.copy(color).multiplyScalar(Math.max(0.2, alpha))
    this.mesh.setColorAt(i, this.tint)
    this.mesh.count = i + 1
  }

  commit(): void {
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    this.mesh.visible = this.mesh.count > 0
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    const mat = this.mesh.material
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
    else mat.dispose()
  }
}

export type FireworksEvents = {
  onLaunch?: () => void
  onBurst?: () => void
}

export class FireworksScene {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  readonly quality: Quality
  events: FireworksEvents = {}

  private readonly scene = new THREE.Scene()
  private readonly glowTex: THREE.CanvasTexture
  private readonly starTex: THREE.CanvasTexture
  private readonly ringTex: THREE.CanvasTexture
  private readonly beads: SpriteCloud
  private readonly sparks: SpriteCloud
  private readonly stars: SpriteCloud
  private readonly flashes: SpriteCloud
  private readonly bloomPass: UnrealBloomPass
  private readonly composer: EffectComposer
  private readonly blitScene = new THREE.Scene()
  private readonly blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly blitMaterial: THREE.MeshBasicMaterial
  private readonly ring: THREE.Mesh
  private readonly ringGlow: THREE.Mesh
  private readonly clock = new THREE.Clock()
  private readonly palm = new THREE.Vector3()
  private readonly rockets: Rocket[] = []
  private readonly beadList: Bead[] = []
  private readonly sparkList: Spark[] = []
  private readonly flashList: Flash[] = []
  private hasPalm = false
  private ready = false
  private ringGoal = 0
  private lastLaunch = -1000
  private nextGap = 0.35
  private colorCursor = 0
  private frameTimes: number[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.quality = defaultQuality()
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.quality.mobile,
      alpha: true,
      powerPreference: this.quality.mobile ? 'low-power' : 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.setPixelRatio(this.quality.pixelRatio)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.autoClear = false

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40)
    this.camera.position.set(0, 0, 6)
    this.camera.lookAt(0, 0, 0)

    this.glowTex = makeGlowTexture()
    this.starTex = makeStarTexture()
    this.ringTex = makeRingTexture()

    this.beads = new SpriteCloud(this.glowTex, 256)
    this.sparks = new SpriteCloud(this.glowTex, this.quality.mobile ? 700 : 1400)
    this.stars = new SpriteCloud(this.starTex, 180)
    this.flashes = new SpriteCloud(this.glowTex, 16)
    this.scene.add(this.beads.mesh, this.sparks.mesh, this.stars.mesh, this.flashes.mesh)

    const ringMat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      color: 0xb6ffd4,
    })
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat)
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      color: 0x66ffb0,
    })
    this.ringGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat)
    this.scene.add(this.ring, this.ringGlow)

    this.composer = new EffectComposer(this.renderer)
    this.composer.renderToScreen = false
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      this.quality.bloomStrength,
      this.quality.bloomRadius,
      0.12,
    )
    this.composer.addPass(this.bloomPass)

    this.blitMaterial = new THREE.MeshBasicMaterial({
      map: this.composer.readBuffer.texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    this.blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMaterial))
  }

  planeSize(): { width: number; height: number } {
    const distance = this.camera.position.z
    const height = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * distance
    return { width: height * this.camera.aspect, height }
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width))
    const h = Math.max(1, Math.floor(height))
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloomPass.resolution.set(w, h)
  }

  setPalm(position: Vec3 | null, visible: boolean): void {
    this.hasPalm = Boolean(position) && visible
    if (position) this.palm.set(position.x, position.y, position.z)
  }

  setReady(on: boolean): void {
    this.ready = on
    this.ringGoal = on ? 1 : 0
    if (!on) this.nextGap = 0.35
  }

  update(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.adaptQuality(dt)
    const now = this.clock.elapsedTime
    const camQuat = this.camera.quaternion

    if (this.ready && this.hasPalm) {
      const rising = this.rockets.length
      if (rising < 3 && now - this.lastLaunch >= this.nextGap) {
        this.launchRocket()
        this.lastLaunch = now
        this.nextGap = 0.8 + Math.random() * 0.4
      }
    }

    this.updateRockets(dt)
    this.updateBeads(dt)
    this.updateSparks(dt)
    this.updateFlashes(dt)
    this.updateRing(dt, camQuat)
    this.packSprites(camQuat)

    this.composer.render()
    this.blitMaterial.map = this.composer.readBuffer.texture
    this.renderer.setRenderTarget(null)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.clear()
    this.renderer.render(this.blitScene, this.blitCamera)
  }

  dispose(): void {
    this.composer.dispose()
    this.renderer.dispose()
    this.glowTex.dispose()
    this.starTex.dispose()
    this.ringTex.dispose()
    this.beads.dispose()
    this.sparks.dispose()
    this.stars.dispose()
    this.flashes.dispose()
    this.ring.geometry.dispose()
    this.ringGlow.geometry.dispose()
    ;(this.ring.material as THREE.Material).dispose()
    ;(this.ringGlow.material as THREE.Material).dispose()
    this.blitMaterial.dispose()
  }

  private launchRocket(): void {
    const { height, width } = this.planeSize()
    const rise = height * (0.42 + Math.random() * 0.18)
    const angle = (Math.random() - 0.5) * 0.18
    const yaw = (Math.random() - 0.5) * 0.1
    const dir = new THREE.Vector3(Math.sin(angle), Math.cos(angle), yaw).normalize()
    const start = this.palm.clone()
    const end = start.clone().addScaledVector(dir, rise)
    // Keep burst on-screen with a little margin.
    const halfH = height * 0.48
    const halfW = width * 0.46
    end.y = Math.min(end.y, halfH)
    end.x = THREE.MathUtils.clamp(end.x, -halfW, halfW)

    const kind = KIND_ORDER[this.colorCursor % KIND_ORDER.length] ?? 'gold'
    this.colorCursor += 1
    const headColor = KIND_HEAD[kind].clone().lerp(WHITE, 0.18)

    const side = new THREE.Vector3(-(end.y - start.y), end.x - start.x, 0).normalize()
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.multiplyScalar((Math.random() - 0.5) * rise * 0.12)

    this.rockets.push({
      start,
      end,
      lateral: side,
      age: 0,
      duration: 0.72 + Math.random() * 0.32,
      traveled: 0,
      beadGap: rise / (18 + Math.random() * 6),
      headColor,
      burstKind: kind,
      pendingSide: Math.random() < 0.45,
    })
    this.dropBead(start, headColor, 0.07, 1.15)
    this.events.onLaunch?.()
  }

  private rocketPos(rocket: Rocket, t: number, out: THREE.Vector3): THREE.Vector3 {
    const eased = 1 - (1 - t) * (1 - t)
    out.copy(rocket.start).lerp(rocket.end, eased)
    const bow = Math.sin(t * Math.PI)
    out.addScaledVector(rocket.lateral, bow)
    return out
  }

  private updateRockets(dt: number): void {
    const head = new THREE.Vector3()
    const prev = new THREE.Vector3()
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rocket = this.rockets[i]
      if (!rocket) continue
      const t0 = Math.min(1, rocket.age / rocket.duration)
      this.rocketPos(rocket, t0, prev)
      rocket.age += dt
      const t = Math.min(1, rocket.age / rocket.duration)
      this.rocketPos(rocket, t, head)
      const step = head.distanceTo(prev)
      rocket.traveled += step
      while (rocket.traveled >= rocket.beadGap) {
        rocket.traveled -= rocket.beadGap
        this.dropBead(head, rocket.headColor, 0.055 + Math.random() * 0.012, 0.95 + Math.random() * 0.25)
      }
      // Bright moving tip, not left behind as a lingering bead.
      this.dropBead(head, rocket.headColor, 0.08, 0.16)

      if (t >= 1) {
        this.explode(head, rocket.burstKind, this.quality.burstCount, 1)
        if (rocket.pendingSide) {
          const sideAt = head.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.55, 0.08 + Math.random() * 0.2, 0))
          const nextKind = KIND_ORDER[(KIND_ORDER.indexOf(rocket.burstKind) + 3) % KIND_ORDER.length] ?? 'pink'
          this.explode(sideAt, nextKind, this.quality.sideCount, 0.55)
        }
        this.rockets.splice(i, 1)
        this.events.onBurst?.()
      }
    }
  }

  private dropBead(pos: THREE.Vector3, color: THREE.Color, size: number, life: number): void {
    this.beadList.push({
      pos: pos.clone(),
      color: color.clone(),
      size,
      age: 0,
      life,
    })
  }

  private updateBeads(dt: number): void {
    for (let i = this.beadList.length - 1; i >= 0; i--) {
      const bead = this.beadList[i]
      if (!bead) continue
      bead.age += dt
      if (bead.age >= bead.life) this.beadList.splice(i, 1)
    }
  }

  private explode(origin: THREE.Vector3, kind: Rocket['burstKind'], count: number, scale: number): void {
    const gravity = 2.6
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3().randomDirection()
      // Slightly flatten so the bloom reads as a round chrysanthemum on screen.
      dir.z *= 0.55
      dir.normalize()
      const speed = (1.15 + Math.random() * 2.35) * scale
      const color = this.sparkColor(kind)
      this.sparkList.push({
        pos: origin.clone().addScaledVector(dir, 0.02),
        vel: dir.multiplyScalar(speed),
        color,
        size: (0.035 + Math.random() * 0.055) * scale,
        age: 0,
        life: 0.75 + Math.random() * 0.85,
        star: Math.random() < 0.08,
      })
      this.sparkList[this.sparkList.length - 1]!.vel.y += 0.15
    }
    // Central bright kernel.
    this.flashList.push({
      pos: origin.clone(),
      age: 0,
      life: 0.35,
      size: 0.85 * scale,
      color: WHITE.clone().lerp(KIND_HEAD[kind], 0.25),
    })
    this.flashList.push({
      pos: origin.clone(),
      age: 0,
      life: 0.7,
      size: 2.4 * scale,
      color: KIND_HEAD[kind].clone().lerp(WHITE, 0.2),
    })
    // A few near-origin beads already falling, for density at the core.
    void gravity
  }

  private sparkColor(kind: BurstKind): THREE.Color {
    const palette = KIND_SPARKS[kind]
    const base = (palette[Math.floor(Math.random() * palette.length)] ?? GOLD).clone()
    if (Math.random() < 0.22) return base.lerp(WHITE, 0.45 + Math.random() * 0.35)
    if (Math.random() < 0.12) return base.lerp(GOLD, 0.35)
    return base
  }

  private updateSparks(dt: number): void {
    const gravity = 2.85
    const drag = 0.78
    for (let i = this.sparkList.length - 1; i >= 0; i--) {
      const spark = this.sparkList[i]
      if (!spark) continue
      spark.age += dt
      if (spark.age >= spark.life) {
        this.sparkList.splice(i, 1)
        continue
      }
      spark.vel.y -= gravity * dt
      spark.vel.multiplyScalar(Math.pow(drag, dt * 60))
      spark.pos.addScaledVector(spark.vel, dt)
    }
  }

  private updateFlashes(dt: number): void {
    for (let i = this.flashList.length - 1; i >= 0; i--) {
      const flash = this.flashList[i]
      if (!flash) continue
      flash.age += dt
      if (flash.age >= flash.life) this.flashList.splice(i, 1)
    }
  }

  private updateRing(dt: number, camQuat: THREE.Quaternion): void {
    const visible = this.hasPalm && this.ringGoal > 0.01
    if (this.hasPalm) {
      this.ring.position.copy(this.palm)
      this.ringGlow.position.copy(this.palm)
    }
    this.ring.quaternion.copy(camQuat)
    this.ringGlow.quaternion.copy(camQuat)
    const { height } = this.planeSize()
    const pulse = 1 + Math.sin(this.clock.elapsedTime * 3.6) * 0.05
    const ringSize = height * 0.085 * pulse
    this.ring.scale.setScalar(ringSize)
    this.ringGlow.scale.setScalar(ringSize * 0.72)

    const ringMat = this.ring.material as THREE.MeshBasicMaterial
    const glowMat = this.ringGlow.material as THREE.MeshBasicMaterial
    const goal = this.hasPalm ? this.ringGoal : 0
    ringMat.opacity += (goal * 0.95 - ringMat.opacity) * Math.min(1, dt * 8)
    glowMat.opacity += (goal * 0.35 - glowMat.opacity) * Math.min(1, dt * 8)
    this.ring.visible = visible || ringMat.opacity > 0.02
    this.ringGlow.visible = this.ring.visible
    void dt
  }

  private packSprites(camQuat: THREE.Quaternion): void {
    this.beads.begin()
    for (const bead of this.beadList) {
      const t = bead.age / bead.life
      const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - t, 0.55)
      this.beads.push(bead.pos, bead.size, bead.color, alpha, camQuat)
    }
    this.beads.commit()

    this.sparks.begin()
    this.stars.begin()
    for (const spark of this.sparkList) {
      const t = spark.age / spark.life
      const grow = t < 0.12 ? 0.45 + t * 5 : 1
      const fade = t < 0.18 ? 1 : Math.pow(1 - (t - 0.18) / 0.82, 1.1)
      const size = spark.size * grow * (1 - t * 0.25)
      if (spark.star) this.stars.push(spark.pos, size * 1.6, spark.color, fade, camQuat)
      else this.sparks.push(spark.pos, size, spark.color, fade, camQuat)
    }
    this.sparks.commit()
    this.stars.commit()

    this.flashes.begin()
    for (const flash of this.flashList) {
      const t = flash.age / flash.life
      const alpha = Math.pow(1 - t, 1.4)
      const size = flash.size * (0.65 + t * 1.1)
      this.flashes.push(flash.pos, size, flash.color, alpha * 0.85, camQuat)
    }
    this.flashes.commit()
  }

  private adaptQuality(dt: number): void {
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 45) return
    if (this.frameTimes.length > 90) this.frameTimes.shift()
    const avg = this.frameTimes.reduce((s, n) => s + n, 0) / this.frameTimes.length
    if (avg > 0.028 && this.quality.burstCount > 60) {
      this.quality.burstCount = Math.max(60, Math.round(this.quality.burstCount * 0.82))
      this.quality.sideCount = Math.max(14, Math.round(this.quality.sideCount * 0.85))
    }
  }
}
