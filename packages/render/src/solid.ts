/**
 * Solid devices and the logo tile. Real devices are 3D models that keep their own shape, whatever is on their screen. The
 * glass and the screen on them are ours, and so are the Android tablet, the browser window and the tile.
 * Kept apart from the package's index so that only the drawing thread loads three.js.
 */
import { type DeviceId, type Pose, stripOf } from '@storelit/schema'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type DeviceSpec, SPECS } from './devices'
import type { Rect } from './geometry'
import { type MadeOf, type ModelId, modelOf, shapeOfModel } from './models'
import { pixelReader } from './pixels'
import { paintWhole, wholeOn } from './whole'

/** Everything in pixels of the picture being drawn, measured on the device seen from the front. */
export interface Solid {
  kind: DeviceId | 'tile'
  w: number
  h: number
  pose: Pose
  radius: number
  /** Edge around the capture, and the window's bar above it. */
  bezel: number
  bar: number
  /** Extra edge below the capture. */
  chin: number
  body: string
  dots: string
  image?: ImageBitmap
  /** Quicker and a little softer, for the screen. */
  draft?: boolean
  /** Only the capture, exactly where it is on the device. */
  bare?: boolean
  /** For a lit stage: the edge round the screen is real glass. */
  whole?: boolean
}
/** A picture of the solid and where it goes, measured from the middle of the device seen from the front. */
export interface DrawnSolid {
  picture: OffscreenCanvas
  /** The part of `picture` that holds it. */
  source: Rect
  at: Rect
}
export type DrawSolid = (solid: Solid) => DrawnSolid | undefined

const TILE: DeviceSpec = { form: 'slab', body: '#ffffff', metal: 0, drawn: { depth: 0.2, round: 0.16, bezel: 0 } }
/** Distance of the eye, in lengths of the longer side. Closer exaggerates the perspective. */
const EYE = 3.1
const LARGEST = 4096
/** Of what is never drawn. */
const ROOM = new THREE.MeshBasicMaterial()
const KEPT = 16

