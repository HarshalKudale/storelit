/** Turns, leans and moves the devices of a realistic mockup, and says what that does to the picture. */
import { type FilmChanges, inFilm, type Looked, type PlannedFilm, toldToPeople } from '@storelit/core'
import { bothMoved, canLean, type Film, type Moved, NOT_MOVED } from '@storelit/films'
import { Section, Slider } from './parts'
import type { Change } from './Staged'

/** Steps of 2 mm. One unit is ten centimetres. */
const STEP = 0.02
/** Until it is known how much room there is, and nothing can be moved yet. */
const ANY = [-3, 3] as const
const within = (value: number, [least, most]: readonly [number, number]) => Math.min(most, Math.max(least, value))
const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
/** Both ends as whole steps, so that the place it has in the scene can be reached. Where there is no room, it stays put. */
function ends([least, most]: readonly [number, number], now: number) {
  const [min, max] = [tidy(Math.ceil(least / STEP - 1e-6) * STEP), tidy(Math.floor(most / STEP + 1e-6) * STEP)]
  return min < max ? { min, max } : { min: now, max: now }
}
const cm = (value: number) => `${(value * 10).toFixed(1)} cm`

export function Position({
  scene,
  planned,
  doc,
  looked,
  current,
  change,
}: {
  scene: Film
  planned: PlannedFilm
  doc: FilmChanges
  /** What was measured last in this scene. */
  looked: Looked | undefined
  /** Whether that is about the picture as it is now. */
  current: boolean
  change: Change
}) {
  const from = scene.shots[0]!.from.yaw
  const problems =
    looked && current
      ? toldToPeople(
          looked.found,
          planned.files.map((f) => f.format),
        )
      : []
  return (
    <Section title="Position">
      {scene.devices.map((d) => {
        const own = d.moved ?? NOT_MOVED
        const asked = planned.job.film.devices.find((x) => x.id === d.id)!.moved ?? NOT_MOVED
        const room = looked?.room[d.id]
        const [across, along] = [room?.across ?? ANY, room?.along ?? ANY]
        // Where it really stands. What it stands on may have stopped it.
        const now: Moved = {
          ...asked,
          right: tidy(room && current ? room.right : within(asked.right, across)),
          near: tidy(room && current ? room.near : within(asked.near, along)),
        }
        const key = inFilm(scene, d.id)
        const set = (part: Partial<Moved>) => {
          // A turn may push it back onto what it stands on. Turning back brings it to where it was.
          const to = { ...('right' in part || 'near' in part ? now : asked), ...part }
          const further = bothMoved(to, { right: -own.right, near: -own.near, turn: -own.turn, lean: -own.lean })
          change((c) => ({ ...c, moved: { ...c.moved, [key]: further } }), `${Object.keys(part)[0]}-${key}`)
        }
        const [yaw, pitch] = [d.place.yaw + now.turn, d.place.pitch + now.lean]
        // Upright it always shows some of its screen. What lies there can be turned right round.
        const turns = d.place.pitch < 45 ? ([from - 80, from + 80] as const) : ([-180, 180] as const)
        const name = d.id.replace(/-/g, ' ')
        return (
          <fieldset key={d.id} aria-label={`Position of ${name}`} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <b className="text-[11px] capitalize">{name}</b>
              <button
                type="button"
                className="btn px-2 py-0.5 text-[11px]"
                disabled={!doc.moved?.[key]}
                onClick={() =>
                  change((c) => {
                    const { [key]: _, ...rest } = c.moved ?? {}
                    return { ...c, moved: rest }
                  })
                }
              >
                Reset
              </button>
            </div>
            <Slider
              name="Turn"
              min={Math.min(turns[0], yaw)}
              max={Math.max(turns[1], yaw)}
              value={yaw}
              shown={`${Math.round(yaw)}°`}
              onChange={(v) => set({ turn: v - d.place.yaw })}
            />
            {canLean(d) && (
              <Slider
                name="Lean back"
                min={Math.min(0, pitch)}
                max={Math.max(60, pitch)}
                value={pitch}
                shown={`${Math.round(pitch)}°`}
                onChange={(v) => set({ lean: v - d.place.pitch })}
              />
            )}
            <Slider
              name="Left, right"
              {...ends(across, now.right)}
              step={STEP}
              disabled={!room}
              value={now.right}
              shown={cm(now.right)}
              onChange={(right) => set({ right })}
            />
            <Slider
              name="Back, front"
              {...ends(along, now.near)}
              step={STEP}
              disabled={!room}
              value={now.near}
              shown={cm(now.near)}
              onChange={(near) => set({ near })}
            />
          </fieldset>
        )
      })}
      <div role="status" aria-label="Position notes" className="space-y-1">
        {problems.map((p) => (
          <p key={p} className="text-[11px] text-warn">
            {p}
          </p>
        ))}
      </div>
    </Section>
  )
}
