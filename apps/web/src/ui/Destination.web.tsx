/** Where exported files go: into a ZIP that is downloaded. */
import { useState } from 'react'
import type { ExportedFile } from '../api'
import { download, zipName } from '../download'
import { useStore } from '../store'

export function Destination({ folders }: { folders: string[] }) {
  const { name } = useStore((s) => s.product)!
  return <span className="block truncate">Downloads {zipName(name, folders)}</span>
}
/** The files are still here after an export, so the ZIP can be had again, or for the first time if the browser refused it. */
export function Whereabouts({ path, list }: { path: string; list: ExportedFile[] }) {
  const product = useStore((s) => s.product)!
  const [busy, setBusy] = useState(false)
  return (
    <>
      <span className="truncate">{zipName(product.name, [path])}</span>
      <button
        type="button"
        className="btn shrink-0"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void download(product, [{ folder: path, files: list.map((f) => f.name) }])
            .catch(useStore.getState().fail)
            .then(() => setBusy(false))
        }}
      >
        Download ZIP
      </button>
    </>
  )
}
export const OneWhereabouts = (_: { path: string; name: string }) => null
