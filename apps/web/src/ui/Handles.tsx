/**
 * What a hand takes hold of on the picture of a realistic mockup, or on a film that stands still: its devices, and a ring
 * and a knob on the one selected.
 */
import type { Hinge, Stand } from '@storelit/core'
import { calledIn, type Film } from '@storelit/films'
import type { Mark, Marks } from '@storelit/render/film'
import { sideAt } from '@storelit/schema'
import { type CSSProperties, type HTMLAttributes, type PointerEvent, useEffect, useId, useRef, useState } from 'react'
import { newGesture } from '../store'
import { Icon } from './Icon'
import { capital } from './parts'
import type { Standing } from './standing'

type Point = Mark['foot']
/** Pixels that a hand may tremble before it moves something, and before it moves it the other way as well. */
const [STILL, STRAIGHT] = [3, 6]
/** Degrees for each pixel that the upper end is pulled down. */
const LEANING = 0.35
/** Degrees of a step with Shift. */
const NOTCH = 15
/** Half a centimetre, and five with Shift. One unit is ten. */
const [STEP, STEPS] = [0.05, 0.5]
/**
 * Floors are often seen from so low that nearer and farther are almost the same in the picture. A hand's way up and down
 * counts as if it were at least this part of its way across.
 */
const FLAT = 0.3
/** How far a hand goes at least to open a phone from shut to flat, as a part of the picture's width. */
const SWING = 0.2
/** Pixels that the knob of a hinge is beside the edge that it moves. */
const BESIDE = 16
const rad = Math.PI / 180

const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n))
/** A way along the floor, as a person says it. */
const cm = (units: number, there: string, back: string) =>
  `${Math.abs(Math.round(units * 100) / 10).toFixed(1)} cm ${units < -0.004 ? back : there}`
const degrees = (n: number) => `${Math.round(n) || 0}°`.replace('-', '−')
/** Whole degrees, or with Shift those that are a multiple of 15. */
const stepped = (n: number, shift: boolean) => (shift ? Math.round(n / NOTCH) * NOTCH : Math.round(n))
const said = {
  turn: ({ turn }: Stand) => `Turn ${degrees(turn)}`,
  lean: ({ lean }: Stand) => `Lean ${degrees(lean ?? 0)}`,
  move: ({ right, near }: Stand) => `${cm(right, 'right', 'left')}, ${cm(near, 'forward', 'back')}`,
  fold: (_: Stand, hinge?: Hinge) => (hinge ? opened(hinge) : ''),
}
const SCREENS = { cover: 'outer', inner: 'inner' } as const
/** How far a phone is open and which of its screens that turns on, or why it goes no further. */
function opened({ now, least, most, lacks }: Hinge) {
  const isAtEnd = lacks && now === (least || most)
  const screen = SCREENS[sideAt(now)]
  return `Opened ${degrees(now)}, ${isAtEnd ? `the ${screen === 'outer' ? 'inner' : 'outer'} screen has no capture yet` : `${screen} screen on`}`
}
/**
 * Degrees that a phone opens for a hand's way across the picture. Its free edge swings in an arc, which can go to and fro
 * in the picture. So the way from where that edge is when shut to where it is when flat counts, evenly.
 */
function openedBy({ hinge }: Mark, [dx, dy]: Point) {
  const [[ax, ay], [bx, by]] = hinge!.ends
  const [wide, high] = [bx - ax, by - ay]
  const long = Math.hypot(wide, high)
  // Seen along its glass the edge only comes nearer. Then it opens to the left, as from the front.
  const [x, y] = long < SWING / 10 ? [-1, 0] : [wide / long, high / long]
  return ((dx * x + dy * y) / Math.max(long, SWING)) * 180
}

