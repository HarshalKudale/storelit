import { readdirSync, readFileSync } from 'node:fs'
import { type At, applyChange, applyChangeAt, describeAt, readAddress, readDesign } from '@storelit/core'
import { films, parseFilm, scenes } from '@storelit/films'
import { kits, MOCKUPS } from '@storelit/kits'
import { anglesOf, DEVICE_IDS, foldingCapture, foldingOf, OPENS, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { Design, Layer, TALL, templatesFor, WIDE } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { version } from '../../../package.json'

const folder = new URL('../../../skills/storelit/', import.meta.url)
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8')
const guide = read('SKILL.md')

describe('the skill', () => {
  it('installs the version of the app that it was written for', () => {
    expect(guide).toContain(`This guide is for version ${version}.`)
    // npm 12 refuses a package from a web address without the flag.
    expect(guide.match(/npm install -g .+\.tgz/g)).toEqual([
      `npm install -g --allow-remote=root https://github.com/storelit/storelit/releases/download/v${version}/storelit-${version}.tgz`,
    ])
  })
  it('has a name that is its folder and a description that agents can read', () => {
    const [, name, description] = guide.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/) ?? []
    expect(name).toBe('storelit')
    // The skill format allows 1024 characters, and ": " would end the text early.
    expect(description!.length).toBeLessThanOrEqual(1024)
    expect(description).not.toContain(': ')
  })
  it('names every file beside it, and no other', () => {
    const files = readdirSync(folder).filter((n) => n !== 'SKILL.md')
    const named = new Set([...guide.matchAll(/`([a-z]+\.md)`/g)].map(([, n]) => n))
    expect([...named].sort()).toEqual(files.sort())
  })
  it('names every kit and film there is', () => {
    for (const { id } of kits) expect(guide).toContain(`\`${id}\``)
    for (const { id } of films) expect(read('films.md')).toContain(`\`${id}\``)
    for (const { id } of [...scenes, ...templatesFor(MOCKUPS.id)]) expect(read('mockups.md')).toContain(`\`${id}\``)
  })
  it('shows a realistic mockup that the app takes', () => {
    const [, scene] = read('mockups.md').match(/```json\n([\s\S]+?)```/) ?? []
    expect(parseFilm(JSON.parse(scene!)).kit).toBe('studio')
  })
  it('shows a design that the app takes, with a road that it can draw', () => {
    const text = read('design.md')
    const [, json] = text.match(/```json\n([\s\S]+?)```/) ?? []
    const design = JSON.parse(json!)
    const [, road] = text.match(/`(\{ "type": "shape", "shape": "path".+?\})`/) ?? []
    const { templates, notes } = readDesign({ ...design, row: [...design.row, JSON.parse(road!)] })
    expect(notes).toEqual([])
    expect(templates.map((t) => t.kit).sort()).toEqual(kits.map((k) => k.id).sort())
    // Every field and every way to put a picture together is explained.
    for (const field of Object.keys(Design.shape).filter((f) => !['id', 'name', 'order'].includes(f)))
      expect(text, field).toContain(`\`${field}\``)
    for (const shot of [...TALL, ...WIDE]) expect(text, shot).toContain(`\`${shot}\``)
    const [, pattern] = text.match(/its mark all over the ground.+?`(\{.+?\})`/) ?? []
    const [, prop] = text.match(/`\[\]` for none. `(\{.+?\})`/) ?? []
    expect(() => readDesign({ ...design, pattern: JSON.parse(pattern!), props: [[JSON.parse(prop!)]] })).not.toThrow()
  })
  it('explains every kind of layer and its fields', () => {
    const text = read('changes.md').split('## A template of your own')[1]!
    for (const option of Layer.options) {
      const type = option.shape.type.value
      const [line] = text.match(new RegExp(`^\\| \`${type}\`.+$`, 'm')) ?? []
      expect(line, type).toBeDefined()
    }
    const [, piece] = text.match(/`(\{ "id": "piece".+?\})`/) ?? []
    expect(Layer.safeParse(JSON.parse(piece!)).success).toBe(true)
  })
  it('shows a change that the app takes', () => {
    const [, change] = guide.match(/storelit set Loam '(\{\n[\s\S]+?\n\})'/) ?? []
    const product = parseProduct({
      id: 'p',
      schemaVersion: SCHEMA_VERSION,
      revision: 0,
      name: 'Loam',
      tagline: '',
      types: ['android'],
      brand: { primary: '#112233', accent: '#445566' },
      assets: [],
      documents: {},
      cinematics: {},
    })
    expect(applyChange(product, JSON.parse(change!)).brand.primary).toBe('#2f6b4a')
  })
  it('shows movements of a film that the app takes', () => {
    const [, address, change] =
      read('changes.md').match(/storelit set Loam (cinematics\S+) '(\{ "keys": \{\n[\s\S]+?\n\} \})'/) ?? []
    const product = parseProduct({
      id: 'p',
      schemaVersion: SCHEMA_VERSION,
      revision: 0,
      name: 'Loam',
      tagline: '',
      types: ['android'],
      brand: { primary: '#112233', accent: '#445566' },
      assets: [],
      documents: {},
      cinematics: {},
    })
    const at = readAddress(address!) as At
    const { keys } = describeAt(applyChangeAt(product, at, JSON.parse(change!)), at) as {
      keys: Record<string, Record<string, object>>
    }
    expect(keys['close.start']!.camera).toMatchObject({ orbit: -30, zoom: 140 })
    expect(keys['close.end']).toMatchObject({
      camera: { orbit: 10, zoom: 80, ease: 'settle' },
      phone: { turn: 20, at: 1.5 },
    })
  })
  it('gives sizes for folding phones that are recognised', () => {
    const text = read('capture.md')
    const taken = [...text.matchAll(/wm size (\d+)x(\d+) +# the (outer|inner) screen/g)]
    expect(taken.map(([, w, h, screen]) => [foldingCapture(Number(w), Number(h)), screen])).toEqual([
      ['cover', 'outer'],
      ['inner', 'inner'],
    ])
    const [, square] = text.match(/wm size (\d+)x\1 +# square/) ?? []
    expect(foldingCapture(Number(square), Number(square))).toBe('inner')
    // The iPhone Duo's inner display has two: its own pixels, and what App Store Connect takes.
    const duo = [...text.matchAll(/(\d{4})×(\d{4})(?= is the outer| or\n| the inner)/g)].map(([, w, h]) =>
      [w, h].map(Number),
    )
    expect(duo).toEqual([
      [1398, 2034],
      [2007, 2853],
      [1878, 2670],
    ])
    expect(duo.map(([w, h]) => foldingCapture(w!, h!))).toEqual(['cover', 'inner', 'inner'])
  })
  it('names every folding phone, with the angles it can have', () => {
    const text = read('changes.md')
    for (const id of DEVICE_IDS.filter((d) => foldingOf(d))) {
      expect(text).toContain(`\`${id}\``)
      expect(anglesOf(id)).toEqual(foldingOf(id)!.isOpen ? [40, 180] : [0, 150])
    }
    expect(text).toMatch(/the outer screen is on from 0 \(shut\) to 150, the inner one from 40 to\s+180/)
    // In mockups and films it is one movement.
    expect(text).toContain(`up to ${OPENS} the outer screen is on, past ${OPENS} the inner one`)
    expect(text).toMatch(new RegExp(`opens to ${OPENS}, and with inner ones alone it shuts to ${OPENS + 1}\\b`))
  })
  it('holds nothing that an agent would fill in by itself', () => {
    for (const n of readdirSync(folder)) expect(read(n)).not.toMatch(/\$(ARGUMENTS|\d)/)
  })
})
