/** The one list of mockups: those in real light and the simple ones. */
import {
  categoryFor,
  emptyDocument,
  listScenes,
  onePerPair,
  type PlannedScene,
  plan,
  studioDocument,
  templatesOf,
  withStudioDocument,
} from '@storelit/core'
import type { Film } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import type { Template } from '@storelit/templates'
import { type ReactNode, useCallback, useMemo, useRef } from 'react'
import { editDocument, useStore } from '../store'
import { canStage } from '../worker/film'
import type { Drawn } from '../worker/render.worker'
import { Picture, Spinner } from './Frame'
import { ByCategory, Section } from './parts'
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
  const simple = useMemo(
    () =>
      onePerPair(
        templates.map((t) => ({
          t,
          scenes: plan(product, MOCKUPS, t, stored ?? emptyDocument(t.id)).artifacts[0]!.scenes,
        })),
        ({ t }) => t,
        chosen?.id,
        ({ scenes }) => scenes.some((s) => s.frames.some((f) => f.missing)),
      ),
    [product, templates, stored, chosen?.id],
  )
  const keyOf = (t: Template, s: PlannedScene) => `thumb/${t.id}/${s.job.key}`
  const width = Math.round(CARD * Math.min(2, devicePixelRatio))
  const { drawn, waits } = usePreviews(
    simple.flatMap(({ t, scenes }) => scenes.map((s) => ({ key: keyOf(t, s), job: s.job, width }))),
  )

  const listed = useMemo(
    () =>
      onePerPair(
        listScenes(product, mine),
        ({ film }) => film,
        scene?.id,
        ({ missing }) => !!missing,
      ),
    [product, mine, scene?.id],
  )
  const list = useMemo(() => listed.map(({ film }) => film), [listed])
  const document = useMemo(() => studioDocument(product), [product])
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

  const real = ({ film, missing }: (typeof listed)[number]) => (
    <FilmCard
      key={film.id}
      film={film}
      card={cards.get(film.id)}
      missing={missing}
      chosen={film.id === scene?.id}
      disabled={exporting}
      onClick={() => {
        if (film.id !== scene?.id) update((p) => withStudioDocument(p, { ...studioDocument(p), filmId: film.id }))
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
        if (t.id !== chosen?.id) editDocument(MOCKUPS.id, t.id, (d) => ({ ...d, templateId: t.id }))
      }}
    />
  )
  const [mySimple, simpleOnes] = [simple.filter(({ t }) => own.includes(t)), simple.filter(({ t }) => !own.includes(t))]
  return {
    drawn: !canStage() || list.every((f) => cards.has(f.id)),
    list: (
      <div ref={keepPlace}>
        {(canStage() ? mine.length : 0) + mySimple.length > 0 && (
          <Section title="My mockups">
            {canStage() && listed.filter(({ film }) => mine.includes(film)).map(real)}
            {mySimple.map(plain)}
          </Section>
        )}
        <Section title="Realistic">
          {canStage() ? (
            <ByCategory list={listed.filter(({ film }) => !mine.includes(film))} of={({ film }) => categoryFor(film)}>
              {real}
            </ByCategory>
          ) : (
            <p className="text-[11px] text-dim">
              These need WebGL, which this browser does not offer on this computer.
            </p>
          )}
        </Section>
        <Section title="Simple">
          <ByCategory list={simpleOnes} of={({ t }) => categoryFor(t)}>
            {plain}
          </ByCategory>
        </Section>
      </div>
    ),
  }
}
