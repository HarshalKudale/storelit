/**
 * What floors and things are made of. Every surface is computed here from fixed seeds: no pictures, nothing downloaded.
 * A surface is a tile that repeats without a seam, with shades of the colour it is given, so any stone comes in any colour.
 */
import type { SurfaceId } from '@storelit/films'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Kind = Exclude<SurfaceId, 'matte' | 'gloss'>
interface Point {
  /** Part of the colour that is left, for red, green and blue. */
  shade: readonly [number, number, number]
  rough: number
  /** 0 to 1. Only fine relief: 256 steps would show on a slow slope. */
  high: number
}
interface Recipe {
  /** Length of one tile, in units of the scene. */
  tile: number
  /** Height of the relief, in units of the scene. */
  relief: number
  metal: number
  /** Edges are cut this round. */
  edge: number
  /** Sets up what a point of the tile is made of, for `u` and `v` from 0 to 1. */
  make(): (u: number, v: number) => Point
}

/** A fixed number from 0 to 1 for a point of a grid. */
function dice(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}
const mod = (n: number, by: number) => ((n % by) + by) % by
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
type Field = (u: number, v: number) => number
/** Soft noise from 0 to 1 that repeats after `nx` and `ny` cells, for a point counted in cells. */
function soft(nx: number, ny: number, seed: number): Field {
  const cells = new Float32Array(nx * ny)
  for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++) cells[i++] = dice(x, y, seed)
  return (x, y) => {
    const [fx, fy] = [Math.floor(x), Math.floor(y)]
    const tx = smooth(x - fx)
    const x0 = mod(fx, nx)
    const x1 = x0 + 1 === nx ? 0 : x0 + 1
    const y0 = mod(fy, ny)
    const [a, b] = [y0 * nx, y0 + 1 === ny ? 0 : (y0 + 1) * nx]
    const top = cells[a + x0]! + (cells[a + x1]! - cells[a + x0]!) * tx
    const low = cells[b + x0]! + (cells[b + x1]! - cells[b + x0]!) * tx
    return top + (low - top) * smooth(y - fy)
  }
}
/** Noise on noise, each twice as fine and half as strong. `u` and `v` run from 0 to 1 over a tile. */
function cloud(nx: number, ny: number, seed: number, layers: number): Field {
  const parts = Array.from({ length: layers }, (_, n) => {
    const [x, y] = [nx * 2 ** n, ny * 2 ** n]
    return { x, y, at: soft(x, y, seed + n * 17), weight: 0.5 ** n / (2 - 0.5 ** (layers - 1)) }
  })
  return (u, v) => {
    let sum = 0
    for (const p of parts) sum += p.at(u * p.x, v * p.y) * p.weight
    return sum
  }
}
/** Pixels along a tile. */
const FINE = 2048
/** The same, worked out for few points and drawn between them: for what changes slowly. */
function slow(f: Field, n = 512): Field {
  const kept = new Float32Array(n * n)
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) kept[i++] = f(x / n, y / n)
  return (u, v) => {
    const [x, y] = [u * n, v * n]
    const [fx, fy] = [Math.floor(x), Math.floor(y)]
    const x0 = mod(fx, n)
    const x1 = x0 + 1 === n ? 0 : x0 + 1
    const y0 = mod(fy, n)
    const [a, b] = [y0 * n, y0 + 1 === n ? 0 : (y0 + 1) * n]
    const top = kept[a + x0]! + (kept[a + x1]! - kept[a + x0]!) * (x - fx)
    const low = kept[b + x0]! + (kept[b + x1]! - kept[b + x0]!) * (x - fx)
    return top + (low - top) * (y - fy)
  }
}
/** Round pits: how deep each pixel of a tile lies in one, 0 to 1. `some` is the part of the `n` by `n` cells with one. */
function pits(n: number, seed: number, some: number): Field {
  const deep = new Float32Array(FINE * FINE)
  const cell = FINE / n
  for (let cy = 0; cy < n; cy++)
    for (let cx = 0; cx < n; cx++) {
      if (dice(cx, cy, seed) > some) continue
      const [mx, my] = [(cx + dice(cx, cy, seed + 1)) * cell, (cy + dice(cx, cy, seed + 2)) * cell]
      const wide = (0.08 + dice(cx, cy, seed + 3) ** 3 * 0.34) * cell
      for (let y = Math.ceil(my - wide); y <= my + wide; y++)
        for (let x = Math.ceil(mx - wide); x <= mx + wide; x++) {
          const i = mod(y, FINE) * FINE + mod(x, FINE)
          deep[i] = Math.max(deep[i]!, 1 - ramp(wide * 0.55, wide, Math.hypot(x - mx, y - my)))
        }
    }
  return (u, v) => deep[Math.round(v * FINE) * FINE + Math.round(u * FINE)]!
}
const grey = (v: number) => [v, v, v] as const

