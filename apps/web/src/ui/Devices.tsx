/** Choosing a device: one list for pictures, mockups and films, and what a folding phone has besides. */
import { groupsOf } from '@storelit/core'
import { anglesOf, DEVICES, type DeviceId, foldingOf, foldOf, SCREEN_NAMES, shapeOf } from '@storelit/schema'
import type { ReactNode } from 'react'
import { Slider } from './parts'

export function DeviceSelect({
  label,
  ids,
  value,
  className = '',
  children,
  onChange,
}: {
  label: string
  ids: readonly DeviceId[]
  value: DeviceId | string
  className?: string
  /** Choices that are no device, first in the list. */
  children?: ReactNode
  onChange(id: DeviceId | string): void
}) {
  const known = value in DEVICES ? (value as DeviceId) : undefined
  const groups = groupsOf(ids)
  const options = (of: DeviceId[]) =>
    of.map((id) => (
      <option key={id} value={id}>
        {DEVICES[id].name}
      </option>
    ))
  return (
    <select
      aria-label={label}
      className={`field py-0.5 text-xs ${className}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
      {/* From before devices kept to their category: still shown, and gone once another is chosen. */}
      {known && !ids.includes(known) && <option value={known}>{DEVICES[known].name}</option>}
      {groups.length > 1
        ? groups.map((g) => (
            <optgroup key={g.name} label={g.name}>
              {options(g.ids)}
            </optgroup>
          ))
        : options(groups[0]?.ids ?? [])}
    </select>
  )
}

/** Which screen of the folding phones is on. Each has a layout and screenshots of its own. */
export function ScreenChoice({ device, onOther }: { device: DeviceId; onOther(): void }) {
  const folding = foldingOf(device)
  if (!folding) return null
  return (
    <fieldset aria-label="Screen that is on" className="flex gap-1">
      {[folding.shut, folding.open].map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={folding.isOpen === (id === folding.open)}
          title={`${SCREEN_NAMES[shapeOf(id)]}. It has a layout and screenshots of its own.`}
          className="btn grow px-2 py-0.5 text-[11px] aria-pressed:border-dim aria-pressed:bg-[#5a5a5a]"
          onClick={() => folding.isOpen !== (id === folding.open) && onOther()}
        >
          {id === folding.shut ? 'Outer screen' : 'Inner screen'}
        </button>
      ))}
    </fieldset>
  )
}

/** How far a folding phone is open. Nothing for any other device. */
export function Folding({
  device,
  fold,
  of,
  inline = false,
  onFold,
}: {
  device: DeviceId
  /** As far as was asked for. Undefined shows it shut, or flat. */
  fold: number | undefined
  /** Which device this is about, for screen readers. */
  of: string
  /** In one row, for a bar. */
  inline?: boolean
  onFold(degrees: number): void
}) {
  const angles = anglesOf(device)
  if (!angles) return null
  const now = Math.round(foldOf(device, fold)!)
  const [min, max] = angles
  return (
    <fieldset
      aria-label={`Folding of ${of}`}
      className={inline ? 'flex shrink-0 items-center gap-1.5' : 'space-y-1.5 normal-case'}
    >
      {inline ? (
        <label className="flex items-center gap-1.5" title="How far it is open">
          <input
            type="range"
            aria-label="Opened"
            className="w-20 accent-[#b4b4b4]"
            min={min}
            max={max}
            value={now}
            aria-valuetext={`${now}°`}
            onChange={(e) => onFold(Number(e.target.value))}
          />
          <span className="w-8 tabular-nums">{now}°</span>
        </label>
      ) : (
        <Slider name="Opened" min={min} max={max} value={now} shown={`${now}°`} onChange={onFold} />
      )}
    </fieldset>
  )
}
