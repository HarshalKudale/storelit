import { type ProjectData, parseProjectData } from '@assetkit/schema'
import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate'

export interface Entry {
  path: string
  data: Uint8Array
}

// A fixed date keeps the same input giving the same ZIP bytes.
const MTIME = new Date(2020, 0, 1)

export function zipEntries(entries: Entry[]): Uint8Array<ArrayBuffer> {
  const files: Zippable = {}
  for (const e of entries) files[e.path] = [e.data, { level: e.path.endsWith('.png') ? 0 : 6, mtime: MTIME }]
  return zipSync(files) as Uint8Array<ArrayBuffer>
}
export const unzip = (bytes: Uint8Array) => unzipSync(bytes)
export const textEntry = (path: string, text: string): Entry => ({ path, data: strToU8(text) })

/** project.json plus the original files, named by hash. */
export function writeBackup(data: ProjectData, files: Map<string, Uint8Array>): Uint8Array<ArrayBuffer> {
  return zipEntries([
    textEntry('project.json', JSON.stringify(data, null, 2)),
    ...[...files].map(([hash, bytes]) => ({ path: `files/${hash}`, data: bytes })),
  ])
}

export function readBackup(bytes: Uint8Array) {
  const entries = unzip(bytes)
  const json = entries['project.json']
  if (!json) throw new Error('This is not a project backup: project.json is missing.')
  const data = parseProjectData(JSON.parse(strFromU8(json)))
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  for (const asset of data.assets) {
    const file = entries[`files/${asset.fileHash}`]
    if (!file) throw new Error(`The backup is missing the file for “${asset.name}”.`)
    files.set(asset.fileHash, file as Uint8Array<ArrayBuffer>)
  }
  return { data, files }
}
