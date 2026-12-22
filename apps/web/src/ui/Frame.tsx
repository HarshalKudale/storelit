import type { LayerBox } from '@assetkit/render'
import { useEffect, useRef } from 'react'
import type { Drawn } from '../worker/render.worker'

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

/** The top layer under a point, allowing for rotation. */
export function hit(layers: LayerBox[], x: number, y: number) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]!
    const a = (-l.rotation * Math.PI) / 180
    const dx = x - (l.x + l.w / 2)
    const dy = y - (l.y + l.h / 2)
    if (
      Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= l.w / 2 &&
      Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= l.h / 2
    )
      return l
  }
}

export function Outline({ drawn, layerId, index }: { drawn: Drawn; layerId: string; index: number }) {
  const l = drawn.report.layers.find((x) => x.id === layerId)
  if (!l) return null
  return (
    <div
      className="pointer-events-none absolute border border-dashed border-pick"
      style={{
        left: `${((l.x - index * drawn.width) / drawn.width) * 100}%`,
        top: `${(l.y / drawn.height) * 100}%`,
        width: `${(l.w / drawn.width) * 100}%`,
        height: `${(l.h / drawn.height) * 100}%`,
        transform: `rotate(${l.rotation}deg)`,
      }}
    />
  )
}
