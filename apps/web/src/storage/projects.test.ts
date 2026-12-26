import { SCHEMA_VERSION } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Disk, Key, Records, Shelf } from './disk'
import { createProjects } from './projects'

/** As the browser's: one that writes keeps the others waiting, and what fails has changed nothing. */
function memory() {
  let shelves = new Map<string, unknown>()
  const nameOf = (shelf: Shelf, key: Key) => JSON.stringify([shelf, ...key])
  const under = (all: Map<string, unknown>, shelf: Shelf, within: Key) =>
    [...all.keys()].filter((k) => {
      const key = JSON.parse(k) as string[]
      return key[0] === shelf && within.every((part, i) => key[i + 1] === part)
    })
  const recordsOf = (all: Map<string, unknown>): Records => ({
    get: async (shelf, key) => structuredClone(all.get(nameOf(shelf, key))) as never,
    all: async (shelf, within = []) => under(all, shelf, within).map((k) => structuredClone(all.get(k))) as never,
    put: async (shelf, key, value) => void all.set(nameOf(shelf, key), structuredClone(value)),
    remove: async (shelf, within) => {
      for (const k of under(all, shelf, within)) all.delete(k)
    },
  })
  let before: Promise<unknown> = Promise.resolve()
  const disk: Disk = {
    read: (work) => work(recordsOf(shelves)),
    write: (work) => {
      const one = before.then(async () => {
        const next = new Map(shelves)
        const result = await work(recordsOf(next))
        shelves = next
        return result
      })
      before = one.catch(() => {})
      return one
    },
  }
  return { disk, names: (shelf: Shelf) => under(shelves, shelf, []).map((k) => (JSON.parse(k) as string[]).slice(1)) }
}

let kept: ReturnType<typeof memory>
let projects: ReturnType<typeof createProjects>
beforeEach(() => {
  kept = memory()
  projects = createProjects(kept.disk)
})
const create = async (name = 'Trail') =>
  (await projects.create({ name, tagline: 'Maps that work anywhere', types: ['android'] })).product
const picture = (words: string) => new Blob([words], { type: 'image/png' })
/** Adds a file as the interface does: first the file, then the project that shows it. */
async function withShot(id: string, words: string) {
  const { hash, file } = await projects.addAsset(id, 'png', picture(words))
  const { product } = await projects.open(id)
  const about = { name: `${words}.png`, mime: 'image/png', kind: 'screenshot', orientation: 'portrait' } as const
  product.assets.push({ id: words, hash, file, width: 1080, height: 1920, ...about })
  await projects.save(product)
  return file
}
const refusal = (status: number, words = /./) =>
  expect.objectContaining({ status, message: expect.stringMatching(words) })

