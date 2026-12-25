/** Everything that is being exported, and every file that was. */
import { appleNote, filmDocument, leftOf, presetsAt, readAddress, roughly, SETS, stemOf } from '@storelit/core'
import { kitById } from '@storelit/kits'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { api, type ExportedFile } from '../api'
import { folderIn, isOpen, type Job, seen, stop, useExports, watch } from '../exports'
import { useStore } from '../store'
import { nameOfDevice, pathTo } from './Browse'
import { Bar, files, percent } from './ExportsNow'
import { type Line, lineAt, lineOfKit, notesOf } from './exporting'
import type { Exported } from './exportKit'
import { useOwn } from './here'
import { Icon } from './Icon'
import { Issues, Path, useUndoKeys, when } from './parts'
import { AREAS, type Area, areaPath, Group, Page, Shell } from './Shell'

type Folders = Awaited<ReturnType<typeof api.exported>>

export function Exports() {
  const product = useStore((s) => s.product)!
  const folder = useStore((s) => s.folder)
  const { fail } = useStore.getState()
  useUndoKeys('exports')
  const jobs = useExports((s) => s.jobs)
  const [all, setAll] = useState<Folders>()
  /** What came while this page was open, or since it was open last. */
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  /** Exports that were over since then. */
  const [came, setCame] = useState<ReadonlySet<number>>(new Set())
  const isHere = (j: Job) => j.product.id === product.id
  // Those that are over have their files below. Those of other projects are told here once.
  const listed = jobs.filter((j) => isOpen(j) || j.state === 'failed' || (!isHere(j) && (j.isNew || came.has(j.id))))
  const over = jobs.filter((j) => !isOpen(j)).map((j) => j.id)
  const { id } = product
  // biome-ignore lint/correctness/useExhaustiveDependencies: read when the page opens, and when one is over
  useEffect(() => {
    const load = () => void api.exported(id).then(setAll).catch(fail)
    load()
    // An agent may have written some meanwhile.
    addEventListener('focus', load)
    return () => removeEventListener('focus', load)
  }, [id, over.join(), jobs.length])
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each that is over
  useEffect(() => {
    const now = jobs.filter((j) => j.isNew)
    const names = now.filter(isHere).flatMap((j) => j.made?.files.map((f) => `${folderIn(j.what)}/${f}`) ?? [])
    if (names.length) setFresh((old) => new Set([...old, ...names]))
    if (now.length) setCame((old) => new Set([...old, ...now.map((j) => j.id)]))
    seen()
  }, [over.join()])

  const folders = Object.entries(all ?? {})
    .filter(([path, { list }]) => list.length && !path.startsWith('previews'))
    .sort(([, a], [, b]) => b.at.localeCompare(a.at))
  return (
    <Shell area="exports" path={[{ name: AREAS.exports }]}>
      <Page narrow>
        {listed.length > 0 && (
          <Group title="Running" note={listed.some(isOpen) && 'They go on while you work elsewhere in Storelit.'}>
            <ul className="grid gap-2.5">
              {listed.map((job) => (
                <Row key={job.id} job={job} elsewhere={!isHere(job)} />
              ))}
            </ul>
          </Group>
        )}
        {folders.map(([path, { list, at }]) => (
          <Folder
            key={path}
            path={path}
            root={folder}
            list={list}
            at={at}
            fresh={fresh}
            job={jobs.findLast((j) => j.state === 'done' && isHere(j) && folderIn(j.what) === path)}
          />
        ))}
        {all && !folders.length && !listed.length && (
          <div className="mx-auto mt-10 max-w-sm space-y-3 text-center text-sm">
            <p className="font-semibold">Nothing is exported yet</p>
            <p className="text-dim">
              Open a store kit, a mockup or a film and press Export. What is running and every file that was written is
              here then.
            </p>
            <p className="flex justify-center gap-2">
              {(['kits', 'mockups', 'cinematics'] as Area[]).map((a) => (
                <a key={a} className="btn" href={areaPath(product.id, a)}>
                  {AREAS[a]}
                </a>
              ))}
            </p>
          </div>
        )}
      </Page>
    </Shell>
  )
}

