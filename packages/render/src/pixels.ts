/**
 * Takes a finished drawing off the graphics card. Drawing a WebGL canvas straight onto a 2D one looks simpler, but on
 * some cards (seen with OpenGL on Linux, 2026-12-22) the copy is made before the drawing is done and parts are missing.
 * Reading the pixels waits for it.
 */
import type * as THREE from 'three'

export function pixelReader() {
  let raw = new Uint8Array(0)
  let canvas: OffscreenCanvas | undefined
  /** The lower left `w` × `h` pixels of what was just drawn, from the canvas's upper left. The next call reuses it. */
  return (renderer: THREE.WebGLRenderer, w: number, h: number, target?: THREE.WebGLRenderTarget): OffscreenCanvas => {
    const gl = renderer.getContext()
    const row = w * 4
    if (raw.length < row * h) raw = new Uint8Array(row * h)
    if (target) renderer.readRenderTargetPixels(target, 0, 0, w, h, raw)
    else gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw)
    const image = new ImageData(w, h)
    const { data } = image
    // Rows come from the bottom up.
    for (let y = 0; y < h; y++) data.set(raw.subarray((h - 1 - y) * row, (h - y) * row), y * row)
    // Colours come multiplied by their alpha; a picture wants them plain.
    for (let i = 3; i < data.length; i += 4) {
      const a = data[i]!
      if (a === 255 || a === 0) continue
      data[i - 3] = (data[i - 3]! * 255) / a
      data[i - 2] = (data[i - 2]! * 255) / a
      data[i - 1] = (data[i - 1]! * 255) / a
    }
    if (canvas?.width !== w || canvas.height !== h) canvas = new OffscreenCanvas(w, h)
    canvas.getContext('2d', { willReadFrequently: true })!.putImageData(image, 0, 0)
    return canvas
  }
}
