import type { PlannedArtifact } from '@storelit/core'
import { fontFamily, type LayerBox } from '@storelit/render'
import type { LayerEdit, Pose } from '@storelit/schema'
import type { Layer } from '@storelit/templates'
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fontReady } from '../worker/fonts'
import type { Drawn } from '../worker/render.worker'
import { hit, Picture, Spinner } from './Frame'
import {
  arrange,
  type Box,
  fit,
  type Handle,
  handlesFor,
  holds,
  type Item,
  middle,
  type Point,
  resized,
  tilted,
  toCanvas,
  touches,
  turn,
  type View,
  within,
  zoomAt,
} from './view'

export interface Selected {
  key: string
  layer: string
  index: number
}
/** Finds the slide at a point of the screen, and the topmost of its layers of some types. */
export type Spot = (at: { clientX: number; clientY: number }, types: Layer['type'][]) => Selected | undefined
interface Props {
  artifacts: PlannedArtifact[]
  /** One picture by itself. What it is called and how large it is stands above the canvas already. */
  alone?: boolean
  drawn: Record<string, Drawn>
  /** Whether a slide has no picture yet but will get one. */
  waits(key: string): boolean
  /** Something here is still to be drawn as it is now. */
  busy: boolean
  selected: Selected
  onSelect(s: Selected): void
  editOf(key: string, layer: string): LayerEdit
  onEdit(key: string, layer: string, values: Partial<LayerEdit>, merge?: string): void
  /** The words being typed, on the slide itself. */
  writing: Selected | null
  onWrite(s: Selected | null): void
  wordsOf(text: string): string
  onWords(text: string, value: string): void
  /** Shown in the bar above the canvas for the selected layer. */
  options: ReactNode
  /** The zoom and the slides in sight, once movement stops. */
  onSettle(zoom: number, inSight: string[]): void
  /** Filled by the canvas. */
  spot: RefObject<Spot>
  /** Where something that is being dragged would go. */
  aimed: Selected | undefined
}
type Drag =
  | { kind: 'pan'; from: Point; view: View }
  | {
      kind: 'move'
      item: Item
      layer: string
      from: Point
      edit: LayerEdit
      box: Box
      moved: boolean
      merge: string
      click?: Selected
    }
  | {
      kind: 'size'
      item: Item
      layer: string
      handle: Handle
      edit: LayerEdit
      box: Box
      seen?: Box
      rotation: number
      merge: string
    }
  | {
      kind: 'turn'
      item: Item
      layer: string
      from: number
      centre: Point
      edit: LayerEdit
      rotation: number
      merge: string
    }
  | { kind: 'tilt'; item: Item; layer: string; from: Point; pose: Pose; merge: string }
  | { kind: 'pinch'; distance: number; at: Point; view: View }

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable]')
/** A layer's box as drawn, in canvas units. */
function boxOf(item: Item, d: Drawn, layerId: string) {
  const l = d.report.layers.find((x) => x.id === layerId)
  if (!l) return undefined
  const s = item.frame / d.width
  const box = { x: item.x + l.x * s, y: item.y + l.y * s, w: l.w * s, h: l.h * s, rotation: l.rotation }
  if (!l.posed || !l.ink) return { ...box, seen: undefined }
  const { ink } = l
  const off = turn({ x: (ink.x + ink.w / 2) * s, y: (ink.y + ink.h / 2) * s }, l.rotation)
  const c = middle(box)
  const w = ink.w * s
  const h = ink.h * s
  return { ...box, seen: { x: c.x + off.x - w / 2, y: c.y + off.y - h / 2, w, h } }
}
/** A shape often fills the slide, and a set always does. */
const fills = (l: Layer) => l.type === 'shape' || l.type === 'set'
const angle = (centre: Point, p: Point) => (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI

function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current!
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref])
  return size
}

