import { APP_NAME } from '@assetkit/schema'
import { useEffect, useState } from 'react'
import { Assets } from './Assets'
import { Home } from './Home'
import { Kit } from './Kit'
import { Shots } from './Shots'
import { useStore } from './state'

const STEPS = [
  ['assets', '1. Assets'],
  ['shots', '2. Shots'],
  ['kit', '3. Kit and export'],
] as const

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

export function App() {
  const [id, step = 'assets'] = useHash()
  const { data, missing, error, pending, open } = useStore()
  useEffect(() => {
    if (id) void open(id)
  }, [id, open])

  return (
    <div className="mx-auto max-w-5xl px-5 py-6">
      <header className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line pb-4">
        <a href="#/" className="text-lg font-bold tracking-tight">
          {APP_NAME}
        </a>
        {id && data && (
          <>
            <span className="text-sm text-soft">{data.project.name}</span>
            <span role="status" className="text-xs text-soft">
              {pending ? 'Saving…' : 'Saved'}
            </span>
            <nav className="ml-auto flex gap-1">
              {STEPS.map(([key, label]) => (
                <a
                  key={key}
                  href={`#/${id}/${key}`}
                  aria-current={step === key ? 'page' : undefined}
                  className="rounded-md px-3 py-1.5 text-sm font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white"
                >
                  {label}
                </a>
              ))}
            </nav>
          </>
        )}
      </header>
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-bad px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      <main>
        {!id ? (
          <Home />
        ) : missing ? (
          <p>
            This project is not here.{' '}
            <a className="underline" href="#/">
              Back to projects
            </a>
          </p>
        ) : !data || data.project.id !== id ? (
          <p className="text-soft">Opening…</p>
        ) : step === 'shots' ? (
          <Shots />
        ) : step === 'kit' ? (
          <Kit />
        ) : (
          <Assets />
        )}
      </main>
    </div>
  )
}
