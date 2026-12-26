import {
  allowedOn,
  assetForLayer,
  captionField,
  capturesToPick,
  choicesFor,
  deviceIn,
  emptyDocument,
  type Hinge as Hinged,
  isChanged,
  layerBy,
  type Plan,
  type PlannedScene,
  placedIn,
  placeKey,
  placeOfLayer,
  plan,
  type ScreenLayer,
  templatesOf,
  themeFor,
  withScreen,
  withWords,
  withWordsForAll,
} from '@storelit/core'
import { type Artifact, kitById, MOCKUPS } from '@storelit/kits'
import { isCapture, type KitDocument, type LayerEdit, NO_EDIT, SIDES } from '@storelit/schema'
import { FONT_IDS, FONTS, fontId, type Layer, type Template, templatesFor } from '@storelit/templates'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { Canvas, type Selected, type Spot } from './Canvas'
import { type Aim, type Pointed, useDrops } from './Drop'
import { ExportSheet } from './ExportSheet'
import { useHere } from './here'
import { KeepTemplate } from './Keep'
import { KitDevices } from './KitDevices'
import { LayerOptions } from './LayerOptions'
import { Picker } from './Picker'
import { Editing, ExportButton, Hinge, More, type Open, useFolding, useKeeping } from './Preset'
import { Section, Slider, useUndoKeys } from './parts'
import { AREAS, areaPath, Shell } from './Shell'
import { TemplateCard } from './TemplateCard'
import { Tray, toAssets } from './Tray'
import { usePreviews, type Wanted } from './usePreviews'
import { shown } from './view'

/** What a template's card shows. */
const sample = (p: Plan) =>
  p.artifacts.find((a) => a.artifact.role === 'screenshot' || a.artifact.role === 'mockup')?.scenes ?? []

const LAYER_NAMES: Record<Layer['type'], string> = {
  text: 'Text',
  screen: 'Screenshot',
  logo: 'Logo',
  shape: 'Shape',
  set: 'Set',
  thing: 'Object',
  art: 'Your art',
}
const layerName = (l: Layer) =>
  l.type === 'art' && l.on ? 'Piece' : l.type === 'set' && l.part === 'front' ? 'Set, in front' : LAYER_NAMES[l.type]

/** One slide's number, or the first and last of a picture that runs over several. */
const numbersOf = ({ frames }: PlannedScene) =>
  frames.length > 1 ? `${frames[0]!.number}–${frames.at(-1)!.number}` : `${frames[0]!.number}`

/** A picture as the canvas and the layers call it. */
const nameOf = (scene: PlannedScene & { artifact: Artifact }) =>
  scene.artifact.role === 'mockup' ? scene.artifact.label : `${scene.artifact.label} ${numbersOf(scene)}`

/** Whether there is something about a layer to reset. In a mockup the hinge is not among it. */
const isEdited = (edit: LayerEdit | undefined, isMockup: boolean) => {
  if (!edit || !isMockup) return !!edit
  const { fold: _, ...rest } = edit
  return Object.entries({ ...NO_EDIT, ...rest }).some(([k, v]) => v !== NO_EDIT[k as keyof LayerEdit])
}

const NO_TEMPLATES: Template[] = []
export function Editor({ kitId }: { kitId: string }) {
  useUndoKeys(kitId)
  return <Workspace key={kitId} kitId={kitId} />
}

