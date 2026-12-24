/** The one list of mockups: those in real light and the simple ones. */
import {
  emptyDocument,
  filmOnDevice,
  listScenes,
  madeForDevice,
  mockupOnDevice,
  onePerPair,
  type PlannedScene,
  plan,
  planFilm,
  studioDocument,
  templatesOf,
  withStudioDocument,
} from '@storelit/core'
import type { Film } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import type { KitDocument } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { type ReactNode, useCallback, useMemo, useRef } from 'react'
import { editDocument, useStore } from '../store'
import { canStage } from '../worker/film'
import type { Drawn } from '../worker/render.worker'
import { DevicePicker } from './Devices'
import { Picture, Spinner } from './Frame'
import { Section } from './parts'
import type { Drawing } from './Realistic'
import { FilmCard, useCards } from './Staged'
import { usePreviews } from './usePreviews'

const CARD = 204
const NONE: Template[] = []

export function TemplateCard({
  name,
  scenes,
  chosen,
  disabled = false,
  drawn,
  waits,
  widthOf,
  onClick,
}: {
  name: string
  scenes: PlannedScene[]
  chosen: boolean
  disabled?: boolean
  drawn(scene: PlannedScene): Drawn | undefined
  waits(scene: PlannedScene): boolean
  widthOf(scene: PlannedScene): number
  onClick(): void
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      disabled={disabled}
      onClick={onClick}
      className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-[#4a4a4a]"
    >
      <b className="mb-1.5 block text-xs">{name}</b>
      <span className="relative flex flex-wrap gap-0.5">
        {scenes.some(waits) && <Spinner />}
        {scenes.flatMap((s) =>
          s.frames.map((frame) => {
            const bitmap = drawn(s)?.frames[frame.index]
            const width = widthOf(s)
            return bitmap ? (
              <Picture key={frame.id} bitmap={bitmap} width={width} />
            ) : (
              <span
                key={frame.id}
                className="block bg-control"
                style={{ width, height: (width * s.job.frame.height) / s.job.frame.width }}
              />
            )
          }),
        )}
      </span>
    </button>
  )
}

/**
 * Lives above both kinds of mockup, so that going from one to the other draws no card again and keeps the list where it
 * was. `drawn` says whether every card in real light has its picture.
 */
export function useMockupList({
  scene,
  mine,
  drawing,
  exporting,
}: {
  /** The one on show, where that is in real light. */
  scene: Film | undefined
  /** The user's own scenes. */
  mine: Film[]
  drawing: Drawing
  exporting: boolean
}): { list: ReactNode; drawn: boolean } {
  const product = useStore((s) => s.product)!
  const { update } = useStore.getState()

  const own = useStore((s) => s.mine) ?? NONE
  const templates = useMemo(() => templatesOf(product, MOCKUPS, own), [product, own])
  const stored = product.documents[MOCKUPS.id]
  const chosen = scene ? undefined : (templates.find((t) => t.id === stored?.templateId) ?? templates[0])
  const device = useStore((s) => s.device)
  /** A simple mockup's document with the device that the list is for. */
  const simpleOn = (t: Template, d: KitDocument) => (device ? mockupOnDevice(product, MOCKUPS, t, d, device) : d)
  const simple = useMemo(
    () =>
      onePerPair(
        (device
          ? [
              ...madeForDevice(
                templates.filter((t) => !own.includes(t)),
                (t) => t,
                device,
              ),
              ...own,
            ]
          : templates
        ).map((t) => {
          const doc = stored ?? emptyDocument(t.id)
          const as = device && t.id !== chosen?.id ? mockupOnDevice(product, MOCKUPS, t, doc, device) : doc
          return { t, scenes: plan(product, MOCKUPS, t, as).artifacts[0]!.scenes }
        }),
        ({ t }) => t,
        chosen?.id,
        ({ scenes }) => scenes.some((s) => s.frames.some((f) => f.missing)),
      ),
    [product, templates, own, stored, chosen?.id, device],
  )
  const keyOf = (t: Template, s: PlannedScene) => `thumb/${t.id}/${s.job.key}`
  const width = Math.round(CARD * Math.min(2, devicePixelRatio))
  const { drawn, waits } = usePreviews(
    simple.flatMap(({ t, scenes }) => scenes.map((s) => ({ key: keyOf(t, s), job: s.job, width }))),
  )

  const listed = useMemo(() => {
    const all = listScenes(product, mine)
    const ours = all.filter(({ film }) => !mine.includes(film))
    return onePerPair(
      device
        ? [...madeForDevice(ours, ({ film }) => film, device), ...all.filter(({ film }) => mine.includes(film))]
        : all,
      ({ film }) => film,
      scene?.id,
      ({ missing }) => !!missing,
    )
  }, [product, mine, scene?.id, device])
  const list = useMemo(() => listed.map(({ film }) => film), [listed])
  const document = useMemo(() => {
    const doc = studioDocument(product)
    return device ? list.reduce((d, f) => (f.id === scene?.id ? d : filmOnDevice(product, f, d, device)), doc) : doc
  }, [product, list, device, scene?.id])
  // What is on show comes first. Its real light can take turns with the cards.
  const held = exporting || !canStage() || drawing === 'quick'
  const cards = useCards(list, document, held, !!drawing)

  const at = useRef(0)
  /** Each kind of mockup has a page of its own around the list. The list goes on where it was, with the choice in sight. */
  const keepPlace = useCallback((here: HTMLElement | null) => {
    const box = here?.closest('aside')
    if (!here || !box) return
    box.scrollTop = at.current
    here.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
    return () => {
      at.current = box.scrollTop
    }
  }, [])

  const real = ({ film }: (typeof listed)[number]) => (
    <FilmCard
      key={film.id}
      film={film}
      card={cards.get(film.id)}
      missing={planFilm(product, film, document).missing}
      chosen={film.id === scene?.id}
      disabled={exporting}
      onClick={() => {
        const same = film.id === scene?.id
        const now = studioDocument(product)
        // The one on show may still be on another device than the list.
        if (same && (!device || filmOnDevice(product, film, now, device) === now)) return
        update((p) => {
          const doc = studioDocument(p)
          return withStudioDocument(p, { ...(device ? filmOnDevice(p, film, doc, device) : doc), filmId: film.id })
        })
      }}
    />
  )
  const plain = ({ t, scenes }: (typeof simple)[number]) => (
    <TemplateCard
      key={t.id}
      name={t.name}
      scenes={scenes}
      chosen={t.id === chosen?.id}
      disabled={exporting}
      drawn={(s) => drawn[keyOf(t, s)]}
      waits={(s) => waits(keyOf(t, s))}
      widthOf={() => CARD}
      onClick={() => {
        if (t.id !== chosen?.id || device)
          editDocument(MOCKUPS.id, t.id, (d) => ({ ...simpleOn(t, d), templateId: t.id }))
      }}
    />
  )
  const [mySimple, simpleOnes] = [simple.filter(({ t }) => own.includes(t)), simple.filter(({ t }) => !own.includes(t))]
  return {
    drawn: !canStage() || list.every((f) => cards.has(f.id)),
    list: (
      <div ref={keepPlace}>
        <DevicePicker
          shown={scene ?? chosen!}
          onPick={(id) =>
            scene
              ? update((p) => withStudioDocument(p, filmOnDevice(p, scene, studioDocument(p), id)))
              : editDocument(MOCKUPS.id, chosen!.id, (d) => mockupOnDevice(product, MOCKUPS, chosen!, d, id))
          }
        />
        {(canStage() ? mine.length : 0) + mySimple.length > 0 && (
          <Section title="My mockups">
            {canStage() && listed.filter(({ film }) => mine.includes(film)).map(real)}
            {mySimple.map(plain)}
          </Section>
        )}
        {(!canStage() || listed.some(({ film }) => !mine.includes(film))) && (
          <Section title="Realistic">
            {canStage() ? (
              listed.filter(({ film }) => !mine.includes(film)).map(real)
            ) : (
              <p className="text-[11px] text-dim">
                These need WebGL, which this browser does not offer on this computer.
              </p>
            )}
          </Section>
        )}
        {simpleOnes.length > 0 && <Section title="Simple">{simpleOnes.map(plain)}</Section>}
      </div>
    ),
  }
}