const RECIPES: Record<Kind, Recipe> = {
  plaster: {
    tile: 5,
    relief: 0.012,
    metal: 0,
    edge: 0.03,
    make() {
      const [wide, fine] = [slow(cloud(3, 3, 11, 4)), cloud(40, 40, 12, 5)]
      return (u, v) => {
        const f = fine(u, v)
        return { shade: grey(0.93 + (wide(u, v) - 0.5) * 0.1 + (f - 0.5) * 0.05), rough: 0.9, high: f }
      }
    },
  },
  concrete: {
    tile: 4,
    relief: 0.02,
    metal: 0,
    edge: 0.014,
    make() {
      const [wide, stain, fine] = [slow(cloud(3, 3, 21, 5)), slow(cloud(5, 2, 22, 5)), cloud(90, 90, 23, 4)]
      const [large, small] = [pits(26, 24, 0.22), pits(70, 25, 0.16)]
      return (u, v) => {
        const [w, f] = [wide(u, v), fine(u, v)]
        const pit = Math.max(large(u, v), small(u, v) * 0.8)
        const shade = 0.82 + (w - 0.5) * 0.34 + (stain(u, v) - 0.5) * 0.16 + (f - 0.5) * 0.16
        return { shade: grey(shade * (1 - pit * 0.5)), rough: 0.86 - w * 0.12, high: 0.72 * f + 0.28 - pit * 0.28 }
      }
    },
  },
  stone: {
    tile: 4,
    relief: 0.05,
    metal: 0,
    edge: 0.02,
    make() {
      const [wide, rough, speck] = [slow(cloud(4, 4, 31, 5)), cloud(22, 22, 32, 6), soft(420, 420, 33)]
      return (u, v) => {
        const w = wide(u, v)
        const r = rough(u + (w - 0.5) * 0.04, v)
        const pale = speck(u * 420, v * 420) > 0.86 ? 0.22 : 0
        return { shade: grey(0.6 + (w - 0.5) * 0.4 + (r - 0.5) * 0.5 + pale), rough: 0.74 - pale * 0.6, high: r }
      }
    },
  },
  marble: {
    tile: 6,
    relief: 0,
    metal: 0,
    edge: 0.012,
    make() {
      // Veins run where slow noise crosses its middle; bending the plane first makes them wander.
      const [bendX, bendY] = [slow(cloud(2, 2, 41, 5)), slow(cloud(2, 2, 42, 5))]
      const [strong, faint, fine] = [cloud(2, 3, 43, 5), cloud(4, 5, 45, 4), cloud(9, 7, 48, 3)]
      const [where, thick, cloudy] = [slow(cloud(3, 3, 44, 3)), slow(cloud(6, 6, 47, 3)), slow(cloud(3, 3, 46, 5))]
      const vein = (x: number, thin: number) => 1 - ramp(0, thin, Math.abs(x - 0.5))
      return (u, v) => {
        const a = u + (bendX(u, v) - 0.5) * 0.4
        const b = v + (bendY(u, v) - 0.5) * 0.4 + a
        const t = 0.35 + thick(u, v) * 1.3
        const some = ramp(0.34, 0.54, where(u, v))
        const s = strong(a, b)
        // A soft grey cloud lies along each strong vein.
        const dark = Math.min(
          1,
          vein(s, 0.012 * t) * some * 0.75 +
            vein(s, 0.09) * some * 0.22 +
            vein(faint(a, b), 0.009 * t) * 0.32 +
            vein(fine(a, b), 0.008) * 0.1,
        )
        const base = 0.95 + (cloudy(a, b) - 0.5) * 0.16
        return {
          shade: [base * (1 - dark * 0.8), base * (1 - dark * 0.78), base * (1 - dark * 0.73)],
          rough: 0.13 + dark * 0.05,
          high: 0,
        }
      }
    },
  },
  wood: {
    tile: 7,
    relief: 0.006,
    metal: 0,
    edge: 0.03,
    make() {
      // The grain runs along u.
      const [sway, rings, line, pore] = [
        slow(cloud(2, 3, 51, 4)),
        cloud(1, 14, 52, 4),
        cloud(5, 190, 53, 3),
        soft(34, 640, 54),
      ]
      return (u, v) => {
        const s = (sway(u, v) - 0.5) * 0.16
        const r = rings(u, v + s)
        const band = 0.5 + 0.5 * Math.sin((v + s) * Math.PI * 2 * 9 + r * 9)
        const l = line(u, v + s * 0.35)
        const p = ramp(0.66, 0.8, pore(u * 34, (v + s * 0.2) * 640))
        const tone = 0.62 + band * 0.18 + (l - 0.5) * 0.34 + (r - 0.5) * 0.3 - p * 0.2
        // Dark wood is redder than light wood.
        return {
          shade: [Math.min(1, tone * 1.1), tone * 0.97, tone * 0.86],
          rough: 0.44 + p * 0.25 + (l - 0.5) * 0.12,
          high: 0.8 - p * 0.8 + (l - 0.5) * 0.3,
        }
      }
    },
  },
  metal: {
    tile: 4,
    relief: 0.0012,
    metal: 1,
    edge: 0.02,
    make() {
      const hair = cloud(3, 420, 61, 2)
      return (u, v) => {
        const h = hair(u, v)
        return { shade: grey(0.9 + (h - 0.5) * 0.14), rough: 0.3 + (h - 0.5) * 0.18, high: h }
      }
    },
  },
}