/** The point of the ring at some angle from the camera's, to the right. */
function onRing({ ring }: Mark, angle: number): Point {
  const at = ((((angle % 360) + 360) % 360) / 360) * ring.length
  const [a, b] = [ring[Math.floor(at) % ring.length]!, ring[Math.ceil(at) % ring.length]!]
  const t = at - Math.floor(at)
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
/** Which angle of the ring a point of the picture is at. From low down only how far it is to the side can tell. */
function angleAt({ foot, ring }: Mark, low: boolean, [x, y]: Point) {
  const [side, front] = [ring[ring.length / 4]!, ring[0]!]
  const [ax, ay, bx, by] = [side[0] - foot[0], side[1] - foot[1], front[0] - foot[0], front[1] - foot[1]]
  const [dx, dy] = [x - foot[0], y - foot[1]]
  if (low) return Math.asin(clamp(dx / (ax || 1e-6), -1, 1)) / rad
  const all = ax * by - ay * bx || 1e-6
  return Math.atan2((dx * by - dy * bx) / all, (ax * dy - ay * dx) / all) / rad
}
/** How far along the floor a hand's way across the picture goes. */
function onFloor({ across, along }: Mark, [dx, dy]: Point) {
  const wide = Math.hypot(...across) || 1e-6
  const [rx, ry] = [across[0] / wide, across[1] / wide]
  const deep = Math.max(FLAT * wide, along[1] * rx - along[0] * ry)
  return { right: (dx * rx + dy * ry) / wide, near: (dy * rx - dx * ry) / deep }
}

/** The same way along the floor, told by someone who sees it from `degrees` further round. */
function seenFrom(degrees: number, { right, near }: { right: number; near: number }) {
  const [sin, cos] = [Math.sin(degrees * rad), Math.cos(degrees * rad)]
  return { right: right * cos + near * sin, near: near * cos - right * sin }
}
/** Within half a turn either way. */
const wrapped = (n: number) => ((((n + 180) % 360) + 360) % 360) - 180

interface Hold {
  by: keyof typeof said
  /** What the hand is on. */
  on: Element
  id: string
  merge: string
  /** Where the hand took hold, in pixels of the window and as a part of the picture. */
  x: number
  y: number
  at: Point
  wide: number
  /** How it all was then. The handles move with the device, so nothing is measured on them later. */
  mark: Mark
  low: boolean
  stand: Stand
  fold: number
  moved: boolean
  /** Where on the ring the hand was last, and how far it has gone round. */
  angle: number
  round: number
}

export function Handles({
  scene,
  marks,
  ratio,
  selected,
  onSelect,
  standing,
  hinges,
  onFold,
  onHold,
  unseen,
  round = 0,
  chosenFirst = false,
  moment = scene.id,
}: {
  /** What its devices are taken from, and are called in. */
  scene: Film
  marks: Marks
  /** Width of the picture by its height. */
  ratio: number
  selected: string | undefined
  onSelect(id: string | undefined): void
  standing: Standing
  /** Of its folding phones. */
  hinges: Record<string, Hinge>
  onFold(id: string, fold: number, merge?: string): void
  /** Hears when a hand takes hold of something, and when it lets go. `hinge` is a phone that it opens or shuts. */
  onHold(held: boolean, hinge?: string): void
  /**
   * While something is dragged over the picture. They stay where they are, as what is let go of over something that was
   * just taken away is lost.
   */
  unseen: boolean
  /** Degrees that the camera has gone round since it saw the devices as `standing` tells their places. */
  round?: number
  /** Whether a device is only moved once it is selected, as that may first show another moment. */
  chosenFirst?: boolean
  /** What is changed here, where that is not the scene as a whole. */
  moment?: string
}) {
  const box = useRef<HTMLFieldSetElement>(null)
  const hold = useRef<Hold>(undefined)
  /** What is held, and where the hand is. */
  const [hand, setHand] = useState<{ by: Hold['by']; at: Point }>()
  const mask = useId()
  const end = useRef(onHold)
  end.current = onHold
  // Taken away while something is held, nobody would hear of its end.
  useEffect(() => () => end.current(false), [])
  // The same for the ring and the knobs, which Escape takes away with the selection.
  useEffect(() => {
    if (hold.current && !hold.current.on.isConnected) letGo()
  })
  function letGo() {
    hold.current = undefined
    setHand(undefined)
    onHold(false)
  }
  const high = 1 / ratio
  const mark = marks.devices.find((d) => d.device === selected)
  const own = scene.devices.find((d) => d.id === selected)
  const hinge = selected === undefined ? undefined : hinges[selected]
  const fold = (id: string, to: number, merge?: string) => {
    const { now, least, most } = hinges[id]!
    const next = clamp(to, least, most)
    if (next !== now) onFold(id, next, merge)
  }

  /** Everything that can be taken hold of hears of the hand like this. */
  const held = (by: Hold['by'], mark: Mark) => ({
    onPointerDown(e: PointerEvent<Element>) {
      if (e.button || hold.current || (chosenFirst && mark.device !== selected)) return
      const { left, top, width } = box.current!.getBoundingClientRect()
      const at: Point = [(e.clientX - left) / width, (e.clientY - top) / width]
      e.currentTarget.setPointerCapture(e.pointerId)
      hold.current = {
        by,
        on: e.currentTarget,
        id: mark.device,
        merge: newGesture(),
        x: e.clientX,
        y: e.clientY,
        at,
        wide: width,
        mark,
        low: marks.pitch < 30,
        stand: standing.of(mark.device),
        fold: hinges[mark.device]?.now ?? 0,
        moved: false,
        angle: angleAt(mark, marks.pitch < 30, at),
        round: 0,
      }
      if (by === 'move') onSelect(mark.device)
    },
    onPointerMove(e: PointerEvent<Element>) {
      const h = hold.current
      if (!h) return
      const [dx, dy] = [e.clientX - h.x, e.clientY - h.y]
      if (!h.moved) {
        if (Math.hypot(dx, dy) < STILL) return
        h.moved = true
        onHold(true, h.by === 'fold' ? h.id : undefined)
      }
      const at: Point = [h.at[0] + dx / h.wide, h.at[1] + dy / h.wide]
      setHand({ by: h.by, at })
      if (h.by === 'fold')
        return fold(h.id, stepped(h.fold + openedBy(h.mark, [dx / h.wide, dy / h.wide]), e.shiftKey), h.merge)
      if (h.by === 'lean') return standing.lean(h.id, stepped((h.stand.lean ?? 0) + dy * LEANING, e.shiftKey), h.merge)
      if (h.by === 'turn') {
        const angle = angleAt(h.mark, h.low, at)
        h.round += wrapped(angle - h.angle)
        h.angle = angle
        const to = stepped(h.stand.turn + h.round, e.shiftKey)
        // What lies can be turned on and on. In a film every round counts, as it goes that way.
        const isWhole = h.stand.turns[1] - h.stand.turns[0] === 360
        return standing.turn(h.id, isWhole ? wrapped(to) : clamp(to, ...h.stand.turns), h.merge)
      }
      const past = (n: number) => (Math.abs(n) < STRAIGHT ? 0 : (n - Math.sign(n) * STRAIGHT) / h.wide)
      const by = seenFrom(round, onFloor(h.mark, [past(dx), past(dy)]))
      standing.go(h.id, { right: h.stand.right + by.right, near: h.stand.near + by.near }, true, h.merge)
    },
    onLostPointerCapture: letGo,
  })
  /** Where something lies, kept so close to the picture that it can always be reached. */
  const placed = ([x, y]: Point): CSSProperties => ({
    left: `clamp(-10px, ${x * 100}%, 100% + 10px)`,
    top: `clamp(-10px, ${(y / high) * 100}%, 100% + 10px)`,
  })
  const line = (all: readonly Point[]) => all.map((p) => p.map((n) => n.toFixed(5)).join()).join(' ')
  const now = selected && own ? standing.of(selected) : undefined
  const called = own && capital(calledIn(own))

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-clip p-6 ${unseen ? 'opacity-0' : ''}`}>
      <div className="grid size-full place-items-center [container-type:size]">
        <fieldset
          ref={box}
          aria-label="On the picture"
          className="relative min-w-0 touch-none select-none"
          style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}
        >
          {selected !== undefined && (
            // Beside every device. Escape does the same.
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              className="pointer-events-auto absolute -inset-6 cursor-default"
              onClick={() => onSelect(undefined)}
            />
          )}
          {/* In the scene's own order, as one that is taken out of the page and put back is let go of. */}
          {scene.devices.map((d) => {
            const depth = marks.devices.findIndex((m) => m.device === d.id)
            const m = marks.devices[depth]
            if (!m || m.outline.length < 3) return null
            return (
              <button
                key={d.id}
                type="button"
                aria-label={capital(calledIn(d))}
                aria-pressed={d.id === selected}
                aria-description="Arrow keys move it"
                className={`pointer-events-auto absolute inset-0 focus-visible:bg-pick/25 focus-visible:outline-none ${d.id === selected ? (hand ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-pointer'}`}
                style={{
                  zIndex: marks.devices.length - depth,
                  clipPath: `polygon(${m.outline.map(([x, y]) => `${(x * 100).toFixed(3)}% ${((y / high) * 100).toFixed(3)}%`).join()})`,
                }}
                onClick={(e) => {
                  onSelect(d.id)
                  // Not every browser gives a button the keyboard when it is clicked.
                  if (document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true })
                }}
                onKeyDown={(e) => {
                  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
                  if (!way) return
                  e.preventDefault()
                  onSelect(d.id)
                  if (chosenFirst && d.id !== selected) return
                  const by = e.shiftKey ? STEPS : STEP
                  const to = seenFrom(round, { right: way[0]! * by, near: way[1]! * by })
                  standing.nudge(d.id, to, `move-${moment}-${d.id}`)
                }}
                {...held('move', m)}
              />
            )
          })}
          {mark && now && own && (
            <>
              <svg
                aria-hidden="true"
                data-testid="ring"
                className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible"
                viewBox={`0 0 1 ${high}`}
              >
                <mask id={mask} maskUnits="userSpaceOnUse" x={-1} y={-1} width={3} height={3}>
                  <rect x={-1} y={-1} width={3} height={3} fill="white" />
                  <polygon points={line(mark.outline)} fill="black" />
                </mask>
                {hand?.by === 'move' && (
                  <>
                    {/* Often much larger than what is seen of it. */}
                    <svg aria-hidden="true" width={1} height={high} className="overflow-hidden">
                      <Line dashed closed points={line(mark.area)} />
                    </svg>
                    <Line points={line([mark.foot, mark.foot])} wide />
                  </>
                )}
                {hand?.by === 'turn' &&
                  now.turns[1] - now.turns[0] < 360 &&
                  now.turns.map((end) => (
                    <Line key={end} dashed points={line([mark.foot, onRing(mark, end - marks.yaw)])} />
                  ))}
                {/* It goes round the device: the far half behind it, the near one before it. */}
                <g mask={`url(#${mask})`}>
                  <Line points={line(mark.ring.slice(18, 55))} />
                </g>
                <Line points={line([...mark.ring.slice(54), ...mark.ring.slice(0, 19)])} />
                <polyline
                  points={line(marks.pitch < 30 ? [...mark.ring.slice(56), ...mark.ring.slice(0, 17)] : mark.ring)}
                  className="cursor-ew-resize fill-none stroke-transparent"
                  style={{ pointerEvents: 'stroke' }}
                  strokeWidth={14}
                  vectorEffect="non-scaling-stroke"
                  {...held('turn', mark)}
                />
              </svg>
              <Knob
                name={`Turn ${called?.toLowerCase()}`}
                icon="turn"
                style={placed(onRing(mark, mark.yaw - marks.yaw))}
                value={now.turn}
                ends={now.turns}
                shown={said.turn(now)}
                onChange={(v) => standing.turn(mark.device, v, `turn-${moment}-${mark.device}`)}
                {...held('turn', mark)}
              />
              {now.lean !== undefined && (
                <Knob
                  name={`Lean ${called?.toLowerCase()}`}
                  icon="lean"
                  above
                  style={placed(mark.top)}
                  value={now.lean}
                  ends={now.leans}
                  shown={said.lean(now)}
                  onChange={(v) => standing.lean(mark.device, v, `lean-${moment}-${mark.device}`)}
                  {...held('lean', mark)}
                />
              )}
              {mark.hinge && hinge && (
                <Knob
                  name={`Open ${called?.toLowerCase()}`}
                  icon="hinge"
                  style={{ ...placed(mark.hinge.free), transform: aside(mark.hinge) }}
                  value={hinge.now}
                  ends={[hinge.least, hinge.most]}
                  shown={said.fold(now, hinge)}
                  onChange={(v) => fold(mark.device, v)}
                  {...held('fold', mark)}
                />
              )}
            </>
          )}
          {hand && now && (
            <p
              data-testid="value"
              // Over the hand, and never past a side of the picture: the farther right, the more of it is on the left.
              className="pointer-events-none absolute z-30 w-max rounded-md bg-[#000000c0] px-2 py-1 text-xs whitespace-nowrap text-white tabular-nums"
              style={{
                ...placed(hand.at),
                transform: `translate(${-100 * clamp(hand.at[0], 0, 1)}%, ${hand.at[1] < 0.2 * high ? 28 : -52}px)`,
              }}
            >
              {said[hand.by](now, hinge)}
            </p>
          )}
        </fieldset>
      </div>
    </div>
  )
}

