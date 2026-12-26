/**
 * Solid devices and the logo tile. Real devices are 3D models that keep their own shape, whatever is on their screen. The
 * glass and the screen on them are ours, and so are the Android tablet, the browser window and the tile.
 * Kept apart from the package's index so that only the drawing thread loads three.js.
 */
import {
  type DeviceId,
  type DeviceRecord,
  type Fit,
  foldingOf,
  foldOf,
  hingeOf,
  isWindow,
  type Pose,
  recordOf,
  SIDES,
  type Side,
  shapeOf,
  stands,
  stripOf,
} from '@storelit/schema'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { blankPicture, DROP } from './blank'
import { BENDS, type Folded, foldedAt, lyingAt, STRIPS, stripAt } from './fold'
import type { Rect } from './geometry'
import { type MadeOf, modelOf, shapeOfModel } from './models'
import { pixelReader } from './pixels'
import { canvasFor, paintPicture, pictureOf, wholeOn } from './whole'

/** Everything in pixels of the picture being drawn, measured on the device seen from the front. */
export interface Solid {
  kind: DeviceId | 'tile'
  w: number
  h: number
  pose: Pose
  /** Of a folding phone: how far it is open, in degrees. Shut or flat when absent. */
  fold?: number
  /**
   * It opens in one movement from shut to flat, as in mockups and films, and has both of its screens. Without it only the
   * screen of its `kind` is there and faces front, as stores want it.
   */
  swings?: boolean
  /** It will be opened or closed later on, with `bend`. */
  bends?: boolean
  radius: number
  /** Edge around the capture, and the window's bar above it. */
  bezel: number
  bar: number
  /** Extra edge below the capture. */
  chin: number
  body: string
  dots: string
  image?: ImageBitmap
  /** How it lies on a screen of another shape, where someone said so. */
  fit?: Fit
  /** For the editor: quicker and a little softer, and a screen without a capture asks for one. */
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

const TILE: Pick<DeviceRecord, 'look' | 'drawn'> = {
  look: { body: '#ffffff', metal: 0 },
  drawn: { depth: 0.2, round: 0.16, bezel: 0 },
}
/** Distance of the eye, in lengths of the longer side. Closer exaggerates the perspective. */
const EYE = 3.1
const LARGEST = 4096
/** Of what is never drawn. */
const ROOM = new THREE.MeshBasicMaterial()
const KEPT = 16

/** A rectangle with round corners: upper right, upper left, lower left, lower right. */
function rounded(w: number, h: number, corners: readonly [number, number, number, number]) {
  const [a, b, c, d] = corners.map((v) => Math.max(0.01, Math.min(v, w / 2, h / 2))) as [number, number, number, number]
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + c, -h / 2)
  s.lineTo(w / 2 - d, -h / 2)
  s.absarc(w / 2 - d, -h / 2 + d, d, -Math.PI / 2, 0, false)
  s.lineTo(w / 2, h / 2 - a)
  s.absarc(w / 2 - a, h / 2 - a, a, 0, Math.PI / 2, false)
  s.lineTo(-w / 2 + b, h / 2)
  s.absarc(-w / 2 + b, h / 2 - b, b, Math.PI / 2, Math.PI, false)
  s.lineTo(-w / 2, -h / 2 + c)
  s.absarc(-w / 2 + c, -h / 2 + c, c, Math.PI, Math.PI * 1.5, false)
  return s
}
/** `below` is the radius of the lower corners, where they have one of their own. */
const outline = (w: number, h: number, radius: number, below = radius) => rounded(w, h, [radius, radius, below, below])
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

/** The same colour, darker. */
function deepOf(tone: THREE.Color) {
  const { h, s, l } = tone.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace)
  return new THREE.Color().setHSL(h, s * 0.9, l * 0.6, THREE.SRGBColorSpace)
}

