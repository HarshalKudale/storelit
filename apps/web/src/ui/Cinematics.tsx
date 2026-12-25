import {
  addressOf,
  applyChangeAt,
  asDrawn,
  CAMERA,
  type End,
  endAt,
  type FilmChanges,
  filmDocument,
  frameOfEnd,
  nearestEnd,
  planFilm,
  rowsOf,
  type Screen,
  type Span,
  scenesIn,
  stuckInWords,
  withFilmDocument,
  withoutTracing,
  withSeen,
  withTime,
} from '@storelit/core'
import {
  aloneIn,
  calledIn,
  type Film,
  FORMAT_IDS,
  FORMATS,
  type FormatId,
  FPS,
  frameIn,
  framesOf,
  shotAt,
} from '@storelit/films'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, canTrace, filmWorker, supplyFilm } from '../worker/film'
import { CameraHold } from './CameraHold'
import { useDrops } from './Drop'
import { ExportDialog } from './ExportDialog'
import { exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { FilmScreen } from './FilmScreen'
import { FilmThing, type Tab } from './FilmThing'
import { FilmWords } from './FilmWords'
import { Handles } from './Handles'
import { useHere, useOwn } from './here'
import { KeepFilm } from './Keep'
import { type Key, standingOf, useFitted, useHands } from './keyframes'
import { LEAST, Movement } from './Movement'
import { type OnShow, Player } from './Player'
import { Editing, Hinge, Missing, type Open, useKeeping } from './Preset'
import { capital, ExportResult } from './parts'
import { Aimed, Look, Notes, useStageAim } from './Staged'
import type { Standing } from './standing'
import { Movements, railOf, sceneName, Timeline } from './Timeline'

/** What is selected: a device or the camera at one end of a scene, and which of its settings are on show. */
type Picked = Key & { tab: Tab }

/** For a picture on which nothing is selected yet. */
const NOTHING: Standing = {
  of: () => ({ turn: 0, turns: [0, 0], leans: [0, 0], right: 0, near: 0 }),
  turn() {},
  lean() {},
  go() {},
  nudge() {},
  stop() {},
}

/** One film on one device: seen, changed and exported. */
export function Cinematics({ film, ...open }: Open & { film: Film }) {
  const { at, listDrawn, onBusy } = open
  const { product, update } = useHere()
  const { fail } = useStore.getState()
  const mine = useOwn()
  const isMine = mine.films.includes(film)
  const keeping = useKeeping(at)
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
  const doc = useMemo(() => {
    const own = filmDocument(product)
    return able === false ? { ...own, export: withoutTracing('film', own.export!) } : own
  }, [product, able])
  const planned = planFilm(product, film, doc)
  const fitted = useFitted(planned)
  const rows = rowsOf(film, doc, planned, fitted.film)
  const [format, setFormat] = useState<FormatId>('wide')
  const scenes = scenesIn(film, doc, planned)
  /** From the settings to the last file. Nothing else can be done meanwhile, as they need the graphics card. */
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)
  const [drawing, setDrawing] = useState(false)
  const frame = useRef(0)
  const jump = useRef<(second: number) => void>(() => {})
  const [saving, setSaving] = useState(false)
  const change = (patch: (d: FilmChanges) => FilmChanges, merge?: string, saved?: Film) =>
    update((p) => withFilmDocument(p, patch({ ...filmDocument(p), filmId: film.id })), merge, saved)
  const address = addressOf(at)
  // On another preset or device nothing is selected yet.
  const [chosen, setChosen] = useState<{ address: string; place: Picked | undefined }>({ address, place: undefined })
  const picked = chosen.address === address ? chosen.place : undefined
  const setPicked = (place: Picked | undefined) => setChosen({ address, place })
  const scene = picked && scenes.find((s) => s.id === picked.scene)
  const own = scene && planned.job.film.devices.find((d) => d.id === picked.device)
  const spanOf = (what: string, scene: string) =>
    rows.find((r) => r.what === what)?.spans.find((s) => s.scene === scene)
  const isSeen = scene?.screens.some((s) => s.device === own?.id)
  const span = picked && spanOf(picked.device, picked.scene)
  const selected = picked && (isSeen || span?.isThere) ? picked : undefined
  /** One without a movement has one keyframe, which is that of its start. */
  const end: End = selected && span?.moves ? selected.end : 'start'
  /** What is there to change of what is selected. The camera has no screen, and a scene that is left out no movement. */
  const tabs = ([isSeen && 'screen', span?.isThere && 'movement'] as const).filter((t) => !!t)
  const tab = selected && tabs.includes(selected.tab) ? selected.tab : tabs[0]
  const close = useRef(() => {})
  close.current = () => {
    // What had the keyboard goes with the panel, so it is given back to where that came from.
    const { activeElement } = document
    if (activeElement === document.body || activeElement?.closest('.insp'))
      document
        .querySelector<HTMLElement>(tab === 'movement' ? '.key[aria-pressed=true]' : '.cell[aria-pressed=true]')
        ?.focus()
    setPicked(undefined)
  }
  /** Something a hand holds on the picture. */
  const [holding, setHolding] = useState(false)
  const hands = useHands({
    ...{ product, film, doc, planned, end, format, change },
    shown: fitted.film,
    span: selected && span?.isThere ? span : undefined,
  })
  const nameOf = (what: string) => {
    const device = planned.job.film.devices.find((d) => d.id === what)
    return device ? capital(calledIn(device)) : 'Camera'
  }
  const moment = selected ? `${film.id}-${selected.scene}-${end}` : ''
  /** Selects one end of a movement, and shows it. */
  const take = (span: Span, end: End, tab: Tab = 'movement') => {
    setPicked({ scene: span.scene, device: span.what, end, tab })
    if (!endAt(planned.job.film, span, frame.current, end)) jump.current(frameOfEnd(planned.job.film, span, end) / FPS)
  }
  /** Opens a folding phone at one end of a movement, or for a whole scene. The layout follows from how far all are open. */
  const fold = (to: number, merge?: string) => {
    if (!selected || !span) return
    const keys = { [span.moves ? `${span.scene}.${end}` : span.scene]: { [span.what]: { fold: Math.round(to) } } }
    try {
      useStore.getState().update((p) => applyChangeAt(p, at, { keys }, mine), merge)
    } catch (e) {
      fail(e)
    }
  }
  /** Puts a device into a scene, if there is room for it as it stands there. */
  async function bringIn({ scene, what, nth }: Span) {
    try {
      const next = planFilm(product, film, withSeen(film, doc, scene, what, true))
      await supplyFilm(product, next)
      const { stuck } = await filmWorker().fit(next.job)
      const own = stuck.filter((s) => s.what === what || s.other === what)
      if (own.length) {
        const names = next.places.map((p) => `“${sceneName(p)}”`)
        return fail(new Error(stuckInWords(names, own).join(' ')))
      }
      change((d) => withSeen(film, d, scene, what, true))
      setPicked({ scene, device: what, end: 'start', tab: 'movement' })
      jump.current(frameIn(next.job.film, nth, 0) / FPS)
    } catch (e) {
      fail(e)
    }
  }
  // A scene that comes in is shown at once.
  const isIn = !!scene?.seconds
  const was = useRef({ scene: '', isIn })
  useEffect(() => {
    if (scene && isIn && was.current.scene === scene.id && !was.current.isIn) jump.current(scene.at + scene.seconds / 2)
    was.current = { scene: scene?.id ?? '', isIn }
  }, [scene, isIn])
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      // First it closes what lies over the page.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(':popover-open, dialog[open]')) return
      close.current()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [selected])
  /** What a file is for that is dropped beside the picture: the selected screen, or else the first one of the scene on show. */
  const nearest = () => {
    const at = frame.current / FPS
    const now = scenes.findLast((s) => s.seconds > 0 && s.at <= at + 1e-6 && s.screens.length)
    const all = (selected ? scene : undefined) ?? now ?? scenes.find((s) => s.screens.length)
    return (all?.screens.find((s) => s.device === selected?.device) ?? all?.screens[0])!.slot
  }
  const { aim, shapesOf } = useStageAim(film, planned, nearest, doc)
  const drops = useDrops({
    aim,
    held: exporting,
    onDrop: (on) => {
      const place = aloneIn(on.slot)
      setPicked(place && { ...place, end: 'start', tab: 'screen' })
    },
  })
  /** Selects a screen, and shows a moment of its scene unless one is on show. */
  const select = ({ scene, device, side }: Screen) => {
    const place = { scene, device }
    setPicked({ ...place, end: 'start', tab: 'screen' })
    const s = scenes.find((x) => x.id === place.scene)!
    const now = frame.current / FPS
    const isTwice = s.screens.filter((x) => x.device === place.device).length > 1
    if (!s.seconds || (!isTwice && now >= s.at && now < s.at + s.seconds)) return
    // A phone that opens there has its outer screen on at first and then the inner one.
    jump.current(s.at + s.seconds * (isTwice ? (side === 'cover' ? 0.1 : 0.9) : 0.5))
  }
  // The list also waits for a drag, or the device under the pointer would be found seconds later.
  const busy = drops.over || holding ? 'quick' : drawing ? 'traced' : undefined
  useEffect(() => onBusy({ drawing: busy, exporting }), [onBusy, busy, exporting])

  /** The words of each scene that has a place for some. */
  const told = planned.places.flatMap((place, nth) => {
    const shot = film.shots.find((s) => s.id === place)
    const { at, seconds } = rows[0]!.spans[nth]!
    const { title, line } = planned.job.say?.[planned.job.film.shots[nth]!.id] ?? {}
    return shot?.words ? [{ scene: place, at, seconds, text: [title, line].filter(Boolean).join(' · ') }] : []
  })
  /** A scene whose words are to be written: the field for them is there once nothing else is selected. */
  const [writing, setWriting] = useState<string>()
  useEffect(() => {
    if (!writing) return
    setWriting(undefined)
    const field = document.querySelector<HTMLElement>(`[data-words="${writing}"] textarea`)
    if (field) field.focus()
    else jump.current(told.find((t) => t.scene === writing)?.at ?? 0)
  })

  async function saveStill() {
    setSaving(true)
    try {
      const now = Math.min(frame.current, framesOf(planned.job.film) - 1)
      setResult(await exportStill(product, planned, format, now, useStore.getState().folder))
    } catch (e) {
      fail(e)
    }
    setSaving(false)
  }

  const ratio = FORMATS[format].width / FORMATS[format].height
  /** What lies over a picture that stands still: where one takes hold of what is in it. */
  const handlesOn = ({ frame, playing, seen }: OnShow) => {
    if (exporting || playing || !seen) return null
    const now = shotAt(planned.job.film, frame / FPS).index
    const isOn = !!selected && !!span?.isThere && tab === 'movement' && endAt(planned.job.film, span, frame, end)
    if (isOn && hands && span.what === CAMERA)
      return (
        <CameraHold key={moment} {...{ hands, ratio, moment }} onHold={setHolding} onLeave={() => close.current()} />
      )
    const { hinge } = (isOn && hands?.posed) || {}
    return (
      <Handles
        key={address}
        scene={planned.job.film}
        marks={seen.marks}
        ratio={ratio}
        selected={isOn ? span.what : undefined}
        chosenFirst
        round={span ? seen.marks.yaw - planned.made.shots[span.nth]!.from.yaw : 0}
        moment={moment}
        onSelect={(id) => {
          if (id === undefined) return close.current()
          const there = rows.find((r) => r.what === id)!.spans[now]!
          if (!isOn || span.what !== id || span.nth !== now) take(there, nearestEnd(planned.job.film, there, frame))
        }}
        standing={hands ? standingOf(hands) : NOTHING}
        hinges={hinge && span ? { [span.what]: hinge } : {}}
        onFold={(_, to, merge) => fold(to, merge ?? `fold-${moment}`)}
        onHold={setHolding}
        unseen={!!drops.over}
      />
    )
  }

  return (
    <Editing
      open={open}
      made={film}
      busy={exporting}
      menu={
        <KeepFilm
          film={film}
          doc={doc}
          own={isMine}
          change={change}
          settled={async () => {
            if (!planned.job.base) return doc
            await supplyFilm(product, planned)
            return asDrawn(film, doc, planned, (await filmWorker().fit(planned.job)).film)
          }}
          {...keeping}
        />
      }
      middle={
        <fieldset className="seg" aria-label="Canvas">
          {FORMAT_IDS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === format}
              disabled={exporting}
              title={`${FORMATS[f].width} × ${FORMATS[f].height}`}
              onClick={() => setFormat(f)}
            >
              <i
                aria-hidden="true"
                className="h-3 rounded-[2.5px] border-[1.5px] border-current"
                style={{ aspectRatio: `${FORMATS[f].width}/${FORMATS[f].height}` }}
              />
              {FORMATS[f].name}
            </button>
          ))}
        </fieldset>
      }
      action={
        <button
          type="button"
          className="btn btn-go ml-1.5 h-9 px-4 text-sm"
          disabled={exporting || !canStage()}
          onClick={() => setExporting(true)}
        >
          Export<span className="max-md:sr-only">&nbsp;film</span>
        </button>
      }
      panel={
        <fieldset disabled={exporting} className="min-w-0">
          {selected && scene && tab ? (
            <FilmThing
              name={nameOf(selected.device)}
              scene={scene.id}
              tabs={tabs}
              tab={tab}
              onTab={(tab) => (span && tab === 'movement' ? take(span, end) : setPicked({ ...selected, tab }))}
              onClose={() => close.current()}
            >
              {tab === 'screen' && own && (
                <FilmScreen key={`${scene.id}/${own.id}`} {...{ film, own, scene, scenes, doc, change }} />
              )}
              {tab === 'movement' && span && hands && (
                <Movement
                  key={`${scene.id}/${span.what}`}
                  {...{ film, doc, planned, fitted, span, end, change }}
                  hands={{
                    ...hands,
                    to(...what) {
                      take(span, end)
                      hands.to(...what)
                    },
                  }}
                  onFold={(to) => {
                    take(span, end)
                    fold(to)
                  }}
                  onEnd={(end) => take(span, end)}
                  only={rows.filter((r) => r.what !== CAMERA && r.spans[span.nth]!.isThere).length < 2}
                />
              )}
            </FilmThing>
          ) : (
            <>
              {planned.job.say && (
                <FilmWords
                  film={film}
                  planned={planned}
                  doc={doc}
                  change={change}
                  show={(second) => jump.current(second)}
                />
              )}
              <Look film={film} planned={planned} doc={doc} change={change} />
              <Hinge at={at} hinges={planned.hinges} />
              <p className="p-2.5 text-[11px] text-dim">
                Click a screen or a keyframe below the picture to change it for that scene, or a device on the picture.
                Files can be dropped on any screen.
              </p>
            </>
          )}
          <Notes planned={planned} />
        </fieldset>
      }
      over={
        <>
          {drops.note}
          {exporting && (
            <ExportDialog
              planned={planned}
              doc={doc}
              able={able}
              format={format}
              at={frame.current}
              change={change}
              onDone={(made) => {
                setExporting(false)
                setResult(made ?? null)
              }}
            />
          )}
          {result && <ExportResult result={result} onClose={() => setResult(null)} />}
        </>
      }
      {...drops.spread}
    >
      {planned.missing && <Missing>This film {planned.missing}.</Missing>}
      {canStage() ? (
        <Player
          planned={planned}
          format={format}
          // A film that ran on would carry the device away from under the file.
          held={exporting || !!drops.over}
          moving={holding}
          mark={(now) => (
            <>
              {handlesOn(now)}
              {drops.over && !exporting && <Aimed shapes={shapesOf(drops.over.slot)} ratio={ratio} />}
            </>
          )}
          onBusy={setDrawing}
          at={frame}
          jump={jump}
          traced={!!able && listDrawn && planned.quality.light === 'traced'}
          rail={railOf(scenes)}
          rows={
            <>
              <Timeline
                scenes={scenes}
                selected={selected}
                held={exporting}
                nameOf={({ device, side }) =>
                  `${nameOf(device)}${side ? `, ${side === 'cover' ? 'outer' : 'inner'} screen,` : ''}`
                }
                onGo={(second) => jump.current(second)}
                onSelect={select}
              />
              <Movements
                rows={rows}
                told={told}
                all={framesOf(planned.job.film) / FPS}
                picked={selected && { ...selected, end }}
                held={exporting}
                nameOf={nameOf}
                onPick={take}
                onTime={(span, end, second, merge) => {
                  const [from, to] = [span.start * span.seconds, span.end * span.seconds]
                  const [least, most] = end === 'start' ? [0, to - LEAST] : [from + LEAST, span.seconds]
                  const part = Math.min(most, Math.max(least, second)) / span.seconds
                  setPicked({ scene: span.scene, device: span.what, end, tab: 'movement' })
                  change((d) => withTime(film, d, planned, span.nth, span.what, end, part), merge)
                  jump.current(frameOfEnd(planned.job.film, { ...span, [end]: part }, end) / FPS)
                }}
                onShow={(span) => void bringIn(span)}
                onWords={(scene) => {
                  setPicked(undefined)
                  setWriting(scene)
                }}
              />
            </>
          }
          tools={
            <button
              type="button"
              className="btn"
              disabled={!!planned.missing || saving || exporting}
              title="Save this moment as a PNG"
              onClick={() => void saveStill()}
            >
              {saving ? 'Saving…' : 'Save Frame'}
            </button>
          }
        />
      ) : (
        <p className="m-auto max-w-md p-6 text-center text-sm text-dim">
          Films need WebGL. This browser does not offer that on this computer. Open the project in another browser.
        </p>
      )}
    </Editing>
  )
}