describe('projects', () => {
  it('are there again with everything in them', async () => {
    const { id } = await create()
    const file = await withShot(id, 'first')
    const again = createProjects(kept.disk)
    const { product } = await again.open(id)
    expect(product).toMatchObject({ name: 'Trail', schemaVersion: SCHEMA_VERSION, revision: 1 })
    expect(await (await again.asset(file)).text()).toBe('first')
    expect(await again.list()).toEqual([
      expect.objectContaining({ id, name: 'Trail', missing: false, cover: [{ file, mime: 'image/png' }] }),
    ])
  })
  it('need a name', async () => {
    await expect(create('')).rejects.toThrow()
    expect(await projects.list()).toEqual([])
  })
  it('refuse what was saved from an older state', async () => {
    const product = await create()
    expect(await projects.save({ ...product, tagline: 'one' })).toEqual({ revision: 1 })
    expect(await projects.revision(product.id)).toBe(1)
    await expect(projects.save({ ...product, tagline: 'two' })).rejects.toEqual(refusal(409))
    expect((await projects.open(product.id)).product.tagline).toBe('one')
  })
  it('take one of two that are saved at the same moment', async () => {
    const product = await create()
    const all = await Promise.allSettled(['one', 'two'].map((tagline) => projects.save({ ...product, tagline })))
    expect(all.map((a) => a.status)).toEqual(['fulfilled', 'rejected'])
    expect((await projects.open(product.id)).product).toMatchObject({ tagline: 'one', revision: 1 })
  })
  it('refuse what is no project, and keep what was there', async () => {
    const product = await create()
    await expect(projects.save({ ...product, name: '' })).rejects.toThrow()
    expect(await projects.revision(product.id)).toBe(0)
  })
  it('do not come back once they are deleted', async () => {
    const product = await create()
    await projects.forget(product.id)
    await expect(projects.save(product)).rejects.toEqual(refusal(404, /not in this browser/))
    await expect(projects.addAsset(product.id, 'png', picture('late'))).rejects.toEqual(refusal(404))
    await expect(projects.writeExport(product.id, 'play-store', 'a.png', picture('late'))).rejects.toEqual(refusal(404))
    for (const shelf of ['projects', 'files', 'exports'] as const) expect(kept.names(shelf)).toEqual([])
  })
  it('that cannot be read are named with the reason', async () => {
    const { id } = await create()
    const change = (values: object) =>
      kept.disk.write(async (r) => {
        const found = (await r.get<{ product: object }>('projects', [id]))!
        await r.put('projects', [id], { ...found, product: { ...found.product, ...values } })
      })
    await change({ schemaVersion: SCHEMA_VERSION + 1 })
    expect(await projects.list()).toEqual([
      expect.objectContaining({ name: 'Trail', problem: expect.stringMatching(/newer version/) }),
    ])
    await change({ schemaVersion: SCHEMA_VERSION, assets: 'none' })
    await expect(projects.open(id)).rejects.toEqual(refusal(422, /damaged/))
  })
})

describe('copies', () => {
  it('have the same files, and can be told apart', async () => {
    const { id } = await create()
    const file = await withShot(id, 'first')
    await projects.writeExport(id, 'play-store', 'phone-01.png', picture('made'))
    const first = await projects.copy(id)
    const second = await projects.copy(first.id)
    expect([first.folder, second.folder]).toEqual(['Copy', 'Copy 2'])
    const { product } = await projects.open(second.id)
    expect(product).toMatchObject({ id: second.id, name: 'Trail', revision: 0, assets: [{ file }] })
    expect(kept.names('files')).toEqual([[file]])
    expect(await projects.exported(first.id)).toEqual({})
  })
  it('keep their files when the first one is deleted, and the last one takes them along', async () => {
    const { id } = await create()
    const [both, own] = [await withShot(id, 'both'), await withShot((await create('Other')).id, 'own')]
    const copy = await projects.copy(id)
    await projects.forget(id)
    expect(await (await projects.asset(both)).text()).toBe('both')
    await projects.forget(copy.id)
    await expect(projects.asset(both)).rejects.toEqual(refusal(404))
    expect(kept.names('files')).toEqual([[own]])
  })
})

describe('files', () => {
  it('are named after what is in them, and kept once', async () => {
    const [one, two] = [await create('One'), await create('Two')]
    const [a, b] = await Promise.all([one, two].map((p) => projects.addAsset(p.id, 'png', picture('same'))))
    expect(a).toEqual(b)
    expect(a!.file).toMatch(/^[0-9a-f]{64}\.png$/)
    expect(kept.names('files')).toEqual([[a!.file]])
    expect((await projects.asset(a!.file)).type).toBe('image/png')
  })
  it('of other types are refused', async () => {
    const { id } = await create()
    for (const type of ['exe', 'jpeg', 'html', '../png'])
      await expect(projects.addAsset(id, type, picture('x'))).rejects.toEqual(refusal(400))
    expect(kept.names('files')).toEqual([])
  })
  it('that were just added stay when another project with the same one is deleted', async () => {
    const [one, two] = [await create('One'), await create('Two')]
    await projects.addAsset(one.id, 'png', picture('same'))
    // No picture shows it yet: the project is saved a moment later.
    const { file } = await projects.addAsset(two.id, 'png', picture('same'))
    await projects.forget(one.id)
    expect(await (await projects.asset(file)).text()).toBe('same')
  })
  it('that a project no longer shows are kept, as undo brings them back', async () => {
    const { id } = await create()
    const file = await withShot(id, 'first')
    const { product } = await projects.open(id)
    await projects.save({ ...product, assets: [] })
    expect(await (await projects.asset(file)).text()).toBe('first')
  })
})

