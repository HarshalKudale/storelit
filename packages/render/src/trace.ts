/// <reference path="./tracer-parts.d.ts" />
/**
 * Draws a film's set by following light: it bounces, falls off, and softens shadows with distance. Takes about a second
 * a frame and needs WebGPU, so it is for finished pictures. Works in a page, a worker, and Node with a WebGPU device.
 * Deterministic: samples are counted, never timed, and their randomness is seeded.
 */
import type { Film } from '@storelit/films'
import { loadDenoiser } from 'oidn-webgpu'
import * as THREE from 'three/webgpu'
import { PhysicalCamera } from 'three-gpu-pathtracer/src/objects/PhysicalCamera.js'
import { createAuxImageTarget } from 'three-gpu-pathtracer/src/webgpu/compute/targets.js'
import { UnpackAuxKernel } from 'three-gpu-pathtracer/src/webgpu/compute/UnpackAuxKernel.js'
import { type OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { develop } from './develop'
import { type Lamp, lensOf, TRACED, type Traced } from './lamps'
import { type Aspects, type Built, colourIn, createSets, type Posed, type ScreenPicture } from './sets'
import { Stopped } from './stopped'

export interface Tracer {
  /** `flat` films have no light to trace. */
  draw(
    film: Film,
    aspects: Aspects,
    time: number,
    size: { width: number; height: number; stop?: () => boolean; samples?: number },
    screens: Record<string, ScreenPicture>,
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
/** Path steps handed to the card at a time. More does not go faster. */
const BATCH = 8_000_000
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
  const lit = new Set<THREE.Material>(set.devices.map((d) => d.screen))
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
    // Only measures the room that a device takes.
    if (from.userData.solid && !from.visible) return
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
    for (const { lamp } of set.devices) {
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
    if (hidden.has(from)) to.matrix.premultiply(AWAY)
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
    to.color.copy(from.color)
    to.intensity = from.intensity && !hidden.has(from) ? traced.glow : 0
  }
  return changed
}

/** Every half precision number, as an ordinary one. */
const HALF = Float32Array.from({ length: 65536 }, (_, n) => THREE.DataUtils.fromHalfFloat(n))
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
  const camera = new PhysicalCamera()
  const tracer = new WebGPUPathTracer(renderer)
  Object.assign(tracer, {
    maxBounces: BOUNCES,
    maxSamples: samples,
    frameBudget: BATCH,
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
  /** Waits for the card. */
  async function read(from: GPUBuffer | GPUTexture, width: number, height: number) {
    const texture = 'createView' in from
    // Rows of a texture are copied in steps of 256 bytes.
    const row = texture ? Math.ceil((width * 8) / 256) * 256 : width * 16
    const buffer = device.createBuffer({ size: row * height, usage: 1 | 8 })
    const commands = device.createCommandEncoder()
    if (texture) commands.copyTextureToBuffer({ texture: from }, { buffer, bytesPerRow: row }, [width, height])
    else commands.copyBufferToBuffer(from, 0, buffer, 0, row * height)
    device.queue.submit([commands.finish()])
    await buffer.mapAsync(1)
    const mapped = buffer.getMappedRange()
    const out = new Float32Array(width * height * 4)
    if (texture) {
      const half = new Uint16Array(mapped)
      for (let y = 0, o = 0; y < height; y++)
        for (let x = (y * row) / 2, end = x + width * 4; x < end; x++) out[o++] = HALF[half[x]!]!
    } else out.set(new Float32Array(mapped))
    buffer.destroy()
    return out
  }

  return {
    lost: () => gone && !closed,
    async draw(film, aspects, time, { width, height, stop, samples: asked = samples }, screens) {
      tracer.maxSamples = asked
      const posed = sets.pose(film, aspects, time, width / height, screens)
      const { lens } = TRACED[film.stage.look as keyof typeof TRACED]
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
      for (let n = 1; !tap.color; n++) {
        if (gone) throw new Error('The graphics card stopped drawing.')
        if (stop?.()) throw new Stopped()
        tracer.renderSample()
        if (tracer.compiling) await new Promise((r) => setTimeout(r, 2))
        // Asking also waits for the card, so that work does not pile up.
        else if (n % 4 === 0) await tracer.getSampleCountsAsync()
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
      const [clean, raw, surface] = await Promise.all([
        read(output.data as GPUBuffer, width, height),
        read(backend.get(color).texture, width, height),
        read(backend.get(albedo).texture, width, height),
      ])
      // Only screens reflect no colour of their own: a pixel that is black here is all screen.
      const own = new Uint8Array(width * height)
      for (let p = 0, i = 0; p < own.length; p++, i += 4)
        own[p] = surface[i]! + surface[i + 1]! + surface[i + 2]! < 0.003 ? 1 : 0
      return new ImageData(develop(clean, raw, own), width, height)
    },
    dispose() {
      closed = true
      sets.clear()
      for (const m of staged?.made ?? []) m.dispose()
      denoiser.dispose()
      tracer.dispose()
      unpack.dispose()
      albedo.dispose()
      normal.dispose()
      renderer.dispose()
    },
  }
}