export interface Surface {
  map: THREE.Texture
  roughnessMap: THREE.Texture
  bumpMap?: THREE.Texture
  bumpScale: number
  metalness: number
  /** The middle of all shades, so that a thing comes out as bright as its colour. */
  mean: number
  /** Turns lengths of the scene into parts of a tile. */
  tile: number
  edge: number
}
const SEEN = Uint8Array.from({ length: 4096 }, (_, n) => Math.round((n / 4095) ** (1 / 2.2) * 255))
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)))
/** A surface's look, computed once and kept. */
const kept = new Map<Kind, Surface>()
export function surfaceOf(kind: Kind): Surface {
  const found = kept.get(kind)
  if (found) return found
  const { make, tile, relief, metal, edge } = RECIPES[kind]
  const at = make()
  const [colour, rough, bump] = [0, 1, 2].map(() => new Uint8Array(FINE * FINE * 4).fill(255)) as [
    Uint8Array<ArrayBuffer>,
    Uint8Array<ArrayBuffer>,
    Uint8Array<ArrayBuffer>,
  ]
  let sum = 0
  for (let y = 0, i = 0; y < FINE; y++)
    for (let x = 0; x < FINE; x++, i += 4) {
      const p = at(x / FINE, y / FINE)
      sum += p.shade[1]
      for (let c = 0; c < 3; c++) {
        // Shades are parts of light, a picture holds them as the eye sees them.
        colour[i + c] = SEEN[Math.min(4095, Math.max(0, Math.round(p.shade[c]! * 4095)))]!
        rough[i + c] = byte(p.rough)
        bump[i + c] = byte(p.high)
      }
    }
  const texture = (data: Uint8Array<ArrayBuffer>, space: THREE.ColorSpace) => {
    const t = new THREE.DataTexture(data, FINE, FINE, THREE.RGBAFormat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.colorSpace = space
    t.needsUpdate = true
    return t
  }
  const made: Surface = {
    map: texture(colour, THREE.SRGBColorSpace),
    roughnessMap: texture(rough, THREE.NoColorSpace),
    ...(relief ? { bumpMap: texture(bump, THREE.NoColorSpace) } : {}),
    bumpScale: relief,
    metalness: metal,
    mean: sum / (FINE * FINE),
    tile,
    edge,
  }
  kept.set(kind, made)
  return made
}

/**
 * Lays a surface on a shape: each face takes the plane it lies closest to, measured in the scene, so that nothing is
 * stretched. Round it goes around the upright axis. `turn` moves it, so that two blocks never show the same spot.
 */
export function wrapped(from: THREE.BufferGeometry, tile: number, turn = 0, round = false): THREE.BufferGeometry {
  const g = from.index ? from.toNonIndexed() : from
  if (g !== from) from.dispose()
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  let reach = 0
  for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)))
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ]
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    n.crossVectors(b.sub(a), c.sub(a))
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
    let first: number | undefined
    for (let k = i; k < i + 3; k++) {
      const [px, py, pz] = [p.getX(k), p.getY(k), p.getZ(k)]
      let [s, t] = y >= x && y >= z ? [px, pz] : x >= z ? [pz, py] : [px, py]
      if (round && y < Math.hypot(x, z)) {
        // Angles are counted on from the face's first corner, or the face at the seam would run all the way back.
        let angle = Math.atan2(pz, px)
        first ??= angle
        if (angle - first > Math.PI) angle -= Math.PI * 2
        if (first - angle > Math.PI) angle += Math.PI * 2
        ;[s, t] = [angle * reach, py]
      }
      uv[k * 2] = s / tile + turn
      uv[k * 2 + 1] = t / tile + turn * 0.618
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
/** A number from 0 to 1 that goes with a name. */
export const turnOf = (name: string) => {
  let h = 2166136261
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) / 4294967296
}

