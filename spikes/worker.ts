/* M0 throwaway spike: 3D -> 2D -> RGB PNG, 60 frames -> H.264 MP4, 200 MB OPFS. */
import { zlibSync } from 'fflate'
import { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH } from 'mediabunny'
import * as THREE from 'three'

const send = (name: string, data: unknown) => postMessage({ name, data })

function crc32(b: Uint8Array) {
  let c = ~0
  for (const x of b) {
    c ^= x
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}
function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, data.length)
  out.set(new TextEncoder().encode(type), 4)
  out.set(data, 8)
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}
function rgbPng(img: ImageData) {
  const { width: w, height: h, data } = img
  const raw = new Uint8Array((w * 3 + 1) * h)
  let o = 0
  for (let y = 0; y < h; y++) {
    o++
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      raw[o++] = data[i]!
      raw[o++] = data[i + 1]!
      raw[o++] = data[i + 2]!
    }
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, w)
  v.setUint32(4, h)
  ihdr.set([8, 2, 0, 0, 0], 8)
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw)), chunk('IEND', new Uint8Array())])
}

async function png() {
  const gl = new OffscreenCanvas(512, 400)
  const renderer = new THREE.WebGLRenderer({ canvas: gl, alpha: true, antialias: true })
  renderer.setSize(512, 400, false)
  const scene = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(35, 512 / 400, 0.1, 100)
  cam.position.z = 4
  const cube = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial())
  cube.rotation.set(0.5, 0.6, 0)
  scene.add(cube)
  renderer.render(scene, cam)
  const c = new OffscreenCanvas(1024, 500)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#246'
  ctx.fillRect(0, 0, 1024, 500)
  ctx.drawImage(gl, 256, 50)
  const blob = rgbPng(ctx.getImageData(0, 0, 1024, 500))
  const bmp = await createImageBitmap(blob)
  renderer.dispose()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  send('png', { ok: bytes[25] === 2 && bmp.width === 1024, colourType: bytes[25], size: blob.size })
  await fetch('/save?name=spike.png', { method: 'POST', body: blob })
}

async function mp4() {
  const supported = await canEncodeVideo('avc', { width: 1920, height: 1080 })
  if (!supported) return send('mp4', { ok: false, supported })
  const c = new OffscreenCanvas(1920, 1080)
  const ctx = c.getContext('2d')!
  const target = new BufferTarget()
  const out = new Output({ format: new Mp4OutputFormat(), target })
  const src = new CanvasSource(c, { codec: 'avc', bitrate: QUALITY_HIGH })
  out.addVideoTrack(src, { frameRate: 30 })
  await out.start()
  for (let f = 0; f < 60; f++) {
    ctx.fillStyle = '#123'
    ctx.fillRect(0, 0, 1920, 1080)
    ctx.fillStyle = '#fb3'
    ctx.fillRect(f * 28, 400, 240, 240)
    await src.add(f / 30, 1 / 30)
  }
  await out.finalize()
  send('mp4', { ok: true, supported, size: target.buffer!.byteLength })
  await fetch('/save?name=spike.mp4', { method: 'POST', body: target.buffer! })
}

async function opfs() {
  const root = await navigator.storage.getDirectory()
  const fh = await root.getFileHandle('spike.bin', { create: true })
  const block = new Uint8Array(10 * 1024 * 1024)
  const t0 = performance.now()
  const w = await fh.createWritable()
  for (let i = 0; i < 20; i++) {
    block.fill(i + 1)
    await w.write(block)
  }
  await w.close()
  const t1 = performance.now()
  const file = await fh.getFile()
  let good = file.size === 200 * 1024 * 1024
  for (let i = 0; i < 20; i++) {
    const part = new Uint8Array(await file.slice(i * block.length, (i + 1) * block.length).arrayBuffer())
    good &&= part[0] === i + 1 && part[part.length - 1] === i + 1
  }
  const t2 = performance.now()
  await root.removeEntry('spike.bin')
  send('opfs', { ok: good, writeMs: Math.round(t1 - t0), readMs: Math.round(t2 - t1) })
}

;(async () => {
  for (const [name, fn] of [['png', png], ['opfs', opfs], ['mp4', mp4]] as const) {
    try {
      await fn()
    } catch (e) {
      send(name, { ok: false, error: String(e) })
    }
  }
  send('done', navigator.userAgent)
})()
