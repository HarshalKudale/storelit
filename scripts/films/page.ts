// Draws films with the same code as the app: strips of frames to judge by eye, or whole files.

import { choicesAt } from '../../packages/core/src/film.ts'
import { encodePng } from '../../packages/export/src/index.ts'
import { openRecording } from '../../packages/export/src/video.ts'
import {
  type Film,
  FORMATS,
  type FormatId,
  FPS,
  films,
  framesOf,
  LookId,
  parseFilm,
  secondsOf,
} from '../../packages/films/src/index.ts'
import { filmDrawer, type Light, type Media, makeFilm, openMedia } from '../../packages/render/src/film.ts'
import { loadModels } from '../../packages/render/src/models.ts'
import type { DeviceId } from '../../packages/schema/src/index.ts'

const media = new Map<string, Media>()
await loadModels(async (id) => (await fetch(`/packages/render/models/${id}.glb`)).arrayBuffer())
const asked = new URLSearchParams(location.search)
const light: Light = asked.get('light') === 'traced' ? 'traced' : 'quick'
if (light === 'traced')
  // A browser that has just started offers no graphics card for the first half second.
  for (let tries = 0; navigator.gpu && !(await navigator.gpu.requestAdapter()) && tries < 20; tries++)
    await new Promise((done) => setTimeout(done, 300))
const drawer = filmDrawer(
  (key) => media.get(key),
  async () => ({
    weights: await (await fetch('/packages/render/weights/rt_hdr_alb_nrm.tza')).arrayBuffer(),
    samples: Number(asked.get('samples')) || undefined,
  }),
)

const look = LookId.safeParse(asked.get('look'))
let written: Uint8Array<ArrayBuffer> | undefined
const APPLE: Partial<Record<DeviceId, DeviceId>> = {
  'android-round': 'iphone-pro',
  'android-square': 'iphone',
  phone: 'iphone-notch',
  'android-tablet': 'ipad',
  laptop: 'macbook-pro',
  'laptop-dark': 'macbook-air',
  monitor: 'imac',
  'android-fold': 'iphone-duo',
  'android-fold-open': 'iphone-duo-open',
}
async function job(id: string, slots: Record<string, string>) {
  const own = films.find((f) => f.id === id)!
  const always = asked.get('device') as DeviceId | null
  const fold = asked.get('fold')
  // Only what someone could choose there too.
  const swap = (place: Film['devices'][number]) =>
    (always && choicesAt(place).includes(always) && always) ||
    (asked.get('apple') && APPLE[place.device]) ||
    place.device
  const found = {
    ...own,
    devices: own.devices.map((d) => ({ ...d, device: swap(d), ...(fold ? { fold: Number(fold) } : {}) })),
  }
  const film = look.success ? { ...found, stage: { ...found.stage, look: look.data } } : found
  for (const url of new Set(Object.values(slots)))
    if (!media.has(url)) media.set(url, await openMedia(await (await fetch(url)).blob()))
  return { film, slots }
}
const pixels = (c: OffscreenCanvas) => {
  const copy = new OffscreenCanvas(c.width, c.height)
  const ctx = copy.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(c, 0, 0)
  return ctx.getImageData(0, 0, c.width, c.height).data
}
/** How many values differ, and the largest difference out of 255. */
function compare(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let count = 0
  let most = 0
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i]! - b[i]!)
    if (d) count++
    if (d > most) most = d
  }
  return { count, most }
}

