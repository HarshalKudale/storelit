/** Parts that the kit editor and the cinematics share. */
import { CATEGORIES, CATEGORY_IDS, type Category } from '@storelit/schema'
import { Fragment, type ReactNode, useEffect } from 'react'
import { useStore } from '../store'
import type { Exported } from './exportKit'

export type Place = 'kit' | 'mockups' | 'cinematics'

export const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="bar">{title}</h2>
    <div className="space-y-2 p-2.5">{children}</div>
  </section>
)

/** Cards under the category of the devices they were made for. A list with a single category needs no heading. */
export function ByCategory<T>({
  list,
  of,
  children,
}: {
  list: readonly T[]
  of(item: T): Category | 'several'
  children(item: T): ReactNode
}) {
  const groups = [...CATEGORY_IDS, 'several' as const].flatMap((id) => {
    const own = list.filter((item) => of(item) === id)
    return own.length ? [{ name: id === 'several' ? 'Several devices' : CATEGORIES[id], own }] : []
  })
  return groups.map(({ name, own }) => (
    <Fragment key={name}>
      {groups.length > 1 && <h3 className="pt-1 text-[11px] text-dim">{name}</h3>}
      {own.map(children)}
    </Fragment>
  ))
}

export function Slider({
  name,
  value,
  min,
  max,
  step = 1,
  shown,
  disabled,
  onChange,
}: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  /** The value in words, where the number alone says too little. */
  shown?: string
  disabled?: boolean
  onChange(v: number): void
}) {
  return (
    <label className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-[11px] text-[#c4c4c4]">
      {name}
      <input
        type="range"
        className="w-full accent-[#b4b4b4]"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className={`rounded bg-edge px-1 py-0.5 text-right tabular-nums ${shown === undefined ? 'w-10' : 'w-14'}`}>
        {shown ?? Math.round(value * 100) / 100}
      </span>
    </label>
  )
}

/** Undo by keyboard. It starts afresh on each screen, so it never changes what is out of sight. */
export function useUndoKeys(screen = '') {
  const { undo, redo } = useStore.getState()
  // biome-ignore lint/correctness/useExhaustiveDependencies: another screen is what it starts afresh for
  useEffect(() => useStore.setState({ past: [], future: [] }), [screen])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== 'z' ||
        (e.target as HTMLElement).closest('textarea, input[type=text]')
      )
        return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [undo, redo])
}

export function UndoButtons() {
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { undo, redo } = useStore.getState()
  return (
    <>
      <button type="button" className="btn" disabled={!canUndo} onClick={undo}>
        Undo
      </button>
      <button type="button" className="btn" disabled={!canRedo} onClick={redo}>
        Redo
      </button>
    </>
  )
}

export function TopBar({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const product = useStore((s) => s.product)!
  const status = useStore((s) => (s.pending ? 'Saving…' : s.unsaved ? 'Not saved' : 'Saved'))
  return (
    <header className="flex h-10 shrink-0 items-center gap-3 border-b border-edge bg-panel px-3 text-xs">
      <a href={`#/p/${product.id}/kits`}>← Kits</a>
      <b>
        {product.name} · {title}
      </b>
      <span role="status" className="text-dim">
        {status}
      </span>
      <span className="text-dim" data-testid="redraw">
        {note}
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        <UndoButtons />
        <span className="w-1.5" />
        {children}
      </div>
    </header>
  )
}

const ICONS = {
  templates: 'M3 3h7v18H3zM14 3h7v18h-7z',
  mockups: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  cinematics: 'M3 5h12v14H3zM15 10l6-3v10l-6-3',
}
const PLACES = { templates: 'kit', mockups: 'mockups', cinematics: 'cinematics' } as const

/** What can be made. The captures it is made from are in the tray at the bottom, whichever place is open. */
export function Rail({
  place,
  busy,
  go,
}: {
  place: Place
  /** While exporting, no other place can be opened: the result is shown where it was started. */
  busy: boolean
  go(place: Place): void
}) {
  return (
    <nav
      aria-label="Sections"
      className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-edge bg-panel pt-2"
    >
      {(['templates', 'mockups', 'cinematics'] as const).map((key) => (
        <button
          key={key}
          type="button"
          disabled={busy}
          aria-pressed={place === PLACES[key]}
          onClick={() => go(PLACES[key])}
          className="flex h-12 w-15 cursor-pointer flex-col items-center justify-center gap-1 rounded text-[10px] text-dim capitalize aria-pressed:bg-[#4a4a4a] aria-pressed:text-white"
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d={ICONS[key]} />
          </svg>
          {key}
        </button>
      ))}
    </nav>
  )
}

/** Every remark once, with the pictures it is about. */
export function Issues({ issues }: { issues: Exported['issues'] }) {
  const said = new Map<string, { level: string; message: string; where: string[] }>()
  for (const { level, message, where } of issues) {
    const key = `${level}${message}`
    const one = said.get(key) ?? { level, message, where: [] }
    if (!one.where.includes(where)) one.where.push(where)
    said.set(key, one)
  }
  return (
    <ul className="space-y-1 text-xs">
      {[...said].map(([key, { level, message, where }]) => (
        <li key={key} className={level === 'error' ? 'text-bad' : level === 'warning' ? 'text-warn' : 'text-dim'}>
          <b className="capitalize">{level}</b> ·{' '}
          <span title={where.join('\n')}>
            {where.length > 3 ? `${where.slice(0, 2).join(', ')} and ${where.length - 2} more` : where.join(', ')}
          </span>
          : {message}
        </li>
      ))}
    </ul>
  )
}

export function ExportResult({ result, onClose }: { result: Exported; onClose(): void }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/60">
      <div role="dialog" aria-label="Export result" className="card max-h-[80vh] w-[30rem] space-y-3 overflow-auto">
        <h2 className="font-bold">
          {result.files.length} {result.files.length === 1 ? 'file' : 'files'} written
        </h2>
        <p className="text-xs break-all text-dim">{result.folder}</p>
        <Issues issues={result.issues} />
        <button type="button" className="btn btn-go" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
