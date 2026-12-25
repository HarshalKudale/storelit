import { mergedProduct } from '@storelit/core'
import type { Film } from '@storelit/films'
import type { Product } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { create } from 'zustand'
import { ApiError, api } from './api'

interface State {
  product: Product | null
  folder: string
  error: string
  /** Something to tell the user that is not a failure. Survives opening a project. */
  notice: string
  pending: boolean
  /** Why the last save failed, when what is on screen is not on disk. */
  unsaved: string
  past: Product[]
  future: Product[]
  /** Templates the user saved. null until they are read. */
  mine: Template[] | null
  /** Films and realistic mockups. */
  myFilms: Film[]
  loadTemplates(): Promise<void>
  saveTemplate(t: Template): Promise<void>
  /** Only the name, also when the template was changed on disk since it was read. */
  renameTemplate(t: Template, name: string): Promise<void>
  deleteTemplate(t: Template): Promise<void>
  saveFilm(f: Film): Promise<void>
  renameFilm(f: Film, name: string): Promise<void>
  deleteFilm(f: Film): Promise<void>
  /** Does nothing while another project has changes that could not be saved. */
  open(id: string): Promise<void>
  retry(): void
  /** Gives up the changes that could not be saved. */
  drop(): void
  /** `merge` joins rapid changes of one control into a single undo step, and all of one gesture. */
  update(change: (p: Product) => Product, merge?: string): void
  undo(): void
  redo(): void
  fail(e: unknown): void
}

/** The project as it is on disk, as far as this window knows. */
let base: Product | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let again: ReturnType<typeof setTimeout> | undefined
let saving: Promise<void> | null = null
let dirty = false
/** Something else has saved the project. */
let stale = false
let opened = 0
let lastMerge = { key: '', at: 0, page: '' }
let gestures = 0
/** What joins everything that one hand does until it lets go, however long it rests in between. */
export const newGesture = () => `${GESTURE}${++gestures}`
const GESTURE = 'gesture-'
/** The same control on another page is another one, however soon it is used. */
const joins = (merge: string) =>
  merge !== '' &&
  lastMerge.key === merge &&
  (merge.startsWith(GESTURE) || (lastMerge.page === location.hash && performance.now() - lastMerge.at < 800))
/** A change that is still being worked out, and the `merge` that it will come with. */
let coming: { merge: string; callOff(): void } | undefined
/** Whoever works out a change says so, and when it is done. Undone meanwhile, it must not come after all. */
export const announce = (change: typeof coming) => {
  coming = change
}

/** Takes in what was changed outside this window. Undo goes on taking back only what was done in it. */
async function takeIn(id: string) {
  const [{ product: found }] = await Promise.all([api.open(id), useStore.getState().loadTemplates()])
  const { product, past, future } = useStore.getState()
  if (!product || product.id !== id || !base) return
  const from = base
  const joined = (p: Product) => mergedProduct(from, p, found)
  const now = joined(product)
  base = found
  useStore.setState({
    product: now.value,
    past: past.map((p) => joined(p).value),
    future: future.map((p) => joined(p).value),
    ...(now.clash
      ? { notice: 'This project was also changed outside this window. Where both changed the same thing, yours stays.' }
      : {}),
  })
}

async function saveAll() {
  while (dirty || stale) {
    const { product } = useStore.getState()
    if (!product || !base) {
      dirty = stale = false
      return
    }
    try {
      if (stale) {
        stale = false
        await takeIn(product.id)
        continue
      }
      dirty = false
      const { revision } = await api.save({ ...product, revision: base.revision })
      base = { ...product, revision }
      useStore.setState({ unsaved: '' })
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        dirty = stale = true
        continue
      }
      // Kept, and tried again until it works.
      dirty = true
      useStore.setState({ unsaved: e instanceof Error ? e.message : String(e) })
      clearTimeout(again)
      again = setTimeout(() => void flush(), 3000)
      return
    }
  }
}

/** One save at a time, always of the newest state, so revisions stay in step. */
function flush(): Promise<void> {
  clearTimeout(timer)
  // `finally` runs later than this assignment even when there is nothing to save.
  saving ??= saveAll().finally(() => {
    saving = null
    if ((dirty || stale) && !useStore.getState().unsaved) return flush()
    useStore.setState({ pending: false })
  })
  return saving
}
function schedule() {
  dirty = true
  useStore.setState({ pending: true })
  clearTimeout(timer)
  timer = setTimeout(() => void flush(), 250)
}
addEventListener('beforeunload', (e) => {
  const { pending, unsaved } = useStore.getState()
  if (!pending && !unsaved) return
  void flush()
  e.preventDefault()
})

