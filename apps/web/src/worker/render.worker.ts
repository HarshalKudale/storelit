import type { SceneJob } from '@assetkit/core'
import { decodePng, encodePng, readPng, transparentPadding } from '@assetkit/export'
import { type Artifact, type Issue, validateFile } from '@assetkit/kits'
import { FONT_FAMILY, renderScene, type SceneImages, type SceneReport } from '@assetkit/render'
import latinExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import { expose, transfer } from 'comlink'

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

const images = new Map<string, Promise<ImageBitmap>>()

async function imagesFor(job: SceneJob): Promise<SceneImages> {
  const screens: Record<string, ImageBitmap> = {}
  for (const [layer, hash] of Object.entries(job.screens)) {
    const found = await images.get(hash)
    if (found) screens[layer] = found
  }
  return { screens, logo: job.logo ? await images.get(job.logo) : undefined }
}

/** Cuts a drawn scene into its frames. */
function cut(canvas: OffscreenCanvas, span: number) {
  const width = canvas.width / span
  return Array.from({ length: span }, (_, i) => {
    const frame = new OffscreenCanvas(width, canvas.height)
    frame
      .getContext('2d', { willReadFrequently: true })!
      .drawImage(canvas, i * width, 0, width, canvas.height, 0, 0, width, canvas.height)
    return frame
  })
}

export interface Drawn {
  frames: ImageBitmap[]
  report: SceneReport
  /** Frame size the layer boxes are measured in. */
  width: number
  height: number
  ms: number
}

const api = {
  async addImage(hash: string, data: Blob) {
    if (!images.has(hash)) images.set(hash, createImageBitmap(data))
    await images.get(hash)
  },
  /** Screen only: no PNG encoding, at the size shown. */
  async preview(job: SceneJob, frameWidth: number): Promise<Drawn> {
    await fonts
    const started = performance.now()
    const { canvas, report } = renderScene(job, await imagesFor(job), Math.min(1, frameWidth / job.frame.width), {
      placeholders: true,
    })
    const frames = cut(canvas, job.scene.span).map((c) => c.transferToImageBitmap())
    const size = { width: canvas.width / job.scene.span, height: canvas.height }
    return transfer({ frames, report, ...size, ms: performance.now() - started }, frames)
  },
  /** Full size, encoded as it will ship, with the bytes checked. */
  async exportScene(job: SceneJob, artifact: Artifact) {
    await fonts
    const { canvas, report } = renderScene(job, await imagesFor(job), 1)
    return cut(canvas, job.scene.span).map((frame, i) => {
      const pixels = frame.getContext('2d')!.getImageData(0, 0, frame.width, frame.height).data
      // Never convertToBlob: it writes an alpha channel even for opaque images.
      const png = encodePng(pixels, frame.width, frame.height, artifact.alpha)
      const info = readPng(png)
      let padding: number | undefined
      if (info && artifact.iconPadding) {
        const decoded = decodePng(png)
        padding = transparentPadding(decoded.data, decoded.width, decoded.height)
      }
      const text = report.text[i]!
      const issues: Issue[] = [
        ...report.errors.map((message): Issue => ({ level: 'error', rule: 'render', message })),
        ...report.warnings.map((message): Issue => ({ level: 'warning', rule: 'render', message })),
        ...validateFile(artifact, {
          isPng: !!info,
          width: info?.width ?? 0,
          height: info?.height ?? 0,
          alpha: info?.alpha ?? false,
          bytes: png.length,
          padding,
          hasText: text.has,
          hasDevice: report.hasDevice,
          textFraction: text.fraction,
        }),
      ]
      return { png, issues }
    })
  },
}
export type RenderApi = typeof api
expose(api)
