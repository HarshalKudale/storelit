/** The settings of a realistic mockup, which follow what is selected on the picture: nothing, or one of its devices. */
import {
  type At,
  asItCame,
  comesAs,
  type FilmChanges,
  isOwn,
  isVideo,
  type Looked,
  mayBeOn,
  onScreen,
  type PlannedFilm,
  placeOfSlot,
  toldToPeople,
  twinOf,
  withoutAngles,
} from '@storelit/core'
import { bothBy, calledIn, canLean, type Film, sideOf } from '@storelit/films'
import { DEVICES, deviceBy, hingeOf, OPENS, shutOf } from '@storelit/schema'
import { useEffect, useRef } from 'react'
import { newGesture, useStore } from '../store'
import { useHere } from './here'
import { Icon } from './Icon'
import { Picker } from './Picker'
import { Hinge, useFolding } from './Preset'
import { capital, NumberField, Section } from './parts'
import { type Change, Look, Notes, StartsAt } from './Staged'
import type { Standing } from './standing'
import { Thumb } from './Thumb'

interface Shown {
  at: At
  scene: Film
  planned: PlannedFilm
  doc: FilmChanges
  change: Change
  onSelect(id: string | undefined): void
}

export function ScenePanel({
  selected,
  standing,
  looked,
  ...shown
}: Shown & {
  selected: string | undefined
  /** Missing while nothing is known of where the devices stand, or where that cannot be shown at all. */
  standing: Standing | undefined
  /** What was measured of the picture as it is now. */
  looked: Looked | undefined
}) {
  const { scene, planned } = shown
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef(selected)
  useEffect(() => {
    const was = last.current
    last.current = selected
    // What had the keyboard is gone with the other settings, so it goes to what took their place.
    if (was === selected || document.activeElement !== document.body) return
    const to = selected ? '[data-back]' : `[data-device="${was}"]`
    panel.current?.querySelector<HTMLElement>(to)?.focus()
  }, [selected])
  const own = scene.devices.find((d) => d.id === selected)
  const problems = looked
    ? toldToPeople(
        looked.found,
        planned.files.map((f) => f.format),
        (id) => {
          const d = scene.devices.find((d) => d.id === id)
          return d ? calledIn(d) : id.replace(/-/g, ' ')
        },
      )
    : []
  return (
    <div ref={panel}>
      {own ? <OneDevice key={own.id} own={own} standing={standing} {...shown} /> : <WholeScene {...shown} />}
      <div role="status" aria-label="Position notes" className="space-y-1 px-2.5">
        {problems.map((p) => (
          <p key={p} className="text-[11px] text-warn">
            {p}
          </p>
        ))}
      </div>
      <Notes planned={planned} />
    </div>
  )
}

function WholeScene({ scene, planned, doc, change, onSelect }: Shown) {
  return (
    <>
      <Look film={scene} planned={planned} doc={doc} change={change} />
      <Section title="Devices">
        {/* As they are drawn: a folding phone is on the slot of the screen that is on. */}
        {planned.job.film.devices.map((d) => {
          const asset = planned.media[d.slot]
          return (
            <button
              key={d.id}
              type="button"
              data-device={d.id}
              data-slot={d.slot}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-head p-1.5 text-left text-xs hover:bg-control"
              onClick={() => onSelect(d.id)}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded bg-sunk">
                {asset && <Thumb asset={asset} className="size-10" />}
              </span>
              <span className="min-w-0 grow">
                <b className="block font-medium">{capital(calledIn(d))}</b>
                <span className="block truncate text-[11px] text-dim">{asset?.name ?? 'Empty'}</span>
              </span>
              <Icon name="next" className="size-4 shrink-0 text-dim" />
            </button>
          )
        })}
        <p className="text-[11px] text-dim">
          Select a device here or on the picture to move and turn it, or to change its screenshot.
        </p>
      </Section>
    </>
  )
}

