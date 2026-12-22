import { productTypes } from '@assetkit/kits'
import { useEffect, useState } from 'react'
import { api, type ProjectEntry } from '../api'
import { useStore } from '../store'

export function Home() {
  const fail = useStore((s) => s.fail)
  const [projects, setProjects] = useState<ProjectEntry[] | null>(null)
  const load = () => api.list().then(setProjects).catch(fail)
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once
  useEffect(() => void load(), [])

  async function importOld(file: File) {
    try {
      const { id } = await api.importBackup(file)
      location.hash = `#/p/${id}/assets`
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="grow text-2xl font-bold">Products</h1>
        <label className="btn">
          Import old backup
          <input
            type="file"
            accept=".zip"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && importOld(e.target.files[0])}
          />
        </label>
        <a className="btn btn-go" href="#/new">
          New product
        </a>
      </div>
      {projects && !projects.length && <p className="text-sm text-dim">None yet.</p>}
      <ul className="space-y-2">
        {projects?.map((p) => (
          <li key={p.id} className="card flex items-center gap-3">
            <div className="grow">
              {p.missing ? (
                <span className="font-semibold text-bad">{p.name} (folder not found)</span>
              ) : (
                <a className="font-semibold underline" href={`#/p/${p.id}/assets`}>
                  {p.name}
                </a>
              )}
              <p className="text-xs text-dim">{p.folder}</p>
            </div>
            <button
              type="button"
              className="btn"
              title="The folder and its files are kept"
              onClick={() => api.forget(p.id).then(load).catch(fail)}
            >
              Remove from list
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function NewProduct() {
  const fail = useStore((s) => s.fail)
  const [name, setName] = useState('')
  const [tagline, setTagline] = useState('')
  const [folder, setFolder] = useState('')
  const [types, setTypes] = useState<string[]>([])

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault()
        api
          .create({ name: name.trim(), tagline: tagline.trim(), types, folder: folder.trim() || undefined })
          .then(({ product }) => {
            location.hash = `#/p/${product.id}/assets`
          })
          .catch(fail)
      }}
    >
      <div>
        <h1 className="text-3xl font-bold">What are you shipping?</h1>
        <p className="mt-2 text-sm text-dim">Asked once. This decides which store kits you see.</p>
      </div>
      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-sm font-semibold">
            Product name
            <input className="field mt-1" required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">
            One-line description
            <input className="field mt-1" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">
            Project folder
            <input
              className="field mt-1"
              value={folder}
              placeholder={`~/Assetkit/${name.trim() || 'Product name'}`}
              onChange={(e) => setFolder(e.target.value)}
            />
          </label>
          <p className="text-xs text-dim">Originals, settings and exports are ordinary files in this folder.</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Kind of product</legend>
          {productTypes().map((t) => (
            <label key={t.id} className="card flex cursor-pointer items-center gap-3 has-checked:border-pick">
              <input
                type="checkbox"
                checked={types.includes(t.id)}
                onChange={(e) => setTypes(e.target.checked ? [...types, t.id] : types.filter((x) => x !== t.id))}
              />
              <span className="font-semibold">{t.label}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <button type="submit" className="btn btn-go px-6 py-2 text-sm" disabled={!name.trim() || !types.length}>
        Create and add assets
      </button>
    </form>
  )
}
