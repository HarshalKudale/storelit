import { type PlannedFilm, softIn } from '@storelit/core'
import type { Issue } from '@storelit/kits'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, filmWorker, supplyFilm } from '../worker/film'

/** Milliseconds without a change before it is measured, as nobody reads notes while a hand moves something. */
const RESTS = 400

/** Which captures a film or a realistic mockup draws clearly larger than they are, in the sizes it is exported in. */
export function useSoft(planned: PlannedFilm | undefined): Issue[] {
  const product = useStore((s) => s.product)
  const [found, setFound] = useState<{ film: string; issues: Issue[] }>()
  const key = planned && JSON.stringify([planned.job, planned.files])
  const latest = useRef({ product, planned })
  latest.current = { product, planned }
  useEffect(() => {
    if (!key || !canStage()) return
    let gone = false
    const wait = setTimeout(async () => {
      const { product, planned } = latest.current
      if (!product || !planned) return
      try {
        await supplyFilm(product, planned)
        const issues = softIn(planned, await filmWorker().large(planned.job, planned.files))
        if (!gone) setFound({ film: planned.job.film.id, issues })
      } catch {
        // Whoever draws it says what is wrong. Without a picture there is nothing to say about its captures.
      }
    }, RESTS)
    return () => {
      gone = true
      clearTimeout(wait)
    }
  }, [key])
  // The last ones stay until there are new ones, or everything below them would jump with every change.
  return found && found.film === planned?.job.film.id ? found.issues : []
}
