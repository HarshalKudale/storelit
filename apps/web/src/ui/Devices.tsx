/** Choosing a device: one list for pictures, mockups and films, and what a folding phone has besides. */
import { capturesOf, isForEither, listedOnce } from '@storelit/core'
import type { Film } from '@storelit/films'
import {
  anglesOf,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  foldingOf,
  foldOf,
  SCREEN_NAMES,
  shapeOf,
} from '@storelit/schema'
import type { Template } from '@storelit/templates'
import type { ReactNode } from 'react'
import { useStore } from '../store'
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
      {listedOnce(ids).map((id) => (
        <option key={id} value={id}>
          {DEVICES[id].name}
        </option>
      ))}
    </select>
  )
}

/** What to bring for a device, in pixels. */
const sizeOf = (id: DeviceId) => {
  const it = DEVICES[id]
  return 'screen' in it ? `${it.screen[0]} × ${it.screen[1]}` : 'any size'
}
/**
 * Every mockup or film is on the list. With a device chosen here, only those for that one are, and they show it. `onPick`
 * hears of a device that what is on show can have.
 */
export function DevicePicker({ shown, onPick }: { shown: Film | Template; onPick(id: DeviceId): void }) {
  const product = useStore((s) => s.product)!
  const device = useStore((s) => s.device)
  const screens = device ? [device, ...(foldingOf(device) ? [foldingOf(device)!.open] : [])] : []
  return (
    <div className="space-y-1.5 border-b border-edge p-2.5 text-[11px] text-dim">
      <span aria-hidden="true" className="block leading-4">
        Made for
      </span>
      <DeviceSelect
        label="Made for"
        ids={DEVICE_IDS}
        value={device ?? ''}
        onChange={(id) => {
          useStore.setState({ device: (id || undefined) as DeviceId | undefined })
          if (id && isForEither(shown, id as DeviceId)) onPick(id as DeviceId)
        }}
      >
        <option value="">All devices</option>
      </DeviceSelect>
      {screens.map((id) => {
        const n = capturesOf(product, id).length
        const which = screens.length > 1 ? (foldingOf(id)!.isOpen ? 'Inner screen: ' : 'Outer screen: ') : ''
        return (
          <p key={id} className={n ? '' : 'text-warn'}>
            {which}
            {n ? `${n} ${n === 1 ? 'capture' : 'captures'}` : `no captures yet. Add some of ${sizeOf(id)}.`}
          </p>
        )
      })}
    </div>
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
