import {
  kitState,
  withArt,
  withAssetAt,
  withCaption,
  withDevice,
  withFit,
  withoutAsset,
  withPlatform,
} from '@storelit/core'
import { kitsFor, productTypes } from '@storelit/kits'
import {
  type Asset,
  AssetPlatform,
  DEVICE_GROUPS,
  DEVICES,
  type DeviceId,
  type Fit,
  foldingOf,
  isCapture,
  isHidden,
  type Product,
} from '@storelit/schema'
import { useState } from 'react'
import { isWeb } from '../edition'
import { ACCEPT } from '../files'
import { useStore } from '../store'
import { useUndoKeys } from './parts'
import { AREAS, areaPath, Page, Shell } from './Shell'
import { Thumb } from './Thumb'
import { setLogo, useImport } from './useImport'

export const label = (a: Asset) =>
  a.kind === 'screenshot'
    ? `${a.orientation} screenshot`
    : a.kind === 'logo'
      ? 'logo'
      : a.kind === 'art'
        ? a.from
          ? 'piece of a screenshot'
          : 'art'
        : `${a.orientation} recording`

type Add = ReturnType<typeof useImport>['add']

export function DropZone({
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
  add: Add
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
        void add(e.dataTransfer, platform)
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
          void add([...(e.target.files ?? [])], platform)
          e.target.value = ''
        }}
      />
    </label>
  )
}

/** What a file was taken for, which can be put right. */
function Use({ asset, types }: { asset: Asset; types: Product['types'] }) {
  const { update, fail } = useStore.getState()
  const inUse = useStore((s) => s.product!.brand.logoAssetId === asset.id)
  const noun = asset.kind === 'recording' ? 'recording' : 'screenshot'
  const Noun = noun === 'recording' ? 'Recording' : 'Screenshot'
  // With one kind of product a capture can only be from that. With more, a wide one may be a tablet's or a browser's.
  const platforms = AssetPlatform.options.filter((p) => asset.platform === p || (types.length > 1 && types.includes(p)))
  return (
    <select
      aria-label={`Use of ${asset.name}`}
      className="field px-1.5 py-0.5 text-xs"
      value={
        asset.kind === 'logo' ? (inUse ? 'logo' : 'spare') : asset.kind === 'art' ? 'art' : (asset.platform ?? 'any')
      }
      onChange={(e) => {
        const to = e.target.value
        if (to === 'logo') setLogo(asset.id).catch(fail)
        else if (to === 'art') update((p) => withArt(p, asset.id))
        else update((p) => withPlatform(p, asset.id, to === 'any' ? undefined : (to as AssetPlatform)))
      }}
    >
      {asset.kind === 'logo' && !inUse && <option value="spare">Logo, not in use</option>}
      {noun === 'screenshot' && <option value="logo">Logo</option>}
      {noun === 'screenshot' && (
        <option value="art">{asset.from ? 'Piece of a screenshot' : 'Art for templates'}</option>
      )}
      {platforms.map((p) => (
        <option key={p} value={p}>
          {p === 'ios' ? 'iOS' : 'Android'} {noun}
        </option>
      ))}
      <option value="any">{platforms.length > 1 ? `Other ${noun}` : Noun}</option>
    </select>
  )
}

/** The device a capture is for, which mockups and films show it on first. Its size says which, until someone does. */
function ForDevice({ asset }: { asset: Asset }) {
  const { update } = useStore.getState()
  if (!isCapture(asset)) return null
  const { device } = asset
  // One that is no longer offered stays for as long as it is chosen.
  const groups = [
    ...DEVICE_GROUPS,
    ...(device && isHidden(device) ? [{ name: 'No longer offered', ids: [device] }] : []),
  ]
  return (
    <select
      aria-label={`Device of ${asset.name}`}
      className="field px-1.5 py-0.5 text-xs"
      value={asset.device ?? ''}
      onChange={(e) => update((p) => withDevice(p, asset.id, (e.target.value || undefined) as DeviceId | undefined))}
    >
      <option value="">{asset.device ? 'Go by its size' : 'Any device of its kind'}</option>
      {groups.map(({ name, ids }) => (
        <optgroup key={name} label={name}>
          {ids
            .flatMap((id) => [id, foldingOf(id)?.open ?? []].flat())
            .map((id) => {
              const it = DEVICES[id]
              return (
                <option key={id} value={id}>
                  {it.name}
                  {'screen' in it ? ` · ${it.screen[0]} × ${it.screen[1]}` : ''}
                </option>
              )
            })}
        </optgroup>
      ))}
    </select>
  )
}

/** How a capture lies on a device whose screen has another shape. */
function OnOthers({ asset }: { asset: Asset }) {
  const { update } = useStore.getState()
  if (!isCapture(asset)) return null
  return (
    <select
      aria-label={`Fit of ${asset.name}`}
      title="On a device whose screen has another shape. It is never stretched."
      className="field px-1.5 py-0.5 text-xs"
      value={asset.fit ?? ''}
      onChange={(e) => update((p) => withFit(p, asset.id, (e.target.value || undefined) as Fit | undefined))}
    >
      <option value="">Trim up to 5%, or show whole</option>
      <option value="whole">Always show whole</option>
      <option value="fill">Always fill the screen</option>
    </select>
  )
}

