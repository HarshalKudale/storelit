// Draws films that tell about a product with the same code as the app.
import { fontReady } from '../../apps/web/src/worker/fonts.ts'
import { applyChange, filmDocument, planFilm } from '../../packages/core/src/index.ts'
import { FORMATS, type FormatId, FPS, framesOf, secondsOf, stories } from '../../packages/films/src/index.ts'
import { filmDrawer, type Light, type Media, makeFilm, openMedia } from '../../packages/render/src/film.ts'
import { loadModels } from '../../packages/render/src/models.ts'
import type { Product } from '../../packages/schema/src/index.ts'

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
async function plan(id: string, product: Product, paths: Record<string, string>, change: unknown) {
  const film = stories.find((f) => f.id === id)!
  const own = change ? applyChange(product, change) : product
  const planned = planFilm(own, film, filmDocument(own))
  const { job } = planned
  for (const hash of [...Object.values(job.slots), ...(job.logo ? [job.logo] : [])])
    if (!media.has(hash)) media.set(hash, await openMedia(await (await fetch(paths[hash]!)).blob()))
  await fontReady(job.film.type?.font ?? 'inter')
  return planned
}

Object.assign(window, {
  list: stories.map((f) => ({ id: f.id, phone: f.devices.some((d) => d.slot.startsWith('phone')) })),
  /** `every` seconds a frame, in rows, and what is to be known about the film. */
  async strip(
    id: string,
    product: Product,
    paths: Record<string, string>,
    format: FormatId,
    every: number,
    width: number,
    [across, change]: [number, unknown],
  ) {
    const { job, issues, missing } = await plan(id, product, paths, change)
    const { width: w, height: h } = FORMATS[format]
    const height = Math.round((width * h) / w)
    const box = document.getElementById('strip')!
    box.replaceChildren()
    box.style.gridTemplateColumns = `repeat(${across}, auto)`
    const last = (framesOf(job.film) - 1) / FPS
    for (let t = 0; t <= last + every - 0.01; t += every) {
      const at = Math.min(t, last)
      const drawn = await drawer.draw(job, at, { width, height, fine: 2, light })
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const ctx = c.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(drawn, 0, 0, width, height)
      ctx.font = '11px monospace'
      ctx.fillStyle = '#000a'
      ctx.fillRect(0, 0, 38, 15)
      ctx.fillStyle = '#fff'
      ctx.fillText(at.toFixed(2), 4, 11)
      box.append(c)
    }
    return [`${secondsOf(job.film).toFixed(1)} s`, missing ?? '', ...issues.map((i) => `\n  ${i.message}`)].join(' ')
  },
  async make(id: string, product: Product, paths: Record<string, string>, format: FormatId, change: unknown) {
    const { job } = await plan(id, product, paths, change)
    const started = performance.now()
    const bytes = await makeFilm(drawer, job, format, undefined, { light })
    let text = ''
    for (let i = 0; i < bytes!.length; i += 32768) text += String.fromCharCode(...bytes!.subarray(i, i + 32768))
    return { data: btoa(text), ms: Math.round(performance.now() - started) }
  },
})
