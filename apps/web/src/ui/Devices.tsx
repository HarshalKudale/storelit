/** Choosing a device: one list for pictures, mockups and films, and what a folding phone has besides. */
import { groupsOf } from '@storelit/core'
import { anglesOf, DEVICES, type DeviceId, foldingOf, foldOf, SCREEN_NAMES, shapeOf } from '@storelit/schema'
import type { ReactNode } from 'react'
import { Slider } from './parts'

/** What a folding phone is called while both its screens are one choice. */
const nameOf = (id: DeviceId) => DEVICES[foldingOf(id)?.shut ?? id].name
/** Another foldable comes with the same screen on. Without one before, a phone stays about as slim as it was. */
const sameScreen = (to: DeviceId, now: DeviceId | undefined, wide: boolean): DeviceId => {
  const folding = foldingOf(to)
  if (!folding) return to
  const before = now && foldingOf(now)
  return (before ? before.isOpen : wide) ? folding.open : folding.shut
}

export function DeviceSelect({
  label,
  ids,
  value,
  className = '',
  wide = false,
  children,
  onChange,
}: {
  label: string
  ids: readonly DeviceId[]
  value: DeviceId | string
  className?: string
  /** A foldable chosen here comes opened. */
  wide?: boolean
  /** Choices that are no device, first in the list. */
  children?: ReactNode
  onChange(id: DeviceId | string): void
}) {
  const known = value in DEVICES ? (value as DeviceId) : undefined
  const groups = groupsOf(ids)
  const options = (of: DeviceId[]) =>
    of.map((id) => (
      <option key={id} value={id}>
        {nameOf(id)}
      </option>
    ))
  return (
    <select
      aria-label={label}
      className={`field py-0.5 text-xs ${className}`}
      value={(known && foldingOf(known)?.shut) ?? value}
      onChange={(e) => {
        const to = e.target.value
        onChange(to in DEVICES ? sameScreen(to as DeviceId, known, wide) : to)
      }}
    >
      {children}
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

/** Which screen of a folding phone is on, and how far it is open. Nothing for any other device. */
export function Folding({
  device,
  fold,
  of,
  onDevice,
  onFold,
}: {
  device: DeviceId
  /** As far as was asked for. Undefined shows it shut, or flat. */
  fold: number | undefined
  /** Which device this is about, for screen readers. */
  of: string
  onDevice(id: DeviceId): void
  /** Missing where nothing is seen of the angle. */
  onFold?(degrees: number): void
}) {
  const folding = foldingOf(device)
  const angles = anglesOf(device)
  if (!folding || !angles) return null
  const now = foldOf(device, fold)!
  return (
    <fieldset aria-label={`Folding of ${of}`} className="space-y-1.5 normal-case">
      <div className="flex gap-1">
        {[folding.shut, folding.open].map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === device}
            title={`${SCREEN_NAMES[shapeOf(id)]}. It has a screenshot of its own.`}
            className="btn grow px-2 py-0.5 text-[11px] aria-pressed:border-dim aria-pressed:bg-[#5a5a5a]"
            onClick={() => id !== device && onDevice(id)}
          >
            {id === folding.shut ? 'Outer screen' : 'Inner screen'}
          </button>
        ))}
      </div>
      {onFold && (
        <Slider
          name="Opened"
          min={angles[0]}
          max={angles[1]}
          value={now}
          shown={`${Math.round(now)}°`}
          onChange={onFold}
        />
      )}
    </fieldset>
  )
}
