/** Where exported files go: into the project's folder. */
import { useState } from 'react'
import type { ExportedFile } from '../api'
import { useStore } from '../store'
import { Path } from './parts'

function CopyPath({ path }: { path: string }) {
  const [said, setSaid] = useState(false)
  return (
    <button
      type="button"
      className="btn shrink-0"
      onClick={() =>
        navigator.clipboard.writeText(path).then(
          () => setSaid(true),
          (e) => useStore.getState().fail(e),
        )
      }
      onBlur={() => setSaid(false)}
    >
      {said ? 'Copied' : 'Copy path'}
    </button>
  )
}

/** Before an export: where what is chosen will be. */
export function Destination({ folders }: { folders: string[] }) {
  const folder = useStore((s) => s.folder)
  return <Path folder={folder} below={`/exports${folders.length === 1 ? `/${folders[0]}` : ''}`} />
}
/** After it: where the files of a kit or a device are, and how to get at them. */
export function Whereabouts({ path }: { path: string; list: ExportedFile[] }) {
  const root = useStore((s) => s.folder)
  return (
    <>
      <Path folder={root} below={`/exports/${path}`} />
      <CopyPath path={`${root}/exports/${path}`} />
    </>
  )
}
/** The same for one of them. */
export function OneWhereabouts({ path, name }: { path: string; name: string }) {
  const root = useStore((s) => s.folder)
  return <CopyPath path={`${root}/exports/${path}/${name}`} />
}
