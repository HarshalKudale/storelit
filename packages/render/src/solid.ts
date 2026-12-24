/**
 * Solid devices and the logo tile, built here from plain shapes, so that a screen takes the shape of any capture.
 * Kept apart from the package's index so that only the drawing thread loads three.js.
 */
import type { DeviceId, Pose } from '@storelit/schema'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { blankPicture, DROP } from './blank'
import { type DeviceSpec, SPECS } from './devices'
import type { Rect } from './geometry'
import { type Legend, legends, PAD, ROWS } from './legends'
import { pixelReader } from './pixels'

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
  /** For the editor: quicker and a little softer, and a screen without a capture asks for one. */
  draft?: boolean
  /** Only the capture, exactly where it is on the device. */
  bare?: boolean
  /** For a lit stage: the edge round the screen is real glass, and the back has cameras. */
  whole?: boolean
  /** For pictures that come close: letters on the keys, and ports. */
  detail?: boolean
}
/** A picture of the solid and where it goes, measured from the middle of the device seen from the front. */
export interface DrawnSolid {
  picture: OffscreenCanvas
  /** The part of `picture` that holds it. */
  source: Rect
  at: Rect
}
export type DrawSolid = (solid: Solid) => DrawnSolid | undefined

const TILE: DeviceSpec = { form: 'slab', depth: 0.2, round: 0.16, bezel: 0, body: '#ffffff', metal: 0 }
/** Distance of the eye, in lengths of the longer side. Closer exaggerates the perspective. */
const EYE = 3.1
const LARGEST = 4096
const KEPT = 16

function outline(w: number, h: number, radius: number) {
  const r = Math.max(0.01, Math.min(radius, w / 2, h / 2))
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2)
  s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false)
  s.lineTo(w / 2, h / 2 - r)
  s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false)
  s.lineTo(-w / 2 + r, h / 2)
  s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-w / 2, -h / 2 + r)
  s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}