/** One of a device's screens. Only a folding phone has two. */
export interface ScreenOn {
  side?: Side
  /** Where it is, and how large. On a folding phone a flat plate in its place, which is never drawn. */
  plate: THREE.Mesh
  /** Width / height. */
  aspect: number
  /** What is seen of it only while it is on. Below that a folding phone has dark glass. */
  parts: THREE.Object3D[]
  /** What is seen in its place while it is off. */
  dark?: THREE.Object3D[]
}
/** Switches the screens of a folding phone. One that is off is in nobody's way. */
export function switched({ plate, parts, dark = [] }: Pick<ScreenOn, 'plate' | 'parts' | 'dark'>, on: boolean) {
  for (const part of parts) part.visible = on
  for (const part of dark) part.visible = !on
  plate.layers.mask = on ? 1 : 0
}
interface Made {
  device: THREE.Group
  made: { dispose(): void }[]
  hull: THREE.Vector3[]
  back: number
  screens: ScreenOn[]
  bend?: (fold: number, pitch: number) => void
  /** Of a folding phone that is so far open: the middle of its free edge, and of its hinge. */
  edges?: (fold: number, pitch: number) => Edges
}
export interface Edges {
  free: THREE.Vector3
  hinge: THREE.Vector3
}
/** Turns a built solid the way it is seen in a picture. Tells how far away the eye is, on the z axis. */
export function turnedTo(s: Pick<Solid, 'w' | 'h' | 'pose'>, device: THREE.Object3D, back: number) {
  const rad = Math.PI / 180
  device.rotation.set(-s.pose.pitch * rad, s.pose.yaw * rad, s.pose.spin * rad, 'XYZ')
  device.position.z = back
  device.updateMatrixWorld()
  return EYE * Math.max(s.w, s.h)
}

/**
 * Builds the thing with its screen facing +z. `hull` finds its edges; `made` is thrown away after drawing. `picture` gives
 * what is on each screen. Of the two of a folding phone the one of its `kind` is on, until `switched`. `bend` opens such a
 * phone as far as asked for, on its back or not, and changes `hull`.
 */
