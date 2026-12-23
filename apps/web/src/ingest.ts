/** Reads what a dropped file is from the file itself. The user fills in nothing. */
import { type Asset, type AssetPlatform, FILE_NAMES } from '@assetkit/schema'
import { api } from './api'
import { EXTENSIONS, typeOf } from './files'
import { drawable, SVG, svgRemark } from './svg'

export function classify(f: {
  name: string
  mime: string
  width: number
  height: number
  transparent: boolean
}): Pick<Asset, 'kind' | 'orientation'> {
  const ratio = f.width / f.height
  const orientation = ratio > 1.05 ? 'landscape' : ratio < 0.95 ? 'portrait' : 'square'
  if (f.mime.startsWith('video/') || f.mime === 'image/gif') return { kind: 'recording', orientation }
  // Nobody takes a screenshot as an SVG.
  const logo =
    f.mime === SVG || /logo|icon/i.test(f.name) || (orientation === 'square' && (f.transparent || f.width <= 1024))
  return { kind: logo ? 'logo' : 'screenshot', orientation }
}

function videoSize(file: Blob) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      resolve({ width: video.videoWidth, height: video.videoHeight })
      URL.revokeObjectURL(url)
    }
    video.onerror = () => {
      reject(new Error('This browser cannot read the video.'))
      URL.revokeObjectURL(url)
    }
    video.src = url
  })
}

function sample(image: ImageBitmap, max: number) {
  const s = Math.min(1, max / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * s)),
    Math.max(1, Math.round(image.height * s)),
  )
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data
}

/** What a file is, read from the file itself. */
export async function inspect(file: Blob, name: string) {
  let size: { width: number; height: number }
  let transparent = false
  if (file.type.startsWith('video/')) size = await videoSize(file)
  else {
    const image = await createImageBitmap(await drawable(file))
    size = { width: image.width, height: image.height }
    const data = sample(image, 128)
    for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) transparent = true
    image.close()
  }
  return { ...classify({ name, mime: file.type, ...size, transparent }), ...size }
}

/** Adds a file to the project's folder. `remark` is something the user should know about it. */
export async function importFile(
  file: File,
  projectId: string,
  platform?: AssetPlatform,
): Promise<{ asset: Asset; remark?: string }> {
  const mime = typeOf(file)
  const extension = mime && EXTENSIONS[mime]
  if (!extension) throw new Error(`Not a supported file. Use ${FILE_NAMES}.`)
  const data = file.type === mime ? file : new Blob([file], { type: mime })
  const found = await inspect(data, file.name)
  const asset: Asset = {
    id: crypto.randomUUID(),
    ...found,
    ...(platform && found.kind !== 'logo' ? { platform } : {}),
    ...(await api.addAsset(projectId, extension, data)),
    name: file.name,
    mime,
  }
  return { asset, remark: await svgRemark(data) }
}

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** The two strongest distinct colours in the logo, ignoring whites, blacks and greys. */
export async function brandColours(logo: Blob) {
  const image = await createImageBitmap(await drawable(logo))
  const data = sample(image, 96)
  image.close()
  const buckets = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!]
    const max = Math.max(r, g, b)
    if (a < 200 || max < 50 || max - Math.min(r, g, b) < 40) continue
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const t = buckets.get(key) ?? [0, 0, 0, 0]
    buckets.set(key, [t[0] + 1, t[1] + r, t[2] + g, t[3] + b])
  }
  const sorted = [...buckets.values()]
    .sort((a, b) => b[0] - a[0])
    .map((b) => [b[1] / b[0], b[2] / b[0], b[3] / b[0]] as const)
  const first = sorted[0]
  if (!first) return null
  const second = sorted.find((c) => Math.hypot(c[0] - first[0], c[1] - first[1], c[2] - first[2]) > 90) ?? first
  return { primary: hex(first), accent: hex(second) }
}
