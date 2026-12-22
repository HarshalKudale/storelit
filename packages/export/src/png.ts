import { unzlibSync, zlibSync } from 'fflate'

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  return c >>> 0
})
export function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]!) & 255]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}
function predict(filter: number, a: number, b: number, c: number) {
  if (filter === 1) return a
  if (filter === 2) return b
  if (filter === 3) return (a + b) >> 1
  if (filter === 4) return paeth(a, b, c)
  return 0
}

/** Writes 8-bit RGB (alpha dropped) or RGBA. Each row uses the filter with the smallest absolute sum. */
export function encodePng(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  alpha: boolean,
): Uint8Array<ArrayBuffer> {
  if (rgba.length !== width * height * 4) throw new Error('Pixel data does not match the size.')
  const bpp = alpha ? 4 : 3
  const stride = width * bpp
  const raw = new Uint8Array((stride + 1) * height)
  let prev = new Uint8Array(stride)
  let row = new Uint8Array(stride)
  const candidate = new Uint8Array(stride)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      for (let k = 0; k < bpp; k++) row[x * bpp + k] = rgba[i + k]!
    }
    const at = y * (stride + 1)
    let best = Number.POSITIVE_INFINITY
    for (let filter = 0; filter < 5; filter++) {
      let sum = 0
      for (let i = 0; i < stride && sum < best; i++) {
        const left = i >= bpp ? row[i - bpp]! : 0
        const upLeft = i >= bpp ? prev[i - bpp]! : 0
        const v = (row[i]! - predict(filter, left, prev[i]!, upLeft)) & 255
        candidate[i] = v
        sum += v < 128 ? v : 256 - v
      }
      if (sum < best) {
        best = sum
        raw[at] = filter
        raw.set(candidate, at + 1)
      }
    }
    ;[prev, row] = [row, prev]
  }
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr.set([8, alpha ? 6 : 2, 0, 0, 0], 8)
  const parts = [
    new Uint8Array(SIGNATURE),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

export interface PngInfo {
  width: number
  height: number
  colorType: number
  alpha: boolean
}

/** Reads the header and checks every chunk checksum. Returns null if the bytes are not a sound PNG. */
export function readPng(bytes: Uint8Array): PngInfo | null {
  if (bytes.length < 45 || SIGNATURE.some((v, i) => bytes[i] !== v)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let info: PngInfo | null = null
  let transparency = false
  for (let o = 8; o + 12 <= bytes.length; ) {
    const length = view.getUint32(o)
    if (o + 12 + length > bytes.length) return null
    const type = String.fromCharCode(...bytes.subarray(o + 4, o + 8))
    if (crc32(bytes.subarray(o + 4, o + 8 + length)) !== view.getUint32(o + 8 + length)) return null
    if (type === 'IHDR') {
      const colorType = bytes[o + 17]!
      info = {
        width: view.getUint32(o + 8),
        height: view.getUint32(o + 12),
        colorType,
        alpha: colorType === 4 || colorType === 6,
      }
    }
    if (type === 'tRNS') transparency = true
    if (type === 'IEND') return info && { ...info, alpha: info.alpha || transparency }
    o += 12 + length
  }
  return null
}

/** Decoder for files written by encodePng, used to check pixels in tests and icon padding. */
export function decodePng(bytes: Uint8Array) {
  const info = readPng(bytes)
  if (!info || (info.colorType !== 2 && info.colorType !== 6)) throw new Error('Unsupported PNG.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const idat: Uint8Array[] = []
  for (let o = 8; o + 12 <= bytes.length; o += 12 + view.getUint32(o)) {
    if (String.fromCharCode(...bytes.subarray(o + 4, o + 8)) === 'IDAT')
      idat.push(bytes.subarray(o + 8, o + 8 + view.getUint32(o)))
  }
  const joined = new Uint8Array(idat.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of idat) {
    joined.set(p, offset)
    offset += p.length
  }
  const raw = unzlibSync(joined)
  const bpp = info.colorType === 6 ? 4 : 3
  const stride = info.width * bpp
  const data = new Uint8Array(stride * info.height)
  for (let y = 0; y < info.height; y++) {
    const filter = raw[y * (stride + 1)]!
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i
      const left = i >= bpp ? data[at - bpp]! : 0
      const up = y > 0 ? data[at - stride]! : 0
      const upLeft = y > 0 && i >= bpp ? data[at - stride - bpp]! : 0
      data[at] = (raw[y * (stride + 1) + 1 + i]! + predict(filter, left, up, upLeft)) & 255
    }
  }
  return { ...info, channels: bpp, data }
}

/** Smallest fully transparent margin around the artwork, in pixels. */
export function transparentPadding(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number) {
  let pad = Math.min(width, height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (rgba[(y * width + x) * 4 + 3]! > 0) pad = Math.min(pad, x, y, width - 1 - x, height - 1 - y)
  return pad
}
