/** The commands, for the command line and for the tools of `mcp.ts`. None of them asks a question. */
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  type At,
  addressOf,
  alikeIn3d,
  applyChange,
  applyChangeAt,
  byName,
  capturesLent,
  describeAt,
  describeFilm,
  describePlan,
  describeScene,
  deviceAt,
  deviceFor,
  devicesOf,
  emptyDocument,
  type Faults,
  type Fitted,
  filmDocument,
  filmOf,
  hasScreen,
  heldInWords,
  inForce,
  inside,
  isAddress,
  isChangedAt,
  isDesign,
  known,
  knownKit,
  type Looked,
  laidOut,
  lasting,
  listFilms,
  listScenes,
  type Made,
  missingAt,
  mockupNamed,
  type Own,
  type PlannedFilm,
  type PlannedScene,
  type Progress,
  piecesOf,
  placesOf,
  plan,
  planFilm,
  planScene,
  presetsAt,
  qualityInWords,
  readAddress,
  readDesign,
  readFilm,
  readTemplate,
  roughly,
  SETS,
  type StageId,
  sceneOf,
  shapeOfAsset,
  slugOf,
  stuckInWords,
  templateOf,
  templatesOf,
  textsOf,
  titleOf,
  withAsset,
  withChosen,
  withDevice,
} from '@storelit/core'
import {
  allFilms,
  FILM_LOOKS,
  CINEMATICS as FILMS,
  type Film,
  FORMAT_IDS,
  FORMATS,
  type FormatId,
  FPS,
  framesOf,
  LOOK_NAMES,
  LookId,
  PICTURES,
  STUDIO,
  STUDIO_LOOKS,
  scenes,
  secondsOf,
} from '@storelit/films'
import { type Issue, kits, kitsFor, MOCKUPS, productTypes } from '@storelit/kits'
import {
  type Asset,
  AssetPlatform,
  anglesOf,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  deviceNamed,
  FILE_NAMES,
  foldingOf,
  isCapture,
  isHidden,
  LISTED,
  OPENS,
  type Product,
  publicId,
  recordOf,
  shutOf,
  typeOfFile,
} from '@storelit/schema'
import { designs, FONTS, SCENERY, type Scenery, type Template } from '@storelit/templates'
import { version } from '../../../package.json'
import { type Hidden, openHidden } from './browser'
import { createStore, Fail, type Store } from './store'

/** The guide for agents: SKILL.md and the files it points to, by name. */
export const SKILL = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../skills/storelit/*.md', { query: '?raw', import: 'default', eager: true }),
  ).map(([path, text]) => [basename(path), text]),
)

/** What can be photographed in a template, for whoever writes one. */
const sceneryLines = (kind: Scenery['kind']) =>
  (Object.entries(SCENERY) as [string, Scenery][])
    .filter(([, s]) => s.kind === kind)
    .map(([id, s]) => ({
      id,
      about: s.about,
      ...(kind === 'set'
        ? {
            size: `${s.wide} wide, ${s.high} high${s.front ? ', with a front part' : ''}`,
            foot: `devices stand ${s.foot} above its lower edge`,
            cast: `cast ${JSON.stringify(s.cast)}`,
          }
        : { size: `${s.wide} : ${s.high}` }),
    }))
/** Pieces that were cut from a capture, by its name. */
const piecesOfName = (product: Product, name: string) => {
  const capture = product.assets.find((a) => a.name === name && isCapture(a))
  return capture ? piecesOf(product, capture.id).map((a) => a.name) : []
}

const HELP = `storelit                            Open the editor.

Projects
  create <name> --type <id>...      Make a project. --tagline <words>, --folder <path>
  add <project> <file|folder>...    Bring in captures, recordings and a logo. --platform android|ios, --as logo|screenshot|recording|art,
                                   --device <id> for the device they are for, when their size does not say it.
                                   "art" is the product's own material, such as an illustration or an icon, for templates
                                   that place it by its name.
  cut <project> <capture> <x,y,w,h>...  Lift cards or buttons off a capture, in its pixels, for templates that show them larger
                                   above their place. Round corners are found; --round <pixels> says how round. --name <name>
  open <folder>                     Put a project folder from elsewhere on the list.
  copy <project>                    A second project beside it, with the same files and settings.
  show <project> [address]          What is in it and what it can make. With an address, what is there: the presets for
                                   a device, or everything that can be changed in one of them, with its limits.
                                   --scene <id> adds how far everything in one scene of a film can go.
  set <project> [address] <change>  Change its data. <change> is JSON, a JSON file, or - for standard input. With an
                                   address it is about that preset on that device, and no other.

Making pictures and films
  check <project> <kit>...          What a kit will write, what is missing, and the names used in changes.
  preview <project> <kit>...        A picture of everything in it, to look at. --all shows every template, mockup or film.
                                    --picture <id> shows one kind of picture, larger (ids are in "check").
                                    --still <second> draws one frame of a film exactly as the export will, in the
                                    quality asked for, and says how long the whole export takes.
  export <project> <kit>...         Write the files.
  <kit> is a kit's id, "mockups" or "cinematics", or an address: mockups or cinematics, a device and a preset, as in
        mockups/samsung-fold/under-leaves. Files go to the folder of that device. "preview" also takes an address
        without a preset, and then shows all of them on that device. "sets" stands for several kinds of device.
  --template <id>                   Another template or mockup for this run only.
  For mockups: --format wide|square|portrait, and for realistic ones --quality, --resolution and --samples
  For cinematics: --film <id>, --format wide|square|tall, --quality, --resolution, --samples, --fps,
                  --still <second> for one picture

  --quality quick|standard|high|best  A preset. "quick" takes seconds; the others follow real light, each longer than
                                      the one before. Without it, the project's own. The options below change parts of it.
  --samples 8 to 1024               Paths of light for each pixel. More are smoother and take longer in proportion.
  --resolution 720p|1080p|1440p|4k  Size. 4k has four times the pixels of 1080p, and takes four times as long.
  --fps 24|30|60                    Frames a second.

What there is
  list projects|types|kits|templates <kit>|films|devices|fonts|sets|things
  template show design <id>         A design: a short text that is laid out as a template of every kit. To make the look of
                                    one product. The ids are those of the first eleven templates of any kit, and your own.
  template show <kit> <id>          A template's data, to write your own from. "cinematics" shows a film with its camera moves.
  template save <file>              Add your own design, template, mockup or film: JSON, a JSON file, or -. Its id starts
                                    with "my-". A design gives a template for every kit, all with that id.
  doctor                            Which browser draws, and what it can do.
  skill [file]                      The guide for agents. --to <folder> saves all of it there.
  mcp                               Offers these commands as tools to an agent's program, which starts this by itself.

--version says which version this is. --json gives results as JSON. Projects are named by name, id or folder.`

const OPTIONS = {
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  type: { type: 'string', multiple: true },
  tagline: { type: 'string' },
  folder: { type: 'string' },
  platform: { type: 'string' },
  as: { type: 'string' },
  round: { type: 'string' },
  name: { type: 'string' },
  device: { type: 'string' },
  all: { type: 'boolean' },
  template: { type: 'string' },
  film: { type: 'string' },
  format: { type: 'string', multiple: true },
  quality: { type: 'string' },
  resolution: { type: 'string' },
  fps: { type: 'string' },
  samples: { type: 'string' },
  still: { type: 'string' },
  picture: { type: 'string' },
  scene: { type: 'string' },
  to: { type: 'string' },
} as const

const stop = (message: string): never => {
  throw new Error(message)
}
/** The lines of a list. */
const inLines = (rows: Record<string, unknown>[]) =>
  rows
    .map((r) =>
      Object.values(r)
        .filter((v) => v !== '')
        .map((v) => (Array.isArray(v) ? (v.length ? `\n    ${v.join('\n    ')}` : '') : String(v)))
        .join('  '),
    )
    .join('\n') || 'None.'
/** In place of a kit: what templates of every kit are laid out from. */
export const DESIGN = 'design'
const one = <T extends string>(what: string, value: string, all: readonly T[]): T => known(what, value, all, (v) => v)

interface Exported {
  folder: string
  files: string[]
  issues: (Issue & { where: string })[]
}

/** Who a command works for: where its results go, and what draws for it. */
export interface Way {
  /** The result, as data and in words. */
  give(value: unknown, words: string): void
  /** A result that is a text of its own, such as a guide or a template. */
  text(text: string): void
  /** Something to know that the result does not say. */
  say(line: string): void
  /** What is being done just now. */
  step(line: string): void
  browser(): Promise<Hidden>
  /** Takes the pictures of a preview as JPEG in base64, for someone who cannot open its file. */
  show?(jpegs: string[]): void
  /** How many characters of them it can take from one command. */
  room?: number
}