/** `below` is the radius of the lower corners, where they have one of their own. */
function outline(w: number, h: number, radius: number, below = radius) {
  const [r, q] = [radius, below].map((v) => Math.max(0.01, Math.min(v, w / 2, h / 2))) as [number, number]
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + q, -h / 2)
  s.lineTo(w / 2 - q, -h / 2)
  s.absarc(w / 2 - q, -h / 2 + q, q, -Math.PI / 2, 0, false)
  s.lineTo(w / 2, h / 2 - r)
  s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false)
  s.lineTo(-w / 2 + r, h / 2)
  s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-w / 2, -h / 2 + q)
  s.absarc(-w / 2 + q, -h / 2 + q, q, Math.PI, Math.PI * 1.5, false)
  return s
}
/** A flat face whose picture runs from its upper left corner. */
function face(w: number, h: number, radius: number, below?: number) {
  const g = new THREE.ShapeGeometry(outline(w, h, radius, below), 24)
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / w + 0.5
    uv[i * 2 + 1] = 0.5 - p.getY(i) / h
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** The same on a front that bends back at its sides. `at` gives how far back it is at a distance from the middle. */
function bent(w: number, h: number, radius: number, knots: number[], at: (x: number) => number) {
  const r = Math.max(0.01, Math.min(radius, w / 2, h / 2))
  const half = w / 2
  const right = Array.from({ length: 17 }, (_, i) => half - r + r * Math.sin((i / 16) * (Math.PI / 2)))
  for (const x of knots) if (x > 0 && x < half) right.push(x)
  right.sort((a, b) => a - b)
  const xs = [...right.map((x) => -x).reverse(), ...right].filter((x, i, all) => !i || x - all[i - 1]! > w * 1e-6)
  const place: number[] = []
  const uv: number[] = []
  const index: number[] = []
  xs.forEach((x, i) => {
    const in_ = Math.max(0, Math.abs(x) - (half - r))
    const y = h / 2 - r + Math.sqrt(Math.max(0, r * r - in_ * in_))
    for (const side of [y, -y]) {
      place.push(x, side, at(Math.abs(x)))
      uv.push(x / w + 0.5, 0.5 - side / h)
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(place), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
/** Lays a flat shape on its side, its top to the left, with its picture still upright. */
function laid(g: THREE.BufferGeometry, w: number, h: number) {
  g.rotateZ(Math.PI / 2)
  const p = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, 0.5 - p.getY(i) / h)
  return g
}

/** A strip rounded on one long side only, for a notch. */
function chin(w: number, h: number, radius: number) {
  const r = Math.max(0.01, Math.min(radius, w / 2, h))
  const s = new THREE.Shape()
  s.moveTo(-w / 2, h / 2)
  s.lineTo(-w / 2, -h / 2 + r)
  s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false)
  s.lineTo(w / 2 - r, -h / 2)
  s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false)
  s.lineTo(w / 2, h / 2)
  return new THREE.ShapeGeometry(s, 24)
}

/** A slab with rounded edges, its middle at the origin. */
function slab(w: number, h: number, depth: number, radius: number, round: number) {
  const b = depth * round
  const cut = new THREE.ExtrudeGeometry(outline(w - b * 2, h - b * 2, radius - b), {
    depth: depth - b * 2,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 6,
    curveSegments: 24,
  })
  // Shared corners let the light run smoothly round the edge.
  cut.deleteAttribute('uv')
  cut.deleteAttribute('normal')
  const g = mergeVertices(cut, depth * 0.001)
  cut.dispose()
  g.computeVertexNormals()
  g.translate(0, 0, -depth / 2 + b)
  return g
}

/** How far the front of a model lies back at a distance from its middle, and where that changes. */
function bendOf(bend: readonly (readonly [number, number])[], half: number) {
  const at = (x: number) => {
    const from = half - x
    const next = bend.findIndex(([edge]) => edge > from)
    if (next < 0) return 0
    const [x1, z1] = bend[next]!
    if (!next) return z1
    const [x0, z0] = bend[next - 1]!
    return z0 + ((z1 - z0) * (from - x0)) / (x1 - x0)
  }
  return { at, knots: bend.map(([edge]) => half - edge) }
}

/** Builds the thing with its screen facing +z. `hull` finds its edges; `made` is thrown away after drawing. */
export function buildSolid(s: Solid, light: THREE.Texture, picture: (aspect: number) => THREE.Material) {
  const device = new THREE.Group()
  const made: { dispose(): void }[] = []
  const hull: THREE.Vector3[] = []
  const flat = (color: string) =>
    s.whole
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0, envMap: light, envMapIntensity: 1 })
      : new THREE.MeshBasicMaterial({ color, toneMapped: false })
  const lit = (color: THREE.ColorRepresentation, metal: number, rough = 0.5 - metal * 0.2) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: metal,
      envMap: light,
      envMapIntensity: 0.62 + metal * 0.25,
    })
  /** Painted glass or enamel, as backs are. */
  const satin = (color: THREE.ColorRepresentation) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.55,
      metalness: 0.15,
      clearcoat: 0.2,
      clearcoatRoughness: 0.4,
      envMap: light,
      envMapIntensity: 0.5,
    })
  const lens = () =>
    new THREE.MeshPhysicalMaterial({
      color: '#07080c',
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMap: light,
      envMapIntensity: 0.2,
    })

  const spec = s.kind === 'tile' ? TILE : SPECS[s.kind]
  const shape = shapeOfModel(s.kind)
  const short = Math.min(s.w, s.h)
  const add = (g: THREE.BufferGeometry, m: THREE.Material, place?: (o: THREE.Mesh) => void) => {
    const mesh = new THREE.Mesh(g, m)
    place?.(mesh)
    device.add(mesh)
    made.push(g, m)
    return mesh
  }
  /** One of the shapes that the device consists of, rather than something on them. */
  const solid = (g: THREE.BufferGeometry, m: THREE.Material, place?: (o: THREE.Mesh) => void) => {
    const mesh = add(g, m, place)
    mesh.userData.solid = true
    mesh.updateMatrix()
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) hull.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrix))
    return mesh
  }
  // Layers on the front, far enough apart not to flicker and too close to be seen.
  const step = short * 0.0005

  let depth: number
  /** The screen's middle and size, and the radius of its corners. */
  let screenAt: { x: number; y: number; z: number; w: number; h: number; radius: number; below?: number }
  /** A flat shape on the front, as wide and high as the picture shows it. */
  let plate = (w: number, h: number, radius: number, below?: number): THREE.BufferGeometry => face(w, h, radius, below)
  if (shape) {
    // Held upright, whatever way the capture is turned.
    const turned = spec.form === 'slab' && s.w > s.h
    const [w, h, deep] = shape.size
    const k = (turned ? s.h : s.w) / w
    const [side, above, below] = shape.edge
    depth = deep * k
    const corner = shape.corner ?? 0
    const screen = { w: (w - side * 2) * k, h: (h - above - below) * k, y: ((below - above) / 2) * k }
    screenAt = {
      ...(turned ? { x: -screen.y, y: 0, w: screen.h, h: screen.w } : { x: 0, y: screen.y, w: screen.w, h: screen.h }),
      z: depth / 2 - (shape.sunk ?? 0) * k,
      radius: (shape.round?.[0] ?? Math.max(0, corner - side)) * k,
      below: shape.round && shape.round[1] * k,
    }
    const { at, knots } = bendOf(shape.bend ?? [], w / 2)
    plate = (w, h, radius, below) => {
      const [across, up] = turned ? [h, w] : [w, h]
      const g = shape.bend
        ? bent(
            across,
            up,
            radius,
            knots.map((x) => x * k),
            (x) => at(x / k) * k,
          )
        : face(across, up, radius, below)
      return turned ? laid(g, w, h) : g
    }
    if (!s.bare) {
      const { parts, hulls } = modelOf(s.kind as ModelId)
      const place = new THREE.Matrix4()
        .makeRotationZ(turned ? Math.PI / 2 : 0)
        .scale(new THREE.Vector3(k, k, k))
        .setPosition(0, 0, depth / 2)
      const tone = new THREE.Color(s.body)
      const { r, g, b } = tone
      const keys = new THREE.Color(spec.keys)
      const looks: Record<MadeOf, () => THREE.Material> = {
        // Blasted metal: it catches light in broad, soft bands.
        body: () => lit(tone, spec.metal, 0.5),
        back: () => satin(tone),
        // Strips for the aerials are a little lighter or darker than the metal.
        seam: () => lit(tone.clone().lerp(new THREE.Color(r + g + b > 1 ? '#000000' : '#ffffff'), 0.09), 0.2, 0.6),
        ring: () => lit(tone, 0.9, 0.25),
        lens,
        // The coat on a lens, which shines violet and blue.
        coat: () => lit('#20204a', 0.7, 0.1),
        iris: () => lit('#15161b', 0.3, 0.45),
        flash: () => lit('#b9b6ae', 0.1, 0.35),
        lamp: () => lit('#e8c37a', 0, 0.5),
        dark: () => lit('#0a0a0c', 0, 0.6),
        chrome: () => lit('#c2c5ca', 1, 0.2),
        front: () => flat(spec.glass ?? s.body),
        key: () => lit(keys, 0),
        print: () => lit(keys.r + keys.g + keys.b > 1.2 ? '#17181a' : '#d9dadc', 0),
        well: () => lit(tone.clone().multiplyScalar(0.3), 0.1),
      }
      const materials = new Map<MadeOf, THREE.Material>()
      for (const { of, geometry, matrix } of parts) {
        const material = materials.get(of) ?? looks[of]()
        // Some files have faces that look inwards.
        material.side = THREE.DoubleSide
        if (!materials.has(of)) made.push(material)
        materials.set(of, material)
        const mesh = new THREE.Mesh(geometry, material)
        mesh.applyMatrix4(place.clone().multiply(matrix))
        device.add(mesh)
      }
      for (const { geometry, points, matrix } of hulls) {
        const at = place.clone().multiply(matrix)
        for (const p of points) hull.push(p.clone().applyMatrix4(at))
        // Stands for the piece where somebody asks what is in the way of what. Never drawn.
        const room = new THREE.Mesh(geometry, ROOM)
        room.applyMatrix4(at)
        room.visible = false
        room.userData.solid = true
        device.add(room)
      }
      // Our own glass: over the whole front of a phone or tablet, hiding the file's own notch, or behind the screen.
      const black = flat(spec.glass ?? s.body)
      const rim = (shape.rim ?? 0) * 2 * k
      const more = [0, 1].map((i) => ((shape.gap?.[i] ?? 0) + (shape.sunk ? 3 : 1)) * 2 * k)
      if (spec.form === 'slab')
        add(plate(s.w - rim, s.h - rim, corner * k - rim / 2), black, (o) => o.position.set(0, 0, depth / 2 + step))
      else
        add(face(screenAt.w + more[0]!, screenAt.h + more[1]!, 0), black, (o) =>
          o.position.set(screenAt.x, screenAt.y, screenAt.z + step),
        )
    }
  } else {
    const { depth: deep, round, radius: own } = spec.drawn!
    depth = deep * short
    const bevel = depth * round
    const radius = own ? own * short : s.radius
    const edge = s.kind === 'tile' ? bevel : s.bezel
    screenAt = {
      x: 0,
      y: (s.chin - s.bar) / 2,
      z: depth / 2,
      w: s.w - edge * 2,
      h: s.h - edge * 2 - s.bar - s.chin,
      // The corners that the device gave it, or on a square screen those of the theme.
      radius: s.kind === 'window' ? (s.bare ? s.radius : 0) : Math.max(0, radius - edge),
    }
    if (!s.bare) {
      const body = lit(s.body, spec.metal)
      solid(slab(s.w, s.h, depth, radius, round), body)
      if (s.kind !== 'tile')
        add(face(s.w - bevel * 2, s.h - bevel * 2, radius - bevel), flat(spec.glass ?? s.body), (o) =>
          o.position.set(0, 0, depth / 2 + step),
        )
      if (s.bar)
        for (let i = 0; i < 3; i++)
          add(new THREE.CircleGeometry(s.bar * 0.15, 32), flat(s.dots), (o) =>
            o.position.set(-s.w / 2 + s.bar * (0.6 + i * 0.5), s.h / 2 - s.bar / 2, depth / 2 + 4 * step),
          )
      if (s.kind === 'android-tablet') {
        // Its back: a panel with one camera.
        const behind = -depth / 2
        const turned = (x: number, y: number, z: number) => (o: THREE.Mesh) => {
          o.rotation.y = Math.PI
          o.position.set(x, y, z)
        }
        const edge = bevel + short * 0.004
        const [x, y] = [s.w / 2 - short * 0.075, s.h / 2 - short * 0.075]
        const r = short * 0.028
        const high = short * 0.018
        add(face(s.w - edge * 2, s.h - edge * 2, radius - edge), satin(s.body), turned(0, 0, behind - short * 0.0006))
        add(new THREE.CylinderGeometry(r, r * 1.04, high, 64), lit(s.body, 0.9, 0.25), (o) => {
          o.rotation.x = -Math.PI / 2
          o.position.set(x, y, behind - high / 2)
        })
        add(new THREE.CircleGeometry(r * 0.84, 64), lens(), turned(x, y, behind - high - short * 0.0008))
        add(
          new THREE.CircleGeometry(r * 0.34, 48),
          lit('#1b2233', 0, 0.2),
          turned(x, y, behind - high - short * 0.0014),
        )
      }
    }
  }

  const { x, y, z, w, h } = screenAt
  const strip = s.kind === 'tile' ? 0 : stripOf(s.kind)
  const on = (above: number) => (o: THREE.Mesh) => o.position.set(x, y, z + above * step)
  if (s.bare) {
    // No device to fill up with bars, so it takes the capture's own shape in the same place.
    const all = { x: 0, y: 0, w, h }
    const own = s.image ? wholeOn(s.image.width, s.image.height, all, strip) : all
    const { w: cw, h: ch } = Math.min(own.w / w, own.h / h) < 0.98 ? own : all
    // On a square screen the corners are the theme's.
    const corner = Math.min(screenAt.radius || (spec.form === 'slab' ? 0 : s.radius), Math.min(cw, ch) * 0.2)
    const screen = solid(face(cw, ch, corner), picture(cw / ch), (o) => {
      on(4)(o)
      // Down to where the camera leaves room for it.
      if (ch < h) o.position.y += h / 2 - own.y - ch / 2
    })
    return { device, made, hull, back: -depth / 2, screen }
  }
  const screen = add(plate(w, h, screenAt.radius, screenAt.below), picture(w / h), on(4))
  if (s.whole && s.kind !== 'window') {
    // Glass over the picture: it adds what it reflects and takes nothing away.
    const glass = new THREE.MeshStandardMaterial({
      color: '#000000',
      roughness: 0.08,
      envMap: light,
      envMapIntensity: 1,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    glass.name = 'glass'
    // It is added to finished colours, where a little light is already a lot. However bright the reflection, the
    // capture stays readable: it never adds more than about an eighth.
    glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight = outgoingLight / (1.0 + outgoingLight / 0.014);\n#include <opaque_fragment>',
      )
    }
    add(plate(w, h, screenAt.radius, screenAt.below), glass, on(7))
  }
  // Beside these a Mac has its menu bar. On a phone only an upright capture has a status bar with room for them.
  if (shape?.cut && spec.cut && (strip || s.h > s.w * 1.5)) {
    const k = s.w / shape.size[0]
    const [wide, high, below] = shape.cut.map((v) => v * k) as [number, number, number]
    const middle = y + h / 2 - below
    const place = (o: THREE.Mesh) => o.position.set(0, middle, z + 5 * step)
    const black = flat('#050506')
    add(spec.cut === 'notch' ? chin(wide, high, high * 0.55) : face(wide, high, Math.min(wide, high) / 2), black, place)
  } else if (spec.cut && s.h > s.w * 1.5) {
    const top = y + h / 2
    const black = flat('#050506')
    const over = (from: number) => (o: THREE.Mesh) => o.position.set(0, top - w * from, z + 5 * step)
    if (spec.cut === 'hole') add(new THREE.CircleGeometry(w * 0.024, 48), black, over(0.055))
    else if (spec.cut === 'island') add(face(w * 0.29, w * 0.083, w * 0.0415), black, over(0.07))
    else add(chin(w * 0.42, w * 0.075, w * 0.04), black, over(0.0375))
  }
  // Seen from the front, the front face lies in the plane of the picture, at its own size.
  return { device, made, hull, back: -depth / 2, screen }
}

