/** The product's captures along the bottom of the editor: in sight whatever is being made from them. */
import type { Asset, AssetPlatform, DeviceId } from '@storelit/schema'
import { useEffect, useRef } from 'react'
import { ACCEPT } from '../files'
import { label } from './Assets'
import { dragAsset } from './Drop'
import { Thumb } from './Thumb'
import { useImport } from './useImport'

const ID = 'assets'

/**
 * Takes the keyboard to the capture in use, to the first one, or to "Add assets…" where there is none. Waits until a new
 * choice of screen is marked here.
 */
export function toAssets() {
  requestAnimationFrame(() => {
    const strip = document.getElementById(ID)
    const one =
      strip?.querySelector<HTMLElement>('[aria-pressed=true]') ??
      strip?.querySelector('button') ??
      strip?.closest('section')?.querySelector('input')
    one?.focus()
  })
}

export function Tray({
  assets,
  used,
  note,
  disabled,
  platform,
  device,
  onPick,
}: {
  /** Those that can be used in what is on show. */
  assets: Asset[]
  /** The one on the screen that a click changes. */
  used: string | undefined
  /** Which screen that is, or why there is none. */
  note: string
  disabled: boolean
  /** What new files are taken to come from, where the place says it. */
  platform?: AssetPlatform
  /** The device that new files are for, unless their size is that of another. */
  device?: DeviceId | undefined
  onPick(id: string): void
}) {
  const { busy, add } = useImport()
  const strip = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another one in use is what it scrolls for
  useEffect(() => {
    strip.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [used])
  return (
    <section aria-label="Assets" className="flex h-28 shrink-0 border-t border-edge bg-panel focus-within:border-pick">
      {/* As wide as the rail and the list above it. */}
      <div className="flex w-76 shrink-0 flex-col items-start gap-1.5 border-r border-edge p-2.5">
        <div className="flex w-full items-center justify-between">
          <h2 className="text-xs font-semibold">Assets</h2>
          <label className="btn focus-within:border-pick">
            {busy ? 'Adding…' : 'Add assets…'}
            <input
              type="file"
              multiple
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => {
                void add([...(e.target.files ?? [])], platform, undefined, device)
                // Or choosing the same file again would do nothing.
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <p className="text-[11px] text-dim">{note}</p>
      </div>
      <div
        ref={strip}
        id={ID}
        // A mouse wheel only turns up and down.
        onWheel={(e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY
        }}
        className="flex min-w-0 grow items-center gap-1.5 overflow-x-auto overflow-y-hidden px-2.5 [scrollbar-width:thin]"
      >
        {assets.map((a) => (
          <button
            key={a.id}
            type="button"
            title={`${a.name} · ${label(a)}`}
            aria-label={`Use ${a.name}`}
            aria-pressed={used === a.id}
            disabled={disabled}
            draggable={!disabled}
            onDragStart={(e) => dragAsset(e, a.id)}
            onClick={() => onPick(a.id)}
            className="w-20 shrink-0 cursor-pointer rounded bg-edge p-1 disabled:cursor-default disabled:opacity-40 aria-pressed:outline-2 aria-pressed:outline-pick"
          >
            <Thumb asset={a} className="h-16 w-full" />
            <span className="block truncate text-[10px]">{a.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