/** The command line. Results go to stdout, progress and problems to stderr. */
export async function run(argv: string[], home: string): Promise<number> {
  const store = createStore(home)
  const json = argv.includes('--json')
  const say = (line: string) => void process.stderr.write(`${line}\n`)
  let hidden: Hidden | undefined
  try {
    return await perform(argv, store, {
      give: (value, words) => console.log(json ? JSON.stringify(value, null, 2) : words),
      text: (text) => console.log(text),
      say,
      step: say,
      browser: async () => (hidden ??= await openHidden(store)),
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if (json) console.log(JSON.stringify({ ok: false, error: message }, null, 2))
    else say(`PROBLEM: ${message}`)
    return 1
  } finally {
    await hidden?.close()
  }
}

/** Does one command and gives its exit code: 1 when something asked for was not made. Throws when it cannot be done. */
export async function perform(argv: string[], store: Store, way: Way): Promise<number> {
  const { give, say, step, browser } = way
  const { values: o, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true })
  // The editor calls 4:5 by its other name.
  o.format = o.format?.map((f) => (f === 'portrait' ? 'tall' : f))
  const [command, ...rest] = positionals
  if (o.version) {
    way.text(version)
    return 0
  }
  if (o.help || !command || command === 'help') {
    way.text(HELP)
    return 0
  }

  async function find(name: string | undefined) {
    if (!name) return stop('Name a project. "storelit list projects" shows them.')
    const all = await store.list()
    const folder = await realpath(resolve(name)).catch(() => resolve(name))
    const hits = all.filter((p) => p.id === name || p.name === name || p.folder === folder)
    const [hit] = hits
    if (!hit) return stop(`There is no project "${name}". There are: ${all.map((p) => p.name).join(', ') || 'none'}.`)
    if (hits.length > 1)
      return stop(`${hits.length} projects are called "${name}". Use a folder: ${hits.map((p) => p.folder).join(', ')}`)
    if (hit.missing) return stop(`${hit.folder} has no project that can be read.`)
    return hit
  }
  /** Changes a project on disk. The editor or another tool may have saved in between, so the change is then made again. */
  async function change(id: string, make: (p: Product) => Product) {
    for (let tries = 0; ; tries++) {
      const { product } = await store.open(id)
      const next = make(product)
      try {
        await store.save(id, next)
        return next
      } catch (e) {
        if (!(e instanceof Fail) || e.status !== 409 || tries === 50) throw e
      }
    }
  }
  const mine = (): Promise<Own> => store.listTemplates()

  const summary = (product: Product, folder: string) => ({
    id: product.id,
    name: product.name,
    tagline: product.tagline,
    types: product.types,
    folder,
    brand: { primary: product.brand.primary, accent: product.brand.accent },
    logo: product.assets.find((a) => a.id === product.brand.logoAssetId)?.name ?? null,
    files: product.assets.map((a) => ({
      name: a.name,
      id: a.id,
      kind: a.kind,
      ...(isCapture(a) ? { screen: shapeOfAsset(product, a) } : {}),
      ...(a.device ? { device: publicId(a.device) } : {}),
      ...(a.platform ? { platform: a.platform } : {}),
      size: `${a.width}×${a.height}`,
      ...(a.headline ? { headline: a.headline } : {}),
      ...(a.subline ? { subline: a.subline } : {}),
      ...(a.fit ? { fit: a.fit } : {}),
    })),
    kits: kitsFor(product.types).map((k) => k.id),
  })
  const inWords = (s: ReturnType<typeof summary>) =>
    [
      `${s.name} · ${s.types.join(', ') || 'no type'}\n${s.folder}`,
      `Logo: ${s.logo ?? 'none'} · colours ${s.brand.primary} ${s.brand.accent}`,
      ...s.files.map(
        (f) =>
          `  ${f.name}  ${f.kind}${f.device ? `, for ${f.device}` : f.screen && f.kind !== 'art' ? `, ${f.screen}` : ''}${f.platform ? `, ${f.platform}` : ''}  ${f.size}${f.headline ? `  ${JSON.stringify(f.headline)}` : ''}`,
      ),
      `Kits: ${[...s.kits, MOCKUPS.id, FILMS].join(', ')}`,
    ].join('\n')

  /** One thing that a command is about: a kit, the mockups or the films, and for those perhaps one preset on a device. */
  interface Run {
    kit: string
    /** The project as this run uses it: options stand in for its own settings without being saved. */
    product: Product
    /** Without a preset it is about all of them on that device. */
    at?: { kit: StageId; device: At['device']; made?: Made }
    /** What people call it: the kit or the address, as it was asked for. */
    name: string
  }
  async function forRun(name: string | undefined) {
    const { id, folder } = await find(name)
    const { product: saved } = await store.open(id)
    const own = await mine()
    const list = rest.slice(1)
    if (!list.length) stop(`Name a kit, "${MOCKUPS.id}" or "${FILMS}". "storelit list kits" shows them.`)
    for (const kit of list) if (kit !== FILMS && !isAddress(kit)) knownKit(kit)
    // A design gives a template of the same name for every store and launch kit.
    if (o.template && list.length > 1 && list.some((k) => k === MOCKUPS.id || isAddress(k)))
      stop('--template goes with one kit at a time where mockups are asked for.')
    const number = (given: string | undefined) => (given === undefined ? undefined : Number(given))
    const quality = { quality: o.quality, resolution: o.resolution, samples: number(o.samples) }
    const asks = Object.values(quality).some((v) => v !== undefined)
    if (o.film) known('film', o.film, [...allFilms, ...own.films], (f) => f.id)
    let lit = false
    const runs = list.map((asked): Run => {
      const address = isAddress(asked) ? readAddress(asked, own, saved) : undefined
      const kit = address?.kit ?? asked
      let product = saved
      let at: Run['at']
      if (address?.device) {
        if (o.film ?? o.template) stop(`--${o.film ? 'film' : 'template'}: "${asked}" says that already.`)
        at = { kit: address.kit, device: address.device, ...(address.made ? { made: address.made } : {}) }
        if (address.made) {
          const laid = laidOut(product, at as At)
          product = inside(product, laid)
          at = laid
        }
      }
      if (kit === FILMS) {
        if (o.film || o.format || asks || o.fps)
          product = applyChange(
            product,
            { cinematics: { film: o.film, formats: o.format, ...quality, fps: number(o.fps) } },
            own,
          )
        if (!at) product = inForce(product, FILMS, filmOf(product, own.films))
        lit = true
      }
      if (kit === MOCKUPS.id) {
        if (o.template) product = withChosen(product, { kit: 'mockups', made: mockupNamed(product, o.template, own) })
        // The sizes of a realistic mockup are kept apart from those of films.
        if (o.format) {
          const skip = FORMAT_IDS.filter((f) => !o.format?.includes(f))
          const kept = product.documents[STUDIO] ?? emptyDocument('')
          product = { ...product, documents: { ...product.documents, [STUDIO]: { ...kept, disabled: skip } } }
        }
        const scene = sceneOf(product, own.scenes)
        if (scene && asks)
          product = applyChange(product, { kits: { mockups: { template: scene.id, ...quality } } }, own)
        if (!at) {
          const made = scene ?? templateOf(product, MOCKUPS, own.templates)
          if (made) product = inForce(product, 'mockups', made)
        }
        lit ||= !!scene
      }
      return { kit, product, name: asked, ...(at ? { at } : {}) }
    })
    // Said rather than passed over in silence. Flat pictures are always quick, so that much may be asked of them.
    const idle = !lit && (['samples', 'resolution', 'quality'] as const).find((k) => o[k] && o[k] !== 'quick')
    if (idle) stop(`--${idle} goes with cinematics and realistic mockups only.`)
    if (o.fps && !runs.some((x) => x.kit === FILMS)) stop('--fps goes with cinematics only.')
    return { folder, own, runs }
  }
  /** Runs about one thing each. An address without a preset has too much for some commands. */
  const single = (runs: Run[]) => {
    for (const { at, name } of runs)
      if (at && !at.made)
        stop(
          `Name a preset: ${name.replace(/\/$/, '')}/<preset>. There are: ${presetsAt(at.kit, at.device).map(slugOf).join(', ')}.`,
        )
    return runs
  }
  const kitRun = (product: Product, id: string, { templates: own }: Own) => {
    const whole = knownKit(id)
    // Planned with only these sizes, so that a remark about all pictures stands with one that is made.
    const kit =
      id === MOCKUPS.id && o.format
        ? { ...whole, artifacts: whole.artifacts.filter((a) => o.format?.includes(a.id)) }
        : whole
    const template = o.template
      ? known(`${kit.id} template`, o.template, templatesOf(product, kit, own), (t) => t.id)
      : (templateOf(product, kit, own) ?? stop(`${kit.name} has no templates.`))
    const doc = { ...(product.documents[kit.id] ?? emptyDocument(template.id)), templateId: template.id }
    return { kit, template, doc, planned: plan(product, kit, template, doc) }
  }
  /** Whether a kit has its template only because nobody chose one, which is easily missed after saving one's own. */
  const unchosen = (product: Product, id: string) => (o.template || product.documents[id] ? undefined : true)
  const templateInWords = (r: { template?: string; unchosen?: boolean | undefined }) =>
    `template ${r.template}${r.unchosen ? ' (the first one, as none was chosen)' : ''}`
  const filmRun = (product: Product, own: Own): PlannedFilm =>
    planFilm(product, filmOf(product, own.films), filmDocument(product))
  /** The mockup for this run, where it is one in real light. */
  const sceneRun = (product: Product, id: string, own: Own): PlannedFilm | undefined => {
    const scene = id === MOCKUPS.id ? sceneOf(product, own.scenes) : undefined
    return scene && planScene(product, scene)
  }
  /** What is wrong with a scene or a film, seen by the page that draws it. */
  const faultsIn = async (product: Product, planned: PlannedFilm) =>
    (await browser()).ask<Faults>({ do: 'faults', product, planned, formats: planned.files.map((f) => f.format) })
  /** A film as it is drawn, where someone moved something in it: less far than asked for, if something is in the way. */
  const fitted = async (product: Product, planned: PlannedFilm) =>
    planned.job.base ? (await browser()).ask<Fitted>({ do: 'fit', product, planned }) : undefined
  /** The same at an address, with the plan it is about. */
  const fittedAt = async (product: Product, asked: At) => {
    const at = laidOut(product, asked)
    if (!('shots' in at.made) || at.made.kit) return undefined
    const there = inside(product, at)
    const planned = planFilm(there, at.made, filmDocument(there))
    return { planned, fitted: await fitted(there, planned) }
  }
  /** Whether a film or realistic mockup can be made here. */
  function ready(planned: PlannedFilm, page: Hidden) {
    const { film } = planned.job
    const what = planned.kind === 'mockup' ? 'mockup' : 'film'
    if (planned.missing) stop(`${film.id} ${planned.missing}. Add one, or choose another ${what}.`)
    const { light } = planned.quality
    if (light === 'traced' && !page.able.trace)
      stop(
        `Traced light needs WebGPU on a graphics card, which ${page.browser} does not give here. Add --quality quick to export with the quick light.`,
      )
    return { light }
  }
  /** The frame of a film that --still names. */
  function frameAt({ job: { film } }: PlannedFilm) {
    const second = Number(o.still)
    if (!(second >= 0 && second <= secondsOf(film))) stop(`--still is a second between 0 and ${secondsOf(film)}.`)
    return Math.min(framesOf(film) - 1, Math.round(second * FPS))
  }
  const farIn = (kind: PlannedFilm['kind'], p: Progress) =>
    [
      kind === 'film' ? `Frame ${p.frame} of ${p.frames}` : `Picture ${p.file} of ${p.files}`,
      ...(kind === 'film' && p.files > 1 ? [`${p.format}, film ${p.file} of ${p.files}`] : []),
      `${Math.floor(p.part * 100)}%`,
      ...(p.left === undefined ? [] : [`about ${lasting(p.left)} left`]),
    ].join(', ')
  /** One frame of a film as the export will have it, and what that says about the whole. */
  async function trial(folder: string, own: Own, runs: Run[]) {
    const [{ kit, product }] = single(runs) as [Run]
    if (runs.length !== 1 || kit !== FILMS) return stop('--still goes with cinematics only.')
    const planned = filmRun(product, own)
    const page = await browser()
    const { light } = ready(planned, page)
    const { job, kind, quality, files } = planned
    const frame = frameAt(planned)
    const { format, width, height } = files[0] ?? stop('No shape of it is switched on. Name one with --format.')
    const name = `${job.film.id}-${format}-${String(frame).padStart(3, '0')}-${quality.id}.png`
    step(`Drawing one frame of ${width}×${height}: ${qualityInWords(kind, quality)}…`)
    const most = way.show ? (way.room ?? 1) : 0
    const task = { do: 'trial', product, planned, name, format, time: frame / FPS, most }
    const { seconds, whole, views } = await page.ask<{ seconds: number; whole?: number; views: string[] }>(task)
    way.show?.(views)
    const file = join(folder, 'exports', 'previews', name)
    const frames = files.length * framesOf(job.film, quality.fps)
    const said = whole === undefined ? 'takes as long as it takes to draw them' : `takes ${roughly(whole)}`
    give(
      {
        files: [file],
        size: `${width}×${height}`,
        quality: quality.id,
        light,
        ...(light === 'traced' ? { samples: quality.samples } : {}),
        fps: quality.fps,
        seconds: Math.round(seconds * 10) / 10,
        export: {
          files: files.map((f) => f.name),
          frames,
          ...(whole === undefined ? {} : { seconds: Math.round(whole) }),
        },
      },
      `${file}\nDrawn in ${seconds.toFixed(1)} s. The export has ${frames} frames in ${files.length} ${files.length === 1 ? 'file' : 'files'} and ${said}.`,
    )
    return 0
  }
  /** The same remark about several files is said once. */
  const issueLines = (issues: (Issue & { where: string })[]) => {
    const said = new Map<string, { level: string; where: string[] }>()
    for (const { level, message, where } of issues) {
      const old = said.get(message) ?? { level, where: [] }
      if (!old.where.includes(where)) old.where.push(where)
      said.set(message, old)
    }
    const name = { error: 'PROBLEM', warning: 'Note' } as Record<string, string>
    return [...said].map(([message, { level, where }]) =>
      level === 'error' || level === 'warning'
        ? `  ${name[level]}: ${where.join(', ')}: ${message}`
        : `  Store rule, for you to check: ${message}`,
    )
  }

  switch (command) {
    case 'create': {
      const name = rest.join(' ').trim() || stop('Give the project a name.')
      const types = (
        o.type ?? stop(`Say what it is with --type. There are: ${productTypes.map((t) => t.id).join(', ')}.`)
      ).flatMap((t) => t.split(','))
      for (const t of types) known('product type', t, productTypes, (p) => p.id)
      const same = (await store.list()).find((p) => p.name === name && !p.missing)
      if (same && !o.folder) stop(`"${name}" is already here: ${same.folder}. Use it, or give another --folder.`)
      const made = await store.create({
        name,
        tagline: o.tagline ?? '',
        types,
        folder: o.folder && resolve(o.folder),
      })
      const s = summary(made.product, made.folder)
      give(s, `${made.existing ? 'Opened' : 'Made'} ${inWords(s)}`)
      return 0
    }
    case 'open': {
      const made = await store.adopt(resolve(rest[0] ?? stop('Name the folder of a project.')))
      const s = summary(made.product, made.folder)
      give({ ...s, copied: made.copied }, `Opened ${inWords(s)}`)
      return 0
    }
    case 'copy': {
      const made = await store.copy((await find(rest[0])).id)
      give(made, `Copied to ${made.folder}. Name it by that folder.`)
      return 0
    }
    case 'add': {
      const { id, folder } = await find(rest[0])
      const platform = o.platform === undefined ? undefined : one('platform', o.platform, AssetPlatform.options)
      if (o.device !== undefined && !deviceNamed(o.device))
        stop(`There is no device "${o.device}". There are: ${LISTED.map(publicId).join(', ')}.`)
      const as = o.as === undefined ? undefined : one('kind', o.as, ['logo', 'screenshot', 'recording', 'art'] as const)
      const paths: string[] = []
      for (const given of rest.slice(1)) {
        const path = resolve(given)
        const info = await stat(path).catch(() => stop(`There is no file ${path}.`))
        if (!info.isDirectory()) paths.push(path)
        else for (const n of await readdir(path)) if (typeOfFile(n) && !n.startsWith('.')) paths.push(join(path, n))
      }
      if (!paths.length) stop(`Name files or folders to add. They can be ${FILE_NAMES}.`)
      paths.sort((a, b) => byName(basename(a), basename(b)))
      const before = (await store.open(id)).product.assets
      const page = await browser()
      const added: { name: string; kind: string; device?: string; replaced: boolean; remark?: string }[] = []
      const problems: string[] = []
      for (const path of paths) {
        const name = basename(path)
        try {
          const mime = typeOfFile(name) ?? stop(`Not a supported file. Use ${FILE_NAMES}.`)
          const data = await readFile(path)
          type Seen = Pick<Asset, 'kind' | 'orientation' | 'width' | 'height'> & {
            colours?: { primary: string; accent: string } | null
            remark?: string
          }
          const { colours, remark, ...seen } = await page.ask<Seen>({
            do: 'inspect',
            file: page.lend(data),
            name,
            mime,
            logo: as === 'logo',
          })
          const kind = as ?? seen.kind
          if ((kind === 'recording') !== (mime.startsWith('video/') || mime === 'image/gif'))
            stop(`It cannot be a ${kind}.`)
          const extension = extname(name).toLowerCase().slice(1).replace('jpeg', 'jpg')
          const asset: Asset = {
            id: randomUUID(),
            ...seen,
            kind,
            ...(platform && kind !== 'logo' && kind !== 'art' ? { platform } : {}),
            ...(await store.addAsset(id, extension, data)),
            name,
            mime,
          }
          let replaced = false
          let target: DeviceId | undefined
          await change(id, (p) => {
            const next = withAsset(p, asset, before)
            replaced = next.replaced
            const shot = next.product.assets.find((a) => a.hash === asset.hash && isCapture(a))
            if (o.device && shot) next.product = withDevice(next.product, shot.id, deviceFor(o.device, asset))
            target = next.product.assets.find((a) => a.id === shot?.id)?.device
            // The first logo is the product's, and so is one that was named as such.
            const own = next.product.assets.find((a) => a.hash === asset.hash && a.kind === 'logo')
            if (!own || (p.brand.logoAssetId && as !== 'logo')) return next.product
            return { ...next.product, brand: { ...next.product.brand, ...colours, logoAssetId: own.id } }
          })
          added.push({
            name,
            kind,
            ...(target ? { device: publicId(target) } : {}),
            replaced,
            ...(remark ? { remark } : {}),
          })
          step(
            `${replaced ? 'Replaced' : 'Added'} ${name} (${kind}, ${seen.width}×${seen.height}${target ? `, for ${publicId(target)}` : ''})`,
          )
          if (remark) step(`${name}: ${remark}`)
          const pieces = replaced ? piecesOfName((await store.open(id)).product, name) : []
          if (pieces.length)
            step(`${name}: ${pieces.join(', ')} still show the old one. Cut them again from the new one.`)
        } catch (e) {
          problems.push(`${name}: ${e instanceof Error ? e.message : e}`)
        }
      }
      const { product } = await store.open(id)
      if (
        product.types.includes('android') &&
        product.types.includes('ios') &&
        !platform &&
        added.some((a) => a.kind === 'screenshot' || a.kind === 'recording')
      )
        say('This product has an Android and an iOS app, so captures need --platform to be used in their stores.')
      const s = summary(product, folder)
      give({ added, problems, project: s }, inWords(s))
      for (const p of problems) step(`PROBLEM: ${p}`)
      return problems.length ? 1 : 0
    }
    case 'cut': {
      const { id, folder } = await find(rest[0])
      const { product: before } = await store.open(id)
      const captures = before.assets.filter((a) => a.kind === 'screenshot')
      const capture = known('capture', rest[1] ?? stop('Name a capture of the project.'), captures, (a) => a.name)
      const boxes = rest.slice(2).map((given) => {
        // As Android's own tool prints them: two corners.
        const corners = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/.exec(given.trim())?.slice(1).map(Number)
        if (corners) {
          const [left, top, right, bottom] = corners as [number, number, number, number]
          return { x: left, y: top, w: right - left, h: bottom - top }
        }
        const [x, y, w, h, ...more] = given.split(',').map((v) => (v.trim() ? Number(v) : Number.NaN))
        if (more.length || [x, y, w, h].some((v) => v === undefined || !Number.isFinite(v)))
          return stop(
            `"${given}" is not a place. Write x,y,width,height in pixels of the capture, such as 60,420,960,250.`,
          )
        return { x: x!, y: y!, w: w!, h: h! }
      })
      if (!boxes.length)
        stop(`Say where: x,y,width,height in pixels. ${capture.name} is ${capture.width}×${capture.height}.`)
      const round = o.round === undefined ? undefined : Number(o.round)
      if (round !== undefined && !(round >= 0)) stop('--round is a number of pixels.')
      if (o.name && boxes.length > 1) stop('--name goes with one place at a time.')
      const page = await browser()
      const file = await readFile(join(folder, 'assets', capture.file))
      const made: { name: string; layer: string; size: string; round: number }[] = []
      for (const box of boxes) {
        const { png, ...cut } = await page.ask<{
          png: string
          width: number
          height: number
          round: number
          at: [number, number, number, number]
        }>({ do: 'cut', file: page.lend(file), mime: capture.mime, box, round })
        const stored = await store.addAsset(id, 'png', Buffer.from(png, 'base64'))
        let name = ''
        let nth = 0
        await change(id, (p) => {
          const bare = (n: string) => n.replace(/\.[a-z0-9]+$/i, '')
          const taken = new Set(p.assets.map((a) => a.name))
          let n = 1
          while (taken.has(`${bare(capture.name)}-piece-${n}.png`)) n++
          name = o.name ? `${bare(o.name)}.png` : `${bare(capture.name)}-piece-${n}.png`
          const { width, height, at } = cut
          const old = p.assets.find((a) => a.kind === 'art' && a.name === name)
          const piece: Asset = {
            id: old?.id ?? randomUUID(),
            kind: 'art',
            orientation: width > height * 1.05 ? 'landscape' : height > width * 1.05 ? 'portrait' : 'square',
            ...stored,
            name,
            mime: 'image/png',
            width,
            height,
            from: capture.id,
            at,
          }
          const assets = old ? p.assets.map((a) => (a === old ? piece : a)) : [...p.assets, piece]
          nth = piecesOf({ assets }, capture.id).findIndex((a) => a.id === piece.id) + 1
          return { ...p, assets }
        })
        made.push({
          name,
          layer: nth === 1 ? 'piece.<n>' : `piece.<n>.${nth}`,
          size: `${cut.width}×${cut.height}`,
          round: cut.round,
        })
        step(`Cut ${name} (${cut.width}×${cut.height}, corners ${cut.round})`)
      }
      give(
        { made },
        `${made.map((m) => `${m.name}: a template shows it as "${m.layer}" where the capture is in "screen.<n>", or by its name.`).join('\n')}`,
      )
      return 0
    }
    case 'show': {
      const { id, folder } = await find(rest[0])
      const { product } = await store.open(id)
      if (rest[1]) return await showAt(product, rest[1], await mine())
      const s = summary(product, folder)
      give(s, inWords(s))
      return 0
    }
    case 'set': {
      const { id, folder } = await find(rest[0])
      const address = rest.length > 2 || (rest[1] && isAddress(rest[1])) ? rest[1] : undefined
      const change_ = address ? rest[2] : rest[1]
      const input = await data(
        change_ ?? stop('Give the change as JSON, as a JSON file, or - for standard input.'),
        'The change',
      )
      const own = await mine()
      const make = (p: Product) =>
        address ? applyChangeAt(p, wholeAddress(address, own, p), input, own) : applyChange(p, input, own)
      const moves = typeof input === 'object' && input && ('keys' in input || 'seen' in input)
      if (address && moves) {
        const next = make((await store.open(id)).product)
        const { planned, fitted: seen } = (await fittedAt(next, wholeAddress(address, own, next))) ?? {}
        if (planned && seen?.stuck.length) stop(stuckInWords(planned.places, seen.stuck).join('\n'))
      }
      const product = await change(id, make)
      const s = summary(product, folder)
      if (address) {
        const at = wholeAddress(address, own, product)
        const now = moves ? await fittedAt(product, at) : undefined
        const held = now?.fitted ? heldInWords(now.planned.places, now.fitted.held) : []
        give(
          { saved: true, now: describeAt(product, at, { fitted: now?.fitted }) },
          [`Saved for ${addressOf(at)}.`, ...held].join('\n'),
        )
      } else give({ saved: true, project: s }, 'Saved.')
      return 0
    }
    case 'check': {
      const { own, runs } = await forRun(rest[0])
      let bad = false
      const look = async ({ kit: id, product }: Run) => {
        const planned = sceneRun(product, id, own)
        if (planned) {
          const scene = describeScene(planned)
          bad ||= !!scene.problem
          const { seen, problems } = await faultsIn(product, planned)
          return { kit: id, ...scene, seen, faults: problems }
        }
        if (id === FILMS) {
          const run = filmRun(product, own)
          const film = describeFilm(run)
          bad ||= !!film.problem
          const looked = async () => (film.problem ? [] : (await faultsIn(product, run)).problems)
          const faults = await looked().catch((e: Error) => {
            if (run.job.say || run.job.base) throw e
            // Without words or anything moved only the size of its captures was looked at, which is no reason to fail.
            step(`The size of its screenshots was not measured. ${e.message}`)
            return []
          })
          return { kit: id, ...film, faults }
        }
        const { kit, template, doc, planned: kitPlan } = kitRun(product, id, own)
        bad ||= kitPlan.issues.some((i) => i.level === 'error')
        const pictures = describePlan(product, kitPlan)
        return {
          kit: kit.id,
          template: template.id,
          unchosen: unchosen(product, id),
          repeated: [...repeats(pictures), ...withoutArt(pictures)],
          theme: { ...template.theme, ...doc.theme[template.id] },
          issues: kitPlan.issues,
          pictures,
        }
      }
      const out: Awaited<ReturnType<typeof look>>[] = []
      for (const run of single(runs)) out.push(await look(run))
      give(
        out.map((k, i) => {
          const at = runs[i]!.at
          return at?.made
            ? { ...k, address: addressOf(at as At), folder: `exports/${at.kit}/${deviceAt(at.device)}` }
            : k
        }),
        out
          .map((k) => {
            if (!('pictures' in k) || !k.pictures)
              return [
                `${k.kit}: ${k.id} (${k.look})`,
                ...(k.problem ? [`  PROBLEM: ${k.problem}`] : []),
                ...('faults' in k ? k.faults.map((f) => `  LOOK: ${f}`) : []),
                ...Object.entries(k.screens).map(([s, n]) => `  ${s}: ${n ?? 'empty'}`),
                ...('shots' in k && k.words
                  ? [
                      ...k.shots.map((s) => `  shot ${s}`),
                      ...Object.entries(k.words).map(([key, words]) => `  ${key}: ${JSON.stringify(words)}`),
                      ...(k.notes ?? []).map((n) => `  Note: ${n}`),
                    ]
                  : []),
                `  export: ${k.export}`,
                ...k.files.map((f) => `  ${f}`),
              ].join('\n')
            const lines = k.pictures.flatMap((a) => [
              `  ${a.label} (${a.id}, ${a.size}${a.required ? '' : ', optional'})${a.needs ? ` · left out, needs ${a.needs}` : ''}`,
              ...a.pictures.flatMap((p) => [
                ...p.frames.map(
                  (f) =>
                    `    ${f.id} → ${f.file ?? 'not written'}${f.problem ? ` · ${f.problem}` : ''}${f.off ? ' · off' : ''}`,
                ),
                ...Object.entries(p.words).map(([key, words]) => `      ${key}: ${JSON.stringify(words)}`),
                ...Object.entries(p.screens).map(
                  ([key, s]) => `      ${key}: ${s.shows ?? 'empty'}${s.device ? ` on ${s.device}` : ''}`,
                ),
                ...Object.entries(p.art).flatMap(([art, name]) => (name ? [`      ${art}: ${name}`] : [])),
              ]),
            ])
            return [
              `${k.kit}: ${templateInWords(k)}`,
              ...lines,
              ...k.repeated.map((r) => `  Note: ${r}`),
              ...issueLines(k.issues.map((i) => ({ ...i, where: i.artifactId }))),
            ].join('\n')
          })
          .join('\n\n'),
      )
      return bad ? 1 : 0
    }
    case 'preview': {
      const { folder, own, runs } = await forRun(rest[0])
      const files: string[] = []
      const faults: string[] = []
      let looked = false
      let room = way.room ?? 0
      if (o.still !== undefined) return await trial(folder, own, runs)
      if (o.quality ?? o.samples ?? o.resolution ?? o.fps)
        stop('Add --still <second> to see one frame of a film in that quality. The usual preview is always the same.')
      for (const [i, { kit: id, product, at, name: asked }] of runs.entries()) {
        const all = o.all || (at && !at.made)
        const scene = all ? undefined : sceneRun(product, id, own)
        const rows =
          at && !at.made
            ? await rowsAt(product, at.kit, at.device, own)
            : id === FILMS
              ? filmRows(product, own)
              : id === MOCKUPS.id && o.all
                ? mockupRows(product, own, (await browser()).able.webgl)
                : scene
                  ? sceneRows(scene)
                  : kitRows(product, id, own)
        const name = `${asked.replace(/\/$/, '').replaceAll('/', '-').slice(0, 72)}${o.all ? '-all' : ''}.png`
        step(`Drawing ${asked}…`)
        const page = await browser()
        // What a small one leaves over is for the next.
        const most = way.show ? Math.max(1, Math.floor(room / (runs.length - i))) : 0
        const { views } = await page.ask<{ views: string[] }>({ do: 'sheet', product, name, rows, most })
        for (const v of views) room -= v.length
        way.show?.(views)
        files.push(join(folder, 'exports', 'previews', name))
        const film = id === FILMS && !all ? filmRun(product, own) : undefined
        const seen = scene ?? (film?.missing ? undefined : film)
        if (seen && !all) {
          looked = true
          faults.push(...(await faultsIn(product, seen)).problems)
        }
      }
      give({ files, ...(looked ? { faults } : {}) }, [...files, ...faults.map((f) => `LOOK: ${f}`)].join('\n'))
      return 0
    }
    case 'export': {
      const { folder, own, runs } = await forRun(rest[0])
      if (o.still !== undefined && !(runs.length === 1 && runs[0]!.kit === FILMS))
        stop('--still goes with cinematics only.')
      const results: (Exported & { kit: string; template?: string; unchosen?: boolean | undefined; light?: string })[] =
        []
      const page = await browser()
      if (page.able.software) say('No graphics card can be used here, so the processor draws. That is slow for films.')
      for (const { kit: id, product, name } of single(runs)) {
        const planned = sceneRun(product, id, own) ?? (id === FILMS ? filmRun(product, own) : undefined)
        if (!planned) {
          step(`Exporting ${name}…`)
          const { template, planned } = kitRun(product, id, own)
          const made = await page.ask<Exported>({ do: 'kit', product, folder, kit: id, plan: planned })
          results.push({ kit: id, template: template.id, unchosen: unchosen(product, id), ...made })
          continue
        }
        const { light } = ready(planned, page)
        if (o.still !== undefined) {
          const frame = frameAt(planned)
          for (const format of o.format ? FORMAT_IDS.filter((f) => o.format?.includes(f)) : (['wide'] as const))
            results.push({
              kit: id,
              light,
              ...(await page.ask<Exported>({ do: 'film', product, folder, planned, still: { format, frame } })),
            })
          continue
        }
        if (id === FILMS && !page.able.h264)
          stop(`${page.browser} cannot write H.264 video. Use Chrome, Brave or Edge.`)
        const { kind, quality, files } = planned
        step(
          `Making ${files.map((f) => `${f.name} (${f.width}×${f.height})`).join(', ')}: ${qualityInWords(kind, quality)}…`,
        )
        let told = 0
        const made = await page.ask<Exported>({ do: 'film', product, folder, planned }, (p) => {
          // The first word as soon as there is something to say, and then now and again.
          if (p.left === undefined || (told && p.gone - told < 10)) return
          told = p.gone
          step(farIn(kind, p))
        })
        results.push({ kit: id, light, ...made })
      }
      const full = results.map((r) => ({ ...r, files: r.files.map((f) => join(r.folder, f)) }))
      const ok = full.every((r) => r.files.length > 0 && !r.issues.some((i) => i.level === 'error'))
      give(
        { ok, exports: full },
        full
          .map((r) =>
            [
              `${r.kit}: ${r.files.length} files${r.light ? `, ${r.light} light` : ''}${r.template ? `, with ${templateInWords(r)}` : ''}`,
              ...r.files.map((f) => `  ${f}`),
              ...issueLines(r.issues),
            ].join('\n'),
          )
          .join('\n'),
      )
      if (!ok) step('Not everything could be written. See the problems above.')
      return ok ? 0 : 1
    }
    case 'list': {
      const lists: Record<string, () => Promise<Record<string, unknown>[]> | Record<string, unknown>[]> = {
        projects: async () =>
          (await store.list()).map(({ id, name, folder, changed, missing, problem }) => ({
            id,
            name,
            folder,
            ...(changed ? { changed } : {}),
            ...(missing ? { missing: 'folder not found' } : problem ? { problem } : {}),
          })),
        types: () => productTypes.map(({ id, label }) => ({ id, name: label })),
        kits: () => [
          ...kits.map((k) => ({
            id: k.id,
            name: k.name,
            for: k.productTypes.join(', '),
            pictures: k.artifacts.map(
              (a) => `${a.id} ${a.size.width}×${a.size.height}${a.required ? '' : ' (optional)'}`,
            ),
          })),
          {
            id: MOCKUPS.id,
            name: MOCKUPS.name,
            for: 'any',
            pictures: MOCKUPS.artifacts.map((a) => {
              const large = PICTURES[a.id as FormatId]
              return `${a.id} ${a.size.width}×${a.size.height}, realistic ${large.width}×${large.height}`
            }),
          },
          { id: FILMS, name: 'Cinematics', for: 'any', pictures: ['MP4 films and stills'] },
        ],
        templates: async () => {
          const kit = knownKit(rest[1] ?? stop('Name a kit: "storelit list templates <kit>".'))
          const blank = { types: [], assets: [], documents: {}, brand: {} } as unknown as Product
          const own = await mine()
          const isMockups = kit.id === MOCKUPS.id
          const realistic = [...scenes, ...own.scenes].map((f) => ({
            id: f.id,
            name: f.name,
            kind: 'realistic',
            about: f.about ?? '',
            ...madeFor(f),
            look: f.stage.look,
            devices: f.devices.map((d) => `${d.id}: ${publicId(d.device)} shows ${d.slot}`),
          }))
          const others = templatesOf(blank, kit, own.templates).map((t) => ({
            id: t.id,
            name: t.name,
            ...(isMockups ? { kind: 'simple', ...madeFor(t) } : { font: t.theme.font }),
            colours: `ground ${t.theme.ground}, ink ${t.theme.ink}, accent ${t.theme.accent}, alt ${t.theme.alt}`,
          }))
          return isMockups ? [...realistic, ...others] : others
        },
        films: async () =>
          [...allFilms, ...(await mine()).films].map((f) => ({
            id: f.id,
            name: f.name,
            kind: textsOf(f).length ? 'promo film: tells about the product, with words and logo' : 'film without words',
            ...(f.about ? { about: f.about } : {}),
            ...madeFor(f),
            seconds: Number(secondsOf(f).toFixed(1)),
            look: f.stage.look,
            devices: f.devices.map((d) => `${d.id}: ${publicId(d.device)} shows ${d.slot}`),
          })),
        // A folding phone is one device with two screens.
        devices: () =>
          LISTED.map((id) => {
            const folding = foldingOf(id)
            const sizeOf = (one: DeviceId) => {
              const d = DEVICES[one]
              return 'screen' in d ? `${d.screen[0]}×${d.screen[1]}` : 'any size'
            }
            const takenBy = (one: DeviceId) => {
              const { takes } = recordOf(one)
              return takes ? `width / height from ${takes[0]} to ${takes[1]}` : 'any shape'
            }
            const [out, in_] = [anglesOf(id), folding && anglesOf(folding.open)]
            return {
              id: publicId(id),
              name: DEVICES[id].name,
              captures: folding ? `${sizeOf(id)} outer screen, ${sizeOf(folding.open)} inner screen` : sizeOf(id),
              takes: folding ? `${takenBy(id)} outer screen, ${takenBy(folding.open)} inner screen` : takenBy(id),
              shares: alikeIn3d(id)
                .filter((other) => other !== id && !isHidden(other))
                .map(publicId),
              ...(out && in_
                ? {
                    fold: `in mockups and films 0 (shut) to 180 (flat), with the inner screen on past ${OPENS}; in store kits outer screen ${out[0]} to ${out[1]}, inner screen ${in_[0]} to ${in_[1]}`,
                  }
                : {}),
              before: [id, ...(folding ? [folding.open] : [])].filter((old) => old !== publicId(id)),
            }
          }),
        sets: () => sceneryLines('set'),
        things: () => sceneryLines('thing'),
        fonts: () => Object.entries(FONTS).map(([id, f]) => ({ id, name: f.name })),
        looks: () =>
          LookId.options.map((id) => ({
            id,
            name: LOOK_NAMES[id],
            for: [FILM_LOOKS.includes(id) && FILMS, STUDIO_LOOKS.includes(id) && MOCKUPS.id].filter(Boolean).join(', '),
          })),
      }
      const what = one('list', rest[0] ?? '', Object.keys(lists))
      const found = await lists[what]!()
      give(found, inLines(found))
      return 0
    }
    case 'template': {
      if (rest[0] === 'show' && rest[1] === DESIGN) {
        const all = [...designs.map((design) => ({ id: design.id, design })), ...(await store.listDesigns())]
        const { design } = known('design', rest[2] ?? '', all, (d) => d.id)
        give(design, JSON.stringify(design, null, 1))
        return 0
      }
      if (rest[0] === 'show') {
        const kit = rest[1] === FILMS ? undefined : knownKit(rest[1] ?? stop('Name a kit and a template.'))
        const blank = { types: [], assets: [], documents: {}, brand: {} } as unknown as Product
        const own = await mine()
        const name = rest[2] ?? ''
        const found = !kit
          ? known('film', name, [...allFilms, ...own.films], (f) => f.id)
          : kit.id === MOCKUPS.id
            ? mockupNamed(blank, name, own)
            : known(`${kit.id} template`, name, templatesOf(blank, kit, own.templates), (t) => t.id)
        give(found, JSON.stringify(found, null, 1))
        return 0
      }
      if (rest[0] !== 'save' || !rest[1]) return stop('Use "template show <kit> <id>" or "template save <file>".')
      const input = await data(rest[1], 'The template')
      // Only films and realistic mockups have shots.
      if (typeof input === 'object' && input && 'shots' in input) {
        const film = readFilm(input)
        await store.saveTemplate(film.kit ?? FILMS, film.id, film)
        const kit = film.kit ? MOCKUPS.id : FILMS
        give(
          { saved: film.id, kit },
          `Saved ${film.id}. Choose it with "set" or ${film.kit ? `--template, for "${kit}"` : '--film'}.`,
        )
        return 0
      }
      if (isDesign(input)) {
        const { design, templates, notes } = readDesign(input)
        for (const t of templates) await store.saveTemplate(t.kit, t.id, t)
        await store.saveDesign(design, input)
        for (const n of notes) say(`Note: ${n}`)
        give(
          { saved: design.id, kits: templates.map((t) => t.kit), notes },
          `Saved ${design.id} as a template of every kit: ${templates.map((t) => t.kit).join(', ')}. Look with "storelit preview <project> <kit> --template ${design.id}". No project uses it yet: "storelit set <project> '{"kits":{"<kit>":{"template":"${design.id}"}}}'" chooses it, for each kit.`,
        )
        return 0
      }
      const template = readTemplate(input)
      await store.saveTemplate(template.kit, template.id, template)
      give(
        { saved: template.id, kit: template.kit },
        `Saved ${template.id} for ${template.kit}. Choose it with "set" or --template.`,
      )
      return 0
    }
    case 'doctor': {
      const { browser: path, able } = await browser()
      const lines = [
        `Browser: ${path}`,
        `Drawing: ${able.software ? 'on the processor, slowly' : 'on the graphics card'}${able.webgl ? '' : ', without 3D: devices are drawn flat'}`,
        `Traced light: ${able.trace ? 'yes' : 'no, films need --quality quick'}`,
        `MP4 films: ${able.h264 ? 'yes' : 'no'}`,
      ]
      give({ browser: path, ...able }, lines.join('\n'))
      return able.webgl && able.h264 ? 0 : 1
    }
    case 'skill': {
      if (!o.to) {
        way.text(SKILL[known('file', rest[0] ?? 'SKILL.md', Object.keys(SKILL), (n) => n)]!)
        return 0
      }
      const folder = join(resolve(o.to), 'storelit')
      const file = join(folder, 'SKILL.md')
      const had = existsSync(file)
      await mkdir(folder, { recursive: true })
      for (const [name, text] of Object.entries(SKILL)) await writeFile(join(folder, name), text)
      give({ file, replaced: had }, `${had ? 'Replaced' : 'Saved'} ${file}`)
      return 0
    }
    default:
      return stop(`There is no command "${command}". "storelit help" shows them.`)
  }

  /** An address with a preset. */
  function wholeAddress(text: string, own: Own, product: Product): At {
    const { kit, device, made } = readAddress(text, own, product)
    if (device && made) return { kit, device, made }
    return stop(
      device
        ? `Name a preset: ${kit}/${deviceAt(device)}/<preset>. There are: ${presetsAt(kit, device, own, product).map(slugOf).join(', ')}.`
        : `Name a device and a preset, as in ${kit}/iphone/hero. The devices are ${[...LISTED.map(publicId), SETS].join(', ')}.`,
    )
  }
  /** What there is at an address: the devices, the presets for one, or what can be changed in a preset. */
  async function showAt(product: Product, address: string, own: Own) {
    const { kit, device, made } = readAddress(address, own, product)
    const link = `http://127.0.0.1:${Number(process.env.STORELIT_PORT || 4178)}/#/p/${product.id}`
    const captured = (id: At['device']) =>
      id === SETS ? [] : product.assets.filter((a) => a.device && shutOf(a.device) === shutOf(id)).map((a) => a.name)
    /** The devices whose captures it shows, as it has none of its own. */
    const shownFrom = (id: At['device']) => {
      if (id === SETS || captured(id).length) return []
      const lent = [id, ...(foldingOf(id) ? [foldingOf(id)!.open] : [])].flatMap((d) => capturesLent(product, d))
      return [...new Set(lent.flatMap((a) => (a.device ? [publicId(a.device)] : [])))]
    }
    const lentInWords = (from: readonly string[]) => (from.length ? `, shows those of ${from.join(' and ')}` : '')
    if (!device) {
      // One that is no longer offered is there while the project has captures for it.
      const all: At['device'][] = [...LISTED, ...DEVICE_IDS.filter((id) => isHidden(id) && captured(id).length), SETS]
      const rows = all.map((id) => {
        const presets = presetsAt(kit, id, own, product)
        return {
          address: `${kit}/${deviceAt(id)}`,
          name: id === SETS ? 'Device Sets' : DEVICES[id].name,
          presets: presets.length,
          captures: captured(id).length,
          shows: shownFrom(id),
          changed: presets.filter((m) => isChangedAt(product, laidOut(product, { kit, device: id, made: m }))).length,
        }
      })
      give(
        { link: `${link}/${kit}`, devices: rows },
        rows
          .map(
            (r) =>
              `${r.address}  ${r.name}  ${r.presets} presets${r.address.endsWith(SETS) ? '' : `, ${r.captures} captures${lentInWords(r.shows)}`}${r.changed ? `, ${r.changed} changed` : ''}`,
          )
          .join('\n'),
      )
      return 0
    }
    if (!made) {
      const presets = presetsAt(kit, device, own, product).map((m) => {
        const at = laidOut(product, { kit, device, made: m })
        return {
          address: addressOf(at),
          name: titleOf(m),
          kind:
            'shots' in m ? (m.kit ? 'realistic' : textsOf(m).length ? 'promo film' : 'film without words') : 'simple',
          problem: missingAt(product, at) ?? null,
          changed: isChangedAt(product, at),
        }
      })
      const [captures, shows] = [captured(device), shownFrom(device)]
      give(
        { link: `${link}/${kit}/${deviceAt(device)}`, captures, shows, presets },
        [
          ...presets.map(
            (p) =>
              `${p.address}  ${p.name}  ${p.kind}${p.changed ? ', changed' : ''}${p.problem ? `  ${p.problem}` : ''}`,
          ),
          ...(device === SETS ? [] : [`Captures: ${captures.join(', ') || 'none'}${lentInWords(shows)}`]),
        ].join('\n'),
      )
      return 0
    }
    const at = laidOut(product, { kit, device, made })
    const there = inside(product, at)
    // How far each device can go is measured on the set, by the page that draws it.
    const planned = 'shots' in at.made && at.made.kit ? planScene(there, at.made) : undefined
    const page = planned && !planned.missing ? await browser() : undefined
    const room = page?.able.webgl
      ? (await page.ask<Looked>({ do: 'look', product: there, planned, formats: planned!.files.map((f) => f.format) }))
          .room
      : undefined
    const isFilm = 'shots' in at.made && !at.made.kit
    if (o.scene && !isFilm) stop(`--scene goes with films only, and ${addressOf(at)} is a mockup.`)
    const { fitted: drawn } = (await fittedAt(product, at)) ?? {}
    const found = {
      ...describeAt(product, { kit, device, made }, { room, fitted: drawn, scene: o.scene }),
      link: `${link}/${addressOf(at)}`,
    }
    const { devices, link: _, address: __, name, ...others } = found as typeof found & Record<string, unknown>
    const parts = ('scenes' in found && found.scenes) || []
    const words = (v: unknown): string =>
      typeof v !== 'object' || v === null
        ? String(v ?? 'none')
        : 'now' in v
          ? `${(v as { now: unknown }).now}${'least' in v ? ` (${(v as { least: number }).least} to ${(v as unknown as { most: number }).most}${'needs' in v ? `, for the rest it ${v.needs}` : ''})` : 'can' in v ? ` (of ${(v as { can: string[] }).can.join(', ')})` : ''}`
          : Array.isArray(v)
            ? v.join(', ') || 'none'
            : Object.entries(v)
                .map(([k, x]) => `${k} ${words(x)}`)
                .join(', ')
    give(
      found,
      [
        `${addressOf(at)}  ${name}`,
        ...Object.entries(devices).map(([id, d]) => `  ${id}: ${words(d)}`),
        ...Object.entries(others).flatMap(([k, v]) =>
          ['scenes', 'keys', 'limits', 'held'].includes(k) ? [] : [`  ${k}: ${words(v)}`],
        ),
        ...(parts.length ? ['  scenes, with what each screen shows:'] : []),
        ...parts.map(({ id, screens, starts, own, ...when }) => {
          const time =
            'at' in when
              ? `${when.at} to ${Math.round((when.at + when.seconds) * 100) / 100} s`
              : 'left out, as it has no capture'
          const shown = Object.entries(screens).map(([device, file]) => {
            const from = starts?.[device] ? ` from second ${starts[device]}` : ''
            return `${device} ${file ?? 'nothing'}${from}${own?.includes(device) ? ' for this scene alone' : ''}`
          })
          return `    ${id} (${time}): ${shown.join(', ')}`
        }),
        ...('keys' in found
          ? [
              '  keys, with where everything is at them:',
              ...Object.entries(found.keys ?? {}).flatMap(([name, all]) =>
                Object.entries(all).map(([what, values]) => `    ${name}: ${what} ${words(values)}`),
              ),
            ]
          : []),
        ...('limits' in found && found.limits
          ? [
              `  how far it goes in ${o.scene}:`,
              ...Object.entries(found.limits).flatMap(([name, all]) =>
                Object.entries(all).map(
                  ([what, parts]) =>
                    `    ${name}: ${what} ${Object.entries(parts)
                      .map(([part, [least, most]]) => `${part} ${least} to ${most}`)
                      .join(', ')}`,
                ),
              ),
            ]
          : []),
        ...('held' in found && found.held ? found.held.map((h) => `  LOOK: ${h}`) : []),
        `  ${found.link}`,
      ].join('\n'),
    )
    return 0
  }
  /** Every preset for a device, on that device. */
  async function rowsAt(product: Product, kit: StageId, device: At['device'], own: Own) {
    const solid = (await browser()).able.webgl
    if (!solid && kit !== FILMS)
      say('Realistic mockups need WebGL, which this browser does not offer, so only simple ones are shown.')
    const all = presetsAt(kit, device, own, product).map((made) => {
      const at = laidOut(product, { kit, device, made })
      return { at, there: inside(product, at) }
    })
    if (kit === FILMS)
      return all.flatMap(({ at, there }) =>
        filmStrip(there, planFilm(there, at.made as Film, filmDocument(there)), [0.5], 200),
      )
    return sheetOf(
      (solid ? all : []).flatMap(({ at, there }) => ('shots' in at.made ? [planScene(there, at.made)] : [])),
      all.flatMap(({ at, there }) =>
        'shots' in at.made
          ? []
          : [
              {
                id: slugOf(at.made),
                scenes: plan(there, MOCKUPS, at.made, there.documents[MOCKUPS.id]!).artifacts[0]!.scenes,
              },
            ],
      ),
    )
  }
  function kitRows(product: Product, id: string, own: Own) {
    if (!o.all) {
      const { kit, template, planned } = kitRun(product, id, own)
      if (o.picture)
        known(
          'picture',
          o.picture,
          planned.artifacts.filter((a) => a.scenes.length),
          (a) => a.artifact.id,
        )
      return planned.artifacts
        .filter((a) => a.scenes.length && (!o.picture || a.artifact.id === o.picture))
        .flatMap((a) => {
          const { width, height } = a.artifact.size
          const usual = a.artifact.role === 'icon' ? 128 : height > width ? 480 : 300
          const tall = o.picture ? Math.min(height, usual * 2) : usual
          // Pictures that will not be written for want of captures are left out, unless there are no others.
          const filled = a.scenes.filter((s) => s.frames.some((f) => !f.missing))
          return inRows(filled.length ? filled : a.scenes, (s) => (s.job.scene.span * tall * width) / height).map(
            (scenes, i) => ({
              label: `${kit.name} · ${template.id} · ${a.artifact.label} (${a.artifact.id})${i ? ', more' : ''}`,
              height: tall,
              scenes,
            }),
          )
        })
    }
    const kit = knownKit(id)
    return templatesOf(product, kit, own.templates).map((t) => {
      const doc = { ...(product.documents[kit.id] ?? emptyDocument(t.id)), templateId: t.id }
      const { artifacts } = plan(product, kit, t, doc)
      const shown =
        artifacts.find((a) => a.artifact.role === 'screenshot' || a.artifact.role === 'mockup') ?? artifacts[0]!
      return { label: t.id, height: 340, scenes: shown.scenes.slice(0, 5) }
    })
  }
  function nameOf({ job: { film }, missing }: PlannedFilm) {
    return `${film.id} · ${film.name}${missing ? ` · ${missing}` : ''}`
  }
  function sceneRows(planned: PlannedFilm) {
    const one = o.picture && known('picture', o.picture, planned.files, (f) => f.format)
    const files = one ? [one] : planned.files
    const scenes = files.map(({ format }) => ({ planned, format, note: format }))
    return [{ label: nameOf(planned), height: one ? 720 : 480, samples: 48, scenes3d: scenes }]
  }
  /** Every mockup, three in a row. Without 3D only the simple ones, which are then drawn flat. */
  function mockupRows(product: Product, own: Own, solid: boolean) {
    if (!solid) say('Realistic mockups need WebGL, which this browser does not offer, so only simple ones are shown.')
    const realistic = (solid ? listScenes(product, own.scenes) : []).map(({ film }) => planScene(product, film))
    const simple = templatesOf(product, MOCKUPS, own.templates).map((t) => {
      const doc = { ...(product.documents[MOCKUPS.id] ?? emptyDocument(t.id)), templateId: t.id }
      return { id: t.id, scenes: plan(product, MOCKUPS, t, doc).artifacts[0]!.scenes }
    })
    return sheetOf(realistic, simple)
  }
  /** Mockups in their wide size, three in a row, the realistic ones first. */
  function sheetOf(scenes: PlannedFilm[], simple: { id: string; scenes: PlannedScene[] }[]) {
    const threes = <T>(all: T[]) =>
      Array.from({ length: Math.ceil(all.length / 3) }, (_, i) => all.slice(i * 3, i * 3 + 3))
    const realistic = scenes.map((planned) => ({ planned, format: 'wide' as FormatId, note: nameOf(planned) }))
    return [
      ...threes(realistic).map((some, i) => ({
        label: i ? '' : 'Realistic mockups',
        height: 290,
        samples: 24,
        scenes3d: some,
      })),
      ...threes(simple).map((some, i) => ({
        label: `${i ? '' : 'Simple mockups: '}${some.map((s) => s.id).join(' · ')}`,
        height: 290,
        scenes: some.flatMap((s) => s.scenes.slice(0, 1)),
      })),
    ]
  }
  /** Moments of a film, a part of the way into each of its shots. */
  function filmStrip(product: Product, planned: PlannedFilm, parts: number[], height: number) {
    const [format = 'wide'] = FORMAT_IDS.filter((f) => !product.cinematics.skip.includes(f))
    let start = 0
    const times = planned.job.film.shots.flatMap((s) => {
      const at = parts.map((p) => start + s.seconds * p)
      start += s.seconds
      return at
    })
    const { film } = planned.job
    return inRows(times, () => (height * FORMATS[format].width) / FORMATS[format].height).map((some, i) => ({
      label: `${film.id}${planned.missing ? ` · ${planned.missing}` : ''}${i ? ', more' : ''}`,
      height,
      film: { planned, format, times: some },
    }))
  }
  function filmRows(product: Product, own: Own) {
    const one = filmRun(product, own)
    // Words need a moment to come, and every scene of a story has some.
    if (!o.all) return filmStrip(product, one, one.job.say ? [0.25, 0.8] : [0.1, 0.5, 0.9], 360)
    return listFilms(product, own.films).flatMap(({ film }) =>
      filmStrip(product, planFilm(product, film, filmDocument(product)), [0.5], 200),
    )
  }
}

/** The devices that a mockup or film is for. One for foldables has a layout for shut ones and another for open ones. */
function madeFor(made: Film | Template) {
  return {
    address: slugOf(made),
    for: [...new Set(placesOf(made).flat())].filter((id) => !isHidden(id)).map(publicId),
    ...(devicesOf(made).length ? {} : { several: 'kinds of device, so it is under "sets"' }),
    ...(made.otherScreen
      ? {
          layout: hasScreen(made, 'inner')
            ? `for open phones; with none past ${OPENS} degrees it is ${made.otherScreen}`
            : `for shut phones; once one is past ${OPENS} degrees it is ${made.otherScreen}`,
        }
      : {}),
  }
}

/** Captures that are on more than one picture of a set. */
const repeats = (sets: ReturnType<typeof describePlan>) =>
  sets.flatMap((a) => {
    const seen = new Map<string, string[]>()
    for (const p of a.pictures)
      for (const [key, { shows, optional }] of Object.entries(p.screens))
        if (shows && !optional) seen.set(shows, [...(seen.get(shows) ?? []), key])
    return [...seen]
      .filter(([, on]) => on.length > 1)
      .map(([name, on]) => `${name} is shown ${on.length} times: ${on.join(', ')}`)
  })

/** What a template would show of the product if it had it. Said once, since every picture may ask for some. */
const withoutArt = (sets: ReturnType<typeof describePlan>) => {
  const all = sets.flatMap((a) =>
    a.pictures.flatMap((p) => {
      // A picture without a capture says so already.
      const [first] = Object.values(p.screens)
      return Object.entries(p.art).flatMap(([art, name]) => (name || !first?.shows ? [] : [{ art, of: first.shows }]))
    }),
  )
  const captures = [...new Set(all.filter((x) => /^piece\.\d+$/.test(x.art)).map((x) => x.of))]
  const others = [...new Set(all.map((x) => x.art).filter((a) => !a.startsWith('piece.')))]
  return [
    ...(captures.length
      ? [
          `This template lifts a piece off its captures, and these have none cut yet: ${captures.join(', ')}. "storelit cut" makes one.`,
        ]
      : []),
    ...(others.length ? [`Art that the project does not have, so it is not drawn: ${others.join(', ')}`] : []),
  ]
}

/** Splits pictures into rows that can be looked at in one piece. */
function inRows<T>(all: readonly T[], widthOf: (t: T) => number): T[][] {
  const rows: T[][] = []
  let left = 0
  for (const one of all) {
    left -= widthOf(one) + 16
    if (left < 0 || !rows.length) {
      rows.push([])
      left = 2100 - widthOf(one)
    }
    rows.at(-1)!.push(one)
  }
  return rows
}

/** Data given as JSON, as the name of a JSON file, or as - for standard input. */
async function data(given: string, what: string): Promise<unknown> {
  const text = given.trim().startsWith('{')
    ? given
    : given === '-'
      ? await stdin()
      : await readFile(resolve(given), 'utf8')
  try {
    return JSON.parse(text)
  } catch (e) {
    return stop(`${what} is not valid JSON: ${e instanceof Error ? e.message : e}`)
  }
}
async function stdin() {
  const parts: Buffer[] = []
  for await (const part of process.stdin) parts.push(part as Buffer)
  return Buffer.concat(parts).toString('utf8')
}