/** Noise in space, from -1 to 1. */
function noise3(x: number, y: number, z: number, seed: number) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [tx, ty] = [smooth(x - ix), smooth(y - iy)]
  const flat = (n: number) => {
    const at = (dx: number, dy: number) => dice(ix + dx + 512, iy + dy + 512, seed + n * 101)
    return mix(mix(at(0, 0), at(1, 0), tx), mix(at(0, 1), at(1, 1), tx), ty)
  }
  return mix(flat(iz), flat(iz + 1), smooth(z - iz)) * 2 - 1
}
/**
 * A boulder: a ball cut by planes, then worn. Flat on top, so that something can stand on it, and flat below.
 * As wide, high and deep as told, standing with its middle at the origin.
 */
function carved(w: number, h: number, d: number, seed: number): THREE.BufferGeometry {
  const s = Math.floor(seed * 1e6)
  const cuts = Array.from({ length: 16 }, (_, n) => {
    const turn = (n + dice(n, 1, s) * 0.9) * 2.3999632
    const up = 0.95 - (n / 15) * 1.5 + (dice(n, 2, s) - 0.5) * 0.3
    const flat = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, Math.abs(up)) ** 2))
    return {
      to: new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat).normalize(),
      at: 0.72 + dice(n, 3, s) * 0.2,
    }
  })
  const ball = new THREE.IcosahedronGeometry(1, 90)
  ball.deleteAttribute('uv')
  ball.deleteAttribute('normal')
  const p = ball.getAttribute('position')
  const v = new THREE.Vector3()
  const TOP = 0.5
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let far = 1
    for (const { to, at } of cuts) {
      const along = v.dot(to)
      if (along > 0) far = Math.min(far, at / along)
    }
    let worn = 0
    for (let n = 0, k = 2.1, weight = 0.05; n < 6; n++, k *= 2.05, weight *= 0.52)
      worn += noise3(v.x * k, v.y * k, v.z * k + 40, s + n) * weight
    far *= 1 + worn
    v.multiplyScalar(far)
    // The top is nearly level, the foot sits on the floor.
    const over = v.y - TOP
    if (over > 0) v.y = TOP + noise3(v.x * 9, v.z * 9, 3, s + 9) * 0.004 * Math.min(1, over * 12) - 0.004
    v.y = Math.max(v.y, -0.62)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  ball.computeBoundingBox()
  const box = ball.boundingBox!
  const size = box.getSize(new THREE.Vector3())
  const mid = box.getCenter(new THREE.Vector3())
  ball.translate(-mid.x, -mid.y, -mid.z)
  ball.scale(w / size.x, h / size.y, d / size.z)
  // Shared corners let the light run over it without a face showing.
  const whole = mergeVertices(ball, Math.min(w, h, d) * 1e-4)
  ball.dispose()
  whole.computeVertexNormals()
  return whole
}
/** The last ones carved. It takes a third of a second, and each way of drawing or measuring a set asks for its own. */
const rocks = new Map<string, THREE.BufferGeometry>()
export function rock(...as: Parameters<typeof carved>): THREE.BufferGeometry {
  const key = as.join()
  const known = rocks.get(key) ?? carved(...as)
  rocks.delete(key)
  rocks.set(key, known)
  if (rocks.size > 3) rocks.delete(rocks.keys().next().value!)
  return known.clone()
}

