/** Choosing a device for a store's pictures, and opening one that folds. */
import { type Hinge, listedOnce } from '@storelit/core'
import { anglesOf, DEVICES, type DeviceId, foldOf, isHidden } from '@storelit/schema'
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
  return (
    <select
      aria-label={label}
      className={`field py-0.5 text-xs ${className}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
      {/* From before mockups kept to devices of one size: still shown, and gone once another is chosen. */}
      {known && !ids.includes(known) && <option value={known}>{DEVICES[known].name}</option>}
      {listedOnce(ids.filter((id) => !isHidden(id) || id === value)).map((id) => (
        <option key={id} value={id}>
          {DEVICES[id].name}
        </option>
      ))}
    </select>
  )
}

/** How far a folding phone is open. Nothing for any other device. */
export function Folding({
  device,
  fold,
  of,
  inline = false,
  hinge,
  onFold,
}: {
  device: DeviceId
  /** As far as was asked for. Undefined shows it shut, or flat. */
  fold: number | undefined
  /** Which device this is about, for screen readers. */
  of: string
  /** In one row, for a bar. */
  inline?: boolean
  /** In a mockup, where it goes from shut to flat, or as far as it has something to show. */
  hinge?: Hinge | undefined
  onFold(degrees: number): void
}) {
  const angles = anglesOf(device)
  if (!angles) return null
  const now = hinge?.now ?? Math.round(foldOf(device, fold)!)
  const [min, max] = hinge ? [hinge.least, hinge.most] : angles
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
            className="w-20 accent-pick"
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
