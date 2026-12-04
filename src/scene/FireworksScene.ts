import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {
  ApplyForce,
  BatchedRenderer,
  Bezier,
  ColorOverLife,
  ConeEmitter,
  ConstantValue,
  Gradient,
  HemisphereEmitter,
  IntervalValue,
  ParticleSystem,
  PiecewiseBezier,
  RenderMode,
  SizeOverLife,
  SpeedOverLife,
  SphereEmitter,
  Vector3 as QVector3,
  Vector4,
  type ColorGenerator,
  type GeneratorMemory,
} from 'three.quarks'
import { isMobileDevice } from '../support'
import type { Vec3 } from '../types'

class PaletteColor implements ColorGenerator {
  type = 'value' as const
  private readonly colors: Vector4[]
  constructor(colors: Vector4[]) {
    this.colors = colors
  }
  startGen(_memory: GeneratorMemory): void {}
  genColor(_memory: GeneratorMemory, color: Vector4): Vector4 {
    const src = this.colors[Math.floor(Math.random() * this.colors.length)] ?? this.colors[0]
    if (!src) return color.set(1, 1, 1, 1)
    return color.copy(src)
  }
  toJSON() {
    return { type: 'value' as const, method: 'palette' }
  }
  clone() {
    return new PaletteColor(this.colors.map((c) => c.clone()))
  }
}

const PALETTE = [
  new Vector4(0.2, 1.0, 0.48, 1), // emerald
  new Vector4(1.0, 0.82, 0.22, 1), // gold
  new Vector4(0.28, 0.95, 1.0, 1), // cyan
  new Vector4(1.0, 0.28, 0.72, 1), // magenta
  new Vector4(0.76, 0.48, 1.0, 1), // lilac
  new Vector4(1.0, 0.95, 0.7, 1), // warm highlight
]

export type FireworksQuality = {
  mobile: boolean
  fountainRate: number
  sparkRate: number
  trailRate: number
  burstCount: number
  bloomStrength: number
  bloomRadius: number
  pixelRatio: number
}

function defaultQuality(): FireworksQuality {
  const mobile = isMobileDevice()
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return {
    mobile,
    fountainRate: mobile ? 42 : 90,
    sparkRate: mobile ? 18 : 40,
    trailRate: mobile ? 0 : 22,
    burstCount: mobile ? 70 : 130,
    bloomStrength: mobile ? 1.15 : 1.55,
    bloomRadius: mobile ? 0.42 : 0.62,
    pixelRatio: Math.min(dpr, mobile ? 1.35 : 1.75),
  }
}

function makeSparkTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) return new THREE.CanvasTexture(canvas)
  const glow = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.12, 'rgba(255,248,230,0.95)')
  glow.addColorStop(0.32, 'rgba(255,210,120,0.5)')
  glow.addColorStop(0.62, 'rgba(80,255,160,0.16)')
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function fadeGradient(): Gradient {
  return new Gradient(
    [
      [new QVector3(1, 1, 1), 0],
      [new QVector3(1, 0.92, 0.7), 0.35],
      [new QVector3(0.55, 0.25, 0.12), 1],
    ],
    [
      [1, 0],
      [0.9, 0.4],
      [0, 1],
    ],
  )
}

function sizeCurve(peak: number): PiecewiseBezier {
  return new PiecewiseBezier([[new Bezier(0.15, peak, peak, 0), 0]])
}

export class FireworksScene {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  readonly quality: FireworksQuality

  private readonly scene = new THREE.Scene()
  private readonly batch = new BatchedRenderer()
  private readonly texture: THREE.CanvasTexture
  private readonly fountainRate: ConstantValue
  private readonly sparkRate: ConstantValue
  private readonly trailRate: ConstantValue
  private readonly fountain: ParticleSystem
  private readonly sparks: ParticleSystem
  private readonly bursts: ParticleSystem
  private readonly trails: ParticleSystem | null
  private readonly systems: ParticleSystem[]
  private readonly bloomPass: UnrealBloomPass
  private readonly composer: EffectComposer
  private readonly blitScene = new THREE.Scene()
  private readonly blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly blitMaterial: THREE.MeshBasicMaterial
  private readonly ring: THREE.Mesh
  private readonly clock = new THREE.Clock()
  private palm = new THREE.Vector3()
  private hasPalm = false
  private emitting = false
  private ringGoal = 0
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

