import { emptyDocument } from '@assetkit/core'
import type { KitDocument, Product } from '@assetkit/schema'
import type { Template } from '@assetkit/templates'
import { create } from 'zustand'
import { api } from './api'

interface State {
  product: Product | null
  folder: string
  error: string
  /** Something to tell the user that is not a failure. Survives opening a project. */
  notice: string
  pending: boolean
  /** The last save failed: what is on screen is not on disk. */
  unsaved: boolean
  past: Product[]
  future: Product[]
  /** Templates the user saved. null until they are read. */
  mine: Template[] | null
  loadTemplates(): Promise<void>
  saveTemplate(t: Template): Promise<void>
  deleteTemplate(t: Template): Promise<void>
  open(id: string): Promise<void>
  /** `merge` joins rapid changes of one control into a single undo step. */
  update(change: (p: Product) => Product, merge?: string): void
  undo(): void
  redo(): void
  fail(e: unknown): void
}

let revision = 0
let timer: ReturnType<typeof setTimeout> | undefined
let saving: Promise<void> | null = null
let dirty = false
let lastMerge = { key: '', at: 0 }

async function saveAll() {
  while (dirty) {
    dirty = false
    const product = useStore.getState().product
    if (!product) return
    try {
      revision = (await api.save({ ...product, revision })).revision
      useStore.setState({ unsaved: false })
    } catch (e) {
      useStore.setState({ unsaved: true })
      useStore.getState().fail(e)
    }
  }
}

/** One save at a time, always of the newest state, so revisions stay in step. */
function flush(): Promise<void> {
  clearTimeout(timer)
  // `finally` runs later than this assignment even when there is nothing to save.
  saving ??= saveAll().finally(() => {
    saving = null
    if (dirty) return flush()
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
  if (!useStore.getState().pending) return
  void flush()
  e.preventDefault()
})

export const useStore = create<State>((set, get) => ({
  product: null,
  folder: '',
  error: '',
  notice: '',
  pending: false,
  unsaved: false,
  past: [],
  future: [],
  mine: null,
  async loadTemplates() {
    try {
      const { templates, problems } = await api.templates()
      set({ mine: templates })
      if (problems.length) set({ notice: `These saved templates could not be read: ${problems.join(', ')}` })
    } catch (e) {
      set({ mine: [] })
      get().fail(e)
    }
  },
  async saveTemplate(t) {
    await api.saveTemplate(t)
    set((s) => ({ mine: [...(s.mine ?? []).filter((m) => m.id !== t.id), t] }))
  },
  async deleteTemplate(t) {
    await api.deleteTemplate(t)
    set((s) => ({ mine: (s.mine ?? []).filter((m) => m.id !== t.id) }))
  },
  async open(id) {
    await flush()
    set({ product: null, error: '', past: [], future: [], unsaved: false })
    try {
      const { product, folder } = await api.open(id)
      revision = product.revision
      set({ product, folder })
    } catch (e) {
      get().fail(e)
    }
  },
  update(change, merge = '') {
    const current = get().product
    if (!current) return
    const product = change(current)
    const now = performance.now()
    const joined = merge !== '' && lastMerge.key === merge && now - lastMerge.at < 800
    lastMerge = { key: merge, at: now }
    set((s) => ({ product, past: joined ? s.past : [...s.past.slice(-99), current], future: [] }))
    schedule()
  },
  undo() {
    const { past, product, future } = get()
    const previous = past.at(-1)
    if (!previous || !product) return
    lastMerge = { key: '', at: 0 }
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

/** Changes one kit's document. */
export const editDocument = (
  kitId: string,
  templateId: string,
  change: (d: KitDocument) => KitDocument,
  merge?: string,
) =>
  useStore.getState().update(
    (p) => ({
      ...p,
      documents: { ...p.documents, [kitId]: change(p.documents[kitId] ?? emptyDocument(templateId)) },
    }),
    merge,
  )
