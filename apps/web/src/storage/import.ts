import { guessAsset } from '@assetkit/export'
import { type Asset, type Platform, SCHEMA_VERSION } from '@assetkit/schema'
import { opfs } from './blobs'

const IMAGES = ['image/png', 'image/jpeg', 'image/webp']
const VIDEOS = ['video/mp4', 'video/webm', 'video/quicktime']
export const ACCEPT = [...IMAGES, 'image/gif', ...VIDEOS].join(',')

function videoInfo(file: Blob) {
  return new Promise<{ width: number; height: number; durationMs: number }>((resolve, reject) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    const done = () => URL.revokeObjectURL(url)
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        durationMs: Math.round((video.duration || 0) * 1000),
      })
      done()
    }
    video.onerror = () => {
      reject(new Error('This browser cannot read the video.'))
      done()
    }
    video.src = url
  })
}

function pixels(image: ImageBitmap, max: number) {
  const s = Math.min(1, max / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * s)),
    Math.max(1, Math.round(image.height * s)),
  )
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data
}

export async function describe(file: File) {
  if (VIDEOS.includes(file.type)) return { ...(await videoInfo(file)), transparent: false }
  if (!IMAGES.includes(file.type) && file.type !== 'image/gif')
    throw new Error('Not a supported file. Use PNG, JPEG, WebP, GIF, MP4, WebM or MOV.')
  const image = await createImageBitmap(file)
  const data = pixels(image, 128)
  let transparent = false
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) transparent = true
  const out = { width: image.width, height: image.height, transparent, durationMs: undefined }
  image.close()
  return out
}

export async function importFile(file: File, projectId: string, platforms: Platform[]): Promise<Asset> {
  const info = await describe(file)
  const guess = guessAsset({ name: file.name, mime: file.type, ...info }, platforms)
  return {
    id: crypto.randomUUID(),
    schemaVersion: SCHEMA_VERSION,
    projectId,
    ...guess,
    fileHash: await opfs.put(file),
    name: file.name,
    mime: file.type,
    width: info.width,
    height: info.height,
    ...(info.durationMs === undefined ? {} : { durationMs: info.durationMs }),
  }
}

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** The two strongest distinct colours in the logo, ignoring whites, blacks and greys. */
export async function brandColours(logo: Blob): Promise<{ primary: string; accent: string } | null> {
  const image = await createImageBitmap(logo)
  const data = pixels(image, 96)
  image.close()
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!]
    const max = Math.max(r, g, b)
    if (a < 200 || max < 50 || max - Math.min(r, g, b) < 40) continue
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    bucket.n++
    bucket.r += r
    bucket.g += g
    bucket.b += b
    buckets.set(key, bucket)
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n] as const)
  const first = sorted[0]
  if (!first) return null
  const second = sorted.find((c) => Math.hypot(c[0] - first[0], c[1] - first[1], c[2] - first[2]) > 90) ?? first
  return { primary: hex(...first), accent: hex(...second) }
}
