import { candidates } from '@assetkit/core'
import { kitsFor, productTypes } from '@assetkit/kits'
import type { Asset, AssetPlatform, Product } from '@assetkit/schema'
import { useState } from 'react'
import { ACCEPT } from '../ingest'
import { useStore } from '../store'
import { Thumb } from './Thumb'
import { setLogo, useImport } from './useImport'

export const label = (a: Asset) =>
  a.kind === 'screenshot' ? `${a.orientation} screenshot` : a.kind === 'logo' ? 'logo' : `${a.orientation} recording`

function without(product: Product, id: string): Product {
  const brand = { ...product.brand }
  if (brand.logoAssetId === id) delete brand.logoAssetId
  const { cinematics } = product
  return {
    ...product,
    brand,
    cinematics: {
      ...cinematics,
      slots: Object.fromEntries(Object.entries(cinematics.slots).filter(([, v]) => v !== id)),
    },
    assets: product.assets.filter((a) => a.id !== id),
    documents: Object.fromEntries(
      Object.entries(product.documents).map(([k, d]) => [
        k,
        { ...d, slots: Object.fromEntries(Object.entries(d.slots).filter(([, v]) => v !== id)) },
      ]),
    ),
  }
}

function DropZone({
  title,
  note,
  platform,
  busy,
  add,
}: {
  title: string
  note: string
  platform?: AssetPlatform
  busy: boolean
  add: (f: File[], p?: AssetPlatform) => void
}) {
  const [over, setOver] = useState(false)
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        add([...e.dataTransfer.files], platform)
      }}
      className={`block cursor-pointer rounded-xl border-2 border-dashed p-6 text-center focus-within:border-pick ${over ? 'border-pick bg-panel' : 'border-line'}`}
    >
      <span className="font-semibold">{busy ? 'Adding…' : title}</span>
      <span className="mt-1 block text-xs text-dim">{note}</span>
      <input
        type="file"
        multiple
        accept={ACCEPT}
        aria-label={title}
        className="sr-only"
        onChange={(e) => {
          add([...(e.target.files ?? [])], platform)
          e.target.value = ''
        }}
      />
    </label>
  )
}

export function Assets() {
  const product = useStore((s) => s.product)!
  const { update, fail } = useStore.getState()
  const { busy, add } = useImport()
  const both = product.types.includes('android') && product.types.includes('ios')
  const elsewhere = productTypes.some((t) => !t.platform && product.types.includes(t.id))
  const note = 'Type and orientation are read from each file. There is nothing to fill in.'

  return (
    <div className="space-y-6">
      {both ? (
        <div className={`grid gap-4 ${elsewhere ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          <DropZone
            title="Drop Android files here"
            note="Screenshots from Android. A logo can go in either box."
            platform="android"
            busy={busy}
            add={add}
          />
          <DropZone
            title="Drop iOS files here"
            note="Screenshots from iPhone and iPad. Kept apart from Android ones."
            platform="ios"
            busy={busy}
            add={add}
          />
          {elsewhere && (
            <DropZone
              title="Drop other files here"
              note="Desktop, browser and website screenshots."
              busy={busy}
              add={add}
            />
          )}
        </div>
      ) : (
        <DropZone title="Drop everything here" note={note} busy={busy} add={add} />
      )}
      <div className="grid items-start gap-6 md:grid-cols-[1fr_16rem]">
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {product.assets.map((asset) => (
            <li key={asset.id} className="card space-y-1 p-3" data-testid="asset">
              <Thumb asset={asset} className="h-36 w-full rounded bg-edge" />
              <p className="truncate text-xs font-semibold" title={asset.name}>
                {asset.name}
              </p>
              <p className="text-xs text-dim">
                {asset.width}×{asset.height}
                {asset.platform && ` · ${asset.platform === 'ios' ? 'iOS' : 'Android'}`}
              </p>
              <p className="text-xs first-letter:uppercase">
                {product.brand.logoAssetId === asset.id ? 'Logo in use' : label(asset)}
              </p>
              <div className="flex gap-1">
                {asset.kind !== 'recording' && product.brand.logoAssetId !== asset.id && (
                  <button type="button" className="btn" onClick={() => setLogo(asset.id).catch(fail)}>
                    Use as logo
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => update((p) => without(p, asset.id))}
                  aria-label={`Remove ${asset.name}`}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
        <aside className="card space-y-3">
          <h2 className="font-semibold">Ready for your kits?</h2>
          {kitsFor(product.types).map((kit) => {
            const shots =
              kit.artifacts.find((a) => a.role === 'screenshot' && a.required) ??
              kit.artifacts.find((a) => a.role === 'screenshot')
            const have = shots ? candidates(kit, product, shots).length : 0
            const need = shots?.count.min ?? 0
            const logo = !!product.brand.logoAssetId
            return (
              <p key={kit.id} className="text-xs">
                <b className="block">
                  {have >= Math.max(1, need) && logo ? '✓' : '!'} {kit.name}
                </b>
                <span className="text-dim">
                  {have} screenshot{have === 1 ? '' : 's'}
                  {need > 0 && `, needs ${need}`}
                  {logo ? '' : ', no logo yet'}
                </span>
              </p>
            )
          })}
          <a className="btn btn-go w-full py-2" href={`#/p/${product.id}/kits`}>
            Show my kits
          </a>
        </aside>
      </div>
    </div>
  )
}
