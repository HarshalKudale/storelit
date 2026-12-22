import {
  allowedOn,
  assetForLayer,
  emptyDocument,
  type Plan,
  type PlannedScene,
  placeKey,
  plan,
  themeFor,
  withScreen,
} from '@assetkit/core'
import { type Artifact, kitById, MOCKUPS } from '@assetkit/kits'
import { deviceOf } from '@assetkit/render'
import { DEVICES, type KitDocument, type LayerEdit, NO_EDIT } from '@assetkit/schema'
import { FONT_IDS, FONTS, fontId, type Layer, type Template, templatesFor } from '@assetkit/templates'
import { type ReactNode, useEffect, useState } from 'react'
import { ACCEPT } from '../ingest'
import { editDocument, useStore } from '../store'
import { ErrorBar } from './App'
import { label } from './Assets'
import { Canvas, type Selected } from './Canvas'
import { type Exported, exportKit } from './exportKit'
import { Picture } from './Frame'
import { LayerOptions } from './LayerOptions'
import { MyTemplates } from './MyTemplates'
import { Thumb } from './Thumb'
import { useImport } from './useImport'
import { usePreviews, type Wanted } from './usePreviews'
import { shown, swapScale } from './view'

/** What a template's card shows. */
const sample = (p: Plan) =>
  p.artifacts.find((a) => a.artifact.role === 'screenshot' || a.artifact.role === 'mockup')?.scenes ?? []

const layerName = (l: Layer) =>
  l.type === 'text' ? 'Text' : l.type === 'screen' ? 'Screenshot' : l.type === 'logo' ? 'Logo' : 'Shape'

const usesApple = (l: Layer) => {
  const device = deviceOf(l)
  return !!device && DEVICES[device].of === 'apple'
}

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

type Tab = 'templates' | 'assets'
/** A kit and, one click away, the product's mockups. Undo starts afresh in each, so it never changes what is out of sight. */
export function Editor({ kitId }: { kitId: string }) {
  const [mockups, setMockups] = useState(false)
  const [tab, setTab] = useState<Tab>('templates')
  const id = mockups ? MOCKUPS.id : kitId
  return <Workspace key={id} kitId={id} tab={tab} setTab={setTab} setMockups={setMockups} />
}

const ICONS = {
  templates: 'M3 3h7v18H3zM14 3h7v18h-7z',
  assets: 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6',
  mockups: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
}

