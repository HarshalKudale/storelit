/**
 * Photographed sets and things. A file does not hold colours but light: how much of it falls on what is painted in each
 * colour of the theme. Laying the colours in gives the same photograph in any palette. Made by `scripts/sets`.
 */
import type { SceneJob } from '@storelit/core'
import { hexToRgb } from '@storelit/schema'
import { type Layer, SCENERY, type Scenery, type SceneryId, type Theme } from '@storelit/templates'

/** One photograph as two pictures. Red, green and blue are the light on ground, accent and alt; then on white, ink, and what it covers. */
export interface Photo {
  light: ImageBitmap
  rest: ImageBitmap
}
export type SetLayer = Extract<Layer, { type: 'set' }>
export type ThingLayer = Extract<Layer, { type: 'thing' }>
type Part = 'back' | 'front'
type Size = 'small' | 'full'

const partOf = (layer: SetLayer | ThingLayer): Part => (layer.type === 'set' ? layer.part : 'back')
export const sceneryOf = (layer: SetLayer | ThingLayer): SceneryId => (layer.type === 'set' ? layer.set : layer.thing)
/** Which photograph a layer shows, by the name of its files. None for the front of a set that has no such part. */
export const photoOf = (layer: SetLayer | ThingLayer): string | undefined => {
  const id = sceneryOf(layer)
  if (partOf(layer) === 'back') return id
  return (SCENERY[id] as Scenery).front ? `${id}.front` : undefined
}

/** Small ones are stored this much smaller. */
export const SMALLER = 4
/** Names of the two files of a photograph. */
export const filesOf = (photo: string, size: Size) =>
  (['light', 'rest'] as const).map((which) => `${photo}.${which}${size === 'small' ? '.small' : ''}.avif`) as [
    string,
    string,
  ]

/** Large photographs take a lot of memory, and a row of pictures shows the same one. */
const KEPT = 4
/**
 * Hands out the photographs that a job needs, read from wherever the files are. Small ones where the picture is small,
 * so that a page full of previews opens at once.
 */
export function sceneryLoader(read: (file: string) => Promise<Blob>) {
  const small = new Map<string, Promise<Photo>>()
  const full = new Map<string, Promise<Photo>>()
  const load = async (photo: string, size: Size): Promise<Photo> => {
    const bitmap = async (file: string) => createImageBitmap(await read(file), { colorSpaceConversion: 'none' })
    const [light, rest] = await Promise.all(filesOf(photo, size).map(bitmap))
    return { light: light!, rest: rest! }
  }
  const get = (photo: string, size: Size) => {
    const all = size === 'small' ? small : full
    const found = all.get(photo) ?? load(photo, size)
    // The one used last is kept longest.
    all.delete(photo)
    all.set(photo, found)
    found.catch(() => all.delete(photo))
    if (size === 'full')
      for (const [old, late] of [...full].slice(0, -KEPT)) {
        full.delete(old)
        void late.then((p) => {
          p.light.close()
          p.rest.close()
        })
      }
    return found
  }
  return async (job: Pick<SceneJob, 'scene' | 'frame' | 'hidden'>, scale: number): Promise<Record<string, Photo>> => {
    const wanted = new Map<string, Size>()
    for (const layer of job.scene.layers) {
      if ((layer.type !== 'set' && layer.type !== 'thing') || job.hidden.includes(layer.id)) continue
      const photo = photoOf(layer)
      if (!photo) continue
      const { width, wide: all } = SCENERY[sceneryOf(layer)] as Scenery
      const seen = layer.type === 'set' ? width * (layer.wide / all) : width
      const drawn = Math.abs(layer.w) * job.frame.width * scale
      // A little larger than it is does not show.
      if (drawn > (seen / SMALLER) * 1.25) wanted.set(photo, 'full')
      else if (!wanted.has(photo)) wanted.set(photo, 'small')
    }
    const found = await Promise.all([...wanted].map(async ([photo, size]) => [photo, await get(photo, size)] as const))
    return Object.fromEntries(found)
  }
}

/** What each of the five paints of a photograph is in this theme, as light: red, green and blue from 0 to 1. */
type Palette = [number, number, number][]
const PAINTS = ['ground', 'accent', 'alt', 'white', 'ink'] as const
const toLight = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
function paletteFor(theme: Theme, paint: SetLayer['paint']): Palette {
  const named = (name: string) =>
    name === 'ground' || name === 'ink' || name === 'accent' || name === 'alt' ? theme[name] : name
  return PAINTS.map((p) => {
    const hex = named(paint?.[p] ?? (p === 'white' ? '#ffffff' : p))
    return hexToRgb(hex).map((v) => toLight(v / 255)) as [number, number, number]
  })
}

/** Light from 0 to 4 as a value from 0 to 255. What is brighter than white fades into it, as on film. */
const STEPS = 65536
const BRIGHTEST = 4
const KNEE = 0.82
const toValue = Uint8ClampedArray.from({ length: STEPS }, (_, i) => {
  const x = (i / (STEPS - 1)) * BRIGHTEST
  const v = x < KNEE ? x : KNEE + (1 - KNEE) * Math.tanh((x - KNEE) / (1 - KNEE))
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
})

/** The part of a photograph that is seen, in pixels of the large one. */
export interface Seen {
  x: number
  y: number
  w: number
  h: number
}
/** The photograph in the theme's colours, `width` by `height` pixels. */
export function developPhoto(
  photo: Photo,
  layer: SetLayer | ThingLayer,
  theme: Theme,
  seen: Seen,
  width: number,
  height: number,
) {
  const { light: most, width: whole } = SCENERY[sceneryOf(layer)] as Scenery
  // What stands in front, and a thing, has nothing round it.
  const cut = layer.type === 'thing' || layer.part === 'front'
  const by = photo.light.width / whole
  const pixels = (image: ImageBitmap) => {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, seen.x * by, seen.y * by, seen.w * by, seen.h * by, 0, 0, width, height)
    return { canvas, ctx, image: ctx.getImageData(0, 0, width, height) }
  }
  const out = pixels(photo.light)
  const a = out.image.data
  const b = pixels(photo.rest).image.data
  // Each stored value as light on one paint, for the three colours of the screen.
  const tables = paletteFor(theme, layer.paint).map(([red, green, blue]) => {
    const table = new Float32Array(256 * 3)
    for (let v = 0; v < 256; v++) {
      const l = ((v / 255) ** 2.2 * most * (STEPS - 1)) / BRIGHTEST
      table[v * 3] = l * red
      table[v * 3 + 1] = l * green
      table[v * 3 + 2] = l * blue
    }
    return table
  }) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array]
  const [ground, accent, alt, white, ink] = tables
  const top = STEPS - 1
  for (let i = 0; i < a.length; i += 4) {
    const [g, c, t, w, k] = [a[i]! * 3, a[i + 1]! * 3, a[i + 2]! * 3, b[i]! * 3, b[i + 1]! * 3]
    const covers = b[i + 2]!
    for (let n = 0; n < 3; n++) {
      const l = ground[g + n]! + accent[c + n]! + alt[t + n]! + white[w + n]! + ink[k + n]!
      a[i + n] = toValue[l > top ? top : l | 0]!
    }
    a[i + 3] = cut ? covers : 255
  }
  out.ctx.putImageData(out.image, 0, 0)
  return out.canvas
}
