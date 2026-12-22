/** Talks to the local server. Nothing else in the UI reaches disk. */
import type { Asset, Product } from '@assetkit/schema'
import type { Template } from '@assetkit/templates'

const token = document.querySelector<HTMLMetaElement>('meta[name=assetkit-token]')?.content ?? ''

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`/api/${path}`, { ...init, headers: { 'x-assetkit-token': token } })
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
  missing: boolean
}
export interface Opened {
  product: Product
  folder: string
}

export const api = {
  list: () => json<ProjectEntry[]>('projects'),
  create: (input: { name: string; tagline: string; types: string[]; folder?: string }) =>
    json<Opened & { existing: boolean }>('projects', { method: 'POST', body: JSON.stringify(input) }),
  open: (id: string) => json<Opened>(`projects/${id}`),
  save: (product: Product) =>
    json<{ revision: number }>(`projects/${product.id}`, { method: 'PUT', body: JSON.stringify(product) }),
  forget: (id: string) => json(`projects/${id}`, { method: 'DELETE' }),
  addAsset: (id: string, extension: string, data: Blob) =>
    json<{ hash: string; file: string }>(`projects/${id}/assets?ext=${extension}`, { method: 'POST', body: data }),
  asset: async (id: string, asset: Pick<Asset, 'file' | 'mime'>) =>
    new Blob([await (await call(`projects/${id}/assets/${asset.file}`)).blob()], { type: asset.mime }),
  clearExports: (id: string, kit: string) =>
    json<{ folder: string }>(`projects/${id}/exports/${kit}`, { method: 'DELETE' }),
  writeExport: (id: string, kit: string, name: string, data: Blob) =>
    json(`projects/${id}/exports/${kit}/${name}`, { method: 'PUT', body: data }),
  templates: () => json<{ templates: Template[]; problems: string[] }>('templates'),
  saveTemplate: (t: Template) => json(`templates/${t.kit}/${t.id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteTemplate: (t: Template) => json(`templates/${t.kit}/${t.id}`, { method: 'DELETE' }),
  importBackup: (file: Blob) => json<{ id: string }>('import', { method: 'POST', body: file }),
}