Object.assign(window, {
  list: films.map((f) => ({
    id: f.id,
    seconds: secondsOf(f),
    slots: f.devices.map((d) => d.slot).concat(f.shots.flatMap((s) => Object.values(s.slots))),
  })),
  /** `every` seconds a frame, `across` in a row. */
  async strip(
    id: string,
    slots: Record<string, string>,
    format: FormatId,
    every: number,
    width: number,
    across: number,
  ) {
    const j = await job(id, slots)
    const { width: w, height: h } = FORMATS[format]
    const size = { width, height: Math.round((width * h) / w), fine: 2, light }
    const box = document.getElementById('strip')!
    box.replaceChildren()
    box.style.gridTemplateColumns = `repeat(${across}, auto)`
    const last = (framesOf(j.film) - 1) / FPS
    const times = Array.from({ length: Math.floor(last / every) + 1 }, (_, i) => i * every)
    if (last - times.at(-1)! > every / 4) times.push(last)
    for (const t of times) {
      const drawn = await drawer.draw(j, t, size)
      const c = document.createElement('canvas')
      c.width = size.width
      c.height = size.height
      const ctx = c.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(drawn, 0, 0, c.width, c.height)
      ctx.font = '11px monospace'
      ctx.fillStyle = '#000a'
      ctx.fillRect(0, 0, 38, 15)
      ctx.fillStyle = '#fff'
      ctx.fillText(t.toFixed(2), 4, 11)
      box.append(c)
    }
  },
  /** One moment of a film that is not on the list, as a PNG in base64. */
  async still(data: unknown, slots: Record<string, string>, width: number, height: number, samples?: number) {
    const film = parseFilm(data)
    for (const url of new Set(Object.values(slots)))
      if (!media.has(url)) media.set(url, await openMedia(await (await fetch(url)).blob()))
    const started = performance.now()
    const drawn = await drawer.draw({ film, slots }, 0, {
      width,
      height,
      fine: light === 'traced' ? 1 : 2,
      light,
      samples,
    })
    const flat = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    flat.imageSmoothingQuality = 'high'
    flat.drawImage(drawn, 0, 0, width, height)
    const bytes = encodePng(flat.getImageData(0, 0, width, height).data, width, height, false)
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return { data: btoa(text), ms: Math.round(performance.now() - started) }
  },
  async make(id: string, slots: Record<string, string>, format: FormatId, width?: number) {
    const started = performance.now()
    const j = await job(id, slots)
    const bytes = await makeFilm(drawer, j, format, undefined, { width, light })
    written = bytes!
    let text = ''
    for (let i = 0; i < bytes!.length; i += 32768) text += String.fromCharCode(...bytes!.subarray(i, i + 32768))
    return { data: btoa(text), ms: Math.round(performance.now() - started) }
  },
  /**
   * How far a written film is from its frames drawn again: the worst patch of 16 × 16 (its mean difference out of 255,
   * which finds missing parts) and the most pixels in one frame that are off by more than 48 (which finds specks).
   */
  async check(id: string, slots: Record<string, string>, format: FormatId) {
    const j = await job(id, slots)
    const { width, height } = FORMATS[format]
    const film = await openRecording(new Blob([written!], { type: 'video/mp4' }))
    const both = [0, 1].map(() => new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!)
    const worst = { patch: 0, patchAt: '', specks: 0, specksAt: 0 }
    for (let i = 0; i < framesOf(j.film); i += 5) {
      const frame = await film.at(i / FPS + 0.001)
      frame.draw(both[0]!, 0, 0, width, height)
      frame.close()
      both[1]!.imageSmoothingQuality = 'high'
      both[1]!.drawImage(await drawer.draw(j, i / FPS, { width, height, light }), 0, 0, width, height)
      const [a, b] = both.map((c) => c.getImageData(0, 0, width, height).data) as [Uint8ClampedArray, Uint8ClampedArray]
      const across = Math.ceil(width / 16)
      const patches = new Float32Array(across * Math.ceil(height / 16))
      let specks = 0
      for (let p = 0; p < a.length; p += 4) {
        const d = Math.abs(a[p + 1]! - b[p + 1]!)
        if (d > 48) specks++
        const x = (p / 4) % width
        patches[(((p / 4 - x) / width) >> 4) * across + (x >> 4)]! += d / 256
      }
      const top = patches.reduce((n, v) => Math.max(n, v), 0)
      if (top > worst.patch) {
        const n = patches.indexOf(top)
        Object.assign(worst, { patch: top, patchAt: `frame ${i}, ${(n % across) * 16},${Math.floor(n / across) * 16}` })
      }
      if (specks > worst.specks) Object.assign(worst, { specks, specksAt: i })
    }
    film.close()
    return worst
  },
  /** Whether frames come out the same one after another, alone and backwards. `again` draws one twice in a row. */
  async steady(id: string, slots: Record<string, string>) {
    const j = await job(id, slots)
    const size = { width: 480, height: 270, light }
    const all = framesOf(j.film)
    const at = async (i: number) => pixels(await drawer.draw(j, i / FPS, size))
    const kept = new Map<number, Uint8ClampedArray>()
    const again: string[] = []
    for (let i = 0; i < all; i++) {
      const p = await at(i)
      if ((all - 1 - i) % 13) continue
      kept.set(i, p)
      const { count, most } = compare(p, await at(i))
      if (count) again.push(`${i}: ${count} by ${most}`)
    }
    const alone: string[] = []
    for (let i = all - 1; i >= 0; i -= 13) {
      const { count, most } = compare(kept.get(i)!, await at(i))
      if (count) alone.push(`${i}: ${count} by ${most}`)
    }
    return { values: size.width * size.height * 4, again, alone }
  },
})