/**
 * What stands between the sun and the set, out of the picture: it is only seen as shadow. Drawn flat, about two units
 * across, its middle at the origin.
 */
export function shade(kind: 'window' | 'blinds' | 'leaves'): THREE.Shape[] {
  const bar = (x: number, y: number, w: number, h: number) => {
    const s = new THREE.Shape()
    s.moveTo(x - w / 2, y - h / 2)
    s.lineTo(x + w / 2, y - h / 2)
    s.lineTo(x + w / 2, y + h / 2)
    s.lineTo(x - w / 2, y + h / 2)
    s.closePath()
    return s
  }
  // The wall round the opening.
  const wall = [bar(-1.9, 0, 1.8, 5.6), bar(1.9, 0, 1.8, 5.6), bar(0, 2.075, 2, 1.45), bar(0, -2.075, 2, 1.45)]
  if (kind === 'window') return [...wall, bar(0, 0, 0.07, 2.7), bar(0, 0.42, 2, 0.07), bar(0, -0.46, 2, 0.07)]
  if (kind === 'blinds') return [...wall, ...Array.from({ length: 14 }, (_, n) => bar(0, -1.28 + n * 0.197, 2, 0.105))]
  const leaf = (x: number, y: number, long: number, wide: number, turn: number) => {
    const s = new THREE.Shape()
    const put = (a: number, b: number): [number, number] => [
      x + a * Math.cos(turn) - b * Math.sin(turn),
      y + a * Math.sin(turn) + b * Math.cos(turn),
    ]
    s.moveTo(...put(0, 0))
    s.bezierCurveTo(...put(long * 0.25, wide), ...put(long * 0.7, wide * 0.8), ...put(long, 0))
    s.bezierCurveTo(...put(long * 0.7, -wide * 0.8), ...put(long * 0.25, -wide), ...put(0, 0))
    return s
  }
  // Three twigs that hang in from the sides, with leaves in pairs along each.
  return [
    { from: [-1.7, 1.3], to: [0.4, 0.3], n: 13 },
    { from: [-1.6, -0.35], to: [-0.1, -1.1], n: 9 },
    { from: [1.8, 1.4], to: [0.8, 0.25], n: 8 },
  ].flatMap(({ from, to, n }, twig) => {
    const [fx, fy, tx, ty] = [from[0]!, from[1]!, to[0]!, to[1]!]
    const turn = Math.atan2(ty - fy, tx - fx)
    return Array.from({ length: n }, (_, i) => {
      const t = (i + 0.6) / n
      const [x, y] = [mix(fx, tx, t), mix(fy, ty, t) + Math.sin(t * 3) * 0.12]
      const size = 0.5 - t * 0.18 + dice(i, twig, 7) * 0.14
      return [1, -1].map((side) =>
        leaf(
          x,
          y,
          size,
          size * 0.19,
          turn + side * (0.75 + dice(i, twig + side, 8) * 0.35) + (dice(i, twig, 9) - 0.5) * 0.3,
        ),
      )
    }).flat()
  })
}