export function Canvas(props: Props) {
  const { artifacts, drawn, waits, selected, onSelect } = props
  const { items, groups, bounds } = useMemo(() => arrange(artifacts.filter((a) => a.scenes.length > 0)), [artifacts])
  const area = useRef<HTMLDivElement>(null)
  const size = useSize(area)
  const [stored, setView] = useState<View | null>(null)
  const view = stored ?? fit(bounds, size.w ? size : { w: 900, h: 700 }, 40, 'top')
  const [space, setSpace] = useState(false)
  const [grabbing, setGrabbing] = useState(false)
  const [guide, setGuide] = useState<{ x?: number; y?: number }>({})
  const drag = useRef<Drag | null>(null)
  const pointers = useRef(new Map<number, Point>())

  const item = items.find((i) => i.key === selected.key)
  const layer = item?.scene.job.scene.layers.find((l) => l.id === selected.layer)
  const box = item && layer && drawn[item.key] ? boxOf(item, drawn[item.key]!, layer.id) : undefined

  // The layer is hidden while its words are typed, so its look is remembered from the last drawing that had it.
  const styles = useRef(new Map<string, WordsBox>())
  for (const i of items) {
    const d = drawn[i.key]
    for (const l of d?.report.layers ?? [])
      if (d && l.words)
        styles.current.set(`${i.key}/${l.id}`, { ...boxOf(i, d, l.id)!, words: l.words, unit: i.frame / d.width })
  }
  const writingOn = props.writing && items.find((i) => i.key === props.writing!.key)
  const writingLayer = writingOn?.scene.job.scene.layers.find((l) => l.id === props.writing!.layer)
  const style = props.writing && styles.current.get(`${props.writing.key}/${props.writing.layer}`)
  const written = writingLayer?.type === 'text' && style ? { layer: writingLayer, box: style } : undefined

  // Listeners that live outside React's render read the latest values here.
  const now = useRef({ view, size, items, bounds, props, item, layer })
  now.current = { view, size, items, bounds, props, item, layer }

  const show = (b: Box) => setView(fit(b, now.current.size, 48))
  const step = (factor: number) =>
    setView(zoomAt(now.current.view, { x: now.current.size.w / 2, y: now.current.size.h / 2 }, factor))
  const actual = () => step(1 / now.current.view.z)

  const { z } = view
  const sight = { ...toCanvas(view, { x: 0, y: 0 }), w: size.w / z, h: size.h / z }
  const inSight = items.filter((i) => touches(i, sight)).map((i) => i.key)
  const settled = inSight.join()
  useEffect(() => {
    const t = setTimeout(() => now.current.props.onSettle(z, settled ? settled.split(',') : []), 120)
    return () => clearTimeout(t)
  }, [z, settled])

  // React listens to the wheel passively, which cannot stop the browser from zooming the page.
  useEffect(() => {
    const el = area.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const v = now.current.view
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? now.current.size.h : 1
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect()
        const by = Math.max(-60, Math.min(60, e.deltaY * unit))
        setView(zoomAt(v, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-by * 0.006)))
      } else {
        const flat = e.shiftKey && !e.deltaX
        setView({ ...v, x: v.x - (flat ? e.deltaY : e.deltaX) * unit, y: v.y - (flat ? 0 : e.deltaY) * unit })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: the handlers read `now`, which is always current
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || document.querySelector('dialog[open]')) return
      const { props: p, item: on, layer: l, bounds: all } = now.current
      const ctrl = e.ctrlKey || e.metaKey
      const free = e.target === document.body || area.current!.contains(e.target as Node)
      if (e.key === ' ' && free) {
        e.preventDefault()
        setSpace(true)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        step(1.25)
      } else if (e.key === '-') {
        e.preventDefault()
        step(0.8)
      } else if (e.key === '0') {
        e.preventDefault()
        actual()
      } else if (!ctrl && e.key === '1') show(all)
      else if (!ctrl && e.key === '2' && on) show(on)
      else if (e.key === 'Enter' && on && l?.type === 'text' && area.current === e.target) {
        e.preventDefault()
        p.onWrite({ ...p.selected })
      } else if (e.key === 'Escape') p.onSelect({ key: on?.key ?? '', layer: '', index: 0 })
      else if (on && l && (e.key === 'Delete' || e.key === 'Backspace') && free)
        p.onEdit(on.key, l.id, { hidden: true })
      else if (on && l && !ctrl && e.key.startsWith('Arrow') && free) {
        e.preventDefault()
        const by = e.shiftKey ? 10 : 1
        const edit = p.editOf(on.key, l.id)
        const x = e.key === 'ArrowLeft' ? -by : e.key === 'ArrowRight' ? by : 0
        const y = e.key === 'ArrowUp' ? -by : e.key === 'ArrowDown' ? by : 0
        const { width, height } = on.artifact.size
        p.onEdit(on.key, l.id, { dx: edit.dx + x / width, dy: edit.dy + y / height }, `nudge-${on.key}/${l.id}`)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      setSpace(false)
      if (area.current!.contains(e.target as Node)) e.preventDefault()
    }
    const blur = () => setSpace(false)
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', blur)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', blur)
    }
  }, [])

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = area.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  /** The slide under a point of the canvas, and the topmost layer there, of some types only if told so. */
  function find(p: Point, types?: Layer['type'][]) {
    const on = items.find((i) => holds(i, p))
    if (!on) return undefined
    const d = drawn[on.key]
    const s = d ? d.width / on.frame : 1
    return {
      item: on,
      index: Math.min(on.scene.job.scene.span - 1, Math.floor((p.x - on.x) / on.frame)),
      layer:
        d &&
        hit(
          types ? d.report.layers.filter((l) => types.includes(l.type)) : d.report.layers,
          (p.x - on.x) * s,
          (p.y - on.y) * s,
        )?.id,
    }
  }
  props.spot.current = (point, types) => {
    const p = local(point)
    const found = p.x >= 0 && p.y >= 0 && p.x <= size.w && p.y <= size.h && find(toCanvas(view, p), types)
    return found ? { key: found.item.key, layer: found.layer ?? '', index: found.index } : undefined
  }
  const aimedAt = items.find((i) => i.key === props.aimed?.key)
  const aimedBox = aimedAt && drawn[aimedAt.key] && boxOf(aimedAt, drawn[aimedAt.key]!, props.aimed!.layer)

  function press(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('textarea')) return
    if (props.writing) props.onWrite(null)
    const at = local(e)
    pointers.current.set(e.pointerId, at)
    area.current!.setPointerCapture(e.pointerId)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      drag.current = {
        kind: 'pinch',
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        view,
      }
      return
    }
    const pan = () => {
      drag.current = { kind: 'pan', from: at, view }
      setGrabbing(true)
    }
    if (e.button === 1 || space) return pan()
    if (e.button !== 0) return
    const p = toCanvas(view, at)
    const merge = `drag-${performance.now()}`
    const grip = (e.target as HTMLElement).dataset.grip
    if (grip && item && layer && box) {
      const edit = props.editOf(item.key, layer.id)
      const start = { item, layer: layer.id, edit, rotation: box.rotation, merge }
      const centre = middle(box)
      const pose = layer.type === 'screen' || layer.type === 'logo' ? layer.pose : undefined
      drag.current =
        grip === 'tilt' && pose
          ? { kind: 'tilt', item, layer: layer.id, from: at, pose, merge }
          : grip === 'turn'
            ? { kind: 'turn', ...start, centre, from: angle(centre, p) }
            : { kind: 'size', ...start, box, seen: box.seen, handle: grip.split(',').map(Number) as unknown as Handle }
      return
    }
    const found = find(p)
    // The selected layer can be dragged by any part of its box, also where a shape covers it or beside the slide.
    if (item && layer && box && within(box.seen ?? box, box.rotation, p) && (!found || found.item === item)) {
      const above = item.scene.job.scene.layers.find((l) => l.id === found?.layer)
      if (!above || fills(above) || !fills(layer)) {
        drag.current = {
          kind: 'move',
          item,
          layer: layer.id,
          from: p,
          edit: props.editOf(item.key, layer.id),
          box,
          moved: false,
          merge,
          click: { key: item.key, layer: found?.layer ?? '', index: found?.index ?? selected.index },
        }
        return
      }
    }
    if (!found) {
      onSelect({ key: selected.key, layer: '', index: selected.index })
      return pan()
    }
    const on = found.item.scene.job.scene.layers.find((l) => l.id === found.layer)
    const already = found.item.key === selected.key && found.layer === selected.layer
    onSelect({ key: found.item.key, layer: found.layer ?? '', index: found.index })
    const from = found.layer && boxOf(found.item, drawn[found.item.key]!, found.layer)
    // It moves only once selected, so dragging a background pans.
    if (!from || (on && fills(on) && !already)) return pan()
    drag.current = {
      kind: 'move',
      item: found.item,
      layer: found.layer!,
      from: p,
      edit: props.editOf(found.item.key, found.layer!),
      box: from,
      moved: false,
      merge,
    }
  }

  function moved(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return
    const at = local(e)
    pointers.current.set(e.pointerId, at)
    const d = drag.current
    if (!d) return
    if (d.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      if (!b) return
      const to = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const next = zoomAt(d.view, d.at, Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, d.distance))
      setView({ ...next, x: next.x + to.x - d.at.x, y: next.y + to.y - d.at.y })
      return
    }
    if (d.kind === 'pan') return setView({ ...d.view, x: d.view.x + at.x - d.from.x, y: d.view.y + at.y - d.from.y })
    if (d.kind === 'tilt') {
      const pose = tilted(d.pose, { x: at.x - d.from.x, y: at.y - d.from.y }, e.shiftKey)
      return props.onEdit(d.item.key, d.layer, { pose }, d.merge)
    }
    const p = toCanvas(view, at)
    const frame = { w: d.item.frame, h: d.item.h }
    if (d.kind === 'size') {
      const l = d.item.scene.job.scene.layers.find((x) => x.id === d.layer)!
      props.onEdit(d.item.key, d.layer, resized(l, d, d.handle, p, frame), d.merge)
    } else if (d.kind === 'turn') {
      const total = d.rotation + angle(d.centre, p) - d.from
      const near = Math.round(total / 15) * 15
      const snapped = e.shiftKey || Math.abs(total - Math.round(total / 90) * 90) < 2 ? near : total
      let rotation = d.edit.rotation + snapped - d.rotation
      rotation = Math.round((((((rotation + 180) % 360) + 360) % 360) - 180) * 10) / 10
      props.onEdit(d.item.key, d.layer, { rotation }, d.merge)
    } else {
      let x = p.x - d.from.x
      let y = p.y - d.from.y
      if (!d.moved && Math.hypot(x, y) * z < 4) return
      d.moved = true
      if (e.shiftKey) {
        if (Math.abs(x) > Math.abs(y)) y = 0
        else x = 0
      }
      // Settles on the middle of the slide it is over, unless Alt is held.
      const c = middle(d.box)
      const index = Math.max(0, Math.min(d.item.scene.job.scene.span - 1, Math.floor((c.x + x - d.item.x) / frame.w)))
      const mid = { x: d.item.x + (index + 0.5) * frame.w, y: d.item.y + frame.h / 2 }
      const near: { x?: number; y?: number } = {}
      if (!e.altKey && Math.abs(c.x + x - mid.x) * z < 6) {
        x = mid.x - c.x
        near.x = mid.x
      }
      if (!e.altKey && Math.abs(c.y + y - mid.y) * z < 6) {
        y = mid.y - c.y
        near.y = mid.y
      }
      setGuide(near)
      props.onEdit(d.item.key, d.layer, { dx: d.edit.dx + x / frame.w, dy: d.edit.dy + y / frame.h }, d.merge)
    }
  }
  function release(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    const d = drag.current
    if (e.type === 'pointerup' && d?.kind === 'move' && !d.moved && d.click) onSelect(d.click)
    drag.current = null
    setGrabbing(false)
    setGuide({})
  }

  function open(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest('textarea')) return
    const found = find(toCanvas(view, local(e)))
    if (!found) return
    if (found.item.scene.job.scene.layers.find((l) => l.id === found.layer)?.type === 'text')
      props.onWrite({ key: found.item.key, layer: found.layer!, index: found.index })
    else show(found.item)
  }

  /** Text beside the slides keeps its size on screen, down to where slides get tiny. */
  const label = 11 / Math.max(z, 0.55)
  const at = (p: Point) => ({ left: p.x * z + view.x, top: p.y * z + view.y })

  return (
    <main className="flex min-h-0 min-w-0 grow flex-col" aria-label="Canvas">
      <div
        role="toolbar"
        aria-label="Layer options"
        className="flex h-9 shrink-0 items-center gap-2 overflow-x-auto border-b border-edge bg-head px-3 text-xs whitespace-nowrap"
      >
        {props.options ?? (
          <span className="text-dim">
            Drag things on {props.alone ? 'the picture' : 'a slide'} to edit them. Double-click words to type. Ctrl +
            scroll zooms, scroll or Space + drag moves around.
          </span>
        )}
      </div>
      <div className="relative min-h-0 grow">
        {/* biome-ignore lint/a11y/noStaticElementInteractions: slides inside are buttons, and every action has a key or a control */}
        <div
          ref={area}
          tabIndex={-1}
          data-testid="canvas"
          aria-busy={props.busy}
          className={`absolute inset-0 touch-none overflow-clip outline-none select-none ${grabbing ? 'cursor-grabbing' : space ? 'cursor-grab' : ''}`}
          style={{
            backgroundImage: 'radial-gradient(var(--color-edge) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
          onPointerDown={press}
          onPointerMove={moved}
          onPointerUp={release}
          onPointerCancel={release}
          onDoubleClick={open}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('textarea')) return
            // Keeps the key for "pan" from pressing the slide's button instead.
            e.preventDefault()
            area.current!.focus({ preventScroll: true })
          }}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${z})` }}
          >
            {groups.map(({ artifact, scenes, y }) => (
              <section key={artifact.id} aria-label={artifact.label}>
                {!props.alone && (
                  <h3 className="absolute whitespace-nowrap text-dim" style={{ top: y, fontSize: label }}>
                    {artifact.label} · {artifact.size.width}×{artifact.size.height} ·{' '}
                    {scenes.flatMap((s) => s.frames).filter((f) => f.file).length} to export
                  </h3>
                )}
                {items
                  .filter((i) => i.artifact === artifact)
                  .map((i) => {
                    const d = drawn[i.key]
                    const active = i.key === selected.key
                    return (
                      <div key={i.key} className="absolute" style={{ left: i.x, top: i.y, width: i.w, height: i.h }}>
                        <div
                          className="absolute inset-0"
                          style={{
                            outline: `${(active ? 2 : 1) / z}px solid ${active ? '#4c9df3' : 'var(--color-line)'}`,
                          }}
                        />
                        {i.scene.frames.map((frame) => {
                          const status = !frame.enabled
                            ? 'off'
                            : (frame.missing ?? (frame.file ? '' : 'over the store limit'))
                          const note = status || frame.unfinished
                          // What only lacks a screenshot says so itself, and stays as it will look.
                          const faded = status && !(frame.enabled && frame.missing)
                          const bitmap = d?.frames[frame.index]
                          return (
                            <figure
                              key={frame.id}
                              data-testid="frame"
                              className="absolute top-0"
                              style={{ left: frame.index * i.frame, width: i.frame }}
                            >
                              <button
                                type="button"
                                aria-label={`${artifact.label} ${frame.number}`}
                                aria-pressed={active && selected.index === frame.index}
                                onFocus={(e) => {
                                  if (e.target.matches(':focus-visible') && !inSight.includes(i.key)) show(i)
                                }}
                                onClick={(e) => {
                                  // The pointer is handled above; this is the keyboard.
                                  const screen = i.scene.job.scene.layers.find((l) => l.type === 'screen')
                                  if (!e.detail) onSelect({ key: i.key, layer: screen?.id ?? '', index: frame.index })
                                }}
                                className={`relative block overflow-hidden bg-[repeating-conic-gradient(#555_0_25%,#444_0_50%)] bg-size-[12px_12px] ${faded ? 'opacity-60' : ''}`}
                                style={{ width: i.frame, height: i.h }}
                              >
                                {bitmap && <Picture bitmap={bitmap} width={i.frame} />}
                                {waits(i.key) && <Spinner size={28 / z} />}
                              </button>
                              {frame.index > 0 && (
                                <div
                                  className="pointer-events-none absolute top-0 left-0 h-full border-white/60 border-dashed"
                                  style={{ height: i.h, borderLeftWidth: 1 / z }}
                                />
                              )}
                              <figcaption
                                className="absolute w-full truncate text-dim"
                                style={{ top: i.h + 5, fontSize: label * 0.92 }}
                              >
                                {[
                                  artifact.role === 'screenshot' && frame.number,
                                  i.scene.job.scene.span > 1 && 'split',
                                  note,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </figcaption>
                            </figure>
                          )
                        })}
                      </div>
                    )
                  })}
              </section>
            ))}
          </div>
          {item && guide.x !== undefined && (
            <div
              className="pointer-events-none absolute w-px bg-[#ff5fa2]"
              style={{ ...at({ x: guide.x, y: item.y }), height: item.h * z }}
            />
          )}
          {item && guide.y !== undefined && (
            <div
              className="pointer-events-none absolute h-px bg-[#ff5fa2]"
              style={{ ...at({ x: item.x, y: guide.y }), width: item.w * z }}
            />
          )}
          {written && (
            <Words
              key={`${props.writing!.key}/${props.writing!.layer}`}
              {...written}
              view={view}
              value={props.wordsOf(written.layer.text)}
              onChange={(v) => props.onWords(written.layer.text, v)}
              onDone={() => {
                props.onWrite(null)
                area.current?.focus({ preventScroll: true })
              }}
            />
          )}
          {aimedBox && <Aimed box={aimedBox.seen ?? aimedBox} rotation={aimedBox.rotation} view={view} />}
          {box && layer && !space && !props.writing && !props.aimed && (
            <Grips
              box={box.seen ?? box}
              solid={!!box.seen}
              rotation={box.rotation}
              handles={handlesFor(layer)}
              view={view}
            />
          )}
        </div>
        <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-md border border-edge bg-panel p-1 text-xs shadow-lg">
          <button
            type="button"
            className="btn px-2"
            aria-label="Zoom out"
            title="Zoom out (−)"
            onClick={() => step(0.8)}
          >
            −
          </button>
          <button type="button" className="btn w-14 px-0" title="Zoom to 100% (0)" onClick={actual}>
            {Math.round(z * 100)}%
          </button>
          <button
            type="button"
            className="btn px-2"
            aria-label="Zoom in"
            title="Zoom in (+)"
            onClick={() => step(1.25)}
          >
            +
          </button>
          <button type="button" className="btn px-2" title="Show everything (1)" onClick={() => show(bounds)}>
            Fit all
          </button>
          {!props.alone && (
            <button
              type="button"
              className="btn px-2"
              title="Zoom to the selected slide (2)"
              disabled={!item}
              onClick={() => item && show(item)}
            >
              Fit slide
            </button>
          )}
        </div>
      </div>
    </main>
  )
}