/** A flat face whose picture runs from its upper left corner. */
function face(w: number, h: number, radius: number) {
  const g = new THREE.ShapeGeometry(outline(w, h, radius), 24)
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / w + 0.5
    uv[i * 2 + 1] = 0.5 - p.getY(i) / h
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** A strip rounded on one long side only: below for a notch, or for the foot of a front. */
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

type Add = (g: THREE.BufferGeometry, m: THREE.Material, place?: (o: THREE.Mesh) => void, edge?: boolean) => THREE.Mesh
/** The back of a phone or tablet: a panel, and cameras of our own drawing. */
function backOf(
  s: Solid,
  short: number,
  depth: number,
  radius: number,
  bevel: number,
  body: THREE.MeshStandardMaterial,
  light: THREE.Texture,
  add: Add,
) {
  const tablet = s.kind === 'ipad' || s.kind === 'android-tablet'
  const behind = -depth / 2
  const turned = (x: number, y: number, z: number) => (o: THREE.Mesh) => {
    o.rotation.y = Math.PI
    o.position.set(x, y, z)
  }
  const satin = new THREE.MeshPhysicalMaterial({
    color: body.color,
    roughness: 0.5,
    metalness: 0.1,
    clearcoat: 0.35,
    clearcoatRoughness: 0.35,
    envMap: light,
    envMapIntensity: 0.45,
  })
  const edge = bevel + short * 0.004
  add(face(s.w - edge * 2, s.h - edge * 2, radius - edge), satin, turned(0, 0, behind - short * 0.0006))
  const ring = new THREE.MeshStandardMaterial({ color: body.color, roughness: 0.25, metalness: 0.9, envMap: light })
  const lens = new THREE.MeshPhysicalMaterial({
    color: '#07080c',
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMap: light,
    envMapIntensity: 1.4,
  })
  const eye = (x: number, y: number, r: number, from: number) => {
    const high = short * 0.018
    const tube = new THREE.CylinderGeometry(r, r * 1.04, high, 64)
    add(tube, ring, (o) => {
      o.rotation.x = -Math.PI / 2
      o.position.set(x, y, from - high / 2)
    })
    add(new THREE.CircleGeometry(r * 0.84, 64), lens, turned(x, y, from - high - short * 0.0008))
    add(
      new THREE.CircleGeometry(r * 0.34, 48),
      new THREE.MeshStandardMaterial({ color: '#1b2233', roughness: 0.2, envMap: light }),
      turned(x, y, from - high - short * 0.0014),
    )
  }
  // Seen from the front, the back's left is on the right.
  const right = s.w / 2
  const top = s.h / 2
  if (tablet) return eye(right - short * 0.075, top - short * 0.075, short * 0.028, behind)
  if (s.kind === 'android-square') {
    // A bar across the whole back.
    const high = short * 0.03
    add(slab(s.w * 0.86, short * 0.2, high, short * 0.1, 0.3), ring, (o) =>
      o.position.set(0, top - short * 0.32, behind - high * 0.4),
    )
    for (const x of [0.26, 0.02]) eye(x * short, top - short * 0.32, short * 0.07, behind - high * 0.9)
    return eye(-0.24 * short, top - short * 0.32, short * 0.04, behind - high * 0.9)
  }
  if (s.kind === 'iphone-pro' || s.kind === 'iphone' || s.kind === 'iphone-notch') {
    const side = short * 0.44
    const high = short * 0.022
    const [cx, cy] = [right - short * 0.05 - side / 2, top - short * 0.05 - side / 2]
    add(slab(side, side, high, side * 0.27, 0.3), satin, (o) => o.position.set(cx, cy, behind - high * 0.4))
    const at = behind - high * 0.9
    const d = side * 0.22
    eye(cx + d, cy + d, side * 0.175, at)
    eye(cx + (s.kind === 'iphone-pro' ? d : -d), cy - d, side * 0.175, at)
    if (s.kind === 'iphone-pro') eye(cx - d, cy, side * 0.175, at)
    return
  }
  for (const y of s.kind === 'phone' ? [0.16] : [0.16, 0.36, 0.56])
    eye(right - short * 0.17, top - short * y, short * 0.075, behind)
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
  const lit = (color: THREE.ColorRepresentation, metal: number) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5 - metal * 0.2,
      metalness: metal,
      envMap: light,
      envMapIntensity: 0.62 + metal * 0.25,
    })

  const spec = s.kind === 'tile' ? TILE : SPECS[s.kind]
  const short = Math.min(s.w, s.h)
  const depth = spec.depth * short
  const bevel = depth * spec.round
  const body = lit(s.body, spec.metal)
  made.push(body)
  const add = (g: THREE.BufferGeometry, m: THREE.Material, place?: (o: THREE.Mesh) => void, edge = false) => {
    const mesh = new THREE.Mesh(g, m)
    place?.(mesh)
    device.add(mesh)
    made.push(g, m)
    if (!edge) return mesh
    // One of the shapes that the device consists of, rather than something on them.
    mesh.userData.solid = true
    mesh.updateMatrix()
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) hull.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrix))
    return mesh
  }
  const radius = spec.radius ? spec.radius * short : s.radius
  if (!s.bare) add(slab(s.w, s.h, depth, radius, spec.round), body, undefined, true)
  const front = depth / 2
  // Layers on the front, far enough apart not to flicker and too close to be seen.
  const step = Math.min(s.w, s.h) * 0.0005
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, above: number) =>
    add(g, m, (o) => o.position.set(x, y, front + above * step))
  const edge = s.kind === 'tile' ? bevel : s.bezel
  const w = s.w - edge * 2
  const h = s.h - edge * 2 - s.bar - s.chin
  const middle = (s.chin - s.bar) / 2
  if (s.bare) {
    // No device to fill up with bars, so it takes the capture's own shape in the same place.
    const own = s.image ? s.image.width / s.image.height : w / h
    const [cw, ch] = Math.abs(own / (w / h) - 1) > 0.02 ? [Math.min(w, h * own), Math.min(h, w / own)] : [w, h]
    // The corners that the device gave it, or on a square screen those of the theme.
    const corner = spec.form === 'slab' && s.kind !== 'window' ? Math.max(0, radius - edge) : s.radius
    const screen = add(
      face(cw, ch, Math.min(corner, Math.min(cw, ch) * 0.2)),
      picture(cw / ch),
      (o) => o.position.set(0, middle, front + 4 * step),
      true,
    )
    return { device, made, hull, back: -depth / 2, screen }
  }
  if (s.kind === 'imac') {
    // The coloured part below the screen belongs to the body, the pale edge only to the screen.
    const top = s.h - bevel * 2 - s.chin + edge * 0.6
    put(face(s.w - bevel * 2, s.h - bevel * 2, radius - bevel), flat(spec.glass!), 0, 0, 1)
    const low = s.h - bevel * 2 - top
    put(chin(s.w - bevel * 2, low, radius - bevel), body, 0, -s.h / 2 + bevel + low / 2, 2)
  } else if (s.kind !== 'tile')
    put(face(s.w - bevel * 2, s.h - bevel * 2, radius - bevel), flat(spec.glass ?? s.body), 0, 0, 1)
  const inner = s.kind === 'tile' || spec.form === 'slab' ? Math.max(0, radius - edge) : 0
  const screen = put(face(w, h, inner), picture(w / h), 0, middle, 4)
  if (s.bar)
    for (let i = 0; i < 3; i++)
      put(
        new THREE.CircleGeometry(s.bar * 0.15, 32),
        flat(s.dots),
        -s.w / 2 + s.bar * (0.6 + i * 0.5),
        s.h / 2 - s.bar / 2,
        4,
      )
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
    put(face(w, h, inner), glass, 0, middle, 7)
  }
  if (s.whole && spec.form === 'slab' && s.kind !== 'window') backOf(s, short, depth, radius, bevel, body, light, add)
  // Only an upright capture has a status bar with room for these.
  if (spec.cut && s.h > s.w * 1.5) {
    const top = middle + h / 2
    const black = flat('#050506')
    if (spec.cut === 'hole') put(new THREE.CircleGeometry(w * 0.024, 48), black, 0, top - w * 0.055, 5)
    else if (spec.cut === 'island') put(face(w * 0.29, w * 0.083, w * 0.0415), black, 0, top - w * 0.07, 5)
    else put(chin(w * 0.42, w * 0.075, w * 0.04), black, 0, top - w * 0.0375, 5)
  }
  if (spec.buttons) {
    const thick = depth * 0.3
    const button = (side: 1 | -1, from: number, long: number) => {
      const out = short * 0.009
      add(slab(out * 2, short * long, thick, thick * 0.2, 0.2), body, (o) =>
        o.position.set((side * s.w) / 2, s.h / 2 - short * (from + long / 2), 0),
      )
    }
    if (spec.buttons === 'both') {
      button(1, 0.52, 0.2)
      button(-1, 0.34, 0.07)
      button(-1, 0.48, 0.13)
      button(-1, 0.64, 0.13)
    } else {
      button(1, 0.36, 0.24)
      button(1, 0.68, 0.13)
    }
  }

  if (s.detail && spec.form === 'slab' && s.kind !== 'window') {
    // The lower edge of a phone or tablet: a port, and holes for sound on both sides of it.
    const dark = lit('#050506', 0)
    const under = (g: THREE.BufferGeometry, x: number) =>
      add(g, dark, (o) => {
        o.rotation.x = Math.PI / 2
        o.position.set(x, -s.h / 2 - step * 2.5, 0)
      })
    const tall = Math.min(depth * 0.36, short * 0.034)
    under(face(tall * 3, tall, tall / 2), 0)
    for (const side of [-1, 1])
      for (let n = 0; n < 5; n++) under(new THREE.CircleGeometry(tall * 0.24, 20), side * tall * (3.4 + n * 0.85))
  }

  if (spec.form === 'laptop' && spec.keys) {
    const { keys } = spec
    // The lower half, opened so far that the keys show a little when the screen faces the viewer.
    const long = Math.min(s.h, s.w * 0.68)
    const thick = depth * 1.35
    const low = new THREE.Object3D()
    low.rotation.x = -(Math.PI / 180) * 70
    const down = new THREE.Vector3(0, -1, 0).applyEuler(low.rotation)
    const up = new THREE.Vector3(0, 0, 1).applyEuler(low.rotation)
    low.position.set(0, -s.h / 2, 0).addScaledVector(down, long / 2 + depth * 0.4)
    low.position.addScaledVector(up, -thick / 2)
    low.updateMatrix()
    const on = (o: THREE.Object3D, x: number, y: number, z: number) => {
      o.position.set(x, y, z).applyMatrix4(low.matrix)
      o.rotation.copy(low.rotation)
    }
    add(slab(s.w, long, thick, radius, 0.3), body, (o) => on(o, 0, 0, 0), true)
    const top = thick / 2
    const lift = step * 1.5
    // The hinge between the halves.
    add(slab(s.w * 0.8, depth * 0.9, depth * 0.9, depth * 0.2, 0.2), lit('#0d0e10', 0.2), (o) =>
      o.position.set(0, -s.h / 2, 0),
    )
    const kw = s.w * (keys.numbers ? 0.92 : keys.speakers ? 0.8 : 0.86)
    const kh = long * 0.45
    const ky = long * 0.2
    const gap = s.w * 0.0065
    const row = kh / 5.6
    if (keys.well)
      add(face(kw + gap * 3, kh + gap * 3, gap * 1.5), lit(keys.well, 0.1), (o) => on(o, 0, ky, top + lift))
    if (keys.speakers)
      for (const side of [-1, 1])
        add(face(s.w * 0.045, kh * 0.96, gap), lit(new THREE.Color(s.body).multiplyScalar(0.62), 0.3), (o) =>
          on(o, side * (kw / 2 + s.w * 0.052), ky, top + lift),
        )
    const at: [x: number, y: number, w: number, h: number][] = []
    const printed: Legend[] = []
    const main = keys.numbers ? kw * 0.79 : kw
    const line = (left: number, wide: number, y: number, h: number, parts: number[], text: readonly string[]) => {
      const sum = parts.reduce((a, b) => a + b, 0)
      let x = left
      for (const [n, part] of parts.entries()) {
        const width = (wide * part) / sum
        at.push([x + width / 2, y, width - gap, h - gap])
        if (text[n])
          printed.push({ text: text[n], x: x + width / 2, y, size: row * (text[n].length > 1 ? 0.13 : 0.27) })
        x += width
      }
    }
    const some = (n: number) => Array.from({ length: n }, () => 1)
    const rows = [
      some(14),
      [...some(13), 1.6],
      [1.6, ...some(13)],
      [1.9, ...some(11), 1.9],
      [2.4, ...some(10), 2.4],
      [1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1, 1],
    ]
    let y = ky + kh / 2
    rows.forEach((parts, i) => {
      const h = i === 0 ? row * 0.6 : row
      line(-kw / 2, main, y - h / 2, h, parts, ROWS[i]!)
      if (keys.numbers) line(-kw / 2 + main + kw * 0.02, kw * 0.19, y - h / 2, h, some(4), PAD[i]!)
      y -= h
    })
    const cap = slab(1, 1, 1, 0.12, 0.01)
    const grid = new THREE.InstancedMesh(cap, lit(keys.color, 0), at.length)
    const m = new THREE.Matrix4()
    at.forEach(([x, ky, width, height], i) => {
      m.makeScale(width, height, thick * 0.14).setPosition(x, ky, top + thick * 0.06)
      grid.setMatrixAt(i, m)
    })
    on(grid, 0, 0, 0)
    device.add(grid)
    made.push(cap, grid.material as THREE.Material, grid)
    if (s.detail) {
      const key = new THREE.Color(keys.color)
      const print = lit(key.r + key.g + key.b > 1.2 ? '#17181a' : '#d9dadc', 0)
      add(legends(printed), print, (o) => on(o, 0, 0, top + thick * 0.13 + step * 0.6))
      const dark = lit('#050506', 0)
      const tall = thick * 0.27
      const port = (side: 1 | -1, y: number, long: number) => {
        const g = face(long, tall, tall / 2)
        g.rotateZ(Math.PI / 2)
        g.rotateY((side * Math.PI) / 2)
        add(g, dark, (o) => on(o, side * (s.w / 2 + step * 2), y, 0))
      }
      port(-1, long * 0.34, tall * 3)
      port(-1, long * 0.25, tall * 3)
      port(1, long * 0.34, tall * 3)
      port(1, long * 0.27, tall)
    }
    const pad = new THREE.Color(s.body).multiplyScalar(0.84)
    const px = keys.numbers ? -kw * 0.105 : 0
    const ph = long * 0.34
    add(face(s.w * keys.pad, ph, short * 0.018), lit(pad, spec.metal * 0.6), (o) =>
      on(o, px, -long / 2 + ph / 2 + long * 0.045, top + lift),
    )
  }
  if (spec.form === 'monitor') {
    const all = s.kind === 'imac'
    const drop = s.w * (all ? 0.1 : 0.13)
    const neck = s.w * (all ? 0.22 : 0.14)
    const foot = s.w * (all ? 0.24 : 0.3)
    const behind = -depth / 2 - depth * 0.35
    add(
      slab(neck, s.h * 0.4 + drop, depth * 0.6, neck * 0.05, 0.2),
      body,
      (o) => o.position.set(0, -s.h * 0.3 - drop / 2, behind),
      true,
    )
    add(
      slab(foot, s.w * 0.18, s.w * 0.012, s.w * 0.012, 0.25),
      body,
      (o) => {
        o.rotation.x = -Math.PI / 2
        o.position.set(0, -s.h / 2 - drop, behind + s.w * (all ? 0.075 : 0.03))
      },
      true,
    )
  }
  // Seen from the front, the front face lies in the plane of the picture, at its own size.
  return { device, made, hull, back: -depth / 2, screen }
}

