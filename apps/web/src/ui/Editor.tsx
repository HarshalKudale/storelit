import { allowedOn, assetForSlot, emptyDocument, type PlannedScene, plan, slotKey, themeFor } from '@assetkit/core'
import { type Artifact, kitById } from '@assetkit/kits'
import type { KitDocument, LayerEdit } from '@assetkit/schema'
import { type Layer, templatesFor } from '@assetkit/templates'
import { type ReactNode, useEffect, useState } from 'react'
import { ACCEPT } from '../ingest'
import { editDocument, useStore } from '../store'
import { ErrorBar } from './App'
import { label } from './Assets'
import { type Exported, exportKit } from './exportKit'
import { hit, Outline, Picture } from './Frame'
import { Thumb } from './Thumb'
import { useImport } from './useImport'
import { usePreviews, type Wanted } from './usePreviews'

/** Width of one frame on the canvas at 100%. */
const shown = (a: Artifact) => (a.role === 'icon' ? 96 : a.size.width / a.size.height > 1 ? 380 : 180)
const layerName = (l: Layer) =>
  l.type === 'text' ? 'Text' : l.type === 'screen' ? 'Screenshot' : l.type === 'logo' ? 'Logo' : 'Shape'
const NO_EDIT: LayerEdit = { dx: 0, dy: 0, scale: 1, rotation: 0, hidden: false }