type WordsBox = Box & { rotation: number; words: NonNullable<LayerBox['words']>; unit: number }
/** A field in place of the words, set in the same font, size and colour. */
function Words({
  layer,
  box,
  view,
  value,
  onChange,
  onDone,
}: {
  layer: Extract<Layer, { type: 'text' }>
  box: WordsBox
  view: View
  value: string
  onChange(v: string): void
  onDone(): void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const { z } = view
  const c = middle(box)
  const s = box.unit * z
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    void fontReady(box.words.font).then(() => setLoaded(true))
    ref.current?.focus({ preventScroll: true })
    ref.current?.select()
  }, [box.words.font])
  // biome-ignore lint/correctness/useExhaustiveDependencies: the height follows the words, their font and the zoom
  useLayoutEffect(() => {
    const el = ref.current!
    el.style.height = '0'
    el.style.height = `${el.scrollHeight}px`
  }, [value, z, loaded])
  return (
    <div
      className="pointer-events-none absolute flex flex-col"
      style={{
        left: c.x * z + view.x - (box.w * z) / 2,
        top: c.y * z + view.y - (box.h * z) / 2,
        width: box.w * z,
        height: box.h * z,
        transform: `rotate(${box.rotation}deg)`,
        justifyContent: { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[layer.valign],
      }}
    >
      <textarea
        ref={ref}
        aria-label="Words"
        rows={1}
        className="pointer-events-auto block w-full shrink-0 resize-none overflow-hidden bg-transparent p-0 outline-1 outline-offset-4 outline-pick select-text"
        style={{
          fontFamily: `"${fontFamily(box.words.font)}", "${fontFamily('inter')}"`,
          fontWeight: box.words.weight,
          fontSize: box.words.size * s,
          letterSpacing: Number.parseFloat(box.words.spacing) * s,
          lineHeight: box.words.leading,
          color: box.words.color,
          caretColor: box.words.color,
          textAlign: layer.align,
          textTransform: layer.upper ? 'uppercase' : undefined,
        }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onDone}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
            e.preventDefault()
            e.stopPropagation()
            onDone()
          }
        }}
      />
    </div>
  )
}