/** One that runs, waits or went wrong. Also one that is over in another project. */
function Row({ job, elsewhere }: { job: Job; elsewhere: boolean }) {
  const { id, name, about, href, state, far, guess, problem, made } = job
  const runs = state === 'running'
  const left = leftOf(far ?? { part: 0 }, guess)
  return (
    <li aria-label={name} className="card flex items-center gap-4 p-3">
      <Live job={job} />
      <div className="grid min-w-0 grow gap-1.5 text-xs">
        <p className="truncate">
          <a href={href} className="text-sm font-semibold hover:underline">
            {name}
          </a>{' '}
          <span className="text-dim">
            {about}
            {elsewhere && `, in ${job.product.name}`}
          </span>
        </p>
        {runs && (
          <>
            <Bar part={far?.part ?? 0} />
            <p className="flex justify-between gap-3 text-dim tabular-nums">
              <span className="truncate">{far?.at ?? 'Starting…'}</span>
              <span className="whitespace-nowrap">
                {percent(far?.part ?? 0)}
                {left !== undefined && `, ${roughly(left)} left`}
              </span>
            </p>
          </>
        )}
        {state === 'waiting' && (
          <p className="text-dim">Waits for the one before it{guess !== undefined && `, then ${roughly(guess)}`}</p>
        )}
        {state === 'failed' && <p className="text-bad">{problem}</p>}
        {state === 'done' && <p className="text-dim">{files(made!.files.length)} written</p>}
        {state === 'failed' && made && <Issues issues={made.issues.filter((i) => i.level !== 'reminder')} />}
      </div>
      <button
        type="button"
        className="btn"
        aria-label={`${isOpen(job) ? 'Stop' : 'Dismiss'} ${name}`}
        onClick={() => stop(id)}
      >
        {isOpen(job) ? 'Stop' : 'Dismiss'}
      </button>
    </li>
  )
}
/** The frame that was made last, in a film. */
function Live({ job: { id, state, what } }: { job: Job }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [isSeen, setSeen] = useState(false)
  useEffect(
    () =>
      watch(id, (frame) => {
        const c = canvas.current
        if (!c) return frame.close()
        c.width = frame.width
        c.height = frame.height
        c.getContext('bitmaprenderer')!.transferFromImageBitmap(frame)
        setSeen(true)
      }),
    [id],
  )
  const sign = !('planned' in what) ? 'kits' : what.planned.kind === 'film' ? 'cinematics' : 'mockups'
  return (
    <span className="relative grid h-18 w-32 shrink-0 place-items-center overflow-hidden rounded-md bg-sunk text-dim max-md:w-18">
      {!(isSeen && state === 'running') && <Icon name={sign} />}
      <canvas ref={canvas} className={`absolute inset-0 size-full object-contain ${isSeen ? '' : 'invisible'}`} />
    </span>
  )
}