/** One drawing context, kept between pictures. Drawing returns undefined where the browser has no WebGL. */
export function solidDrawer(): DrawSolid {
  let gl: { renderer: THREE.WebGLRenderer; light: THREE.Texture; canvas: OffscreenCanvas } | undefined
  let tries = 0
  const textures = new Map<string, THREE.Texture>()
  const names = new WeakMap<ImageBitmap, number>()
  let named = 0
  const read = pixelReader()

  function start() {
    if (gl && !gl.renderer.getContext().isContextLost()) return gl
    gl = undefined
    textures.clear()
    if (tries++ > 2) return undefined
    try {
      const canvas = new OffscreenCanvas(16, 16)
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
      renderer.setClearColor(0, 0)
      const maker = new THREE.PMREMGenerator(renderer)
      const light = maker.fromScene(new RoomEnvironment(), 0.04).texture
      maker.dispose()
      tries = 0
      gl = { renderer, light, canvas }
    } catch {
      return undefined
    }
    return gl
  }
  /** The capture, whole, on a face of the given shape. */
  function textureOf(image: ImageBitmap, aspect: number, strip: number, renderer: THREE.WebGLRenderer) {
    if (!names.has(image)) names.set(image, named++)
    const key = `${names.get(image)}/${aspect.toFixed(3)}/${strip.toFixed(3)}`
    const found = textures.get(key)
    textures.delete(key)
    // Drawn onto a canvas first: browsers differ in how they treat see-through bitmaps.
    const limit = Math.min(1, renderer.capabilities.maxTextureSize / Math.max(image.width, image.height))
    const make = () => {
      const w = Math.max(image.width, (image.height * aspect) / (1 - strip)) * limit
      const c = new OffscreenCanvas(Math.round(w), Math.round(w / aspect))
      // Kept in ordinary memory: some cards start drawing before a picture has arrived from another canvas on the card.
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      paintWhole(ctx, image, { x: 0, y: 0, w: c.width, h: c.height }, strip)
      const t = new THREE.Texture(c)
      t.flipY = false
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = renderer.capabilities.getMaxAnisotropy()
      t.needsUpdate = true
      return t
    }
    const texture = found ?? make()
    textures.set(key, texture)
    for (const [id, old] of textures) {
      if (textures.size <= KEPT) break
      old.dispose()
      textures.delete(id)
    }
    return texture
  }

  const draw: DrawSolid = (s) => {
    const on = start()
    if (!on) return undefined
    const { renderer, light, canvas } = on
    // The capture's own colours: no light falls on it.
    const { device, made, hull, back } = buildSolid(s, light, (aspect) =>
      s.image
        ? new THREE.MeshBasicMaterial({
            map: textureOf(s.image, aspect, s.kind === 'tile' ? 0 : stripOf(s.kind), renderer),
            toneMapped: false,
            transparent: s.kind === 'tile',
          })
        : new THREE.MeshBasicMaterial({ color: '#c9cad0', toneMapped: false }),
    )

    const rad = Math.PI / 180
    device.rotation.set(-s.pose.pitch * rad, s.pose.yaw * rad, s.pose.spin * rad, 'XYZ')
    device.position.z = back
    device.updateMatrixWorld()
    const eye = EYE * Math.max(s.w, s.h)
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    let near = Infinity
    let far = 0
    const p = new THREE.Vector3()
    for (const point of hull) {
      p.copy(point).applyMatrix4(device.matrixWorld)
      const k = eye / (eye - p.z)
      x0 = Math.min(x0, p.x * k)
      x1 = Math.max(x1, p.x * k)
      y0 = Math.min(y0, -p.y * k)
      y1 = Math.max(y1, -p.y * k)
      near = Math.min(near, eye - p.z)
      far = Math.max(far, eye - p.z)
    }
    // Whole pixels around the solid. Files get it drawn at twice the size, so small print stays legible when tilted.
    // Room for the edge's smoothing and for buttons.
    const spare = 1 + s.w * 0.012
    const at: Rect = { x: Math.floor(x0 - spare), y: Math.floor(y0 - spare), w: 0, h: 0 }
    at.w = Math.ceil(x1 + spare) - at.x
    at.h = Math.ceil(y1 + spare) - at.y
    const fine = Math.min(s.draft ? 1 : 2, LARGEST / at.w, LARGEST / at.h)
    const W = Math.max(1, Math.round(at.w * fine))
    const H = Math.max(1, Math.round(at.h * fine))
    const grown = canvas.width < W || canvas.height < H
    if (grown) renderer.setSize(Math.max(canvas.width, W), Math.max(canvas.height, H), false)
    renderer.setViewport(0, 0, W, H)

    const camera = new THREE.PerspectiveCamera()
    camera.position.z = eye
    const n = near * 0.9
    camera.projectionMatrix.makePerspective(
      (at.x * n) / eye,
      ((at.x + at.w) * n) / eye,
      (-at.y * n) / eye,
      (-(at.y + at.h) * n) / eye,
      n,
      far * 1.1,
    )
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight('#ffffff', 1)
    sun.position.set(-0.7, 0.7, 1)
    scene.add(device, sun)
    // The first drawing at a new size can have slightly other edges than the ones after it.
    if (grown) renderer.render(scene, camera)
    renderer.render(scene, camera)
    const picture = read(renderer, W, H)
    for (const m of made) m.dispose()
    return { picture, source: { x: 0, y: 0, w: W, h: H }, at }
  }
  return draw
}