/** A little away from the hinge, so that the edge itself stays in sight. */
function aside({ free, at }: NonNullable<Mark['hinge']>) {
  const [x, y] = [free[0] - at[0], free[1] - at[1]]
  // Less where the edge comes towards the camera, or it would jump from one side to the other.
  const by = BESIDE / Math.max(Math.hypot(x, y), 0.03)
  return `translate(${(x * by).toFixed(1)}px, ${(y * by).toFixed(1)}px)`
}

/** Seen on any picture: light, on something dark. */
const Line = ({
  points,
  dashed,
  closed,
  wide,
}: {
  points: string
  dashed?: boolean
  closed?: boolean
  wide?: boolean
}) => {
  const Shape = closed ? 'polygon' : 'polyline'
  const both = {
    points,
    vectorEffect: 'non-scaling-stroke' as const,
    ...(dashed ? { strokeDasharray: '6 5' } : { strokeLinecap: 'round' as const }),
  }
  return (
    <>
      <Shape {...both} className="fill-none stroke-black/50" strokeWidth={wide ? 10 : dashed ? 3 : 4} />
      <Shape {...both} className="fill-none stroke-white" strokeWidth={wide ? 7 : 2} />
    </>
  )
}
/** A slider for the keyboard and for whoever cannot see it, and a knob for the hand. */
function Knob({
  name,
  icon,
  above = false,
  style,
  value,
  ends,
  shown,
  onChange,
  ...held
}: {
  name: string
  icon: 'turn' | 'lean' | 'hinge'
  /** A little higher than the point it belongs to. */
  above?: boolean
  style: CSSProperties
  value: number
  ends: readonly [number, number]
  shown: string
  onChange(v: number): void
} & Pick<HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onLostPointerCapture'>) {
  const [least, most] = ends
  return (
    <label
      title={`${shown}. Drag, or use the arrow keys. Shift goes in steps of ${NOTCH}°.`}
      className={`group pointer-events-auto absolute z-20 grid size-11 -translate-x-1/2 cursor-grab place-items-center active:cursor-grabbing ${above ? '-translate-y-[calc(100%-2px)]' : '-translate-y-1/2'}`}
      style={style}
      {...held}
    >
      <input
        type="range"
        aria-label={name}
        aria-valuetext={shown}
        className="peer pointer-events-none absolute inset-0 opacity-0"
        min={least}
        max={most}
        // Any other step would count from the lower end, which need not be a whole one.
        step="any"
        value={value}
        onChange={(e) => onChange(clamp(Math.round(Number(e.target.value)), least, most))}
        onKeyDown={(e) => {
          const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
          if (!way) return
          e.preventDefault()
          const by = e.shiftKey ? NOTCH : 1
          onChange(
            clamp(
              (way > 0 ? Math.floor(value / by + 1e-6) : Math.ceil(value / by - 1e-6)) * by + way * by,
              least,
              most,
            ),
          )
        }}
      />
      <span className="grid size-6.5 place-items-center rounded-full border border-black/50 bg-white text-[#1b46e8] shadow-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pick group-hover:scale-110">
        <Icon name={icon} className="size-4.5" />
      </span>
      <span className="pointer-events-none absolute top-full hidden w-max rounded-md bg-[#000000c0] px-2 py-1 text-xs text-white tabular-nums peer-focus-visible:block group-active:hidden">
        {shown}
      </span>
    </label>
  )
}
