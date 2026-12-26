/** Where a project opens: what it is, and what was worked on last. */
import { type At, missingAt, type Own, presetsAt, readAddress, type StageId } from '@storelit/core'
import { DEVICE_GROUPS, type Product } from '@storelit/schema'
import { type ReactNode, useMemo, useState } from 'react'
import { isWeb } from '../edition'
import { useStore } from '../store'
import { DropZone } from './Assets'
import { capturesFor, nameOfDevice, useAdding } from './Browse'
import { cardOf, PresetCard, usePictures } from './Cards'
import { useOwn } from './here'
import { Icon } from './Icon'
import { useKits } from './Kits'
import { openedLast } from './opened'
import { useUndoKeys } from './parts'
import { AREAS, type Area, areaPath, Logo, Page, Shell } from './Shell'
import { useImport } from './useImport'

/** As many as stand on one shelf. */
const FEW = 3

/** The presets that were open last and are still there. */
const lastOf = (product: Product, kit: StageId, own: Own, opened: string[]): At[] =>
  opened
    .filter((address) => address.startsWith(`${kit}/`))
    .flatMap((address) => {
      try {
        const { device, made } = readAddress(address, own, product)
        return device && made ? [{ kit, device, made }] : []
      } catch {
        return []
      }
    })
    .slice(0, FEW)

/** Where to begin: something different for each of the devices that have the most captures. */
function firstOf(product: Product, kit: StageId, own: Own): At[] {
  const devices = DEVICE_GROUPS.flatMap((g) => g.ids)
    .map((device) => ({ device, n: capturesFor(product, device).length }))
    .filter(({ n }) => n)
    .sort((a, b) => b.n - a.n)
    .slice(0, FEW)
  const ready = devices.map(({ device }) =>
    presetsAt(kit, device, own)
      .map((made): At => ({ kit, device, made }))
      .filter((at) => !missingAt(product, at)),
  )
  const found: At[] = []
  for (let n = 0; found.length < FEW && ready.some((all) => all[n]); n++)
    for (const [i, all] of ready.entries()) {
      const at = all[n * ready.length + i]
      if (at && found.length < FEW) found.push(at)
    }
  return found
}

function Shelf({ area, note, children }: { area: Area; note?: string; children: ReactNode }) {
  const { id } = useStore((s) => s.product)!
  return (
    <section aria-label={AREAS[area]} className="grid min-w-0 gap-3">
      <h2 className="flex items-baseline gap-2.5">
        <a href={areaPath(id, area)} className="flex items-center gap-0.5 text-[15px] font-semibold hover:text-pick">
          {AREAS[area]}
          <Icon name="next" className="size-3.5 text-dim" />
        </a>
        {note && <span className="text-xs text-dim">{note}</span>}
      </h2>
      <div className="shelf">{children}</div>
    </section>
  )
}

export function Overview() {
  const product = useStore((s) => s.product)!
  const own = useOwn()
  useUndoKeys('overview')
  const drops = useAdding()
  const { busy, add } = useImport()
  const [opened] = useState(() => openedLast(product.id))
  const captures = product.assets.filter((a) => a.kind !== 'logo').length
  const devices = DEVICE_GROUPS.flatMap((g) => g.ids).filter((id) => capturesFor(product, id).length).length
  const shelves = useMemo(
    () =>
      (isWeb ? [] : (['mockups', 'cinematics'] as const)).map((kit) => {
        const last = lastOf(product, kit, own, opened)
        const ats = last.length ? last : captures ? firstOf(product, kit, own) : []
        return { kit, note: last.length ? 'Last opened' : 'To begin with', cards: ats.map((at) => cardOf(product, at)) }
      }),
    [product, own, opened, captures],
  )
  const all = useMemo(() => shelves.flatMap((s) => s.cards), [shelves])
  const { pictureOf } = usePictures(all)
  const { cards, stripOf } = useKits()
  // Those with the most pictures to make: the app stores before the small ones.
  const kits = useMemo(
    () => cards.toSorted((a, b) => (b.now?.state.total ?? 0) - (a.now?.state.total ?? 0)).slice(0, FEW),
    [cards],
  )
  return (
    <Shell area="overview" path={[{ name: AREAS.overview }]} {...drops.spread}>
      {drops.note}
      <Page>
        <div className="flex items-center gap-4">
          <Logo size={64} />
          <div className="min-w-0">
            <h1 className="truncate text-2xl leading-tight font-bold">{product.name}</h1>
            {product.tagline && <p className="text-sm text-dim">{product.tagline}</p>}
            <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
              {captures > 0 && (
                <a className="text-pick underline" href={areaPath(product.id, 'assets')}>
                  {captures} {captures === 1 ? 'capture' : 'captures'} for {devices}{' '}
                  {devices === 1 ? 'device' : 'devices'}
                </a>
              )}
              <a className="text-pick underline" href={areaPath(product.id, 'project')}>
                Details
              </a>
            </p>
          </div>
        </div>
        {!captures && (
          <DropZone
            title={isWeb ? 'Drop your screenshots here' : 'Drop your screenshots and recordings here'}
            note="Files or whole folders. The size of each one says which device it is for."
            busy={busy}
            add={add}
          />
        )}
        <Shelf area="kits">
          {kits.map((card) => {
            const { kit, now } = card
            return (
              <a
                key={kit.id}
                href={areaPath(product.id, `kit/${kit.id}`)}
                aria-label={kit.name}
                className="group grid min-w-0 grid-cols-[minmax(0,1fr)] content-start text-sm"
              >
                <span className="rounded-[10px] group-hover:ring-3 group-hover:ring-pick">{stripOf(card)}</span>
                <b className="mt-2 truncate font-semibold">{kit.name}</b>
                {now && (
                  <span className="text-xs text-dim">
                    {now.state.ready} of {now.state.total} pictures ready
                  </span>
                )}
              </a>
            )
          })}
        </Shelf>
        {shelves.map(
          ({ kit, note, cards }) =>
            cards.length > 0 && (
              <Shelf key={kit} area={kit} note={note}>
                {cards.map((card) => (
                  <PresetCard
                    key={card.address}
                    card={card}
                    picture={pictureOf(card)}
                    note={nameOfDevice(card.at.device)}
                  />
                ))}
              </Shelf>
            ),
        )}
      </Page>
    </Shell>
  )
}
