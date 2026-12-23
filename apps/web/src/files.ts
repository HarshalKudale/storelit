/** Which files are taken, and how they come out of a drop. */
import { FILE_TYPES, typeOfFile } from '@storelit/schema'

export const EXTENSIONS: Record<string, string> = Object.fromEntries(
  Object.entries(FILE_TYPES)
    .filter(([extension]) => extension !== 'jpeg')
    .map(([extension, type]) => [type, extension]),
)
export const ACCEPT = [...Object.keys(EXTENSIONS), ...Object.keys(FILE_TYPES).map((e) => `.${e}`)].join(',')

/** Some systems hand over a file without saying what it is. Then its name does. */
export const typeOf = (file: File) => (EXTENSIONS[file.type] ? file.type : typeOfFile(file.name))

/**
 * The files of a drop, with folders opened. `others` counts what was in a folder and is no picture or recording.
 * Call it while the drop is being handled: the browser forgets what was dropped right after.
 */
export async function dropped(data: DataTransfer): Promise<{ files: File[]; others: number }> {
  const entries = [...data.items].flatMap((i) => (i.kind === 'file' ? (i.webkitGetAsEntry?.() ?? []) : []))
  const files = [...data.files]
  if (!entries.some((e) => e.isDirectory)) return { files, others: 0 }
  const found: File[] = []
  let others = 0
  const fileOf = (e: FileSystemFileEntry) => new Promise<File>((done, fail) => e.file(done, fail))
  async function open(entry: FileSystemEntry, inFolder: boolean) {
    if (inFolder && entry.name.startsWith('.')) return
    if (entry.isFile) {
      const file = await fileOf(entry as FileSystemFileEntry)
      if (inFolder && !typeOf(file)) others++
      else found.push(file)
      return
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    // A folder is handed over in parts, and an empty part is the end.
    for (;;) {
      const part = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail))
      if (!part.length) return
      for (const e of part) await open(e, true)
    }
  }
  for (const e of entries) await open(e, false)
  return { files: found, others }
}