/** A store's pictures, or a mockup in flat colour, which is made of layers too. That one is `open` on one device. */
export function Workspace({ kitId, open, preset }: { kitId: string; open?: Open; preset?: Template }) {
  const isMockups = kitId === MOCKUPS.id
  const { product, update } = useHere()
  const [sight, setSight] = useState<{ zoom: number; keys: string[] }>({ zoom: 1, keys: [] })
  /** The words being typed on the canvas. */
  const [writing, setWriting] = useState<Selected | null>(null)
  // What is written is left out of the drawing, but only once it was drawn: the field takes its look from there.
  const [replaced, setReplaced] = useState<Selected | null>(null)
  const [dragged, setDragged] = useState('')
  const [picked, setSelected] = useState<Selected>({
    key: '',
    layer: '',
    index: 0,
  })
  /** The export sheet of a kit. That of a mockup belongs to its page. */
  const [asking, setAsking] = useState(false)

  const kit = kitById(kitId)
  const subject = useMemo(() => ({ kits: kit ? [kit] : [] }), [kit])
  const mine = useStore((s) => s.mine) ?? NO_TEMPLATES
  const own = kit ? templatesFor(kit.id, mine) : []
  const stored = product.documents[kitId]
  // Kept between renders: every finished picture renders this again, and planning all templates each time is slow.
  const templates = useMemo(() => (kit ? templatesOf(product, kit, mine) : []), [product, kit, mine])
  const template = preset ?? templates.find((t) => t.id === stored?.templateId) ?? templates[0]
  const foldAt = useFolding(open?.at)
  const keeping = useKeeping(open?.at)
  const doc = useMemo(() => stored ?? (template ? emptyDocument(template.id) : undefined), [stored, template])
  const format = open?.format
  const planned = useMemo(() => {
    if (!kit || !template || !doc) return null
    if (!format) return plan(product, kit, template, doc)
    // One canvas at a time. Which of them are exported is chosen in the sheet, and each can be seen.
    const all = plan(product, kit, template, { ...doc, disabled: [] })
    return { ...all, artifacts: all.artifacts.filter((a) => a.artifact.id === format) }
  }, [product, kit, template, doc, format])
  const thumbs = useMemo(
    () => (!open && kit && doc ? templates.map((t) => ({ t, p: plan(product, kit, t, doc) })) : []),
    [open, product, kit, templates, doc],
  )
  const ratio = Math.min(2, devicePixelRatio)

  const wanted: Wanted[] = [
    ...(planned?.artifacts.flatMap((a) =>
      a.scenes.map((s) => {
        // Sharp for what is in sight, in steps, so that zooming does not redraw at every notch.
        const zoom = sight.keys.includes(s.job.key) ? 2 ** (Math.ceil(Math.log2(sight.zoom * ratio) * 2) / 2) : 1
        return {
          key: s.job.key,
          // While words are typed, the field on the canvas stands in for them.
          job: replaced?.key === s.job.key ? { ...s.job, hidden: [...s.job.hidden, replaced.layer] } : s.job,
          width: Math.min(a.artifact.size.width, Math.round(shown(a.artifact) * zoom)),
        }
      }),
    ) ?? []),
    ...thumbs.flatMap(({ t, p }) =>
      sample(p).map((s) => ({
        key: `thumb/${t.id}/${s.job.key}`,
        job: s.job,
        width: Math.round(96 * ratio),
      })),
    ),
  ]
  const { drawn, waits, lastMs, busy: drawing } = usePreviews(wanted)
  useEffect(() => {
    if (!writing) setReplaced(null)
    else if (drawn[writing.key]?.report.layers.some((l) => l.id === writing.layer && l.words)) setReplaced(writing)
  }, [writing, drawn])

  const all = planned?.artifacts.flatMap((a) => a.scenes.map((s) => ({ ...s, artifact: a.artifact }))) ?? []
  // What is selected in one canvas of a mockup is so in the others, as all have the same layers.
  const selected =
    open && picked.layer && all[0] && !all.some((s) => s.job.key === picked.key)
      ? { ...picked, key: all[0].job.key }
      : picked
  const current: (PlannedScene & { artifact: Artifact }) | undefined =
    all.find((s) => s.job.key === selected.key) ?? all[0]
  const platform =
    kit?.screenshots && product.types.includes('android') && product.types.includes('ios') ? kit.screenshots : undefined
  const spot = useRef<Spot>(() => undefined)
  const editIn = (key: string, id: string) => (template ? doc?.layers[template.id]?.[`${key}/${id}`] : undefined)
  /** The device of a mockup's layer. A capture for it is one for its place. */
  const placeOf = (key: string, l: ScreenLayer) => ({ ...placeOfLayer(l, editIn(key, l.id)), shown: deviceIn(l) })
  /** The device under the pointer, else that of the slide there, else what is selected. */
  function aim(at: Pointed, own: boolean): Aim & { on: Selected } {
    const under = spot.current(at, own ? ['screen'] : ['screen', 'logo'])
    const scene = all.find((s) => s.job.key === under?.key) ?? current
    if (!kit || !template || !scene) return { key: '', name: '', on: selected }
    const chosen = under?.layer || (scene === current ? selected.layer : '')
    const layers = scene.job.scene.layers.filter((l) => !scene.job.hidden.includes(l.id))
    const screens = layers.filter((l) => l.type === 'screen')
    const logos = own ? [] : layers.filter((l) => l.type === 'logo')
    const layer = [...screens, ...logos].find((l) => l.id === chosen) ?? screens[0] ?? logos[0]
    const { artifact, job } = scene
    return {
      key: `${job.key}/${layer?.id}`,
      name: nameOf(scene),
      on: { key: job.key, layer: layer?.id ?? '', index: under?.index ?? (scene === current ? selected.index : 0) },
      target:
        layer?.type === 'screen'
          ? {
              on: 'picture',
              kit,
              templateId: template.id,
              artifact,
              slot: layer.slot,
              key: placeKey(template, artifact, job.scene.id, layer.slot),
              ...(isMockups ? { place: placeOf(job.key, layer) } : {}),
            }
          : layer && { on: 'logo' },
    }
  }
  const drops = useDrops({
    aim,
    platform,
    onDrop: ({ on }) => {
      setWriting(null)
      setSelected(on)
    },
  })

  if (!kit || !template || !doc || !planned)
    return (
      <p className="p-6">
        This kit has no template yet.{' '}
        <a className="underline" href={areaPath(product.id, 'kits')}>
          Back to kits
        </a>
      </p>
    )

  const theme = themeFor(template, doc)
  const layers = current?.job.scene.layers ?? []
  /** Whether this template has devices to switch off. */
  const framed = all.some((s) => s.job.scene.layers.some((l) => l.type === 'screen' && l.frame !== 'plain'))
  // Each picture says it for itself. Here once is enough.
  const deviceNotes = planned.issues.filter(
    (i, n, all) =>
      ['apple-style', 'device-frames', 'screen-shape', 'capture-size', 'other-system', 'other-device', 'set'].includes(
        i.rule,
      ) && all.findIndex((other) => other.message === i.message) === n,
  )
  const layer = layers.find((l) => l.id === selected.layer)

  const change = (patch: (d: KitDocument) => KitDocument, merge?: string, saved?: Template) =>
    update(
      (p) => {
        const now = p.documents[kit.id] ?? emptyDocument(template.id)
        return { ...p, documents: { ...p.documents, [kit.id]: patch({ ...now, templateId: template.id }) } }
      },
      merge,
      saved,
    )
  const editLayer = (id: string, values: Partial<LayerEdit>, merge?: string) =>
    change((d) => {
      const mine = d.layers[template.id] ?? {}
      return { ...d, layers: { ...d.layers, [template.id]: { ...mine, [id]: { ...NO_EDIT, ...mine[id], ...values } } } }
    }, merge)
  const resetLayer = (id: string) =>
    change((d) => {
      const { [id]: own, ...rest } = d.layers[template.id] ?? {}
      // How far a mockup's phone is open is the same in every size, so it is no part of this one.
      const kept = isMockups && own?.fold !== undefined ? { [id]: { ...NO_EDIT, fold: own.fold } } : {}
      return { ...d, layers: { ...d.layers, [template.id]: { ...rest, ...kept } } }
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
  /** What the selected device was made for, which says what else can be there. */
  const spotFor =
    current && layer?.type === 'screen'
      ? placedIn(product, kit, template, doc, planned).find((p) => p.key === `${current.job.key}/${layer.id}`)
      : undefined
  const place =
    current && screen?.type === 'screen'
      ? placeKey(template, current.artifact, current.job.scene.id, screen.slot)
      : undefined
  const inSlot =
    current && screen?.type === 'screen' && place
      ? assetForLayer(kit, product, current.artifact, doc, screen, place, editIn(current.job.key, screen.id))
      : undefined
  const assign = (assetId: string | null | undefined, on = screen) => {
    if (!current || on?.type !== 'screen') return
    const key = placeKey(template, current.artifact, current.job.scene.id, on.slot)
    change((d) => withScreen(kit, d, current.artifact, on.slot, key, assetId))
  }
  const pose = (values: Pick<LayerEdit, 'pose' | 'device' | 'fold'>) => {
    if (!current || !layer) return
    editLayer(`${current.job.key}/${layer.id}`, values)
  }
  /** The capture a text is about, and what it says there. */
  const captionOf = (key: string) => {
    const field = captionField(key)
    const about = product.assets.find((a) => a.id === current?.captions[key])
    return { about, words: field && about?.[field] }
  }
  const wordsOf = (key: string) => current?.job.texts[key] ?? doc.texts[key] ?? ''
  const write = (key: string, value: string) => {
    // Cleared words stay cleared only where the capture's would show in their place.
    if (key !== 'name' && key !== 'tagline')
      change((d) => withWords(d, key, value || captionOf(key).words ? value : null), `text-${key}`)
    else if (value.trim() || key === 'tagline') update((p) => ({ ...p, [key]: value }), `product-${key}`)
  }
  /** Gives this kit's words, or one text, to the captures they are about. */
  const share = (only?: string) => {
    if (stored) update((p) => withWordsForAll(p, kit, template, p.documents[kit.id] ?? doc, only))
  }
  const ownWords = all.some((s) => Object.keys(s.captions).some((key) => doc.texts[key]?.trim()))
  const allowed = product.assets.filter((a) => allowedOn(kit, product, a))
  const captures = allowed.filter(isCapture)
  /** The hinges of a mockup by the names of its phones. Every size of the picture has the same ones. */
  const hinges: Record<string, Hinged> = Object.assign({}, ...all.map((s) => s.hinges).reverse())
  /** What a mockup's device shows, or a folding phone on each of its screens. */
  const sides: ScreenLayer[] =
    current && screen?.type === 'screen'
      ? open && hinges[screen.id]
        ? SIDES.map((side) => layerBy(screen, side))
        : [screen]
      : []
  const named = current && nameOf(current)
  const screens = layers.filter((l) => l.type === 'screen').length

  const card = ({ t, p }: (typeof thumbs)[number]) => (
    <TemplateCard
      key={t.id}
      name={t.name}
      scenes={sample(p)}
      chosen={t.id === template.id}
      drawn={(s) => drawn[`thumb/${t.id}/${s.job.key}`]}
      waits={(s) => waits(`thumb/${t.id}/${s.job.key}`)}
      widthOf={(s) => (s.job.frame.width > s.job.frame.height ? 100 : 49)}
      onClick={() => t.id !== template.id && change((d) => ({ ...d, templateId: t.id }))}
    />
  )

  const remarks = deviceNotes.map((i) => (
    <p key={i.message} className="text-[11px] text-warn">
      {i.message}
      {i.rule === 'device-frames' && kit.deviceNote && (
        <span className="block text-dim">
          Read on {new URL(kit.deviceNote.source).host}, {kit.deviceNote.checkedOn}.
        </span>
      )}
    </p>
  ))
  const canvas = (
    <Canvas
      key={format}
      alone={!!open}
      artifacts={planned.artifacts}
      drawn={drawn}
      waits={waits}
      busy={drawing}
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
            edited={isEdited(editIn(current.job.key, layer.id), isMockups)}
            canPose={
              layer.type === 'logo'
                ? current.artifact.role !== 'icon'
                : layer.type === 'screen' && layer.frame !== 'plain' && !current.artifact.forbid.includes('device')
            }
            devices={open ? undefined : spotFor ? choicesFor(kit, spotFor) : []}
            hinge={hinges[layer.id]}
            bare={!!current.job.bare}
            words={
              layer.type === 'text' && doc.texts[layer.text] !== undefined
                ? {
                    canShare: !!captionOf(layer.text).about && !!doc.texts[layer.text]?.trim(),
                    canGoBack: !!captionOf(layer.text).words,
                  }
                : undefined
            }
            onShare={() => layer.type === 'text' && share(layer.text)}
            onGoBack={() => layer.type === 'text' && change((d) => withWords(d, layer.text, null))}
            onPose={pose}
            onFold={(fold) =>
              open
                ? foldAt(layer.id, fold)
                : editLayer(`${current.job.key}/${layer.id}`, { fold }, `${current.job.key}/${layer.id}-fold`)
            }
            onColour={(color) =>
              editLayer(`${current.job.key}/${layer.id}`, { color }, `${current.job.key}/${layer.id}-color`)
            }
            onWrite={() => setWriting({ ...selected, key: current.job.key })}
            onPick={toAssets}
            onAssign={assign}
            onReset={() => resetLayer(`${current.job.key}/${layer.id}`)}
          />
        ) : null
      }
      onSettle={(zoom, keys) => setSight({ zoom, keys })}
      spot={spot}
      aimed={drops.over?.on}
    />
  )
  const panel = (
    <>
      <Section title={isMockups ? 'All canvases' : 'Whole kit'}>
        <div className="flex justify-between text-[11px] text-dim">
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
            <label className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-[11px] text-dim">
              Headline
              <select
                className="rounded border border-line bg-app px-1.5 py-1 text-xs"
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
            {ownWords && (
              <button
                type="button"
                className="btn"
                title="Puts the headlines written here on their screenshots. Kits with words of their own keep them."
                onClick={() => share()}
              >
                Use these headlines in every kit
              </button>
            )}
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
      {open && current && (
        <Section title={screens > 1 && screen ? `Screen · ${screen.id.replace(/-/g, ' ')}` : 'Screen'}>
          {sides.map((on) => {
            const isOn = on.slot === (screen as ScreenLayer).slot
            const both = sides.length > 1
            return (
              <div key={on.slot} className="space-y-1.5">
                {both && (
                  <p className="text-[11px] text-dim">
                    <b className={`font-medium ${isOn ? 'text-text' : ''}`}>
                      {on.slot.startsWith('cover') ? 'Outer' : 'Inner'} screen
                    </b>
                  </p>
                )}
                <Picker
                  assets={capturesToPick(product, captures, placeOf(current.job.key, on))}
                  all={captures}
                  used={(isOn ? inSlot : current.behind?.[on.id])?.id}
                  device={deviceIn(on)}
                  both={both}
                  onPick={(id) => assign(id, on)}
                />
              </div>
            )
          })}
        </Section>
      )}
      {open && <Hinge at={open.at} hinges={hinges} />}
      {open && deviceNotes.length > 0 && <Section title="Notes">{remarks}</Section>}
      {!open && framed && (
        <Section title="Devices">
          <KitDevices product={product} kit={kit} template={template} doc={doc} planned={planned} change={change} />
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={doc.devices}
              onChange={(e) => change((d) => ({ ...d, devices: e.target.checked }))}
            />
            Device frames
          </label>
          <p className="text-[11px] text-dim">
            {doc.devices
              ? 'Switched off, only the screenshots stay, each exactly where it is now.'
              : 'Only the screenshots, each exactly where it is on its device.'}
          </p>
          {remarks}
        </Section>
      )}
      {current && (
        <>
          <Section title={`Layers · ${named}`}>
            {!isMockups && (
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
            )}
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
                    className={`flex cursor-grab border-b border-edge ${layer?.id === l.id ? 'bg-picked' : ''} ${dragged === l.id ? 'opacity-40' : ''}`}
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
                        l.type === 'text' && setWriting({ key: current.job.key, layer: l.id, index: selected.index })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Delete' || e.key === 'Backspace') return editLayer(id, { hidden: true })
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
    </>
  )
  const menu = (
    <KeepTemplate
      kit={kit}
      template={template}
      doc={doc}
      own={own.some((t) => t.id === template.id)}
      change={change}
      {...keeping}
    />
  )
  const note = (
    <span data-testid="redraw" hidden>
      {lastMs > 0 && `redraw ${lastMs} ms`}
    </span>
  )
  if (open)
    return (
      <Editing
        open={open}
        made={template}
        can
        menu={menu}
        note={note}
        panel={panel}
        over={drops.note}
        {...drops.spread}
      >
        {canvas}
      </Editing>
    )
  return (
    <Shell
      area="kits"
      path={[
        { name: AREAS.kits, href: areaPath(product.id, 'kits') },
        {
          name: kit.name,
          note: `${template.name}${isChanged(doc, template.id) ? ', changed' : own.includes(template) ? ', yours' : ''}`,
        },
      ]}
      note={note}
      tools={
        <>
          <More of="template">{menu}</More>
          <ExportButton onClick={() => setAsking(true)}>&nbsp;kit</ExportButton>
        </>
      }
      {...drops.spread}
    >
      {drops.note}
      {asking && <ExportSheet of={subject} title={kit.name} onClose={() => setAsking(false)} />}
      <div className="flex h-full flex-col">
        <div className="edit edit-kit grow">
          <aside
            aria-label="Templates"
            className="picks"
            ref={(all) =>
              all?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
            }
          >
            {own.length > 0 && (
              <Section title="My templates">{thumbs.filter(({ t }) => own.includes(t)).map(card)}</Section>
            )}
            <Section title={`Templates · ${kit.name}`}>{thumbs.filter(({ t }) => !own.includes(t)).map(card)}</Section>
          </aside>
          {canvas}
          <aside className="insp" aria-label="Settings">
            {panel}
          </aside>
        </div>
        <Tray
          assets={allowed}
          used={inSlot?.id}
          note={
            allowed.length === 0
              ? 'No screenshots for this kit yet.'
              : screen?.type === 'screen'
                ? `Click one to put it in ${named}${screens > 1 && layer === screen ? ', where the selected one is' : ''}.`
                : `${named} has no place for a screenshot.`
          }
          disabled={screen?.type !== 'screen'}
          platform={platform}
          onPick={assign}
        />
      </div>
    </Shell>
  )
}
