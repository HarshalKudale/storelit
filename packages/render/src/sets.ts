/**
 * The set of a film: every device, prop, lamp and screen in one 3D scene, posed for a moment and seen by one camera.
 * What draws it, the quick way (`stage.ts`) or by tracing light (`trace.ts`), comes after.
 */
import {
  axes,
  cameraAt,
  colourIn,
  type Film,
  type FilmDevice,
  hingeIn,
  innerAt,
  isMoved,
  offsetAt,
  type Place,
  plus,
  reach,
  type SurfaceId,
  shotAt,
  type Vec,
} from '@storelit/films'
import { deviceBy, hingeOf, OPENS, type Side, sideAt, stripOf } from '@storelit/schema'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { frontOf } from './devices'
import { lyingAt } from './fold'
import { bendOf, type Foot, type Footing, footingOf, footOf, settled } from './footing'
import { LOOKS, type Look, mirrorFloor, spot } from './looks'
import { buildSolid, type Edges, type ScreenOn, switched } from './solid'
import { rock, shade as shadeOf, surfaceOf, turnOf, wrapped } from './surfaces'
import { paintPicture } from './whole'

/** What a screen shows. `stamp` says when it is another picture than before. */
export interface ScreenPicture {
  /** Draws it whole into a rectangle. */
  paint(ctx: OffscreenCanvasRenderingContext2D, x: number, y: number, w: number, h: number): void
  width: number
  height: number
  stamp: string
  /** A frame of a recording. */
  moves?: boolean
}
/** By device id. A folding phone has a picture for each of its screens that is on: see `screenOn`. */
export type Screens = Record<string, ScreenPicture>
/** Whose picture it is among all of a film. */
export const screenOn = (device: string, side?: Side) => (side ? `${device}/${side}` : device)
/** Width / height of each device's capture, by device id. Says how a phone is held, and shapes a window. */
export type Aspects = Record<string, number>
/** Devices are built this wide and scaled down, since their parts are measured in pixels. */
const BUILT = 1000
export const LARGEST = 2048
/** Lights that make up the main one. */
const LAMPS = 7
const BLANK = '#c9cad0'
/** Angles of one device that are remembered. */
const MANY = 4000
const rad = Math.PI / 180

export interface Lit extends ScreenOn {
  /** Its own, so that it can be told from every other part. */
  material: THREE.MeshBasicMaterial
  /** What it shines on others with, in a look where screens do. */
  lamp?: THREE.RectAreaLight
  texture?: THREE.Texture
  stamp: string
}
export interface Standing {
  spec: FilmDevice
  group: THREE.Group
  hull: THREE.Vector3[]
  /** Those of a folding phone are the outer and the inner one. */
  screens: Lit[]
  /** Of a folding phone: opens it as far as asked for, on its back or not. */
  bend?: (fold: number, pitch: number) => void
  /** Where its free edge and its hinge are when it is so far open, before it is put in its place. */
  edges?: (fold: number, pitch: number) => Edges
  /** How it is bent now, and how far it is open. */
  bent: string
  fold?: number
}
/** The screen that is on. */
export const faceOf = ({ screens, fold }: Pick<Standing, 'screens' | 'fold'>): Lit =>
  screens.find((s) => fold !== undefined && s.side === sideAt(fold)) ?? screens[0]!
export interface Built {
  scene: THREE.Scene
  devices: Standing[]
  look?: Look
  /** Not mirrored in the floor: the floor itself and what is behind everything. */
  ground: THREE.Object3D[]
  /** The film's plain things, in its order. */
  props: THREE.Mesh[]
  /** Where the backdrop stands, on z. */
  behind: number
  mirror?: ReturnType<typeof mirrorFloor>
  /** Where the sun stands and what it shines on, in a look that has one. */
  sun?: { from: THREE.Vector3; to: THREE.Vector3 }
  shadows: THREE.Light[]
  outlines: Map<string, Vec[]>
  made: { dispose(): void }[]
}

