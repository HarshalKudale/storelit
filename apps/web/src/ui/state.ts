import type { ProjectData } from '@assetkit/schema'
import { create } from 'zustand'
import { collectGarbage, loadProject, saveProject } from '../storage/db'

interface State {
  data: ProjectData | null
  missing: boolean
  error: string
  /** Writes not yet committed. */
  pending: number
  open(id: string): Promise<void>
  update(change: (data: ProjectData) => ProjectData): void
  fail(error: unknown): void
}

// Each write starts at once; IndexedDB runs overlapping transactions in the order they were made.
let latest: Promise<unknown> = Promise.resolve()
addEventListener('beforeunload', (e) => {
  if (useStore.getState().pending) e.preventDefault()
})

export const useStore = create<State>((set, get) => ({
  data: null,
  missing: false,
  error: '',
  pending: 0,
  async open(id) {
    set({ data: null, missing: false, error: '' })
    try {
      await latest
      await collectGarbage()
      const data = await loadProject(id)
      set({ data, missing: !data })
    } catch (e) {
      get().fail(e)
    }
  },
  update(change) {
    const current = get().data
    if (!current) return
    const data = change(current)
    set({ data })
    set((s) => ({ pending: s.pending + 1 }))
    latest = saveProject(data)
      .catch((e) => get().fail(e))
      .finally(() => set((s) => ({ pending: s.pending - 1 })))
  },
  fail(error) {
    set({ error: error instanceof Error ? error.message : String(error) })
  },
}))

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'project'