/** One drawing context, kept between pictures. Drawing returns undefined where the browser has no WebGL. */
export function solidDrawer(): DrawSolid {
  let gl: { renderer: THREE.WebGLRenderer; light: THREE.Texture; canvas: OffscreenCanvas } | undefined
  let tries = 0
  const textures = new Map<string, THREE.Texture>()
  const names = new WeakMap<ImageBitmap | OffscreenCanvas, number>()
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
  /** The capture, whole, on a face of the given shape. Where the shapes differ, dark bars fill the rest. */
  function textureOf(image: ImageBitmap | OffscreenCanvas, aspect: number, renderer: THREE.WebGLRenderer) {
    if (!names.has(image)) names.set(image, named++)
    const bars = Math.abs(image.width / image.height / aspect - 1) > 0.02
    const key = `${names.get(image)}/${bars ? aspect.toFixed(3) : ''}`
    const found = textures.get(key)
    textures.delete(key)
    // Drawn onto a canvas first: browsers differ in how they treat see-through bitmaps.
    const limit = Math.min(1, renderer.capabilities.maxTextureSize / Math.max(image.width, image.height))
    const make = () => {
      const iw = image.width * limit
      const ih = image.height * limit
      const w = bars ? Math.max(iw, ih * aspect) : iw
      const c = new OffscreenCanvas(Math.round(w), Math.round(bars ? w / aspect : ih))
      // Kept in ordinary memory: some cards start drawing before a picture has arrived from another canvas on the card.
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      if (bars) {
        ctx.fillStyle = '#0b0c0e'
        ctx.fillRect(0, 0, c.width, c.height)
      }
      ctx.drawImage(image, (c.width - iw) / 2, (c.height - ih) / 2, iw, ih)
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
    const { device, made, hull, back } = buildSolid(s, light, (aspect) => {
      const image = s.image ?? (s.draft ? blankPicture(aspect, DROP.screenshot) : undefined)
      return image
        ? new THREE.MeshBasicMaterial({
            map: textureOf(image, aspect, renderer),
            toneMapped: false,
            transparent: s.kind === 'tile',
          })
        : new THREE.MeshBasicMaterial({ color: '#c9cad0', toneMapped: false })
    })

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
