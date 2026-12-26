/** Projects have no folders here. They are in the browser, and whoever makes one is told what that means. */
import type { ReactNode } from 'react'
import { DESKTOP_APP } from '../edition'

const InThisBrowser = () => (
  <p role="note" className="text-xs text-dim">
    Projects are kept in this browser, on this computer. Nothing is uploaded. Clearing the data of this site deletes
    them, and so does closing a private window. The{' '}
    <a className="underline" href={DESKTOP_APP} target="_blank" rel="noreferrer">
      desktop app
    </a>{' '}
    keeps them as ordinary files, and also makes mockups and films.
  </p>
)

export const useFolders = (): { buttons: ReactNode; above: ReactNode } => ({
  buttons: null,
  above: <InThisBrowser />,
})
export const Moved = (_: { id: string; act(work: Promise<unknown>): void }) => null
export const FolderField = (_: { name: string; value: string; onChange(v: string): void }) => <InThisBrowser />
export const KeptIn = (_: { folder: string }) => (
  <>
    <b>Where it is kept</b>
    <InThisBrowser />
  </>
)