/** Lies over a box on the canvas, at a constant thickness. */
const over = (box: Box, rotation: number, { x, y, z }: View) => {
  const c = middle(box)
  const [width, height] = [box.w * z, box.h * z]
  return {
    left: c.x * z + x - width / 2,
    top: c.y * z + y - height / 2,
    width,
    height,
    transform: `rotate(${rotation}deg)`,
  }
}
/** What a drop would fill. */
const Aimed = ({ box, rotation, view }: { box: Box; rotation: number; view: View }) => (
  <div
    data-testid="aim"
    className="pointer-events-none absolute rounded border-2 border-pick bg-pick/30"
    style={over(box, rotation, view)}
  />
)

const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize']
/** Outline and handles, drawn above the slides at a constant size. */
function Grips({
  box,
  solid,
  rotation,
  handles,
  view,
}: {
  box: Box
  solid: boolean
  rotation: number
  handles: Handle[]
  view: View
}) {
  const w = box.w * view.z
  const h = box.h * view.z
  const grip = 'absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border border-pick bg-white'
  // Sides of a small layer would leave nothing to hold it by.
  const room = Math.min(w, h) > 40
  return (
    <div
      data-testid="grips"
      className="pointer-events-none absolute border border-pick"
      style={over(box, rotation, view)}
    >
      {handles
        .filter(([x, y]) => (x && y) || room)
        .map(([x, y]) => {
          const p = turn({ x, y }, rotation)
          const direction = ((Math.round((Math.atan2(p.y, p.x) * 180) / Math.PI / 45) % 4) + 4) % 4
          return (
            <i
              key={`${x},${y}`}
              data-grip={`${x},${y}`}
              className={`${grip} pointer-events-auto`}
              style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%`, cursor: CURSORS[direction] }}
            />
          )
        })}
      {solid && (
        <i
          data-grip="tilt"
          title="Drag to turn in 3D"
          className="pointer-events-auto absolute top-1/2 left-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-move place-items-center rounded-full border border-pick bg-white text-[#1c6fc4] shadow"
          style={{ rotate: `${-rotation}deg` }}
        >
          <svg
            className="pointer-events-none"
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />
          </svg>
        </i>
      )}
      <b className="absolute -top-5 left-1/2 h-5 w-px bg-pick" />
      <i data-grip="turn" className={`${grip} pointer-events-auto -top-5 left-1/2 cursor-grab rounded-full`} />
    </div>
  )
}
