/** Around every page of a project: its areas on the left, the way here above, and what can be done with what is open. */
import type { Asset } from '@storelit/schema'
import { type HTMLAttributes, type ReactNode, useEffect, useRef } from 'react'
import { isWeb } from '../edition'
import { useStore } from '../store'
import { ErrorBar } from './ErrorBar'
import { ExportsNow, ExportsTell } from './ExportsNow'
import { Icon } from './Icon'
import { Thumb } from './Thumb'

export type Area = 'overview' | 'assets' | 'kits' | 'mockups' | 'cinematics' | 'exports'
export const AREAS: Record<Area, string> = {
  overview: 'Overview',
  assets: 'Assets',
  kits: 'Store Kits',
  mockups: 'Mockups',
  cinematics: 'Cinematics',
  exports: 'Exports',
}
/** What there is to choose from. The web version makes no mockups and films. */
export const AREAS_HERE = (Object.keys(AREAS) as Area[]).filter(
  (a) => !isWeb || !(a === 'mockups' || a === 'cinematics'),
)
export const areaPath = (projectId: string, area: string) => `#/p/${projectId}/${area}`

/** A step on the way to what is open. The last one is where you are and has no address. */
export interface Step {
  name: string
  href?: string
  /** What is to know about it, such as that it was changed. */
  note?: string
}

export function Logo({ size }: { size: number }) {
  const { name, brand, assets } = useStore((s) => s.product)!
  const logo: Asset | undefined = assets.find((a) => a.id === brand.logoAssetId)
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center overflow-hidden rounded-[22%] bg-control font-semibold text-dim"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {logo ? <Thumb asset={logo} className="size-full" /> : name[0]?.toUpperCase()}
    </span>
  )
}

export function Shell({
  area,
  path,
  middle,
  note,
  tools,
  children,
  ...rest
}: {
  area: Area
  path: Step[]
  /** In the middle of the bar: what is looked at. */
  middle?: ReactNode
  note?: ReactNode
  tools?: ReactNode
  children: ReactNode
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const product = useStore((s) => s.product)!
  const status = useStore((s) => (s.pending ? 'Saving…' : s.unsaved ? 'Not saved' : 'Saved'))
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { undo, redo } = useStore.getState()
  const body = useRef<HTMLDivElement>(null)
  const here = path.map((s) => s.name).join('/')
  // The link that led here is gone with its page. The keyboard goes on from the top of this one, not of the window.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another page is what it is for
  useEffect(() => {
    if (document.activeElement === document.body) body.current?.focus({ preventScroll: true })
  }, [here])
  // At the width of a phone nothing else leads out of the project.
  const back = path.at(-2) ?? (area === 'overview' ? { name: 'all projects', href: '#/' } : undefined)
  return (
    <div className="shell" {...rest}>
      <aside className="side" aria-label={`Areas of ${product.name}`}>
        <a
          href="#/"
          aria-label="All projects"
          title="All projects"
          className="flex min-h-11 items-center gap-2.5 rounded-[9px] p-1.5 hover:bg-head max-md:hidden"
        >
          <Logo size={30} />
          <span className="words min-w-0 text-sm leading-tight">
            <b className="block truncate font-semibold">{product.name}</b>
            <span className="text-xs text-dim">All projects</span>
          </span>
        </a>
        <nav aria-label="Sections">
          {AREAS_HERE.map((id) => (
            <a key={id} href={areaPath(product.id, id)} aria-current={id === area ? 'page' : undefined}>
              <Icon name={id} />
              <span>{AREAS[id]}</span>
              {id === 'exports' && <ExportsTell />}
            </a>
          ))}
        </nav>
        {area !== 'exports' && <ExportsNow to={areaPath(product.id, 'exports')} />}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-edge pr-3.5 pl-5 max-md:flex-wrap max-md:gap-y-0 max-md:px-2.5 max-md:py-1.5">
          {back && (
            <a href={back.href} aria-label={`Back to ${back.name}`} className="ico -mr-3 -ml-1 text-pick md:hidden!">
              <Icon name="back" />
            </a>
          )}
          <nav aria-label="Path" className="min-w-0 flex-[1_1_0]">
            <ol className="flex min-w-0 items-center whitespace-nowrap">
              {path.map(({ name, href, note }, i) => (
                <li
                  key={name}
                  className={`flex min-w-0 items-center ${i < path.length - 1 ? 'shrink max-md:hidden' : 'shrink-[0.5]'}`}
                >
                  {i > 0 && <Icon name="next" className="mx-0.5 size-3.5 shrink-0 text-dim max-md:hidden" />}
                  {i < path.length - 1 ? (
                    <a href={href} className="truncate rounded-md px-1 py-1.5 text-dim hover:text-text">
                      {name}
                    </a>
                  ) : (
                    <b aria-current="page" className="truncate px-1 py-1.5 font-semibold">
                      {name}
                    </b>
                  )}
                  {note && <span className="text-xs text-dim">{note}</span>}
                </li>
              ))}
            </ol>
          </nav>
          {middle}
          <div className="flex shrink-0 items-center justify-end gap-1 md:min-w-0 md:flex-[1_1_0]">
            {note}
            <span role="status" className="mr-1 text-xs whitespace-nowrap text-dim max-md:sr-only">
              {status}
            </span>
            <button type="button" className="ico" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}>
              <Icon name="undo" />
            </button>
            <button type="button" className="ico" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}>
              <Icon name="redo" />
            </button>
            {tools}
          </div>
        </header>
        <ErrorBar />
        <div ref={body} tabIndex={-1} className="min-h-0 grow outline-none!">
          {children}
        </div>
      </div>
    </div>
  )
}

/** A page that is read from top to bottom. */
export const Page = ({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) => (
  <main className="page">
    <div className={`grid w-full gap-7 ${narrow ? 'max-w-6xl' : ''}`}>{children}</div>
  </main>
)
export const Group = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="grid gap-3">
    <h2 className="flex flex-wrap items-baseline gap-x-2.5 text-[15px] font-semibold">
      {title}
      {note && <span className="text-xs font-normal text-dim">{note}</span>}
    </h2>
    {children}
  </section>
)