/** Turns a group and rests its lowest point at the height asked for. */
function put(group: THREE.Object3D, place: Place, rest: number) {
  group.rotation.set(-place.pitch * rad, place.yaw * rad, -place.spin * rad, 'YXZ')
  group.position.set(place.x, place.y - rest, place.z)
  group.updateMatrixWorld()
}
/** Height of the lowest point under the middle of a turned device. */
function lowest(group: THREE.Object3D, hull: readonly THREE.Vector3[], place: Place) {
  put(group, { ...place, x: 0, y: 0, z: 0 }, 0)
  const p = new THREE.Vector3()
  let low = Number.POSITIVE_INFINITY
  for (const h of hull) low = Math.min(low, p.copy(h).applyMatrix4(group.matrixWorld).y)
  return low
}

/** Gives a material its surface. It keeps its colour: the surface only adds shades of it. */
function dress(m: THREE.MeshStandardMaterial, surface: SurfaceId) {
  m.userData.surface = surface
  if (surface === 'matte') m.roughness = 0.92
  else if (surface === 'gloss') m.roughness = 0.12
  else {
    const { map, roughnessMap, bumpMap, bumpScale, metalness, mean } = surfaceOf(surface)
    Object.assign(m, { map, roughnessMap, roughness: 1, metalness, bumpScale })
    if (bumpMap) m.bumpMap = bumpMap
    m.color.multiplyScalar(Math.min(1.35, 1 / mean))
  }
}
const isMade = (surface?: SurfaceId) => surface !== undefined && surface !== 'matte' && surface !== 'gloss'

/** An upright cylinder with a rounded rim. */
function drum(w: number, h: number, d: number, rim = 0.05) {
  const r = Math.min(rim, h * 0.2, w * 0.1)
  const line = [new THREE.Vector2(0, -h / 2), new THREE.Vector2(w / 2 - r, -h / 2)]
  for (const [turn, y] of [
    [-Math.PI / 2, -h / 2 + r],
    [0, h / 2 - r],
  ] as const)
    for (let i = 0; i <= 6; i++) {
      const a = turn + (i / 6) * (Math.PI / 2)
      line.push(new THREE.Vector2(w / 2 - r + Math.cos(a) * r, y + Math.sin(a) * r))
    }
  line.push(new THREE.Vector2(0, h / 2))
  const g = new THREE.LatheGeometry(line, 128)
  g.scale(1, 1, d / w)
  g.computeVertexNormals()
  return g
}

/** Half a turn about the upright axis. */
const AROUND = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0))
/** Bends a folding phone as its film has it at some place. Lying on its back, one half stays down. */
function bendAs({ spec, bend }: Standing, { pitch }: Pick<Place, 'pitch'>, more = 0) {
  if (bend) bend(hingeOf(spec.device, hingeOf(spec.device, spec.fold)! + more)!, pitch)
}

const inside = (group: THREE.Object3D, o: THREE.Object3D | null): boolean =>
  !!o && (o === group || inside(group, o.parent))

/** How far away the sun is, in units of the set's size. */
const SUN = 28

