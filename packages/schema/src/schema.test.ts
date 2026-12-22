import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { migrate, parseProjectData } from './index'

const v1 = JSON.parse(readFileSync(new URL('./fixtures/backup-v1.json', import.meta.url), 'utf8'))

describe('schema', () => {
  it('opens a version 1 backup unchanged', () => expect(parseProjectData(v1)).toEqual(v1))
  it('refuses a newer version', () => expect(() => migrate({ project: { schemaVersion: 2 } })).toThrow(/newer/))
  it('runs migration steps in order', () => {
    const steps = { 1: (d: Record<string, unknown>) => ({ ...d, added: true }) }
    expect(migrate(v1, steps, 2)).toMatchObject({ added: true })
  })
  it('rejects a bad record', () =>
    expect(() => parseProjectData({ ...v1, project: { ...v1.project, platforms: ['amiga'] } })).toThrow())
})
