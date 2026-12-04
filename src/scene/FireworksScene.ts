import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { isMobileDevice } from '../support'
import type { Vec3 } from '../types'
import type { FireworkTextures } from './textures'

type BurstKind = 'gold' | 'red' | 'purple' | 'blue' | 'emerald' | 'orange' | 'pink' | 'cyan'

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
  width: number
  length: number
  age: number
  life: number
  kind: 'dot' | 'streak' | 'star'
}

type Quality = {
  mobile: boolean
  burstCount: number
  sideCount: number
  bloomStrength: number
  bloomRadius: number
  bloomThreshold: number
  pixelRatio: number
}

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
    burstCount: mobile ? 180 : 360,
    sideCount: mobile ? 42 : 80,
    bloomStrength: mobile ? 0.3 : 0.4,
    bloomRadius: mobile ? 0.16 : 0.22,
    bloomThreshold: 0.42,
    pixelRatio: Math.min(dpr, mobile ? 1.35 : 1.75),
  }
}

/** Tight pearl disc for the rising trail — a hard core with a very short falloff. */
function makePearlTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return new THREE.CanvasTexture(canvas)
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 36)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.45, 'rgba(255,255,255,1)')
  glow.addColorStop(0.7, 'rgba(255,255,255,0.45)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)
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

const _camRight = new THREE.Vector3()
const _camUp = new THREE.Vector3()
const _camFwd = new THREE.Vector3()
const _proj = new THREE.Vector3()
const _alignQ = new THREE.Quaternion()
const _axis = new THREE.Vector3()

function alignToVelocity(camQuat: THREE.Quaternion, velocity: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _camRight.set(1, 0, 0).applyQuaternion(camQuat)
  _camUp.set(0, 1, 0).applyQuaternion(camQuat)
  _camFwd.set(0, 0, 1).applyQuaternion(camQuat)
  _proj.copy(velocity).addScaledVector(_camFwd, -velocity.dot(_camFwd))
  if (_proj.lengthSq() < 1e-8) {
    out.copy(camQuat)
    return out
  }
  _proj.normalize()
  const angle = Math.atan2(_proj.dot(_camRight), _proj.dot(_camUp))
  _axis.set(0, 0, 1)
  _alignQ.setFromAxisAngle(_axis, -angle)
  out.copy(camQuat).multiply(_alignQ)
  return out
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
    const white = new THREE.Color(1, 1, 1)
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, white)
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
  }

  begin(): void {
    this.mesh.count = 0
  }

  push(
    position: THREE.Vector3,
    width: number,
    height: number,
    color: THREE.Color,
    alpha: number,
    quat: THREE.Quaternion,
  ): void {
    if (this.mesh.count >= this.capacity) return
    const i = this.mesh.count
    this.dummy.position.copy(position)
    this.dummy.quaternion.copy(quat)
    this.dummy.scale.set(Math.max(0.001, width), Math.max(0.001, height), 1)
    this.dummy.updateMatrix()
    this.mesh.setMatrixAt(i, this.dummy.matrix)
    this.tint.copy(color).multiplyScalar(Math.max(0.45, alpha))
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
  private readonly pearlTex: THREE.CanvasTexture
  private readonly ringTex: THREE.CanvasTexture
  private readonly beads: SpriteCloud
  private readonly streaks: SpriteCloud
  private readonly streaksAlt: SpriteCloud
  private readonly stars: SpriteCloud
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
  private readonly sparkQuat = new THREE.Quaternion()
  private hasPalm = false
  private ready = false
  private ringGoal = 0
  private lastLaunch = -1000
  private nextGap = 0.35
  private colorCursor = 0
  private frameTimes: number[] = []

  constructor(canvas: HTMLCanvasElement, textures: FireworkTextures) {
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

    this.pearlTex = makePearlTexture()
    this.ringTex = makeRingTexture()

    const sparkCap = this.quality.mobile ? 900 : 1800
    this.beads = new SpriteCloud(this.pearlTex, 256)
    this.streaks = new SpriteCloud(textures.spark, sparkCap)
    this.streaksAlt = new SpriteCloud(textures.sparkAlt, Math.floor(sparkCap * 0.5))
    this.stars = new SpriteCloud(textures.star, this.quality.mobile ? 400 : 800)
    this.scene.add(this.beads.mesh, this.streaks.mesh, this.streaksAlt.mesh, this.stars.mesh)

    const ringMat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      color: 0xb6ffd4,
      toneMapped: false,
    })
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat)
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.pearlTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      color: 0x66ffb0,
      toneMapped: false,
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
      this.quality.bloomThreshold,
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
    this.pearlTex.dispose()
    this.ringTex.dispose()
    this.beads.dispose()
    this.streaks.dispose()
    this.streaksAlt.dispose()
    this.stars.dispose()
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
        this.dropBead(head, rocket.headColor, 0.05 + Math.random() * 0.012, 0.95 + Math.random() * 0.25)
      }
      this.dropBead(head, rocket.headColor, 0.062, 0.16)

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

  private explode(origin: THREE.Vector3, kind: BurstKind, count: number, scale: number): void {
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3().randomDirection()
      dir.z *= 0.55
      dir.normalize()
      const speed = (1.7 + Math.random() * 2.8) * scale
      const color = this.sparkColor(kind)
      const roll = Math.random()
      const kindName: Spark['kind'] = roll < 0.58 ? 'streak' : roll < 0.9 ? 'dot' : 'star'
      const length =
        kindName === 'streak' ? (0.14 + Math.random() * 0.2) * scale : kindName === 'star' ? (0.07 + Math.random() * 0.04) * scale : (0.038 + Math.random() * 0.022) * scale
      const width =
        kindName === 'streak' ? (0.024 + Math.random() * 0.016) * scale : length
      this.sparkList.push({
        pos: origin.clone().addScaledVector(dir, 0.03),
        vel: dir.multiplyScalar(speed),
        color,
        width,
        length,
        age: 0,
        life: kindName === 'streak' ? 0.85 + Math.random() * 0.7 : 0.7 + Math.random() * 0.7,
        kind: kindName,
      })
      this.sparkList[this.sparkList.length - 1]!.vel.y += 0.18
    }
    // A few tiny bright kernels, not a large glow ball.
    for (let i = 0; i < 6; i++) {
      this.sparkList.push({
        pos: origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, 0)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, 0),
        color: WHITE.clone().lerp(KIND_HEAD[kind], 0.2),
        width: 0.04 * scale,
        length: 0.04 * scale,
        age: 0,
        life: 0.22 + Math.random() * 0.12,
        kind: 'star',
      })
    }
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
    this.ringGlow.scale.setScalar(ringSize * 0.55)

    const ringMat = this.ring.material as THREE.MeshBasicMaterial
    const glowMat = this.ringGlow.material as THREE.MeshBasicMaterial
    const goal = this.hasPalm ? this.ringGoal : 0
    ringMat.opacity += (goal * 0.95 - ringMat.opacity) * Math.min(1, dt * 8)
    glowMat.opacity += (goal * 0.22 - glowMat.opacity) * Math.min(1, dt * 8)
    this.ring.visible = visible || ringMat.opacity > 0.02
    this.ringGlow.visible = this.ring.visible
  }

  private packSprites(camQuat: THREE.Quaternion): void {
    this.beads.begin()
    for (const bead of this.beadList) {
      const t = bead.age / bead.life
      const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - t, 0.55)
      this.beads.push(bead.pos, bead.size, bead.size, bead.color, alpha, camQuat)
    }
    this.beads.commit()

    this.streaks.begin()
    this.streaksAlt.begin()
    this.stars.begin()
    for (const spark of this.sparkList) {
      const t = spark.age / spark.life
      const fade = t < 0.12 ? 1 : Math.pow(1 - (t - 0.12) / 0.88, 1.05)
      const shrink = 1 - t * 0.2
      if (spark.kind === 'streak') {
        alignToVelocity(camQuat, spark.vel, this.sparkQuat)
        const cloud = (Math.floor(spark.length * 997) + Math.floor(spark.width * 911)) % 2 === 0 ? this.streaks : this.streaksAlt
        cloud.push(spark.pos, spark.width * shrink, spark.length * shrink, spark.color, fade, this.sparkQuat)
      } else {
        this.stars.push(spark.pos, spark.width * shrink, spark.length * shrink, spark.color, fade, camQuat)
      }
    }
    this.streaks.commit()
    this.streaksAlt.commit()
    this.stars.commit()
  }

  private adaptQuality(dt: number): void {
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 45) return
    if (this.frameTimes.length > 90) this.frameTimes.shift()
    const avg = this.frameTimes.reduce((s, n) => s + n, 0) / this.frameTimes.length
    if (avg > 0.028 && this.quality.burstCount > 90) {
      this.quality.burstCount = Math.max(90, Math.round(this.quality.burstCount * 0.82))
      this.quality.sideCount = Math.max(24, Math.round(this.quality.sideCount * 0.85))
    }
  }
}