function OneDevice({
  own,
  at,
  scene,
  planned,
  doc,
  change,
  standing,
  onSelect,
}: Shown & { own: Film['devices'][number]; standing: Standing | undefined }) {
  const onFold = useFolding(at)
  const { id } = own
  const drawn = planned.job.film.devices.find((d) => d.id === id)!
  const hinge = planned.hinges[id]

  const stand = standing?.of(id)
  // How far it is open, and how far it is as it comes.
  const whole = useStore((s) => s.product)!
  const first = comesAs(whole, at).made as Film
  const homeOf = (id: string) => {
    const d = first.devices.find((d) => d.id === id)
    return d && hingeOf(d.device, d.fold)
  }
  const [fold, home] = [hinge?.now, homeOf(id)]
  const layouts = [scene, (twinOf(scene) as Film | undefined) ?? []].flat()
  const reset = () => {
    standing?.stop()
    const step = newGesture()
    // First to the layout that it comes in.
    if (home !== undefined && fold !== home) onFold(id, home, step)
    const others = Object.entries(planned.hinges).filter(([other]) => other !== id)
    // Unless another phone keeps the picture in the other one, where this one is not as it comes by itself.
    const isHeld = others.some(([, { now }]) => now > OPENS) && home !== undefined && home <= OPENS
    const areHome = others.every(([other, { now }]) => now === homeOf(other))
    change((d) => {
      const next = asItCame(d, layouts, id, isHeld ? home : undefined)
      return areHome ? withoutAngles(next, layouts) : next
    }, step)
  }
  return (
    <>
      <div className="flex items-center gap-2 border-b border-edge py-1 pr-1 pl-2.5">
        <h2 className="min-w-0 grow truncate text-sm font-semibold">
          {capital(calledIn(own))}
          <span className="block truncate text-[11px] font-normal text-dim">{DEVICES[shutOf(drawn.device)].name}</span>
        </h2>
        <button
          type="button"
          data-back
          className="ico"
          aria-label="Back to the scene"
          title="Back to the scene (Escape)"
          onClick={() => onSelect(undefined)}
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {bothBy(drawn.slot).map((slot) => (
        <OneScreen key={slot} slot={slot} drawn={drawn} scene={scene} planned={planned} doc={doc} change={change} />
      ))}
      <Hinge at={at} hinges={hinge ? { [id]: hinge } : {}} />
      {standing && stand && (
        <Section title="Position">
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              name="Turn"
              unit="°"
              value={stand.turn}
              min={stand.turns[0]}
              max={stand.turns[1]}
              onChange={(v) => standing.turn(id, v)}
            />
            {canLean(own) && (
              <NumberField
                name="Lean back"
                unit="°"
                value={stand.lean ?? 0}
                min={stand.leans[0]}
                max={stand.leans[1]}
                onChange={(v) => standing.lean(id, v)}
              />
            )}
            <NumberField
              name="Sideways"
              unit="cm"
              step={0.5}
              value={stand.right * 10}
              onChange={(v) => standing.go(id, { right: v / 10, near: stand.near }, false)}
            />
            <NumberField
              name="Forward"
              unit="cm"
              step={0.5}
              value={stand.near * 10}
              onChange={(v) => standing.go(id, { right: stand.right, near: v / 10 }, false)}
            />
          </div>
        </Section>
      )}
      <div className="p-2.5 pt-0">
        <button
          type="button"
          className="btn w-full"
          disabled={!isOwn(doc, layouts, id) && fold === home}
          onClick={reset}
        >
          Reset this device
        </button>
      </div>
    </>
  )
}

/** What is on a device's screen, or on one of the two of a folding phone. */
function OneScreen({
  slot,
  drawn,
  scene,
  planned,
  doc,
  change,
}: Pick<Shown, 'scene' | 'planned' | 'doc' | 'change'> & { slot: string; drawn: Film['devices'][number] }) {
  const { product } = useHere()
  const captures = product.assets.filter((a) => a.kind !== 'logo')
  const place = placeOfSlot(scene, doc, slot)
  const [key, side, isOn] = [onScreen(scene, slot), sideOf(slot), slot === drawn.slot]
  const asset = isOn ? planned.media[slot] : planned.behind[slot]
  const name = side ? `${side === 'cover' ? 'Outer' : 'Inner'} screen` : 'Screen'
  /** null leaves the screen empty, undefined fills it automatically. */
  const assign = (id: string | undefined) =>
    change((d) => {
      const { [key]: _, ...rest } = d.slots
      return { ...d, slots: id === undefined ? rest : { ...rest, [key]: id } }
    })
  return (
    <section aria-label={name} data-slot={slot} className="space-y-2 p-2.5 not-first-of-type:pt-0">
      <p className="truncate text-[11px] text-dim">
        {side && <b className={`font-medium ${isOn ? 'text-text' : ''}`}>{name} · </b>}
        {asset ? `${isOn ? 'Shows' : 'Will show'} ${asset.name}` : 'Empty'}
      </p>
      <Picker
        assets={captures.filter((a) => mayBeOn(product, a, place))}
        all={captures}
        used={asset?.id}
        device={side ? deviceBy(drawn.device, side) : drawn.device}
        both={!!side}
        automatic={{ on: !(key in doc.slots), pick: () => assign(undefined) }}
        onPick={assign}
      />
      {isOn && asset && isVideo(asset) && (
        <StartsAt
          second={planned.job.starts[slot] ?? 0}
          onChange={(at) => change((d) => ({ ...d, starts: { ...d.starts, [key]: { asset: asset.id, at } } }), key)}
        />
      )}
    </section>
  )
}
