/// <reference path="./tracer-parts.d.ts" />
/**
 * Draws a film's set by following light: it bounces, falls off, and softens shadows with distance. Takes about a second
 * a frame and needs WebGPU, so it is for finished pictures. Works in a page, a worker, and Node with a WebGPU device.
 * Deterministic: samples are counted, never timed, and their randomness is seeded.
 */
import { colourIn, type Film } from '@storelit/films'
import { loadDenoiser } from 'oidn-webgpu'
import * as THREE from 'three/webgpu'
import { PhysicalCamera } from 'three-gpu-pathtracer/src/objects/PhysicalCamera.js'
import { createAuxImageTarget } from 'three-gpu-pathtracer/src/webgpu/compute/targets.js'
import { UnpackAuxKernel } from 'three-gpu-pathtracer/src/webgpu/compute/UnpackAuxKernel.js'
import { type OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { createDeveloper } from './develop'
import { type Lamp, lensOf, TRACED, type Traced } from './lamps'
import { type Aspects, type Built, createSets, type Posed, type Screens } from './sets'
import { Stopped } from './stopped'

export interface Tracer {
  /** `flat` films have no light to trace. */
  draw(
    film: Film,
    aspects: Aspects,
    time: number,
    /** `stop` is asked again and again, with the part of the light that was followed, 0 to 1. True ends it. */
    size: { width: number; height: number; stop?: (part: number) => boolean; samples?: number },
    screens: Screens,
  ): Promise<ImageData>
  lost(): boolean
  dispose(): void
}
export interface TracerOptions {
  /** The noise remover's weights, `packages/render/weights/rt_hdr_alb_nrm.tza`. */
  weights: ArrayBuffer
  /** Paths followed for each pixel. */
  samples?: number
}
/** Enough for the noise remover to match a picture of 1024 (measured 2026-12-22). */
const SAMPLES = 32
const BOUNCES = 6
/**
 * `steps` takes all paths one step further at a time, `whole` follows each path to its end in one go. How much the card
 * gets at a time, and after how many such pieces it is asked how far it is: more does not go faster.
 */
const WAYS = {
  steps: { megakernel: false, batch: 8_000_000, ask: 4 },
  whole: { megakernel: true, batch: 1_000_000, ask: 8 },
}
/** Looks where most light is soon lost in the dark. `whole` is faster there, and slower in a bright set. */
const DIM = new Set<string>(['dark', 'glow', 'black'])
type Way = (typeof WAYS)[keyof typeof WAYS]
/** Where a device that a shot hides waits, below the floor and out of every lamp's reach. */
const AWAY = new THREE.Matrix4().makeTranslation(0, -400, 0)

/** Collects what the noise remover needs, in place of the library's own that runs at the pace of a display. */
class Tap extends THREE.EventDispatcher {
  useAuxiliaryBuffers = true
  complete = false
  running = false
  texture = null
  color?: THREE.Texture
  aux?: THREE.Texture
  init() {}
  reset() {
    this.color = undefined
  }
  update(color: THREE.Texture, aux: THREE.Texture) {
    Object.assign(this, { color, aux })
    return null
  }
}

interface Pair {
  from: THREE.Mesh
  to: THREE.Mesh
  /** Which copy, where one mesh stands for many. */
  copy?: number
}
interface Staged {
  set: Built
  scene: THREE.Scene
  pairs: Pair[]
  screens: Map<THREE.Material, { from: THREE.MeshBasicMaterial; to: THREE.MeshPhysicalMaterial }>
  glows: { from: THREE.RectAreaLight; to: THREE.RectAreaLight }[]
  traced: Traced
  made: { dispose(): void }[]
}

const UP = new THREE.Vector3(0, 1, 0)
/** `turn` goes round the set, in radians. */
function lampOf(
  { at, to, power, size, cone = 30, tint = 0 }: Lamp,
  film: Film,
  mid: THREE.Vector3,
  unit: number,
  turn: number,
) {
  const side = film.stage.light[0] < 0 ? -1 : 1
  const place = ([x, y, z]: readonly [number, number, number]) =>
    new THREE.Vector3(x * side, y, z).applyAxisAngle(UP, turn).multiplyScalar(unit).add(mid)
  const [a, b] = [place(at), place(to)]
  const colour = new THREE.Color('#ffffff').lerp(new THREE.Color(film.theme.accent), tint)
  if (typeof size !== 'number') {
    const panel = new THREE.RectAreaLight(colour, power, size[0] * unit, size[1] * unit)
    panel.position.copy(a)
    panel.lookAt(b)
    panel.visibleToCameraRays = false
    return panel
  }
  const spot = new THREE.SpotLight(colour, power * a.distanceToSquared(b), 0, (cone * Math.PI) / 180, 1, 2)
  spot.position.copy(a)
  spot.target.position.copy(b)
  spot.radius = (size * unit) / 2
  spot.visibleToCameraRays = false
  return spot
}

/** The set again, with materials and lamps that light can be followed through. */
function stage(set: Built, film: Film): Staged {
  const traced = TRACED[film.stage.look as keyof typeof TRACED]
  const scene = new THREE.Scene()
  const pairs: Pair[] = []
  const screens: Staged['screens'] = new Map()
  const made: Staged['made'] = []
  const known = new Map<THREE.Material, THREE.MeshPhysicalMaterial>()
  const all = set.devices.flatMap((d) => d.screens)
  const lit = new Set<THREE.Material>(all.map((s) => s.material))
  /** What is only there while a screen is on. It may come later. */
  const switched = new Set(all.flatMap((s) => [...s.parts, ...(s.dark ?? [])]))
  const again = (m: THREE.Material, ground: boolean) => {
    const found = known.get(m)
    if (found) return found
    const to = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
    if (m instanceof THREE.MeshBasicMaterial && lit.has(m)) {
      // A screen only shines. A lamp mirrored in its glass would hide the capture.
      to.setValues({ color: '#000000', specularIntensity: 0, emissive: '#ffffff' })
      screens.set(m, { from: m, to })
    } else if (m instanceof THREE.MeshStandardMaterial) {
      const { color, roughness, metalness, vertexColors } = m
      to.setValues({ color, roughness, metalness, vertexColors })
      if (m instanceof THREE.MeshPhysicalMaterial)
        to.setValues({ clearcoat: m.clearcoat, clearcoatRoughness: m.clearcoatRoughness })
      const { surface } = m.userData
      if (surface) {
        const { map, roughnessMap, bumpMap, bumpScale } = m
        if (map) to.setValues({ map, roughnessMap, bumpScale, ...(bumpMap ? { bumpMap } : {}) })
        to.setValues({ specularIntensity: surface === 'matte' ? 0.3 : 1 })
      } else if (ground) {
        const floor = roughness < 0.7
        // Without light from all around, a backdrop that shines at all shows where it is.
        to.setValues({
          roughness: floor ? traced.floor : 1,
          specularIntensity: floor ? (traced.fill ? 1 : 0.45) : traced.fill ? 0.1 : 0,
        })
      }
    } else if (m instanceof THREE.MeshBasicMaterial) to.setValues({ color: m.color, roughness: 0.15 })
    known.set(m, to)
    made.push(to)
    return to
  }
  set.scene.updateMatrixWorld(true)
  set.scene.traverse((from) => {
    if (!(from instanceof THREE.Mesh) || from.material.name === 'glass') return
    // Only measures a device: the room it takes, or where its screen is.
    if (!from.visible && !switched.has(from)) return
    const material = again(from.material, set.ground.includes(from))
    const copies = from instanceof THREE.InstancedMesh ? from.count : 1
    for (let copy = 0; copy < copies; copy++) {
      const to = new THREE.Mesh(from.geometry, material)
      to.matrixAutoUpdate = false
      scene.add(to)
      pairs.push({ from, to, copy: from instanceof THREE.InstancedMesh ? copy : undefined })
    }
  })

  // Lamps stand by where devices rest, so they stay put while devices move.
  const box = new THREE.Box3()
  for (const p of set.outlines.get('all')!) box.expandByPoint(new THREE.Vector3(...p))
  const mid = box.getCenter(new THREE.Vector3())
  const unit = box.getSize(new THREE.Vector3()).length() / 2
  const turn = traced.follows ? (film.shots[0]!.from.yaw * Math.PI) / 180 : 0
  for (const lamp of traced.lamps) {
    const light = lampOf(lamp, film, mid, unit, turn)
    scene.add(light)
    if (light instanceof THREE.SpotLight) scene.add(light.target)
  }
  // The backdrop's own lamp hangs near it, behind everything that stands. It is as strong as the colour needs, so that
  // a pale backdrop does not burn out and a dark one does not vanish.
  const { halo, sun } = traced
  if (sun && set.sun) {
    const { from, to } = set.sun
    const light = new THREE.SpotLight(sun.colour, sun.power * from.distanceToSquared(to), 0, 0.4, 0.25, 2)
    light.position.copy(from)
    light.target.position.copy(to)
    light.radius = (sun.size * unit) / 2
    light.visibleToCameraRays = false
    scene.add(light, light.target)
  }
  const wall = new THREE.Color(colourIn(film, film.stage.wall?.color ?? film.stage.sky))
  // By its strongest part as well: a bright blue looks dark to the usual sum, and would be lit until it is lavender.
  const sum = wall.r * 0.2126 + wall.g * 0.7152 + wall.b * 0.0722
  const pale = Math.max(0.02, sum, Math.max(wall.r, wall.g, wall.b) * 0.6)
  const side = film.stage.light[0] < 0 ? -1 : 1
  const target = new THREE.Vector3(mid.x - side * unit * 0.5, mid.y + unit * 0.3, set.behind)
  const from = target.clone().add(new THREE.Vector3(-side * unit * 0.4, unit * 2.6, Math.max(1.2, -set.behind * 0.45)))
  const glow = new THREE.SpotLight(
    new THREE.Color('#ffffff').lerp(new THREE.Color(film.theme.accent), halo.tint),
    // A surface sends back its colour times what falls on it, divided by pi.
    Math.min(halo.most ?? 14, (halo.light * Math.PI) / pale) * from.distanceToSquared(target),
    0,
    (halo.cone * Math.PI) / 180,
    1,
    2,
  )
  glow.position.copy(from)
  glow.target.position.copy(target)
  glow.radius = unit * 0.2
  glow.visibleToCameraRays = false
  scene.add(glow, glow.target)
  const glows: Staged['glows'] = []
  if (traced.glow)
    for (const { lamp } of all) {
      if (!lamp) continue
      const to = new THREE.RectAreaLight('#000000', 0, lamp.width, lamp.height)
      to.visibleToCameraRays = false
      scene.add(to)
      glows.push({ from: lamp, to })
    }
  scene.background = new THREE.Color(colourIn(film, film.stage.sky))
    .lerp(new THREE.Color('#ffffff'), traced.white ?? 0)
    .multiplyScalar(traced.fill)
  scene.environment = null
  return { set, scene, pairs, screens, glows, traced, made }
}

/** Brings everything to where the set is now. */
function follow({ set, pairs, screens, glows, traced }: Staged) {
  set.scene.updateMatrixWorld(true)
  const hidden = new Set<THREE.Object3D>()
  for (const { group } of set.devices) if (!group.visible) group.traverse((o) => hidden.add(o))
  const one = new THREE.Matrix4()
  for (const { from, to, copy } of pairs) {
    to.matrix.copy(from.matrixWorld)
    if (copy !== undefined) {
      ;(from as THREE.InstancedMesh).getMatrixAt(copy, one)
      to.matrix.multiply(one)
    }
    if (hidden.has(from) || !from.visible) to.matrix.premultiply(AWAY)
  }
  let changed = false
  for (const { from, to } of screens.values()) {
    // Without a picture a screen shows its plain colour.
    if (to.emissiveMap === from.map && to.emissive.equals(from.color)) continue
    to.emissiveMap = from.map
    to.emissive.copy(from.color)
    to.needsUpdate = true
    changed = true
  }
  const size = new THREE.Vector3()
  for (const { from, to } of glows) {
    from.matrixWorld.decompose(to.position, to.quaternion, size)
    Object.assign(to, { width: from.width, height: from.height })
    to.color.copy(from.color)
    to.intensity = from.intensity && !hidden.has(from) ? traced.glow : 0
  }
  return changed
}

export async function createTracer({ weights, samples = SAMPLES }: TracerOptions): Promise<Tracer> {
  const canvas = new OffscreenCanvas(16, 16)
  const renderer = new THREE.WebGPURenderer({
    canvas: canvas as unknown as NonNullable<ConstructorParameters<typeof THREE.WebGPURenderer>[0]>['canvas'],
    antialias: false,
    powerPreference: 'high-performance',
  })
  await renderer.init()
  const backend = renderer.backend as unknown as {
    isWebGPUBackend?: boolean
    device: GPUDevice
    get(t: THREE.Texture): { texture: GPUTexture }
  }
  if (!backend.isWebGPUBackend) {
    renderer.dispose()
    throw new Error('Traced light needs WebGPU, which this browser or graphics card does not offer.')
  }
  const { device } = backend
  let gone = false
  let closed = false
  device.lost.then(() => {
    gone = true
  })
  renderer.toneMapping = THREE.NoToneMapping
  const denoiser = await loadDenoiser(weights, { device, hdr: true })
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  const tap = new Tap()
  const unpack = new UnpackAuxKernel().setWorkgroupSize(8, 8, 1)
  const [albedo, normal] = [createAuxImageTarget('albedo'), createAuxImageTarget('normal')]
  const developer = createDeveloper(device)
  const camera = new PhysicalCamera()
  const tracer = new WebGPUPathTracer(renderer)
  Object.assign(tracer, {
    // All that serves an interactive view and goes by the clock.
    adaptiveFrameBudget: false,
    dynamicLowRes: false,
    fadeDuration: 0,
    renderDelay: 0,
    minSamples: 0,
    renderToCanvas: false,
    synchronizeRenderSize: false,
  })
  tracer.setDenoiser(tap as unknown as OIDNDenoiser)
  let staged: Staged | undefined
  let way: Way | undefined

  function take(next: Way) {
    if (next === way) return next
    way = next
    // The library keeps this switch to itself, so its version is fixed in package.json.
    ;(tracer as unknown as { useMegakernel(on: boolean): void }).useMegakernel(way.megakernel)
    // Switching brings back the library's own settings.
    tracer.maxBounces = BOUNCES
    tracer.frameBudget = way.batch
    return way
  }

  function aim({ camera: from, distance }: Posed, width: number, height: number, lens: number) {
    camera.position.copy(from.position)
    camera.quaternion.copy(from.quaternion)
    const e = from.projectionMatrix.elements
    camera.fov = (2 * Math.atan(1 / e[5]!) * 180) / Math.PI
    camera.aspect = width / height
    camera.near = from.near
    camera.setViewOffset(width, height, (e[8]! * width) / 2, (-e[9]! * height) / 2, width, height)
    camera.focusDistance = distance
    camera.bokehSize = lens * distance * 1000
    camera.updateMatrixWorld(true)
  }

  return {
    lost: () => gone && !closed,
    async draw(film, aspects, time, { width, height, stop, samples: asked = samples }, screens) {
      const { look } = film.stage
      const { lens } = TRACED[look as keyof typeof TRACED]
      const { ask } = take(DIM.has(look) ? WAYS.whole : WAYS.steps)
      tracer.maxSamples = asked
      const posed = sets.pose(film, aspects, time, width / height, screens)
      aim(posed, width, height, posed.blur === undefined ? lens : lensOf(posed.blur))
      if (staged?.set !== posed.set) {
        for (const m of staged?.made ?? []) m.dispose()
        staged = stage(posed.set, film)
        follow(staged)
        await tracer.setScene(staged.scene, camera)
        tracer.setSize(width, height)
      } else {
        if (follow(staged)) tracer.updateMaterials()
        tracer.setSize(width, height)
        tracer.updateTransforms()
        if (staged.glows.length) tracer.updateLights()
        tracer.updateCamera()
      }
      tap.color = undefined
      let part = 0
      for (let n = 1; !tap.color; n++) {
        if (gone) throw new Error('The graphics card stopped drawing.')
        if (stop?.(part)) throw new Stopped()
        tracer.renderSample()
        if (tracer.compiling) await new Promise((r) => setTimeout(r, 2))
        // Asking also waits for the card, so that work does not pile up.
        else if (n % ask === 0) part = Math.min(1, (await tracer.getSampleCountsAsync()).avg / asked)
      }
      const { color, aux } = tap
      for (const t of [albedo, normal]) {
        t.setSize(width, height, 1)
        renderer.initTexture(t)
      }
      Object.assign(unpack, { auxTarget: aux, albedoTarget: albedo, normalTarget: normal })
      renderer.compute(unpack.kernel, unpack.getDispatchSize(width, height))
      const onCard = (t: THREE.Texture) => ({ data: backend.get(t).texture, width, height })
      const { output } = await denoiser.denoise(
        { color: onCard(color), albedo: onCard(albedo), normal: onCard(normal) },
        { priority: 'throughput' },
      )
      return developer.develop({
        clean: output.data as GPUBuffer,
        raw: backend.get(color).texture,
        surface: backend.get(albedo).texture,
      })
    },
    dispose() {
      closed = true
      sets.clear()
      for (const m of staged?.made ?? []) m.dispose()
      denoiser.dispose()
      tracer.dispose()
      unpack.dispose()
      developer.dispose()
      albedo.dispose()
      normal.dispose()
      renderer.dispose()
    },
  }
}
