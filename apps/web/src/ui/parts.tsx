/** Parts that the kit editor and the cinematics share. */
import { type ReactNode, useEffect, useState } from 'react'
import { useStore } from '../store'
import type { Exported } from './exportKit'

export const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const capital = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`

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

/** A folder of the project's. Where there is no room for all of it, its end is what one wants to know. */
export const Path = ({ folder, below }: { folder: string; below: string }) => (
  <span className="flex max-w-full min-w-0 overflow-hidden" title={`${folder}${below}`}>
    <span className="truncate">{folder}</span>
    <span className="shrink-0">{below}</span>
  </span>
)

/** A number that is typed, or changed in steps. It counts once it is finished: with Enter, a step, or on leaving it. */
export function NumberField({
  name,
  unit,
  value,
  step = 1,
  min,
  max,
  disabled,
  onChange,
}: {
  name: string
  unit: string
  value: number
  step?: number
  min?: number
  max?: number
  disabled?: boolean
  onChange(v: number): void
}) {
  /** What is being typed. */
  const [draft, setDraft] = useState<string>()
  const shown = Math.round(value * 10) / 10
  const finish = () => {
    setDraft(undefined)
    const typed = Number(draft)
    if (draft?.trim() && Number.isFinite(typed) && typed !== shown) onChange(typed)
  }
  return (
    <label className="grid gap-1 text-[11px] text-dim">
      {name}
      <span className="flex items-center rounded-md border border-line bg-app pr-2 focus-within:border-pick">
        <input
          type="number"
          className="w-full min-w-0 bg-transparent px-2 py-1 text-xs text-text tabular-nums outline-none disabled:opacity-40"
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          value={draft ?? shown}
          onChange={(e) => {
            // A step says at once what is meant. Only letters come one by one.
            const { inputType = '' } = e.nativeEvent as InputEvent
            if (/^(insert(Text|Composition|From)|delete|history)/.test(inputType)) setDraft(e.target.value)
            else if (e.target.value) onChange(Number(e.target.value))
          }}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finish()
            if (draft === undefined) return
            // While something is being typed, these are about that and not about the project.
            if (e.key === 'Escape') setDraft(undefined)
            if (e.key === 'Escape' || (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey))) e.stopPropagation()
          }}
        />
        <span aria-hidden="true">{unit}</span>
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

/** What has to be done comes before what is good to know. */
const LEVELS = ['error', 'warning']
const rankOf = (level: string) => (LEVELS.includes(level) ? LEVELS.indexOf(level) : LEVELS.length)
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
      {[...said]
        .sort(([, a], [, b]) => rankOf(a.level) - rankOf(b.level))
        .map(([key, { level, message, where }]) => (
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
