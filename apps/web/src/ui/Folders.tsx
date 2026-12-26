/** Projects are folders on this computer. A page cannot look around on the disk, so each is asked for by its path. */
import { type ReactNode, useState } from 'react'
import { api } from '../api'
import { useStore } from '../store'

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

/** On the first page: the ways to bring in a project that is not on the list, and what is said above the list. */
export function useFolders(): { buttons: ReactNode; above: ReactNode } {
  const fail = useStore((s) => s.fail)
  const [opening, setOpening] = useState(false)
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
  return {
    buttons: (
      <>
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
      </>
    ),
    above: opening && (
      <div className="card">
        <FolderForm label="Folder of a project, such as one from another computer" action="Open" onGive={adopt} />
      </div>
    ),
  }
}

/** For a project whose folder is not where it was. */
export const Moved = ({ id, act }: { id: string; act(work: Promise<unknown>): void }) => (
  <div className="mt-3 border-t border-edge pt-3">
    <FolderForm label="Where is it now?" action="Find" onGive={(folder) => act(api.relocate(id, folder))} />
  </div>
)

/** Where a new product is to be kept. */
export const FolderField = ({ name, value, onChange }: { name: string; value: string; onChange(v: string): void }) => (
  <>
    <label className="block text-sm font-semibold">
      Project folder
      <input
        className="field mt-1"
        value={value}
        placeholder={`~/Storelit/${name.trim() || 'Product name'}`}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
    <p className="text-xs text-dim">Originals, settings and exports are ordinary files in this folder.</p>
  </>
)

/** On a project's own page. */
export const KeptIn = ({ folder }: { folder: string }) => (
  <>
    <b>Project folder</b>
    <p className="text-xs break-all text-dim">{folder}</p>
  </>
)
