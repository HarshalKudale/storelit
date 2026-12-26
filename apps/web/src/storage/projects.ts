/**
 * The projects of the web version, in the browser. It answers as the server does (`apps/server/src/store.ts`), so that
 * the interface need not know which of the two it talks to.
 */
import { ASSET_NAME, newProduct, type Product, parseProduct } from '@storelit/schema'
import { KIT_NAME, TEMPLATE_ID, type Template, TemplateSchema } from '@storelit/templates/schema'
import { ApiError, type ExportFolders, type Opened, type ProjectEntry, typeOfExport } from '../contract'
import type { Disk, Records } from './disk'

/** As much as the server takes. */
const LIMIT = 500 * 1024 * 1024

interface Project {
  id: string
  /** As it was saved. An older one is brought up to date when it is read. */
  product: Product
  changed: string
  /** What tells a copy from the first one. Empty when it is none. */
  copy: string
  /** Every file that was ever added to it. One that is on no picture any more is kept, as it can be brought back by undo. */
  files: string[]
}
interface Made {
  folder: string
  name: string
  data: Blob
  at: string
}

const now = () => new Date().toISOString()

async function sha256(data: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function projectIn(records: Records, id: string): Promise<Project> {
  const found = await records.get<Project>('projects', [id])
  if (!found) throw new ApiError(404, 'This project is not in this browser. It was deleted, or made in another one.')
  return found
}
function productOf({ product }: Project): Product {
  try {
    return parseProduct(product)
  } catch (e) {
    const newer = e instanceof Error && /newer version/.test(e.message)
    throw new ApiError(422, newer ? e.message : 'What is kept of this project is damaged and cannot be read.')
  }
}

export function createProjects(disk: Disk) {
  return {
    async list(): Promise<ProjectEntry[]> {
      const all = await disk.read((r) => r.all<Project>('projects'))
      return all.map((project) => {
        const { id, changed, copy: folder } = project
        try {
          const { name, tagline, assets, brand } = productOf(project)
          const logo = assets.filter((a) => a.id === brand.logoAssetId)
          const shots = assets.filter((a) => a.kind === 'screenshot')
          const cover = [...logo, ...shots.slice(0, 4)].map(({ file, mime }) => ({ file, mime }))
          return { id, name, tagline, folder, missing: false, changed, cover }
        } catch (e) {
          const problem = e instanceof Error ? e.message : String(e)
          return { id, name: String(project.product?.name ?? id), folder, missing: false, changed, problem }
        }
      })
    },
    /** On the desktop it may be asked for in a folder. There are none here. */
    async create(
      input: Pick<Product, 'name' | 'tagline' | 'types'> & { folder?: string | undefined },
    ): Promise<Opened & { existing: boolean }> {
      const product = newProduct(crypto.randomUUID(), input)
      const project: Project = { id: product.id, product, changed: now(), copy: '', files: [] }
      await disk.write((r) => r.put('projects', [product.id], project))
      return { product, folder: '', existing: false }
    },
    async open(id: string): Promise<Opened> {
      const project = await disk.read((r) => projectIn(r, id))
      return { product: productOf(project), folder: project.copy }
    },
    /** Which save it is from. Asked often, so nothing is checked. */
    revision: async (id: string) => Number((await disk.read((r) => projectIn(r, id))).product.revision),
    async save(body: Product) {
      const next = parseProduct(body)
      // Two tabs may save at the same moment. Looking and writing are one step, so one of them is told.
      return disk.write(async (r) => {
        const project = await projectIn(r, next.id)
        if (next.revision !== project.product.revision)
          throw new ApiError(409, 'This project changed in another window. Reload to continue.')
        const product = { ...next, revision: next.revision + 1 }
        await r.put('projects', [next.id], { ...project, product, changed: now() })
        return { revision: product.revision }
      })
    },
    /** A second project with the same files and settings. What was exported is not copied. */
    async copy(id: string) {
      return disk.write(async (r) => {
        const product = { ...productOf(await projectIn(r, id)), id: crypto.randomUUID(), revision: 0 }
        const taken = new Set(
          (await r.all<Project>('projects')).filter((p) => p.product.name === product.name).map((p) => p.copy),
        )
        let copy = 'Copy'
        for (let n = 2; taken.has(copy); n++) copy = `Copy ${n}`
        const files = [...new Set(product.assets.map((a) => a.file))]
        await r.put('projects', [product.id], { id: product.id, product, changed: now(), copy, files })
        return { id: product.id, folder: copy }
      })
    },
    /** Deletes it, with its exports and the files that no other project has. */
    async forget(id: string) {
      await disk.write(async (r) => {
        const project = await r.get<Project>('projects', [id])
        if (!project) return
        await r.remove('projects', [id])
        await r.remove('exports', [id])
        const used = new Set((await r.all<Project>('projects')).flatMap((p) => p.files))
        for (const file of project.files) if (!used.has(file)) await r.remove('files', [file])
      })
    },
    async addAsset(id: string, extension: string, data: Blob) {
      if (data.size > LIMIT) throw new ApiError(413, 'That file is larger than 500 MB.')
      const bytes = await data.arrayBuffer()
      const hash = await sha256(bytes)
      const file = `${hash}.${extension}`
      if (!ASSET_NAME.test(file)) throw new ApiError(400, 'Unsupported file type.')
      await disk.write(async (r) => {
        const project = await projectIn(r, id)
        // The same name means the same bytes.
        if (!(await r.get('files', [file]))) await r.put('files', [file], new Blob([bytes], { type: data.type }))
        if (!project.files.includes(file))
          await r.put('projects', [id], { ...project, files: [...project.files, file] })
      })
      return { hash, file }
    },
    async asset(file: string): Promise<Blob> {
      const found = await disk.read((r) => r.get<Blob>('files', [file]))
      if (!found) throw new ApiError(404, 'A file of this project is no longer in this browser.')
      return found
    },

    async exported(id: string): Promise<ExportFolders> {
      const all: ExportFolders = {}
      for (const { folder, name, data, at } of await disk.read((r) => r.all<Made>('exports', [id]))) {
        all[folder] ??= { files: 0, at, list: [] }
        const one = all[folder]
        one.files++
        if (at > one.at) one.at = at
        one.list.push({ name, size: data.size, at })
      }
      for (const { list } of Object.values(all))
        list.sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name))
      return all
    },
    async exportedFile(id: string, folder: string, name: string): Promise<Blob> {
      const found = await disk.read((r) => r.get<Made>('exports', [id, folder, name]))
      if (!found) throw new ApiError(404, 'That file is no longer in this browser. Export it again.')
      return new Blob([found.data], { type: typeOfExport(name) })
    },
    async writeExport(id: string, folder: string, name: string, data: Blob) {
      await disk.write(async (r) => {
        await projectIn(r, id)
        await r.put('exports', [id, folder, name], { folder, name, data, at: now() } satisfies Made)
      })
    },
    /** Ends an export: files of earlier ones that are not in this one go. */
    async finishExport(id: string, folder: string, files: string[]) {
      await disk.write(async (r) => {
        const there = (await r.all<Made>('exports', [id, folder])).map((f) => f.name)
        if (!files.length || !files.every((f) => there.includes(f)))
          throw new ApiError(400, 'The new files are not all there, so the old ones stay.')
        for (const name of there) if (!files.includes(name)) await r.remove('exports', [id, folder, name])
      })
      return { folder }
    },

    /** Templates the user saved, shared by all projects. One that cannot be read is named, not hidden. */
    async templates() {
      const templates: Template[] = []
      const problems: string[] = []
      for (const kept of await disk.read((r) => r.all<{ kit: string; id: string; name: string }>('templates'))) {
        const read = TemplateSchema.safeParse(kept)
        if (read.success) templates.push(read.data)
        else problems.push(`“${kept.name}” (${kept.kit})`)
      }
      return { templates, films: [], scenes: [], problems }
    },
    async saveTemplate(template: Template) {
      const { kit, id } = template
      if (!KIT_NAME.test(kit) || !TEMPLATE_ID.test(id)) throw new ApiError(400, 'Bad template name.')
      const checked = TemplateSchema.safeParse(template)
      if (!checked.success) throw new ApiError(400, 'That is not a template of this kit.')
      await disk.write((r) => r.put('templates', [kit, id], checked.data))
    },
    async deleteTemplate({ kit, id }: Template) {
      if (!TEMPLATE_ID.test(id)) throw new ApiError(400, 'Bad template name.')
      await disk.write((r) => r.remove('templates', [kit, id]))
    },
  }
}
