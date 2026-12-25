/** Talks to the local server. Nothing else in the UI reaches disk. */

import { CINEMATICS, type Film } from '@storelit/films/schema'
import type { Asset, Product } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { drawable } from './svg'

const tokenIn = (page: Document) => page.querySelector<HTMLMetaElement>('meta[name=storelit-token]')?.content ?? ''
let token = tokenIn(document)

export class ApiError extends Error {
  constructor(
    /** 0 when there was no answer at all. */
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const send = (path: string, init: RequestInit) =>
  fetch(`/api/${path}`, { ...init, headers: { 'x-storelit-token': token } }).catch(() => {
    throw new ApiError(0, 'The local server does not answer. Start Storelit again to go on.')
  })

/** The server makes a new key every time it starts. An open page fetches it, so that a restart costs no work. */
async function renewed() {
  const page = await fetch('/').then(
    async (r) => new DOMParser().parseFromString(await r.text(), 'text/html'),
    () => null,
  )
  const next = page ? tokenIn(page) : ''
  if (!next || next === token) return false
  token = next
  return true
}

export async function call(path: string, init: RequestInit = {}) {
  let res = await send(path, init)
  if (res.status === 401 && (await renewed())) res = await send(path, init)
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(res.status, error ?? `The local server answered ${res.status}.`)
  }
  return res
}
const json = async <T>(path: string, init?: RequestInit) => (await call(path, init)).json() as Promise<T>

export interface ProjectEntry {
  id: string
  name: string
  folder: string
  /** The folder is not where it was. */
  missing: boolean
  /** Why it cannot be opened, when the folder is there. */
  problem?: string
  tagline?: string
  changed?: string
  cover?: Pick<Asset, 'file' | 'mime'>[]
}
export interface Opened {
  product: Product
  folder: string
}

export interface ExportedFile {
  name: string
  /** Bytes. */
  size: number
  at: string
}
const typeOf = (name: string) =>
  name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.png') ? 'image/png' : 'text/plain;charset=utf-8'

export const api = {
  list: () => json<ProjectEntry[]>('projects'),
  create: (input: { name: string; tagline: string; types: string[]; folder?: string }) =>
    json<Opened & { existing: boolean }>('projects', { method: 'POST', body: JSON.stringify(input) }),
  open: (id: string) => json<Opened>(`projects/${id}`),
  save: (product: Product) =>
    json<{ revision: number }>(`projects/${product.id}`, { method: 'PUT', body: JSON.stringify(product) }),
  revision: async (id: string) => (await json<{ revision: number }>(`projects/${id}/revision`)).revision,
  adopt: (folder: string) =>
    json<Opened & { copied: boolean }>('projects/adopt', { method: 'POST', body: JSON.stringify({ folder }) }),
  relocate: (id: string, folder: string) =>
    json(`projects/${id}/folder`, { method: 'PUT', body: JSON.stringify({ folder }) }),
  copy: (id: string) => json<{ id: string; folder: string }>(`projects/${id}/copy`, { method: 'POST' }),
  forget: (id: string) => json(`projects/${id}`, { method: 'DELETE' }),
  addAsset: (id: string, extension: string, data: Blob) =>
    json<{ hash: string; file: string }>(`projects/${id}/assets?ext=${extension}`, { method: 'POST', body: data }),
  /** A file of the project as something every worker can read: an SVG comes as the picture drawn from it. */
  asset: async (id: string, asset: Pick<Asset, 'file' | 'mime'>) =>
    drawable(new Blob([await (await call(`projects/${id}/assets/${asset.file}`)).blob()], { type: asset.mime })),
  /** What is in the export folders, by folder below `exports`. */
  exported: (id: string) =>
    json<Record<string, { files: number; at: string; list: ExportedFile[] }>>(`projects/${id}/exports`),
  /** One of those files. */
  exportedFile: async (id: string, folder: string, name: string) =>
    new Blob([await (await call(`projects/${id}/exports/${folder}/${name}`)).blob()], { type: typeOf(name) }),
  /** Takes away what earlier exports of the kit wrote and this one did not. */
  finishExport: (id: string, kit: string, files: string[]) =>
    json<{ folder: string }>(`projects/${id}/exports/${kit}`, { method: 'POST', body: JSON.stringify({ files }) }),
  /** `folder` is below `exports`: a kit's id, or `mockups/iphone`. */
  writeExport: (id: string, folder: string, name: string, data: Blob) =>
    json(`projects/${id}/exports/${folder}/${name}`, { method: 'PUT', body: data }),
  templates: () => json<{ templates: Template[]; films: Film[]; scenes: Film[]; problems: string[] }>('templates'),
  saveTemplate: (t: Template) => json(`templates/${t.kit}/${t.id}`, { method: 'PUT', body: JSON.stringify(t) }),
  /** A film, or a realistic mockup. */
  saveFilm: (f: Film) => json(`templates/${f.kit ?? CINEMATICS}/${f.id}`, { method: 'PUT', body: JSON.stringify(f) }),
  deleteFilm: (f: Film) => json(`templates/${f.kit ?? CINEMATICS}/${f.id}`, { method: 'DELETE' }),
  deleteTemplate: (t: Template) => json(`templates/${t.kit}/${t.id}`, { method: 'DELETE' }),
  importBackup: (file: Blob) => json<{ id: string }>('import', { method: 'POST', body: file }),
}
