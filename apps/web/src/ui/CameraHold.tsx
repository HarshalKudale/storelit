/** The whole picture as a handle for the camera: dragging goes round what it looks at, and scrolling zooms. */
import { useEffect, useRef, useState } from 'react'
import { newGesture } from '../store'
import type { Hands } from './keyframes'

/** Degrees for each pixel of a hand's way, and how much closer one goes for each pixel that is scrolled. */
const [ROUND, CLOSER] = [0.25, 0.0012]
/** Pixels that a hand may tremble before it moves something. */
const STILL = 3
const degrees = (n = 0) => `${Math.round(n) || 0}°`.replace('-', '−')

export function CameraHold({
  hands,
  ratio,
  moment,
  onHold,
  onLeave,
}: {
  hands: Hands
  /** Width of the picture by its height. */
  ratio: number
  /** The keyframe, for undo. */
  moment: string
  onHold(held: boolean): void
  /** A click that moves nothing. */
  onLeave(): void
}) {
  const box = useRef<HTMLDivElement>(null)
  const hold = useRef<{ x: number; y: number; orbit: number; height: number; merge: string; moved: boolean }>(undefined)
  const [isHeld, setHeld] = useState(false)
  const latest = useRef(hands)
  latest.current = hands
  const { is } = hands.posed
  const end = useRef(onHold)
  end.current = onHold
  // Taken away while it is held, nobody would hear of its end.
  useEffect(() => () => end.current(false), [])
  useEffect(() => {
    const on = box.current!
    // Not as a property: only so can it keep the page from scrolling along.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const by = e.deltaY * (e.deltaMode ? 16 : 1)
      const { is } = latest.current.posed
      latest.current.by({ zoom: (is.zoom ?? 100) * (Math.exp(-by * CLOSER) - 1) }, `zoom-${moment}`)
    }
    on.addEventListener('wheel', onWheel, { passive: false })
    return () => on.removeEventListener('wheel', onWheel)
  }, [moment])
  return (
    <div className="absolute inset-0 grid place-items-center p-6">
      <div className="grid size-full place-items-center [container-type:size]">
        <div
          ref={box}
          data-testid="camera"
          className={`relative touch-none outline-2 outline-pick select-none ${isHeld ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}
          onPointerDown={(e) => {
            if (e.button || hold.current) return
            e.currentTarget.setPointerCapture(e.pointerId)
            const { orbit = 0, height = 0 } = is
            hold.current = { x: e.clientX, y: e.clientY, orbit, height, merge: newGesture(), moved: false }
          }}
          onPointerMove={(e) => {
            const h = hold.current
            if (!h) return
            const [dx, dy] = [e.clientX - h.x, e.clientY - h.y]
            if (!h.moved) {
              if (Math.hypot(dx, dy) < STILL) return
              h.moved = true
              setHeld(true)
              onHold(true)
            }
            // What is in the picture follows the hand, so the camera goes the other way.
            hands.to({ orbit: h.orbit - dx * ROUND, height: h.height + dy * ROUND }, true, h.merge)
          }}
          onLostPointerCapture={() => {
            const moved = hold.current?.moved
            hold.current = undefined
            setHeld(false)
            onHold(false)
            if (!moved) onLeave()
          }}
        >
          <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-full -translate-x-1/2 truncate rounded-md bg-[#000000c0] px-2 py-1 text-xs text-white tabular-nums">
            {isHeld
              ? `Orbit ${degrees(is.orbit)}, height ${degrees(is.height)}`
              : 'Drag to move the camera, scroll to zoom'}
          </p>
        </div>
      </div>
    </div>
  )
}