function Slider({
  name,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  onChange(v: number): void
}) {
  return (
    <label className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-[11px] text-[#c4c4c4]">
      {name}
      <input
        type="range"
        className="w-full accent-[#b4b4b4]"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="rounded bg-edge px-1 py-0.5 text-right">{Math.round(value * 100) / 100}</span>
    </label>
  )
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="bar">{title}</h2>
    <div className="space-y-2 p-2.5">{children}</div>
  </section>
)

export function Editor({ kitId }: { kitId: string }) {
  const product = useStore((s) => s.product)!
  const status = useStore((s) => (s.pending ? 'Saving…' : s.unsaved ? 'Not saved' : 'Saved'))
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { undo, redo, fail } = useStore.getState()
  const { busy, add } = useImport()
  const [tab, setTab] = useState<'templates' | 'assets'>('templates')
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState<{ key: string; layer: string; index: number }>({
    key: '',
    layer: '',
    index: 0,
  })
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)

  // Undo here must not reach back to what was done on other screens, such as adding files.
  useEffect(() => useStore.setState({ past: [], future: [] }), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== 'z' ||
        (e.target as HTMLElement).closest('textarea, input[type=text]')
      )
        return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [undo, redo])

  const kit = kitById(kitId)
  const templates = kit ? templatesFor(kit.id) : []
  const stored = product.documents[kitId]
  const template = templates.find((t) => t.id === stored?.templateId) ?? templates[0]
  const doc = stored ?? (template ? emptyDocument(template.id) : undefined)
  const planned = kit && template && doc ? plan(product, kit, template, doc) : null
  const thumbs = tab === 'templates' && kit && doc ? templates.map((t) => ({ t, p: plan(product, kit, t, doc) })) : []
  const ratio = Math.min(2, devicePixelRatio)

  const wanted: Wanted[] = [
    ...(planned?.artifacts.flatMap((a) =>
      a.scenes.map((s) => ({ key: s.job.key, job: s.job, width: Math.round(shown(a.artifact) * zoom * ratio) })),
    ) ?? []),
    ...thumbs.flatMap(({ t, p }) =>
      (p.artifacts.find((a) => a.artifact.role === 'screenshot')?.scenes ?? []).map((s) => ({
        key: `thumb/${t.id}/${s.job.key}`,
        job: s.job,
        width: Math.round(96 * ratio),
      })),
    ),
  ]
  const { drawn, lastMs } = usePreviews(wanted)

  if (!kit || !template || !doc || !planned)
    return (
      <p className="p-6">
        This kit has no template yet.{' '}
        <a className="underline" href={`#/p/${product.id}/kits`}>
          Back to kits
        </a>
      </p>
    )

  const theme = themeFor(template, doc)
  const all = planned.artifacts.flatMap((a) => a.scenes.map((s) => ({ ...s, artifact: a.artifact })))
  const current: (PlannedScene & { artifact: Artifact }) | undefined =
    all.find((s) => s.job.key === selected.key) ?? all[0]
  const layers = current?.job.scene.layers ?? []
  const layer = layers.find((l) => l.id === selected.layer) ?? layers.find((l) => l.type === 'screen') ?? layers[0]
  const layerId = current && layer ? `${current.job.key}/${layer.id}` : ''
  const edit = doc.layers[template.id]?.[layerId] ?? NO_EDIT

  const change = (patch: (d: KitDocument) => KitDocument, merge?: string) =>
    editDocument(kit.id, template.id, (d) => patch({ ...d, templateId: template.id }), merge)
  const editLayer = (id: string, values: Partial<LayerEdit>, merge?: string) =>
    change((d) => {
      const mine = d.layers[template.id] ?? {}
      return { ...d, layers: { ...d.layers, [template.id]: { ...mine, [id]: { ...NO_EDIT, ...mine[id], ...values } } } }
    }, merge)
  const setTheme = (key: string, value: string | number) =>
    change(
      (d) => ({ ...d, theme: { ...d.theme, [template.id]: { ...d.theme[template.id], [key]: value } } }),
      `theme-${key}`,
    )

  const screen = layer?.type === 'screen' ? layer : layers.find((l) => l.type === 'screen')
  const inSlot =
    current && screen?.type === 'screen' ? assetForSlot(kit, product, current.artifact, doc, screen.slot) : undefined
  const assign = (assetId: string | null | undefined) => {
    if (!current || screen?.type !== 'screen') return
    const key = slotKey(current.artifact, screen.slot)
    change((d) => {
      const slots = { ...d.slots }
      if (assetId === undefined) {
        delete slots[key]
        delete slots[screen.slot]
      } else slots[key] = assetId
      return { ...d, slots }
    })
  }
  const usable = product.assets.filter((a) => allowedOn(kit, product, a))

  async function runExport() {
    setExporting(true)
    setResult(null)
    try {
      setResult(await exportKit(product, kitId, planned!))
    } catch (e) {
      fail(e)
    }
    setExporting(false)
  }

  return (
    <div className="flex h-screen flex-col bg-back">
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-edge bg-panel px-3 text-xs">
        <a href={`#/p/${product.id}/kits`}>← Kits</a>
        <b>
          {product.name} · {kit.name}
        </b>
        <span role="status" className="text-dim">
          {status}
        </span>
        <span className="text-dim" data-testid="redraw">
          {lastMs > 0 && `redraw ${lastMs} ms`}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" className="btn" disabled={!canUndo} onClick={undo}>
            Undo
          </button>
          <button type="button" className="btn mr-3" disabled={!canRedo} onClick={redo}>
            Redo
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}
          >
            −
          </button>
          <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="btn"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))}
          >
            +
          </button>
          <button type="button" className="btn btn-go ml-3" disabled={exporting} onClick={runExport}>
            {exporting ? 'Rendering…' : 'Export'}
          </button>
        </div>
      </header>
      <ErrorBar />
      <div className="flex min-h-0 grow">
        <nav
          aria-label="Sections"
          className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-edge bg-panel pt-2"
        >
          {(['templates', 'assets'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className="flex h-12 w-13 cursor-pointer flex-col items-center justify-center gap-1 rounded text-[10px] text-dim capitalize aria-pressed:bg-[#4a4a4a] aria-pressed:text-white"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                {key === 'templates' ? (
                  <path d="M3 3h7v18H3zM14 3h7v18h-7z" />
                ) : (
                  <path d="M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6" />
                )}
              </svg>
              {key}
            </button>
          ))}
        </nav>
        <aside className="w-60 shrink-0 overflow-auto border-r border-edge bg-panel">
          {tab === 'templates' ? (
            <Section title={`Templates · ${kit.name}`}>
              {thumbs.map(({ t, p }) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={t.id === template.id}
                  onClick={() => change((d) => ({ ...d, templateId: t.id }))}
                  className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-[#4a4a4a]"
                >
                  <b className="mb-1.5 block text-xs">{t.name}</b>
                  <span className="flex flex-wrap gap-0.5">
                    {(p.artifacts.find((a) => a.artifact.role === 'screenshot')?.scenes ?? []).flatMap((s) =>
                      s.frames.map((frame) => {
                        const bitmap = drawn[`thumb/${t.id}/${s.job.key}`]?.frames[frame.index]
                        return bitmap ? (
                          <Picture
                            key={frame.id}
                            bitmap={bitmap}
                            width={s.job.frame.width > s.job.frame.height ? 100 : 49}
                          />
                        ) : null
                      }),
                    )}
                  </span>
                </button>
              ))}
            </Section>
          ) : (
            <Section title="Assets">
              <p className="text-[11px] text-dim">Click a screenshot to place it in the selected frame.</p>
              <div className="grid grid-cols-3 gap-1.5">
                {usable.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    title={`${a.name} · ${label(a)}`}
                    aria-label={`Use ${a.name}`}
                    aria-pressed={inSlot?.id === a.id}
                    disabled={screen?.type !== 'screen'}
                    onClick={() => assign(a.id)}
                    className="cursor-pointer rounded bg-edge p-1 aria-pressed:outline-2 aria-pressed:outline-pick"
                  >
                    <Thumb asset={a} className="h-20 w-full" />
                    <span className="block truncate text-[10px]">{a.name}</span>
                  </button>
                ))}
              </div>
              <label className="btn">
                {busy ? 'Adding…' : 'Add assets…'}
                <input
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) =>
                    add(
                      [...(e.target.files ?? [])],
                      kit.screenshots && product.types.includes('android') && product.types.includes('ios')
                        ? kit.screenshots
                        : undefined,
                    )
                  }
                />
              </label>
            </Section>
          )}
        </aside>
        <main className="min-w-0 grow overflow-auto" aria-label="Canvas">
          <div className="w-max min-w-full space-y-8 p-7">
            {planned.artifacts.map(({ artifact, scenes }) => (
              <section key={artifact.id} aria-label={artifact.label}>
                <h3 className="mb-2 text-[11px] text-dim">
                  {artifact.label} · {artifact.size.width}×{artifact.size.height} ·{' '}
                  {scenes.flatMap((s) => s.frames).filter((f) => f.file).length} to export
                </h3>
                <div
                  className="flex flex-wrap items-start gap-3.5"
                  style={{
                    maxWidth: (shown(artifact) * zoom + 14) * (artifact.size.width > artifact.size.height ? 2 : 4),
                  }}
                >
                  {scenes.flatMap(({ job, frames }) =>
                    frames.map((frame) => {
                      const d = drawn[job.key]
                      const bitmap = d?.frames[frame.index]
                      const width = shown(artifact) * zoom
                      const active = current?.job.key === job.key && selected.index === frame.index
                      const status = !frame.enabled
                        ? 'off'
                        : (frame.missing ?? (frame.file ? '' : 'over the store limit'))
                      const note = status || frame.unfinished
                      return (
                        <figure key={frame.id} data-testid="frame">
                          <button
                            type="button"
                            aria-label={`${artifact.label} ${frame.number}`}
                            aria-pressed={active}
                            onClick={(e) => {
                              const r = e.currentTarget.getBoundingClientRect()
                              // A keyboard click has no position: select the frame's screenshot.
                              const found =
                                d && e.detail
                                  ? hit(
                                      d.report.layers,
                                      ((e.clientX - r.left) / r.width + frame.index) * d.width,
                                      ((e.clientY - r.top) / r.height) * d.height,
                                    )
                                  : undefined
                              setSelected({ key: job.key, layer: found?.id ?? '', index: frame.index })
                            }}
                            className={`relative block cursor-pointer overflow-hidden outline-offset-2 ${current?.job.key === job.key ? 'outline-2 outline-pick' : 'outline-1 outline-edge'} ${status ? 'opacity-60' : ''} bg-[repeating-conic-gradient(#555_0_25%,#444_0_50%)] bg-size-[12px_12px]`}
                            style={{ width, height: (width * artifact.size.height) / artifact.size.width }}
                          >
                            {bitmap && <Picture bitmap={bitmap} width={width} />}
                            {active && d && layer && <Outline drawn={d} layerId={layer.id} index={frame.index} />}
                          </button>
                          <figcaption className="mt-1 text-[10px] text-dim" style={{ width }}>
                            {artifact.role === 'screenshot' && frame.number}
                            {job.scene.span > 1 && ' · split'}
                            {note && ` · ${note}`}
                          </figcaption>
                        </figure>
                      )
                    }),
                  )}
                </div>
              </section>
            ))}
          </div>
        </main>
        <aside className="w-68 shrink-0 overflow-auto border-l border-edge bg-panel">
          <Section title="Theme · whole kit">
            <div className="flex justify-between text-[11px] text-[#c4c4c4]">
              {(['ground', 'ink', 'accent', 'alt'] as const).map((key) => (
                <label key={key} className="flex items-center gap-1 capitalize">
                  <input
                    type="color"
                    className="h-5 w-6 border-0 bg-transparent p-0"
                    value={theme[key]}
                    onChange={(e) => setTheme(key, e.target.value)}
                  />
                  {key}
                </label>
              ))}
            </div>
            <Slider
              name="Text size"
              value={theme.textScale}
              min={0.7}
              max={1.3}
              step={0.05}
              onChange={(v) => setTheme('textScale', v)}
            />
            <Slider
              name="Corners"
              value={theme.radius}
              min={0}
              max={0.25}
              step={0.005}
              onChange={(v) => setTheme('radius', v)}
            />
            <Slider
              name="Shadow"
              value={theme.shadow}
              min={0}
              max={0.8}
              step={0.05}
              onChange={(v) => setTheme('shadow', v)}
            />
            <div className="flex gap-1">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  change((d) => ({
                    ...d,
                    theme: {
                      ...d.theme,
                      [template.id]: {
                        ...d.theme[template.id],
                        accent: product.brand.accent,
                        alt: product.brand.primary,
                      },
                    },
                  }))
                }
              >
                Use logo colours
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => change((d) => ({ ...d, theme: { ...d.theme, [template.id]: {} } }))}
              >
                Reset
              </button>
            </div>
          </Section>
          {current && (
            <>
              <Section
                title={`Layers · ${current.artifact.label} ${current.frames[0]!.number}${current.frames.length > 1 ? `–${current.frames.at(-1)!.number}` : ''}`}
              >
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={current.frames.every((f) => f.enabled)}
                    onChange={(e) =>
                      change((d) => {
                        const ids = current.frames.map((f) => f.id)
                        const rest = d.disabled.filter((x) => !ids.includes(x))
                        return { ...d, disabled: e.target.checked ? rest : [...rest, ...ids] }
                      })
                    }
                  />
                  Include in export
                </label>
                <ul>
                  {[...layers].reverse().map((l) => {
                    const id = `${current.job.key}/${l.id}`
                    const hidden = doc.layers[template.id]?.[id]?.hidden ?? false
                    return (
                      <li
                        key={l.id}
                        className={`flex border-b border-edge ${layer?.id === l.id ? 'bg-[#4f4f4f]' : ''}`}
                      >
                        <button
                          type="button"
                          className="w-7 cursor-pointer border-r border-edge text-xs"
                          aria-label={`${hidden ? 'Show' : 'Hide'} ${l.id}`}
                          onClick={() => editLayer(id, { hidden: !hidden })}
                        >
                          {hidden ? '○' : '●'}
                        </button>
                        <button
                          type="button"
                          aria-pressed={layer?.id === l.id}
                          className="grow cursor-pointer px-2 py-1.5 text-left text-xs"
                          onClick={() => setSelected({ key: current.job.key, layer: l.id, index: selected.index })}
                        >
                          {layerName(l)} <span className="text-dim">{l.id}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </Section>
              {layer && (
                <Section title={`Properties · ${layerName(layer)}`}>
                  {layer.type === 'text' &&
                    (layer.text === 'name' || layer.text === 'tagline' ? (
                      <label className="block text-[11px]">
                        Product {layer.text}
                        <textarea
                          rows={2}
                          className="field mt-1 text-xs"
                          value={layer.text === 'name' ? product.name : product.tagline}
                          onChange={(e) =>
                            e.target.value.trim() &&
                            useStore
                              .getState()
                              .update((p) => ({ ...p, [layer.text]: e.target.value }), `product-${layer.text}`)
                          }
                        />
                      </label>
                    ) : (
                      <label className="block text-[11px]">
                        Words
                        <textarea
                          rows={3}
                          aria-label="Words"
                          className="field mt-1 text-xs"
                          value={doc.texts[layer.text] ?? ''}
                          onChange={(e) =>
                            change(
                              (d) => ({ ...d, texts: { ...d.texts, [layer.text]: e.target.value } }),
                              `text-${layer.text}`,
                            )
                          }
                        />
                      </label>
                    ))}
                  {layer.type === 'screen' && (
                    <div className="space-y-1 text-[11px]">
                      <p className="truncate">{inSlot ? inSlot.name : 'Empty'}</p>
                      <div className="flex gap-1">
                        <button type="button" className="btn" onClick={() => setTab('assets')}>
                          Change…
                        </button>
                        <button type="button" className="btn" onClick={() => assign(null)}>
                          Leave empty
                        </button>
                        <button type="button" className="btn" onClick={() => assign(undefined)}>
                          Automatic
                        </button>
                      </div>
                    </div>
                  )}
                  <Slider
                    name="X %"
                    value={edit.dx * 100}
                    min={-60}
                    max={60}
                    onChange={(v) => editLayer(layerId, { dx: v / 100 }, `${layerId}-dx`)}
                  />
                  <Slider
                    name="Y %"
                    value={edit.dy * 100}
                    min={-60}
                    max={60}
                    onChange={(v) => editLayer(layerId, { dy: v / 100 }, `${layerId}-dy`)}
                  />
                  <Slider
                    name="Scale %"
                    value={edit.scale * 100}
                    min={40}
                    max={200}
                    onChange={(v) => editLayer(layerId, { scale: v / 100 }, `${layerId}-scale`)}
                  />
                  <Slider
                    name="Rotate"
                    value={edit.rotation}
                    min={-45}
                    max={45}
                    onChange={(v) => editLayer(layerId, { rotation: v }, `${layerId}-rot`)}
                  />
                  {current.job.scene.span > 1 && (
                    <p className="text-[11px] text-dim">
                      This picture spans {current.job.scene.span} frames; they change together.
                    </p>
                  )}
                  <button type="button" className="btn" onClick={() => editLayer(layerId, NO_EDIT)}>
                    Reset to template
                  </button>
                </Section>
              )}
              {drawn[current.job.key]?.report.errors.concat(drawn[current.job.key]!.report.warnings).map((m) => (
                <p key={m} className="px-2.5 py-1 text-[11px] text-warn">
                  {m}
                </p>
              ))}
            </>
          )}
        </aside>
      </div>
      {result && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60">
          <div role="dialog" aria-label="Export result" className="card max-h-[80vh] w-[30rem] space-y-3 overflow-auto">
            <h2 className="font-bold">{result.files.length} files written</h2>
            <p className="text-xs break-all text-dim">{result.folder}</p>
            <ul className="space-y-1 text-xs">
              {[...new Map(result.issues.map((i) => [`${i.level}${i.where}${i.message}`, i])).values()].map((i) => (
                <li
                  key={`${i.level}${i.where}${i.message}`}
                  className={i.level === 'error' ? 'text-bad' : i.level === 'warning' ? 'text-warn' : 'text-dim'}
                >
                  <b className="capitalize">{i.level}</b> · {i.where}: {i.message}
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-go" onClick={() => setResult(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