/** The files of a kit, or of the mockups or films on a device. */
function Folder({
  path,
  root,
  list,
  at,
  fresh,
  job,
}: {
  path: string
  root: string
  list: ExportedFile[]
  at: string
  fresh: ReadonlySet<string>
  /** The export that wrote there last, since the app was opened. */
  job: Job | undefined
}) {
  const product = useStore((s) => s.product)!
  const { id } = product
  const own = useOwn()
  const { name, href, apple } = useMemo((): { name: string; href?: string; apple: Exported['issues'] } => {
    const kit = kitById(path)
    const shows = (line?: Line) => (line ? notesOf(line).filter((i) => i.rule === 'apple-style') : [])
    if (kit)
      return { name: kit.name, href: `#/p/${id}/kit/${path}`, apple: shows(lineOfKit(product, kit, own.templates)) }
    try {
      const { kit, device } = readAddress(path, own)
      if (device) {
        const name = `${nameOfDevice(device)} ${AREAS[kit]}`
        const there = () =>
          presetsAt(kit, SETS, own, product).filter((m) => list.some((f) => f.name.startsWith(`${stemOf(m)}-`)))
        const apple =
          device === SETS
            ? there().flatMap((made) =>
                shows(lineAt(product, { kit, device, made }, [], filmDocument(product).export!)),
              )
            : appleNote([device], 'these files').map((i) => ({ ...i, where: name }))
        return { name, href: pathTo(id, { kit, device }), apple }
      }
    } catch {
      // Written by an older version, whose devices had other names.
    }
    return { name: path, apple: [] }
  }, [path, product, id, own, list])
  // What an export said is known until the app is closed. That a file shows an Apple device is said for as long as it is there.
  const said = job?.made?.issues ?? []
  const issues = said.some((i) => i.rule === 'apple-style') ? said : [...said, ...apple]
  const [open, setOpen] = useState<ExportedFile>()
  const isFresh = ({ name }: ExportedFile) => fresh.has(`${path}/${name}`)
  const pictures = list
    .filter((f) => !f.name.endsWith('.txt'))
    .sort(
      (a, b) => Number(isFresh(b)) - Number(isFresh(a)) || a.name.localeCompare(b.name, undefined, { numeric: true }),
    )
  const others = list.filter((f) => f.name.endsWith('.txt'))
  const where = `${root}/exports/${path}`
  return (
    <Group
      title={name}
      note={
        <>
          {files(list.length)}, {when.format(new Date(at))}
        </>
      }
    >
      <p className="-mt-1.5 flex min-w-0 items-center gap-2 text-xs text-dim max-md:flex-wrap">
        <Path folder={root} below={`/exports/${path}`} />
        <CopyPath path={where} />
        {href && (
          <a className="btn shrink-0" href={href}>
            Open in editor
          </a>
        )}
      </p>
      {issues.length > 0 && (
        <details open={issues.some((i) => i.level !== 'reminder')} className="card p-3 text-xs">
          <summary className="cursor-pointer font-semibold">To know before you publish</summary>
          <div className="mt-2">
            <Issues issues={issues} />
          </div>
        </details>
      )}
      <ul className="shots">
        {pictures.map((f) => (
          <li key={f.name}>
            <button
              type="button"
              className="group grid w-full cursor-pointer gap-1.5 text-left text-xs"
              onClick={() => setOpen(f)}
            >
              <span className="relative rounded-[10px] group-hover:ring-3 group-hover:ring-pick">
                <Shot folder={path} file={f} />
                {isFresh(f) && (
                  <b className="absolute top-2 left-2 rounded-full bg-go px-2 py-0.5 text-[11px] font-medium text-white">
                    New
                  </b>
                )}
              </span>
              <span>
                <span className="block font-medium break-all">{f.name}</span>
                <span className="text-dim">{sizeInWords(f.size)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <p className="flex flex-wrap gap-2 text-xs">
          {others.map((f) => (
            <button key={f.name} type="button" className="btn" onClick={() => setOpen(f)}>
              {f.name}
            </button>
          ))}
        </p>
      )}
      {open && <Viewer folder={path} file={open} path={`${where}/${open.name}`} onClose={() => setOpen(undefined)} />}
    </Group>
  )
}
const sizeInWords = (bytes: number) =>
  bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`

function CopyPath({ path }: { path: string }) {
  const [said, setSaid] = useState(false)
  return (
    <button
      type="button"
      className="btn shrink-0"
      onClick={() =>
        navigator.clipboard.writeText(path).then(
          () => setSaid(true),
          (e) => useStore.getState().fail(e),
        )
      }
      onBlur={() => setSaid(false)}
    >
      {said ? 'Copied' : 'Copy path'}
    </button>
  )
}

/** Pixels across of the small pictures. */
const WIDE = 480
/** Outlives the page. A file that is written again has another time, and is another one here. */
const shots = new Map<string, Promise<Blob>>()
const KEPT = 200
/** A small picture of a file: a video by a frame from its middle. */
async function shotOf(id: string, folder: string, name: string): Promise<Blob> {
  const blob = await api.exportedFile(id, folder, name)
  const small = async (from: ImageBitmapSource, width: number, height: number) => {
    const by = Math.min(1, WIDE / width)
    const [w, h] = [Math.max(1, Math.round(width * by)), Math.max(1, Math.round(height * by))]
    const canvas = new OffscreenCanvas(w, h)
    canvas.getContext('2d')!.drawImage(from as CanvasImageSource, 0, 0, w, h)
    return canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })
  }
  if (!name.endsWith('.mp4')) {
    const all = await createImageBitmap(blob)
    const made = await small(all, all.width, all.height)
    all.close()
    return made
  }
  const video = document.createElement('video')
  const url = URL.createObjectURL(blob)
  try {
    await new Promise((done, fail) => {
      video.muted = true
      video.onloadedmetadata = () => {
        video.currentTime = video.duration / 2
      }
      video.onseeked = done
      video.onerror = () => fail(new Error(`${name} cannot be shown.`))
      video.src = url
    })
    return await small(video, video.videoWidth, video.videoHeight)
  } finally {
    video.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}
function Shot({ folder, file }: { folder: string; file: ExportedFile }) {
  const { id } = useStore((s) => s.product)!
  const box = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState('')
  const key = `${id}/${folder}/${file.name}/${file.at}`
  // Read once it comes into sight: a folder may hold dozens of large ones.
  useEffect(() => {
    let own = ''
    let gone = false
    const eyes = new IntersectionObserver(
      ([one]) => {
        if (!one?.isIntersecting) return
        eyes.disconnect()
        const read = shots.get(key) ?? shotOf(id, folder, file.name)
        shots.set(key, read)
        for (const old of shots.keys()) if (shots.size > KEPT) shots.delete(old)
        read.then(
          (blob) => {
            if (gone) return
            own = URL.createObjectURL(blob)
            setUrl(own)
          },
          // It is still there by its name. Tried again on the next visit.
          () => shots.delete(key),
        )
      },
      { rootMargin: '200px' },
    )
    eyes.observe(box.current!)
    return () => {
      gone = true
      eyes.disconnect()
      URL.revokeObjectURL(own)
    }
  }, [key, id, folder, file.name])
  return (
    <span ref={box} className="relative block aspect-video overflow-hidden rounded-[10px] bg-sunk">
      {url && <img src={url} alt="" className="absolute inset-0 size-full object-contain" />}
    </span>
  )
}

/** One file as it is on disk. */
function Viewer({
  folder,
  file: { name, size },
  path,
  onClose,
}: {
  folder: string
  file: ExportedFile
  path: string
  onClose(): void
}) {
  const { id } = useStore((s) => s.product)!
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [words, setWords] = useState('')
  useEffect(() => dialog.current?.showModal(), [])
  useEffect(() => {
    let own = ''
    let gone = false
    api
      .exportedFile(id, folder, name)
      .then(async (blob) => {
        if (name.endsWith('.txt')) return setWords(await blob.text())
        if (gone) return
        own = URL.createObjectURL(blob)
        setUrl(own)
      })
      .catch((e) => {
        useStore.getState().fail(e)
        dialog.current?.close()
      })
    return () => {
      gone = true
      URL.revokeObjectURL(own)
    }
  }, [id, folder, name])
  const big = 'max-h-[78vh] max-w-full object-contain'
  let shown: ReactNode = <p className="p-10 text-sm text-dim">Reading…</p>
  if (words) shown = <pre className="max-h-[78vh] w-full overflow-auto p-4 text-xs whitespace-pre-wrap">{words}</pre>
  else if (url && name.endsWith('.mp4')) shown = <video src={url} className={big} controls autoPlay loop muted />
  else if (url) shown = <img src={url} alt={name} className={big} />
  return (
    <dialog
      ref={dialog}
      aria-label={name}
      className="m-auto w-fit max-w-[94vw] min-w-[min(34rem,94vw)] overflow-hidden rounded-lg border border-edge bg-panel text-text backdrop:bg-black/60"
      onClose={onClose}
    >
      <div className="grid place-items-center bg-back">{shown}</div>
      <div className="flex items-center gap-3 border-t border-edge px-4 py-2.5 text-xs">
        <p className="min-w-0 grow">
          <b className="font-semibold break-all">{name}</b> <span className="text-dim">{sizeInWords(size)}</span>
        </p>
        <CopyPath path={path} />
        <a className="btn" href={url || undefined} download={name}>
          Save a copy
        </a>
        <button type="button" className="btn" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  )
}
