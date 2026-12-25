/** What the export sheet is about, worked out: what would be written, and how long that takes here. */
import {
  type At,
  addressOf,
  emptyDocument,
  filmDocument,
  inside,
  laidOut,
  plan,
  planFilm,
  probeKey,
  type Quality,
  type Rate,
  studioDocument,
  templateOf,
  titleOf,
  wholeTime,
} from '@storelit/core'
import { CINEMATICS, type FormatId } from '@storelit/films'
import { type Kit, MOCKUPS } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { borrow, useExports, type What, waitingIn } from '../exports'
import { useStore } from '../store'
import { canStage } from '../worker/film'
import { timeOf } from './exportFilm'
import { type Exported, issuesIn, picturesIn, timeOfKit, wholeTimeOfKit } from './exportKit'

/** One thing that can be exported by itself: a preset on a device, or a kit. */
export interface Line {
  key: string
  name: string
  href: string
  what: What
  /** Why nothing of it can be written. */
  missing?: string | undefined
}

/** A preset on a device, in these canvases. The same files as the command writes. */
export function lineAt(product: Product, asked: At, skip: readonly FormatId[], quality: Quality): Line {
  const at = laidOut(product, asked)
  const { made } = at
  const there = inside(product, at)
  const address = addressOf(asked)
  const line = { key: address, name: titleOf(made), href: `#/p/${product.id}/${address}` }
  if ('shots' in made) {
    const doc = asked.kit === CINEMATICS ? filmDocument(there) : studioDocument(there)
    const planned = planFilm(there, made, { ...doc, skip: [...skip], export: quality })
    const unseen = canStage() ? undefined : 'needs WebGL, which this browser does not offer'
    return { ...line, what: { planned }, missing: planned.missing ?? unseen }
  }
  const sizes = { ...MOCKUPS, artifacts: MOCKUPS.artifacts.filter((a) => !skip.includes(a.id as FormatId)) }
  const doc = there.documents[MOCKUPS.id] ?? emptyDocument(made.id)
  const planned = plan(there, sizes, made, { ...doc, templateId: made.id, disabled: [] })
  const frames = planned.artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames))
  return { ...line, what: { kit: MOCKUPS.id, plan: planned }, missing: frames.find((f) => f.missing)?.missing }
}
/** A store's pictures with the template that is chosen for them. */
export function lineOfKit(product: Product, kit: Kit, mine: readonly Template[]): Line | undefined {
  const template = templateOf(product, kit, mine)
  if (!template) return undefined
  const planned = plan(product, kit, template, product.documents[kit.id] ?? emptyDocument(template.id))
  return {
    key: kit.id,
    name: kit.name,
    href: `#/p/${product.id}/kit/${kit.id}`,
    what: { kit: kit.id, plan: planned },
    ...(picturesIn(planned) ? {} : { missing: 'has no picture that is ready' }),
  }
}
/** What is known about it before it is drawn. */
export const notesOf = ({ name, what }: Line): Exported['issues'] =>
  'planned' in what ? what.planned.issues.map((i) => ({ ...i, where: name })) : issuesIn(what.plan)
/** Whether it stands in light that can be followed. */
export const isLit = ({ what }: Line) => 'planned' in what && what.planned.job.film.stage.look !== 'flat'

/** What pictures take here. It outlives the sheet, as it stays the same for whatever is chosen in it. */
const rates = new Map<string, Rate>()
const each = new Map<string, number>()
/** What could not be timed is not tried again and again. */
const failed = new Set<string>()
const keyOf = ({ key, what }: Line) =>
  'planned' in what
    ? probeKey(what.planned)
    : `${key} ${JSON.stringify(what.plan.artifacts.map((a) => a.scenes[0]?.job))}`
/** Seconds that all of it takes, once that was found out. */
export function secondsOf(line: Line): number | undefined {
  const key = keyOf(line)
  const { what } = line
  if (!('planned' in what)) {
    const one = each.get(key)
    return one === undefined ? undefined : wholeTimeOfKit(what.plan, one)
  }
  const rate = rates.get(key)
  return rate && wholeTime(what.planned, rate)
}

/**
 * Finds out how long these take, one after another, by timing a few pictures of each. Not while something else is
 * exported, as both would take longer. `held` is a picture that someone waits for, which comes first.
 */
export function useTiming(lines: Line[], held: RefObject<Promise<unknown> | undefined>) {
  const [, redraw] = useState(0)
  const latest = useRef(lines)
  latest.current = lines
  const isBusy = useExports(({ jobs }) => lines.some((l) => waitingIn(jobs, l.what) > 0))
  const thread = useRef<ReturnType<typeof borrow>>(undefined)
  const running = useRef(false)
  const gone = useRef(false)
  /** Films are being timed right now. Nothing else is on that thread then, so what is ended is only that. */
  const timing = useRef(false)
  const end = () => {
    if (!timing.current) return
    timing.current = false
    void thread.current?.studio.draw.halt()
  }
  const films = lines.some((l) => 'planned' in l.what)
  // biome-ignore lint/correctness/useExhaustiveDependencies: ending reads what is there then
  useEffect(() => {
    if (!films || !canStage()) return
    const own = borrow()
    thread.current = own
    return () => {
      end()
      thread.current = undefined
      own.giveBack()
    }
  }, [films])
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])
  const next = () =>
    latest.current.find(
      (l) =>
        !l.missing &&
        secondsOf(l) === undefined &&
        !failed.has(keyOf(l)) &&
        !waitingIn(useExports.getState().jobs, l.what) &&
        (!('planned' in l.what) || thread.current),
    )
  // Runs after every change. While one run is under way it picks changes up by itself.
  useEffect(() => {
    if (running.current) return
    running.current = true
    void (async () => {
      for (;;) {
        // Much can change while someone waits for a picture, so what comes next is looked up after that.
        await held.current
        const line = gone.current ? undefined : next()
        if (!line) break
        const key = keyOf(line)
        const product = useStore.getState().product!
        try {
          if ('planned' in line.what) {
            timing.current = true
            const rate = await timeOf(product, line.what.planned, thread.current?.studio, () => !timing.current)
            const wasEnded = !timing.current
            timing.current = false
            if (rate) rates.set(key, rate)
            else if (!wasEnded) failed.add(key)
          } else {
            const one = await timeOfKit(product, line.what.plan)
            if (one === undefined) failed.add(key)
            else each.set(key, one)
          }
        } catch {
          // What is wrong is said by the export itself. Here it only means that there is no time to tell.
          timing.current = false
          failed.add(key)
        }
        if (!gone.current) redraw((n) => n + 1)
      }
      running.current = false
    })()
  })
  const known = lines.every((l) => secondsOf(l) !== undefined)
  const sum = (some: Line[]) => some.reduce((n, l) => n + secondsOf(l)!, 0)
  const isFilm = (l: Line) => 'planned' in l.what
  return {
    of: secondsOf,
    /** Of all of them, once each is known. The two queues run beside each other. */
    seconds:
      known && lines.length ? Math.max(sum(lines.filter(isFilm)), sum(lines.filter((l) => !isFilm(l)))) : undefined,
    /** It is being found out, and not put off or given up. */
    isComing: !isBusy && !lines.some((l) => failed.has(keyOf(l))),
    isBusy,
    /** Ends what is being timed now. It starts again once nobody waits for something else. */
    end,
  }
}
