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

const TRIES = 10

/** All that a job draws, as text. Kept with the job, as the same one is asked about after every picture. */
const written = new WeakMap<SceneJob, string>()
function signatureOf({ job, width }: Wanted) {
  const text = written.get(job) ?? JSON.stringify(job)
  written.set(job, text)
  return `${width} ${text}`
}

/** Draws only what changed. Each step reads the latest wishes, so a dragged slider never queues up. */
export function usePreviews(wanted: Wanted[]) {
  const [drawn, setDrawn] = useState<Record<string, Drawn>>({})
  const [lastMs, setLastMs] = useState(0)
  const now = wanted.map((w) => ({ ...w, signature: signatureOf(w) }))
  const latest = useRef(now)
  const done = useRef(new Map<string, string>())
  const running = useRef(false)
  const kept = useRef(new Map<string, Drawn>())
  /** What could not be drawn, such as while the local server is away. Tried again a few times. */
  const failed = useRef(new Map<string, { signature: string; tries: number; rest: boolean; said: string }>())
  const [, wake] = useState(0)
  /** Left behind: the next page needs the drawing thread for itself. */
  const left = useRef(false)
  latest.current = now

  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
    }
  }, [])
  useEffect(() => {
    if (running.current) return
    running.current = true
    void (async () => {
      let started = 0
      for (;;) {
        const next = latest.current.find((w) => {
          const bad = failed.current.get(w.key)
          return done.current.get(w.key) !== w.signature && !(bad?.rest && bad.signature === w.signature)
        })
        if (!next || left.current) break
        started ||= performance.now()
        try {
          await supply(useStore.getState().product!, [next.job])
          const result = await renderer.preview(next.job, next.width)
          done.current.set(next.key, next.signature)
          const { said } = failed.current.get(next.key) ?? {}
          failed.current.delete(next.key)
          if (said && useStore.getState().error === said) useStore.setState({ error: '' })
          const old = kept.current.get(next.key)
          kept.current.set(next.key, result)
          setDrawn((d) => ({ ...d, [next.key]: result }))
          // Dragging makes many large pictures. Free each one once the next is on screen.
          if (old) setTimeout(() => old.frames.forEach((f) => void f.close()), 1000)
        } catch (e) {
          const old = failed.current.get(next.key)
          const tries = old?.signature === next.signature ? old.tries + 1 : 1
          const said = e instanceof Error ? e.message : String(e)
          const bad = { signature: next.signature, tries, rest: true, said }
          failed.current.set(next.key, bad)
          // A short absence is not worth a word.
          if (tries === 2) useStore.getState().fail(e)
          if (tries < TRIES)
            setTimeout(() => {
              bad.rest = false
              wake((n) => n + 1)
            }, 2000)
          else wake((n) => n + 1)
        }
      }
      if (started) setLastMs(Math.round(performance.now() - started))
      running.current = false
    })()
  })
  /** Not drawn yet, and not given up. */
  const waits = (key: string) => !drawn[key] && (failed.current.get(key)?.tries ?? 0) < TRIES
  return { drawn, waits, lastMs, busy: now.some((w) => done.current.get(w.key) !== w.signature) }
}
