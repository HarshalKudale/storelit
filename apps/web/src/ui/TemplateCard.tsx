/** A template on the list of a store kit, with this product in it. */
import type { PlannedScene } from '@storelit/core'
import type { Drawn } from '../worker/render.worker'
import { Picture, Spinner } from './Frame'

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
      className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-picked"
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
