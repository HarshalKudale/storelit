import type { SceneJob } from '@assetkit/core'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { renderer, supply } from '../worker/client'
import type { Drawn } from '../worker/render.worker'

export interface Wanted {
  key: string
  job: SceneJob
  width: number
}

/** Draws only what changed. Each step reads the latest wishes, so a dragged slider never queues up. */
export function usePreviews(wanted: Wanted[]) {
  const [drawn, setDrawn] = useState<Record<string, Drawn>>({})
  const [lastMs, setLastMs] = useState(0)
  const latest = useRef(wanted)
  const done = useRef(new Map<string, string>())
  const running = useRef(false)
  const kept = useRef(new Map<string, Drawn>())
  latest.current = wanted

  useEffect(() => {
    if (running.current) return
    running.current = true
    void (async () => {
      let started = 0
      for (;;) {
        const next = latest.current
          .map((w) => ({ ...w, signature: JSON.stringify([w.job, w.width]) }))
          .find((w) => done.current.get(w.key) !== w.signature)
        if (!next) break
        started ||= performance.now()
        done.current.set(next.key, next.signature)
        try {
          await supply(useStore.getState().product!, [next.job])
          const result = await renderer.preview(next.job, next.width)
          const old = kept.current.get(next.key)
          kept.current.set(next.key, result)
          setDrawn((d) => ({ ...d, [next.key]: result }))
          // Dragging makes many large pictures. Free each one once the next is on screen.
          if (old) setTimeout(() => old.frames.forEach((f) => void f.close()), 1000)
        } catch (e) {
          useStore.getState().fail(e)
        }
      }
      if (started) setLastMs(Math.round(performance.now() - started))
      running.current = false
    })()
  })
  return { drawn, lastMs }
}
