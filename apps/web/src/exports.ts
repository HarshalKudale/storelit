/**
 * What is being exported. It belongs to the app and not to a page, so it goes on while one works elsewhere, also in
 * another project. Everything about an export is as it was when it was started.
 */

import type { Plan, PlannedFilm, Progress } from '@storelit/core'
import { FORMATS, PICTURES } from '@storelit/films'
import type { Product } from '@storelit/schema'
import { create } from 'zustand'
import { handOver } from './handover'
import { useStore } from './store'
import { exportFilm } from './ui/exportFilm'
import { type Exported, exportKit, type KitProgress } from './ui/exportKit'
import { apart, type Studio } from './worker/film'

/** A film or a realistic mockup, or pictures that are made of layers: a store kit or a flat mockup. */
export type What = { planned: PlannedFilm } | { kit: string; plan: Plan }
/** Its folder below `exports`. */
export const folderIn = (what: What) => ('planned' in what ? what.planned.folder : what.plan.folder)
export interface Wish {
  name: string
  /** What of it, such as the device and the quality. */
  about: string
  /** Where it is in the app. */
  href: string
  what: What
  /** Seconds that it will take, where that was found out. */
  guess?: number | undefined
}
/** How far one is. */
export interface Far {
  /** 0 to 1. */
  part: number
  left?: number | undefined
  /** Which picture of how many. */
  at: string
}
export interface Job extends Wish {
  id: number
  /** What was asked for with one press of Export has the same one. */
  batch: number
  product: Product
  folder: string
  state: 'waiting' | 'running' | 'done' | 'failed'
  far?: Far
  made?: Exported
  problem?: string
  /** Nobody has looked at what came of it yet. */
  isNew: boolean
}

export const useExports = create<{ jobs: Job[] }>(() => ({ jobs: [] }))
const change = (id: number, values: Partial<Job>) =>
  useExports.setState(({ jobs }) => ({ jobs: jobs.map((j) => (j.id === id ? { ...j, ...values } : j)) }))
const drop = (id: number) => useExports.setState(({ jobs }) => ({ jobs: jobs.filter((j) => j.id !== id) }))
let last = 0

/**
 * Two queues that do not wait for each other. A film may take an hour and has the graphics card's light; a kit takes
 * seconds and is drawn elsewhere.
 */
type Lane = 'light' | 'layers'
const laneOf = (what: What): Lane => ('planned' in what ? 'light' : 'layers')
export const isOpen = ({ state }: Job) => state === 'waiting' || state === 'running'
export const waitingIn = (jobs: readonly Job[], what: What) =>
  jobs.filter((j) => isOpen(j) && laneOf(j.what) === laneOf(what)).length

/** The thread that films are exported with. It is there while something is exported or about to be, as it takes a lot of memory. */
let thread: ReturnType<typeof apart> | undefined
let users = 0
export function borrow(): { studio: Studio; giveBack(): void } {
  thread ??= apart()
  users++
  const studio = thread
  let isBack = false
  return {
    studio,
    giveBack() {
      if (isBack) return
      isBack = true
      if (--users) return
      thread?.close()
      thread = undefined
    },
  }
}

const ending = new Map<number, AbortController>()
/** Whoever looks at a film while it is made. */
const watching = new Map<number, (frame: ImageBitmap) => void>()
export function watch(id: number, show: (frame: ImageBitmap) => void) {
  watching.set(id, show)
  return () => {
    if (watching.get(id) === show) watching.delete(id)
  }
}
/** Width of the film that is seen while it is made. */
const SEEN = 640

const farOf = ({ kind }: PlannedFilm, p: Progress): Far => {
  const canvas = (kind === 'film' ? FORMATS : PICTURES)[p.format].name
  const which = p.files > 1 ? `, ${kind === 'film' ? 'film' : 'picture'} ${p.file} of ${p.files}` : ''
  return {
    ...{ part: p.part, left: p.left },
    at: kind === 'film' ? `Frame ${p.frame} of ${p.frames} · ${canvas}${which}` : `${canvas}${which}`,
  }
}
const farOfKit = ({ part, left, done, all }: KitProgress): Far => ({
  ...{ part, left },
  at: `Picture ${Math.min(all, done + 1)} of ${all}`,
})