/** A set as it stands at one moment. */
export interface Posed {
  set: Built
  camera: THREE.PerspectiveCamera
  /** From the camera to the point it looks at. */
  distance: number
  /** How shallow the focus is, where the shot says so. `distance` is then to what is sharp. */
  blur?: number
}
/** Angles between which a folding phone stays in one layout, for all that it can reach there. */
const REACHES = { cover: [0, 45, OPENS], inner: [OPENS + 1, 135, 180] } as const
/** Whether a folding phone opens or shuts in a scene. */
const opensIn = (film: Film, id: string) => film.shots.some(({ moves: { [id]: m } }) => m?.from?.fold || m?.to?.fold)
/** `room` gives what shiny things see in a look, or in none. With `whole` every folding phone can be opened in any film. */
export function createSets(room: (look?: Look) => THREE.Texture, anisotropy: number, whole = false) {
  let built: { key: string; set: Built } | undefined
  const dot = new OffscreenCanvas(4, 4).getContext('2d', { willReadFrequently: true })!
  dot.imageSmoothingQuality = 'high'
  const rests = new WeakMap<Standing, Map<string, number>>()
  const footings = new WeakMap<Standing, Footing>()
  const feet = new WeakMap<Standing, Map<string, Foot>>()

  /** Puts a device where its film has it, and tells the camera of it by the points that it takes up. */
  function stand(d: Standing, outlines: Built['outlines']) {
    const { spec, group } = d
    bendAs(d, spec.place)
    // The camera is told by where devices stand, not by how they move, or it would shake with them.
    put(group, spec.place, restOf(d, spec.place))
    const seen = ({ x, y, z }: THREE.Vector3, m: THREE.Matrix4): Vec => {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(m)
      return [p.x, p.y, p.z]
    }
    const outline = d.hull.map((h) => seen(h, group.matrixWorld))
    outlines.set(spec.id, outline)
    const { plate } = faceOf(d)
    const face = plate.geometry
    face.computeBoundingBox()
    const { min, max } = face.boundingBox!
    outlines.set(
      `${spec.id}/screen`,
      [min.x, max.x].flatMap((x) => [min.y, max.y].map((y) => seen(new THREE.Vector3(x, y, max.z), plate.matrixWorld))),
    )
    return outline
  }

  /** `held` is a folding phone that a hand opens or shuts. The set stays as it is meanwhile, with room for all of that. */
  function build(film: Film, aspects: Aspects, held?: string): Built {
    const look = film.stage.look === 'flat' ? undefined : LOOKS[film.stage.look]
    const light = room(look)
    const scene = new THREE.Scene()
    const made: Built['made'] = []
    const outlines: Built['outlines'] = new Map()
    const [everything, all]: [Vec[], Vec[]] = [[], []]

    const devices = film.devices.map((spec): Standing => {
      const aspect = aspects[spec.id]!
      const front = frontOf(spec.device, aspect)
      const k = BUILT / front.w
      const materials: THREE.MeshBasicMaterial[] = []
      const parts = buildSolid(
        {
          kind: spec.device,
          w: front.w * k,
          h: front.h * k,
          pose: { yaw: 0, pitch: 0, spin: 0 },
          radius: front.radius * k,
          bezel: front.bezel * k,
          bar: front.bar * k,
          chin: front.chin * k,
          body: spec.body ? colourIn(film, spec.body) : front.body,
          dots: '#b9b7c2',
          whole: !!look,
          fold: spec.fold,
          swings: true,
          bends: whole || held === spec.id || opensIn(film, spec.id),
        },
        light,
        () => {
          const screen = new THREE.MeshBasicMaterial({ color: BLANK, toneMapped: false })
          materials.push(screen)
          return screen
        },
      )
      parts.device.scale.setScalar(spec.scale / k)
      parts.device.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.castShadow = true
        const { material: m } = o
        const glass = m instanceof THREE.Material && m.name === 'glass'
        if (glass) o.castShadow = false
        o.receiveShadow = !!look && !glass && !materials.includes(m)
      })
      if (look)
        for (const m of new Set(parts.made))
          if (m instanceof THREE.MeshStandardMaterial) {
            m.dithering = true
            m.envMapIntensity *= m.name === 'glass' ? look.glare : look.shine
          }
      // A body in a colour of the film's shows that colour, as the props do.
      if (spec.body && !look)
        for (const m of new Set(parts.made)) if (m instanceof THREE.MeshStandardMaterial) m.envMapIntensity *= 0.7
      const group = new THREE.Group()
      group.add(parts.device)
      scene.add(group)
      made.push(...parts.made)
      const hullOf = () => parts.hull.map((p) => p.multiplyScalar(spec.scale / k))
      const screens = parts.screens.map((s, i): Lit => ({ ...s, material: materials[i]!, stamp: '' }))
      const standing: Standing = { spec, group, hull: hullOf(), screens, bent: '' }
      if (look?.glow)
        // A lit screen lights what is in front of it.
        for (const screen of screens) {
          screen.lamp = new THREE.RectAreaLight('#ffffff', 0, 1, 1)
          parts.device.add(screen.lamp)
        }
      /** Lamps go where their screens are. Their sizes are in the world's units, whatever the group's scale is. */
      const alight = () => {
        for (const { lamp, plate } of screens) {
          if (!lamp) continue
          plate.geometry.computeBoundingBox()
          const size = plate.geometry.boundingBox!.getSize(new THREE.Vector3())
          lamp.width = size.x * (spec.scale / k) * plate.scale.x
          lamp.height = size.y * (spec.scale / k) * plate.scale.y
          lamp.position.copy(plate.position).add(new THREE.Vector3(0, 0, 1).applyQuaternion(plate.quaternion))
          lamp.quaternion.copy(plate.quaternion).multiply(AROUND)
        }
      }
      const { bend, edges } = parts
      if (edges)
        standing.edges = (fold, pitch) => {
          const { free, hinge } = edges(fold, pitch)
          return { free: free.multiplyScalar(spec.scale / k), hinge: hinge.multiplyScalar(spec.scale / k) }
        }
      if (bend)
        standing.bend = (fold, pitch) => {
          const bent = `${fold}/${lyingAt(pitch)}`
          if (bent === standing.bent) return
          standing.bent = bent
          standing.fold = fold
          bend(fold, pitch)
          standing.hull = hullOf()
          alight()
        }
      alight()
      if (held === spec.id) {
        const its = film.otherScreen ? REACHES[sideAt(spec.fold ?? 0)] : [...REACHES.cover, ...REACHES.inner]
        for (const fold of its) {
          standing.spec = { ...spec, fold }
          everything.push(...stand(standing, new Map()))
        }
        standing.spec = spec
      }
      const outline = stand(standing, outlines)
      everything.push(...outline)
      all.push(...outline)
      return standing
    })
    outlines.set('all', all)

    const flat = (color: string) => {
      const m = new THREE.MeshBasicMaterial({ color, toneMapped: false })
      made.push(m)
      return m
    }
    const shade = () => {
      const m = new THREE.ShadowMaterial({ color: '#000000', opacity: film.stage.shadow, toneMapped: false })
      made.push(m)
      return m
    }
    /** A surface in exactly its own colour, with a second one over it that only takes shadows. */
    const surface = (color: string | undefined, turn: (o: THREE.Object3D) => void) => {
      const g = new THREE.PlaneGeometry(400, 400)
      made.push(g)
      const place = (m: THREE.Material, above: number) => {
        const mesh = new THREE.Mesh(g, m)
        turn(mesh)
        mesh.translateZ(above)
        scene.add(mesh)
        return mesh
      }
      if (color) place(flat(color), 0)
      place(shade(), 0.002).receiveShadow = true
    }
    const { stage } = film
    const ground: THREE.Object3D[] = []
    const props: THREE.Mesh[] = []
    let mirror: Built['mirror']
    let reach3 = 1
    for (const [x, y, z] of everything) reach3 = Math.max(reach3, Math.hypot(x, y, z))
    const behind = stage.wall ? stage.wall.z : -Math.max(7, reach3 * 2)
    if (look) {
      const sky = colourIn(film, stage.sky)
      const low = colourIn(film, stage.floor ?? stage.low ?? stage.sky)
      const wide = 160
      const paint = (rough: number) => {
        const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0, envMap: light, vertexColors: true })
        m.envMapIntensity = look.fill > 0.2 ? 0.35 : 0.15
        m.dithering = true
        made.push(m)
        return m
      }
      /** A strip from side to side along a line of points, with a colour at each. */
      const strip = (
        line: { y: number; z: number; color: THREE.Color }[],
        m: THREE.MeshStandardMaterial,
        surface?: SurfaceId,
      ) => {
        const g = new THREE.PlaneGeometry(wide, 1, 1, line.length - 1)
        const p = g.getAttribute('position')
        const colours = new Float32Array(p.count * 3)
        for (let n = 0; n < p.count; n++) {
          const at = line[Math.floor(n / 2)]!
          p.setXYZ(n, p.getX(n), at.y, at.z)
          at.color.toArray(colours, n * 3)
        }
        g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
        g.computeVertexNormals()
        if (surface) dress(m, surface)
        const laid = isMade(surface)
          ? wrapped(g, surfaceOf(surface as Parameters<typeof surfaceOf>[0]).tile, turnOf(film.id))
          : g
        const mesh = new THREE.Mesh(laid, m)
        mesh.receiveShadow = true
        scene.add(mesh)
        made.push(laid)
        ground.push(mesh)
        return mesh
      }
      const under = new THREE.Color(low)
      const above = new THREE.Color(stage.wall ? colourIn(film, stage.wall.color) : sky).multiplyScalar(look.back)
      // Traced light knows a screen by its having no colour at all, so no other large surface may be quite black.
      if (!look.back)
        for (const c of [under, above]) c.setRGB(Math.max(c.r, 0.0022), Math.max(c.g, 0.0022), Math.max(c.b, 0.0022))
      if (stage.floor !== null) {
        const floor = paint(0.6)
        mirror = look.mirror ? mirrorFloor(floor, look) : undefined
        // Lines run from the top down, or the faces would look away.
        const bend = bendOf(stage, behind)
        strip(
          [
            { y: 0, z: behind + bend, color: under },
            { y: 0, z: 60, color: under },
          ],
          floor,
          stage.surface,
        )
        const steps = 24
        const curve = Array.from({ length: steps + 1 }, (_, n) => {
          const a = ((steps - n) / steps) * (Math.PI / 2)
          return {
            y: bend * (1 - Math.cos(a)),
            z: behind + bend * (1 - Math.sin(a)),
            color: under.clone().lerp(above, stage.wall ? (n === steps ? 0 : 1) : (steps - n) / steps),
          }
        })
        strip([{ y: 60, z: behind, color: above }, ...curve], paint(0.9), stage.wall?.surface)
      } else
        strip(
          [
            { y: 60, z: behind, color: above },
            { y: -60, z: behind, color: above },
          ],
          paint(0.9),
          stage.wall?.surface,
        )
      scene.background = above.clone().multiplyScalar(look.fill)
    } else {
      if (stage.floor !== null)
        surface(stage.floor && colourIn(film, stage.floor), (o) => {
          o.rotation.x = -Math.PI / 2
        })
      if (stage.wall) {
        const { z } = stage.wall
        surface(colourIn(film, stage.wall.color), (o) => o.position.set(0, 0, z))
      }
      const sky = colourIn(film, stage.sky)
      if (stage.low) {
        // Drawn behind everything and fixed to the picture, so it never swims.
        const c = new OffscreenCanvas(4, 512)
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        const g = ctx.createLinearGradient(0, 0, 0, 512)
        g.addColorStop(0, sky)
        g.addColorStop(1, colourIn(film, stage.low))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 4, 512)
        const t = new THREE.CanvasTexture(c)
        t.colorSpace = THREE.SRGBColorSpace
        made.push(t)
        scene.background = t
      } else scene.background = new THREE.Color(sky)
    }

    for (const prop of film.props) {
      const [w, h, d] = prop.size
      const surface = prop.surface ?? (prop.shape === 'rock' ? 'stone' : undefined)
      const own = isMade(surface) ? surfaceOf(surface as Parameters<typeof surfaceOf>[0]) : undefined
      let g =
        prop.shape === 'box'
          ? new RoundedBoxGeometry(w, h, d, 4, Math.min(own?.edge ?? 0.05, Math.min(w, h, d) * 0.12))
          : prop.shape === 'cylinder'
            ? drum(w, h, d, own?.edge)
            : prop.shape === 'rock'
              ? rock(w, h, d, turnOf(prop.id))
              : new THREE.SphereGeometry(0.5, 96, 64)
      if (own) {
        // A ball is made one unit wide and drawn at its size.
        const round = prop.shape === 'cylinder' || prop.shape === 'sphere'
        g = wrapped(g, prop.shape === 'sphere' ? own.tile / Math.max(w, d) : own.tile, turnOf(prop.id), round)
      }
      const m = new THREE.MeshStandardMaterial({
        color: colourIn(film, prop.color),
        roughness: look ? 0.55 : 0.85,
        envMap: light,
        envMapIntensity: look ? Math.min(1, look.shine) * 0.6 : 0.49,
        dithering: !!look,
      })
      if (surface) dress(m, surface)
      const mesh = new THREE.Mesh(g, m)
      if (prop.shape === 'sphere') mesh.scale.set(w, h, d)
      mesh.position.set(prop.at[0], prop.at[1] + h / 2, prop.at[2])
      mesh.rotation.y = prop.yaw * rad
      mesh.castShadow = true
      mesh.receiveShadow = true
      scene.add(mesh)
      props.push(mesh)
      made.push(g, m)
    }

    // The light sees everything that stands, with room for what moves.
    let size = 1
    for (const [x, y, z] of everything) size = Math.max(size, Math.hypot(x, y, z))
    for (const { at, size: s } of film.props)
      size = Math.max(size, Math.min(12, Math.hypot(...at) + Math.max(...s) / 2))
    size *= 1.35
    const from = new THREE.Vector3(...stage.light).normalize()
    const shadows: THREE.Light[] = []
    const soften = (l: THREE.DirectionalLight | THREE.SpotLight, radius: number, map = LARGEST) => {
      l.castShadow = true
      l.shadow.mapSize.set(map, map)
      l.shadow.radius = radius
      l.shadow.blurSamples = 25
      l.shadow.bias = look ? -0.0002 : -0.0005
      l.shadow.normalBias = look ? 0.012 : 0
      scene.add(l, l.target)
      made.push(l)
      shadows.push(l)
    }
    const box = new THREE.Box3()
    for (const p of everything) box.expandByPoint(new THREE.Vector3(...p))
    const unit = box.getSize(new THREE.Vector3()).length() / 2
    const sun = look?.sun
      ? {
          from: box.getCenter(new THREE.Vector3()).addScaledVector(from, unit * SUN),
          to: box.getCenter(new THREE.Vector3()),
        }
      : undefined
    if (look) {
      const middle = sun?.to ?? new THREE.Vector3(0, reach3 * 0.35, 0)
      const far = sun ? unit * SUN : size * 3
      // A soft box: lights close together, whose shadows overlap. Sharp where things touch, soft further away.
      const lamp = middle.clone().addScaledVector(from, far)
      const across = new THREE.Vector3(0, 1, 0).cross(from).normalize()
      const upward = from.clone().cross(across)
      for (let n = 0; n < LAMPS; n++) {
        const [a, out] = [n * 2.3999632, Math.sqrt((n + 0.5) / LAMPS) * far * (sun ? 0.012 : 0.1)]
        const at = lamp
          .clone()
          .addScaledVector(across, Math.cos(a) * out)
          .addScaledVector(upward, Math.sin(a) * out)
        const key = spot(look.key / LAMPS, at, middle, look.cone)
        Object.assign(key.shadow.camera, { near: far * 0.3, far: far * 3 })
        soften(key, 5, LARGEST / 2)
      }
      const rim = spot(look.rim, new THREE.Vector3(-from.x * size * 1.2, size * 1.9, -size * 1.7), middle, 38)
      Object.assign(rim.shadow.camera, { near: size * 0.4, far: size * 9 })
      rim.color.lerp(new THREE.Color(film.theme.accent), look.tint)
      soften(rim, 5)
      // Lights only the backdrop: it stands behind everything else.
      const halo = spot(
        look.halo,
        new THREE.Vector3(0, reach3 * 2.2, behind + reach3 * 2.2),
        new THREE.Vector3(0, reach3 * 0.55, behind),
        50,
      )
      scene.add(halo, halo.target)
      made.push(halo)
    } else {
      const above = new THREE.DirectionalLight('#ffffff', 0.72)
      above.position.copy(from).multiplyScalar(size * 3)
      Object.assign(above.shadow.camera, {
        left: -size,
        right: size,
        top: size,
        bottom: -size,
        near: size,
        far: size * 6,
      })
      soften(above, 9)
    }
    if (sun && stage.through !== 'nothing') {
      const g = new THREE.ShapeGeometry(shadeOf(stage.through ?? 'window'), 12)
      const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, side: THREE.DoubleSide })
      const mesh = new THREE.Mesh(g, m)
      // As far away as the camera: there the picture is narrow, so it can only be in the way of a sun behind the camera.
      mesh.position.copy(sun.to).addScaledVector(from, unit * SUN * 0.32)
      mesh.lookAt(sun.from)
      mesh.scale.setScalar(unit * 1.15)
      mesh.castShadow = true
      scene.add(mesh)
      // It stands between the lamp and everything, so the floor must not mirror it either.
      ground.push(mesh)
      made.push(g, m)
    }
    return { scene, devices, look, ground, props, behind, mirror, sun, shadows, outlines, made }
  }

  function restOf(d: Standing, place: Place) {
    const known = rests.get(d) ?? new Map<string, number>()
    rests.set(d, known)
    const key = `${place.yaw}/${place.pitch}/${place.spin}/${d.bent}`
    const found = known.get(key) ?? lowest(d.group, d.hull, place)
    // One that leans or opens in a film has another for each frame.
    if (known.size > MANY) known.clear()
    known.set(key, found)
    return found
  }

  /** What a device stands on where its scene has it. Asked only once someone moves it. */
  function footing(film: Film, set: Built, nth: number) {
    const d = set.devices[nth]!
    const known = footings.get(d) ?? footingOf(film, set, d.spec.place, d.hull)
    footings.set(d, known)
    return known
  }

  /** What of a device touches at some angle. */
  function footAt(d: Standing, place: Place) {
    const known = feet.get(d) ?? new Map<string, Foot>()
    feet.set(d, known)
    const key = `${place.yaw}/${place.pitch}/${place.spin}/${d.bent}`
    const foot = known.get(key) ?? footOf(d.hull, place)
    known.set(key, foot)
    return foot
  }

  /** Puts a picture on a screen, whole. Where the shapes differ, dark bars fill the rest. */
  function show(d: Lit, picture: ScreenPicture | undefined, strip: number) {
    const stamp = picture ? picture.stamp : ''
    if (stamp === d.stamp) return
    d.stamp = stamp
    if (!picture) {
      d.material.map = null
      d.material.needsUpdate = true
      return
    }
    // As sharp as the capture is, in the shape of the screen.
    const k = Math.min(1, LARGEST / Math.max(picture.width, picture.height))
    const w = Math.round(Math.max(picture.width, (picture.height * d.aspect) / (1 - strip)) * k)
    const h = Math.round(w / d.aspect)
    let c = d.texture?.image as OffscreenCanvas | undefined
    if (!c || c.width !== w || c.height !== h) {
      d.texture?.dispose()
      c = new OffscreenCanvas(w, h)
      d.texture = new THREE.Texture(c)
      d.texture.flipY = false
      d.texture.colorSpace = THREE.SRGBColorSpace
      d.texture.anisotropy = anisotropy
    }
    // Kept in ordinary memory: some cards start drawing before a picture has arrived from another canvas on the card.
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    paintPicture(ctx, picture, { x: 0, y: 0, w, h }, picture.moves, strip)
    d.texture!.needsUpdate = true
    if (d.lamp) {
      dot.drawImage(c, 0, 0, 4, 4)
      const { data } = dot.getImageData(0, 0, 4, 4)
      const sum = [0, 0, 0]
      for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4]! += (data[i]! / 255) ** 2.2 / 16
      d.lamp.color.setRGB(sum[0]!, sum[1]!, sum[2]!)
    }
    if (d.material.map !== d.texture) {
      d.material.map = d.texture!
      d.material.needsUpdate = true
    }
  }

  function clear() {
    if (!built) return
    for (const m of built.set.made) m.dispose()
    for (const d of built.set.devices) for (const s of d.screens) s.texture?.dispose()
    built = undefined
  }

  return {
    /**
     * Kept until the film's stage, props or devices change, and only moved. `aspect` is the picture's. `held` is a folding
     * phone that a hand opens or shuts: until it lets go, its angle may change too.
     */
    pose(film: Film, aspects: Aspects, time: number, aspect: number, screens: Screens, held?: string): Posed {
      const { shots, name: _, devices: all, ...standing } = film
      // How far a device was moved is no part of the set.
      const kept = all.map(({ moved, fold, ...d }) => [
        d,
        d.id === held ? 'held' : fold,
        aspects[d.id]!.toFixed(4),
        !whole && opensIn(film, d.id),
      ])
      const key = JSON.stringify([standing, kept])
      if (built?.key !== key) {
        clear()
        built = { key, set: build(film, aspects, held) }
      }
      const { devices, outlines } = built.set
      const opened = devices.find((d) => d.spec.id === held)
      const { fold } = all.find((d) => d.id === held) ?? {}
      if (opened && opened.spec.fold !== fold) {
        opened.spec = { ...opened.spec, fold }
        footings.delete(opened)
        stand(opened, outlines)
        outlines.set(
          'all',
          devices.flatMap((d) => outlines.get(d.spec.id)!),
        )
      }
      const { shot, part } = shotAt(film, time)
      for (const d of devices) {
        const { id, place } = d.spec
        d.group.visible = !shot.hide.includes(id)
        const offset = offsetAt(shot, id, part)
        const now = plus(place, offset)
        bendAs(d, now, offset.fold)
        // Rests as it stands, so a device that turns does not bob. One that someone leans keeps its foot down.
        put(d.group, now, restOf(d, offset.stood ? { ...place, pitch: place.pitch + offset.stood } : place))
        const pictures = d.screens.map((s) => screens[screenOn(id, s.side)])
        // One that has nothing to give way to stays as bright as it is. A hand can open or shut it all the way.
        const ends = !pictures.every(Boolean) ? undefined : id === held ? ([0, 180] as const) : hingeIn(shot, d.spec)
        const inner = d.fold === undefined ? 0 : innerAt(d.fold, ends)
        for (const [i, s] of d.screens.entries()) {
          const bright = s.side === 'inner' ? inner : 1 - inner
          if (s.side) switched(s, bright > 0)
          if (bright) show(s, pictures[i], stripOf(s.side ? deviceBy(d.spec.device, s.side) : d.spec.device))
          s.material.color.set(s.stamp ? '#ffffff' : BLANK).multiplyScalar(bright)
          if (s.lamp) s.lamp.intensity = pictures[i] ? built.set.look!.glow * bright : 0
        }
      }

      const c = cameraAt(shot, part, aspect, (on) => outlines.get(on) ?? outlines.get('all')!)
      const { back } = axes(c.yaw, c.pitch)
      const camera = new THREE.PerspectiveCamera()
      camera.position.set(
        c.target[0] + back[0] * c.distance,
        c.target[1] + back[1] * c.distance,
        c.target[2] + back[2] * c.distance,
      )
      camera.rotation.set(-c.pitch * rad, c.yaw * rad, c.roll * rad, 'YXZ')
      const [rx, ry] = reach(c.lens, aspect)
      const near = Math.max(0.02, c.distance * 0.04)
      const [sx, sy] = [c.shift[0] * 2 * rx * near, c.shift[1] * 2 * ry * near]
      camera.projectionMatrix.makePerspective(
        -rx * near - sx,
        rx * near - sx,
        ry * near - sy,
        -ry * near - sy,
        near,
        600,
      )
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      const moved = film.kit ? all.flatMap((d, i) => (isMoved(d.moved) ? [{ d, on: devices[i]! }] : [])) : []
      if (c.blur === undefined && !moved.length) return { set: built.set, camera, distance: c.distance }

      // Sharp is what stands at that point of the picture, whatever the device's shape and angle are.
      camera.updateMatrixWorld()
      built.set.scene.updateMatrixWorld()
      const eye = new THREE.Raycaster()
      eye.setFromCamera(new THREE.Vector2(...(c.sharp ?? [c.shift[0] * 2, c.shift[1] * 2])), camera)
      const seen = devices.filter((d) => d.group.visible).map((d) => d.group)
      const hit = eye.intersectObjects(seen, true)[0]
      const ahead = camera.getWorldDirection(new THREE.Vector3())
      const sharp = hit?.point.clone()
      const deep = (p: THREE.Vector3) => p.sub(camera.position).dot(ahead)
      let distance = hit ? deep(hit.point) : c.distance
      // Everything up to here goes by where the scene has its devices, so moving one is seen. The focus goes along with it.
      const was = distance
      for (const { d, on } of moved) {
        const own = sharp && inside(on.group, hit!.object) ? on.group.worldToLocal(sharp.clone()) : undefined
        const place = settled(film, d, footing(film, built.set, devices.indexOf(on)), (at) => footAt(on, at))
        bendAs(on, place)
        put(on.group, place, restOf(on, place))
        if (own) distance = deep(on.group.localToWorld(own))
      }
      if (c.blur === undefined) return { set: built.set, camera, distance: c.distance + distance - was }
      return { set: built.set, camera, distance, blur: c.blur }
    },
    footing,
    footAt,
    clear,
  }
}
