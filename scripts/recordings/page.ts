// Plays the screens of a sample product as somebody using it would: taps, pushes and a moving pointer.
import { writeFilm } from '../../packages/export/src/video.ts'

export interface Play {
  files: string[]
  width: number
  height: number
  /** `push` slides in as phones do, `swap` changes at once as pages do. */
  how: 'push' | 'swap'
  /** Where each screen is pressed before the next, as fractions of it. */
  presses: [number, number][]
}
const FPS = 30
const HOLD = 1.5
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
async function play({ files, width, height, how, presses }: Play) {
  const images = await Promise.all(files.map(async (f) => createImageBitmap(await (await fetch(f)).blob())))
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.imageSmoothingQuality = 'high'
  const out = await writeFilm(canvas, FPS)
  const total = Math.round(files.length * HOLD * FPS)
  const put = (i: number, x: number, dark = 0) => {
    ctx.drawImage(images[i]!, x, 0, width, height)
    if (dark) {
      ctx.fillStyle = `rgba(0,0,0,${dark})`
      ctx.fillRect(x, 0, width, height)
    }
  }
  for (let f = 0; f < total; f++) {
    const t = f / FPS
    const i = Math.min(files.length - 1, Math.floor(t / HOLD))
    const into = t - i * HOLD
    const slide = how === 'push' && i > 0 ? smooth(into / 0.36) : 1
    if (slide < 1) put(i - 1, -width * 0.3 * slide, 0.25 * slide)
    put(i, width * (1 - slide))
    const [x, y] = presses[i % presses.length]!
    const press = into - (HOLD - 0.35)
    if (how === 'swap') {
      // A pointer on its way to the next press.
      const [px, py] = presses[(i + presses.length - 1) % presses.length]!
      const go = smooth((into - 0.3) / 0.75)
      const s = width / 60
      const at = [(px + (x - px) * go) * width, (py + (y - py) * go) * height] as const
      ctx.save()
      ctx.translate(at[0], at[1])
      ctx.scale(press > 0 ? s * 0.86 : s, press > 0 ? s * 0.86 : s)
      const arrow = new Path2D('M0 0V1.5L.38 1.16.62 1.72.86 1.62.62 1.07H1.12Z')
      ctx.fillStyle = '#111'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 0.12
      ctx.fill(arrow)
      ctx.stroke(arrow)
      ctx.restore()
    } else if (press > 0 && i < files.length - 1) {
      ctx.fillStyle = `rgba(60,60,60,${0.38 * (1 - smooth(press / 0.35))})`
      ctx.beginPath()
      ctx.arc(x * width, y * height, width * (0.045 + 0.05 * smooth(press / 0.35)), 0, Math.PI * 2)
      ctx.fill()
    }
    await out.add(f)
  }
  const bytes = await out.finish()
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
Object.assign(window, { play })
