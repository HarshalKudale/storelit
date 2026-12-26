/** What the interface and whoever keeps its projects say to each other: the local server, or the browser's storage. */
import type { Asset, Product } from '@storelit/schema'

export class ApiError extends Error {
  constructor(
    /** 0 when there was no answer at all. */
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export interface ProjectEntry {
  id: string
  name: string
  /** In the web version there is none, and this tells a copy from the first one. */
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
/** What is in the export folders, by folder below `exports`. */
export type ExportFolders = Record<string, { files: number; at: string; list: ExportedFile[] }>
export const typeOfExport = (name: string) =>
  name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.png') ? 'image/png' : 'text/plain;charset=utf-8'
