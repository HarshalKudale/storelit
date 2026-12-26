/** One preset on one device: the frame around the three editors, and what they have in common. */
import {
  type At as Address,
  addressOf,
  applyChangeAt,
  type Hinge as Hinged,
  isChangedAt,
  laidOut,
  type Made,
  titleOf,
} from '@storelit/core'
import { CINEMATICS, FORMAT_IDS, FORMATS, type FormatId, PICTURES } from '@storelit/films'
import { OPENS, sideAt } from '@storelit/schema'
import {
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useStore } from '../store'
import { nameOfDevice, pathTo, sizeOf, useCardsAt } from './Browse'
import { type Card, usePictures } from './Cards'
import { Cinematics } from './Cinematics'
import { Workspace } from './Editor'
import { ExportSheet } from './ExportSheet'
import { OnDevice, useOwn } from './here'
import { Icon } from './Icon'
import { remember } from './opened'
import { capital, NumberField, Section, useUndoKeys } from './parts'
import { type Drawing, Realistic } from './Realistic'
import { AREAS, areaPath, Shell } from './Shell'

/** What each of the three editors is given. */
export interface Open {
  at: Address
  /** The other presets for this device. */
  picks: ReactNode
  /** The light on one picture takes longer than all of theirs, so it comes after. */
  listDrawn: boolean
  /** Hears what is being drawn here, so that lesser work can wait. */
  onBusy(drawing: Drawing): void
  /** The canvas on show. It stays while one looks at other presets. */
  format: FormatId
  onFormat(format: FormatId): void
  /** The export sheet lies over it. What it tries and times needs the graphics card, so nothing is drawn below it. */
  asking: boolean
  onAsk(asking: boolean): void
}

export function PresetPage({ at }: { at: Address }) {
  const product = useStore((s) => s.product)!
  const address = addressOf(at)
  useUndoKeys(address)
  useEffect(() => remember(product.id, address), [product.id, address])
  const [drawing, setDrawing] = useState<Drawing>()
  const [format, setFormat] = useState<FormatId>('wide')
  const [asking, setAsking] = useState(false)
  // While a slider is dragged, the others can wait.
  const cards = useCardsAt(at.kit, at.device, useDeferredValue(product))
  const { pictureOf, drawn } = usePictures(cards, asking || drawing === 'quick', !!drawing)
  const made = useMemo(() => laidOut(product, at).made, [product, at])
  const open: Open = {
    at,
    picks: <Picks at={at} cards={cards} pictureOf={pictureOf} />,
    listDrawn: drawn,
    onBusy: setDrawing,
    format,
    onFormat: setFormat,
    asking,
    onAsk: setAsking,
  }
  return (
    <OnDevice at={at}>
      {!('shots' in made) ? (
        <Workspace key={address} kitId={at.kit} open={open} preset={made} />
      ) : at.kit === CINEMATICS ? (
        <Cinematics {...open} film={made} />
      ) : (
        <Realistic {...open} scene={made} />
      )}
    </OnDevice>
  )
}

