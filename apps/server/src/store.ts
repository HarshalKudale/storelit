/** Projects are folders on disk. This is the only code that touches them. */
import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { type Product, parseProduct, SCHEMA_VERSION } from '@assetkit/schema'
import { type Template, TemplateSchema } from '@assetkit/templates/schema'
import { unzipSync } from 'fflate'

export class Fail extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const ASSET_NAME = /^[0-9a-f]{64}\.(png|jpg|webp|gif|mp4|webm|mov)$/
const EXPORT_NAME = /^(?!\.)[a-z0-9._-]{1,80}\.(png|txt|mp4)$/
/** What an export of a kit replaces. Kits write no videos, so one found there is the user's own. */
const KIT_FILE = /^(?!\.)[a-z0-9._-]{1,80}\.(png|txt)$/
const KIT_NAME = /^[a-z0-9-]{1,40}$/
/** The user's own templates. The prefix keeps them apart from the ones that come with the app. */
const TEMPLATE_ID = /^my-[a-z0-9-]{1,80}$/
const TEMPLATES = '_templates'

interface Entry {
  id: string
  folder: string
}

export const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

const exists = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  )

/** Write beside the target, then rename, so a crash never leaves half a file. */
async function writeAtomic(path: string, data: Uint8Array | string) {
  const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
  await writeFile(temp, data, { flag: 'wx' })
  await rename(temp, path)
}

/** A file directly inside `folder/parts`, refusing anything that leads elsewhere through links. */
async function inside(folder: string, parts: string[], name: string) {
  const dir = join(folder, ...parts)
  await mkdir(dir, { recursive: true })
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
    return parseProduct(JSON.parse(await readFile(await inside(folder, [], 'project.json'), 'utf8')))
  }
  const write = async (folder: string, product: Product) =>
    writeAtomic(await inside(folder, [], 'project.json'), JSON.stringify(product, null, 2))

  const contents = (folder: string) =>
    readdir(folder).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [] as string[]
      throw e
    })

  /** The default folder is always a fresh one. A typed folder may hold a project, which is then opened. */
  async function claim(requested: string | undefined, name: string) {
    let folder = requested?.trim()
    if (!folder) {
      folder = join(home, slug(name))
      for (let n = 2; (await contents(folder)).length; n++) folder = join(home, `${slug(name)} ${n}`)
    }
    if (folder === '~' || folder.startsWith(`~${sep}`)) folder = join(homedir(), folder.slice(1))
    if (!isAbsolute(folder)) throw new Fail(400, 'Give the folder as a full path, or start it with ~/.')
    folder = resolve(folder)
    if (folder === homedir() || folder === resolve('/') || folder === resolve(home))
      throw new Fail(400, 'Choose a folder of its own for the project.')
    await mkdir(folder, { recursive: true })
    const found = await readdir(folder)
    if (found.length && !found.includes('project.json'))
      throw new Fail(400, 'That folder has other files in it. Choose an empty or new one.')
    return { folder, existing: found.includes('project.json') }
  }

  const store = {
    async list() {
      return Promise.all(
        (await entries()).map(async (e) => {
          try {
            return { ...e, name: (await read(e.folder)).name, missing: false }
          } catch {
            return { ...e, name: basename(e.folder), missing: true }
          }
        }),
      )
    },
    async create(input: { name: string; tagline: string; types: string[]; folder?: string }) {
      const { folder, existing } = await claim(input.folder, input.name)
      const product: Product = existing
        ? await read(folder)
        : parseProduct({
            id: randomUUID(),
            schemaVersion: SCHEMA_VERSION,
            revision: 0,
            name: input.name,
            tagline: input.tagline,
            types: input.types,
            brand: { primary: '#3b4a5a', accent: '#c2714f' },
            assets: [],
            documents: {},
            cinematics: {},
          })
      if (!existing) await write(folder, product)
      await register({ id: product.id, folder })
      return { product, folder, existing }
    },
    async open(id: string) {
      const folder = await folderOf(id)
      return { product: await read(folder), folder }
    },
    /** Which save the file on disk is from. Asked often, so nothing is checked. */
    async revision(id: string) {
      const file = await inside(await folderOf(id), [], 'project.json')
      return { revision: Number((JSON.parse(await readFile(file, 'utf8')) as Product).revision) }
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
    async writeExport(id: string, kit: string, name: string, data: Uint8Array) {
      if (!KIT_NAME.test(kit) || !EXPORT_NAME.test(name)) throw new Fail(400, 'Bad file name.')
      await writeAtomic(await inside(await folderOf(id), ['exports', kit], name), data)
    },
    /** Templates the user saved, shared by all projects. A file that cannot be read is named, not hidden. */
    async listTemplates() {
      const templates: Template[] = []
      const problems: string[] = []
      for (const kit of (await contents(join(home, TEMPLATES))).filter((k) => KIT_NAME.test(k)))
        for (const name of (await contents(join(home, TEMPLATES, kit))).filter((n) => /^[^.].*\.json$/.test(n)))
          try {
            const path = await inside(home, [TEMPLATES, kit], name)
            const template = TemplateSchema.parse(JSON.parse(await readFile(path, 'utf8')))
            if (template.kit !== kit || `${template.id}.json` !== name || !TEMPLATE_ID.test(template.id))
              throw new Error('Its name and content disagree.')
            templates.push(template)
          } catch {
            problems.push(`${TEMPLATES}/${kit}/${name}`)
          }
      return { templates, problems }
    },
    async saveTemplate(kit: string, id: string, body: unknown) {
      if (!KIT_NAME.test(kit) || !TEMPLATE_ID.test(id)) throw new Fail(400, 'Bad template name.')
      const checked = TemplateSchema.safeParse(body)
      if (!checked.success || checked.data.kit !== kit || checked.data.id !== id)
        throw new Fail(400, 'That is not a template of this kit.')
      await mkdir(home, { recursive: true })
      await writeAtomic(await inside(home, [TEMPLATES, kit], `${id}.json`), JSON.stringify(checked.data, null, 1))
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
