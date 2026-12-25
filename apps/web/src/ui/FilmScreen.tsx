/** What one device of a film shows in one scene. Chosen here it counts for that scene, until it is given to all of them. */
import {
  type FilmChanges,
  goesAlong,
  mayBeOn,
  placeOfSlot,
  type SceneShown,
  type Screen,
  withScreenIn,
  withScreenInAll,
  withStartIn,
} from '@storelit/core'
import { calledIn, type Film, type FilmDevice } from '@storelit/films'
import { deviceBy } from '@storelit/schema'
import { useHere } from './here'
import { Icon } from './Icon'
import { Picker } from './Picker'
import { capital } from './parts'
import { type Change, StartsAt } from './Staged'
import { sceneName } from './Timeline'

const SIDES = { cover: 'Outer screen', inner: 'Inner screen' } as const

export function FilmScreen({
  film,
  own,
  scene,
  scenes,
  doc,
  change,
  onClose,
}: {
  film: Film
  /** As it is drawn. */
  own: FilmDevice
  scene: SceneShown
  scenes: SceneShown[]
  doc: FilmChanges
  change: Change
  onClose(): void
}) {
  const screens = scene.screens.filter((s) => s.device === own.id)
  const others = scenes.filter((s) => s !== scene && s.screens.some((x) => x.device === own.id))
  const shot = film.shots.find((s) => s.id === scene.id)!
  // The last scene of a story shows what the one before does, and is not about a capture.
  const canLeave = !!film.story && scene.seconds > 0 && !goesAlong(shot, film.devices.find((d) => d.id === own.id)!)
  /** Whether every scene shows the same already. */
  const isEverywhere = (s: Screen) =>
    others.every((o) =>
      o.screens.every((x) => x.device !== s.device || x.side !== s.side || x.asset?.id === s.asset?.id),
    )
  return (
    <>
      <div className="flex items-center gap-2 border-b border-edge py-1 pr-1 pl-2.5">
        <h2 className="min-w-0 grow truncate text-sm font-semibold">
          {capital(calledIn(own))}
          <span className="block truncate text-[11px] font-normal text-dim">in “{sceneName(scene.id)}”</span>
        </h2>
        <button
          type="button"
          data-back
          className="ico"
          aria-label="Back to the film"
          title="Back to the film (Escape)"
          onClick={onClose}
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {!scene.seconds && (
        <p className="p-2.5 pb-0 text-[11px] text-dim">
          The film leaves this scene out, as it has nothing to show in it. Choose a capture to bring it in.
        </p>
      )}
      {screens.map((s) => (
        <OneSide key={s.side ?? ''} screen={s} {...{ film, own, doc, change }} />
      ))}
      <div className="space-y-1.5 p-2.5 pt-0">
        {!film.story && (
          <button
            type="button"
            className="btn w-full"
            disabled={!others.length || screens.every((s) => !s.asset || isEverywhere(s))}
            onClick={() =>
              change((d) =>
                screens.reduce((to, s) => {
                  if (!s.asset) return to
                  const start = s.start ? { asset: s.asset.id, at: s.start } : undefined
                  return withScreenInAll(film, to, s, s.asset.id, start)
                }, d),
              )
            }
          >
            Use in All Scenes
          </button>
        )}
        {canLeave && (
          <button
            type="button"
            className="btn w-full"
            onClick={() => change((d) => screens.reduce((to, s) => withScreenIn(film, to, s, null), d))}
          >
            Leave This Scene Out
          </button>
        )}
        {shot.words && (
          <p className="text-[11px] text-dim">
            The words of this scene come with its capture, unless you wrote your own.
          </p>
        )}
      </div>
    </>
  )
}

function OneSide({
  screen,
  film,
  own,
  doc,
  change,
}: {
  screen: Screen
  film: Film
  own: FilmDevice
  doc: FilmChanges
  change: Change
}) {
  const { product } = useHere()
  const { side, slot, asset, by, start, runs } = screen
  const captures = product.assets.filter((a) => a.kind !== 'logo')
  const place = placeOfSlot(film, doc, slot)
  const name = side ? SIDES[side] : 'Screen'
  return (
    <section aria-label={name} data-slot={slot} className="space-y-2 p-2.5 not-first-of-type:pt-0">
      <p className="truncate text-[11px] text-dim">
        {side && <b className="font-medium text-text">{name} · </b>}
        {asset ? `Shows ${asset.name}` : 'Empty'}
      </p>
      <Picker
        assets={captures.filter((a) => mayBeOn(product, a, place))}
        all={captures}
        used={asset?.id}
        device={side ? deviceBy(own.device, side) : own.device}
        automatic={{ on: by === 'itself', pick: () => change((d) => withScreenIn(film, d, screen, undefined)) }}
        onPick={(id) => change((d) => withScreenIn(film, d, screen, id))}
      />
      {asset && start !== undefined && (
        <>
          <StartsAt
            second={start}
            onChange={(at) => change((d) => withStartIn(film, d, screen, { asset: asset.id, at }), `${slot}-start`)}
          />
          {runs && <p className="text-[11px] text-dim">It runs on from the scene before.</p>}
        </>
      )}
    </section>
  )
}
