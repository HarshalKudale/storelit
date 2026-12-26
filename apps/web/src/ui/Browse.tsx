/** The way to a preset: first the devices, then what can be made with one of them. */
import {
  type At,
  appleNote,
  capturesLent,
  capturesOf,
  capturesShown,
  planPortrait,
  presetsAt,
  SETS,
  type StageId,
} from '@storelit/core'
import {
  type Asset,
  DEVICE_GROUPS,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  foldingOf,
  isHidden,
  type Product,
  publicId,
  shutOf,
} from '@storelit/schema'
import { useEffect, useMemo, useState } from 'react'
import { ACCEPT } from '../files'
import { useStore } from '../store'
import { canStage } from '../worker/film'
import { type Card, cardOf, Pic, PresetCard, type Staged, usePictures, useStaged } from './Cards'
import { useDrops } from './Drop'
import { ExportSheet } from './ExportSheet'
import { useOwn } from './here'
import { Icon } from './Icon'
import { ExportButton } from './Preset'
import { Issues, useUndoKeys } from './parts'
import { AREAS, areaPath, Group, Page, Shell } from './Shell'
import { Thumb } from './Thumb'
import { useImport } from './useImport'

const screensOf = (id: DeviceId) => [id, ...(foldingOf(id) ? [foldingOf(id)!.open] : [])]
/** The captures for a device. A folding phone has those of both screens. */
export const capturesFor = (product: Product, id: DeviceId): Asset[] =>
  screensOf(id).flatMap((d) => capturesOf(product, d))
/** What one shows that has no captures of its own: those of other devices. */
const lentFor = (product: Product, id: DeviceId): Asset[] =>
  capturesFor(product, id).length ? [] : screensOf(id).flatMap((d) => capturesLent(product, d))
const ownersOf = (lent: readonly Asset[]) =>
  [...new Set(lent.flatMap((a) => (a.device ? [DEVICES[shutOf(a.device)].name] : [])))].join(' and ')
/** The size of a device's screen, or of one of the two of a folding phone. */
export const sizeOf = (id: DeviceId) => {
  const it = DEVICES[id]
  return 'screen' in it ? `${it.screen[0]} × ${it.screen[1]}` : 'any size'
}
/** What to bring for a device, in pixels. */
export const sizesOf = (id: DeviceId) => {
  const open = foldingOf(id)?.open
  return open ? `${sizeOf(id)} and ${sizeOf(open)}` : sizeOf(id)
}
export const nounOf = (kit: StageId, n: number) =>
  kit === 'mockups' ? (n === 1 ? 'mockup' : 'mockups') : n === 1 ? 'film' : 'films'
const capturesInWords = (product: Product, id: DeviceId) => {
  const n = capturesFor(product, id).length
  const from = ownersOf(lentFor(product, id))
  return !n && from ? `captures of ${from}` : `${n || 'no'} ${n === 1 ? 'capture' : 'captures'}`
}
export const pathTo = (projectId: string, { kit, device }: Pick<At, 'kit' | 'device'>) =>
  `#/p/${projectId}/${kit}/${device === SETS ? SETS : publicId(device)}`
export const nameOfDevice = (device: At['device']) => (device === SETS ? 'Device Sets' : DEVICES[device].name)

/** Files dropped on a page are added, for the device it is about unless their size is that of another. */
export function useAdding(device?: DeviceId) {
  return useDrops({ aim: () => ({ key: '', name: '' }), onDrop: () => {}, device })
}

/** The ground behind a device by itself: that of the tile it stands on. */
function useGround() {
  const dark = useMemo(() => matchMedia('(prefers-color-scheme: dark)'), [])
  const [is, setIs] = useState(dark.matches)
  useEffect(() => {
    const on = () => setIs(dark.matches)
    dark.addEventListener('change', on)
    return () => dark.removeEventListener('change', on)
  }, [dark])
  return is ? '#2a2a2f' : '#e6e6eb'
}
/** Which side of a folding phone to show: the inner one, half open, unless only the outer one has something to show. */
function sideShown(product: Product, id: DeviceId): DeviceId {
  const open = foldingOf(id)?.open
  if (!open) return id
  const sides = [open, id]
  const has = (captures: typeof capturesOf) => sides.find((side) => captures(product, side).length)
  return has(capturesOf) ?? has(capturesLent) ?? open
}
/** Each device with this product on it. */
function usePortraits(ids: readonly DeviceId[]) {
  const product = useStore((s) => s.product)!
  const ground = useGround()
  const list = useMemo(
    () =>
      ids.map(
        (id): Staged => ({
          key: `device/${id}`,
          planned: planPortrait(product, sideShown(product, id), ground),
          ratio: 4 / 3,
        }),
      ),
    [ids, product, ground],
  )
  const drawn = useStaged(list)
  return (id: DeviceId) => {
    const one = drawn.get(`device/${id}`)
    const [capture] = capturesShown(product, sideShown(product, id))
    if (!canStage() && capture)
      return <Thumb asset={capture} className="aspect-4/3 w-full rounded-[10px] bg-sunk p-3" />
    return <Pic bitmap={one?.bitmap} waits={canStage() && !one} ratio={4 / 3} />
  }
}