export function buildSolid(
  s: Solid,
  light: THREE.Texture,
  picture: (aspect: number, side?: Side) => THREE.Material,
): Made {
  const device = new THREE.Group()
  const made: { dispose(): void }[] = []
  const hull: THREE.Vector3[] = []
  const flat = (color: string) =>
    s.whole
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0, envMap: light, envMapIntensity: 1 })
      : new THREE.MeshBasicMaterial({ color, toneMapped: false })
  const lit = (
    color: THREE.ColorRepresentation,
    metal: number,
    rough = 0.5 - metal * 0.2,
    shine = 0.62 + metal * 0.25,
  ) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: metal,
      envMap: light,
      envMapIntensity: shine,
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

  const { look, drawn } = s.kind === 'tile' ? TILE : recordOf(s.kind)
  const shape = s.kind === 'tile' ? undefined : shapeOfModel(s.kind)
  const onDesk = s.kind !== 'tile' && stands(s.kind)
  const framed = s.kind !== 'tile' && isWindow(s.kind)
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

  const folding = s.kind === 'tile' ? undefined : foldingOf(s.kind)
  let depth: number
  /** From the model's millimetres to pixels, held the way the capture needs, the front at half the depth. */
  const placeFor = (turned: boolean, k: number) =>
    new THREE.Matrix4()
      .makeRotationZ(turned ? Math.PI / 2 : 0)
      .scale(new THREE.Vector3(k, k, k))
      .setPosition(0, 0, depth / 2)
  /** What each part of a model looks like, made once for all parts that share it. */
  const materialsOf = () => {
    const tone = new THREE.Color(s.body)
    const { r, g, b } = tone
    const keys = new THREE.Color(look.keys)
    const looks: Record<MadeOf, () => THREE.Material> = {
      // Blasted metal: it catches light in broad, soft bands, and keeps its colour where a lamp shines straight at it.
      body: () => lit(tone, look.metal, 0.5, 0.56),
      // The back of a screen whose front is a paler shade of the same colour.
      deep: () => lit(deepOf(tone), look.metal, 0.5, 0.56),
      back: () => satin(tone),
      // Strips for the aerials are a little lighter or darker than the metal.
      seam: () => lit(tone.clone().lerp(new THREE.Color(r + g + b > 1 ? '#000000' : '#ffffff'), 0.09), 0.2, 0.6),
      ring: () => lit(tone, 0.9, 0.25),
      lens,
      // The coat on a lens, which shines violet and blue.
      coat: () => lit('#26265a', 0.6, 0.12, 0.35),
      iris: () => lit('#15161b', 0.3, 0.45),
      flash: () => lit('#b9b6ae', 0.1, 0.35),
      lamp: () => lit('#e8c37a', 0, 0.5),
      dark: () => lit('#0a0a0c', 0, 0.6),
      chrome: () => lit('#c2c5ca', 1, 0.2),
      front: () => flat(look.glass ?? s.body),
      key: () => lit(keys, 0),
      print: () => lit(keys.r + keys.g + keys.b > 1.2 ? '#17181a' : '#d9dadc', 0),
      well: () => lit(tone.clone().multiplyScalar(0.3), 0.1),
    }
    const known = new Map<MadeOf, THREE.Material>()
    return (of: MadeOf) => {
      const material = known.get(of) ?? looks[of]()
      // Some files have faces that look inwards.
      material.side = THREE.DoubleSide
      if (!known.has(of)) made.push(material)
      known.set(of, material)
      return material
    }
  }
  /**
   * Quick light mirrors a lamp far brighter than traced light does. Glass that is limited never sends back more than about
   * an eighth of white, however bright the reflection.
   */
  const limited = (glass: THREE.Material) => {
    glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight = outgoingLight / (1.0 + outgoingLight / 0.014);\n#include <opaque_fragment>',
      )
    }
    return glass
  }
  /** Glass over the picture: it adds what it reflects and takes nothing away. */
  const shineOf = () => {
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
    // It is added to finished colours, where a little light is already a lot, so the capture stays readable.
    return limited(glass)
  }

  /**
   * A folding phone. The parts of its model go with one of its halves or with the bar at the hinge. So do its screens,
   * and between the halves the inner one bends in narrow strips. A screen that is off is only dark glass.
   */
  function buildFolding({ shut, open }: { shut: DeviceId; open: DeviceId }, turned: boolean, k: number) {
    const lying = shapeOfModel(open)!
    const main = shapeOf(s.kind as DeviceId) as Side
    const place = placeFor(turned, k)
    type By = (f: Folded) => THREE.Matrix4
    const NONE = new THREE.Matrix4()
    const hinged: { on: THREE.Object3D; by: By; own: THREE.Matrix4 }[] = []
    const rooms: { points: THREE.Vector3[]; by: By; own: THREE.Matrix4 }[] = []
    const put = (on: THREE.Object3D, by: By, own: THREE.Matrix4 = NONE) => {
      hinged.push({ on, by, own })
      device.add(on)
    }
    const angle = (s.swings ? hingeOf : foldOf)(s.kind as DeviceId, s.fold)!
    /** Whether the inner screen is ever anything but flat. */
    const bent = s.bends || angle < 180

    // Seen from its front, the outer screen is on the back of the left half.
    const outside = new THREE.Matrix4()
      .makeTranslation(-lying.size[0] / 4, 0, -lying.size[2])
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
    const half: By[] = [(f) => f.pieces[0], (f) => f.pieces[1]]
    const layer = (above: number) => new THREE.Matrix4().makeTranslation(0, 0, (above * step) / k)
    /** Something flat over a screen of this size, or over the glass round it, with the picture on it upright. */
    const cover = (
      onInner: boolean,
      wide: number,
      high: number,
      [far, near]: readonly [number, number],
      m: THREE.Material,
      above: number,
      seen = false,
    ): THREE.Mesh[] => {
      made.push(m)
      const all: THREE.Mesh[] = []
      const add = (g: THREE.BufferGeometry, by: By, own: THREE.Matrix4) => {
        const p = g.getAttribute('position')
        const uv = new Float32Array(p.count * 2)
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [p.getX(i) / wide, p.getY(i) / high]
          uv.set(turned ? [0.5 - y, 0.5 - x] : [0.5 + x, 0.5 - y], i * 2)
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
        made.push(g)
        const mesh = new THREE.Mesh(g, m)
        all.push(mesh)
        put(mesh, by, own)
        if (seen)
          rooms.push({
            points: Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i)),
            by,
            own,
          })
      }
      if (!onInner) {
        const shape = rounded(wide, high, [far, near, near, far])
        add(new THREE.ShapeGeometry(shape, 24), half[1]!, outside.clone().multiply(layer(above)))
        return all
      }
      if (!bent) {
        add(new THREE.ShapeGeometry(rounded(wide, high, [far, far, far, far]), 24), half[0]!, layer(above))
        return all
      }
      // A hair wider than they are, or light shows between them.
      const hair = 0.05
      const long = wide / 2 - BENDS + hair
      for (const [i, side] of [1, -1].entries()) {
        const g = new THREE.ShapeGeometry(rounded(long, high, side > 0 ? [far, 0, 0, far] : [0, far, far, 0]), 24)
        g.translate(side * (BENDS - hair + long / 2), 0, 0)
        add(g, half[i]!, layer(above))
      }
      for (let n = 0; n < STRIPS; n++) {
        const g = new THREE.PlaneGeometry((BENDS * 2) / STRIPS + hair, high)
        g.translate(stripAt(n), 0, 0)
        add(g, (f) => f.strips[n]!, layer(above))
      }
      return all
    }

    const facesOf = (side: Side) => {
      const own = side === 'inner' ? lying : shapeOfModel(shut)!
      const [w, h] = own.size
      const [edge, above, below] = own.edge
      const far = own.round?.[0] ?? Math.max(0, own.corner! - edge)
      const screen = { w: w - edge * 2, h: h - above - below }
      return {
        own,
        screen,
        corners: [far, own.hinge?.[1] ?? far] as const,
        /** As the picture shows it. */
        seen: turned ? ([screen.h, screen.w] as const) : ([screen.w, screen.h] as const),
      }
    }
    /** In a screen's place and as large, but flat. For measuring only. */
    const stand = (side: Side, wide: number, high: number) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(wide * k, high * k), ROOM)
      o.visible = false
      made.push(o.geometry)
      const up = layer(4)
      const small = new THREE.Matrix4().makeScale(1 / k, 1 / k, 1 / k)
      if (side === 'cover') put(o, half[1]!, outside.clone().multiply(up).multiply(small))
      else
        put(o, (f) =>
          f.screen
            .clone()
            .multiply(up)
            .multiply(new THREE.Matrix4().makeScale(f.wide / k, 1 / k, 1 / k)),
        )
      return o
    }
    const screens: ScreenOn[] = []

    if (s.bare) {
      // No device to fill up with bars, so it takes the capture's own shape in the same place.
      const { corners, seen } = facesOf(main)
      const [sw, sh] = seen
      const all = { x: 0, y: 0, w: sw, h: sh }
      const { w: cw, h: ch } = s.image ? wholeOn(s.image.width, s.image.height, all) : all
      const [wide, high] = turned ? [ch, cw] : [cw, ch]
      const most = Math.min(cw, ch) * 0.2
      const small = [Math.min(corners[0], most), Math.min(corners[1], most)] as const
      const plate = stand(main, wide, high)
      const parts = cover(main === 'inner', wide, high, small, picture(cw / ch, main), 4, true)
      screens.push({ side: main, plate, aspect: cw / ch, parts })
    } else {
      const { parts, hulls } = modelOf(recordOf(shut).drawing!)
      const madeOf = materialsOf()
      const by =
        (piece: number): By =>
        (f) =>
          f.pieces[piece]!
      for (const { of, geometry, matrix, piece } of parts) {
        const material = madeOf(of)
        // Walls at the hinge stand edge-on behind the screen, where drawing without a graphics card lets them through.
        Object.assign(material, { polygonOffset: true, polygonOffsetFactor: 1 })
        put(new THREE.Mesh(geometry, material), by(piece), matrix)
      }
      for (const [i, { geometry, points, matrix }] of hulls.entries()) {
        const room = new THREE.Mesh(geometry, ROOM)
        room.visible = false
        room.userData.solid = true
        put(room, by(i), matrix)
        rooms.push({ points, by: by(i), own: matrix })
      }
      const rim = lying.rim ?? 0
      const round = lying.corner! - rim
      cover(true, lying.size[0] - rim * 2, lying.size[1] - rim * 2, [round, round], flat(look.glass ?? s.body), 1)
      for (const side of s.swings ? SIDES : [main]) {
        const { own, screen, corners, seen } = facesOf(side)
        const inner = side === 'inner'
        const aspect = seen[0] / seen[1]
        const plate = stand(side, screen.w, screen.h)
        const parts: THREE.Object3D[] = cover(inner, screen.w, screen.h, corners, picture(aspect, side), 4)
        if (s.whole) parts.push(...cover(inner, screen.w, screen.h, corners, shineOf(), 7))
        // Where the camera is only an upright capture leaves room for it.
        if (own.cut && recordOf(inner ? open : shut).look.cut && !turned) {
          const [wide, high, down, right = 0] = own.cut
          const hole = add(face(wide, high, Math.min(wide, high) / 2), flat('#050506'))
          const at = new THREE.Matrix4().makeTranslation(right, screen.h / 2 - down, (5 * step) / k)
          put(hole, half[inner ? 0 : 1]!, inner ? at : outside.clone().multiply(at))
          parts.push(hole)
        }
        // The fold runs through every direction, so one of its strips always mirrors a lamp.
        const dark =
          inner && s.whole
            ? cover(true, screen.w, screen.h, corners, limited(flat(recordOf(open).look.glass ?? s.body)), 4)
            : undefined
        screens.push({ side, plate, aspect, parts, dark })
      }
    }
    for (const screen of screens) switched(screen, screen.side === main)

    const m = new THREE.Matrix4()
    const bend = (fold: number, pitch: number) => {
      const now = foldedAt(lying, fold, lyingAt(pitch), s.swings ? undefined : main)
      for (const { on, by, own } of hinged) {
        m.copy(place).multiply(by(now)).multiply(own).decompose(on.position, on.quaternion, on.scale)
        on.updateMatrix()
      }
      hull.length = 0
      for (const { points, by, own } of rooms) {
        m.copy(place).multiply(by(now)).multiply(own)
        for (const p of points) hull.push(p.clone().applyMatrix4(m))
      }
    }
    bend(angle, s.pose.pitch)
    const edges = (fold: number, pitch: number): Edges => {
      // The half with the outer screen, which swings.
      m.copy(place).multiply(foldedAt(lying, fold, lyingAt(pitch), s.swings ? undefined : main).pieces[1])
      const at = (x: number) => new THREE.Vector3(x, 0, -lying.size[2] / 2).applyMatrix4(m)
      return { free: at(-lying.size[0] / 2), hinge: at(0) }
    }
    return { device, made, hull, back: -depth / 2, screens, bend, edges }
  }

  /** The screen's middle and size, and the radius of its corners. */
  let screenAt: { x: number; y: number; z: number; w: number; h: number; radius: number; below?: number }
  /** A flat shape on the front, as wide and high as the picture shows it. */
  let plate = (w: number, h: number, radius: number, below?: number): THREE.BufferGeometry => face(w, h, radius, below)
  if (shape) {
    // Held as it is by itself, whatever way the capture is turned.
    const [w, h, deep] = shape.size
    const turned = !onDesk && s.w > s.h !== w > h
    const k = (turned ? s.h : s.w) / w
    const [side, above, below] = shape.edge
    depth = deep * k
    const corner = shape.corner ?? 0
    const screen = { w: (w - side * 2) * k, h: (h - above - below) * k, y: ((below - above) / 2) * k }
    screenAt = {
      ...(turned ? { x: -screen.y, y: 0, w: screen.h, h: screen.w } : { x: 0, y: screen.y, w: screen.w, h: screen.h }),
      z: depth / 2,
      radius: (shape.round?.[0] ?? Math.max(0, corner - side)) * k,
      below: shape.round && shape.round[1] * k,
    }
    if (folding) return buildFolding(folding, turned, k)
    // Drawn upright and laid down, so that its picture stays upright.
    plate = (w, h, radius, below) => (turned ? laid(face(h, w, radius, below), w, h) : face(w, h, radius, below))
    if (!s.bare) {
      const { parts, hulls } = modelOf(recordOf(s.kind as DeviceId).drawing!)
      const place = placeFor(turned, k)
      const madeOf = materialsOf()
      for (const { of, geometry, matrix } of parts) {
        const mesh = new THREE.Mesh(geometry, madeOf(of))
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
      const black = flat(look.glass ?? s.body)
      const rim = (shape.rim ?? 0) * 2 * k
      if (!onDesk)
        add(plate(s.w - rim, s.h - rim, corner * k - rim / 2), black, (o) => o.position.set(0, 0, depth / 2 + step))
      else
        add(face(screenAt.w + 2 * k, screenAt.h + 2 * k, 0), black, (o) =>
          o.position.set(screenAt.x, screenAt.y, screenAt.z + step),
        )
    }
  } else {
    const { depth: deep, round, radius: own } = drawn!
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
      radius: framed ? (s.bare ? s.radius : 0) : Math.max(0, radius - edge),
    }
    if (!s.bare) {
      const body = lit(s.body, look.metal)
      solid(slab(s.w, s.h, depth, radius, round), body)
      if (s.kind !== 'tile')
        add(face(s.w - bevel * 2, s.h - bevel * 2, radius - bevel), flat(look.glass ?? s.body), (o) =>
          o.position.set(0, 0, depth / 2 + step),
        )
      if (s.bar)
        for (let i = 0; i < 3; i++)
          add(new THREE.CircleGeometry(s.bar * 0.15, 32), flat(s.dots), (o) =>
            o.position.set(-s.w / 2 + s.bar * (0.6 + i * 0.5), s.h / 2 - s.bar / 2, depth / 2 + 4 * step),
          )
    }
  }

  const { x, y, z, w, h } = screenAt
  const strip = s.kind === 'tile' ? 0 : stripOf(s.kind)
  const on = (above: number) => (o: THREE.Mesh) => o.position.set(x, y, z + above * step)
  if (s.bare) {
    // No device to fill up with bars, so it takes the capture's own shape in the same place.
    const all = { x: 0, y: 0, w, h }
    const own = s.image ? wholeOn(s.image.width, s.image.height, all, strip) : all
    const { w: cw, h: ch } = own
    // On a square screen the corners are the theme's.
    const corner = Math.min(screenAt.radius || (onDesk ? s.radius : 0), Math.min(cw, ch) * 0.2)
    const screen = solid(face(cw, ch, corner), picture(cw / ch), (o) => {
      on(4)(o)
      // Down to where the camera leaves room for it.
      if (ch < h) o.position.y += h / 2 - own.y - ch / 2
    })
    return { device, made, hull, back: -depth / 2, screens: [{ plate: screen, aspect: cw / ch, parts: [screen] }] }
  }
  const screen = add(plate(w, h, screenAt.radius, screenAt.below), picture(w / h), on(4))
  if (s.whole && !framed) {
    add(plate(w, h, screenAt.radius, screenAt.below), shineOf(), on(7))
  }
  // Beside these a Mac has its menu bar. On a phone only an upright capture has a status bar with room for them.
  if (shape?.cut && look.cut && (strip || s.h > s.w * 1.5)) {
    const k = s.w / shape.size[0]
    const [wide, high, below] = shape.cut.map((v) => (v ?? 0) * k) as [number, number, number]
    const middle = y + h / 2 - below
    const place = (o: THREE.Mesh) => o.position.set(0, middle, z + 5 * step)
    const black = flat('#050506')
    add(look.cut === 'notch' ? chin(wide, high, high * 0.55) : face(wide, high, Math.min(wide, high) / 2), black, place)
  }
  // Seen from the front, the front face lies in the plane of the picture, at its own size.
  return { device, made, hull, back: -depth / 2, screens: [{ plate: screen, aspect: w / h, parts: [screen] }] }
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
  /** The capture on a face of the given shape. */
  function textureOf(
    image: ImageBitmap | OffscreenCanvas,
    aspect: number,
    strip: number,
    fit: Fit | undefined,
    renderer: THREE.WebGLRenderer,
  ) {
    if (!names.has(image)) names.set(image, named++)
    const key = `${names.get(image)}/${aspect.toFixed(3)}/${strip.toFixed(3)}/${fit}`
    const found = textures.get(key)
    textures.delete(key)
    // Drawn onto a canvas first: browsers differ in how they treat see-through bitmaps.
    const limit = Math.min(1, renderer.capabilities.maxTextureSize / Math.max(image.width, image.height))
    const make = () => {
      const picture = pictureOf(image, fit)
      const c = new OffscreenCanvas(...canvasFor(picture, aspect, strip, limit))
      // Kept in ordinary memory: some cards start drawing before a picture has arrived from another canvas on the card.
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      paintPicture(ctx, picture, { x: 0, y: 0, w: c.width, h: c.height }, strip)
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
    const { device, made, hull, back } = buildSolid(s, light, (aspect, side) => {
      // Of a folding phone the other screen is off.
      if (side && s.kind !== 'tile' && side !== shapeOf(s.kind)) return new THREE.MeshBasicMaterial()
      const image = s.image ?? (s.draft ? blankPicture(aspect, DROP.screenshot) : undefined)
      return image
        ? new THREE.MeshBasicMaterial({
            // Without a device there is no screen to fill.
            map: textureOf(
              image,
              aspect,
              s.kind === 'tile' ? 0 : stripOf(s.kind),
              s.bare || s.kind === 'tile' ? 'whole' : s.fit,
              renderer,
            ),
            toneMapped: false,
            transparent: s.kind === 'tile',
          })
        : new THREE.MeshBasicMaterial({ color: '#c9cad0', toneMapped: false })
    })

    const eye = turnedTo(s, device, back)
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
