import type { Issue } from '@assetkit/store-specs'
import { stores } from '@assetkit/store-specs'
import { styles } from '@assetkit/templates'
import { useEffect, useRef, useState } from 'react'
import { backupProject, db, filesFor } from '../storage/db'
import { renderer } from '../worker/client'
import type { Exported, Preview } from '../worker/render.worker'
import { download, slug, useStore } from './state'

function Picture({ preview }: { preview: Preview }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    canvas.width = preview.bitmap.width
    canvas.height = preview.bitmap.height
    canvas.getContext('2d')!.drawImage(preview.bitmap, 0, 0)
  }, [preview])
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={preview.path}
      className="w-full rounded border border-line bg-[repeating-conic-gradient(#e8e6e0_0_25%,#fff_0_50%)] bg-size-[16px_16px]"
    />
  )
}

const tone = { error: 'text-bad', warning: 'text-warn', reminder: 'text-soft' } as const
function Problems({ issues }: { issues: (Issue & { where?: string })[] }) {
  const order = ['error', 'warning', 'reminder']
  const unique = [...new Map(issues.map((i) => [`${i.level}${i.where}${i.message}`, i])).values()]
  return (
    <ul className="space-y-1 text-xs">
      {unique
        .sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))
        .map((i) => (
          <li key={`${i.level}${i.where}${i.message}`} className={tone[i.level]}>
            <b className="capitalize">{i.level}</b>
            {i.where ? ` · ${i.where}` : ''}: {i.message}
          </li>
        ))}
    </ul>
  )
}

export function Kit() {
  const data = useStore((s) => s.data)!
  const { update, fail } = useStore.getState()
  const [previews, setPreviews] = useState<Preview[]>([])
  const [planned, setPlanned] = useState<(Issue & { outputId: string })[]>([])
  const [drawing, setDrawing] = useState(true)
  const [result, setResult] = useState<Exported | null>(null)
  const [exporting, setExporting] = useState(false)
  const [remind, setRemind] = useState(false)

  useEffect(() => {
    let stale = false
    setResult(null)
    setDrawing(true)
    const run = async () => {
      const files = await filesFor(data)
      const plan = await renderer.plan(data)
      if (stale) return
      setPlanned(plan.issues)
      setPreviews((old) => old.filter((p) => plan.keys.includes(p.key)))
      for (const key of plan.keys) {
        const next = await renderer.preview(data, files, key, 800)
        if (stale) return
        if (next) setPreviews((old) => plan.keys.flatMap((k) => (k === key ? [next] : old.filter((p) => p.key === k))))
      }
      setDrawing(false)
    }
    run().catch(fail)
    return () => {
      stale = true
    }
  }, [data, fail])

  async function runExport() {
    setExporting(true)
    try {
      setResult(await renderer.exportKit(data, await filesFor(data)))
    } catch (e) {
      fail(e)
    }
    setExporting(false)
  }

  async function save() {
    download(new Blob([result!.zip], { type: 'application/zip' }), `${slug(data.project.name)}-store-assets.zip`)
    if (!(await db.settings.get('backup-reminded'))) {
      setRemind(true)
      await db.settings.put({ key: 'backup-reminded', value: true })
    }
  }
  const backup = async () => download(await backupProject(data), `${slug(data.project.name)}.assetkit.zip`)

  const used = stores.filter((s) => s.platforms.some((p) => data.project.platforms.includes(p.id)))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          Style
          <select
            className="field w-40"
            value={data.project.styleId}
            onChange={(e) => update((d) => ({ ...d, project: { ...d.project, styleId: e.target.value } }))}
          >
            {styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn ml-auto" onClick={() => backup().catch(fail)}>
          Back up project
        </button>
        <button type="button" className="btn btn-go" disabled={exporting || drawing} onClick={runExport}>
          {exporting ? 'Checking…' : drawing ? 'Drawing…' : 'Export'}
        </button>
      </div>

      {result && (
        <section className="card space-y-3" aria-label="Export result">
          <h2 className="font-semibold">{result.files.length} files ready</h2>
          <Problems issues={result.issues.map((i) => ({ ...i, where: i.path }))} />
          {result.issues.some((i) => i.level === 'error') && (
            <p className="text-sm text-bad">Files with errors are left out of the ZIP.</p>
          )}
          <button
            type="button"
            className="btn btn-go"
            disabled={!result.files.length}
            onClick={() => save().catch(fail)}
          >
            Download ZIP
          </button>
          {remind && (
            <p className="text-sm">
              Your project lives only in this browser.{' '}
              <button type="button" className="underline" onClick={() => backup().catch(fail)}>
                Download a backup
              </button>{' '}
              too.
            </p>
          )}
        </section>
      )}

      {used.map((store) => {
        const mine = previews.filter((p) => p.storeName === store.name)
        const problems = planned.filter((i) => store.outputs.some((o) => o.id === i.outputId))
        return (
          <section key={store.id}>
            <h2 className="font-semibold">{store.name}</h2>
            <p className="mb-3 text-xs text-soft">
              Rules last checked {[...new Set(store.outputs.map((o) => o.checkedOn))].join(', ')}.
            </p>
            <Problems issues={problems} />
            <ul className="mt-2 grid items-start gap-4 sm:grid-cols-2">
              {mine.map((p) => (
                <li key={p.key} className="space-y-1" data-testid="preview">
                  <div style={{ maxWidth: Math.max(p.width, 64) }}>
                    <Picture preview={p} />
                  </div>
                  <p className="text-xs font-medium">
                    {p.label} · {p.width}×{p.height} · {p.path.split('/')[1]}
                  </p>
                  <Problems issues={p.issues.filter((i) => i.level !== 'reminder')} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