/** Those that are no longer offered are there as long as a project has captures for them. */
const useDevices = () => {
  const product = useStore((s) => s.product)!
  return useMemo(() => {
    const old = DEVICE_IDS.filter((id) => isHidden(id) && capturesOf(product, id).length)
    return [...DEVICE_GROUPS, ...(old.length ? [{ name: 'No longer offered', ids: old }] : [])]
  }, [product])
}

export function DevicesPage({ kit }: { kit: StageId }) {
  const product = useStore((s) => s.product)!
  const own = useOwn()
  useUndoKeys(kit)
  const drops = useAdding()
  const groups = useDevices()
  const ids = useMemo(() => groups.flatMap((g) => g.ids), [groups])
  const portrait = usePortraits(ids)
  const sets = useMemo(
    () => presetsAt(kit, SETS, own, product).map((made) => ({ kit, device: SETS, made }) as const),
    [kit, own, product],
  )
  const last = useMemo(() => (sets.length ? [cardOf(product, sets.at(-1)!)] : []), [product, sets])
  const { pictureOf } = usePictures(last)
  return (
    <Shell area={kit} path={[{ name: AREAS[kit] }]} {...drops.spread}>
      {drops.note}
      <Page>
        {groups.map(({ name, ids }) => (
          <Group key={name} title={name}>
            <div className="tiles">
              {ids.map((id) => {
                const n = presetsAt(kit, id, own).length
                return (
                  <a
                    key={id}
                    href={pathTo(product.id, { kit, device: id })}
                    aria-label={DEVICES[id].name}
                    className="group grid min-w-0 content-start text-sm"
                  >
                    <span className="rounded-[10px] group-hover:ring-3 group-hover:ring-pick">{portrait(id)}</span>
                    <b className="mt-2 font-semibold">{DEVICES[id].name}</b>
                    <span className="text-xs text-dim">
                      {n} {nounOf(kit, n)}, {capturesInWords(product, id)}
                    </span>
                  </a>
                )
              })}
            </div>
          </Group>
        ))}
        {sets.length > 0 && (
          <Group title="Several kinds together">
            <div className="tiles">
              <a
                href={pathTo(product.id, { kit, device: SETS })}
                aria-label="Device Sets"
                className="group grid min-w-0 content-start text-sm"
              >
                <span className="rounded-[10px] group-hover:ring-3 group-hover:ring-pick [&_.pic]:aspect-4/3!">
                  {last.map(pictureOf)}
                </span>
                <b className="mt-2 font-semibold">Device Sets</b>
                <span className="text-xs text-dim">
                  {sets.length} {nounOf(kit, sets.length)} with a laptop, tablet or phone side by side
                </span>
              </a>
            </div>
          </Group>
        )}
      </Page>
    </Shell>
  )
}

/** The presets for a device, as they are on their page and beside the one that is open. */
export function useCardsAt(kit: StageId, device: At['device'], product: Product): Card[] {
  const own = useOwn()
  const ats = useMemo(
    () => presetsAt(kit, device, own, device === SETS ? product : undefined).map((made): At => ({ kit, device, made })),
    [kit, device, own, product],
  )
  return useMemo(() => {
    // Without 3D there is nothing to show of the others.
    const cards = ats.filter(({ made }) => canStage() || !('shots' in made)).map((at) => cardOf(product, at))
    return [...cards.filter((c) => isOwn(c)), ...cards.filter((c) => !isOwn(c))]
  }, [ats, product])
}
export const isOwn = ({ at }: Card) => at.made.id.startsWith('my-')
/** What sort of picture it is, as people call it. */
const sortOf = (card: Card) => {
  const { made, kit } = card.at
  if (isOwn(card)) return kit === 'mockups' ? 'My mockups' : 'My films'
  if (!('shots' in made)) return 'Flat colour'
  return made.kit ? 'Photographed' : made.story ? 'With words' : 'Without words'
}

