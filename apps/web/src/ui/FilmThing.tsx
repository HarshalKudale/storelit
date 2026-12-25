/** The settings of what is selected in a film: a device in one scene, with its screen and its movement, or the camera. */
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { capital } from './parts'
import { sceneName } from './Timeline'

export type Tab = 'screen' | 'movement'

export function FilmThing({
  name,
  scene,
  tabs,
  tab,
  onTab,
  onClose,
  children,
}: {
  name: string
  scene: string
  /** What there is to change of it. */
  tabs: readonly Tab[]
  tab: Tab
  onTab(tab: Tab): void
  onClose(): void
  children: ReactNode
}) {
  return (
    <>
      <div className="flex items-center gap-2 border-b border-edge py-1 pr-1 pl-2.5">
        <h2 className="min-w-0 grow truncate text-sm font-semibold">
          {name}
          <span className="block truncate text-[11px] font-normal text-dim">in “{sceneName(scene)}”</span>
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
      {tabs.length > 1 && (
        <div className="p-2.5 pb-0">
          <fieldset className="seg w-full" aria-label="Settings of">
            {tabs.map((t) => (
              <button key={t} type="button" className="grow" aria-pressed={t === tab} onClick={() => onTab(t)}>
                {capital(t)}
              </button>
            ))}
          </fieldset>
        </div>
      )}
      {children}
    </>
  )
}