describe('exports', () => {
  const names = async (id: string) => (await projects.exported(id))['play-store']?.list.map((f) => f.name).sort()
  it('take the place of those before them', async () => {
    const { id } = await create()
    for (const name of ['phone-01.png', 'phone-02.png'])
      await projects.writeExport(id, 'play-store', name, picture(name))
    await projects.finishExport(id, 'play-store', ['phone-01.png', 'phone-02.png'])
    await projects.writeExport(id, 'app-store', 'phone-01.png', picture('other kit'))
    await projects.writeExport(id, 'play-store', 'phone-01.png', picture('newer'))
    await projects.finishExport(id, 'play-store', ['phone-01.png'])
    expect(await names(id)).toEqual(['phone-01.png'])
    const file = await projects.exportedFile(id, 'play-store', 'phone-01.png')
    expect([file.type, await file.text()]).toEqual(['image/png', 'newer'])
    expect(Object.keys(await projects.exported(id)).sort()).toEqual(['app-store', 'play-store'])
    expect((await projects.exported(id))['play-store']).toMatchObject({ files: 1, list: [{ size: 5 }] })
  })
  it('that are not all there leave the old ones', async () => {
    const { id } = await create()
    await projects.writeExport(id, 'play-store', 'phone-01.png', picture('old'))
    await expect(projects.finishExport(id, 'play-store', ['phone-01.png', 'icon.png'])).rejects.toEqual(refusal(400))
    await expect(projects.finishExport(id, 'play-store', [])).rejects.toEqual(refusal(400))
    expect(await names(id)).toEqual(['phone-01.png'])
  })
  it('go with their project', async () => {
    const [one, two] = [await create('One'), await create('Two')]
    for (const { id } of [one, two]) await projects.writeExport(id, 'play-store', 'phone-01.png', picture('x'))
    await projects.forget(one.id)
    expect(kept.names('exports')).toEqual([[two.id, 'play-store', 'phone-01.png']])
  })
})

describe('templates of one’s own', () => {
  const [ours] = templatesFor('play-store')
  const mine = { ...ours!, id: 'my-look', name: 'My look' }
  it('are there for every project, and are renamed and deleted', async () => {
    await projects.saveTemplate(mine)
    await projects.saveTemplate({ ...mine, name: 'Another name' })
    expect(await projects.templates()).toMatchObject({
      templates: [{ id: 'my-look', name: 'Another name' }],
      films: [],
    })
    await projects.deleteTemplate(mine)
    expect((await projects.templates()).templates).toEqual([])
  })
  it('never take the place of ours, and are checked', async () => {
    await expect(projects.saveTemplate(ours!)).rejects.toEqual(refusal(400, /name/))
    await expect(projects.saveTemplate({ ...mine, id: '../my-look' })).rejects.toEqual(refusal(400))
    await expect(projects.saveTemplate({ ...mine, artifacts: 'none' } as never)).rejects.toEqual(refusal(400))
    expect(kept.names('templates')).toEqual([])
  })
  it('that cannot be read are named', async () => {
    await projects.saveTemplate(mine)
    await kept.disk.write((r) => r.put('templates', ['play-store', 'my-bad'], { ...mine, id: 'my-bad', theme: 1 }))
    const { templates, problems } = await projects.templates()
    expect(templates).toHaveLength(1)
    expect(problems).toEqual(['“My look” (play-store)'])
  })
})