function Picks({ at, cards, pictureOf }: { at: Address; cards: Card[]; pictureOf(card: Card): ReactNode }) {
  const id = useStore((s) => s.product!.id)
  const address = addressOf(at)
  const all = useRef<HTMLElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another preset is what it scrolls for
  useEffect(() => {
    all.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [address])
  return (
    <nav
      key={`${at.kit}/${at.device}`}
      ref={all}
      aria-label={`Presets for ${nameOfDevice(at.device)}`}
      className="picks"
    >
      {cards.map((card) => (
        <a
          key={card.address}
          href={`#/p/${id}/${card.address}`}
          aria-current={card.address === address ? 'page' : undefined}
          title={card.missing ? `${card.name}: ${card.missing}` : undefined}
        >
          {pictureOf(card)}
          <span>{card.name}</span>
        </a>
      ))}
    </nav>
  )
}

/** Path, picture and panel, the same around each of the three. */
export function Editing({
  open: { at, picks, format, onFormat, asking, onAsk },
  made,
  menu,
  note,
  can,
  moment,
  panel,
  over,
  children,
  ...rest
}: {
  open: Open
  made: Made
  /** What can be done with the preset as a whole. */
  menu: ReactNode
  note?: ReactNode
  /** Whether this browser can export it. */
  can: boolean
  /** The frame of a film that is on show. */
  moment?: RefObject<number>
  panel: ReactNode
  /** Lies above everything. */
  over?: ReactNode
  children: ReactNode
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const product = useStore((s) => s.product)!
  const changed = useMemo(() => isChangedAt(product, at), [product, at])
  const name = titleOf(made)
  const subject = useMemo(() => ({ ats: [at] }), [at])
  return (
    <Shell
      area={at.kit}
      path={[
        { name: AREAS[at.kit], href: areaPath(product.id, at.kit) },
        { name: nameOfDevice(at.device), href: pathTo(product.id, at) },
        { name, note: changed ? 'changed' : made.id.startsWith('my-') ? 'yours' : '' },
      ]}
      middle={<Canvases of={at.kit === CINEMATICS ? FORMATS : PICTURES} now={format} onChange={onFormat} />}
      note={note}
      tools={
        <>
          <More of="preset" below={<CopyAddress at={at} />}>
            {menu}
          </More>
          <ExportButton disabled={!can} onClick={() => onAsk(true)}>
            &nbsp;{at.kit === CINEMATICS ? 'film' : 'mockup'}
          </ExportButton>
        </>
      }
      {...rest}
    >
      {over}
      {asking && (
        <ExportSheet of={subject} title={name} format={format} at={moment?.current ?? 0} onClose={() => onAsk(false)} />
      )}
      <div className="edit">
        {picks}
        <div className="flex min-h-0 min-w-0 flex-col">{children}</div>
        <aside className="insp" aria-label="Settings">
          {panel}
        </aside>
      </div>
    </Shell>
  )
}

/** The canvas on show, chosen above the picture and nowhere else. */
const Canvases = ({
  of,
  now,
  onChange,
}: {
  of: Record<FormatId, { name: string; width: number; height: number }>
  now: FormatId
  onChange(format: FormatId): void
}) => (
  <fieldset className="seg" aria-label="Canvas">
    {FORMAT_IDS.map((f) => {
      const { name, width, height } = of[f]
      return (
        <button
          key={f}
          type="button"
          aria-pressed={f === now}
          title={`${width} × ${height}`}
          onClick={() => onChange(f)}
        >
          <i
            aria-hidden="true"
            className="h-3 rounded-[2.5px] border-[1.5px] border-current"
            style={{ aspectRatio: `${width}/${height}` }}
          />
          {name}
        </button>
      )
    })}
  </fieldset>
)
/** Opens the export sheet. What it is about is left out where there is no room for it. */
export const ExportButton = ({
  disabled = false,
  onClick,
  children,
}: {
  disabled?: boolean
  onClick(): void
  children?: ReactNode
}) => (
  <button type="button" className="btn btn-go ml-1.5 h-9 px-4 text-sm" disabled={disabled} onClick={onClick}>
    Export<span className="max-md:sr-only">{children}</span>
  </button>
)

/** What can be done with what is open as a whole: keep it, name it, go back to how it came. */
export function More({ of, below, children }: { of: string; below?: ReactNode; children: ReactNode }) {
  const id = useId()
  const label = `More for this ${of}`
  return (
    <>
      <button type="button" className="ico" popoverTarget={id} aria-label={label} title={label}>
        <Icon name="more" />
      </button>
      <div
        id={id}
        popover="auto"
        className="fixed top-14 right-3.5 bottom-auto left-auto m-0 w-76 rounded-xl border border-edge bg-panel p-1 text-text shadow-2xl"
      >
        {children}
        {below}
      </div>
    </>
  )
}

/** What an agent is told to change it, which is also where its files go. */
function CopyAddress({ at }: { at: Address }) {
  const [said, setSaid] = useState(false)
  const address = addressOf(at)
  return (
    <div className="flex items-center gap-2 p-2.5 text-xs">
      <code className="min-w-0 grow break-all text-dim">{address}</code>
      <button
        type="button"
        className="btn shrink-0"
        title="Your agent and the command line know this preset by its address"
        onClick={() =>
          navigator.clipboard.writeText(address).then(
            () => setSaid(true),
            (e) => useStore.getState().fail(e),
          )
        }
        onBlur={() => setSaid(false)}
      >
        {said ? 'Copied' : 'Copy address'}
      </button>
    </div>
  )
}

/** How far each folding phone of a preset is open. Up to 90° its outer screen is on, and past that the inner one. */
export function Hinge({ at, hinges }: { at: Address; hinges: Record<string, Hinged> }) {
  const onFold = useFolding(at)
  const all = Object.entries(hinges)
  if (!all.length) return null
  return (
    <Section title="Hinge">
      {all.map(([id, { now, least, most, lacks }]) => {
        const on = sideAt(now)
        return (
          <div key={id} className="space-y-1.5 text-[11px] text-dim">
            <div className="grid grid-cols-2 items-end gap-2">
              <NumberField
                name={all.length > 1 ? capital(id.replace(/-/g, ' ')) : 'Opened'}
                unit="°"
                value={now}
                min={least}
                max={most}
                onChange={(v) => {
                  const to = Math.min(most, Math.max(least, Math.round(v)))
                  if (to !== now) onFold(id, to)
                }}
              />
              <p className="py-1.5" data-on={on}>
                {on === 'cover' ? 'Outer' : 'Inner'} screen on
              </p>
            </div>
            {lacks && (
              <p>
                {/* One that is saved further open than that stays so. */}
                {now >= least && now <= most && `${least ? `Shuts to ${least}°` : `Opens to ${OPENS}°`}. `}
                The {least ? 'outer' : 'inner'} screen has nothing to show yet: add a capture of it, ideally{' '}
                {sizeOf(lacks)}.
              </p>
            )}
          </div>
        )
      })}
    </Section>
  )
}
/** Opens one of them. The layout follows from how far all of them are open. */
export function useFolding(at: Address | undefined) {
  const own = useOwn()
  return (id: string, fold: number, merge = `fold-${id}`) => {
    if (!at) return
    try {
      useStore.getState().update((p) => applyChangeAt(p, at, { [id]: { fold } }, own), merge)
    } catch (e) {
      useStore.getState().fail(e)
    }
  }
}

export const Missing = ({ children }: { children: ReactNode }) => (
  <p className="shrink-0 border-b border-edge bg-panel px-3 py-1.5 text-xs text-warn">{children}</p>
)
interface Keeping {
  changed: boolean
  onSaved(id: string): void
  onGone(): void
}
/** For the menu that keeps a preset: whether it was changed on this device, and where to go once it is another one, or none. */
export function useKeeping(at: Address): Keeping
export function useKeeping(at: Address | undefined): Keeping | undefined
export function useKeeping(at: Address | undefined): Keeping | undefined {
  const product = useStore((s) => s.product)!
  const changed = useMemo(() => !!at && isChangedAt(product, at), [product, at])
  return (
    at && {
      changed,
      onSaved: (id) => {
        location.hash = `${pathTo(product.id, at)}/${id}`
      },
      onGone: () => {
        location.hash = pathTo(product.id, at)
      },
    }
  )
}