/** What a screenshot shows, in words that every kit uses. */
function Caption({ asset, onTyping }: { asset: Asset; onTyping(typing: boolean): void }) {
  const { update } = useStore.getState()
  return (
    <div className="space-y-1">
      {(['headline', 'subline'] as const).map((field) => (
        <input
          key={field}
          type="text"
          className="field w-full px-1.5 py-0.5 text-xs"
          placeholder={field === 'headline' ? 'Headline' : 'Line below it'}
          aria-label={`${field === 'headline' ? 'Headline' : 'Line below the headline'} of ${asset.name}`}
          value={asset[field] ?? ''}
          // Words are marked with the mouse in here, which must not drag the card away.
          onFocus={() => onTyping(true)}
          onBlur={() => onTyping(false)}
          onChange={(e) => update((p) => withCaption(p, asset.id, field, e.target.value), `${field}-${asset.id}`)}
        />
      ))}
    </div>
  )
}

export function Assets() {
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? []
  const { update } = useStore.getState()
  const { busy, add, replace } = useImport()
  const [dragged, setDragged] = useState('')
  const [typing, setTyping] = useState(false)
  useUndoKeys('assets')
  const both = product.types.includes('android') && product.types.includes('ios')
  const elsewhere = productTypes.some((t) => !t.platform && product.types.includes(t.id))
  const note = 'Files or whole folders. What each one is gets read from the file.'
  const move = (id: string, index: number) => update((p) => withAssetAt(p, id, index))

  return (
    <Shell area="assets" path={[{ name: AREAS.assets }]}>
      <Page>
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
          <div className="space-y-3">
            {product.assets.length > 1 && (
              <p className="text-xs text-dim">
                The first screenshot goes on the first picture, and so on. Drag a file, or use its arrows, to change the
                order.
              </p>
            )}
            {product.assets.some((a) => a.kind === 'screenshot') && (
              <p className="text-xs text-dim">
                A headline written here shows in every kit that has a place for it. You can still change it in one kit.
              </p>
            )}
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {product.assets.map((asset, i) => (
                <li
                  key={asset.id}
                  className={`card cursor-grab space-y-1.5 p-3 ${dragged === asset.id ? 'opacity-40' : ''}`}
                  data-testid="asset"
                  draggable={!typing}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', asset.id)
                    setDragged(asset.id)
                  }}
                  onDragOver={(e) => dragged && e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragged && dragged !== asset.id) move(dragged, i)
                  }}
                  onDragEnd={() => setDragged('')}
                >
                  <Thumb asset={asset} className="h-36 w-full rounded bg-sunk" />
                  <div className="flex items-center gap-1">
                    <p className="grow truncate text-xs font-semibold" title={asset.name}>
                      {asset.name}
                    </p>
                    <button
                      type="button"
                      className="btn px-1.5 py-0"
                      disabled={i === 0}
                      aria-label={`Move ${asset.name} earlier`}
                      onClick={() => move(asset.id, i - 1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="btn px-1.5 py-0"
                      disabled={i === product.assets.length - 1}
                      aria-label={`Move ${asset.name} later`}
                      onClick={() => move(asset.id, i + 1)}
                    >
                      →
                    </button>
                  </div>
                  <p className="text-xs text-dim">
                    {asset.width}×{asset.height} · {asset.orientation}
                  </p>
                  {asset.kind === 'screenshot' && <Caption asset={asset} onTyping={setTyping} />}
                  <Use asset={asset} types={product.types} />
                  <ForDevice asset={asset} />
                  <OnOthers asset={asset} />
                  <div className="flex gap-1">
                    <label className="btn focus-within:border-pick">
                      Replace…
                      <input
                        type="file"
                        accept={ACCEPT}
                        aria-label={`Replace ${asset.name}`}
                        className="sr-only"
                        onChange={(e) => {
                          const [file] = e.target.files ?? []
                          if (file) void replace(asset, file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => update((p) => withoutAsset(p, asset.id))}
                      aria-label={`Remove ${asset.name}`}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <aside className="card space-y-3">
            <h2 className="font-semibold">Ready for your kits?</h2>
            {kitsFor(product.types).map((kit) => {
              const { ready, total, complete, waiting } = kitState(product, kit, mine)
              return (
                <p key={kit.id} className="text-xs">
                  <b className="block">
                    {complete ? '✓' : '!'} {kit.name}
                  </b>
                  <span className="text-dim">
                    {ready} of {total} pictures{waiting.length > 0 && ` · ${waiting.join(', ')}`}
                  </span>
                </p>
              )
            })}
            <a className="btn btn-go w-full py-2" href={areaPath(product.id, 'kits')}>
              Show my kits
            </a>
            {!isWeb && (
              <>
                <p className="text-xs text-dim">
                  Mockups and films need no kit. A device shows its own screenshots, or else those of another one of its
                  kind.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <a className="btn py-2 text-center" href={areaPath(product.id, 'mockups')}>
                    Make mockups
                  </a>
                  <a className="btn py-2 text-center" href={areaPath(product.id, 'cinematics')}>
                    Make films
                  </a>
                </div>
              </>
            )}
          </aside>
        </div>
      </Page>
    </Shell>
  )
}
