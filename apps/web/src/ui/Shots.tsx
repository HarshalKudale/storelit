import type { Shot, Surface } from '@assetkit/schema'
import { SCHEMA_VERSION } from '@assetkit/schema'
import { platforms } from '@assetkit/store-specs'
import { useState } from 'react'
import { Thumb } from './Assets'
import { useStore } from './state'

export function Shots() {
  const data = useStore((s) => s.data)!
  const { update } = useStore.getState()
  const [dragging, setDragging] = useState('')
  const { project, assets, shots } = data
  const chosen = platforms.filter((p) => project.platforms.includes(p.id))
  const surfaces = [...new Set(chosen.flatMap((p) => p.surfaces))]

  const list = (surface: Surface) => shots.filter((s) => s.surface === surface).sort((a, b) => a.order - b.order)
  const patch = (id: string, change: (s: Shot) => Shot) =>
    update((d) => ({ ...d, shots: d.shots.map((s) => (s.id === id ? change(s) : s)) }))

  function move(surface: Surface, id: string, to: number) {
    const ids = list(surface).map((s) => s.id)
    const from = ids.indexOf(id)
    if (from < 0 || to < 0 || to >= ids.length) return
    ids.splice(to, 0, ...ids.splice(from, 1))
    update((d) => ({
      ...d,
      shots: d.shots.map((s) => (s.surface === surface ? { ...s, order: ids.indexOf(s.id) } : s)),
    }))
  }

  return (
    <div className="space-y-8">
      {surfaces.map((surface) => (
        <section key={surface}>
          <h2 className="mb-1 font-semibold capitalize">{surface} shots</h2>
          <p className="mb-3 text-sm text-soft">
            Used by{' '}
            {chosen
              .filter((p) => p.surfaces.includes(surface))
              .map((p) => p.label)
              .join(' and ')}
            . Drag to reorder, or use the arrows.
          </p>
          <ol className="space-y-3">
            {list(surface).map((shot, i) => {
              const current = shot.assets[0]
              const asset = assets.find((a) => a.id === current?.assetId)
              const options = assets.filter((a) => a.kind === 'screenshot' && a.surface === surface)
              return (
                <li
                  key={shot.id}
                  data-testid="shot"
                  draggable
                  onDragStart={() => setDragging(shot.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(surface, dragging, i)}
                  className="card grid gap-3 sm:grid-cols-[10rem_1fr_auto]"
                >
                  <div>{asset ? <Thumb asset={asset} /> : <p className="text-sm text-bad">No screenshot</p>}</div>
                  <div className="space-y-2">
                    <input
                      className="field"
                      aria-label={`Headline ${i + 1}`}
                      placeholder="Headline"
                      value={shot.headline.en ?? ''}
                      onChange={(e) =>
                        patch(shot.id, (s) => ({ ...s, headline: { ...s.headline, en: e.target.value } }))
                      }
                    />
                    <input
                      className="field"
                      aria-label={`Subline ${i + 1}`}
                      placeholder="Subline (optional)"
                      value={shot.subline?.en ?? ''}
                      onChange={(e) => patch(shot.id, (s) => ({ ...s, subline: { ...s.subline, en: e.target.value } }))}
                    />
                    <select
                      className="field"
                      aria-label={`Screenshot ${i + 1}`}
                      value={current?.assetId ?? ''}
                      onChange={(e) => {
                        const next = assets.find((a) => a.id === e.target.value)
                        if (next)
                          patch(shot.id, (s) => ({
                            ...s,
                            assets: [
                              {
                                ...(next.platform ? { platform: next.platform } : {}),
                                assetId: next.id,
                                focus: { x: 0.5, y: 0.5 },
                              },
                            ],
                          }))
                      }}
                    >
                      {!current && <option value="">Choose a screenshot</option>}
                      {options.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-1 sm:flex-col">
                    <button
                      type="button"
                      className="btn"
                      aria-label={`Move shot ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() => move(surface, shot.id, i - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-label={`Move shot ${i + 1} down`}
                      disabled={i === list(surface).length - 1}
                      onClick={() => move(surface, shot.id, i + 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-label={`Remove shot ${i + 1}`}
                      onClick={() => update((d) => ({ ...d, shots: d.shots.filter((s) => s.id !== shot.id) }))}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
          <button
            type="button"
            className="btn mt-3"
            onClick={() =>
              update((d) => ({
                ...d,
                shots: [
                  ...d.shots,
                  {
                    id: crypto.randomUUID(),
                    schemaVersion: SCHEMA_VERSION,
                    projectId: d.project.id,
                    surface,
                    order: Math.max(-1, ...d.shots.map((s) => s.order)) + 1,
                    headline: { en: '' },
                    assets: [],
                  },
                ],
              }))
            }
          >
            Add a shot
          </button>
        </section>
      ))}
      <a className="btn btn-go inline-block" href={`#/${project.id}/kit`}>
        Next: see the kit
      </a>
    </div>
  )
}
