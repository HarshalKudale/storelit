import { readdirSync, readFileSync } from 'node:fs'
import { applyChange } from '@storelit/core'
import { films, parseFilm, scenes } from '@storelit/films'
import { kits, MOCKUPS } from '@storelit/kits'
import { parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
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
  it('holds nothing that an agent would fill in by itself', () => {
    for (const n of readdirSync(folder)) expect(read(n)).not.toMatch(/\$(ARGUMENTS|\d)/)
  })
})
