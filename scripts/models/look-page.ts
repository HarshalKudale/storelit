// Draws one device the way pictures do, for `look.ts`.

import { encodePng } from '../../packages/export/src/png.ts'
import { cornerOf, faceOf } from '../../packages/render/src/devices.ts'
import { loadModels } from '../../packages/render/src/models.ts'
import { solidDrawer } from '../../packages/render/src/solid.ts'
import { DEVICES, type DeviceId, screenOf } from '../../packages/schema/src/index.ts'

const draw = solidDrawer()
await loadModels(async (id) => (await fetch(`/packages/render/models/${id}.glb`)).arrayBuffer())
const images = new Map<string, ImageBitmap>()

Object.assign(window, {
  /** `size` is how long the longer side of its front is. `crop` keeps a part: left, top, width, height, from 0 to 1. */
  async look(
    id: DeviceId,
    [yaw, pitch, spin]: [number, number, number],
    size: number,
    capture: string,
    ground: string,
    body: string,
    crop?: number[],
    fold?: number,
  ) {
    if (capture && !images.has(capture))
      images.set(capture, await createImageBitmap(await (await fetch(capture)).blob()))
    const image = images.get(capture)
    const aspect = image ? image.width / image.height : screenOf(id)
    const { h, bezel, bar, chin } = faceOf(id, aspect)
    const w = size / Math.max(1, h)
    const drawn = draw({
      kind: id,
      w,
      h: w * h,
      pose: { yaw, pitch, spin },
      ...(fold === undefined ? {} : { fold }),
      radius: cornerOf(id, w, w * h) ?? w * 0.02,
      bezel: bezel * w,
      bar: bar * w,
      chin: chin * w,
      body: body || DEVICES[id].look.body,
      dots: '#b9b7c2',
      image,
    })
    if (!drawn) throw new Error('This browser has no WebGL.')
    const { picture, source } = drawn
    const [x, y, cw, ch] = crop ?? [0, 0, 1, 1]
    const pad = crop ? 0 : Math.round(size * 0.04)
    const [pw, ph] = [Math.round(source.w * cw!), Math.round(source.h * ch!)]
    const c = new OffscreenCanvas(pw + pad * 2, ph + pad * 2)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(picture, source.x + source.w * x!, source.y + source.h * y!, pw, ph, pad, pad, pw, ph)
    const bytes = encodePng(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, false)
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  },
})
