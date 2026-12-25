import { emptyDocument, kitState, plan, sourceOf, templateOf } from '@storelit/core'
import { kitsFor, type StoreKit } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { useExports } from '../exports'
import { useStore } from '../store'
import { ExportSheet } from './ExportSheet'
import { Picture, Spinner } from './Frame'
import { ExportButton } from './Preset'
import { Issues, useUndoKeys, when } from './parts'
import { AREAS, areaPath, Page, Shell } from './Shell'
import { usePreviews } from './usePreviews'

const NONE: Template[] = []
/** Height of the pictures on a card, and how wide a row of them may get. */
const HIGH = 116
const WIDE = 300

function look(product: Product, kit: StoreKit, mine: Template[]) {
  const template = templateOf(product, kit, mine)
  if (!template) return null
  const planned = plan(product, kit, template, product.documents[kit.id] ?? emptyDocument(template.id))
  const scenes = planned.artifacts
    .filter((a) => a.artifact.role !== 'icon')
    .flatMap((a) => a.scenes)
    .filter((s) => s.frames.every((f) => f.file))
  // As many as fit in one row.
  let left = WIDE
  const shown = scenes.filter(({ job }) => {
    const width = (HIGH * job.frame.width * job.scene.span) / job.frame.height
    if (width > left) return false
    left -= width + 4
    return true
  })
  return { template, planned, shown, state: kitState(product, kit, mine) }
}

/** The kits of the stores that the product ships to, and some of the pictures of each, as many as fit in one row. */
export function useKits() {
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? NONE
  const cards = useMemo(
    () => kitsFor(product.types).map((kit) => ({ kit, now: look(product, kit, mine) })),
    [product, mine],
  )
  const ratio = Math.min(2, devicePixelRatio)
  const { drawn, waits } = usePreviews(
    cards.flatMap(({ kit, now }) =>
      (now?.shown ?? []).map(({ job }) => ({
        key: `${kit.id}/${job.key}`,
        job,
        width: Math.round(((HIGH * job.frame.width) / job.frame.height) * ratio),
      })),
    ),
  )
  const stripOf = ({ kit, now }: (typeof cards)[number]) => (
    <span
      aria-hidden="true"
      className="relative flex gap-1 overflow-hidden rounded-[10px] bg-sunk"
      style={{ height: HIGH }}
    >
      {now?.shown.flatMap(({ job, frames }) =>
        frames.map((f) => {
          const bitmap = drawn[`${kit.id}/${job.key}`]?.frames[f.index]
          const width = (HIGH * job.frame.width) / job.frame.height
          return bitmap ? (
            <Picture key={f.id} bitmap={bitmap} width={width} />
          ) : (
            <span key={f.id} className="block h-full shrink-0" style={{ width }} />
          )
        }),
      )}
      {now?.shown.some(({ job }) => waits(`${kit.id}/${job.key}`)) && <Spinner />}
      {!now?.shown.length && (
        <span className="m-auto px-3 text-center text-xs text-dim">Pictures appear once there are screenshots</span>
      )}
    </span>
  )
  return { cards, stripOf }
}

export function Kits() {
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? NONE
  const { fail } = useStore.getState()
  const [exported, setExported] = useState<Awaited<ReturnType<typeof api.exported>>>({})
  const [asking, setAsking] = useState(false)
  const subject = useMemo(() => ({ kits: kitsFor(product.types) }), [product.types])
  const done = useExports(({ jobs }) => jobs.filter((j) => j.state === 'done').length)
  useUndoKeys('kits')
  const { cards, stripOf } = useKits()
  /** What to know before uploading: what the stores say about devices, and a logo that is too small. */
  const notes = cards.flatMap(({ kit, now }) =>
    (now?.shown.length ? now.planned.issues : [])
      .filter((i) => ['apple-style', 'device-frames', 'logo-size'].includes(i.rule))
      .map((i) => ({ ...i, where: kit.name })),
  )
  // biome-ignore lint/correctness/useExhaustiveDependencies: read when the page opens and after an export
  useEffect(() => void api.exported(product.id).then(setExported).catch(fail), [product.id, done])

  return (
    <Shell
      area="kits"
      path={[{ name: AREAS.kits }]}
      tools={
        <ExportButton disabled={!cards.some((c) => c.now?.state.ready)} onClick={() => setAsking(true)}>
          &nbsp;all kits
        </ExportButton>
      }
    >
      <Page>
        <p className="text-sm text-dim">
          Only the stores you ship to.{' '}
          <a className="underline" href={areaPath(product.id, 'project')}>
            Change the kind of product
          </a>
        </p>
        {notes.length > 0 && (
          <section aria-label="Before you upload">
            <Issues issues={notes} />
          </section>
        )}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ kit, now }) => {
            const count = templatesFor(kit.id).length + templatesFor(kit.id, mine).length
            const last = exported[kit.id]
            return (
              <section key={kit.id} aria-label={kit.name} className="card flex flex-col gap-3 p-5">
                <h2 className="text-lg font-bold">{kit.name}</h2>
                {stripOf({ kit, now })}
                {now && (
                  <p className="text-xs">
                    <b>{now.template.name}</b> · {now.state.ready} of {now.state.total} pictures ready
                    {now.state.waiting.length > 0 && (
                      <span className={now.state.complete ? 'text-dim' : 'text-warn'}>
                        {' '}
                        · {now.state.waiting.join(', ')}
                      </span>
                    )}
                  </p>
                )}
                <p className="text-xs text-dim">
                  {last
                    ? `Exported ${when.format(new Date(last.at))}, ${last.files} ${last.files === 1 ? 'file' : 'files'}`
                    : 'Not exported yet'}
                </p>
                <details className="text-xs">
                  <summary className="cursor-pointer text-dim">
                    {kit.artifacts.length} {kit.artifacts.length === 1 ? 'kind' : 'kinds'} of picture · {count} template
                    {count === 1 ? '' : 's'} ·{' '}
                    <span className="whitespace-nowrap">rules checked {kit.artifacts[0]!.checkedOn}</span>
                  </summary>
                  <ul>
                    {kit.artifacts.map((a) => (
                      <li key={a.id} className="flex justify-between gap-3 border-b border-edge py-2">
                        <span>
                          {a.label}
                          {a.whenCaptured &&
                            !now?.planned.artifacts.some((p) => p.artifact === a && p.scenes.length) && (
                              <span className="block text-dim">
                                Appears with the first screenshot from {sourceOf(a)}
                              </span>
                            )}
                        </span>
                        <span className="text-dim">
                          {a.size.width}×{a.size.height}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
                <a
                  className="btn btn-go mt-auto py-2"
                  href={`#/p/${product.id}/kit/${kit.id}`}
                  aria-label={`Open ${kit.name} kit`}
                >
                  Open kit
                </a>
              </section>
            )
          })}
        </div>
      </Page>
      {asking && <ExportSheet of={subject} title="all kits" onClose={() => setAsking(false)} />}
    </Shell>
  )
}
