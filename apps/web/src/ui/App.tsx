import { APP_NAME } from '@storelit/schema'
import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Assets } from './Assets'
import { Cinematics } from './Cinematics'
import { Editor, Mockups } from './Editor'
import { Home, NewProduct, ProjectPage } from './Home'
import { Kits } from './Kits'
import { UndoButtons } from './parts'

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

export function ErrorBar() {
  const { error, notice, unsaved, retry } = useStore()
  const name = useStore((s) => s.product?.name)
  return (
    <>
      {unsaved && (
        <p role="alert" className="flex gap-3 border-b border-bad bg-panel px-4 py-2 text-sm text-bad">
          <span className="grow">
            The last changes to “{name}” are not on disk yet. {unsaved} They are kept here and tried again every few
            seconds.
          </span>
          <button type="button" className="btn" onClick={retry}>
            Try now
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="flex gap-3 border-b border-bad bg-panel px-4 py-2 text-sm text-bad">
          <span className="grow">{error}</span>
          <button type="button" className="btn" onClick={() => useStore.setState({ error: '' })}>
            Dismiss
          </button>
        </p>
      )}
      {notice && (
        <p className="flex gap-3 border-b border-warn bg-panel px-4 py-2 text-sm text-warn">
          <span className="grow">{notice}</span>
          <button type="button" className="btn" onClick={() => useStore.setState({ notice: '' })}>
            Dismiss
          </button>
        </p>
      )}
    </>
  )
}

export function App() {
  const [first, id, screen = 'assets', kit] = useRoute()
  const { product, pending, unsaved, open, drop, mine, loadTemplates } = useStore()
  useEffect(() => void loadTemplates(), [loadTemplates])
  // A file dropped beside its box would open in place of the app.
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'none'
    }
    addEventListener('dragover', stop)
    addEventListener('drop', stop)
    return () => {
      removeEventListener('dragover', stop)
      removeEventListener('drop', stop)
    }
  }, [])
  const projectId = first === 'p' ? id : undefined
  /** Another project is wanted while this one has work that could not be saved. */
  const stuck = !!unsaved && !!product && product.id !== projectId
  useEffect(() => {
    if (projectId && !stuck) void open(projectId)
  }, [projectId, stuck, open])

  const ready = product && product.id === projectId ? product : null
  if (ready && mine && screen === 'kit' && kit) return <Editor kitId={kit} />
  if (ready && mine && screen === 'mockups') return <Mockups />
  if (ready && mine && screen === 'cinematics') return <Cinematics />

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-14 items-center gap-4 border-b border-edge bg-panel px-6">
        <a href="#/" className="font-bold">
          {APP_NAME}
        </a>
        {ready && (
          <>
            <span className="text-sm text-dim">{ready.name}</span>
            <span role="status" className="text-xs text-dim">
              {pending ? 'Saving…' : unsaved ? 'Not saved' : 'Saved'}
            </span>
            <div className="ml-auto flex gap-1.5">
              <UndoButtons />
            </div>
            <nav className="flex gap-1">
              {[
                ['assets', 'Assets'],
                ['kits', 'Kits'],
                ['mockups', 'Mockups'],
                ['cinematics', 'Cinematics'],
                ['project', 'Project'],
              ].map(([key, label]) => (
                <a
                  key={key}
                  href={`#/p/${ready.id}/${key}`}
                  aria-current={screen === key ? 'page' : undefined}
                  className="rounded-full px-4 py-1.5 text-sm font-semibold text-dim aria-[current=page]:bg-text aria-[current=page]:text-app"
                >
                  {label}
                </a>
              ))}
            </nav>
          </>
        )}
      </header>
      <ErrorBar />
      <main className="mx-auto w-full max-w-6xl grow px-6 py-8">
        {first === 'new' ? (
          <NewProduct />
        ) : !projectId ? (
          <Home />
        ) : stuck ? (
          <div className="space-y-3">
            <p>“{product.name}” has changes that could not be saved. This project opens once they are.</p>
            <button type="button" className="btn" onClick={drop}>
              Give up those changes
            </button>
          </div>
        ) : !ready || (['kits', 'kit', 'mockups', 'cinematics'].includes(screen) && !mine) ? (
          // Without the user's own templates a kit would be shown, and exported, with another one.
          <p className="text-dim">Opening…</p>
        ) : screen === 'kits' ? (
          <Kits />
        ) : screen === 'project' ? (
          <ProjectPage />
        ) : (
          <Assets />
        )}
      </main>
    </div>
  )
}
