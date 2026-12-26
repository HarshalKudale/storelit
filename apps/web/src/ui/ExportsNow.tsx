/** What is being exported, told in the sidebar of every page. */
import { useEffect, useRef, useState } from 'react'
import { isWeb } from '../edition'
import { isOpen, type Job, partOf, useExports } from '../exports'

export const percent = (part: number) => `${Math.floor(part * 100)}%`
export const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`

export const Bar = ({ part }: { part: number }) => (
  <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-sunk">
    <span className="block h-full rounded-full bg-go transition-[width]" style={{ width: `${part * 100}%` }} />
  </span>
)

/** Beside the word in the sidebar: how far all of them are, or how many are done that nobody has looked at. */
export function ExportsTell() {
  const part = useExports(({ jobs }) => partOf(jobs))
  const fresh = useExports(({ jobs }) => jobs.filter((j) => j.isNew).length)
  if (part === undefined && !fresh) return null
  return (
    <b className="tell" data-new={part === undefined || undefined}>
      {part === undefined ? fresh : percent(part)}
      {part === undefined && <i className="sr-only"> new</i>}
    </b>
  )
}

/** At the foot of the sidebar, so that whoever goes on working sees it. What is over stays until someone looks. */
export function ExportsNow({ to }: { to: string }) {
  const jobs = useExports((s) => s.jobs)
  const job = jobs.find((j) => j.state === 'running') ?? jobs.findLast((j) => j.isNew)
  const more = jobs.filter((j) => isOpen(j) && j !== job).length
  return (
    <>
      {job && (
        <a
          href={to}
          className="now mt-auto grid gap-1.5 rounded-[10px] border border-edge bg-panel p-2.5 text-xs hover:border-line"
        >
          <span className="truncate font-semibold">{job.name}</span>
          {job.state === 'running' && <Bar part={job.far?.part ?? 0} />}
          <span className={`truncate ${job.state === 'failed' ? 'text-bad' : 'text-dim'}`}>
            {job.state === 'running'
              ? `${percent(job.far?.part ?? 0)}${more ? `, ${more} more ${more === 1 ? 'waits' : 'wait'}` : ''}`
              : overOf(job)}
          </span>
        </a>
      )}
      <Said />
    </>
  )
}
const overOf = ({ state, made }: Job) =>
  state === 'failed' ? 'Not exported' : `${files(made!.files.length)} ${isWeb ? 'exported' : 'written'}`

/** Says once when one begins and when it is over. */
function Said() {
  const [words, setWords] = useState('')
  const known = useRef(new Map<number, Job['state']>())
  const jobs = useExports((s) => s.jobs)
  useEffect(() => {
    const isFirst = !known.current.size
    for (const j of jobs) {
      const old = known.current.get(j.id)
      known.current.set(j.id, j.state)
      if (old === j.state || j.state === 'waiting' || (isFirst && !isOpen(j) && !j.isNew)) continue
      setWords(j.state === 'running' ? `Exporting ${j.name}` : `${j.name}: ${overOf(j)}`)
    }
  }, [jobs])
  return (
    <p role="status" aria-label="Exports" className="sr-only">
      {words}
    </p>
  )
}