function Workspace({
  kitId,
  tab,
  setTab,
  setMockups,
}: {
  kitId: string
  tab: Tab
  setTab(t: Tab): void
  setMockups(on: boolean): void
}) {
  const isMockups = kitId === MOCKUPS.id
  const product = useStore((s) => s.product)!
  const status = useStore((s) => (s.pending ? 'Saving…' : s.unsaved ? 'Not saved' : 'Saved'))
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { undo, redo, fail } = useStore.getState()
  const { busy, add } = useImport()
  const [sight, setSight] = useState<{ zoom: number; keys: string[] }>({ zoom: 1, keys: [] })
  /** The words being typed on the canvas. */
  const [writing, setWriting] = useState<Selected | null>(null)
  const [dragged, setDragged] = useState('')
  const [selected, setSelected] = useState<Selected>({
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
  const mine = useStore((s) => s.mine) ?? []
  const own = kit ? templatesFor(kit.id, mine) : []
  const supplied = kit ? templatesFor(kit.id) : []
  const stored = product.documents[kitId]
  /** Mockups this product has the captures for come first. Judged as they come, so that editing one never moves it. */
  const gaps = (t: Template) =>
    kit && isMockups
      ? plan(product, kit, t, emptyDocument(t.id)).artifacts[0]!.scenes.filter((s) => s.frames[0]!.missing).length
      : 0
  const templates = [
    ...supplied
      .map((t) => ({ t, n: gaps(t) }))
      .sort((a, b) => a.n - b.n)
      .map(({ t }) => t),
    ...own,
  ]
  const template = templates.find((t) => t.id === stored?.templateId) ?? templates[0]
  const doc = stored ?? (template ? emptyDocument(template.id) : undefined)
  const planned = kit && template && doc ? plan(product, kit, template, doc) : null
  const thumbs = tab === 'templates' && kit && doc ? templates.map((t) => ({ t, p: plan(product, kit, t, doc) })) : []
  const ratio = Math.min(2, devicePixelRatio)

  const wanted: Wanted[] = [
    ...(planned?.artifacts.flatMap((a) =>
      a.scenes.map((s) => {
        // Sharp for what is in sight, in steps, so that zooming does not redraw at every notch.
        const zoom = sight.keys.includes(s.job.key) ? 2 ** (Math.ceil(Math.log2(sight.zoom * ratio) * 2) / 2) : 1
        return {
          key: s.job.key,
          // While words are typed, the field on the canvas stands in for them.
          job: writing?.key === s.job.key ? { ...s.job, hidden: [...s.job.hidden, writing.layer] } : s.job,
          width: Math.min(a.artifact.size.width, Math.round(shown(a.artifact) * zoom)),
        }
      }),
    ) ?? []),
    ...thumbs.flatMap(({ t, p }) =>
      sample(p).map((s) => ({
        key: `thumb/${t.id}/${s.job.key}`,
        job: s.job,
        width: Math.round((isMockups ? 216 : 96) * ratio),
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
  const layer = layers.find((l) => l.id === selected.layer)

  const change = (patch: (d: KitDocument) => KitDocument, merge?: string) =>
    editDocument(kit.id, template.id, (d) => patch({ ...d, templateId: template.id }), merge)
  const editLayer = (id: string, values: Partial<LayerEdit>, merge?: string) =>
    change((d) => {
      const mine = d.layers[template.id] ?? {}
      return { ...d, layers: { ...d.layers, [template.id]: { ...mine, [id]: { ...NO_EDIT, ...mine[id], ...values } } } }
    }, merge)
  const resetLayer = (id: string) =>
    change((d) => {
      const { [id]: _, ...rest } = d.layers[template.id] ?? {}
      return { ...d, layers: { ...d.layers, [template.id]: rest } }
    })
  /** Moves a layer in front of or behind another. Lists run from back to front. */
  const reorder = (id: string, to: number) => {
    if (!current) return
    const ids = layers.map((l) => l.id).filter((x) => x !== id)
    ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id)
    change((d) => ({
      ...d,
      order: { ...d.order, [template.id]: { ...d.order[template.id], [current.job.key]: ids } },
    }))
  }
  const setTheme = (key: string, value: string | number) =>
    change(
      (d) => ({ ...d, theme: { ...d.theme, [template.id]: { ...d.theme[template.id], [key]: value } } }),
      `theme-${key}`,
    )

  const screen = layer?.type === 'screen' ? layer : layers.find((l) => l.type === 'screen')
  const place =
    current && screen?.type === 'screen'
      ? placeKey(template, current.artifact, current.job.scene.id, screen.slot)
      : undefined
  const inSlot =
    current && screen?.type === 'screen' && place
      ? assetForLayer(kit, product, current.artifact, doc, screen, place)
      : undefined
  const assign = (assetId: string | null | undefined) => {
    if (!current || screen?.type !== 'screen' || !place) return
    change((d) => withScreen(kit, d, current.artifact, screen.slot, place, assetId))
  }
  const pose = (values: Pick<LayerEdit, 'pose' | 'device'>) => {
    if (!current || !layer) return
    const id = `${current.job.key}/${layer.id}`
    const { width, height } = current.artifact.size
    const before =
      layer.type === 'screen' ? (layer.device ?? (layer.frame === 'phone' ? 'phone' : 'window')) : undefined
    // In a mockup the device is the picture, so another one takes up as much room as the last.
    const factor =
      isMockups && layer.type === 'screen' && before && values.device
        ? swapScale({ w: layer.w * width, h: layer.h && layer.h * height }, before, values.device)
        : 1
    const { scale } = doc.layers[template.id]?.[id] ?? NO_EDIT
    editLayer(id, factor === 1 ? values : { ...values, scale: scale * factor })
  }
  const wordsOf = (key: string) =>
    key === 'name' ? product.name : key === 'tagline' ? product.tagline : (doc.texts[key] ?? '')
  const write = (key: string, value: string) => {
    if (key !== 'name' && key !== 'tagline')
      change((d) => ({ ...d, texts: { ...d.texts, [key]: value } }), `text-${key}`)
    else if (value.trim() || key === 'tagline')
      useStore.getState().update((p) => ({ ...p, [key]: value }), `product-${key}`)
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

  const card = ({ t, p }: (typeof thumbs)[number]) => (
    <button
      key={t.id}
      type="button"
      aria-pressed={t.id === template.id}
      onClick={() => change((d) => ({ ...d, templateId: t.id }))}
      className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-[#4a4a4a]"
    >
      <b className="mb-1.5 block text-xs">{t.name}</b>
      <span className="flex flex-wrap gap-0.5">
        {sample(p).flatMap((s) =>
          s.frames.map((frame) => {
            const bitmap = drawn[`thumb/${t.id}/${s.job.key}`]?.frames[frame.index]
            return bitmap ? (
              <Picture
                key={frame.id}
                bitmap={bitmap}
                width={isMockups ? 204 : s.job.frame.width > s.job.frame.height ? 100 : 49}
              />
            ) : null
          }),
        )}
      </span>
    </button>
  )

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
          <button type="button" className="btn btn-go ml-3" disabled={exporting} onClick={runExport}>
            {exporting ? 'Rendering…' : isMockups ? 'Export mockup' : 'Export'}
          </button>
        </div>
      </header>
      <ErrorBar />
      <div className="flex min-h-0 grow">
        <nav
          aria-label="Sections"
          className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-edge bg-panel pt-2"
        >
          {(['templates', 'assets', 'mockups'] as const).map((key) => (
            <button
              key={key}
              type="button"
              // The result of an export is shown where it was started.
              disabled={exporting && key !== 'assets'}
              aria-pressed={key === 'assets' ? tab === 'assets' : tab !== 'assets' && isMockups === (key === 'mockups')}
              onClick={() => {
                // Assets belong to whichever of the two is open.
                if (key !== 'assets') setMockups(key === 'mockups')
                setTab(key === 'assets' ? 'assets' : 'templates')
              }}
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
                <path d={ICONS[key]} />
              </svg>
              {key}
            </button>
          ))}
        </nav>
        <aside className="w-60 shrink-0 overflow-auto border-r border-edge bg-panel">
          {tab === 'templates' ? (
            <>
              <MyTemplates
                kit={kit}
                template={template}
                doc={doc}
                own={own.some((t) => t.id === template.id)}
                change={change}
              />
              {own.length > 0 && (
                <Section title="My templates">{thumbs.filter(({ t }) => own.includes(t)).map(card)}</Section>
              )}
              <Section title={isMockups ? 'Mockups' : `Templates · ${kit.name}`}>
                {thumbs.filter(({ t }) => !own.includes(t)).map(card)}
              </Section>
            </>
          ) : (
            <Section title="Assets">
              <p className="text-[11px] text-dim">
                Click a screenshot to place it {isMockups ? 'on the selected device' : 'in the selected frame'}.
              </p>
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
        <Canvas
          artifacts={planned.artifacts}
          drawn={drawn}
          selected={selected}
          onSelect={setSelected}
          editOf={(key, id) => doc.layers[template.id]?.[`${key}/${id}`] ?? NO_EDIT}
          onEdit={(key, id, values, merge) => editLayer(`${key}/${id}`, values, merge)}
          writing={writing}
          onWrite={setWriting}
          wordsOf={wordsOf}
          onWords={write}
          options={
            current && layer ? (
              <LayerOptions
                layer={layer}
                name={layerName(layer)}
                theme={theme}
                asset={inSlot}
                edited={!!doc.layers[template.id]?.[`${current.job.key}/${layer.id}`]}
                canPose={
                  layer.type === 'logo'
                    ? current.artifact.role !== 'icon'
                    : layer.type === 'screen' && layer.frame !== 'plain' && !current.artifact.forbid.includes('device')
                }
                apple={kit.screenshots !== 'android'}
                onPose={pose}
                onColour={(color) =>
                  editLayer(`${current.job.key}/${layer.id}`, { color }, `${current.job.key}/${layer.id}-color`)
                }
                onWrite={() => setWriting({ ...selected, key: current.job.key })}
                onPick={() => setTab('assets')}
                onAssign={assign}
                onReset={() => resetLayer(`${current.job.key}/${layer.id}`)}
              />
            ) : null
          }
          onSettle={(zoom, keys) => setSight({ zoom, keys })}
        />
        <aside className="w-68 shrink-0 overflow-auto border-l border-edge bg-panel">
          <Section title={isMockups ? 'All sizes' : 'Whole kit'}>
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
            {!isMockups && (
              <>
                <label className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-[11px] text-[#c4c4c4]">
                  Headline
                  <select
                    className="rounded border border-line bg-edge px-1.5 py-1 text-xs"
                    value={fontId(theme.font)}
                    onChange={(e) => setTheme('font', e.target.value)}
                  >
                    {FONT_IDS.map((id) => (
                      <option key={id} value={id}>
                        {FONTS[id].name}
                      </option>
                    ))}
                  </select>
                </label>
                <Slider
                  name="Text size"
                  value={theme.textScale}
                  min={0.7}
                  max={1.3}
                  step={0.05}
                  onChange={(v) => setTheme('textScale', v)}
                />
              </>
            )}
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
          {isMockups && all.some((s) => s.job.scene.layers.some(usesApple)) && (
            <p className="px-2.5 py-2 text-[11px] text-warn">
              Apple’s marketing guidelines object to 3D imitations of its products. Check them before publishing a
              mockup with an Apple-style device.
            </p>
          )}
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
                <p className="text-[11px] text-dim">Front first. Drag a row to change what covers what.</p>
                <ul>
                  {[...layers].reverse().map((l) => {
                    const id = `${current.job.key}/${l.id}`
                    const hidden = doc.layers[template.id]?.[id]?.hidden ?? false
                    return (
                      <li
                        key={l.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', l.id)
                          setDragged(l.id)
                        }}
                        onDragOver={(e) => dragged && e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault()
                          if (dragged && dragged !== l.id)
                            reorder(
                              dragged,
                              layers.findIndex((x) => x.id === l.id),
                            )
                        }}
                        onDragEnd={() => setDragged('')}
                        className={`flex cursor-grab border-b border-edge ${layer?.id === l.id ? 'bg-[#4f4f4f]' : ''} ${dragged === l.id ? 'opacity-40' : ''}`}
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
                          title={l.type === 'text' ? 'Double-click to edit the words' : undefined}
                          onDoubleClick={() =>
                            l.type === 'text' &&
                            setWriting({ key: current.job.key, layer: l.id, index: selected.index })
                          }
                          onKeyDown={(e) => {
                            const by = e.altKey ? { ArrowUp: 1, ArrowDown: -1 }[e.key] : undefined
                            if (!by) return
                            e.preventDefault()
                            reorder(l.id, layers.indexOf(l) + by)
                          }}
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
