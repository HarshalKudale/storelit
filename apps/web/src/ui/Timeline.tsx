/**
 * The rows below a film. They line up with the time: when each scene is, what is on every screen in it, and how the
 * camera and the devices move.
 */
import type { End, Row, SceneShown, Screen, Span } from '@storelit/core'
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { newGesture } from '../store'
import { Icon } from './Icon'
import { capital } from './parts'
import { Thumb } from './Thumb'

/** A device in a scene of a film, or `camera`. */
export interface Place {
  scene: string
  device: string
}
export const sceneName = (id: string) => capital(id.replace(/-/g, ' '))
/** Pixels that a finger needs for one screen, and what the row of screens may not get narrower than. */
const LEAST = 36
const NARROW = 220
/** How wide the time has to be for every screen of these scenes to be hit. */
export const railOf = (scenes: readonly SceneShown[]) => {
  const all = scenes.reduce((n, s) => n + s.seconds, 0)
  return Math.ceil(
    Math.max(NARROW, ...scenes.map((s) => (s.seconds ? (s.screens.length * LEAST * all) / s.seconds : 0))),
  )
}

/** The time itself, which is also what one drags to see another moment, and the rows that belong to it. */
export function Lanes({
  frame,
  frames,
  held,
  rail,
  onMove,
  children,
}: {
  frame: number
  frames: number
  held: boolean
  rail: number
  onMove(frame: number): void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const part = frame / Math.max(1, frames - 1)
  // Where the rows are wider than the window, the moment on show stays in sight.
  useEffect(() => {
    const on = box.current
    const time = on?.querySelector<HTMLElement>('.rail')
    if (!on || !time || on.scrollWidth <= on.clientWidth) return
    const [at, tags] = [time.offsetLeft + part * time.offsetWidth, time.offsetLeft]
    if (at - tags < on.scrollLeft + 8 || at > on.scrollLeft + on.clientWidth - 24)
      on.scrollLeft = at - tags - (on.clientWidth - tags) / 3
  }, [part])
  return (
    <div ref={box} className="lanes" style={{ '--rail': `${rail}px`, '--at': `${part * 100}%` } as CSSProperties}>
      <div className="lane">
        <span className="tag" />
        <div className="rail h-5">
          <input
            type="range"
            aria-label="Time"
            className="scrub"
            min={0}
            max={frames - 1}
            value={frame}
            disabled={held}
            onChange={(e) => onMove(Number(e.target.value))}
          />
        </div>
      </div>
      {children}
    </div>
  )
}

/** Scenes and screens of a film. */
export function Timeline({
  scenes,
  selected,
  held,
  nameOf,
  onGo,
  onSelect,
}: {
  scenes: SceneShown[]
  selected: Place | undefined
  held: boolean
  /** What people call a device, and the side of it that is meant. */
  nameOf(screen: Pick<Screen, 'device' | 'side'>): string
  /** Shows the film at a second. */
  onGo(second: number): void
  onSelect(screen: Screen): void
}) {
  const all = scenes.reduce((n, s) => n + s.seconds, 0)
  const [shown, left] = [scenes.filter((s) => s.seconds), scenes.filter((s) => !s.seconds && s.screens.length)]
  const over = ({ at, seconds }: SceneShown): CSSProperties => ({
    left: `${(at / all) * 100}%`,
    width: `${(seconds / all) * 100}%`,
  })
  const cell = (s: Screen, isLeft = false) => {
    const name = `${nameOf(s)} in ${sceneName(s.scene)}`
    const what = s.asset?.name ?? (isLeft ? 'left out' : 'empty')
    const own = s.by === 'scene' && !!s.asset
    return (
      <button
        key={`${s.device}/${s.side ?? ''}`}
        type="button"
        data-slot={s.slot}
        className="cell"
        aria-pressed={selected?.scene === s.scene && selected.device === s.device}
        aria-label={`${name}: ${what}${own ? ', chosen for this scene' : ''}`}
        title={`${name}: ${what}${own ? ' (chosen for this scene)' : ''}`}
        disabled={held}
        onClick={() => onSelect(s)}
      >
        {s.asset ? (
          <>
            <Thumb asset={s.asset} className="h-9 max-w-full min-w-0 rounded-[3px]" />
            <span className="cell-name">{s.asset.name}</span>
            {own && <i aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-pick" />}
          </>
        ) : (
          <Icon name="plus" className="size-4 text-dim" />
        )}
      </button>
    )
  }
  return (
    <>
      <section className="lane" aria-label="Scenes">
        <span className="tag" aria-hidden="true">
          Scenes
        </span>
        <div className="rail h-6">
          {shown.map((s) => (
            <button
              key={s.id}
              type="button"
              className="scene"
              style={over(s)}
              disabled={held}
              title={`${sceneName(s.id)}, ${s.seconds} s`}
              onClick={() => onGo(s.at)}
            >
              <span className="block truncate">{sceneName(s.id)}</span>
            </button>
          ))}
        </div>
        {left.length > 0 && <span className="self-center px-1.5 text-[11px] text-dim">Left out</span>}
      </section>
      <section className="lane" aria-label="Screens">
        <span className="tag" aria-hidden="true">
          Screens
        </span>
        <div className="rail h-12">
          {shown.map((s) => (
            <div key={s.id} className="cells" style={over(s)}>
              {s.screens.map((x) => cell(x))}
            </div>
          ))}
        </div>
        {left.length > 0 && (
          <div className="flex gap-0.5 px-1.5 py-0.5">
            {left.map((s) => (
              <div key={s.id} className="flex w-9">
                {s.screens.map((x) => cell(x, true))}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/** What the words of a scene are. */
export interface Told {
  scene: string
  at: number
  seconds: number
  text: string
}
/** Pixels that a hand may tremble before it moves a keyframe. */
const STILL = 3
/** Seconds that the arrow keys move one, and with Shift. */
const [STEP, STEPS] = [0.1, 0.5]

/** The camera, every device and the words, each with what it does in every scene. */
export function Movements({
  rows,
  told,
  all,
  picked,
  held,
  nameOf,
  onPick,
  onTime,
  onShow,
  onWords,
}: {
  rows: Row[]
  told: Told[]
  /** Seconds of the whole film. */
  all: number
  picked: (Place & { end: End }) | undefined
  held: boolean
  /** What people call the camera or a device. */
  nameOf(what: string): string
  onPick(span: Span, end: End): void
  /** Puts one end of a movement at a second of its scene. */
  onTime(span: Span, end: End, second: number, merge: string): void
  /** Puts a device into a scene that it is not in. */
  onShow(span: Span): void
  onWords(scene: string): void
}) {
  const over = (from: number, seconds: number): CSSProperties => ({
    left: `${(from / all) * 100}%`,
    // Bars side by side are told apart.
    width: `calc(${(seconds / all) * 100}% - 2px)`,
  })
  /** The part of a scene in which something moves: wide enough for a hand to tell its two ends apart, within the scene. */
  const during = ({ at, seconds, start, end }: Span): CSSProperties => ({
    left: `min(${((at + start * seconds) / all) * 100}%, calc(${((at + seconds) / all) * 100}% - ${LEAST}px))`,
    width: `max(calc(${(((end - start) * seconds) / all) * 100}% - 2px), ${LEAST - 2}px)`,
  })
  return (
    <>
      {rows.map(({ what, spans }) => (
        <section key={what} className="lane" aria-label={`${nameOf(what)} movements`}>
          <span className="tag" aria-hidden="true">
            <span className="truncate">{nameOf(what)}</span>
          </span>
          <div className="rail h-7">
            {spans.map((span) => {
              const { scene, at, seconds, nth } = span
              const where = `${nameOf(what)} in ${sceneName(scene)}`
              if (!span.isThere)
                return (
                  <button
                    key={scene}
                    type="button"
                    className="away"
                    style={over(at, seconds)}
                    disabled={held}
                    aria-label={`Show ${nameOf(what).toLowerCase()} in ${sceneName(scene)}`}
                    title={`Show ${nameOf(what).toLowerCase()} in ${sceneName(scene)}`}
                    onClick={() => onShow(span)}
                  >
                    <Icon name="plus" className="size-3" />
                  </button>
                )
              const isPicked = picked?.scene === scene && picked.device === what
              const does = span.does.length ? span.does.join(', ') : 'Moves'
              const pick = (end: End) => () => onPick(span, end)
              const key = (end: End) => (
                <Keyframe
                  key={end}
                  {...{ span, end, all, held }}
                  name={span.moves ? `${where}, ${end}` : where}
                  does={span.moves ? does : 'Stands still'}
                  pressed={isPicked && picked.end === end}
                  onPick={pick(end)}
                  onTime={(second, merge) => onTime(span, end, second, merge)}
                />
              )
              if (!span.moves)
                return (
                  <div key={scene} className="still" data-picked={isPicked || undefined} style={over(at, seconds)}>
                    {/* The keyframe itself does the same, also by the keyboard. */}
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      className="absolute inset-0 cursor-pointer disabled:cursor-default"
                      disabled={held}
                      onClick={pick('start')}
                    />
                    {span.by.start.nth === nth && key('start')}
                  </div>
                )
              return (
                <div key={scene} className="move" data-picked={isPicked || undefined} style={during(span)}>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    title={`${where}: ${does}`}
                    className="absolute inset-0 cursor-pointer px-5 disabled:cursor-default"
                    disabled={held}
                    onClick={(e) => {
                      const { left, width } = e.currentTarget.getBoundingClientRect()
                      onPick(span, e.clientX > left + width / 2 ? 'end' : 'start')
                    }}
                  >
                    <span className="block truncate">{does}</span>
                  </button>
                  {key('start')}
                  {key('end')}
                </div>
              )
            })}
          </div>
        </section>
      ))}
      {told.length > 0 && (
        <section className="lane" aria-label="Words in time">
          <span className="tag" aria-hidden="true">
            Words
          </span>
          <div className="rail h-7">
            {told.map(({ scene, at, seconds, text }) => (
              <button
                key={scene}
                type="button"
                className="said"
                style={over(at, seconds)}
                disabled={held}
                aria-label={`Words in ${sceneName(scene)}: ${text || 'none'}`}
                title={text || 'No words'}
                onClick={() => onWords(scene)}
              >
                <span className="block truncate">{text || 'None'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

/** One end of a movement. It is dragged along the time, and a click selects it. */
function Keyframe({
  span,
  end,
  all,
  held,
  name,
  does,
  pressed,
  onPick,
  onTime,
}: {
  span: Span
  end: End
  all: number
  held: boolean
  name: string
  does: string
  pressed: boolean
  onPick(): void
  onTime(second: number, merge: string): void
}) {
  const hand = useRef<{ x: number; wide: number; from: number; merge: string; moved: boolean }>(undefined)
  /** A click comes after every drag, and is then none. */
  const dragged = useRef(false)
  const { seconds, changed, moves, what } = span
  // The camera goes all through its scene.
  const canSlide = moves && what !== 'camera'
  const second = span[end] * seconds
  return (
    <button
      type="button"
      className="key"
      data-end={moves ? end : undefined}
      data-changed={changed[end] || undefined}
      aria-pressed={pressed}
      aria-label={`${name}: ${does}`}
      aria-description={canSlide ? 'Arrow keys move it in time' : undefined}
      title={`${name}${moves ? `, ${second.toFixed(1)} s` : ''}: ${does}${changed[end] ? ' (changed)' : ''}`}
      style={canSlide ? { cursor: 'ew-resize', touchAction: 'none' } : undefined}
      disabled={held}
      onClick={() => {
        if (!dragged.current) onPick()
        dragged.current = false
      }}
      onKeyDown={(e) => {
        const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (!way || !canSlide) return
        e.preventDefault()
        const by = way * (e.shiftKey ? STEPS : STEP)
        onTime(second + by, `time-${span.scene}-${what}-${end}`)
      }}
      onPointerDown={(e) => {
        dragged.current = false
        if (e.button || !canSlide) return
        const rail = e.currentTarget.closest('.rail')!.getBoundingClientRect()
        e.currentTarget.setPointerCapture(e.pointerId)
        hand.current = { x: e.clientX, wide: rail.width, from: second, merge: newGesture(), moved: false }
      }}
      onPointerMove={(e) => {
        const h = hand.current
        if (!h) return
        const by = e.clientX - h.x
        if (!h.moved && Math.abs(by) < STILL) return
        h.moved = dragged.current = true
        onTime(h.from + (by / h.wide) * all, h.merge)
      }}
      onLostPointerCapture={() => {
        hand.current = undefined
      }}
    >
      <i aria-hidden="true" />
    </button>
  )
}
