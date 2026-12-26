import type { LayerBox } from '@storelit/render'
import { useEffect, useRef } from 'react'

export function Picture({ bitmap, width }: { bitmap: ImageBitmap; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  }, [bitmap])
  return <canvas ref={ref} className="block" style={{ width, height: (width * bitmap.height) / bitmap.width }} />
}

/** In the middle of a picture that is still being drawn. Its place needs `relative`. */
export const Spinner = ({ size = 20 }: { size?: number }) => (
  <span data-testid="loading" aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
    <span
      className="animate-spin rounded-full border-dim border-t-transparent"
      style={{ width: size, height: size, borderWidth: size / 9 }}
    />
  </span>
)

/** The top layer under a point, allowing for rotation. A set covers the whole picture, so it comes after all others. */
export function hit(all: LayerBox[], x: number, y: number) {
  const layers = [...all.filter((l) => l.type === 'set'), ...all.filter((l) => l.type !== 'set')]
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]!
    const a = (-l.rotation * Math.PI) / 180
    const dx = x - (l.x + l.w / 2)
    const dy = y - (l.y + l.h / 2)
    const px = dx * Math.cos(a) - dy * Math.sin(a)
    const py = dx * Math.sin(a) + dy * Math.cos(a)
    // The box of words is roomier than the words, so only the words count.
    const b = l.ink ?? { x: -l.w / 2, y: -l.h / 2, w: l.w, h: l.h }
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return l
  }
}