async function work({ id, what, product, folder }: Job, studio: Studio | undefined, signal: AbortSignal) {
  if (!('planned' in what))
    return exportKit(product, what.kit, what.plan, folder, { signal, step: (p) => change(id, { far: farOfKit(p) }) })
  const { planned } = what
  const see = (frame: ImageBitmap) => {
    const show = watching.get(id)
    if (show) show(frame)
    else frame.close()
  }
  const waiting = { signal, step: (p: Progress) => change(id, { far: farOf(planned, p) }) }
  return exportFilm(product, planned, folder, { ...waiting, see: { width: SEEN, frame: see } }, studio)
}
/** Those of one press of Export that are done, until the last of them is over. */
const finished = new Map<number, Job[]>()
async function over({ id, batch }: Job) {
  const { jobs } = useExports.getState()
  const done = jobs.find((j) => j.id === id && j.state === 'done')
  const all = [...(finished.get(batch) ?? []), ...(done ? [done] : [])]
  finished.set(batch, all)
  if (jobs.some((j) => j.batch === batch && isOpen(j))) return
  finished.delete(batch)
  if (all.length) await handOver(all).catch(useStore.getState().fail)
}
const running = new Set<Lane>()
/** One after another, always the one that has waited longest. */
async function run(lane: Lane) {
  if (running.has(lane)) return
  running.add(lane)
  const own = lane === 'light' ? borrow() : undefined
  for (;;) {
    const job = useExports.getState().jobs.find((j) => j.state === 'waiting' && laneOf(j.what) === lane)
    if (!job) break
    const end = new AbortController()
    ending.set(job.id, end)
    change(job.id, { state: 'running' })
    try {
      const made = await work(job, own?.studio, end.signal)
      // Stopped: what was written before that stays in the folder.
      if (!made || end.signal.aborted) drop(job.id)
      else if (made.files.length) change(job.id, { state: 'done', made, isNew: true })
      else change(job.id, { state: 'failed', made, problem: 'Nothing was written.', isNew: true })
    } catch (e) {
      change(job.id, { state: 'failed', problem: e instanceof Error ? e.message : String(e), isNew: true })
    }
    ending.delete(job.id)
    await over(job)
  }
  own?.giveBack()
  running.delete(lane)
}

/** Exports these, with the project as it is now. */
export function start(wishes: readonly Wish[]) {
  const { product, folder } = useStore.getState()
  if (!product) return
  const batch = ++last
  const jobs = wishes.map((w): Job => ({ ...w, id: ++last, batch, product, folder, state: 'waiting', isNew: false }))
  useExports.setState((s) => ({ jobs: [...s.jobs, ...jobs] }))
  for (const lane of new Set(jobs.map((j) => laneOf(j.what)))) void run(lane)
}
/** Notes what was written at once, such as one frame. */
export function note(wish: Wish, made: Exported) {
  const { product, folder } = useStore.getState()
  if (!product) return
  const job: Job = { ...wish, id: ++last, batch: last, product, folder, state: 'done', made, isNew: true }
  useExports.setState((s) => ({ jobs: [...s.jobs, job] }))
}
/** Ends one, or takes it off the list. */
export function stop(id: number) {
  const end = ending.get(id)
  if (end) end.abort()
  else drop(id)
}
/** Someone looks at the page where they all are. */
export function seen() {
  if (useExports.getState().jobs.some((j) => j.isNew))
    useExports.setState(({ jobs }) => ({ jobs: jobs.map((j) => (j.isNew ? { ...j, isNew: false } : j)) }))
}

/** All that is left to do, from 0 to 1, or undefined when nothing is. */
export function partOf(jobs: readonly Job[]): number | undefined {
  const open = jobs.filter(isOpen)
  if (!open.length) return undefined
  return open.reduce((n, j) => n + (j.far?.part ?? 0), 0) / open.length
}

// The window draws them, so they end with it. The browser asks first.
addEventListener('beforeunload', (e) => {
  if (useExports.getState().jobs.some(isOpen)) e.preventDefault()
})
// Whoever waits is often in another tab.
useExports.subscribe(({ jobs }) => {
  const part = partOf(jobs)
  const plain = document.title.replace(/^\d+% · /, '')
  document.title = part === undefined ? plain : `${Math.floor(part * 100)}% · ${plain}`
})
