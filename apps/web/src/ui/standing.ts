/** Turning, leaning and moving the devices of a realistic mockup, by hand, by keys and by numbers: all of it goes this way. */
import { movedOn, type PlannedFilm, type Stand, standOf, type Standing as To, withMoved } from '@storelit/core'
import { bothMoved, type Film, type FormatId, NOT_MOVED } from '@storelit/films'
import type { Marks, Spot } from '@storelit/render/film'
import { useRef } from 'react'
import { announce, useStore } from '../store'
import { filmWorker } from '../worker/film'
import type { Change } from './Staged'

/** A picture that was drawn, and where everything is in it. */
export interface Seen {
  job: PlannedFilm['job']
  format: FormatId
  marks: Marks
}
interface Wish {
  id: string
  to: Spot
  /** Along what is in the way, as by hand. Else it stops there. */
  slide: boolean
  merge: string | undefined
}
export interface Standing {
  of(id: string): Stand
  turn(id: string, to: number, merge?: string): void
  lean(id: string, to: number, merge?: string): void
  /** To a place, or as far as it comes on the way there. Only the last wish counts while one is being looked into. */
  go(id: string, to: Spot, slide: boolean, merge?: string): void
  /** The same by a little, from where it is or is about to be. */
  nudge(id: string, by: Spot, merge?: string): void
  /** Gives up what is still being looked into. */
  stop(): void
}

export function useStanding(scene: Film, { job }: PlannedFilm, seen: Seen | undefined, change: Change): Standing {
  const ownOf = (id: string) => scene.devices.find((d) => d.id === id)!
  const askedOf = (id: string, film = job.film) => film.devices.find((d) => d.id === id)!.moved ?? NOT_MOVED
  /** What was drawn last says where it really stands, as long as it is about the device as it is asked for now. */
  const spotOf = (id: string) =>
    seen?.job.film.id === job.film.id && JSON.stringify(askedOf(id, seen.job.film)) === JSON.stringify(askedOf(id))
      ? seen.marks.devices.find((d) => d.device === id)
      : undefined
  const of = (id: string) => standOf(scene, ownOf(id), askedOf(id), spotOf(id))
  const put = (id: string, to: To, merge?: string) => {
    const [own, asked] = [ownOf(id), askedOf(id)]
    const next = movedOn(scene, own, asked, to)
    // A hand that has not come any further has nothing to undo.
    if (JSON.stringify(bothMoved(next, NOT_MOVED)) === JSON.stringify(bothMoved(asked, NOT_MOVED))) return
    change((doc) => withMoved(doc, scene, own, next), merge)
  }

  const latest = useRef({ job, put })
  latest.current = { job, put }
  const wish = useRef<Wish>(undefined)
  /** Where the last wish wants it, until that is done. */
  const going = useRef<Wish>(undefined)
  /** Counts up when what is under way is given up. */
  const run = useRef(0)
  function stop() {
    run.current++
    wish.current = going.current = undefined
    announce(undefined)
  }
  function go(id: string, to: Spot, slide: boolean, merge?: string) {
    const under = !!going.current
    going.current = wish.current = { id, to, slide, merge }
    announce({ merge: merge ?? '', callOff: stop })
    if (under) return
    const mine = run.current
    const project = useStore.getState().product?.id
    void (async () => {
      try {
        while (wish.current) {
          const now: Wish = wish.current
          wish.current = undefined
          const { job } = latest.current
          const at = await filmWorker().go(job, now.id, now.to, now.slide)
          if (mine !== run.current) return
          // Another mockup or project was opened meanwhile.
          if (latest.current.job.film.id !== job.film.id || useStore.getState().product?.id !== project) break
          latest.current.put(now.id, at, now.merge)
          // The next one starts from there, which is known here once the page is up to date.
          await new Promise((done) => setTimeout(done))
          if (mine !== run.current) return
        }
      } catch (e) {
        useStore.getState().fail(e)
      }
      if (mine === run.current) stop()
    })()
  }
  return {
    of,
    turn: (id, to, merge) => put(id, { turn: to }, merge),
    lean: (id, to, merge) => put(id, { lean: to }, merge),
    go,
    stop,
    nudge(id, by, merge) {
      const from = going.current?.id === id ? going.current.to : of(id)
      go(id, { right: from.right + by.right, near: from.near + by.near }, false, merge)
    },
  }
}
