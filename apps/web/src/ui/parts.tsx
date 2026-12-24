/** Parts that the kit editor and the cinematics share. */
import { type ReactNode, useEffect, useRef } from 'react'
import { useStore } from '../store'
import type { Exported } from './exportKit'

export const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="bar">{title}</h2>
    <div className="space-y-2 p-2.5">{children}</div>
  </section>
)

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
    <label className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-[11px] text-dim">
      {name}
      <input
        type="range"
        className="w-full accent-pick"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className={`rounded bg-sunk px-1 py-0.5 text-right tabular-nums ${shown === undefined ? 'w-10' : 'w-14'}`}>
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

/** What came of an export. It lies over everything, takes the keyboard, and goes with Escape too. */
export function ResultDialog({ onClose, children }: { onClose(): void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label="Export result"
      className="card m-auto max-h-[80vh] w-[34rem] max-w-[94vw] space-y-3 overflow-auto text-text backdrop:bg-black/60"
      onClose={onClose}
    >
      {children}
      <button type="button" className="btn btn-go" onClick={onClose}>
        Close
      </button>
    </dialog>
  )
}

export function ExportResult({ result, onClose }: { result: Exported; onClose(): void }) {
  return (
    <ResultDialog onClose={onClose}>
      <h2 className="font-bold">
        {result.files.length} {result.files.length === 1 ? 'file' : 'files'} written
      </h2>
      <p className="text-xs break-all text-dim">{result.folder}</p>
      <Issues issues={result.issues} />
    </ResultDialog>
  )
}
