import { useEffect, useState } from 'react'
import { api, type ProjectEntry } from '../api'
import { useStore } from '../store'
import { useUndoKeys, when } from './parts'
import { AREAS, areaPath, Page, Shell } from './Shell'
import { TypePicker } from './TypePicker'

/** A few of a project's own pictures, to know it by. */
function Cover({ id, files }: { id: string; files: NonNullable<ProjectEntry['cover']> }) {
  const [urls, setUrls] = useState<string[]>([])
  const names = files.map((f) => f.file).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list is made anew each time, its names are not
  useEffect(() => {
    let made: string[] = []
    let gone = false
    // A picture that cannot be read is left out here. The project itself says what is wrong.
    void Promise.all(files.map((f) => api.asset(id, f).catch(() => null))).then((blobs) => {
      if (gone) return
      made = blobs.flatMap((b) => (b ? [URL.createObjectURL(b)] : []))
      setUrls(made)
    })
    return () => {
      gone = true
      for (const url of made) URL.revokeObjectURL(url)
    }
  }, [id, names])
  return (
    <div aria-hidden="true" className="flex h-16 w-56 shrink-0 items-center gap-1.5 overflow-hidden">
      {urls.map((url) => (
        <img key={url} src={url} alt="" className="h-full max-w-24 rounded bg-sunk object-contain" />
      ))}
    </div>
  )
}

/** Asks for a folder by its path, as a page cannot look around on the disk. */
function FolderForm({ label, action, onGive }: { label: string; action: string; onGive(folder: string): void }) {
  const [folder, setFolder] = useState('')
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        onGive(folder)
      }}
    >
      <label className="grow text-xs text-dim">
        {label}
        <input
          className="field mt-1"
          placeholder="/full/path or ~/path"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
        />
      </label>
      <button type="submit" className="btn py-2" disabled={!folder.trim()}>
        {action}
      </button>
    </form>
  )
}

