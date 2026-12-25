/** The rows below a film. They line up with the time: when each scene is, and what is on every screen in it. */
import type { SceneShown, Screen } from '@storelit/core'
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { Icon } from './Icon'
import { capital } from './parts'
import { Thumb } from './Thumb'

/** One screen of a film: a device in a scene. */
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
  onSelect(place: Place, screen: Screen): void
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
        onClick={() => onSelect(s, s)}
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
