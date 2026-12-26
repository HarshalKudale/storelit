/** Projects are folders on disk. This is the only code that touches them. */
import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { CINEMATICS, type Film, FilmSchema, STUDIO } from '@storelit/films/schema'
import { MOCKUPS } from '@storelit/kits'
import { ASSET_NAME, newProduct, type Product, parseProduct } from '@storelit/schema'
import { KIT_NAME, TEMPLATE_ID, type Template, TemplateSchema } from '@storelit/templates/schema'
import { unzipSync } from 'fflate'

export class Fail extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const EXPORT_NAME = /^(?!\.)[a-z0-9._-]{1,80}\.(png|txt|mp4)$/
/** What an export of a kit replaces. Kits write no videos, so one found there is the user's own. */
const KIT_FILE = /^(?!\.)[a-z0-9._-]{1,80}\.(png|txt)$/
/** A folder below `exports`: a kit, and for mockups and films their device in it. */
const EXPORT_FOLDER = /^[a-z0-9-]{1,40}(\/[a-z0-9-]{1,40})?$/
/** A film's id is part of the names of the files it makes, so it is shorter. */
const FILM_ID = /^my-[a-z0-9-]{1,57}$/
const isStaged = (kit: string) => kit === CINEMATICS || kit === STUDIO
const placeOf = (film: Film) => film.kit ?? CINEMATICS
/**
 * Where an id must not be in use as well. Mockups in real light stand between two others: a project keeps the changes to
 * them beside those to films, by id, and they are on one list with the simple ones.
 */
const APART: Record<string, string[]> = {
  [STUDIO]: [CINEMATICS, MOCKUPS.id],
  [CINEMATICS]: [STUDIO],
  [MOCKUPS.id]: [STUDIO],
}
const TEMPLATES = '_templates'
/** What templates of the user's own were laid out from. */
const DESIGNS = '_designs'

export interface ExportedFile {
  name: string
  /** Bytes. */
  size: number
  at: string
}
/** A file that is sent as it is read, as a film can be larger than what fits the memory. */
export interface FileAt {
  path: string
  size: number
}
interface Entry {
  id: string
  folder: string
}

export interface Listed extends Entry {
  name: string
  /** The folder is not where it was. */
  missing: boolean
  /** Why it cannot be read, when the folder is there. */
  problem?: string
  tagline?: string
  changed?: string
  /** A few pictures to know it by. */
  cover?: { file: string; mime: string }[]
}

export const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

const exists = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  )

/** Write beside the target, then rename, so a crash never leaves half a file. */
async function writeAtomic(path: string, data: Uint8Array | string | AsyncIterable<Uint8Array>) {
  const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
  try {
    await writeFile(temp, data, { flag: 'wx' })
    await rename(temp, path)
  } catch (e) {
    // What came only in part is of no use to anyone.
    await rm(temp, { force: true })
    throw e
  }
}

/**
 * A file directly inside `folder/parts`, refusing anything that leads elsewhere through links. `parts` are made where
 * they are not there yet. `folder` never is: a project that was moved must not leave an empty folder at its old place.
 */
async function inside(folder: string, parts: string[], name: string) {
  const dir = join(folder, ...parts)
  if (!(await exists(folder)))
    throw new Fail(410, `The folder ${folder} is not there. If you moved it, put it back or find it on the first page.`)
  if (parts.length) await mkdir(dir, { recursive: true })
  const real = await realpath(dir)
  if (real !== join(await realpath(folder), ...parts)) throw new Fail(403, 'That folder leads outside the project.')
  const path = join(real, name)
  if ((await exists(path)) && (await lstat(path)).isSymbolicLink()) throw new Fail(403, 'Links are not followed.')
  return path
}

const slug = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Project'