export function Home() {
  const fail = useStore((s) => s.fail)
  const [projects, setProjects] = useState<ProjectEntry[] | null>(null)
  const [opening, setOpening] = useState(false)
  const load = () =>
    api
      .list()
      .then((all) => setProjects(all.sort((a, b) => (b.changed ?? '').localeCompare(a.changed ?? ''))))
      .catch(fail)
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once
  useEffect(() => void load(), [])
  /** Does something to the list and shows it anew. */
  const act = (work: Promise<unknown>) =>
    void work.then(() => {
      useStore.setState({ error: '' })
      return load()
    }, fail)

  async function importOld(file: File) {
    try {
      const { id } = await api.importBackup(file)
      location.hash = `#/p/${id}/assets`
    } catch (e) {
      fail(e)
    }
  }
  const adopt = (folder: string) =>
    api
      .adopt(folder)
      .then(({ product, copied }) => {
        useStore.setState({
          error: '',
          notice: copied
            ? 'That folder is a copy of a project on your list. It is now a project of its own, and the first one is unchanged.'
            : '',
        })
        location.hash = `#/p/${product.id}/assets`
      })
      .catch(fail)

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="grow text-2xl font-bold">Products</h1>
        <button type="button" className="btn" aria-expanded={opening} onClick={() => setOpening(!opening)}>
          Open a folder…
        </button>
        <label className="btn focus-within:border-pick">
          Import old backup
          <input
            type="file"
            accept=".zip"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.[0]) void importOld(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <a className="btn btn-go" href="#/new">
          New product
        </a>
      </div>
      {opening && (
        <div className="card">
          <FolderForm label="Folder of a project, such as one from another computer" action="Open" onGive={adopt} />
        </div>
      )}
      {projects && !projects.length && (
        <p className="text-sm text-dim">None yet. A new product takes a name, its screenshots and a logo.</p>
      )}
      <ul className="space-y-2">
        {projects?.map((p) => (
          <li key={p.id} className="card" data-testid="project">
            <div className="flex items-center gap-4">
              {p.cover && <Cover id={p.id} files={p.cover} />}
              <div className="min-w-0 grow">
                {p.missing || p.problem ? (
                  <b className="text-bad">
                    {p.name}
                    {p.missing && ' · folder not found'}
                  </b>
                ) : (
                  <a className="font-semibold underline" href={`#/p/${p.id}`}>
                    {p.name}
                  </a>
                )}
                {p.tagline && <p className="truncate text-xs">{p.tagline}</p>}
                {p.problem && <p className="text-xs text-bad">{p.problem}</p>}
                <p className="text-xs break-all text-dim">
                  {p.changed && `Changed ${when.format(new Date(p.changed))} · `}
                  {p.folder}
                </p>
              </div>
              {!p.missing && !p.problem && (
                <button
                  type="button"
                  className="btn shrink-0"
                  title="Makes a second project beside this one, with the same files and settings"
                  aria-label={`Copy ${p.name}`}
                  onClick={() => act(api.copy(p.id))}
                >
                  Copy
                </button>
              )}
              <button
                type="button"
                className="btn shrink-0"
                title="The folder and its files are kept"
                onClick={() => act(api.forget(p.id))}
              >
                Remove from list
              </button>
            </div>
            {p.missing && (
              <div className="mt-3 border-t border-edge pt-3">
                <FolderForm
                  label="Where is it now?"
                  action="Find"
                  onGive={(folder) => act(api.relocate(p.id, folder))}
                />
              </div>
            )}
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
          .then(({ product, existing }) => {
            if (existing)
              useStore.setState({
                notice: `That folder already holds “${product.name}”, so it was opened. Nothing you typed was applied.`,
              })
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
              placeholder={`~/Storelit/${name.trim() || 'Product name'}`}
              onChange={(e) => setFolder(e.target.value)}
            />
          </label>
          <p className="text-xs text-dim">Originals, settings and exports are ordinary files in this folder.</p>
        </div>
        <TypePicker types={types} onChange={setTypes} />
      </div>
      <button type="submit" className="btn btn-go px-6 py-2 text-sm" disabled={!name.trim() || !types.length}>
        Create and add assets
      </button>
    </form>
  )
}

/** What was asked when the product was made, and where it is kept. */
export function ProjectPage() {
  const product = useStore((s) => s.product)!
  const folder = useStore((s) => s.folder)
  const { update, fail } = useStore.getState()
  /** A name that is being typed. A product always has one, so an empty field is not taken over. */
  const [name, setName] = useState<string | null>(null)
  useUndoKeys('project')
  return (
    <Shell
      area="overview"
      path={[{ name: AREAS.overview, href: areaPath(product.id, 'overview') }, { name: 'Details' }]}
    >
      <Page narrow>
        <div className="grid gap-10 md:grid-cols-2">
          <div className="space-y-4">
            <label className="block text-sm font-semibold">
              Product name
              <input
                className="field mt-1"
                value={name ?? product.name}
                onChange={(e) => {
                  const typed = e.target.value
                  setName(typed)
                  if (typed.trim()) update((p) => ({ ...p, name: typed.trim() }), 'name')
                }}
                onBlur={() => setName(null)}
              />
            </label>
            <label className="block text-sm font-semibold">
              One-line description
              <input
                className="field mt-1"
                value={product.tagline}
                onChange={(e) => update((p) => ({ ...p, tagline: e.target.value }), 'tagline')}
              />
            </label>
            <p className="text-xs text-dim">
              Both appear on pictures. A new name changes them all, and leaves the folder.
            </p>
            <div className="space-y-1 text-sm">
              <b>Project folder</b>
              <p className="text-xs break-all text-dim">{folder}</p>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  api
                    .copy(product.id)
                    .then((made) => useStore.setState({ notice: `Copied to ${made.folder}. It is on the first page.` }))
                    .catch(fail)
                }
              >
                Make a copy
              </button>
            </div>
          </div>
          <TypePicker types={product.types} onChange={(types) => update((p) => ({ ...p, types }))} />
        </div>
      </Page>
    </Shell>
  )
}
