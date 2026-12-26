/** The captures that can be on the screen that is being changed. */
import { type Asset, DEVICES, type DeviceId, foldingOf, shutOf } from '@storelit/schema'
import { useEffect, useRef } from 'react'
import { ACCEPT } from '../files'
import { label } from './Assets'
import { capturesFor, nameOfDevice, sizeOf } from './Browse'
import { dragAsset } from './Drop'
import { useHere } from './here'
import { Icon } from './Icon'
import { Thumb } from './Thumb'
import { CAPTURES } from './Tray'
import { useImport } from './useImport'

export function Picker({
  assets,
  all,
  used,
  device,
  disabled = false,
  automatic,
  both = false,
  onPick,
}: {
  assets: Asset[]
  /** Every capture there is. Those that this screen cannot show are only counted. */
  all: Asset[]
  used: string | undefined
  /** What is shown on. New files are for it, as far as its screen takes them. */
  device: DeviceId
  disabled?: boolean
  /** Where a screen can fill itself: whether it does, and what lets it. */
  automatic?: { on: boolean; pick(): void }
  /** The captures of a folding phone's other screen are to be seen as well, so nobody has to be told of them. */
  both?: boolean
  onPick(id: string): void
}) {
  const { busy, add } = useImport()
  const strip = useRef<HTMLFieldSetElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another one in use is what it scrolls for
  useEffect(() => {
    // Only the strip itself, not the panel it is in.
    const one = strip.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!strip.current || !one) return
    const { top, bottom } = strip.current.getBoundingClientRect()
    const at = one.getBoundingClientRect()
    strip.current.scrollTop += Math.min(0, at.top - top) + Math.max(0, at.bottom - bottom)
  }, [used])
  const name = nameOfDevice(device)
  const { product } = useHere()
  const left = all.filter((a) => !assets.includes(a))
  const its = foldingOf(device) ? capturesFor(product, shutOf(device)) : []
  const onOther = left.filter((a) => its.includes(a)).length
  const others = left.length - onOther
  return (
    <div className="space-y-1.5">
      <fieldset
        ref={strip}
        id={CAPTURES}
        aria-label={`Captures for ${name}`}
        className="flex max-h-60 min-w-0 flex-wrap gap-1.5 overflow-auto p-0.5"
      >
        {automatic && (
          <button
            type="button"
            aria-label="Automatic"
            aria-pressed={automatic.on}
            title="Automatic: takes the first capture that no other screen has"
            disabled={disabled}
            onClick={automatic.pick}
            className="h-17 cursor-pointer self-center rounded-lg border-2 border-transparent bg-sunk px-1.5 text-[11px] text-dim hover:text-text aria-pressed:border-pick aria-pressed:text-text"
          >
            Auto
          </button>
        )}
        {assets.map((a) => (
          <button
            key={a.id}
            type="button"
            title={[
              a.name,
              label(a),
              ...(a.device && a.device !== device ? [`from ${DEVICES[a.device].name}`] : []),
            ].join(' · ')}
            aria-label={`Use ${a.name}`}
            aria-pressed={used === a.id}
            disabled={disabled}
            draggable={!disabled}
            onDragStart={(e) => dragAsset(e, a.id)}
            onClick={() => onPick(a.id)}
            className={`cursor-pointer rounded-lg border-2 border-transparent p-0.5 ${automatic?.on ? 'aria-pressed:border-line' : 'aria-pressed:border-pick'}`}
          >
            <Thumb asset={a} className="h-16 max-w-22 min-w-7 rounded-[5px]" />
          </button>
        ))}
        <label
          title={`Add captures for ${name}`}
          className="grid h-17 w-9 cursor-pointer place-items-center self-center rounded-lg bg-sunk text-dim outline-offset-2 focus-within:outline-2 focus-within:outline-pick hover:text-text"
        >
          <Icon name="plus" className="size-4" />
          <input
            type="file"
            multiple
            accept={ACCEPT}
            aria-label={`Add captures for ${name}`}
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              void add([...(e.target.files ?? [])], undefined, undefined, device)
              // Or choosing the same file again would do nothing.
              e.target.value = ''
            }}
          />
        </label>
      </fieldset>
      {(assets.length === 0 || left.length > (both ? onOther : 0)) && (
        <p className="text-[11px] text-dim">
          {assets.length === 0 && `No capture has the shape of this screen yet. Ideal is ${sizeOf(device)}. `}
          {onOther > 0 && !both && `${onOther} ${onOther === 1 ? 'is' : 'are'} for its other screen. `}
          {others > 0 && `${others} ${others === 1 ? 'does' : 'do'} not have the shape of this screen.`}
        </p>
      )}
    </div>
  )
}
