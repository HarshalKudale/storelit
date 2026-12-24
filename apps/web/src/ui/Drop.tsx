/** Files from outside, and captures from the tray, dropped anywhere in the editor. */
import { type Target, withAssetOn } from '@storelit/core'
import type { AssetPlatform } from '@storelit/schema'
import { type DragEvent, useEffect, useState } from 'react'
import { useStore } from '../store'
import { useImport } from './useImport'

/** How a capture of the tray is known while it is dragged. */
const OWN = 'application/x-storelit-asset'
export function dragAsset(e: DragEvent, id: string) {
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData(OWN, id)
}

/** What a drop at some point is for. */
export interface Aim {
  /** Tells it from others. */
  key: string
  /** What people call the place. */
  name: string
  /** Missing where nothing can be shown. */
  target?: Target
}

/** A point on the screen, and what lies there. */
export type Pointed = Pick<DragEvent, 'clientX' | 'clientY' | 'target'>

/**
 * Everything on the screen takes a drop. `aim` says what one is for at that point: only files can be meant for a logo, as
 * the tray holds none. `spread` goes on the element around the whole screen, and `note` into it. `over` is what is aimed at
 * while something is dragged.
 */
export function useDrops<T extends Aim>({
  aim,
  held,
  platform,
  onDrop,
}: {
  aim(at: Pointed, own: boolean): T
  /** While exporting, files are only added. */
  held: boolean
  /** What new files are taken to come from, where the place says it. */
  platform?: AssetPlatform
  /** Hears where something was dropped, to select it. */
  onDrop(on: T): void
}) {
  const { busy, add } = useImport()
  const [over, setOver] = useState<{ on: T; own: boolean; many: boolean } | null>(null)
  const dragging = !!over
  // The browser tells of no pointer while something is dragged. One that moves means that the drag ended out of sight.
  useEffect(() => {
    if (!dragging) return
    const end = () => setOver(null)
    addEventListener('pointermove', end)
    return () => removeEventListener('pointermove', end)
  }, [dragging])
  const kindOf = ({ dataTransfer: { types } }: DragEvent) =>
    types.includes(OWN) ? 'own' : types.includes('Files') ? 'files' : undefined

  const spread = {
    onDragOver(e: DragEvent) {
      const kind = kindOf(e)
      if (!kind) return
      const on = aim(e, kind === 'own')
      const usable = kind === 'files' || (!!on.target && !held)
      e.preventDefault()
      e.dataTransfer.dropEffect = usable ? 'copy' : 'none'
      const next = { on, own: kind === 'own', many: e.dataTransfer.items.length > 1 }
      // Told many times a second, also while the pointer rests.
      setOver((old) => (old && old.on.key === on.key && old.own === next.own && old.many === next.many ? old : next))
    },
    onDragLeave(e: DragEvent) {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
    },
    onDrop(e: DragEvent) {
      const kind = kindOf(e)
      if (!kind) return
      e.preventDefault()
      setOver(null)
      const on = aim(e, kind === 'own')
      const target = held ? undefined : on.target
      if (target) onDrop(on)
      if (kind === 'files') return void add(e.dataTransfer, platform, target)
      const { product, update } = useStore.getState()
      if (!target || !product) return
      const { product: next, why } = withAssetOn(product, target, e.dataTransfer.getData(OWN))
      if (why) useStore.setState({ notice: why })
      else update(() => next)
    },
    onDragEnd: () => setOver(null),
  }

  const words = () => {
    if (!over) return 'Adding…'
    const { on, own, many } = over
    if (held) return own ? 'Wait until the export is done' : 'Drop to add to the assets'
    if (!on.target) return own ? `${on.name} has no place for it` : 'Drop to add to the assets'
    if (on.target.on === 'logo') return 'Drop to make it the logo'
    return many ? `Drop to add them all and show the first on ${on.name}` : `Drop to show it on ${on.name}`
  }
  const note = (over || busy) && (
    <div
      data-testid="drop"
      className={`pointer-events-none fixed inset-0 z-40 flex items-end justify-center pb-32 ${over ? 'border-2 border-pick' : ''}`}
    >
      <p
        role="status"
        aria-label="Drop"
        className="rounded-full border border-pick bg-[#10202f] px-4 py-2 text-sm font-medium text-white shadow-lg"
      >
        {words()}
      </p>
    </div>
  )
  return { over: over?.on, spread, note }
}
