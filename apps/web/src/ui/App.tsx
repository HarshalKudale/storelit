import { MOCKUPS } from '@storelit/kits'
import { APP_NAME } from '@storelit/schema'
import { useEffect, useState } from 'react'
import { isWeb } from '../edition'
import { useStore } from '../store'
import { Assets } from './Assets'
import { Editor } from './Editor'
import { ErrorBar } from './ErrorBar'
import { Exports } from './Exports'
import { Home, NewProduct, ProjectPage } from './Home'
import { Kits } from './Kits'
import { Overview } from './Overview'
import { Stage } from './Stage'

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

function Project({ area = 'overview', rest }: { area?: string | undefined; rest: string[] }) {
  if (area === 'mockups' || area === 'cinematics') return <Stage address={[area, ...rest.filter(Boolean)].join('/')} />
  // The simple mockups are drawn as kits are, so the editor would open them.
  if (isWeb && area === 'kit' && rest[0] === MOCKUPS.id) return <Stage address={MOCKUPS.id} />
  if (area === 'kit' && rest[0]) return <Editor kitId={rest[0]} />
  if (area === 'kits') return <Kits />
  if (area === 'assets') return <Assets />
  if (area === 'exports') return <Exports />
  if (area === 'project') return <ProjectPage />
  return <Overview />
}

export function App() {
  const [first, id, area, ...rest] = useRoute()
  const { product, unsaved, open, drop, mine, loadTemplates } = useStore()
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
  /** The project that was read since the address leads to it. What is left from the last visit may be out of date. */
  const [read, setRead] = useState<string>()
  useEffect(() => {
    if (!projectId || stuck) return
    let left = false
    void open(projectId).then(() => left || setRead(projectId))
    return () => {
      left = true
      setRead(undefined)
    }
  }, [projectId, stuck, open])

  // Without the user's own presets something would be shown, and exported, with another one.
  if (product && product.id === projectId && read === projectId && mine)
    return <Project area={area || undefined} rest={rest} />

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center border-b border-edge px-6 max-md:px-3.5">
        <a href="#/" className="font-bold">
          {APP_NAME}
        </a>
      </header>
      <ErrorBar />
      <main className="mx-auto w-full max-w-6xl grow px-6 py-8 max-md:px-3.5 max-md:py-5">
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
        ) : (
          <p className="text-dim">Opening…</p>
        )}
      </main>
    </div>
  )
}