export function DevicePage({ kit, device }: { kit: StageId; device: At['device'] }) {
  const product = useStore((s) => s.product)!
  useUndoKeys(`${kit}/${device}`)
  const [count, setCount] = useState(0)
  const single = device === SETS ? undefined : device
  const drops = useAdding(single)
  const { busy, add } = useImport()
  const all = useCardsAt(kit, device, product)
  const [asking, setAsking] = useState(false)
  const subject = useMemo(() => ({ ats: all.map((c) => c.at) }), [all])
  const { pictureOf } = usePictures(all, asking)
  const counts = [...new Set(all.map((c) => c.count))].sort()
  // One that is gone, with a preset that was deleted, chooses nothing.
  const only = counts.includes(count) ? count : 0
  const shown = all.filter((c) => !only || c.count === only)
  const sorts = [...new Set(shown.map(sortOf))]
  const own = useMemo(() => (single ? [single] : []), [single])
  const portrait = usePortraits(own)
  const name = nameOfDevice(device)
  const lent = single ? lentFor(product, single) : []
  const shots = single ? [...capturesFor(product, single), ...lent] : []
  const notes = single ? appleNote([single], 'them') : []
  return (
    <Shell
      area={kit}
      path={[{ name: AREAS[kit], href: areaPath(product.id, kit) }, { name }]}
      middle={
        counts.length > 1 && (
          <fieldset className="seg" aria-label="Devices in the picture">
            {[0, ...counts].map((n) => (
              <button key={n} type="button" aria-pressed={n === only} onClick={() => setCount(n)}>
                {n === 0 ? 'All' : n === 1 ? '1 device' : `${n} devices`}
              </button>
            ))}
          </fieldset>
        )
      }
      tools={
        <ExportButton disabled={!all.length} onClick={() => setAsking(true)}>
          &nbsp;all {nounOf(kit, 2)}
        </ExportButton>
      }
      {...drops.spread}
    >
      {drops.note}
      {asking && <ExportSheet of={subject} title={`all ${nounOf(kit, 2)}`} onClose={() => setAsking(false)} />}
      <Page>
        {single && (
          <section aria-label="Captures" className="flex items-center gap-5">
            <span className="w-44 shrink-0 max-md:hidden">{portrait(single)}</span>
            <div className="min-w-0 grow">
              <h1 className="text-2xl leading-tight font-bold">{name}</h1>
              <p className="text-sm text-dim">
                {foldingOf(single) ? 'Two screens, one hinge. ' : ''}
                {lent.length
                  ? `No captures of its own, so it shows those of ${ownersOf(lent)}. Ideal: `
                  : shots.length
                    ? 'Captures: '
                    : 'No captures yet. Add some, ideally '}
                {sizesOf(single)}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {shots.map((a) => (
                  <Thumb key={a.id} asset={a} className="h-14 rounded-[5px]" />
                ))}
                <label
                  title={`Add captures for ${name}`}
                  className="grid h-14 w-8 min-w-8 cursor-pointer place-items-center rounded-[5px] bg-sunk text-dim outline-offset-2 focus-within:outline-2 focus-within:outline-pick hover:text-text"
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
                      void add([...(e.target.files ?? [])], undefined, undefined, single)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
            </div>
          </section>
        )}
        {notes.length > 0 && <Issues issues={notes.map((i) => ({ ...i, where: name }))} />}
        {!canStage() && (
          <p className="text-sm text-dim">
            {kit === 'mockups' ? 'Photographed mockups' : 'Films'} need WebGL, which this browser does not offer on this
            computer.
          </p>
        )}
        {sorts.map((sort) => (
          <Group key={sort} title={sort}>
            <div className="shots">
              {shown
                .filter((c) => sortOf(c) === sort)
                .map((card) => (
                  <PresetCard key={card.address} card={card} picture={pictureOf(card)} />
                ))}
            </div>
          </Group>
        ))}
      </Page>
    </Shell>
  )
}
