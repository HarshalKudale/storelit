/** Hands exported files over as one ZIP. Only the web version does: on the desktop they are in a folder already. */
import { writeZip } from '@storelit/export/zip'
import type { Product } from '@storelit/schema'
import { api } from './api'

/** `trail-play-store.zip`, or `trail-store-kits.zip` with a folder for each. */
export function zipName(product: string, folders: readonly string[]) {
  const name = product
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return `${name || 'storelit'}-${folders.length === 1 ? folders[0] : 'store-kits'}.zip`
}

export async function download(product: Product, folders: { folder: string; files: string[] }[]) {
  const inside: Record<string, Uint8Array> = {}
  for (const { folder, files } of folders)
    for (const name of files) {
      const file = await api.exportedFile(product.id, folder, name)
      inside[folders.length === 1 ? name : `${folder}/${name}`] = new Uint8Array(await file.arrayBuffer())
    }
  const zip = new Blob([writeZip(inside)], { type: 'application/zip' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(zip)
  link.download = zipName(
    product.name,
    folders.map((f) => f.folder),
  )
  link.click()
  // The browser reads it after this has returned.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
