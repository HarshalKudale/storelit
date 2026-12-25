/** Where a device or the camera is at one end of what it does in a scene, in numbers, and when and how it gets there. */
import {
  CAMERA,
  type End,
  type FilmChanges,
  type Fitted,
  heldInWords,
  type PlannedFilm,
  type Span,
  timingIn,
  withEase,
  withMovement,
  withoutPose,
  withSeen,
  withTime,
} from '@storelit/core'
import { Ease, type Film } from '@storelit/films'
import type { Hands, Pose } from './keyframes'
import { NumberField } from './parts'
import type { Change } from './Staged'
import { sceneName } from './Timeline'

const NAMES = {
  turn: ['Turn', '°', 1],
  lean: ['Lean back', '°', 1],
  spin: ['Spin', '°', 1],
  right: ['Sideways', 'cm', 0.5],
  near: ['Forward', 'cm', 0.5],
  up: ['Up', 'cm', 0.5],
  fold: ['Opened', '°', 1],
  orbit: ['Orbit', '°', 1],
  height: ['Height', '°', 1],
  zoom: ['Zoom', '%', 1],
  roll: ['Roll', '°', 1],
} as const satisfies Record<keyof Pose, readonly [string, string, number]>
const EASES = {
  linear: 'Steady',
  in: 'Speeds up',
  out: 'Slows down',
  inOut: 'Smooth',
  settle: 'Settles',
} as const satisfies Record<Ease, string>
/** Seconds between the two ends of a movement, at least. */
export const LEAST = 1 / 30
const tenth = (n: number) => Math.round(n * 1000) / 1000

export function Movement({
  film,
  doc,
  planned,
  fitted,
  span,
  end,
  hands,
  onFold,
  onEnd,
  change,
  only,
}: {
  film: Film
  doc: FilmChanges
  planned: PlannedFilm
  fitted: Fitted
  span: Span
  end: End
  hands: Hands
  onFold(fold: number): void
  /** Another keyframe of the same thing. */
  onEnd(end: End): void
  change: Change
  /** Whether it is the only device in the scene. */
  only: boolean
}) {
  const { nth, what, scene, moves, isAdded } = span
  const { places } = planned
  const { is, ranges, hinge } = hands.posed
  const [isCamera, by] = [what === CAMERA, span.by[end]]
  const time = timingIn(film, doc, planned, nth, what)
  const other = by.nth === nth ? undefined : places[by.nth]!
  const held = fitted.held.filter((h) => h.what === what && h.scenes.includes(nth))
  const [least, most] = time
    ? end === 'start'
      ? [0, time.end * span.seconds - LEAST]
      : [time.start * span.seconds + LEAST, span.seconds]
    : [0, 0]
  const field = (part: keyof Pose) => {
    const range = ranges[part]
    if (!range) return null
    const [name, unit, step] = NAMES[part]
    return (
      <NumberField
        key={part}
        name={name}
        unit={unit}
        step={step}
        min={Math.ceil(range[0] * 10) / 10}
        max={Math.floor(range[1] * 10) / 10}
        value={is[part] ?? 0}
        onChange={(v) =>
          part === 'fold' ? onFold(Math.min(range[1], Math.max(range[0], v))) : hands.to({ [part]: v })
        }
      />
    )
  }
  return (
    <section aria-label="Movement" className="space-y-2 p-2.5">
      {moves ? (
        <fieldset className="seg w-full" aria-label="Keyframe">
          {(['start', 'end'] as const).map((e) => (
            <button key={e} type="button" className="grow" aria-pressed={e === end} onClick={() => onEnd(e)}>
              {e === 'start' ? 'Start' : 'End'}
            </button>
          ))}
        </fieldset>
      ) : (
        <p className="text-[11px] text-dim">
          {isCamera ? 'The camera stands' : 'It stands'} still in this scene. Move it for the whole scene, or let it
          move.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">{(Object.keys(NAMES) as (keyof Pose)[]).map(field)}</div>
      {hinge?.lacks && (
        <p className="text-[11px] text-dim">
          The {hinge.least ? 'outer' : 'inner'} screen has nothing to show yet, so it opens no further.
        </p>
      )}
      {other && (
        <p className="text-[11px] text-dim">
          The film goes on from “{sceneName(other)}” without a cut, so this is also how that scene ends.
        </p>
      )}
      <div role="status" aria-label="Movement notes" className="space-y-1">
        {hands.stopped.map((part) => (
          <p key={part} className="text-[11px] text-warn">
            {NAMES[part][0]} goes no further, as something is in the way.
          </p>
        ))}
        {heldInWords(
          places.map((p) => `“${sceneName(p)}”`),
          held,
        ).map((note) => (
          <p key={note} className="text-[11px] text-warn">
            {note}
          </p>
        ))}
      </div>
      {time && (
        <div className="grid grid-cols-2 gap-2">
          {!isCamera && (
            <NumberField
              name={end === 'start' ? 'Starts at' : 'Ends at'}
              unit="s"
              step={0.1}
              min={tenth(least)}
              max={tenth(most)}
              value={time[end] * span.seconds}
              onChange={(v) =>
                change((d) =>
                  withTime(film, d, planned, nth, what, end, Math.min(most, Math.max(least, v)) / span.seconds),
                )
              }
            />
          )}
          <label className="grid gap-1 text-[11px] text-dim">
            Pace
            <select
              className="field h-6.5 py-0.5 text-xs"
              value={time.ease}
              onChange={(e) => change((d) => withEase(film, d, planned, nth, what, Ease.parse(e.target.value)))}
            >
              {Object.entries(EASES).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="grid gap-1.5">
        {!moves && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              change((d) => withMovement(film, d, planned, nth, what))
              onEnd('end')
            }}
          >
            Add Movement
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={!span.changed[end] || (isAdded && end === 'end')}
          onClick={() => change((d) => withoutPose(film, d, planned, nth, what, end))}
        >
          Reset {moves ? (end === 'start' ? 'Start' : 'End') : 'Position'}
        </button>
        {isAdded && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              change((d) => withoutPose(film, d, planned, nth, what, 'end'))
              onEnd('start')
            }}
          >
            Remove Movement
          </button>
        )}
        {!isCamera && (
          <button
            type="button"
            className="btn"
            disabled={only}
            title={only ? 'One device stays in every scene' : undefined}
            onClick={() => change((d) => withSeen(film, d, scene, what, false))}
          >
            Take Out of This Scene
          </button>
        )}
      </div>
      {isCamera && (
        <p className="text-[11px] text-dim">
          The three canvases change together, each from how its own picture is framed. Drag the picture to go round, and
          scroll to zoom.
        </p>
      )}
    </section>
  )
}