/** Looks whether the command line or another window has saved the project that is open. */
async function look() {
  const id = useStore.getState().product?.id
  if (!id || document.hidden || dirty || saving) return
  // Without an answer there is nothing to take in. The next save says what is wrong.
  const revision = await api.revision(id).catch(() => null)
  if (revision === null || dirty || saving || base?.id !== id || base.revision === revision) return
  stale = true
  await flush()
}
setInterval(() => void look(), 1500)
addEventListener('focus', () => void look())

/** Two kits may each have a template of one's own with the same id. */
const sameOne = (a: { id: string; kit?: string }, b: { id: string; kit?: string }) => a.id === b.id && a.kit === b.kit
/** The list with one put in, in its old place if it had one. */
const put = <T extends { id: string; kit?: string }>(all: T[], one: T) =>
  all.some((m) => sameOne(m, one)) ? all.map((m) => (sameOne(m, one) ? one : m)) : [...all, one]

export const useStore = create<State>((set, get) => ({
  product: null,
  folder: '',
  error: '',
  notice: '',
  pending: false,
  unsaved: '',
  past: [],
  future: [],
  mine: null,
  myFilms: [],
  async loadTemplates() {
    try {
      const { templates, films, scenes, problems } = await api.templates()
      set({ mine: templates, myFilms: [...films, ...scenes] })
      if (problems.length) set({ notice: `These saved templates could not be read: ${problems.join(', ')}` })
    } catch (e) {
      // What was read before still holds.
      set((s) => ({ mine: s.mine ?? [] }))
      get().fail(e)
    }
  },
  async saveTemplate(t) {
    await api.saveTemplate(t)
    set((s) => ({ mine: put(s.mine ?? [], t) }))
  },
  async renameTemplate(t, name) {
    await get().loadTemplates()
    await get().saveTemplate({ ...(get().mine?.find((m) => sameOne(m, t)) ?? t), name })
  },
  async deleteTemplate(t) {
    await api.deleteTemplate(t)
    set((s) => ({ mine: (s.mine ?? []).filter((m) => !sameOne(m, t)) }))
  },
  async saveFilm(f) {
    await api.saveFilm(f)
    set((s) => ({ myFilms: put(s.myFilms, f) }))
  },
  async renameFilm(f, name) {
    await get().loadTemplates()
    await get().saveFilm({ ...(get().myFilms.find((m) => m.id === f.id) ?? f), name })
  },
  async deleteFilm(f) {
    await api.deleteFilm(f)
    set((s) => ({ myFilms: s.myFilms.filter((m) => m.id !== f.id) }))
  },
  async open(id) {
    const turn = ++opened
    await flush()
    if (get().unsaved || turn !== opened) return
    base = null
    set({ product: null, error: '', past: [], future: [] })
    try {
      const { product, folder } = await api.open(id)
      if (turn !== opened) return
      base = product
      set({ product, folder })
    } catch (e) {
      if (turn === opened) get().fail(e)
    }
  },
  retry() {
    clearTimeout(again)
    void flush()
  },
  drop() {
    clearTimeout(again)
    dirty = stale = false
    base = null
    set({ product: null, unsaved: '', pending: false, past: [], future: [] })
  },
  update(change, merge = '') {
    const current = get().product
    if (!current) return
    const product = change(current)
    const joined = joins(merge)
    lastMerge = { key: merge, at: performance.now(), page: location.hash }
    set((s) => ({ product, past: joined ? s.past : [...s.past.slice(-99), current], future: [] }))
    schedule()
  },
  undo() {
    if (coming) {
      const { merge, callOff } = coming
      callOff()
      // Nothing of it is here yet, so there is nothing else to take back.
      if (!joins(merge)) return
    }
    const { past, product, future } = get()
    const previous = past.at(-1)
    if (!previous || !product) return
    lastMerge = { key: '', at: 0, page: '' }
    set({ product: previous, past: past.slice(0, -1), future: [product, ...future] })
    schedule()
  },
  redo() {
    const { past, product, future } = get()
    const next = future[0]
    if (!next || !product) return
    set({ product: next, past: [...past, product], future: future.slice(1) })
    schedule()
  },
  fail(e) {
    set({ error: e instanceof Error ? e.message : String(e) })
  },
}))
