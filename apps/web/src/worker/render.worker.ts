import type { SceneJob } from '@storelit/core'
import { decodePng, encodePng, readPng, transparentPadding } from '@storelit/export'
import { type Artifact, type Issue, validateFile } from '@storelit/kits'
import { renderScene, type SceneImages, type SceneReport } from '@storelit/render'
import { solidDrawer } from '@storelit/render/solid'
import { fontId } from '@storelit/templates/fonts'
import { expose, transfer } from 'comlink'
import { fontReady } from './fonts'
import { modelsReady } from './models'
import { sceneryFor } from './scenery'

const solid = solidDrawer()
const images = new Map<string, Promise<ImageBitmap>>()

async function imagesFor(job: SceneJob, scale: number): Promise<SceneImages> {
  const byLayer = async (hashes: Record<string, string>) => {
    const out: Record<string, ImageBitmap> = {}
    for (const [layer, hash] of Object.entries(hashes)) {
      const found = await images.get(hash)
      if (found) out[layer] = found
    }
    return out
  }
  return {
    screens: await byLayer(job.screens),
    art: await byLayer(job.art ?? {}),
    scenery: await sceneryFor(job, scale),
    logo: job.logo ? await images.get(job.logo) : undefined,
  }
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
    await Promise.all([modelsReady(), fontReady(fontId(job.theme.font))])
    const started = performance.now()
    const scale = Math.min(1, frameWidth / job.frame.width)
    const { canvas, report } = renderScene(job, await imagesFor(job, scale), scale, {
      placeholders: true,
      solid,
    })
    const frames = cut(canvas, job.scene.span).map((c) => c.transferToImageBitmap())
    const size = { width: canvas.width / job.scene.span, height: canvas.height }
    return transfer({ frames, report, ...size, ms: performance.now() - started }, frames)
  },
  /** Full size, encoded as it will ship, with the bytes checked. */
  async exportScene(job: SceneJob, artifact: Artifact) {
    await Promise.all([modelsReady(), fontReady(fontId(job.theme.font))])
    const { canvas, report } = renderScene(job, await imagesFor(job, 1), 1, { solid })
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
