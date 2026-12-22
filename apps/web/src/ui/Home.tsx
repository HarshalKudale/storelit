import { type Platform, type Project, SCHEMA_VERSION } from '@assetkit/schema'
import { styles } from '@assetkit/templates'
import { useEffect, useState } from 'react'
import { opfs } from '../storage/blobs'
import { db, removeProject, restoreProject, saveProject } from '../storage/db'
import { PlatformPicker } from './platforms'
import { useStore } from './state'

export function Home() {
  const fail = useStore((s) => s.fail)
  const [projects, setProjects] = useState<Project[]>([])
  const [name, setName] = useState('')
  const [tagline, setTagline] = useState('')
  const [chosen, setChosen] = useState<Platform[]>([])
  const [deleting, setDeleting] = useState('')
  const [replacing, setReplacing] = useState<{ file: File; name: string } | null>(null)
  const [storage, setStorage] = useState('')

  const refresh = async () => {
    setProjects(await db.projects.toArray())
    const persisted = await navigator.storage.persisted()
    const used = (await opfs.usage()) / 1048576
    const { quota = 0 } = await navigator.storage.estimate()
    setStorage(
      `${used.toFixed(1)} MB of files stored, ${(quota / 1073741824).toFixed(0)} GB available. ${
        persisted
          ? 'The browser has agreed to keep this data.'
          : 'The browser may clear this data when space runs low, so keep backups.'
      }`,
    )
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once
  useEffect(() => void refresh().catch(fail), [])

  async function create() {
    const project: Project = {
      id: crypto.randomUUID(),
      schemaVersion: SCHEMA_VERSION,
      name: name.trim(),
      tagline: { en: tagline.trim() },
      platforms: chosen,
      brand: { primary: '#4b3fd1', accent: '#e0567a' },
      styleId: styles[0]!.id,
    }
    await saveProject({ project, assets: [], shots: [], kitItems: [] })
    location.hash = `#/${project.id}/assets`
  }

  async function restore(file: File, confirmed = false) {
    try {
      const result = await restoreProject(file, confirmed)
      setReplacing(result.exists ? { file, name: result.name } : null)
      if (!result.exists) location.hash = `#/${result.id}/assets`
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <section className="card">
        <h2 className="mb-3 font-semibold">New project</h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            create().catch(fail)
          }}
        >
          <label className="block text-sm font-medium">
            Name
            <input className="field mt-1" required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            One-line tagline
            <input className="field mt-1" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </label>
          <PlatformPicker value={chosen} onChange={setChosen} />
          <button type="submit" className="btn btn-go" disabled={!name.trim() || !chosen.length}>
            Create project
          </button>
        </form>
      </section>
      <section>
        <h2 className="mb-3 font-semibold">Projects</h2>
        {!projects.length && (
          <p className="mb-3 text-sm text-soft">None yet. Everything you add stays in this browser.</p>
        )}
        <ul className="mb-4 space-y-2">
          {projects.map((p) => (
            <li key={p.id} className="card flex items-center gap-3 py-3">
              <a className="font-medium underline" href={`#/${p.id}/assets`}>
                {p.name}
              </a>
              <button
                type="button"
                className="btn ml-auto"
                onClick={() => (deleting === p.id ? removeProject(p.id).then(refresh).catch(fail) : setDeleting(p.id))}
              >
                {deleting === p.id ? 'Delete for good?' : 'Delete'}
              </button>
            </li>
          ))}
        </ul>
        <label className="btn inline-block">
          Restore a backup
          <input
            type="file"
            accept=".zip"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void restore(file)
              e.target.value = ''
            }}
          />
        </label>
        {replacing && (
          <div className="card mt-3 text-sm">
            “{replacing.name}” is already here. Replace it with the backup?
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn btn-go" onClick={() => restore(replacing.file, true)}>
                Replace
              </button>
              <button type="button" className="btn" onClick={() => setReplacing(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <p className="mt-6 text-xs text-soft">{storage}</p>
      </section>
    </div>
  )
}