    this.texture = makeSparkTexture()
    this.scene.add(this.batch)

    this.fountainRate = new ConstantValue(0)
    this.sparkRate = new ConstantValue(0)
    this.trailRate = new ConstantValue(0)

    this.fountain = this.createFountain()
    this.sparks = this.createSparks()
    this.bursts = this.createBursts()
    this.trails = this.quality.trailRate > 0 ? this.createTrails() : null
    this.systems = [this.fountain, this.sparks, this.bursts]
    if (this.trails) this.systems.push(this.trails)
    for (const system of this.systems) {
      this.batch.addSystem(system)
      this.scene.add(system.emitter)
    }

    const coneAxis = new THREE.Vector3(0, 0.42, 1).normalize()
    const coneQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), coneAxis)
    this.fountain.emitter.quaternion.copy(coneQuat)
    this.sparks.emitter.quaternion.copy(coneQuat)
    if (this.trails) this.trails.emitter.quaternion.copy(coneQuat)

    const ringGeom = new THREE.RingGeometry(0.07, 0.09, 48)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8cffc0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    this.ring = new THREE.Mesh(ringGeom, ringMat)
    this.scene.add(this.ring)

    this.composer = new EffectComposer(this.renderer)
    this.composer.renderToScreen = false
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      this.quality.bloomStrength,
      this.quality.bloomRadius,
      0.14,
    )
    this.composer.addPass(this.bloomPass)

    this.blitMaterial = new THREE.MeshBasicMaterial({
      map: this.composer.readBuffer.texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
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
    this.ringGoal = visible ? (this.emitting ? 0.85 : 0.35) : 0
  }

  setEmitting(on: boolean): void {
    this.emitting = on
    this.fountainRate.value = on ? this.quality.fountainRate : 0
    this.sparkRate.value = on ? this.quality.sparkRate : 0
    this.trailRate.value = on && this.trails ? this.quality.trailRate : 0
  }

  triggerBurst(): void {
    if (!this.emitting) return
    this.bursts.restart()
  }

  update(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.adaptQuality(dt)

    const origin = this.hasPalm ? this.palm : null
    if (origin) {
      this.fountain.emitter.position.copy(origin)
      this.sparks.emitter.position.copy(origin)
      if (this.trails) this.trails.emitter.position.copy(origin)
      this.bursts.emitter.position.set(origin.x, origin.y + 0.18, origin.z + 0.08)
      this.ring.position.copy(origin)
    }

    const ringMat = this.ring.material as THREE.MeshBasicMaterial
    ringMat.opacity += (this.ringGoal - ringMat.opacity) * 0.12
    const pulse = 1 + Math.sin(this.clock.elapsedTime * 4.2) * 0.06
    this.ring.scale.setScalar(this.hasPalm ? pulse : 1)
    this.ring.visible = ringMat.opacity > 0.02

    this.batch.update(dt)
    this.composer.render()
    this.blitMaterial.map = this.composer.readBuffer.texture
    this.renderer.setRenderTarget(null)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.clear()
    this.renderer.render(this.blitScene, this.blitCamera)
  }

  dispose(): void {
    for (const system of this.systems) {
      this.batch.deleteSystem(system)
      system.dispose()
    }
    this.composer.dispose()
    this.renderer.dispose()
    this.texture.dispose()
    this.ring.geometry.dispose()
    ;(this.ring.material as THREE.Material).dispose()
    this.blitMaterial.dispose()
  }

  private adaptQuality(dt: number): void {
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 45) return
    if (this.frameTimes.length > 90) this.frameTimes.shift()
    const avg = this.frameTimes.reduce((s, n) => s + n, 0) / this.frameTimes.length
    if (avg > 0.028 && this.quality.fountainRate > 28) {
      this.quality.fountainRate = Math.max(28, Math.round(this.quality.fountainRate * 0.82))
      this.quality.sparkRate = Math.max(10, Math.round(this.quality.sparkRate * 0.82))
      this.quality.trailRate = Math.max(0, Math.round(this.quality.trailRate * 0.7))
      this.quality.burstCount = Math.max(48, Math.round(this.quality.burstCount * 0.85))
      if (this.emitting) {
        this.fountainRate.value = this.quality.fountainRate
        this.sparkRate.value = this.quality.sparkRate
        this.trailRate.value = this.quality.trailRate
      }
    }
  }

  private sharedMaterial(): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  }

  private createFountain(): ParticleSystem {
    return new ParticleSystem({
      duration: 8,
      looping: true,
      prewarm: false,
      worldSpace: true,
      shape: new ConeEmitter({ radius: 0.03, arc: Math.PI * 2, angle: Math.PI / 7 }),
      startLife: new IntervalValue(0.7, 1.25),
      startSpeed: new IntervalValue(0.9, 2.05),
      startSize: new IntervalValue(0.05, 0.11),
      startColor: new PaletteColor(PALETTE),
      emissionOverTime: this.fountainRate,
      material: this.sharedMaterial(),
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(sizeCurve(1.15)),
        new ColorOverLife(fadeGradient()),
        new SpeedOverLife(new PiecewiseBezier([[new Bezier(1, 0.85, 0.55, 0.25), 0]])),
        new ApplyForce(new QVector3(0, -1, 0), new ConstantValue(1.35)),
      ],
    })
  }

  private createSparks(): ParticleSystem {
    return new ParticleSystem({
      duration: 8,
      looping: true,
      worldSpace: true,
      shape: new ConeEmitter({ radius: 0.015, angle: Math.PI / 5 }),
      startLife: new IntervalValue(0.35, 0.7),
      startSpeed: new IntervalValue(1.6, 3.1),
      startSize: new IntervalValue(0.02, 0.05),
      startColor: new PaletteColor([
        PALETTE[1] ?? new Vector4(1, 0.82, 0.22, 1),
        PALETTE[5] ?? new Vector4(1, 0.95, 0.7, 1),
        PALETTE[0] ?? new Vector4(0.2, 1, 0.48, 1),
      ]),
      emissionOverTime: this.sparkRate,
      material: this.sharedMaterial(),
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(sizeCurve(0.9)),
        new ColorOverLife(fadeGradient()),
        new ApplyForce(new QVector3(0, -1, 0), new ConstantValue(0.6)),
      ],
    })
  }

  private createBursts(): ParticleSystem {
    return new ParticleSystem({
      duration: 0.8,
      looping: false,
      worldSpace: true,
      shape: new SphereEmitter({ radius: 0.04, thickness: 1 }),
      startLife: new IntervalValue(0.7, 1.45),
      startSpeed: new IntervalValue(1.4, 3.35),
      startSize: new IntervalValue(0.045, 0.1),
      startColor: new PaletteColor(PALETTE),
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [
        {
          time: 0,
          count: new ConstantValue(this.quality.burstCount),
          cycle: 1,
          interval: 0.2,
          probability: 1,
        },
      ],
      material: this.sharedMaterial(),
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(sizeCurve(1.25)),
        new ColorOverLife(fadeGradient()),
        new SpeedOverLife(new PiecewiseBezier([[new Bezier(1, 0.75, 0.4, 0.15), 0]])),
        new ApplyForce(new QVector3(0, -1, 0), new ConstantValue(2.4)),
      ],
    })
  }

  private createTrails(): ParticleSystem {
    return new ParticleSystem({
      duration: 8,
      looping: true,
      worldSpace: true,
      shape: new HemisphereEmitter({ radius: 0.02 }),
      startLife: new IntervalValue(0.4, 0.75),
      startSpeed: new IntervalValue(1.1, 2.2),
      startSize: new IntervalValue(0.018, 0.04),
      startLength: new IntervalValue(0.08, 0.18),
      startColor: new PaletteColor(PALETTE),
      emissionOverTime: this.trailRate,
      material: this.sharedMaterial(),
      renderMode: RenderMode.Trail,
      behaviors: [
        new ColorOverLife(fadeGradient()),
        new ApplyForce(new QVector3(0, -1, 0), new ConstantValue(1.1)),
      ],
    })
  }
}
