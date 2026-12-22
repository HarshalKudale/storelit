import { readBackup, writeBackup } from '@assetkit/export'
import type { Asset, KitItem, Project, ProjectData, Shot } from '@assetkit/schema'
import { parseProjectData, SCHEMA_VERSION } from '@assetkit/schema'
import Dexie, { type EntityTable, type Table } from 'dexie'
import { opfs } from './blobs'

export const db = new Dexie('assetkit') as Dexie & {
  projects: EntityTable<Project, 'id'>
  assets: EntityTable<Asset, 'id'>
  shots: EntityTable<Shot, 'id'>
  kitItems: EntityTable<KitItem, 'id'>
  settings: EntityTable<{ key: string; value: unknown }, 'key'>
}
// A schema change needs a new version() here and a step in the schema package's migrations.
db.version(SCHEMA_VERSION).stores({
  projects: 'id',
  assets: 'id, projectId',
  shots: 'id, projectId',
  kitItems: 'id, projectId',
  settings: 'key',
})

const tables = () => [db.projects, db.assets, db.shots, db.kitItems]

export async function loadProject(id: string): Promise<ProjectData | null> {
  const project = await db.projects.get(id)
  if (!project) return null
  const [assets, shots, kitItems] = await Promise.all([
    db.assets.where({ projectId: id }).toArray(),
    db.shots.where({ projectId: id }).sortBy('order'),
    db.kitItems.where({ projectId: id }).toArray(),
  ])
  return parseProjectData({ project, assets, shots, kitItems })
}

export async function saveProject(data: ProjectData) {
  const { project, assets, shots, kitItems } = data
  await db.transaction('rw', tables(), async () => {
    await db.projects.put(project)
    for (const [table, rows] of [
      [db.assets, assets],
      [db.shots, shots],
      [db.kitItems, kitItems],
    ] as const) {
      const t = table as unknown as Table<{ id: string; projectId: string }, string>
      const keep = new Set<string>(rows.map((r) => r.id))
      await t
        .where({ projectId: project.id })
        .filter((r) => !keep.has(r.id))
        .delete()
      await t.bulkPut(rows as readonly { id: string; projectId: string }[] as { id: string; projectId: string }[])
    }
  })
}

export async function removeProject(id: string) {
  await db.transaction('rw', tables(), async () => {
    for (const table of [db.assets, db.shots, db.kitItems]) await table.where({ projectId: id }).delete()
    await db.projects.delete(id)
  })
  await collectGarbage()
}

/** Removes stored files that no asset in any project points at. */
export async function collectGarbage() {
  const used = new Set((await db.assets.toArray()).map((a) => a.fileHash))
  for (const hash of await opfs.list()) if (!used.has(hash)) await opfs.delete(hash)
}

export async function filesFor(data: ProjectData) {
  const files = new Map<string, Blob>()
  for (const asset of data.assets)
    if (!files.has(asset.fileHash)) files.set(asset.fileHash, await opfs.get(asset.fileHash))
  return files
}

export async function backupProject(data: ProjectData) {
  const files = new Map<string, Uint8Array>()
  for (const [hash, blob] of await filesFor(data)) files.set(hash, new Uint8Array(await blob.arrayBuffer()))
  return new Blob([writeBackup(data, files)], { type: 'application/zip' })
}

/** Restores ids as they were. An existing project with the same id is only replaced after `confirmed`. */
export async function restoreProject(
  file: Blob,
  confirmed = false,
): Promise<{ id: string; name: string; exists: boolean }> {
  const { data, files } = readBackup(new Uint8Array(await file.arrayBuffer()))
  const { id, name } = data.project
  if (!confirmed && (await db.projects.get(id))) return { id, name, exists: true }
  for (const [hash, bytes] of files) {
    if ((await opfs.put(new Blob([bytes]))) !== hash) throw new Error('A file in the backup is damaged.')
  }
  await saveProject(data)
  return { id, name, exists: false }
}