export function createStore(home: string) {
  const registry = join(home, 'registry.json')
  const locks = new Map<string, Promise<unknown>>()

  function locked<T>(key: string, work: () => Promise<T>): Promise<T> {
    const next = (locks.get(key) ?? Promise.resolve()).then(work, work)
    locks.set(
      key,
      next.catch(() => {}),
    )
    return next
  }

  async function entries(): Promise<Entry[]> {
    try {
      return JSON.parse(await readFile(registry, 'utf8')) as Entry[]
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw e
    }
  }
  const register = (entry: Entry) =>
    locked('registry', async () => {
      await mkdir(home, { recursive: true })
      const rest = (await entries()).filter((e) => e.id !== entry.id && e.folder !== entry.folder)
      await writeAtomic(registry, JSON.stringify([...rest, entry], null, 2))
    })

  async function folderOf(id: string) {
    const entry = (await entries()).find((e) => e.id === id)
    if (!entry) throw new Fail(404, 'No such project.')
    return entry.folder
  }
  async function read(folder: string): Promise<Product> {
    const text = await readFile(await inside(folder, [], 'project.json'), 'utf8').catch((e) => {
      if (e.code === 'ENOENT') throw new Fail(410, `There is no project.json in ${folder}, so it holds no project.`)
      throw e
    })
    try {
      return parseProduct(JSON.parse(text))
    } catch (e) {
      const newer = e instanceof Error && /newer version/.test(e.message)
      throw new Fail(422, newer ? e.message : `The project.json in ${folder} is damaged and cannot be read.`)
    }
  }
  const write = async (folder: string, product: Product) =>
    writeAtomic(await inside(folder, [], 'project.json'), JSON.stringify(product, null, 2))

  const contents = (folder: string) =>
    readdir(folder).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [] as string[]
      throw e
    })

  /** A folder as someone writes it. */
  function typed(path: string) {
    const folder = path.trim()
    const full = folder === '~' || folder.startsWith(`~${sep}`) ? join(homedir(), folder.slice(1)) : folder
    if (!isAbsolute(full)) throw new Fail(400, 'Give the folder as a full path, or start it with ~/.')
    return resolve(full)
  }
  const holds = (folder: string, id: string) =>
    read(folder).then(
      (p) => p.id === id,
      () => false,
    )
  /** Puts a folder that holds a project on the list. */
  const adopt = (folder: string) =>
    locked('adopt', async () => {
      const product = await read(folder)
      const known = (await entries()).find((e) => e.id === product.id)
      // Copied by hand, so two folders say they are the same project. The one that was not on the list becomes its own.
      const copied = !!known && known.folder !== folder && (await holds(known.folder, product.id))
      if (copied) {
        product.id = randomUUID()
        await write(folder, product)
      }
      await register({ id: product.id, folder })
      return { product, folder, copied }
    })

  /** The default folder is always a fresh one. A typed folder may hold a project, which is then opened. */
  async function claim(requested: string | undefined, name: string) {
    let folder = requested?.trim()
    if (!folder) {
      await mkdir(home, { recursive: true })
      // Making it is what claims it: of two projects made at the same moment, one is told that it is there.
      const taken = (dir: string) =>
        mkdir(dir).then(
          () => false,
          (e: NodeJS.ErrnoException) => {
            if (e.code === 'EEXIST') return true
            throw e
          },
        )
      folder = join(home, slug(name))
      for (let n = 2; await taken(folder); n++) folder = join(home, `${slug(name)} ${n}`)
      return { folder, existing: false }
    }
    folder = typed(folder)
    if (folder === homedir() || folder === resolve('/') || folder === resolve(home))
      throw new Fail(400, 'Choose a folder of its own for the project.')
    await mkdir(folder, { recursive: true })
    const found = await readdir(folder)
    if (found.length && !found.includes('project.json'))
      throw new Fail(400, 'That folder has other files in it. Choose an empty or new one.')
    return { folder, existing: found.includes('project.json') }
  }

  /** Refuses an id that another film or mockup has. */
  async function free(id: string, kit: string) {
    for (const other of APART[kit] ?? [])
      if (await exists(join(home, TEMPLATES, other, `${id}.json`)))
        throw new Fail(409, `There is a ${other === CINEMATICS ? 'film' : 'mockup'} with the id "${id}". Take another.`)
  }
  const store = {
    async list(): Promise<Listed[]> {
      return Promise.all(
        (await entries()).map(async (e) => {
          try {
            const { name, tagline, assets, brand } = await read(e.folder)
            const { mtime } = await stat(join(e.folder, 'project.json'))
            const logo = assets.filter((a) => a.id === brand.logoAssetId)
            const shots = assets.filter((a) => a.kind === 'screenshot')
            return {
              ...e,
              name,
              tagline,
              missing: false,
              changed: mtime.toISOString(),
              cover: [...logo, ...shots.slice(0, 4)].map(({ file, mime }) => ({ file, mime })),
            }
          } catch (error) {
            // Only a folder that is gone can be found elsewhere. Anything else is said as it is.
            const missing = error instanceof Fail && error.status === 410
            const problem = error instanceof Error ? error.message : String(error)
            return { ...e, name: basename(e.folder), missing, ...(missing ? {} : { problem }) }
          }
        }),
      )
    },
    async create(input: { name: string; tagline: string; types: string[]; folder?: string }) {
      const { folder, existing } = await claim(input.folder, input.name)
      if (existing) return { ...(await adopt(folder)), existing }
      const product = newProduct(randomUUID(), input)
      await write(folder, product)
      await register({ id: product.id, folder })
      return { product, folder, existing }
    },
    /** Puts a project folder from anywhere on the list. */
    adopt: (folder: string) => adopt(typed(folder)),
    /** Says where a project is that was moved. */
    async relocate(id: string, to: string) {
      const folder = typed(to)
      const old = await folderOf(id)
      const found = await read(folder)
      if (found.id !== id) throw new Fail(400, `That folder holds “${found.name}”, which is another project.`)
      if (old !== folder && (await holds(old, id))) throw new Fail(409, `This project is still at ${old}.`)
      await register({ id, folder })
      return { id, folder }
    },
    /** A second project with the same files and settings, beside the first. What was exported is not copied. */
    async copy(id: string) {
      const from = await folderOf(id)
      const product = { ...(await read(from)), id: randomUUID(), revision: 0 }
      let folder = `${from} copy`
      for (let n = 2; await exists(folder); n++) folder = `${from} copy ${n}`
      await mkdir(folder)
      for (const file of new Set(product.assets.map((a) => a.file)))
        await copyFile(
          await inside(from, ['assets'], file),
          await inside(folder, ['assets'], file),
          constants.COPYFILE_FICLONE,
        )
      // Last, so that a copy that was stopped half way is not taken for a project.
      await write(folder, product)
      await register({ id: product.id, folder })
      return { id: product.id, folder }
    },
    async open(id: string) {
      const folder = await folderOf(id)
      return { product: await read(folder), folder }
    },
    /** Which save the file on disk is from. Asked often, so nothing is checked. */
    async revision(id: string) {
      const file = await inside(await folderOf(id), [], 'project.json')
      const text = await readFile(file, 'utf8').catch(() => {
        throw new Fail(410, 'The project is not there any more.')
      })
      return { revision: Number((JSON.parse(text) as Product).revision) }
    },
    save(id: string, body: unknown) {
      return locked(id, async () => {
        const folder = await folderOf(id)
        const next = parseProduct(body)
        const current = await read(folder)
        if (next.id !== id) throw new Fail(400, 'That is a different project.')
        if (next.revision !== current.revision)
          throw new Fail(409, 'This project changed in another window. Reload to continue.')
        next.revision++
        await write(folder, next)
        return { revision: next.revision }
      })
    },
    /** Takes the project off the list. Its folder is left alone. */
    forget(id: string) {
      return locked('registry', async () =>
        writeAtomic(
          registry,
          JSON.stringify(
            (await entries()).filter((e) => e.id !== id),
            null,
            2,
          ),
        ),
      )
    },
    async addAsset(id: string, extension: string, data: Uint8Array) {
      const hash = sha256(data)
      const file = `${hash}.${extension}`
      if (!ASSET_NAME.test(file)) throw new Fail(400, 'Unsupported file type.')
      const path = await inside(await folderOf(id), ['assets'], file)
      if (
        !(await stat(path).then(
          (s) => s.size === data.length,
          () => false,
        ))
      )
        await writeAtomic(path, data)
      return { hash, file }
    },
    async asset(id: string, file: string) {
      if (!ASSET_NAME.test(file)) throw new Fail(400, 'Bad file name.')
      const path = await inside(await folderOf(id), ['assets'], file)
      return readFile(path).catch(() => {
        throw new Fail(404, 'The file is missing from the project folder.')
      })
    },
    /** Ends an export: files of earlier ones that are not in this one go. `files` are on disk by now. */
    async finishExport(id: string, kit: string, files: unknown) {
      if (!KIT_NAME.test(kit)) throw new Fail(400, 'Bad kit name.')
      const dir = dirname(await inside(await folderOf(id), ['exports', kit], 'x.png'))
      const there = await readdir(dir)
      if (!Array.isArray(files) || !files.length || !files.every((f) => there.includes(f)))
        throw new Fail(400, 'The new files are not all there, so the old ones stay.')
      for (const name of there)
        if (KIT_FILE.test(name) && !files.includes(name)) await rm(join(dir, name), { force: true })
      return { folder: dir }
    },
    /**
     * What is in the export folders: how many files for each kit, and when the last one was written. Mockups and films
     * are counted with those of all their devices, and for each device by itself, as in `mockups/iphone`. `list` has the
     * files that are in that folder itself, the last ones first.
     */
    async exported(id: string) {
      const all: Record<string, { files: number; at: string; list: ExportedFile[] }> = {}
      const look = async (path: string[]): Promise<number[]> => {
        const dir = join(await folderOf(id), 'exports', ...path)
        const times: number[] = []
        const list: ExportedFile[] = []
        for (const name of await contents(dir)) {
          const info = await lstat(join(dir, name))
          if (info.isDirectory() && path.length < 2 && KIT_NAME.test(name)) times.push(...(await look([...path, name])))
          else if (path.length && info.isFile() && EXPORT_NAME.test(name)) {
            times.push(info.mtimeMs)
            list.push({ name, size: info.size, at: info.mtime.toISOString() })
          }
        }
        if (path.length && times.length)
          all[path.join('/')] = {
            files: times.length,
            at: new Date(Math.max(...times)).toISOString(),
            list: list.sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name)),
          }
        return times
      }
      await look([])
      return all
    },
    /** Where one of those files is, to be read from there. */
    async exportedFile(id: string, where: string, name: string): Promise<FileAt> {
      if (!EXPORT_FOLDER.test(where) || !EXPORT_NAME.test(name)) throw new Fail(400, 'Bad file name.')
      const folder = await folderOf(id)
      const gone = new Fail(404, 'That file is no longer in the project folder.')
      if (!(await exists(join(folder, 'exports', where)))) throw gone
      const path = await inside(folder, ['exports', ...where.split('/')], name)
      const info = await lstat(path).catch(() => undefined)
      if (!info?.isFile()) throw gone
      return { path, size: info.size }
    },
    /** Written as it comes in: a long film in 4K has more than fits a request that is read whole. */
    async writeExport(id: string, where: string, name: string, data: Uint8Array | AsyncIterable<Uint8Array>) {
      if (!EXPORT_FOLDER.test(where) || !EXPORT_NAME.test(name)) throw new Fail(400, 'Bad file name.')
      await writeAtomic(await inside(await folderOf(id), ['exports', ...where.split('/')], name), data)
    },
    /** Templates, realistic mockups and films the user saved, shared by all projects. A file that cannot be read is named, not hidden. */
    async listTemplates() {
      const templates: Template[] = []
      const own: Film[] = []
      const scenes: Film[] = []
      const problems: string[] = []
      for (const kit of (await contents(join(home, TEMPLATES))).filter((k) => KIT_NAME.test(k)))
        for (const name of (await contents(join(home, TEMPLATES, kit))).filter((n) => /^[^.].*\.json$/.test(n)))
          try {
            const path = await inside(home, [TEMPLATES, kit], name)
            const data = JSON.parse(await readFile(path, 'utf8'))
            if (isStaged(kit)) {
              const film = FilmSchema.parse(data)
              if (`${film.id}.json` !== name || !FILM_ID.test(film.id) || placeOf(film) !== kit)
                throw new Error('Its name and content disagree.')
              ;(kit === STUDIO ? scenes : own).push(film)
              continue
            }
            const template = TemplateSchema.parse(data)
            if (template.kit !== kit || `${template.id}.json` !== name || !TEMPLATE_ID.test(template.id))
              throw new Error('Its name and content disagree.')
            templates.push(template)
          } catch {
            problems.push(`${TEMPLATES}/${kit}/${name}`)
          }
      return { templates, films: own, scenes, problems }
    },
    async saveTemplate(kit: string, id: string, body: unknown) {
      if (isStaged(kit)) {
        if (!FILM_ID.test(id)) throw new Fail(400, 'Bad film name.')
        const film = FilmSchema.safeParse(body)
        if (!film.success || film.data.id !== id || placeOf(film.data) !== kit)
          throw new Fail(400, kit === STUDIO ? 'That is not a mockup.' : 'That is not a film.')
        await free(id, kit)
        await mkdir(home, { recursive: true })
        await writeAtomic(await inside(home, [TEMPLATES, kit], `${id}.json`), JSON.stringify(film.data, null, 1))
        return
      }
      if (!KIT_NAME.test(kit) || !TEMPLATE_ID.test(id)) throw new Fail(400, 'Bad template name.')
      const checked = TemplateSchema.safeParse(body)
      if (!checked.success || checked.data.kit !== kit || checked.data.id !== id)
        throw new Fail(400, 'That is not a template of this kit.')
      await free(id, kit)
      await mkdir(home, { recursive: true })
      await writeAtomic(await inside(home, [TEMPLATES, kit], `${id}.json`), JSON.stringify(checked.data, null, 1))
    },
    /** Keeps a design, so that the templates it gave can be changed all together later. */
    async saveDesign({ id }: { id: string }, body: object) {
      if (!TEMPLATE_ID.test(id)) throw new Fail(400, 'Bad design name.')
      await mkdir(home, { recursive: true })
      await writeAtomic(await inside(home, [DESIGNS], `${id}.json`), JSON.stringify(body, null, 1))
    },
    async listDesigns(): Promise<{ id: string; design: unknown }[]> {
      const names = (await contents(join(home, DESIGNS))).filter((n) => TEMPLATE_ID.test(n.replace(/\.json$/, '')))
      return Promise.all(
        names.map(async (name) => ({
          id: name.replace(/\.json$/, ''),
          design: JSON.parse(await readFile(await inside(home, [DESIGNS], name), 'utf8')),
        })),
      )
    },
    async deleteTemplate(kit: string, id: string) {
      if (!KIT_NAME.test(kit) || !TEMPLATE_ID.test(id)) throw new Fail(400, 'Bad template name.')
      await rm(await inside(home, [TEMPLATES, kit], `${id}.json`), { force: true })
    },
    /** Brings a backup made by the first version of the app onto disk. */
    async importBackup(data: Uint8Array) {
      const zip = unzipSync(data)
      const json = zip['project.json']
      if (!json) throw new Fail(400, 'This is not a project backup: project.json is missing.')
      const product = parseProduct(JSON.parse(new TextDecoder().decode(json)))
      const files = product.assets.map((a) => {
        const bytes = zip[`files/${a.hash}`]
        if (!bytes || sha256(bytes) !== a.hash)
          throw new Fail(400, `The backup is missing or has a damaged “${a.name}”.`)
        return { file: a.file, bytes }
      })
      const known = (await entries()).find((e) => e.id === product.id)
      if (known) throw new Fail(409, `“${product.name}” is already here.`)
      let folder = join(home, slug(product.name))
      for (let n = 2; await exists(folder); n++) folder = join(home, `${slug(product.name)} ${n}`)
      await mkdir(folder, { recursive: true })
      for (const f of files) await writeAtomic(await inside(folder, ['assets'], f.file), f.bytes)
      await write(folder, product)
      await register({ id: product.id, folder })
      return { id: product.id, folder }
    },
  }
  return store
}
export type Store = ReturnType<typeof createStore>
