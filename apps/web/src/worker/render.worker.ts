import {
  buildKit,
  decodePng,
  encodePng,
  type Kit,
  type KitImage,
  readPng,
  textEntry,
  transparentPadding,
  unzip,
  zipEntries,
} from '@assetkit/export'
import { FONT_FAMILY, type RenderReport, render } from '@assetkit/render'
import type { ProjectData } from '@assetkit/schema'
import { type Issue, validateFile } from '@assetkit/store-specs'
import latinExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import { expose, transfer } from 'comlink'

export type Files = Map<string, Blob>
export interface Preview {
  key: string
  outputId: string
  storeName: string
  label: string
  path: string
  shotId?: string
  bitmap: ImageBitmap
  width: number
  height: number
  issues: Issue[]
}
export interface Exported {
  zip: Uint8Array<ArrayBuffer>
  files: string[]
  issues: (Issue & { path: string })[]
}

// Fonts must be loaded in this thread before the first draw, or text falls back silently.
const fonts = Promise.all(
  [latin, latinExt].map(async (url, i) => {
    const face = new FontFace(FONT_FAMILY, `url(${url})`, {
      weight: '100 900',
      ...(i === 1 ? { unicodeRange: 'U+0100-02BA, U+1E00-1EFF, U+2020, U+20A0-20C0, U+2C60-2C7F, U+A720-A7FF' } : {}),
    })
    await face.load()
    ;(self as unknown as { fonts: FontFaceSet }).fonts.add(face)
  }),
)

const bitmaps = new Map<string, Promise<ImageBitmap>>()
function bitmap(data: ProjectData, files: Files, assetId: string | undefined) {
  const asset = data.assets.find((a) => a.id === assetId)
  const blob = asset && files.get(asset.fileHash)
  if (!asset || !blob) return undefined
  let cached = bitmaps.get(asset.fileHash)
  if (!cached) {
    cached = createImageBitmap(blob)
    bitmaps.set(asset.fileHash, cached)
  }
  return cached
}

async function draw(data: ProjectData, files: Files, image: KitImage) {
  await fonts
  const { spec } = image
  return render(
    image.layout,
    {
      text: image.text,
      brand: data.project.brand,
      focus: image.focus,
      images: {
        screenshot: await bitmap(data, files, image.screenshotId),
        logo: await bitmap(data, files, image.logoId),
      },
    },
    { ...spec.size, scale: 1, timeMs: 0, inset: spec.iconPadding },
  )
}

/** Renders one image and encodes it exactly as it will ship, then checks the bytes. */
async function encode(data: ProjectData, files: Files, image: KitImage) {
  const { bitmap: drawn, report } = await draw(data, files, image)
  const canvas = new OffscreenCanvas(drawn.width, drawn.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(drawn, 0, 0)
  drawn.close()
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  // Never convertToBlob: it writes an alpha channel even for opaque images.
  const png = encodePng(pixels, canvas.width, canvas.height, image.spec.format.alpha)
  return { png, report }
}

function check(image: KitImage, png: Uint8Array, report: RenderReport): Issue[] {
  const info = readPng(png)
  let padding: number | undefined
  if (info && image.spec.iconPadding) {
    const decoded = decodePng(png)
    padding = transparentPadding(decoded.data, decoded.width, decoded.height)
  }
  return [
    ...report.errors.map((message): Issue => ({ level: 'error', rule: 'render', message })),
    ...report.warnings.map((message): Issue => ({ level: 'warning', rule: 'render', message })),
    ...validateFile(image.spec, {
      isPng: !!info,
      width: info?.width ?? 0,
      height: info?.height ?? 0,
      alpha: info?.alpha ?? false,
      bytes: png.length,
      padding,
      hasText: report.hasText,
      hasDevice: report.hasDevice,
      hasScene3d: report.hasScene3d,
      textFraction: report.textFraction,
    }),
  ]
}

const api = {
  /** The kit's structure and the problems known without drawing anything. */
  plan(data: ProjectData): Pick<Kit, 'issues'> & { keys: string[] } {
    const kit = buildKit(data)
    return { issues: kit.issues, keys: kit.images.map((i) => i.key) }
  },
  async preview(data: ProjectData, files: Files, key: string, maxWidth: number): Promise<Preview | null> {
    const image = buildKit(data).images.find((i) => i.key === key)
    if (!image) return null
    const { png, report } = await encode(data, files, image)
    const { spec } = image
    const s = Math.min(1, maxWidth / spec.size.width)
    const small = await createImageBitmap(new Blob([png], { type: 'image/png' }), {
      resizeWidth: Math.round(spec.size.width * s),
      resizeHeight: Math.round(spec.size.height * s),
      resizeQuality: 'high',
    })
    return transfer(
      {
        key,
        outputId: spec.id,
        storeName: image.store.name,
        label: spec.label,
        path: image.path,
        shotId: image.shot?.id,
        bitmap: small,
        ...spec.size,
        issues: check(image, png, report),
      },
      [small],
    )
  },
  async exportKit(data: ProjectData, files: Files): Promise<Exported> {
    const kit = buildKit(data)
    const issues: Exported['issues'] = kit.issues.map((i) => ({ ...i, path: i.outputId }))
    const entries = []
    const reports = new Map<string, { image: KitImage; report: RenderReport }>()
    for (const image of kit.images) {
      const { png, report } = await encode(data, files, image)
      const found = check(image, png, report)
      issues.push(...found.map((i) => ({ ...i, path: image.path })))
      if (found.some((i) => i.level === 'error')) continue
      entries.push({ path: image.path, data: png })
      reports.set(image.path, { image, report })
    }
    for (const note of kit.notes) entries.push(textEntry(note.path, note.text))
    const zip = zipEntries(entries)

    // Read the finished ZIP back and check every image in it again.
    const read = unzip(zip)
    for (const [path, { image, report }] of reports) {
      const bytes = read[path]
      const bad = bytes ? check(image, bytes, report).filter((i) => i.level === 'error') : null
      if (!bad || bad.length) throw new Error(`${path} failed the check after zipping.`)
    }
    return transfer({ zip, files: Object.keys(read).sort(), issues }, [zip.buffer])
  },
}
export type RenderApi = typeof api
expose(api)
