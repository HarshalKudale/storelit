import { expect, test } from 'vitest'
import { dropped, typeOf } from './files'

const file = (name: string, type = '') => new File(['x'], name, { type })
const leaf = (f: File) => ({
  isFile: true,
  isDirectory: false,
  name: f.name,
  file: (done: (f: File) => void) => done(f),
})
/** Hands its content over in parts, as browsers do with more than a hundred files. */
function folder(name: string, content: { name: string }[]) {
  const createReader = () => {
    const parts = [content.slice(0, 2), content.slice(2), []]
    return { readEntries: (done: (e: unknown[]) => void) => done(parts.shift()!) }
  }
  return { isFile: false, isDirectory: true, name, createReader }
}
const drop = (entries: unknown[], files: File[] = []) =>
  ({ items: entries.map((e) => ({ kind: 'file', webkitGetAsEntry: () => e })), files }) as unknown as DataTransfer

test('folders are opened to the end, and what is no picture is counted', async () => {
  const shots = ['1.png', '2.png', '3.JPG'].map((n) => leaf(file(n)))
  const inner = folder('more', [leaf(file('4.webp')), leaf(file('notes.txt')), leaf(file('.DS_Store'))])
  const { files, others } = await dropped(drop([folder('shots', [...shots, inner])]))
  expect(files.map((f) => f.name)).toEqual(['1.png', '2.png', '3.JPG', '4.webp'])
  expect(others).toBe(1)
})
test('a file dropped by itself is never left out in silence', async () => {
  const notes = file('notes.txt')
  expect((await dropped(drop([leaf(notes)], [notes]))).files).toEqual([notes])
  const { files, others } = await dropped(drop([folder('empty', []), leaf(notes)]))
  expect([files, others]).toEqual([[notes], 0])
})
test('the name says what a file is where the system does not', () => {
  expect(typeOf(file('clip.MOV'))).toBe('video/quicktime')
  expect(typeOf(file('shot.jpeg', 'application/octet-stream'))).toBe('image/jpeg')
  expect(typeOf(file('odd.png', 'image/webp'))).toBe('image/webp')
  expect(typeOf(file('notes.txt', 'text/plain'))).toBeUndefined()
})
